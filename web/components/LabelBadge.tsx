import PixelIcon from "./PixelIcon";

export type Label = "mispriced" | "lows" | "drops";

export const LABEL_TEXT: Record<Label, string> = {
  mispriced: "疑似標錯價",
  lows: "歷史新低",
  drops: "大降價",
};

export const LABEL_RULE: Record<Label, string> = {
  mispriced: "1 小時內價格突然砍半",
  lows: "比近 30 天最低價還低",
  drops: "比近 7 天常見價低 4 成以上",
};

const STYLE: Record<Label, string> = {
  mispriced: "border-hp bg-hp text-white",
  lows: "border-hp bg-hp-bg text-hp",
  drops: "border-ink bg-gold text-ink",
};

export default function LabelBadge({ label, className = "" }: { label: Label; className?: string }) {
  return (
    <span
      className={`font-pixel inline-flex items-center gap-1 border-2 px-1.5 py-0.5 text-[11px] leading-none whitespace-nowrap ${STYLE[label]} ${className}`}
    >
      {label === "lows" && <PixelIcon name="crown" size={12} />}
      {label === "mispriced" && <PixelIcon name="thunder" size={12} />}
      {LABEL_TEXT[label]}
    </span>
  );
}

/** The labels a product carries, strongest first. */
export function labelsOf(p: { is_mispriced: boolean; is_historical_low: boolean; is_big_drop: boolean }): Label[] {
  const out: Label[] = [];
  if (p.is_mispriced) out.push("mispriced");
  if (p.is_historical_low) out.push("lows");
  if (p.is_big_drop) out.push("drops");
  return out;
}
