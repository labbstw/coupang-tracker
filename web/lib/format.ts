export const twd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** Percent off, e.g. current 375 / reference 435 -> 14. */
export function percentOff(current: number, reference: number): number {
  return Math.round((1 - current / reference) * 100);
}

const CDN_IMAGE = /^https:\/\/[a-z0-9-]+\.coupangcdn\.com(\/image\/.+)$/i;

/** Coupang's CDN serves resized copies; originals are often 0.5–2.5 MB. */
export function thumbnailUrl(src: string, size = 400): string {
  const m = src.match(CDN_IMAGE);
  return m ? `https://thumbnail.coupangcdn.com/thumbnails/remote/${size}x${size}ex${m[1]}` : src;
}

/** "$1.5 / 100ml" for volume/weight, "$12 / 個" for counts. */
export function unitPriceLabel(unitPrice: number, unitType: string): string {
  if (unitType === "ml" || unitType === "g") {
    const per100 = unitPrice * 100;
    return `$${per100 < 10 ? per100.toFixed(1) : Math.round(per100)} / 100${unitType}`;
  }
  return `$${unitPrice < 10 ? unitPrice.toFixed(1) : Math.round(unitPrice)} / ${unitType}`;
}

export function formatTaipei(iso: string | null): string {
  if (!iso) return "—";
  const parts = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}
