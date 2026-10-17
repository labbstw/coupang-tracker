"""Local smoke test: Coupang HMAC signing + Supabase connectivity/write.

    python test_connection.py            # API + DB
    python test_connection.py --skip-db  # API only
    python test_connection.py --skip-api # DB only
The DB write is performed inside a transaction that is rolled back, leaving no data behind.
"""
import argparse
import sys

from coupang_client import CoupangApiError, CoupangClient


def check_api() -> bool:
    print("== Coupang API ==")
    client = CoupangClient()
    try:
        items = client.goldbox()
    except CoupangApiError as exc:
        print(f"FAIL goldbox: {exc}\n  -> 檢查 COUPANG_ACCESS_KEY / COUPANG_SECRET_KEY（簽章或金鑰錯誤）")
        return False
    if not items:
        print("FAIL goldbox returned 0 items")
        return False
    first = items[0]
    print(f"OK   goldbox: {len(items)} items; e.g. {first['productName'][:30]!r} ${first['productPrice']}")
    results = client.search(first["productName"])
    match = next((r for r in results if r["productId"] == first["productId"]), None)
    if match:
        print(f"OK   search by name: matched same productId, normal price ${match['productPrice']} "
              f"(goldbox ${first['productPrice']})")
    else:
        print(f"WARN search by name returned {len(results)} items but none matched productId")
    print(f"     API calls made: {client.api_calls}")
    return True


def check_db() -> bool:
    import db

    print("== Database ==")
    try:
        conn = db.connect()
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL connect: {exc}\n  -> 檢查 DATABASE_URL（Supabase 請用 Session pooler 連線字串）")
        return False
    try:
        with conn.cursor() as cur:
            cur.execute("select current_database() as d, version() as v")
            row = cur.fetchone()
            print(f"OK   connected: {row['d']} / {row['v'][:40]}")
            cur.execute("""select table_name from information_schema.tables
                           where table_schema = 'public'
                             and table_name in ('products', 'price_history', 'sync_logs')""")
            found = {r["table_name"] for r in cur.fetchall()}
            missing = {"products", "price_history", "sync_logs"} - found
            if missing:
                print(f"FAIL missing tables: {sorted(missing)} -> 先在 SQL Editor 執行 supabase/schema.sql")
                return False
            cur.execute("select to_regproc('recompute_metrics') as f")
            if cur.fetchone()["f"] is None:
                print("FAIL function recompute_metrics() missing -> 重新執行 supabase/schema.sql")
                return False
            print("OK   tables + recompute_metrics() exist")

        test = db.Obs(-1, "TEST 連線測試商品 1000ml x 2入", 100, "search", url="https://example.invalid")
        new_p, new_r = db.record_observations(conn, [test])
        db.record_observations(conn, [test])          # same price again -> must only touch last_seen_at
        with conn.cursor() as cur:
            cur.execute("select count(*) as n from price_history where product_id = -1")
            rows = cur.fetchone()["n"]
            cur.execute("select total_units, unit_type from products where product_id = -1")
            parsed = cur.fetchone()
        ok = new_p == 1 and new_r == 1 and rows == 1
        print(f"{'OK  ' if ok else 'FAIL'} write test: new_products={new_p}, history rows after 2 identical "
              f"observations={rows} (expect 1), parsed spec={parsed}")
        db.recompute_metrics(conn)
        print("OK   recompute_metrics() ran")
        return ok
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL {type(exc).__name__}: {exc}")
        return False
    finally:
        conn.rollback()                               # leave nothing behind
        conn.close()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-api", action="store_true")
    ap.add_argument("--skip-db", action="store_true")
    args = ap.parse_args()
    results = []
    if not args.skip_api:
        results.append(check_api())
    if not args.skip_db:
        results.append(check_db())
    print("\nALL OK" if all(results) else "\nSOME CHECKS FAILED")
    sys.exit(0 if all(results) else 1)
