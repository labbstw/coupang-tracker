import { NextRequest, NextResponse } from "next/server";
import { extractItemId, isAllowedRedirect, isUsableAffiliate, searchProducts } from "@/lib/coupang";
import { adminClient, publicClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const FRESH_MS = 6 * 60 * 60 * 1000; // affiliate links carry dynamic tokens; refresh after 6h

function go(url: string | URL) {
  const res = NextResponse.redirect(url, 302);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ productId: string }> }) {
  const { productId } = await ctx.params;
  const requested = req.nextUrl.searchParams.get("fallback_url");
  const fallback = isAllowedRedirect(requested) ? requested : null;
  const home = new URL("/", req.url);

  if (!/^\d{1,19}$/.test(productId)) return go(fallback ?? home);

  type Row = {
    product_name: string;
    item_id: string | null;
    latest_affiliate_url: string | null;
    url_updated_at: string | null;
  };
  let product: Row | null = null;
  try {
    const { data } = await publicClient()
      .from("products")
      .select("product_name, item_id, latest_affiliate_url, url_updated_at")
      .eq("product_id", productId)
      .maybeSingle()
      .overrideTypes<Row, { merge: false }>();
    product = data;
  } catch (err) {
    console.error("go: product lookup failed", err);
  }
  if (!product) return go(fallback ?? home);

  const cached = isUsableAffiliate(product.latest_affiliate_url) ? product.latest_affiliate_url : null;
  const age = product.url_updated_at ? Date.now() - new Date(product.url_updated_at).getTime() : Infinity;
  if (cached && age < FRESH_MS) return go(cached);

  // Link is missing or stale: ask Coupang for a fresh one for the SAME item (spec/variant) we show.
  try {
    const results = await searchProducts(product.product_name);
    const fresh = results.find(
      (r) =>
        String(r.productId) === productId &&
        isUsableAffiliate(r.productUrl) &&
        (!product.item_id || extractItemId(r.productUrl) === product.item_id),
    );
    if (fresh) {
      try {
        await adminClient()
          .from("products")
          .update({ latest_affiliate_url: fresh.productUrl, url_updated_at: new Date().toISOString() })
          .eq("product_id", productId);
      } catch (err) {
        console.error("go: could not persist refreshed link", err);
      }
      return go(fresh.productUrl);
    }
  } catch (err) {
    console.error("go: refresh failed, falling back to stored link", err);
  }

  // Never leave the shopper stuck: stale link > client-provided fallback > home page.
  // (a plain product page without the affiliate tag still beats the home page)
  const plain = new URL(`https://www.tw.coupang.com/vp/products/${productId}`);
  if (product.item_id) plain.searchParams.set("itemId", product.item_id);
  return go(cached ?? (isUsableAffiliate(fallback) ? fallback : null) ?? plain);
}
