import { publicClient } from "./supabase";
import type { Product, Tab } from "./types";

/**
 * No server-side data cache: unstable_cache serves the expired copy to the first visitor after it
 * lapses (stale-while-revalidate), which showed old prices until a second reload. The queries are
 * small, and /api/shelf is still cached at the edge per sync version.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const cached = <A extends unknown[], R>(fn: (...args: A) => Promise<R>, _key: string) => fn;

const COLUMNS =
  "product_id, product_name, category_name, product_image, is_rocket, is_free_shipping, current_price, " +
  "current_source, first_purchase_price, reference_price, lowest_price, highest_price, discount_rate, " +
  "is_mispriced, is_historical_low, is_big_drop, mispriced_from, compare_price, price_changed_at, " +
  "unit_price, unit_type";

/** Which column marks each label tab. */
const LABEL: Record<Exclude<Tab, "all">, string> = {
  mispriced: "is_mispriced",
  lows: "is_historical_low",
  drops: "is_big_drop",
};

const PAGE = 1000; // PostgREST returns at most 1000 rows per request

/** Every active item of a tab, best deals first. The browser filters by category and pages locally. */
async function queryShelf(tab: Tab): Promise<Product[]> {
  const rows: Product[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = publicClient().from("products").select(COLUMNS).eq("is_active", true);
    // "all" = anything with at least one label; ordinary prices are never listed
    query = tab === "all" ? query.or("is_mispriced.eq.true,is_historical_low.eq.true,is_big_drop.eq.true") : query.eq(LABEL[tab], true);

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

export const getShelf = cached(queryShelf, "shelf-v5");

export type Counts = Record<Exclude<Tab, "all">, number>;

/** Item counts per label for the header. */
export const getCounts = cached(async (): Promise<Counts> => {
  const db = publicClient();
  const count = (column: string) =>
    db.from("products").select("product_id", { count: "exact", head: true }).eq("is_active", true).eq(column, true);
  const [mispriced, lows, drops] = await Promise.all([count(LABEL.mispriced), count(LABEL.lows), count(LABEL.drops)]);
  return { mispriced: mispriced.count ?? 0, lows: lows.count ?? 0, drops: drops.count ?? 0 };
}, "counts-v2");

export const getLastUpdated = cached(async (): Promise<string | null> => {
  const { data } = await publicClient()
    .from("products")
    .select("last_seen_at")
    .order("last_seen_at", { ascending: false })
    .limit(1)
    .overrideTypes<{ last_seen_at: string }[], { merge: false }>();
  return data?.[0]?.last_seen_at ?? null;
}, "last-updated-v1");
