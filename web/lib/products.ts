import { unstable_cache } from "next/cache";
import { publicClient } from "./supabase";
import type { Product, Tab } from "./types";

export const PAGE_SIZE = 48;

/**
 * Prices change only when the collector runs (twice a day), so query results are cached for a few
 * minutes. Tab/category switches are then served without a round trip to the database.
 */
const CACHE_SECONDS = 300;
const cached = <A extends unknown[], R>(fn: (...args: A) => Promise<R>, key: string) =>
  unstable_cache(fn, [key], { revalidate: CACHE_SECONDS, tags: ["products"] });

const COLUMNS =
  "product_id, product_name, category_name, product_image, is_rocket, is_free_shipping, current_price, " +
  "current_source, first_purchase_price, reference_price, lowest_price, discount_rate, is_historical_low, " +
  "latest_affiliate_url, unit_price, unit_type, last_seen_at";

export type Query = { tab: Tab; category?: string; limit: number };

async function queryProducts(tab: Tab, category: string | undefined, limit: number): Promise<Product[]> {
  let query = publicClient().from("products").select(COLUMNS).eq("is_active", true);

  if (tab === "drops") query = query.eq("is_historical_low", true);
  else if (tab === "goldbox") query = query.eq("current_source", "goldbox");

  if (category) query = query.eq("category_name", category);

  const { data, error } = await query
    .order("discount_rate", { ascending: false, nullsFirst: false })
    .order("product_id", { ascending: true })
    .range(0, limit - 1)
    .overrideTypes<Product[], { merge: false }>();
  if (error) throw new Error(`products query failed: ${error.message}`);
  return data ?? [];
}

const cachedProducts = cached(queryProducts, "products-v1");

export function getProducts({ tab, category, limit }: Query): Promise<Product[]> {
  return cachedProducts(tab, category, limit);
}

/** Item counts for the header dialogue ("今日發現 N 件…"). */
export const getCounts = cached(async (): Promise<{ drops: number; goldbox: number }> => {
  const db = publicClient();
  const [drops, goldbox] = await Promise.all([
    db.from("products").select("product_id", { count: "exact", head: true }).eq("is_active", true).eq("is_historical_low", true),
    db.from("products").select("product_id", { count: "exact", head: true }).eq("is_active", true).eq("current_source", "goldbox"),
  ]);
  return { drops: drops.count ?? 0, goldbox: goldbox.count ?? 0 };
}, "counts-v1");

export const getCategories = cached(async (): Promise<string[]> => {
  const { data, error } = await publicClient()
    .from("products")
    .select("category_name")
    .eq("is_active", true)
    .not("category_name", "is", null)
    .limit(5000)
    .overrideTypes<{ category_name: string }[], { merge: false }>();
  if (error) throw new Error(`categories query failed: ${error.message}`);
  const counts = new Map<string, number>();
  for (const r of data ?? []) counts.set(r.category_name, (counts.get(r.category_name) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}, "categories-v1");

export const getLastUpdated = cached(async (): Promise<string | null> => {
  const { data } = await publicClient()
    .from("products")
    .select("last_seen_at")
    .order("last_seen_at", { ascending: false })
    .limit(1)
    .overrideTypes<{ last_seen_at: string }[], { merge: false }>();
  return data?.[0]?.last_seen_at ?? null;
}, "last-updated-v1");
