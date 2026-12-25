// テンプレート（現場キャプチャ用）。氏名・会社名は入れない。
import { normalizeDoc, uid, type FlowDoc, type FlowNode, type ScheduleTask, type StampEl } from "./types";
import { KY_STAMPS } from "./stamps";
import { addDays, buildNetwork, mondayOf, todayStr } from "./schedule";

function n(x: number, y: number, text: string, shape: FlowNode["shape"] = "process", preset = "standard", w = 240, h = 68): FlowNode {
  return { id: uid("n"), x, y, w, h, shape, text, preset, fillOpacity: 100, okng: null, parentId: null };
}
function e(from: FlowNode, to: FlowNode, label = "") {
  return { id: uid("e"), from: from.id, to: to.id, label, style: "elbow" as const };
}
function stamp(stampId: string, x: number, y: number, badgeOf: string | null = null): StampEl | null {
  const s = KY_STAMPS.find((k) => k.id === stampId);
  if (!s) return null;
  return { id: uid("s"), stampId: s.id, name: s.name, svg: s.svg, x, y, w: 84, h: 84, badgeOf };
}

export interface TemplateDef {
  id: string;
  name: string;
  desc: string;
  build: () => FlowDoc;
}

export const TEMPLATES: TemplateDef[] = [
  {
    id: "safety",
    name: "安全確認フロー",
    desc: "作業→危険の洗い出し→対策→確認（汎用）",
    build: () => {
      const a = n(380, 60, "本日の作業内容", "terminator", "blue");
      const b = n(380, 190, "危険の洗い出し\n（何が危ないか）", "process", "amber");
      const c = n(380, 330, "対策を決める\n（どう防ぐか）", "process", "emerald");
      const d = n(380, 470, "対策は実施できるか", "decision", "standard", 260, 110);
      const e1 = n(150, 650, "見直し・相談", "process", "rose");
      const f = n(560, 650, "指差呼称で確認", "process", "safe");
      const g = n(560, 790, "作業開始", "terminator", "safe");
      const stamps = [stamp("hiyari_ng_code_trip", 660, 320), stamp("hiyari_ok_point_call", 810, 640)].filter(Boolean) as StampEl[];
      return normalizeDoc({
        id: uid("doc"),
        title: "安全確認フロー",
        updatedAt: Date.now(),
        nodes: [a, b, c, d, e1, f, g],
        edges: [e(a, b), e(b, c), e(c, d), e(d, e1, "いいえ"), e(d, f, "はい"), e(f, g), e(e1, c)],
        stamps,
      });
    },
  },
  {
    id: "4m",
    name: "ヒヤリ4M分析",
    desc: "人間・機械・環境・管理で要因整理",
    build: () => {
      const center = n(60, 420, "ヒヤリ事例\n（例: コードにつまずいた）", "card2", "rose", 260, 96);
      const m1 = n(400, 80, "人間（Man）\n足元を見ていなかった", "process", "amber");
      const m2 = n(400, 280, "機械・設備（Machine）\nコードが通路を横切っていた", "process", "amber");
      const m3 = n(400, 480, "環境（Media）\n照明が暗く見えにくかった", "process", "amber");
      const m4 = n(400, 680, "管理（Management）\nコード養生のルールがなかった", "process", "amber");
      const t1 = n(720, 80, "対策: 足元確認の徹底", "process", "safe", 240, 60);
      const t2 = n(720, 280, "対策: コードを頭上へ移設", "process", "safe", 240, 60);
      const t3 = n(720, 480, "対策: 照明位置を見直す", "process", "safe", 240, 60);
      const t4 = n(720, 680, "対策: 養生ルールを決める", "process", "safe", 240, 60);
      return normalizeDoc({
        id: uid("doc"),
        title: "ヒヤリ4M分析",
        updatedAt: Date.now(),
        nodes: [center, m1, m2, m3, m4, t1, t2, t3, t4],
        edges: [e(center, m1), e(center, m2), e(center, m3), e(center, m4), e(m1, t1), e(m2, t2), e(m3, t3), e(m4, t4)],
        stamps: [stamp("hiyari_ng_code_trip", 120, 300)].filter(Boolean) as StampEl[],
      });
    },
  },
  {
    id: "procedure",
    name: "作業手順フロー",
    desc: "準備→確認→実施→完了確認",
    build: () => {
      const a = n(380, 60, "作業開始", "terminator", "blue");
      const b = n(380, 180, "準備・資材確認", "preparation", "standard");
      const c = n(380, 310, "条件はそろっているか", "decision", "standard", 260, 110);
      const d = n(140, 490, "不足を補う", "process", "amber");
      const e1 = n(560, 490, "作業実施", "process", "emerald");
      const f = n(560, 630, "出来ばえ確認", "process", "standard");
      const g = n(560, 770, "記録・報告", "document", "blue");
      const h = n(560, 910, "完了", "terminator", "safe");
      return normalizeDoc({
        id: uid("doc"),
        title: "作業手順フロー",
        updatedAt: Date.now(),
        nodes: [a, b, c, d, e1, f, g, h],
        edges: [e(a, b), e(b, c), e(c, d, "いいえ"), e(c, e1, "はい"), e(d, b), e(e1, f), e(f, g), e(g, h)],
        stamps: [],
      });
    },
  },
  {
    id: "emergency",
    name: "緊急連絡・体制図",
    desc: "連絡先を記入して現場に掲示",
    build: () => {
      const top = n(380, 60, "現場責任者\n（氏名・電話を記入）", "card2", "danger", 260, 96);
      const a = n(80, 260, "救急・消防 119", "process", "danger");
      const b = n(380, 260, "病院\n（名称・電話を記入）", "process", "amber");
      const c = n(680, 260, "会社・営業所\n（電話を記入）", "process", "blue");
      const d = n(380, 420, "AED設置場所\n（場所を記入）", "process", "safe");
      const e1 = n(380, 560, "集合場所\n（場所を記入）", "process", "standard");
      return normalizeDoc({
        id: uid("doc"),
        title: "緊急連絡・体制図",
        updatedAt: Date.now(),
        nodes: [top, a, b, c, d, e1],
        edges: [e(top, a), e(top, b), e(top, c), e(b, d), e(d, e1)],
        stamps: [],
      });
    },
  },
  {
    id: "inspection",
    name: "点検チェック",
    desc: "点検項目と異常時の流れ",
    build: () => {
      const a = n(380, 60, "点検開始", "terminator", "blue");
      const b = n(380, 180, "点検項目1\n（名称を記入）", "process", "standard");
      const c = n(380, 320, "点検項目2\n（名称を記入）", "process", "standard");
      const d = n(380, 460, "異常はあるか", "decision", "standard", 260, 110);
      const e1 = n(140, 640, "使用中止・報告", "process", "danger");
      const f = n(560, 640, "記録して使用可", "document", "safe");
      const g = n(380, 800, "点検完了", "terminator", "safe");
      const b2 = { ...b, okng: null };
      return normalizeDoc({
        id: uid("doc"),
        title: "点検チェック",
        updatedAt: Date.now(),
        nodes: [a, b2, c, d, e1, f, g],
        edges: [e(a, b), e(b, c), e(c, d), e(d, e1, "はい"), e(d, f, "いいえ"), e(e1, g), e(f, g)],
        stamps: [],
      });
    },
  },
];

