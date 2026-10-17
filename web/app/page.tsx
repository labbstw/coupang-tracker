import Link from "next/link";
import { Flame, Zap } from "lucide-react";
import ProductCard from "@/components/ProductCard";
import { formatTaipei } from "@/lib/format";
import { getCategories, getLastUpdated, getProducts, PAGE_SIZE } from "@/lib/products";
import type { Tab } from "@/lib/types";

type SP = Record<string, string | string[] | undefined>;

const TABS: { id: Tab; label: string; Icon: typeof Flame }[] = [
  { id: "drops", label: "今日史低", Icon: Flame },
  { id: "goldbox", label: "Goldbox會員破盤", Icon: Zap },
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

  const [rows, categories, updatedAt] = await Promise.all([
    getProducts({ tab, category, limit: limit + 1 }),
    getCategories(),
    getLastUpdated(),
  ]);
  const hasMore = rows.length > limit;
  const products = rows.slice(0, limit);

  return (
    <main className="mx-auto max-w-6xl px-3 pb-16 sm:px-6">
      <header className="pt-5 pb-3">
        <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
          <span className="text-rose-600">酷澎</span>史低狙擊
        </h1>
        <p className="mt-1 text-xs text-gray-500">
          最後更新時間：{formatTaipei(updatedAt)}（台灣時間，每日更新兩次）
        </p>
      </header>

      <nav aria-label="商品類型" className="sticky top-0 z-10 -mx-3 bg-[var(--bg)]/95 px-3 py-2 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {TABS.map(({ id, label, Icon }) => (
            <Link
              key={id}
              href={href({ tab: id === "drops" ? undefined : id, category })}
              aria-current={id === tab ? "page" : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold ${
                id === tab ? "bg-gray-900 text-white" : "bg-white text-gray-700 ring-1 ring-black/10"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </Link>
          ))}
        </div>

        {categories.length > 0 && (
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
            <Link
              href={href({ tab: tabParam })}
              className={`shrink-0 rounded-full px-3 py-1 text-xs ${
                !category ? "bg-rose-600 text-white" : "bg-white text-gray-600 ring-1 ring-black/10"
              }`}
            >
              全部分類
            </Link>
            {categories.slice(0, 40).map((c) => (
              <Link
                key={c}
                href={href({ tab: tabParam, category: c })}
                className={`shrink-0 rounded-full px-3 py-1 text-xs ${
                  c === category ? "bg-rose-600 text-white" : "bg-white text-gray-600 ring-1 ring-black/10"
                }`}
              >
                {c}
              </Link>
            ))}
          </div>
        )}
      </nav>

      {products.length === 0 ? (
        <div className="mt-10 rounded-2xl bg-white p-8 text-center text-sm text-gray-500 ring-1 ring-black/5">
          {tab === "drops" && !category
            ? "目前還沒有符合條件的史低商品。本站剛開始記錄價格，需要累積幾天資料後才會出現，可以先看看「Goldbox會員破盤」。"
            : "這個分類目前沒有符合條件的商品，換個分類試試。"}
        </div>
      ) : (
        <>
          <p className="mt-3 text-xs text-gray-500">共顯示 {products.length} 件{hasMore ? "以上" : ""}</p>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p.product_id} p={p} />
            ))}
          </div>
          {hasMore && (
            <div className="mt-6 text-center">
              {/* scroll={false}: stay where the reader is and just append more cards below */}
              <Link
                href={href({ tab: tabParam, category, limit: String(limit + PAGE_SIZE) })}
                scroll={false}
                className="inline-flex min-h-11 items-center rounded-xl bg-white px-6 text-sm font-semibold ring-1 ring-black/10"
              >
                載入更多
              </Link>
            </div>
          )}
        </>
      )}

      <footer className="mt-12 space-y-1.5 border-t border-black/5 pt-4 text-center text-[11px] leading-5 text-gray-400">
        <p>
          本站透過酷澎合作夥伴計畫提供商品資訊，點擊購買我們可能會獲得分潤佣金，但不影響您的購買價格。
        </p>
        <p>「本站史低」指本站開始記錄以來的最低價，不代表酷澎全時段最低價；價格以酷澎頁面即時顯示為準。</p>
        <p>商品名稱、圖片與價格版權屬酷澎所有。本站價格為排程擷取之快照，實際價格與庫存以酷澎頁面為準。</p>
      </footer>
    </main>
  );
}
