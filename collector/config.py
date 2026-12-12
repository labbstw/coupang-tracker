"""Environment-driven settings for the collector."""
import os
from pathlib import Path

try:
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).with_name(".env"))
except ImportError:  # python-dotenv is optional (GitHub Actions passes real env vars)
    pass


def require(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def _int(name: str, default: int) -> int:
    raw = os.environ.get(name, "").strip()
    return int(raw) if raw else default


def _float(name: str, default: float) -> float:
    raw = os.environ.get(name, "").strip()
    return float(raw) if raw else default


# Coupang request pacing: 1.2s => at most 50/min, matching the documented search limit.
MIN_REQUEST_INTERVAL = _float("MIN_REQUEST_INTERVAL", 1.2)
MAX_RETRIES = _int("MAX_RETRIES", 4)

SYNC_MAX_EVENTS = _int("SYNC_MAX_EVENTS", 10)                 # events whose products are pulled
SYNC_MAX_HOT_CATEGORIES = _int("SYNC_MAX_HOT_CATEGORIES", 10)
# hotcategories only lists 10, but hotcategories/{id} works for any real category id (probed 1-9999,
# 2026-11-08). Pulled in addition to the listed ones, ~20 products each.
EXTRA_HOT_CATEGORY_IDS = [
    15, 20, 21, 179, 257, 259, 292, 331, 352, 353, 361, 364, 374, 384, 496, 506, 508, 510, 520, 521,
    543, 550, 556, 564, 565, 567, 576, 601, 609, 653, 657, 668, 669, 670, 671, 680, 681, 683, 686,
    690, 691, 693, 708, 716, 738, 743, 745, 747, 852, 876, 903, 907, 911, 914, 926, 1005, 1124,
    1363, 1364, 1433, 1883, 1884, 1888, 1900, 1906, 2096, 2127, 2301, 2352, 2445, 2577, 2579, 2581,
    2582, 2611, 2614, 2845, 2894, 2905, 4796, 5281, 5282, 5298, 5317, 5324, 5386, 5396, 5398, 5460,
    5463, 5506, 5515, 5540, 5545, 5551, 5609, 5618, 6203, 6218, 6220, 6222,
]
REVERSE_LOOKUP_LIMIT = _int("REVERSE_LOOKUP_LIMIT", 15)       # step 2 searches per run (hourly)
REFERENCE_MAX_AGE_DAYS = _int("REFERENCE_MAX_AGE_DAYS", 3)    # re-search promo items after N days
TRACK_DAILY_LIMIT = _int("TRACK_DAILY_LIMIT", 300)            # step 3 searches per Taipei day
TRACK_PER_RUN = _int("TRACK_PER_RUN", 13)                    # ...spread over the hourly runs
MAX_CONSECUTIVE_MISSES = _int("MAX_CONSECUTIVE_MISSES", 7)
MIN_TRACK_PRICE = _int("MIN_TRACK_PRICE", 200)                # products priced below this are deleted, not tracked
DISCOVERY_DAILY_LIMIT = _int("DISCOVERY_DAILY_LIMIT", 100)    # keyword searches per Taipei day
DISCOVERY_PER_RUN = _int("DISCOVERY_PER_RUN", 5)             # ...spread over the hourly runs
HISTORY_RAW_DAYS = _int("HISTORY_RAW_DAYS", 31)              # labels need every price change this far back
PURGE_UNSEEN_DAYS = _int("PURGE_UNSEEN_DAYS", 90)             # after the misses above, delete if unseen this long
HISTORICAL_LOW_MIN_DAYS = _int("HISTORICAL_LOW_MIN_DAYS", 0)  # raise to ~7 once live

# "schedule" when started by GitHub's cron (the backup), "workflow_dispatch" for on-time/manual runs
SYNC_TRIGGER = os.environ.get("SYNC_TRIGGER", "").strip()
BACKUP_SKIP_HOURS = _float("BACKUP_SKIP_HOURS", 0.75)  # runs are 1h apart
