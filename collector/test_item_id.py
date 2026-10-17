import unittest

from db import extract_item_id


class ExtractItemIdTest(unittest.TestCase):
    def test_plain_query(self):
        url = "https://link.tw.coupang.com/re2/AFFSDP?lptag=AF1&pageKey=1&itemId=260962187706369&vendorItemId=2"
        self.assertEqual(extract_item_id(url), "260962187706369")

    def test_deep_link_value(self):
        url = ("https://coupang.onelink.me/yowQ?pid=x&deep_link_value="
               "coupang%3A%2F%2Fproduct%3FpId%3D4%26itemId%3D387130870185984%26vendorItemId%3D3")
        self.assertEqual(extract_item_id(url), "387130870185984")

    def test_missing(self):
        self.assertEqual(extract_item_id(None), "")
        self.assertEqual(extract_item_id("https://example.com/?a=1"), "")


if __name__ == "__main__":
    unittest.main()
