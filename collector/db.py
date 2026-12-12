"""PostgreSQL (Supabase) access: observation upserts with the price-history state machine."""
from dataclasses import dataclass
from urllib.parse import parse_qs, unquote, urlparse

import psycopg
from psycopg.rows import dict_row

import config
from spec_parser import parse_total_units

TAIPEI_DAY_START = "date_trunc('day', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei'"


@dataclass
class Obs:
    product_id: int
    name: str
    price: int
    source: str                       # goldbox | event | hot | pl | search
    image: str | None = None
    url: str | None = None
    category: str | None = None
    is_rocket: bool = False
    is_free_shipping: bool = False
    first_purchase_price: int | None = None
    item_id: str = ""                 # variant/spec; one productId can have several items


def extract_item_id(url: str | None) -> str:
    """Pull itemId out of a productUrl (plain query param, or inside deep_link_value)."""
    if not url:
        return ""
    query = parse_qs(urlparse(url).query)
    if "itemId" in query:
        return query["itemId"][0]
    inner = unquote(query.get("deep_link_value", [""])[0])
    if "?" in inner:
        return parse_qs(inner.split("?", 1)[1]).get("itemId", [""])[0]
    return ""


def to_obs(item: dict, source: str) -> Obs | None:
    """Normalise one API product dict; returns None if it lacks a usable id/price."""
    try:
        product_id = int(item["productId"])
        price = int(round(float(item["productPrice"])))
    except (KeyError, TypeError, ValueError):
        return None
    if price <= 0 or not item.get("productName"):
        return None
    category = item.get("categoryName")
    if category in (None, "", "Gold box"):      # goldbox's "category" is a placeholder
        category = None
    fpp = item.get("firstPurchasePrice")
    try:
        fpp = int(round(float(fpp))) if fpp else None
    except (TypeError, ValueError):
        fpp = None
    # hotcategories links (link.tw.coupang.com/re2/AFFSDP...) always bounce to the Coupang home page;
    # every other endpoint returns a working coupang.onelink.me link
    url = None if source == "hot" else item.get("productUrl")
    return Obs(product_id, item["productName"], price, source, item.get("productImage"),
               url, category, bool(item.get("isRocket")),
               bool(item.get("isFreeShipping")), fpp, extract_item_id(item.get("productUrl")))


def apply_price_floor(observations: list[Obs], known_ids: set[int], floor: int) -> list[Obs]:
    """Keep new below-floor products out. Tracked ones still get recorded, so recompute_metrics sees
    the new price and purge_below_floor can delete them; dropping it here would leave a stale price."""
    return [o for o in observations if o.price >= floor or o.product_id in known_ids]


def filter_by_price_floor(conn: psycopg.Connection, observations: list[Obs]) -> list[Obs]:
    with conn.cursor() as cur:
        cur.execute(
            "select product_id from products where product_id = any(%s)",
            (list({o.product_id for o in observations}),))
        known = {r["product_id"] for r in cur.fetchall()}
    return apply_price_floor(observations, known, config.MIN_TRACK_PRICE)


def connect() -> psycopg.Connection:
    # prepare_threshold=None: Supabase's transaction pooler (port 6543) rejects prepared statements.
    return psycopg.connect(config.require("DATABASE_URL"), row_factory=dict_row,
                           prepare_threshold=None)


_UPSERT_PRODUCT = """
insert into products (product_id, product_name, category_name, product_image, is_rocket,
                      is_free_shipping, current_price, current_source, first_purchase_price,
                      reference_price, lowest_price, lowest_price_date, latest_affiliate_url,
                      url_updated_at, total_units, unit_type)
values (%(id)s, %(name)s, %(cat)s, %(img)s, %(rocket)s, %(free)s, %(price)s, %(src)s, %(fpp)s,
        %(price)s, %(price)s, now(), %(url)s::text,
        case when %(url)s::text is null then null else now() end,
        %(units)s, %(utype)s)
on conflict (product_id) do update set
    product_name         = excluded.product_name,
    category_name        = coalesce(excluded.category_name, products.category_name),
    -- search results carry signed ads-partners image links that expire (403 after a while);
    -- never let one replace a stable coupangcdn.com image
    product_image        = case
                             when excluded.product_image is null then products.product_image
                             -- doubled percent signs = literal LIKE wildcards (this query takes psycopg parameters)
                             when excluded.product_image like '%%//ads-partners.%%'
                                  and products.product_image like '%%coupangcdn.com/%%' then products.product_image
                             else excluded.product_image
                           end,
    is_rocket            = excluded.is_rocket,
    is_free_shipping     = excluded.is_free_shipping,
    first_purchase_price = coalesce(excluded.first_purchase_price, products.first_purchase_price),
    total_units         = coalesce(excluded.total_units, products.total_units),
    unit_type            = coalesce(excluded.unit_type, products.unit_type),
    is_active            = true,
    last_seen_at         = now()
returning (xmax = 0) as inserted
"""


