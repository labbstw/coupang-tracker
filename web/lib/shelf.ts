import type { Product } from "./types";

export const PAGE_SIZE = 48;

/** Categories present in a list, most items first. */
export function categoriesOf(items: Product[]): string[] {
  const counts = new Map<string, number>();
  for (const p of items) if (p.category_name) counts.set(p.category_name, (counts.get(p.category_name) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}
