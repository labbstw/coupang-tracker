import { NextRequest, NextResponse } from "next/server";
import { getShelf } from "@/lib/products";
import { isTab } from "@/lib/types";

/** JSON for client-side tab switches. Cached at Vercel's edge, so repeat switches never hit the function. */
export async function GET(req: NextRequest) {
  const tab = req.nextUrl.searchParams.get("tab");
  if (!isTab(tab)) return NextResponse.json({ error: "unknown tab" }, { status: 400 });
  const items = await getShelf(tab);
  return NextResponse.json(items, {
    headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
  });
}
