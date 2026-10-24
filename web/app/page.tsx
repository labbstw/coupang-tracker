import Shelf from "@/components/Shelf";
import { categoriesOf, PAGE_SIZE } from "@/lib/shelf";
import { formatTaipei } from "@/lib/format";
import { getCounts, getLastUpdated, getShelf } from "@/lib/products";
import { isTab, type Tab } from "@/lib/types";

type SP = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function Home({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab: Tab = isTab(first(sp.tab)) ? (first(sp.tab) as Tab) : "drops";
  const category = first(sp.category)?.slice(0, 40) || undefined;

  const [items, updatedAt, counts] = await Promise.all([getShelf(tab), getLastUpdated(), getCounts()]);
  // Ship only the first screenful with the page; the browser fetches the full tab right after.
  const filtered = category ? items.filter((p) => p.category_name === category) : items;
  const initial = { tab, category, items: filtered.slice(0, PAGE_SIZE), total: filtered.length, categories: categoriesOf(items), version: updatedAt ?? "" };
  const updated = formatTaipei(updatedAt); // "2026-10-18 09:08"

  const greeting =
    counts.drops > 0
      ? `尋寶者！今日發現 ${counts.drops} 件創歷史新低的隱藏寶藏！`
      : `尋寶者！今日未發現史低寶藏，先看看今日 ${counts.goldbox} 件 Goldbox 破盤道具吧！`;

  return (
    <main className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      {/* ── Shop sign ─────────────────────────────────────────── */}
      <header className="pt-2 pb-2 sm:pt-3">
        <div className="flex items-center gap-2 sm:gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/pixel/mascot.png"
            width={308}
            height={160}
            alt="柴犬店長與寶箱"
            className="h-[42px] w-auto shrink-0 sm:h-[68px]"
          />
          <div className="min-w-0">
            <p className="font-pixel-en text-[8px] tracking-wider whitespace-nowrap text-sub sm:text-[10px]">
              COUPANG QUEST
            </p>
            {/* tilted red block + hard shadow; sized down on phones so it fits beside the mascot and status box */}
            <h1 className="font-pixel mt-1.5 flex items-center gap-1 text-base leading-none tracking-wider whitespace-nowrap text-[#222222] sm:gap-1.5 sm:text-2xl md:text-3xl">
              <span>酷澎</span>
              <span className="inline-block -rotate-2 border-2 border-[#222222] bg-[#FF3B30] px-1 py-0.5 text-white shadow-[2px_2px_0px_0px_#222222] sm:px-2 sm:shadow-[3px_3px_0px_0px_#222222]">
                史低
              </span>
              <span>搜查屋</span>
            </h1>
          </div>
          {/* system status bar, pinned to the top-right corner */}
          <p className="px-dotted font-pixel-en ml-auto shrink-0 px-1.5 py-1 text-right text-[8px] leading-[1.35] text-sub sm:text-[10px]">
            UPDATED
            <br />
            {/* phones: drop the year so the title has room */}
            <span className="hidden sm:inline">{updated.slice(0, 5)}</span>
            {updated.slice(5)}
          </p>
        </div>

        <div className="px-dialog mt-2 bg-white px-3 py-2">
          <p className="font-pixel text-[13px] leading-5 sm:text-sm">
            <span className="px-blink mr-1">▶</span>
            {greeting}
          </p>
        </div>
      </header>

      <Shelf initial={initial} />

      <footer className="px-dotted mt-8 space-y-1 px-4 py-3 text-center text-[11px] leading-5 text-sub">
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
