import { NextResponse, type NextRequest } from "next/server";
import { isAuthedRequest } from "@/lib/auth";
import { DEFAULT_BUNDLE_URL, StampSyncError, fetchAndConvert } from "@/lib/stampSync";

// スタンプ同期: 描画システムのbundleを取得し、標準パック形式へ変換して返す。
// 本文 { url?: string, knownHash?: string }。hashが同じなら unchanged:true で本文を省略する。
export async function POST(req: NextRequest) {
  if (!(await isAuthedRequest(req))) {
    return NextResponse.json({ ok: false, error: "ログインが必要です" }, { status: 401 });
  }
  let body: Record<string, unknown> = {};
  try {
    const j = (await req.json()) as unknown;
    if (j && typeof j === "object") body = j as Record<string, unknown>;
  } catch {}
  const url = typeof body.url === "string" && body.url.trim() ? body.url.trim() : DEFAULT_BUNDLE_URL;
  const knownHash = typeof body.knownHash === "string" ? body.knownHash : undefined;
  try {
    const r = await fetchAndConvert(url, knownHash);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    if (e instanceof StampSyncError) return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    return NextResponse.json({ ok: false, error: "スタンプ同期でエラーが発生しました" }, { status: 500 });
  }
}
