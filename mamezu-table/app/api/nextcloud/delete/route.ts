import { NextResponse, type NextRequest } from "next/server";
import { deleteNcFile } from "@/lib/nextcloud";
import { ncErrorResponse, readNcBody, requireNc } from "../_common";

export async function POST(req: NextRequest) {
  const body = await readNcBody(req);
  const r = await requireNc(req, body.nc);
  if ("res" in r) return r.res;
  try {
    const name = typeof body.name === "string" ? body.name : "";
    if (!name) return NextResponse.json({ ok: false, error: "ファイル名がありません" }, { status: 400 });
    await deleteNcFile(r.cfg, name);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return ncErrorResponse(e);
  }
}
