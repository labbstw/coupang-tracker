import Link from "next/link";
import PixelIcon from "@/components/PixelIcon";
import ProductCard from "@/components/ProductCard";
import { formatTaipei } from "@/lib/format";
import { getCategories, getCounts, getLastUpdated, getProducts, PAGE_SIZE } from "@/lib/products";
import type { Tab } from "@/lib/types";

type SP = Record<string, string | string[] | undefined>;

const TABS: { id: Tab; label: string }[] = [
  { id: "drops", label: "📉 史低暴擊" },
  { id: "goldbox", label: "⚡ 限時 Goldbox" },
  { id: "all", label: "全部" },
];

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function href(params: Record<string, string | undefined>) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
  const s = qs.toString();
  return s ? `/?${s}` : "/";
}

export default async function Home({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.id === first(sp.tab)) ? (first(sp.tab) as Tab) : "drops";
  const category = first(sp.category)?.slice(0, 40) || undefined;
  const limit = Math.min(Math.max(Number(first(sp.limit)) || PAGE_SIZE, PAGE_SIZE), PAGE_SIZE * 10);
  const tabParam = tab === "drops" ? undefined : tab;

  const [rows, categories, updatedAt, counts] = await Promise.all([
    getProducts({ tab, category, limit: limit + 1 }),
    getCategories(),
    getLastUpdated(),
    getCounts(),
  ]);
  const hasMore = rows.length > limit;
  const products = rows.slice(0, limit);

  const greeting =
    counts.drops > 0
      ? `勇者！今日發現 ${counts.drops} 件創歷史新低的隱藏道具！`
      : `勇者！史低道具還在累積中，先看看今日 ${counts.goldbox} 件 Goldbox 破盤道具！`;

  return (
    <main className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      {/* ── Shop sign ─────────────────────────────────────────── */}
      <header className="pt-6 pb-4 sm:pt-10">
        <div className="flex items-center gap-3 sm:gap-4">
          <PixelIcon name="hero" size={56} label="勇者" className="sm:h-[72px] sm:w-[72px]" />
          <div>
            <p className="font-pixel-en text-[10px] tracking-wider text-sub sm:text-xs">COUPANG QUEST</p>
            <h1 className="font-pixel mt-1 text-2xl leading-none sm:text-3xl">酷澎尋寶屋</h1>
          </div>        </div>

        <div className="px-dialog mt-5 bg-white px-4 py-3">
          <p className="font-pixel text-sm leading-6 sm:text-base">
            <span className="px-blink mr-1">▶</span>
            {greeting}
          </p>
        </div>

        <p className="px-dotted font-pixel-en mt-3 inline-block px-2 py-1.5 text-[9px] leading-none text-sub sm:text-[10px]">
          STATUS: UPDATED {formatTaipei(updatedAt)}
        </p>
      </header>

      {/* ── Inventory filter bar ──────────────────────────────── */}
      <nav aria-label="道具分類" className="sticky top-0 z-10 -mx-4 bg-paper/95 px-4 pt-2 pb-3 sm:-mx-6 sm:px-6">
        <div className="no-scrollbar flex gap-3 overflow-x-auto px-0.5 pt-0.5 pb-2">
          {TABS.map(({ id, label }) => (
            <Link
              key={id}
              href={href({ tab: id === "drops" ? undefined : id, category })}
              aria-current={id === tab ? "page" : undefined}
              className={`px-box px-press font-pixel shrink-0 px-4 py-2 text-sm ${
                id === tab ? "px-pressed bg-gold" : "bg-white"
              }`}
            >
              {label}
            </Link>
          ))}
        </div>

        {categories.length > 0 && (
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-0.5 pt-1 pb-1.5">
            <Link
              href={href({ tab: tabParam })}
              className={`font-pixel shrink-0 border-2 border-ink px-2.5 py-1 text-xs ${
                !category ? "bg-hp text-white" : "bg-white text-ink"
              }`}
            >
              全部分類
            </Link>
            {categories.slice(0, 40).map((c) => (
              <Link
                key={c}
                href={href({ tab: tabParam, category: c })}
                className={`font-pixel shrink-0 border-2 border-ink px-2.5 py-1 text-xs ${
                  c === category ? "bg-hp text-white" : "bg-white text-ink"
                }`}
              >
                {c}
              </Link>
            ))}
          </div>
        )}
      </nav>

      {/* ── Item shelf ────────────────────────────────────────── */}
      {products.length === 0 ? (
        <div className="px-box mt-8 flex flex-col items-center gap-3 bg-white px-6 py-10 text-center">
          <PixelIcon name="sparkle" size={40} />
          <p className="font-pixel text-sm leading-6 text-sub">
            {tab === "drops" && !category
              ? "史低道具還在累積中……本站剛開始記錄價格，需要幾天才會出現。先去「⚡ 限時 Goldbox」逛逛吧！"
              : "這個分類目前沒有道具，換個分類試試。"}
          </p>
        </div>
      ) : (
        <>
          <p className="font-pixel mt-4 text-xs text-sub">
            ITEMS × {products.length}
            {hasMore ? "+" : ""}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4 lg:gap-8">
            {products.map((p, i) => (
              <ProductCard key={p.product_id} p={p} eager={i < 4} />
            ))}
          </div>
          {hasMore && (
            <div className="mt-10 text-center">
              {/* scroll={false}: stay where the reader is and just append more cards below */}
              <Link
                href={href({ tab: tabParam, category, limit: String(limit + PAGE_SIZE) })}
                scroll={false}
                className="px-box px-press font-pixel inline-flex min-h-11 items-center gap-2 bg-white px-6 text-sm hover:bg-gold"
              >
                ▼ 載入更多道具
              </Link>
            </div>
          )}
        </>
      )}

      <footer className="px-dotted mt-14 space-y-1.5 px-4 py-4 text-center text-[11px] leading-5 text-sub">
        <p>本站透過酷澎合作夥伴計畫提供商品資訊，點擊購買我們可能會獲得分潤佣金，但不影響您的購買價格。</p>
        <p>「本站史低」指本站開始記錄以來的最低價，不代表酷澎全時段最低價；價格以酷澎頁面即時顯示為準。</p>
        <p>商品名稱、圖片與價格版權屬酷澎所有。本站價格為排程擷取之快照，實際價格與庫存以酷澎頁面為準。</p>
        <p>
          像素圖示：
          <a href="https://dotown.maeda-design-room.net/" target="_blank" rel="noopener noreferrer" className="underline">
            DOTOWN
          </a>
        </p>
      </footer>
    </main>
  );
}
