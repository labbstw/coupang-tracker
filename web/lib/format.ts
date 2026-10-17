export const twd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** 台灣折數：現價 375 / 參考價 435 -> "86折"（付原價的 86%）。 */
export function foldLabel(current: number, reference: number): string {
  return `${Math.round((current / reference) * 100)}折`;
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
