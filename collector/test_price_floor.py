"""The NT$200 floor must keep out cheap new products; tracked ones are recorded so they can be purged."""
import unittest

import db
from discovery_keywords import rotation


def obs(pid: int, price: int) -> db.Obs:
    return db.Obs(pid, "name", price, "hot")


class PriceFloorTest(unittest.TestCase):
    def test_new_product_below_floor_is_dropped(self):
        self.assertEqual(db.apply_price_floor([obs(1, 199)], set(), 200), [])

    def test_new_product_at_floor_is_kept(self):
        self.assertEqual(len(db.apply_price_floor([obs(1, 200)], set(), 200)), 1)

    def test_tracked_product_below_floor_is_still_recorded(self):
        self.assertEqual(len(db.apply_price_floor([obs(1, 180)], {1}, 200)), 1)


class RotationTest(unittest.TestCase):
    words = ["a", "b", "c", "d", "e"]

    def test_days_walk_through_the_list(self):
        self.assertEqual(rotation(0, 2, self.words), ["a", "b"])
        self.assertEqual(rotation(1, 2, self.words), ["c", "d"])
        self.assertEqual(rotation(2, 2, self.words), ["e", "a"])

    def test_count_larger_than_list_has_no_repeats(self):
        self.assertEqual(sorted(rotation(3, 9, self.words)), self.words)

    def test_zero_budget(self):
        self.assertEqual(rotation(3, 0, self.words), [])


if __name__ == "__main__":
    unittest.main()