// 工程表サンプル: 解体・撤去工事（フロー＋工程表＋ネットワーク図が連動する例）
// 日付は「今週の月曜」起点。クリティカルパス: 仮設→足場→解体→搬出→清掃→最終確認（計14日）、
// クレーン作業は余裕2日。
function buildScheduleSample(): FlowDoc {
  const mon = mondayOf(todayStr());
  const d = (offset: number) => addDays(mon, offset);
  const nodes = {
    kasetsu: n(380, 60, "仮設・養生", "preparation", "blue"),
    ashiba: n(380, 190, "足場組立", "process", "standard"),
    kaitai: n(380, 320, "解体撤去（2階）", "process", "amber"),
    crane: n(660, 320, "クレーン作業", "process", "purple"),
    hanshutsu: n(380, 460, "スクラップ搬出", "process", "emerald"),
    seisou: n(380, 590, "清掃・片付け", "process", "standard"),
    kakunin: n(380, 720, "最終確認", "terminator", "safe"),
  };
  const mkTask = (node: FlowNode, startOff: number, dur: number, progress: number, color: string, preds: ScheduleTask[], order: number): ScheduleTask => ({
    id: uid("t"),
    name: node.text,
    start: d(startOff),
    end: d(startOff + dur - 1),
    progress,
    color,
    nodeId: node.id,
    predecessors: preds.map((p) => p.id),
    order,
  });
  const tKasetsu = mkTask(nodes.kasetsu, 0, 2, 100, "#1d4ed8", [], 0);
  const tAhiba = mkTask(nodes.ashiba, 2, 2, 80, "#0284c7", [tKasetsu], 1);
  const tKaitai = mkTask(nodes.kaitai, 4, 4, 40, "#b45309", [tAhiba], 2);
  const tCrane = mkTask(nodes.crane, 4, 2, 0, "#6d28d9", [tAhiba], 3);
  const tHanshutsu = mkTask(nodes.hanshutsu, 8, 3, 0, "#047857", [tKaitai, tCrane], 4);
  const tSeisou = mkTask(nodes.seisou, 11, 2, 0, "#ca8a04", [tHanshutsu], 5);
  const tKakunin = mkTask(nodes.kakunin, 13, 1, 0, "#059669", [tSeisou], 6);
  const tasks = [tKasetsu, tAhiba, tKaitai, tCrane, tHanshutsu, tSeisou, tKakunin];
  const built = buildNetwork(tasks);
  return normalizeDoc({
    id: uid("doc"),
    title: "解体・撤去工事 工程表サンプル",
    updatedAt: Date.now(),
    nodes: Object.values(nodes),
    edges: [
      e(nodes.kasetsu, nodes.ashiba),
      e(nodes.ashiba, nodes.kaitai),
      e(nodes.ashiba, nodes.crane),
      e(nodes.kaitai, nodes.hanshutsu),
      e(nodes.crane, nodes.hanshutsu),
      e(nodes.hanshutsu, nodes.seisou),
      e(nodes.seisou, nodes.kakunin),
    ],
    stamps: [stamp("hiyari_ok_scrap_net", 660, 460)].filter(Boolean) as StampEl[],
    tasks: built.tasks,
    network: { events: built.events, dummies: built.dummies },
  });
}

