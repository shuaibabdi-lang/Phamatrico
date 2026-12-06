import { NextResponse, type NextRequest } from "next/server";

/* Optimistic check only: pages and actions verify the session against the database. */
export function proxy(request: NextRequest) {
  if (!request.cookies.has("pm_session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|forgot-password|reset-password|api/health|_next|brand|icon|apple-icon|favicon).*)"],
};
