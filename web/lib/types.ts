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
  is_historical_low: boolean;
  unit_price: number | null;
  unit_type: string | null;
};

export type Tab = "drops" | "goldbox" | "all";

export const TABS: { id: Tab; label: string }[] = [
  { id: "drops", label: "📉 史低搜查" },
  { id: "goldbox", label: "⚡ WOW!限時Goldbox" },
  { id: "all", label: "全部" },
];

export const isTab = (v: unknown): v is Tab => TABS.some((t) => t.id === v);
