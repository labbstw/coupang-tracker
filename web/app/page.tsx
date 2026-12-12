import Shelf from "@/components/Shelf";
import { categoriesOf, PAGE_SIZE } from "@/lib/shelf";
import { formatTaipei } from "@/lib/format";
import { getCounts, getLastUpdated, getShelf } from "@/lib/products";
import { DEFAULT_TAB, isTab, type Tab } from "@/lib/types";
import LabelBadge, { LABEL_RULE, type Label } from "@/components/LabelBadge";

const LEGEND: Label[] = ["mispriced", "lows", "drops"];

type SP = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function Home({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab: Tab = isTab(first(sp.tab)) ? (first(sp.tab) as Tab) : DEFAULT_TAB;
  const category = first(sp.category)?.slice(0, 40) || undefined;

  const [items, updatedAt, counts] = await Promise.all([getShelf(tab), getLastUpdated(), getCounts()]);
  // Ship only the first screenful with the page; the browser fetches the full tab right after.
  const filtered = category ? items.filter((p) => p.category_name === category) : items;
  const initial = { tab, category, items: filtered.slice(0, PAGE_SIZE), total: filtered.length, categories: categoriesOf(items), version: updatedAt ?? "" };
  const updated = formatTaipei(updatedAt); // "2026-10-18 09:08"

  const found = counts.mispriced + counts.lows + counts.drops;
  const greeting =
    found > 0
      ? `雷達鎖定！疑似標錯價 ${counts.mispriced} 件、歷史新低 ${counts.lows} 件、大降價 ${counts.drops} 件，看到就要快！`
      : "雷達掃描中…… 目前沒有標錯價、歷史新低或大降價，每小時會再掃一次。";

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
          <p className="text-[13px] leading-5 text-sub sm:text-sm">每小時掃描酷澎標錯價、歷史新低和大降價。</p>
          <ul className="mt-2 space-y-1.5">
            {LEGEND.map((label) => (
              <li key={label} className="flex items-center gap-2 text-[12px] leading-4 sm:text-[13px]">
                <LabelBadge label={label} className="w-[6.5rem] justify-center" />
                <span>{LABEL_RULE[label]}</span>
              </li>
            ))}
          </ul>
          <p className="font-pixel mt-2 border-t-2 border-dotted border-sand pt-2 text-[13px] leading-5 sm:text-sm">
            <span className="px-blink mr-1">▶</span>
            {greeting}
          </p>
        </div>
      </header>

      <Shelf initial={initial} />

      <footer className="px-dotted mt-8 space-y-1 px-4 py-3 text-center text-[11px] leading-5 text-sub">
        <p>本站透過酷澎合作夥伴計畫提供商品資訊，點擊購買我們可能會獲得分潤佣金，但不影響您的購買價格。</p>
        <p>
          三種標籤都只依本站每小時記錄的價格判斷：「歷史新低」指比本站近 30 天記錄的最低價還低，不代表酷澎全時段最低價；「疑似標錯價」不保證酷澎會出貨。價格以酷澎頁面即時顯示為準。
        </p>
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