TEMPLATES.push({
  id: "schedule-sample",
  name: "工程表サンプル",
  desc: "解体・撤去工事。工程表・ネットワーク図つき",
  build: buildScheduleSample,
});

// KYフロー見本（12月21日ポスター1「転倒・コード」）。手動接続の見本として
// 辺指定（左/右/上/下）とループバック（再確認）を含む。
export function buildKyPoster1Doc(): FlowDoc {
  const a = n(370, 50, "朝礼・KY開始\nポスター1 転倒・コード", "terminator", "blue", 260, 72);
  const b = n(370, 180, "足元・通路を確認\nグレーチング／日陰／鉄板", "process", "amber", 260, 72);
  const c = n(360, 320, "凍結・滑りは\nあるか", "decision", "standard", 280, 120);
  const d = n(90, 520, "養生・迂回路を決める\n滑り止め／通路を分ける", "process", "rose", 260, 72);
  const e1 = n(640, 520, "コードの通り道を確認\n跨ぐ場所はどこか", "process", "emerald", 260, 72);
  const f = n(630, 680, "コードを跨ぐ\n場所はあるか", "decision", "standard", 280, 120);
  const g = n(90, 860, "迂回する／養生して\n跨がない", "process", "rose", 260, 72);
  const h = n(640, 880, "重量物は二人か\n台車で運ぶ", "process", "safe", 260, 72);
  const i = n(370, 1050, "指差呼称\n「足元よし」", "process", "safe", 260, 72);
  const j = n(370, 1190, "作業開始", "terminator", "safe", 260, 72);
  const stamps = [stamp("hiyari_ng_code_trip", 680, 180), stamp("hiyari_ok_point_call", 680, 1040)].filter(Boolean) as StampEl[];
  stamps.forEach((st) => { st.w = 88; st.h = 88; });
  return normalizeDoc({
    id: uid("doc"),
    title: "12月21日 KYフロー ポスター1（雪の日）",
    updatedAt: Date.now(),
    nodes: [a, b, c, d, e1, f, g, h, i, j],
    edges: [
      e(a, b),
      e(b, c),
      { ...e(c, d, "はい"), fromSide: "left" as const, toSide: "top" as const },
      { ...e(c, e1, "いいえ"), fromSide: "right" as const, toSide: "top" as const },
      { ...e(d, e1, "対策後"), fromSide: "right" as const, toSide: "left" as const },
      e(e1, f),
      { ...e(f, g, "はい"), fromSide: "left" as const, toSide: "top" as const },
      e(f, h, "いいえ"),
      { ...e(g, f, "再確認"), fromSide: "left" as const, toSide: "left" as const },
      { ...e(h, i), fromSide: "bottom" as const, toSide: "right" as const },
      e(i, j),
    ],
    stamps,
    tasks: [],
  });
}

TEMPLATES.push({
  id: "ky-poster1",
  name: "KYフロー見本（ポスター1）",
  desc: "転倒・コード対策。手動接続とループバックの見本",
  build: buildKyPoster1Doc,
});

export function blankDoc(title = "新しい図"): FlowDoc {
  const a = n(380, 120, "開始", "terminator", "blue");
  const b = n(380, 280, "工程を入力", "process", "standard");
  return normalizeDoc({ id: uid("doc"), title, updatedAt: Date.now(), nodes: [a, b], edges: [e(a, b)], stamps: [], tasks: [] });
}
