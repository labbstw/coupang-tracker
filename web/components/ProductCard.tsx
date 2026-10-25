import PixelIcon from "./PixelIcon";
import ProductImage from "./ProductImage";
import ShareButton from "./ShareButton";
import { percentOff, thumbnailUrl, twd, unitPriceLabel } from "@/lib/format";
import type { Product } from "@/lib/types";

function PriceRange({ p, firstPurchase }: { p: Product; firstPurchase: number | null }) {
  const min = Math.min(p.lowest_price, p.current_price);
  const max = Math.max(p.highest_price ?? p.reference_price, p.reference_price, p.current_price);
  const pos = max === min ? 0 : ((p.current_price - min) / (max - min)) * 100;
  return (
    <details className="group mt-1.5 text-[11px] text-sub">
      <summary className="font-pixel inline-flex cursor-pointer list-none items-center gap-1 select-none">
        <span className="inline-block transition-transform group-open:rotate-90">▶</span>
        價格區間
      </summary>
      <div className="mt-2">
        <div className="relative h-3 border-2 border-ink bg-white">
          {/* 8 blocky segments, filled up to the current price */}
          <div className="absolute inset-0 grid grid-cols-8 gap-px p-px">
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className={(i + 0.5) * 12.5 <= pos ? "bg-gold" : "bg-sand/50"} />
            ))}
          </div>
          <span
            className="absolute -top-1.5 h-4 w-1.5 -translate-x-1/2 bg-ink"
            style={{ left: `${pos}%` }}
            aria-hidden
          />
        </div>
        <div className="font-pixel mt-1.5 flex justify-between tabular-nums">
          <span>最低 {twd(min)}</span>
          <span>高點 {twd(max)}</span>
        </div>
        {firstPurchase !== null && (
          <p className="font-pixel mt-1 tabular-nums">新戶首購價 {twd(firstPurchase)}</p>
        )}
      </div>
    </details>
  );
}

export default function ProductCard({ p, eager = false }: { p: Product; eager?: boolean }) {
  // compare with the normal price; when that is no higher (e.g. the price fell and the normal price
  // followed it), fall back to the highest price on record so a real drop still shows its saving
  const base = p.reference_price > p.current_price ? p.reference_price : (p.highest_price ?? 0);
  const saved = base - p.current_price;
  const hasDiscount = saved > 0;
  const off = hasDiscount ? percentOff(p.current_price, base) : 0;
  const showFirstPurchase = p.first_purchase_price !== null && p.first_purchase_price < p.current_price;
  // /api/go looks up the stored affiliate link itself (and refreshes it when stale)
  const href = `/api/go/${p.product_id}`;

  return (
    <article className="px-box flex flex-col bg-white">
      <div className="relative aspect-square border-b-2 border-ink bg-white p-4">
        {p.product_image && (
          <ProductImage
            thumb={thumbnailUrl(p.product_image)}
            original={p.product_image}
            alt={p.product_name}
            eager={eager}
          />
        )}

        <div className="absolute top-2 left-2 flex flex-col items-start gap-1">
          {p.is_historical_low ? (
            <span className="font-pixel inline-flex items-center gap-1 border-2 border-hp bg-hp-bg px-1.5 py-0.5 text-[11px] leading-none text-hp">
              <PixelIcon name="crown" size={14} />
              史低暴擊{off > 0 && <span className="font-pixel-en text-[9px]">-{off}%</span>}
            </span>
          ) : (
            off > 0 && (
              <span className="font-pixel-en border-2 border-ink bg-gold px-1.5 py-1 text-[9px] leading-none text-ink">
                -{off}%
              </span>
            )
          )}
        </div>

        <div className="absolute right-2 bottom-2 flex gap-1">
          {p.is_rocket && (
            <span className="font-pixel border-2 border-sky bg-sky-bg px-1 py-px text-[10px] leading-tight text-sky">
              火箭
            </span>
          )}
          {p.is_free_shipping && (
            <span className="font-pixel border-2 border-mint bg-mint-bg px-1 py-px text-[10px] leading-tight text-mint-ink">
              免運
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        {/* product names stay in the readable body font */}
        <h3 className="line-clamp-2 min-h-[2.5rem] text-[13px] leading-5 text-ink sm:text-sm">{p.product_name}</h3>

        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className={`font-pixel text-2xl leading-none tabular-nums ${hasDiscount ? "text-hp" : "text-ink"}`}>
            <span className="mr-0.5 text-xs">NT$</span>
            {Math.round(p.current_price).toLocaleString("en-US")}
          </span>
          {hasDiscount && (
            <span className="font-pixel text-xs text-sub line-through tabular-nums">{twd(base)}</span>
          )}
        </div>

        <div className="mt-1.5 flex flex-wrap gap-1">
          {hasDiscount && (
            <span className="font-pixel inline-flex items-center gap-1 border-2 border-mint bg-mint-bg px-1.5 py-0.5 text-[11px] leading-none text-mint-ink tabular-nums">
              <PixelIcon name="coins" size={12} />
              現省 {twd(saved)}
            </span>
          )}
          {p.unit_price !== null && p.unit_type && (
            <span className="bg-paper px-1.5 py-0.5 text-[10px] text-sub tabular-nums">
              {unitPriceLabel(p.unit_price, p.unit_type)}
            </span>
          )}
        </div>

        <PriceRange p={p} firstPurchase={showFirstPurchase ? p.first_purchase_price : null} />

        <div className="mt-auto pt-2">
          <div className="mb-1.5 flex justify-end">
            <ShareButton
              productId={p.product_id}
              name={p.product_name}
              price={p.current_price}
              referencePrice={hasDiscount ? base : p.reference_price}
              isHistoricalLow={p.is_historical_low}
            />
          </div>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer sponsored nofollow"
            className="px-box px-press font-pixel flex min-h-11 items-center justify-center gap-1.5 bg-white px-2 text-sm whitespace-nowrap text-ink hover:bg-gold"
          >
            ▶ 前往酷澎 <span className="font-pixel-en text-[10px]">GO</span>
          </a>
        </div>
      </div>
    </article>
  );
}
