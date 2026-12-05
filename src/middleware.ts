import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { siteConfig } from "./config/site";
import { consolidationSourcePath, consolidationTargetUrl } from "./lib/editorial-consolidation";

const canonicalOrigin = new URL(siteConfig.url);

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  const hasTrailingSlash = pathname !== normalizedPath;
  const isFrameworkAsset = pathname.startsWith("/_next/static") || pathname.startsWith("/_next/image");
  if (isFrameworkAsset && !hasTrailingSlash) return NextResponse.next();

  // Resolve both host variants directly to the canonical destination, before
  // the general www redirect. Never query the publication database here.
  if (normalizedPath === consolidationSourcePath) {
    const destination = new URL(consolidationTargetUrl);
    destination.search = request.nextUrl.search;
    return NextResponse.redirect(destination, 301);
  }

  const forwardedHost = request.headers.get("x-forwarded-host");
  const requestHost = (forwardedHost ?? request.headers.get("host"))
    ?.split(",", 1)[0]
    .trim()
    .split(":", 1)[0]
    .toLowerCase() ?? request.nextUrl.hostname;

  const isApex = requestHost === "nutricaoemovimento.com";
  const isHomeEntry = normalizedPath === "/" || normalizedPath === "/index.html";
  if (isHomeEntry || isApex || hasTrailingSlash) {
    // NextURL retains the incoming trailing-slash flag when cloned.
    const canonicalUrl = hasTrailingSlash ? new URL(request.nextUrl.href) : request.nextUrl.clone();
    if (isHomeEntry || hasTrailingSlash) {
      canonicalUrl.pathname = isHomeEntry ? siteConfig.homePath : normalizedPath;
    }
    if (isApex || requestHost === canonicalOrigin.hostname) {
      canonicalUrl.protocol = canonicalOrigin.protocol;
      canonicalUrl.hostname = isFrameworkAsset ? requestHost : canonicalOrigin.hostname;
      canonicalUrl.port = canonicalOrigin.port;
    }

    return NextResponse.redirect(canonicalUrl, 308);
  }

  const response = NextResponse.next();

  if (
    pathname.startsWith("/administracao") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/login")
  ) {
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
    return response;
  }

  if (
    pathname.startsWith("/pt") ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml"
  ) {
    response.headers.set(
      "Cache-Control",
      "public, s-maxage=300, stale-while-revalidate=86400"
    );
  }

  return response;
}

export const config = {
  matcher: ["/:path*"],
};