def record_observations(conn: psycopg.Connection, observations: list[Obs]) -> tuple[int, int]:
    """Upsert products, then apply the price-history state machine.

    A price row is only inserted when (product_id, source)'s price differs from its last row;
    an unchanged price just refreshes last_seen_at. Returns (new_products, new_price_rows).
    """
    best: dict[tuple[int, str, str], Obs] = {}
    for o in observations:
        key = (o.product_id, o.source, o.item_id)
        if key not in best or o.price < best[key].price:
            best[key] = o
    if not best:
        return 0, 0

    new_products = 0
    with conn.cursor() as cur:
        by_product: dict[int, Obs] = {}
        for o in best.values():                      # representative = lowest-priced observation
            if o.product_id not in by_product or o.price < by_product[o.product_id].price:
                by_product[o.product_id] = o
        for o in by_product.values():
            parsed = parse_total_units(o.name)
            cur.execute(_UPSERT_PRODUCT, {
                "id": o.product_id, "name": o.name, "cat": o.category, "img": o.image,
                "rocket": o.is_rocket, "free": o.is_free_shipping, "price": o.price,
                "src": o.source, "fpp": o.first_purchase_price, "url": o.url,
                "units": parsed[0] if parsed else None, "utype": parsed[1] if parsed else None,
            })
            new_products += bool(cur.fetchone()["inserted"])

        # first_purchase_price from a search observation applies even if it wasn't the lowest one
        for o in best.values():
            if o.source == "search" and o.first_purchase_price:
                cur.execute("update products set first_purchase_price = %s where product_id = %s",
                            (o.first_purchase_price, o.product_id))

        cur.execute(
            """select distinct on (product_id, source, item_id) id, product_id, source, item_id, price
               from price_history where product_id = any(%s)
               order by product_id, source, item_id, recorded_at desc, id desc""",
            ([o.product_id for o in best.values()],))
        last = {(r["product_id"], r["source"], r["item_id"]): r for r in cur.fetchall()}

        touch, insert = [], []
        for key, o in best.items():
            prev = last.get(key)
            if prev and prev["price"] == o.price:
                touch.append((o.url, prev["id"]))
            else:
                insert.append((o.product_id, o.price, o.source, o.item_id, o.url))
        if touch:
            cur.executemany("update price_history set last_seen_at = now(), "
                            "affiliate_url = coalesce(%s, affiliate_url) where id = %s", touch)
        if insert:
            cur.executemany(
                "insert into price_history (product_id, price, source, item_id, affiliate_url) "
                "values (%s, %s, %s, %s, %s)", insert)
    return new_products, len(insert)


def mark_search_result(conn: psycopg.Connection, product_id: int, hit: bool) -> None:
    with conn.cursor() as cur:
        if hit:
            cur.execute("update products set consecutive_misses = 0, last_search_at = now() "
                        "where product_id = %s", (product_id,))
        else:
            cur.execute(
                """update products
                   set consecutive_misses = consecutive_misses + 1,
                       last_search_at = now(),
                       is_active = case when consecutive_misses + 1 >= %s then false else is_active end
                   where product_id = %s""",
                (config.MAX_CONSECUTIVE_MISSES, product_id))


def reverse_lookup_candidates(conn: psycopg.Connection, product_ids: list[int], limit: int) -> list[dict]:
    """Promo-sourced products that have no recent `search` baseline price."""
    with conn.cursor() as cur:
        cur.execute(
            """select product_id, product_name from products
               where product_id = any(%s)
                 and consecutive_misses < %s
                 and (last_search_at is null
                      or last_search_at < now() - make_interval(days => %s))
               order by last_search_at nulls first, product_id
               limit %s""",
            (product_ids, config.MAX_CONSECUTIVE_MISSES, config.REFERENCE_MAX_AGE_DAYS, limit))
        return cur.fetchall()


