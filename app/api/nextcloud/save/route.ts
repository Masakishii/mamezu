import { NextResponse, type NextRequest } from "next/server";
import { saveNcFile } from "@/lib/nextcloud";
import { ncErrorResponse, readNcBody, requireNc } from "../_common";

export async function POST(req: NextRequest) {
  const body = await readNcBody(req);
  const r = await requireNc(req, body.nc);
  if ("res" in r) return r.res;
  try {
    const name = typeof body.name === "string" ? body.name : undefined;
    const data = typeof body.data === "string" ? body.data : "";
    if (!data) {
      return NextResponse.json({ ok: false, error: "保存データがありません" }, { status: 400 });
    }
    // PC版JSON形式であることを軽く検証する（壊れたデータを保存しない）
    try {
      const parsed = JSON.parse(data) as { sheets?: unknown };
      if (!parsed || !Array.isArray(parsed.sheets)) throw new Error("sheets");
    } catch {
      return NextResponse.json({ ok: false, error: "保存データがPC版JSON形式ではありません" }, { status: 400 });
    }
    const saved = await saveNcFile(r.cfg, name || "mamezu.json", data);
    return NextResponse.json({ ok: true, ...saved, dir: r.cfg.dir });
  } catch (e) {
    return ncErrorResponse(e);
  }
}
