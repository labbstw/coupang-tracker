"""One-off repair: re-fetch fresh image links for products whose stored ads-partners link expired.

    python refresh_images.py
"""
import logging

import db
from coupang_client import CoupangClient


def main() -> None:
    client = CoupangClient()
    conn = db.connect()
    with conn.cursor() as cur:
        cur.execute("select product_id, product_name from products "
                    "where is_active and product_image like '%//ads-partners.%'")
        rows = cur.fetchall()
    fixed = 0
    for r in rows:
        hits = [p for p in client.search(r["product_name"]) if str(p.get("productId")) == str(r["product_id"])]
        if hits and hits[0].get("productImage"):
            with conn.cursor() as cur:
                cur.execute("update products set product_image = %s where product_id = %s",
                            (hits[0]["productImage"], r["product_id"]))
            conn.commit()
            fixed += 1
    conn.close()
    print(f"refreshed {fixed}/{len(rows)} expiring image links ({client.api_calls} API calls)")


if __name__ == "__main__":
    logging.basicConfig(level=logging.WARNING)
    main()
