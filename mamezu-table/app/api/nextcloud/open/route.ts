import { NextResponse, type NextRequest } from "next/server";
import { readNcFile } from "@/lib/nextcloud";
import { ncErrorResponse, readNcBody, requireNc } from "../_common";

export async function POST(req: NextRequest) {
  const body = await readNcBody(req);
  const r = await requireNc(req, body.nc);
  if ("res" in r) return r.res;
  try {
    const name = typeof body.name === "string" ? body.name : "";
    if (!name) return NextResponse.json({ ok: false, error: "ファイル名がありません" }, { status: 400 });
    const text = await readNcFile(r.cfg, name);
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return NextResponse.json({ ok: false, error: "ファイルがJSONとして読めませんでした" }, { status: 422 });
    }
    return NextResponse.json({ ok: true, name, data });
  } catch (e) {
    return ncErrorResponse(e);
  }
}
