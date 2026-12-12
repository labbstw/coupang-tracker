"""Hourly pipeline: promo sweep -> baseline (search) lookup -> keyword discovery -> tracked-product
refresh -> metrics and labels. Search budgets are small per run so a run stays a few minutes.

Run: python daily_sync.py
"""
import json
import logging
import sys
import time

import config
import db
from coupang_client import CoupangApiError, CoupangClient
from discovery_keywords import rotation

log = logging.getLogger("sync")


def step1_promo_sweep(client: CoupangClient) -> list[db.Obs]:
    """Cast the net: goldbox, hot categories, Coupang PL and events."""
    obs: list[db.Obs] = []

    def add(items: list[dict], source: str) -> None:
        for item in items:
            o = db.to_obs(item, source)
            if o:
                obs.append(o)

    def safe(label: str, fn, source: str) -> None:
        # one failing endpoint must not sink the whole run
        try:
            add(fn(), source)
            log.info("step1 %-22s -> %d total observations", label, len(obs))
        except CoupangApiError as exc:
            log.error("step1 %s failed: %s", label, exc)

    safe("goldbox", client.goldbox, "goldbox")
    safe("coupangPL", client.coupang_pl, "pl")
    try:
        categories = client.hot_categories()[:config.SYNC_MAX_HOT_CATEGORIES]
    except CoupangApiError as exc:
        log.error("step1 hotcategories failed: %s", exc)
        categories = []
    for cat in categories:
        safe(f"hot/{cat.get('categoryName')}", lambda c=cat: client.hot_category_products(c["categoryId"]), "hot")
    listed = {c.get("categoryId") for c in categories}
    for cid in config.EXTRA_HOT_CATEGORY_IDS:
        if cid not in listed:
            safe(f"hot/{cid}", lambda i=cid: client.hot_category_products(i), "hot")
    try:
        events = client.events()[:config.SYNC_MAX_EVENTS]
    except CoupangApiError as exc:
        log.error("step1 events failed: %s", exc)
        events = []
    for ev in events:
        safe(f"event/{ev.get('eventId')}", lambda e=ev: client.event_products(e["eventId"]), "event")
    return obs


