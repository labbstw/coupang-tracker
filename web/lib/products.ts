import { unstable_cache } from "next/cache";
import { publicClient } from "./supabase";
import type { Product, Tab } from "./types";

/**
 * Prices change only when the collector runs (twice a day), so query results are cached for a few
 * minutes. Tab/category switches are then served without a round trip to the database.
 */
const CACHE_SECONDS = 60;
const cached = <A extends unknown[], R>(fn: (...args: A) => Promise<R>, key: string) =>
  unstable_cache(fn, [key], { revalidate: CACHE_SECONDS, tags: ["products"] });

const COLUMNS =
  "product_id, product_name, category_name, product_image, is_rocket, is_free_shipping, current_price, " +
  "current_source, first_purchase_price, reference_price, lowest_price, highest_price, discount_rate, is_historical_low, " +
  "unit_price, unit_type";

const PAGE = 1000; // PostgREST returns at most 1000 rows per request

/** Every active item of a tab, best deals first. The browser filters by category and pages locally. */
async function queryShelf(tab: Tab): Promise<Product[]> {
  const rows: Product[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = publicClient().from("products").select(COLUMNS).eq("is_active", true);
    if (tab === "drops") query = query.eq("is_historical_low", true);
    else if (tab === "goldbox") query = query.eq("current_source", "goldbox");
    else query = query.or("is_historical_low.eq.true,current_source.eq.goldbox"); // "all": never list ordinary prices

    const { data, error } = await query
      .order("discount_rate", { ascending: false, nullsFirst: false })
      .order("product_id", { ascending: true })
      .range(from, from + PAGE - 1)
      .overrideTypes<Product[], { merge: false }>();
    if (error) throw new Error(`products query failed: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

export const getShelf = cached(queryShelf, "shelf-v4");

/** Item counts for the header dialogue ("今日發現 N 件…"). */
export const getCounts = cached(async (): Promise<{ drops: number; goldbox: number }> => {
  const db = publicClient();
  const [drops, goldbox] = await Promise.all([
    db.from("products").select("product_id", { count: "exact", head: true }).eq("is_active", true).eq("is_historical_low", true),
    db.from("products").select("product_id", { count: "exact", head: true }).eq("is_active", true).eq("current_source", "goldbox"),
  ]);
  return { drops: drops.count ?? 0, goldbox: goldbox.count ?? 0 };
}, "counts-v1");

export const getLastUpdated = cached(async (): Promise<string | null> => {
  const { data } = await publicClient()
    .from("products")
    .select("last_seen_at")
    .order("last_seen_at", { ascending: false })
    .limit(1)
    .overrideTypes<{ last_seen_at: string }[], { merge: false }>();
  return data?.[0]?.last_seen_at ?? null;
}, "last-updated-v1");
