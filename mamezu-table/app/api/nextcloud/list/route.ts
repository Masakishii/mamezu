import { NextResponse, type NextRequest } from "next/server";
import { listNcFiles } from "@/lib/nextcloud";
import { ncErrorResponse, readNcBody, requireNc } from "../_common";

export async function POST(req: NextRequest) {
  const body = await readNcBody(req);
  const r = await requireNc(req, body.nc);
  if ("res" in r) return r.res;
  try {
    const files = await listNcFiles(r.cfg);
    return NextResponse.json({ ok: true, dir: r.cfg.dir, files });
  } catch (e) {
    return ncErrorResponse(e);
  }
}
