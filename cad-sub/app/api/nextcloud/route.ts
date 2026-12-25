import { NextResponse, type NextRequest } from "next/server";
import { parseNcConfigInput, testNcConnection, listNcFiles, saveNcFile, readNcFile, deleteNcFile, NcError } from "@/lib/nextcloud";

// Nextcloud直接アクセス。接続情報はブラウザ保存の設定をリクエストで受け取り、
// サーバには保存しない（.env にも置かない）。公開方針のためログイン保護なし。
export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try { body = (await req.json()) as Record<string, unknown>; } catch {}
  const { config, status, error } = parseNcConfigInput(body.nc);
  if (!config) {
    return NextResponse.json(
      { ok: false, error: error || `Nextcloudの接続設定が不足しています（${status.missing.join(" / ")}）。画面の設定から入力してください` },
      { status: 400 }
    );
  }
  try {
    switch (body.action) {
      case "test":
        await testNcConnection(config);
        return NextResponse.json({ ok: true });
      case "list":
        return NextResponse.json({ ok: true, files: await listNcFiles(config) });
      case "save": {
        const name = typeof body.name === "string" ? body.name : "";
        const content = typeof body.content === "string" ? body.content : "";
        if (!name || !content) return NextResponse.json({ ok: false, error: "ファイル名と内容が必要です" }, { status: 400 });
        return NextResponse.json({ ok: true, ...(await saveNcFile(config, name, content)) });
      }
      case "open": {
        const name = typeof body.name === "string" ? body.name : "";
        if (!name) return NextResponse.json({ ok: false, error: "ファイル名が必要です" }, { status: 400 });
        return NextResponse.json({ ok: true, name, content: await readNcFile(config, name) });
      }
      case "delete": {
        const name = typeof body.name === "string" ? body.name : "";
        if (!name) return NextResponse.json({ ok: false, error: "ファイル名が必要です" }, { status: 400 });
        await deleteNcFile(config, name);
        return NextResponse.json({ ok: true });
      }
      default:
        return NextResponse.json({ ok: false, error: "不明な操作です" }, { status: 400 });
    }
  } catch (e) {
    if (e instanceof NcError) return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    return NextResponse.json({ ok: false, error: "Nextcloud連携でエラーが発生しました" }, { status: 500 });
  }
}
