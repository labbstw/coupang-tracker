import { createHmac } from "node:crypto";

const DOMAIN = "https://api-gateway.tw.coupang.com";
const BASE = "/v2/providers/affiliate_open_api/apis/openapi/v1";

export type CoupangItem = {
  productId: number;
  productName: string;
  productPrice: number;
  productUrl: string;
};

function authorization(method: string, uri: string): string {
  const accessKey = process.env.COUPANG_ACCESS_KEY;
  const secretKey = process.env.COUPANG_SECRET_KEY;
  if (!accessKey || !secretKey) throw new Error("Missing COUPANG_ACCESS_KEY / COUPANG_SECRET_KEY");
  const [path, query = ""] = uri.split("?");
  // yyMMdd'T'HHmmss'Z' in GMT
  const signedDate = new Date().toISOString().replace(/[-:]/g, "").slice(2, 15) + "Z";
  const signature = createHmac("sha256", secretKey).update(signedDate + method + path + query).digest("hex");
  return `CEA algorithm=HmacSHA256, access-key=${accessKey}, signed-date=${signedDate}, signature=${signature}`;
}

/** Search by product name (API caps keywords at 50 chars and returns at most 10 items). */
export async function searchProducts(keyword: string): Promise<CoupangItem[]> {
  const uri = `${BASE}/products/search?${new URLSearchParams({ keyword: keyword.slice(0, 50).trim() })}`;
  const res = await fetch(DOMAIN + uri, {
    headers: { Authorization: authorization("GET", uri) },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  const json = await res.json();
  if (!res.ok || String(json.rCode) !== "0") throw new Error(`Coupang search failed: ${res.status} ${json.rMessage ?? ""}`);
  return json.data?.productData ?? [];
}

/** itemId identifies the exact spec/variant; a productId alone can mean several different items. */
export function extractItemId(url: string | null | undefined): string {
  if (!url) return "";
  try {
    const u = new URL(url);
    const direct = u.searchParams.get("itemId");
    if (direct) return direct;
    const inner = u.searchParams.get("deep_link_value");
    if (inner?.includes("?")) return new URLSearchParams(inner.split("?")[1]).get("itemId") ?? "";
  } catch {
    /* fall through */
  }
  return "";
}

const ALLOWED_HOSTS = [/(^|\.)coupang\.com$/, /^coupa\.ng$/, /^coupang\.onelink\.me$/];

/** Only https links to Coupang's own domains may be used as redirect targets (no open redirect). */
export function isAllowedRedirect(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && ALLOWED_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

/** hotcategories links (/re2/AFFSDP) always bounce to the Coupang home page; never redirect to one. */
export function isUsableAffiliate(raw: string | null | undefined): raw is string {
  return isAllowedRedirect(raw) && !new URL(raw).pathname.includes("/re2/AFFSDP");
}
