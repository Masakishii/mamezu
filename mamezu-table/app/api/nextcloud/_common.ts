import { NextResponse, type NextRequest } from "next/server";
import { isAuthedRequest } from "@/lib/auth";
import { getNcConfig, parseNcConfigInput, NcError, type NcConfig } from "@/lib/nextcloud";

// リクエスト本文を安全に読む（空・不正JSONは {} 扱い）
export async function readNcBody(req: NextRequest): Promise<Record<string, unknown>> {
  try {
    const body = (await req.json()) as unknown;
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

// 接続情報の決定: ブラウザ設定（本文の nc）があれば優先、無ければ .env を使う
export async function requireNc(req: NextRequest, bodyNc?: unknown): Promise<{ cfg: NcConfig } | { res: NextResponse }> {
  if (!(await isAuthedRequest(req))) {
    return { res: NextResponse.json({ ok: false, error: "ログインが必要です" }, { status: 401 }) };
  }
  if (bodyNc !== undefined && bodyNc !== null) {
    const { config, status, error } = parseNcConfigInput(bodyNc);
    if (config) return { cfg: config };
    const message = error || `Nextcloudの接続設定が不足しています（${status.missing.join(" / ")}）。画面の接続設定から入力してください`;
    return { res: NextResponse.json({ ok: false, error: message, missing: status.missing }, { status: 400 }) };
  }
  const { config, status } = getNcConfig();
  if (!config) {
    return {
      res: NextResponse.json(
        { ok: false, error: "Nextcloud未設定です。画面の接続設定から入力してください", missing: status.missing },
        { status: 400 }
      ),
    };
  }
  return { cfg: config };
}

export function ncErrorResponse(e: unknown): NextResponse {
  if (e instanceof NcError) return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
  return NextResponse.json({ ok: false, error: "Nextcloud連携でエラーが発生しました" }, { status: 500 });
}
