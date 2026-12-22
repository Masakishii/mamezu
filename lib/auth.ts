// ログイン保護の共通判定（middleware と APIルートで共用）
import type { NextRequest } from "next/server";

export async function tokenFor(password: string): Promise<string> {
  const data = new TextEncoder().encode(`mamezu-mobile:${password}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// APP_PASSWORD 未設定なら常に許可。設定時は mamezu_auth Cookie を検証する。
export async function isAuthedRequest(req: NextRequest): Promise<boolean> {
  const password = process.env.APP_PASSWORD;
  if (!password) return true;
  const cookie = req.cookies.get("mamezu_auth")?.value;
  if (!cookie) return false;
  return cookie === (await tokenFor(password));
}
