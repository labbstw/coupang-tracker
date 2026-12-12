/** What the shelf needs per item (kept small: the whole tab is sent to the browser). */
export type Product = {
  product_id: number;
  product_name: string;
  category_name: string | null;
  product_image: string | null;
  is_rocket: boolean;
  is_free_shipping: boolean;
  current_price: number;
  current_source: "goldbox" | "event" | "hot" | "pl" | "search";
  first_purchase_price: number | null;
  reference_price: number;
  highest_price: number | null;
  lowest_price: number;
  discount_rate: number | null;
  /** 疑似標錯價: price halved within an hour */
  is_mispriced: boolean;
  /** 歷史新低: lower than the lowest price of the 30 days before */
  is_historical_low: boolean;
  /** 大降價: at least 40% below the most common price of the last 7 days */
  is_big_drop: boolean;
  mispriced_from: number | null;
  /** the struck-through price: whichever price triggered the strongest label */
  compare_price: number | null;
  price_changed_at: string | null;
  unit_price: number | null;
  unit_type: string | null;
};

export type Tab = "all" | "mispriced" | "lows" | "drops";

export const DEFAULT_TAB: Tab = "all";

export const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "mispriced", label: "🚨 疑似標錯價" },
  { id: "lows", label: "📉 歷史新低" },
  { id: "drops", label: "🔻 大降價" },
];

export const isTab = (v: unknown): v is Tab => TABS.some((t) => t.id === v);
