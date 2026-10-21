"""Guards the SQL strings in db.py against bare '%' (psycopg would treat it as a placeholder)."""
import re
import unittest

from psycopg import sql  # noqa: F401  (ensures psycopg is importable)

import db

PARAMETERISED = {
    "_UPSERT_PRODUCT": db._UPSERT_PRODUCT,
}


class PlaceholderTest(unittest.TestCase):
    def test_no_bare_percent(self):
        for name, query in PARAMETERISED.items():
            stray = re.sub(r"%%|%\(\w+\)s|%s", "", query)
            self.assertNotIn("%", stray, f"{name} has a bare % (use %% for a literal)")


if __name__ == "__main__":
    unittest.main()
