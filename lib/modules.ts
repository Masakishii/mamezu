// 機能モジュールの差し込み口
// 図データ（FlowDoc）と機能を分離し、後からモジュールを付け足せる設計にしている。
// KY次活動は別途作成中のため今回は未実装。実装時はここに登録し、
// ホームの「今後の機能」枠とテンプレート一覧へ差し込む。
export interface ModuleSlot {
  id: string;
  name: string;
  status: "planned" | "active";
  note: string;
}

export const MODULE_SLOTS: ModuleSlot[] = [
  {
    id: "schedule",
    name: "工程表・ネットワーク図",
    status: "active",
    note: "バーチャート＋アローダイアグラム（CPM計算・クリティカルパス）。フロー図と工程データを共有する。",
  },
  {
    id: "ky-next-activity",
    name: "KY次活動",
    status: "planned",
    note: "別途作成中。完成後にモジュールとして追加する。図データ形式（FlowDoc / PC互換JSON）は共通のまま使える。",
  },
];
