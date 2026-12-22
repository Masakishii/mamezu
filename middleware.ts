import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// APP_PASSWORD が設定されている場合のみログイン保護を有効化する（メールアプリと同じ方式）
async function tokenFor(password: string): Promise<string> {
  const data = new TextEncoder().encode(`mamezu-mobile:${password}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function middleware(req: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.next();
  const { pathname } = req.nextUrl;
  // /api/nextcloud と /api/stamps はルート側で Cookie を検証し JSON で 401 を返す（リダイレクトしない）
  if (pathname.startsWith("/login") || pathname.startsWith("/api/auth") || pathname.startsWith("/api/health") || pathname.startsWith("/api/nextcloud") || pathname.startsWith("/api/stamps")) {
    return NextResponse.next();
  }
  const cookie = req.cookies.get("mamezu_auth")?.value;
  const expected = await tokenFor(password);
  if (cookie === expected) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest).*)"],
};
