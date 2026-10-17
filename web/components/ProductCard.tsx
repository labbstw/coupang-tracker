import { ChevronDown, Rocket, ShoppingCart, TrendingDown, Truck } from "lucide-react";
import { foldLabel, twd } from "@/lib/format";
import type { Product } from "@/lib/types";

function PriceRange({ p }: { p: Product }) {
  const min = Math.min(p.lowest_price, p.current_price);
  const max = Math.max(p.reference_price, p.current_price);
  const pos = max === min ? 0 : ((p.current_price - min) / (max - min)) * 100;
  return (
    <details className="group mt-2 text-xs text-gray-500">
      <summary className="flex cursor-pointer list-none items-center gap-1 select-none">
        <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" aria-hidden />
        價格區間
      </summary>
      <div className="mt-2">
        <div className="relative h-1.5 rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-rose-400">
          <span
            className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-gray-900 shadow"
            style={{ left: `${pos}%` }}
          />
        </div>
        <div className="mt-1.5 flex justify-between tabular-nums">
          <span>本站最低 {twd(min)}</span>
          <span>參考高點 {twd(max)}</span>
        </div>
      </div>
    </details>
  );
}

export default function ProductCard({ p }: { p: Product }) {
  const saved = p.reference_price - p.current_price;
  const hasDiscount = saved > 0;
  const showFirstPurchase = p.first_purchase_price !== null && p.first_purchase_price < p.current_price;
  const href =
    `/api/go/${p.product_id}` +
    (p.latest_affiliate_url ? `?fallback_url=${encodeURIComponent(p.latest_affiliate_url)}` : "");

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
      <div className="relative aspect-square bg-gray-100">
        {p.product_image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.product_image}
            alt={p.product_name}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        )}
        <div className="absolute top-2 left-2 flex flex-col items-start gap-1">
          {p.is_historical_low && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white shadow">
              <TrendingDown className="h-3 w-3" aria-hidden />
              創本站史低
            </span>
          )}
        </div>
        <div className="absolute right-2 bottom-2 flex gap-1">
          {p.is_rocket && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              <Rocket className="h-3 w-3" aria-hidden />
              火箭
            </span>
          )}
          {p.is_free_shipping && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              <Truck className="h-3 w-3" aria-hidden />
              免運
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-3">
        <h3 className="line-clamp-2 min-h-[2.5rem] text-sm leading-5 font-medium text-gray-900">{p.product_name}</h3>

        <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
          <span className="text-2xl font-extrabold tracking-tight text-rose-600 tabular-nums">{twd(p.current_price)}</span>
          {hasDiscount && (
            <span className="text-xs text-gray-400 line-through tabular-nums">參考價 {twd(p.reference_price)}</span>
          )}
        </div>

        {hasDiscount && (
          <div className="mt-1 flex flex-wrap gap-1">
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800 tabular-nums">
              立省 {twd(saved)}（{foldLabel(p.current_price, p.reference_price)}）
            </span>
          </div>
        )}

        {showFirstPurchase && (
          <p className="mt-1 text-[11px] text-violet-700 tabular-nums">新戶首購價 {twd(p.first_purchase_price!)}</p>
        )}
        {p.unit_price !== null && p.unit_type && (
          <p className="mt-0.5 text-[11px] text-gray-400 tabular-nums">
            約 {p.unit_price < 10 ? p.unit_price.toFixed(2) : Math.round(p.unit_price)} 元／{p.unit_type}
          </p>
        )}

        <PriceRange p={p} />

        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer sponsored nofollow"
          className="mt-3 inline-flex min-h-11 items-center justify-center gap-1 rounded-xl bg-rose-600 px-2 text-[13px] font-bold whitespace-nowrap text-white active:scale-[0.98] active:bg-rose-700 sm:text-sm"
        >
          <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden />
          前往酷澎搶購 ➔
        </a>
      </div>
    </article>
  );
}
