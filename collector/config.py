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
REVERSE_LOOKUP_LIMIT = _int("REVERSE_LOOKUP_LIMIT", 400)      # step 2 searches per run
REFERENCE_MAX_AGE_DAYS = _int("REFERENCE_MAX_AGE_DAYS", 3)    # re-search promo items after N days
TRACK_DAILY_LIMIT = _int("TRACK_DAILY_LIMIT", 300)            # step 3 searches per Taipei day
MAX_CONSECUTIVE_MISSES = _int("MAX_CONSECUTIVE_MISSES", 7)
HISTORICAL_LOW_MIN_DAYS = _int("HISTORICAL_LOW_MIN_DAYS", 0)  # raise to ~7 once live

# "schedule" when started by GitHub's cron (the backup), "workflow_dispatch" for on-time/manual runs
SYNC_TRIGGER = os.environ.get("SYNC_TRIGGER", "").strip()
BACKUP_SKIP_HOURS = _float("BACKUP_SKIP_HOURS", 8)  # runs are 12h apart