def discover_by_keyword(client: CoupangClient, conn, budget: int) -> tuple[int, int, int]:
    """Search today's keywords and record what comes back. Returns (searches, new products, new rows)."""
    searches = new_products = new_rows = 0
    for keyword in rotation(int(time.time() // 3600), budget):  # each hour picks up where the last left off
        try:
            results = client.search(keyword)
        except CoupangApiError as exc:
            log.warning("discovery search failed for %s: %s", keyword, exc)
            continue
        searches += 1
        obs = [o for o in (db.to_obs(r, "search") for r in results) if o]
        np_, nr = db.record_observations(conn, db.filter_by_price_floor(conn, obs))
        conn.commit()
        new_products += np_
        new_rows += nr
    return searches, new_products, new_rows


def search_and_record(client: CoupangClient, conn, product: dict) -> bool:
    """Search by name; record the exact-productId match as a `search` price. Returns hit?"""
    pid, name = int(product["product_id"]), product["product_name"]
    try:
        results = client.search(name)
    except CoupangApiError as exc:
        log.warning("search failed for %s: %s", pid, exc)
        return False                      # API trouble is not a product miss; retry next run
    match = next((r for r in results if str(r.get("productId")) == str(pid)), None)
    if match:
        o = db.to_obs(match, "search")
        if o:
            db.record_observations(conn, [o])
        db.mark_search_result(conn, pid, True)
        return True
    db.mark_search_result(conn, pid, False)
    return False


def run() -> int:
    started = time.monotonic()
    client = CoupangClient()
    conn = db.connect()

    # GitHub's own cron is only a backup for the on-time Supabase trigger (supabase/cron.sql).
    # It often fires hours late, so skip it if a run already succeeded in this half-day slot.
    if config.SYNC_TRIGGER == "schedule":
        since = db.hours_since_last_success(conn)
        if since is not None and since < config.BACKUP_SKIP_HOURS:
            log.info("backup schedule: last successful run %.1fh ago, skipping", since)
            conn.close()
            return 0

    with conn.cursor() as cur:
        cur.execute("insert into sync_logs default values returning id")
        log_id = cur.fetchone()["id"]
    conn.commit()

    details: dict = {}
    seen = new_products = new_rows = 0
    try:
        # Step 1 -------------------------------------------------------------
        obs = db.filter_by_price_floor(conn, step1_promo_sweep(client))
        np_, nr = db.record_observations(conn, obs)
        conn.commit()
        promo_ids = sorted({o.product_id for o in obs})
        seen, new_products, new_rows = len(promo_ids), np_, nr
        details["step1"] = {"observations": len(obs), "products": len(promo_ids)}
        log.info("step1 done: %d observations, %d products (%d new)", len(obs), len(promo_ids), np_)

        details["purged_below_floor"] = db.purge_below_floor(conn)
        conn.commit()

        # Step 2: baseline (normal) price for promo items -----------------------
        hits = lookups = 0
        for prod in db.reverse_lookup_candidates(conn, promo_ids, config.REVERSE_LOOKUP_LIMIT):
            hits += search_and_record(client, conn, prod)
            lookups += 1
            conn.commit()
        details["step2"] = {"lookups": lookups, "hits": hits}
        log.info("step2 done: %d/%d baseline lookups matched", hits, lookups)

        # Step 2b: find products no promo list has shown ---------------------------
        d_budget = min(config.DISCOVERY_PER_RUN,
                       max(0, config.DISCOVERY_DAILY_LIMIT - db.discovery_searches_today(conn)))
        d_n, d_new, d_rows = discover_by_keyword(client, conn, d_budget)
        new_products += d_new
        new_rows += d_rows
        details["discovery_searches"] = d_n
        details["discovery_new_products"] = d_new
        log.info("step2b done: %d keyword searches, %d new products", d_n, d_new)

        # Step 3: refresh tracked products ---------------------------------------
        budget = min(config.TRACK_PER_RUN, max(0, config.TRACK_DAILY_LIMIT - db.step3_searches_today(conn)))
        t_hits = t_n = 0
        for prod in db.tracking_candidates(conn, budget):
            t_hits += search_and_record(client, conn, prod)
            t_n += 1
            conn.commit()
        details["step3"] = {"budget": budget}
        details["step3_searches"] = t_n
        details["step3_hits"] = t_hits
        log.info("step3 done: %d/%d tracked refreshes matched (budget %d)", t_hits, t_n, budget)

        # Step 4: derived metrics ------------------------------------------------
        rows = db.recompute_metrics(conn)
        conn.commit()
        details["step4_rows"] = rows
        details["purged_below_floor"] += db.purge_below_floor(conn)  # current_price is only fresh now
        details["purged_products"] = db.purge_dead_products(conn)
        details["compacted_rows"] = db.compact_price_history(conn)
        conn.commit()
        status, error = "success", None
    except Exception as exc:  # noqa: BLE001 - log everything, then fail the job
        conn.rollback()
        log.exception("sync failed")
        status, error = "failed", f"{type(exc).__name__}: {exc}"

    duration = time.monotonic() - started
    with conn.cursor() as cur:
        cur.execute(
            """update sync_logs set run_finished_at = now(), duration_seconds = %s, status = %s,
                      products_seen = %s, new_products = %s, new_price_rows = %s,
                      api_calls = %s, search_calls = %s, error_message = %s, details = %s
               where id = %s""",
            (round(duration, 1), status, seen, new_products, new_rows, client.api_calls,
             client.search_calls, error, json.dumps(details), log_id))
    conn.commit()
    conn.close()
    log.info("%s in %.0fs, %d API calls (%d search)", status, duration, client.api_calls, client.search_calls)
    return 0 if status == "success" else 1


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    sys.exit(run())
