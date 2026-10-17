"""Apply ../supabase/schema.sql to the database in DATABASE_URL (idempotent; safe to re-run).

    python apply_schema.py
"""
from pathlib import Path

import db

SCHEMA = Path(__file__).resolve().parent.parent / "supabase" / "schema.sql"


def main() -> None:
    conn = db.connect()
    with conn.cursor() as cur:
        cur.execute(SCHEMA.read_text(encoding="utf-8"))
    conn.commit()
    conn.close()
    print(f"applied {SCHEMA.name}")


if __name__ == "__main__":
    main()
