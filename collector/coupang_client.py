"""Coupang Partners (TW) Open API client: HMAC-SHA256 signing, rate limiting, retries."""
import hashlib
import hmac
import logging
import time
from datetime import datetime, timezone
from urllib.parse import urlencode

import requests

import config

log = logging.getLogger("coupang")

DOMAIN = "https://api-gateway.tw.coupang.com"
BASE = "/v2/providers/affiliate_open_api/apis/openapi/v1"


class CoupangApiError(RuntimeError):
    """Non-retryable API failure (bad request, auth error, rCode != 0)."""


def build_authorization(method: str, uri: str, access_key: str, secret_key: str,
                        now: datetime | None = None) -> str:
    """uri = path + optional '?query'. The message is signed_date + method + path + query."""
    path, _, query = uri.partition("?")
    signed_date = (now or datetime.now(timezone.utc)).strftime("%y%m%dT%H%M%SZ")
    message = signed_date + method + path + query
    signature = hmac.new(secret_key.encode("utf-8"), message.encode("utf-8"), hashlib.sha256).hexdigest()
    return (f"CEA algorithm=HmacSHA256, access-key={access_key}, "
            f"signed-date={signed_date}, signature={signature}")


class CoupangClient:
    def __init__(self, access_key: str | None = None, secret_key: str | None = None,
                 min_interval: float | None = None, max_retries: int | None = None):
        self.access_key = access_key or config.require("COUPANG_ACCESS_KEY")
        self.secret_key = secret_key or config.require("COUPANG_SECRET_KEY")
        self.min_interval = config.MIN_REQUEST_INTERVAL if min_interval is None else min_interval
        self.max_retries = config.MAX_RETRIES if max_retries is None else max_retries
        self.session = requests.Session()
        self._last_request = 0.0
        self.api_calls = 0
        self.search_calls = 0

    # -- core -----------------------------------------------------------------
    def _throttle(self) -> None:
        wait = self.min_interval - (time.monotonic() - self._last_request)
        if wait > 0:
            time.sleep(wait)
        self._last_request = time.monotonic()

    def request(self, method: str, endpoint: str, params: dict | None = None,
                body: dict | None = None) -> dict:
        uri = BASE + endpoint + ("?" + urlencode(params) if params else "")
        last_error: Exception | None = None
        for attempt in range(self.max_retries + 1):
            self._throttle()
            self.api_calls += 1
            headers = {"Authorization": build_authorization(method, uri, self.access_key, self.secret_key)}
            try:
                resp = self.session.request(method, DOMAIN + uri, headers=headers, json=body, timeout=30)
            except requests.RequestException as exc:
                last_error = exc
                self._backoff(attempt, f"network error: {exc}")
                continue
            if resp.status_code == 429 or resp.status_code >= 500:
                last_error = CoupangApiError(f"HTTP {resp.status_code}: {resp.text[:200]}")
                self._backoff(attempt, f"HTTP {resp.status_code}")
                continue
            try:
                data = resp.json()
            except ValueError:
                raise CoupangApiError(f"HTTP {resp.status_code}, non-JSON body: {resp.text[:200]}")
            if resp.status_code != 200 or str(data.get("rCode", "0")) != "0":
                raise CoupangApiError(
                    f"HTTP {resp.status_code} rCode={data.get('rCode')} "
                    f"{data.get('rMessage') or data.get('message')}")
            return data
        raise CoupangApiError(f"giving up after {self.max_retries + 1} attempts: {last_error}")

    def _backoff(self, attempt: int, reason: str) -> None:
        delay = min(60, 2 ** (attempt + 1))
        log.warning("%s; retry %d/%d in %ds", reason, attempt + 1, self.max_retries, delay)
        time.sleep(delay)

    def get(self, endpoint: str, **params) -> dict:
        return self.request("GET", endpoint, params or None)

    # -- endpoints (each returns a list of product dicts) -----------------------
    def goldbox(self) -> list[dict]:
        return self.get("/products/goldbox").get("data") or []

    def hot_categories(self) -> list[dict]:
        return self.get("/products/hotcategories").get("data") or []

    def hot_category_products(self, category_id: int) -> list[dict]:
        return self.get(f"/products/hotcategories/{category_id}").get("data") or []

    def coupang_pl(self) -> list[dict]:
        return self.get("/products/coupangPL").get("data") or []

    def events(self) -> list[dict]:
        return self.get("/events").get("data") or []

    def event_products(self, event_id: int) -> list[dict]:
        return self.get(f"/events/{event_id}/products").get("data") or []

    def search(self, keyword: str) -> list[dict]:
        """Max 10 results, no pagination (limit>10 is rejected, page/offset are ignored).
        The API rejects keywords longer than 50 characters, so longer names are truncated."""
        self.search_calls += 1
        data = self.get("/products/search", keyword=keyword[:50].strip()).get("data")
        if not isinstance(data, dict):
            return []
        return data.get("productData") or []
