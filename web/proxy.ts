import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * LINE's in-app browser can't wake the Coupang app from affiliate links. LINE honours
 * `?openExternalBrowser=1`, so add it once and let the page open in the phone's real browser.
 */
export function proxy(request: NextRequest) {
  const ua = request.headers.get("user-agent") ?? "";
  if (/\bLine\//i.test(ua) && request.nextUrl.searchParams.get("openExternalBrowser") !== "1") {
    const url = request.nextUrl.clone();
    url.searchParams.set("openExternalBrowser", "1");
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // pages only: skip API routes, Next internals and files with an extension
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
