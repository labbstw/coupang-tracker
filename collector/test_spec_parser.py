import unittest

from spec_parser import parse_total_units as p


class SpecParserTest(unittest.TestCase):
    def test_weight_with_pack(self):
        self.assertEqual(p("J'SOOP 角蛋白絲滑修護洗髮精, 1000g, 1瓶"), (1000.0, "g"))

    def test_sheets_times_packs(self):
        self.assertEqual(p("舒潔 衛生紙 80抽x12包"), (960.0, "抽"))

    def test_volume_times_count(self):
        self.assertEqual(p("某飲料 600ml x 2入"), (1200.0, "ml"))

    def test_litres_and_kg(self):
        self.assertEqual(p("橄欖油 2L, 3瓶"), (6000.0, "ml"))
        self.assertEqual(p("大米 1.5kg"), (1500.0, "g"))

    def test_count_only(self):
        self.assertEqual(p("某零食, 6入"), (6.0, "入"))

    def test_dimensions_are_not_a_multiplier(self):
        self.assertIsNone(p("垃圾袋 45 x 50公分"))

    def test_coupang_segment_style(self):
        self.assertEqual(p("菜瓜布 米色, 9個, 1組"), (9.0, "個"))
        self.assertEqual(p("垃圾袋 45 x 50公分, 2個, 白色"), (2.0, "個"))

    def test_nothing_parsable(self):
        self.assertIsNone(p("無規格商品"))
        self.assertIsNone(p(""))


if __name__ == "__main__":
    unittest.main()
