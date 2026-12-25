import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";

export async function POST(req: Request) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.json({ ok: true });
  const body = await req.json().catch(() => ({}));
  const given = String(body.password || "");
  const a = Buffer.from(given);
  const b = Buffer.from(password);
  const ok = a.length === b.length && timingSafeEqual(a, b);
  if (!ok) return NextResponse.json({ ok: false }, { status: 401 });
  const token = createHash("sha256").update(`mamezu-mobile:${password}`).digest("hex");
  const res = NextResponse.json({ ok: true });
  res.cookies.set("mamezu_auth", token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
