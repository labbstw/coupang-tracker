"""Best-effort extraction of total quantity from a Coupang product name.

Examples:
    "J'SOOP 洗髮精, 1000g, 1瓶"      -> (1000, 'g')
    "舒潔 衛生紙 80抽x12包"          -> (960, '抽')
    "某飲料 600ml x 2入"             -> (1200, 'ml')
    "某零食, 6入"                    -> (6, '入')
Returns None when nothing can be parsed. Used only as a display aid.
"""
import re

_COUNT_UNITS = "抽|入|片|張|包|瓶|罐|盒|袋|組|支|條|捲|卷|個|顆|粒|件|雙|杯|枚|隻|只"
_MEASURES = {
    "ml": ("ml", 1), "毫升": ("ml", 1), "公升": ("ml", 1000), "l": ("ml", 1000),
    "g": ("g", 1), "公克": ("g", 1), "kg": ("g", 1000), "公斤": ("g", 1000),
}
_MEASURE_RE = re.compile(r"(\d+(?:\.\d+)?)\s*(ml|毫升|公升|公斤|公克|kg|l|g)(?![a-z])", re.I)
_SHEET_RE = re.compile(r"(\d+)\s*(抽|張|片)")
_MULT_RE = re.compile(rf"[x×*Ｘ]\s*(\d+)\s*(?:{_COUNT_UNITS})", re.I)
_TAIL_RE = re.compile(rf"^\s*(\d+)\s*({_COUNT_UNITS})\s*$")


def parse_total_units(name: str) -> tuple[float, str] | None:
    if not name:
        return None
    mult_matches = _MULT_RE.findall(name)
    multiplier = 1
    for m in mult_matches:
        multiplier *= int(m)

    # Coupang names look like "品名, 規格, 9個, 1組, 白色": segments that are only "<n><unit>"
    # are pack counts; they multiply together.
    counts = [(int(m.group(1)), m.group(2))
              for seg in name.split(",")[1:] if (m := _TAIL_RE.match(seg))]
    tail_count = None
    if counts:
        tail_count = (float(_product(n for n, _ in counts)), counts[0][1])
        if not mult_matches:
            multiplier *= tail_count[0]

    measure = _MEASURE_RE.search(name)
    if measure:
        unit, factor = _MEASURES[measure.group(2).lower()]
        return round(float(measure.group(1)) * factor * multiplier, 2), unit
    sheet = _SHEET_RE.search(name)
    if sheet:
        return round(float(sheet.group(1)) * multiplier, 2), sheet.group(2)
    if tail_count:
        return tail_count
    return None


def _product(nums) -> int:
    total = 1
    for n in nums:
        total *= n
    return total
