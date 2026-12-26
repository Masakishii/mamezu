import { NextResponse } from "next/server";
import { getNcConfig } from "@/lib/nextcloud";

// デプロイ確認用: curl http://127.0.0.1:3007/api/health
export async function GET() {
  const { status } = getNcConfig();
  return NextResponse.json({
    ok: true,
    app: "mamezu-table",
    ui: "sticky-datestamp-wolf-v1",
    time: new Date().toISOString(),
    nextcloud: { configured: status.configured },
  });
}
