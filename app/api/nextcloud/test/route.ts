import { NextResponse, type NextRequest } from "next/server";
import { testNcConnection } from "@/lib/nextcloud";
import { ncErrorResponse, readNcBody, requireNc } from "../_common";

export async function POST(req: NextRequest) {
  const body = await readNcBody(req);
  const r = await requireNc(req, body.nc);
  if ("res" in r) return r.res;
  try {
    await testNcConnection(r.cfg);
    return NextResponse.json({ ok: true, message: "Nextcloudへ接続できました" });
  } catch (e) {
    return ncErrorResponse(e);
  }
}
