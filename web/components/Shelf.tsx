"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import PixelIcon from "./PixelIcon";
import ProductCard from "./ProductCard";
import { categoriesOf, PAGE_SIZE } from "@/lib/shelf";
import { DEFAULT_TAB, isTab, TABS, type Product, type Tab } from "@/lib/types";

function href(tab: Tab, category?: string) {
  const qs = new URLSearchParams();
  if (tab !== DEFAULT_TAB) qs.set("tab", tab);
  if (category) qs.set("category", category);
  const s = qs.toString();
  return s ? `/?${s}` : "/";
}

/** Let ctrl/cmd/middle-click open a new tab as usual; handle plain clicks in place. */
const isPlainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

type Initial = { tab: Tab; category?: string; items: Product[]; total: number; categories: string[]; version: string };

/**
 * Tabs, categories and paging all happen in the browser. The page ships the first screenful; the full
 * tab (and then the other tabs) are fetched in the background, so switching only re-filters local data.
 */
export default function Shelf({ initial }: { initial: Initial }) {
  const [tab, setTab] = useState<Tab>(initial.tab);
  const [category, setCategory] = useState<string | undefined>(initial.category);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [shelves, setShelves] = useState<Partial<Record<Tab, Product[]>>>({});
  const requested = useRef(new Set<Tab>()); // fetched or in flight

  const load = useCallback(async (t: Tab) => {
    if (requested.current.has(t)) return;
    requested.current.add(t);
    try {
      // version = last sync time: the URL changes exactly when new prices arrive, so no stale edge copy is reused
      const res = await fetch(`/api/shelf?tab=${t}&v=${encodeURIComponent(initial.version)}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const items: Product[] = await res.json();
      setShelves((s) => ({ ...s, [t]: items }));
    } catch {
      requested.current.delete(t); // allow a retry on the next switch
    }
  }, [initial.version]);

  // Full current tab right away, the other tabs once the page is idle.
  useEffect(() => {
    load(initial.tab);
    const warm = () => TABS.forEach(({ id }) => id !== initial.tab && load(id));
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    if (ric) ric(warm);
    else setTimeout(warm, 800);
  }, [initial.tab, load]);

  // A page restored from the back/forward cache or an old background tab must not show old prices.
  useEffect(() => {
    const opened = Date.now();
    // reopened tab / back-forward navigation: the browser may hand back an old copy, so reload once
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav?.type === "back_forward") window.location.reload();
    const onShow = (e: PageTransitionEvent) => e.persisted && window.location.reload();
    const onVisible = () => document.visibilityState === "visible" && Date.now() - opened > 10 * 60_000 && window.location.reload();
    window.addEventListener("pageshow", onShow);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("pageshow", onShow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // Browser back/forward
  useEffect(() => {
    const onPop = () => {
      const qs = new URLSearchParams(window.location.search);
      const t = qs.get("tab");
      setTab(isTab(t) ? t : DEFAULT_TAB);
      setCategory(qs.get("category") || undefined);
      setLimit(PAGE_SIZE);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const full = shelves[tab];
  // Until the full tab arrives, the server-rendered first screenful stands in for the initial view.
  const usePreview = !full && tab === initial.tab && category === initial.category;

  const categories = useMemo(
    () => (full ? categoriesOf(full) : tab === initial.tab ? initial.categories : []),
    [full, tab, initial],
  );
  const filtered = useMemo(
    () => (full ? full.filter((p) => !category || p.category_name === category) : usePreview ? initial.items : null),
    [full, category, usePreview, initial.items],
  );
  const total = full ? (filtered?.length ?? 0) : usePreview ? initial.total : 0;
  const visible = (filtered ?? []).slice(0, limit);

  function go(e: MouseEvent, nextTab: Tab, nextCategory?: string) {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    if (!shelves[nextTab]) load(nextTab);
    setTab(nextTab);
    setCategory(nextCategory);
    setLimit(PAGE_SIZE);
    window.history.pushState(null, "", href(nextTab, nextCategory));
  }

  // keep the selected category only if it exists in the destination tab
  const keepCategory = (t: Tab) => {
    const list = shelves[t];
    return category && (!list || list.some((p) => p.category_name === category)) ? category : undefined;
  };

  return (
    <>
      {/* ── Inventory tabs (sticky) ───────────────────────────── */}
      <nav aria-label="道具分類" className="sticky top-0 z-10 -mx-4 bg-paper/95 px-4 pt-1 pb-1 sm:-mx-6 sm:px-6">
        <div className="no-scrollbar flex gap-2.5 overflow-x-auto px-0.5 pt-0.5 pb-1.5">
          {TABS.map(({ id, label }) => (
            <a
              key={id}
              href={href(id, keepCategory(id))}
              onClick={(e) => go(e, id, keepCategory(id))}
              aria-current={id === tab ? "page" : undefined}
              className={`px-box px-press font-pixel shrink-0 px-3.5 py-1.5 text-sm ${
                id === tab ? "px-pressed bg-gold" : "bg-white"
              }`}
            >
              {label}
            </a>
          ))}
        </div>
      </nav>

      {/* ── Categories: wrap on wide screens, swipe on phones ─── */}
      {categories.length > 0 && (
        <div className="relative -mx-4 sm:mx-0">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 pt-1 pb-1 sm:flex-wrap sm:overflow-visible sm:px-0.5">
            <a
              href={href(tab)}
              onClick={(e) => go(e, tab, undefined)}
              className={`font-pixel shrink-0 border-2 border-ink px-2.5 py-1 text-xs ${
                !category ? "bg-hp text-white" : "bg-white text-ink"
              }`}
            >
              全部分類
            </a>
            {categories.map((c) => (
              <a
                key={c}
                href={href(tab, c)}
                onClick={(e) => go(e, tab, c)}
                className={`font-pixel shrink-0 border-2 border-ink px-2.5 py-1 text-xs ${
                  c === category ? "bg-hp text-white" : "bg-white text-ink"
                }`}
              >
                {c}
              </a>
            ))}
            <span className="w-2 shrink-0 sm:hidden" aria-hidden />
          </div>
          {/* phones: fade on the right edge hints that the row scrolls */}
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 right-0 bottom-0 w-8 bg-gradient-to-l from-paper to-transparent sm:hidden"
          />
        </div>
      )}

      {/* ── Item shelf ────────────────────────────────────────── */}
      {filtered === null ? (
        <div className="mt-8 flex justify-center py-10" aria-live="polite">
          <PixelIcon name="sparkle" size={40} className="px-blink" label="載入中" />
        </div>
      ) : total === 0 ? (
        <div className="px-box mt-8 flex flex-col items-center gap-3 bg-white px-6 py-10 text-center">
          <PixelIcon name="sparkle" size={40} />
          <p className="font-pixel text-sm leading-6 text-sub">
            {category
              ? "這個分類目前沒有寶藏，換個分類試試。"
              : tab === "mispriced"
                ? "目前沒有疑似標錯價的商品，雷達每小時會再掃一次。"
                : "雷達暫時沒有發現，每小時會再掃一次。"}
          </p>
        </div>
      ) : (
        <>
          <p className="font-pixel mt-1.5 text-xs text-sub">ITEMS × {total}</p>
          <div className="mt-1.5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 lg:gap-6">
            {visible.map((p, i) => (
              <ProductCard key={p.product_id} p={p} eager={i < 4} />
            ))}
          </div>
          {total > limit && (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => setLimit((l) => l + PAGE_SIZE)}
                className="px-box px-press font-pixel inline-flex min-h-11 cursor-pointer items-center gap-2 bg-white px-6 text-sm hover:bg-gold"
              >
                ▼ 載入更多寶藏
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
