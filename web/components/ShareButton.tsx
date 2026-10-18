"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  productId: number;
  name: string;
  price: number;
  referencePrice: number;
  isHistoricalLow: boolean;
};

const twd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** Fallback for browsers/contexts where the async Clipboard API is unavailable. */
function legacyCopy(text: string): boolean {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  document.body.appendChild(ta);
  ta.select();
  try {
    return document.execCommand("copy");
  } finally {
    document.body.removeChild(ta);
  }
}

export default function ShareButton({ productId, name, price, referencePrice, isHistoricalLow }: Props) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function buildText(): string {
    // The share link goes through /api/go, so it lands on this exact item with the site's affiliate code.
    const link = `${window.location.origin}/api/go/${productId}`;
    const saved = referencePrice - price;
    const off = saved > 0 ? Math.round((1 - price / referencePrice) * 100) : 0;
    const lines = [`${isHistoricalLow ? "📉 史低暴擊！" : "🔥 破盤價！"}${name}`];
    lines.push(
      saved > 0
        ? `NT${twd(price)}（參考價 ${twd(referencePrice)}，現省 ${twd(saved)}、-${off}%）`
        : `NT${twd(price)}`,
    );
    lines.push(`👉 ${link}`);
    lines.push("※ 價格以酷澎頁面為準；連結含分潤碼");
    return lines.join("\n");
  }

  async function copy() {
    const text = buildText();
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = legacyCopy(text);
    }
    setState(ok ? "copied" : "failed");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 1800);
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-live="polite"
      className={`font-pixel -my-1 cursor-pointer px-1 py-1 text-[11px] leading-none underline decoration-dotted underline-offset-2 ${
        state === "copied" ? "text-mint-ink" : state === "failed" ? "text-hp" : "text-sub hover:text-ink"
      }`}
    >
      {state === "copied" ? "✓ 已複製" : state === "failed" ? "複製失敗" : "分享"}
    </button>
  );
}
