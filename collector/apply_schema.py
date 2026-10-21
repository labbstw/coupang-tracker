"""Apply SQL files from ../supabase/ to the database in DATABASE_URL (idempotent; safe to re-run).

    python apply_schema.py             # schema.sql
    python apply_schema.py cron.sql    # on-time trigger for the daily sync
"""
import sys
from pathlib import Path

import db

SUPABASE_DIR = Path(__file__).resolve().parent.parent / "supabase"


def main() -> None:
    names = sys.argv[1:] or ["schema.sql"]
    conn = db.connect()
    for name in names:
        path = SUPABASE_DIR / name
        with conn.cursor() as cur:
            cur.execute(path.read_text(encoding="utf-8"))
        conn.commit()
        print(f"applied {path.name}")
    conn.close()


if __name__ == "__main__":
    main()
