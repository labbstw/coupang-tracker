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
  lowest_price: number;
  discount_rate: number | null;
  is_historical_low: boolean;
  latest_affiliate_url: string | null;
  unit_price: number | null;
  unit_type: string | null;
  last_seen_at: string;
};

export type Tab = "drops" | "goldbox" | "rocket";
