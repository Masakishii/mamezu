import { NextResponse, type NextRequest } from "next/server";
import { isAuthedRequest } from "@/lib/auth";
import { getNcConfig } from "@/lib/nextcloud";

export async function GET(req: NextRequest) {
  if (!(await isAuthedRequest(req))) {
    return NextResponse.json({ ok: false, error: "ログインが必要です" }, { status: 401 });
  }
  const { status } = getNcConfig();
  return NextResponse.json({ ok: true, ...status });
}
