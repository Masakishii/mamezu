import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    ok: true,
    app: "cad-sub",
    route: "/cad",
    unit: "mm",
    nextcloud: "not-connected",
    ui: "files-guide-layer-cat-fun-layout-adv-wolf-table-v10",
  });
}