def tracking_candidates(conn: psycopg.Connection, limit: int) -> list[dict]:
    """Active products not yet searched today, biggest discounts / lows first."""
    with conn.cursor() as cur:
        cur.execute(
            f"""select product_id, product_name from products
                where is_active and consecutive_misses < %s
                  and (last_search_at is null or last_search_at < {TAIPEI_DAY_START})
                order by (product_image like '%%//ads-partners.%%') desc,  -- refresh expiring images first
                         is_historical_low desc, discount_rate desc nulls last,
                         last_seen_at desc, product_id
                limit %s""",
            (config.MAX_CONSECUTIVE_MISSES, limit))
        return cur.fetchall()


def hours_since_last_success(conn: psycopg.Connection) -> float | None:
    with conn.cursor() as cur:
        cur.execute("""select extract(epoch from now() - max(run_started_at)) / 3600 as h
                       from sync_logs where status = 'success'""")
        h = cur.fetchone()["h"]
        return float(h) if h is not None else None


def step3_searches_today(conn: psycopg.Connection) -> int:
    with conn.cursor() as cur:
        cur.execute(
            f"""select coalesce(sum((details->>'step3_searches')::int), 0) as n
                from sync_logs where run_started_at >= {TAIPEI_DAY_START}""")
        return int(cur.fetchone()["n"])


def recompute_metrics(conn: psycopg.Connection) -> int:
    with conn.cursor() as cur:
        cur.execute("select recompute_metrics(%s) as n", (config.HISTORICAL_LOW_MIN_DAYS,))
        return int(cur.fetchone()["n"])


# Every price change of the last HISTORY_RAW_DAYS stays (the labels look back 30 days). Older rows
# keep only what the metrics need: per (product, item) the lowest and highest price ever seen, plus
# the newest row per (product, source, item) -- that one is the state machine's "last price" and
# the search row is the reference price. Everything in between is dropped.
_COMPACT_HISTORY = """
delete from price_history h
using (
    select id, last_seen_at,
           row_number() over (partition by product_id, source, item_id
                              order by recorded_at desc, id desc) as rn_latest,
           row_number() over (partition by product_id, item_id
                              order by price asc, recorded_at desc, id desc) as rn_low,
           row_number() over (partition by product_id, item_id
                              order by price desc, recorded_at desc, id desc) as rn_high
    from price_history
) r
where h.id = r.id and r.rn_latest > 1 and r.rn_low > 1 and r.rn_high > 1
  and r.last_seen_at < now() - make_interval(days => %s)
"""


def compact_price_history(conn: psycopg.Connection) -> int:
    with conn.cursor() as cur:
        cur.execute(_COMPACT_HISTORY, (config.HISTORY_RAW_DAYS,))
        return cur.rowcount


def purge_below_floor(conn: psycopg.Connection) -> int:
    """Delete products now priced below MIN_TRACK_PRICE. Price history cascades."""
    with conn.cursor() as cur:
        cur.execute(
            "delete from products where current_price < %s", (config.MIN_TRACK_PRICE,))
        return cur.rowcount


def discovery_searches_today(conn: psycopg.Connection) -> int:
    with conn.cursor() as cur:
        cur.execute(
            f"""select coalesce(sum((details->>'discovery_searches')::int), 0) as n
                from sync_logs where run_started_at >= {TAIPEI_DAY_START}""")
        return int(cur.fetchone()["n"])


def purge_dead_products(conn: psycopg.Connection) -> int:
    """Delete products that stopped returning a price: search missed MAX_CONSECUTIVE_MISSES times in
    a row and no promo list has shown them for PURGE_UNSEEN_DAYS. Price history cascades."""
    with conn.cursor() as cur:
        cur.execute(
            """delete from products
               where consecutive_misses >= %s
                 and last_seen_at < now() - make_interval(days => %s)""",
            (config.MAX_CONSECUTIVE_MISSES, config.PURGE_UNSEEN_DAYS))
        return cur.rowcount
