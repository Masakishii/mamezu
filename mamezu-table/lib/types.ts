// 豆図モバイル データモデル
// PC版（mamezu_studio.html）の sheets[].objects 形式とは lib/pcCompat.ts で相互変換する。
// v2: 自由描画要素（DrawEl）・レイヤー・用紙設定・PC変換不能要素の保持（foreign）を追加。

export type ShapeType =
  | "process" // 処理（長方形）
  | "terminator" // 端子・開始終了（角丸）
  | "decision" // 判断（ひし形）
  | "document" // 書類
  | "database" // データベース（円柱）
  | "connector" // 結合子（円）
  | "input" // 入出力（平行四辺形）
  | "preparation" // 準備（六角形）
  | "manual" // 手作業（台形）
  | "card2" // 2段カード
  | "text"; // 文字のみ

/** 9方向テキスト整列（t/m/b × l/c/r） */
export type TextAlign9 = "tl" | "tc" | "tr" | "ml" | "mc" | "mr" | "bl" | "bc" | "br";

export interface FlowNode {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  shape: ShapeType;
  text: string;
  subText?: string; // card2 の2段目
  preset: string; // 配色プリセットID
  fillOpacity: number; // 0-100（塗りのみ。文字は常に100%）
  okng: "ok" | "ng" | null;
  parentId?: string | null; // マインドマップ親（自動整列用）
  rotation?: number; // 度（中心回転・時計回り）
  textAlign?: TextAlign9; // ノード内文字の整列（既定 mc）
  fontSize?: number; // ノード文字サイズ（既定 19）
  layerId?: string;
}

/** コネクタの接続辺（auto = 位置関係から自動選択） */
export type EdgeSide = "top" | "bottom" | "left" | "right" | "auto";

export interface FlowEdge {
  id: string;
  from: string;
  to: string;
  label: string; // はい / いいえ 等
  style: "elbow" | "curve" | "straight";
  fromSide?: EdgeSide; // 接続元の辺（既定 auto）
  toSide?: EdgeSide; // 接続先の辺（既定 auto）
}

export interface StampEl {
  id: string;
  stampId: string;
  name: string;
  svg: string; // スタンプSVG文字列（標準パック形式）
  x: number;
  y: number;
  w: number;
  h: number;
  badgeOf: string | null; // ノードIDが入るとバッジ添付（ノードに追従）
  layerId?: string;
  rotation?: number; // 度（中心回転・時計回り）
}

export type DrawElKind =
  | "rect"
  | "circle"
  | "polygon"
  | "line"
  | "arrow"
  | "polyline"
  | "pen"
  | "text"
  | "table"
  | "dimension"
  | "leader"
  | "hatch"
  | "cloud"
  | "sticky" // 付箋（wolf-memo構成: 形状10種・色9系統・日時付き）
  | "datestamp"; // 日時自動更新スタンプ（丸/二重丸/角・自動更新・形式切替）

/** 付箋の形状（wolf-memo cadStickyNote の10種） */
export type StickyShape =
  | "arch" | "rect" | "rounded" | "arrow" | "bubble"
  | "circle" | "ribbon" | "hexagon" | "dogear" | "wave";

/** 付箋の色系統（wolf-memo の9系統。配色は lib/stickyDate.ts の STICKY_PRESETS） */
export type StickyColorId =
  | "yellow" | "pink" | "green" | "blue" | "purple"
  | "orange" | "craft" | "dark" | "white";

/** 日時スタンプの枠形状 */
export type DateStampShape = "circle" | "double_circle" | "rect" | "rounded_rect" | "none";

/** 日時の表示形式（lib/stickyDate.ts の DATE_FORMATS） */
export type DateFormatId =
  | "yyyy/mm/dd" | "yyyy-mm-dd" | "yyyy.mm.dd" | "yyyy年mm月dd日"
  | "reiwa" | "yyyy/mm/dd hh:mm" | "mm/dd" | "mm/dd hh:mm";

export type HatchPattern = "diag" | "cross" | "dots" | "horizontal" | "vertical";

/** 表セルの個別スタイル（PC版 cellStyles 互換） */
export interface TableCellStyle {
  bg?: string;
  text?: string;
  diagonal?: boolean;
  // 表入り版（順1）で追加。未指定時は従来表示
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  align?: TextAlign9;
}

export interface TableMerge { r: number; c: number; rs: number; cs: number }
export type TableCellType =
  | { kind: "check"; state: 0 | 1 | 2 }
  | { kind: "list"; listId: string };
export interface TableBorderStyle { width: number; style: "solid" | "dashed" | "dotted" | "double"; color?: string }
/** セルの辺（Handsontable customBorders 方式の個別罫線） */
export type BorderSide = "top" | "right" | "bottom" | "left";
/** セルごとの辺別罫線。未指定の辺は表全体（tableBorders プリセット）に従う。width:0 は「なし」 */
export interface TableCellBorders {
  top?: TableBorderStyle;
  right?: TableBorderStyle;
  bottom?: TableBorderStyle;
  left?: TableBorderStyle;
}
export interface TableBorders {
  outer?: TableBorderStyle;
  inner?: TableBorderStyle;
  innerV?: TableBorderStyle;
  innerH?: TableBorderStyle;
  headerBottom?: TableBorderStyle;
}
export interface DocList {
  id: string;
  name: string;
  options: { label: string; color?: string }[];
  allowFree?: boolean;
}
export const BUILTIN_LISTS: DocList[] = [
  { id: "list_state", name: "状態", options: [{label:"未着手",color:"#fee2e2"},{label:"作業中",color:"#fef3c7"},{label:"完了",color:"#dcfce7"},{label:"対象外",color:"#e2e8f0"}] },
  { id: "list_role", name: "担当", options: [{label:"合図者"},{label:"玉掛け"},{label:"誘導"},{label:"荷受け"},{label:"全員"}] },
  { id: "list_eval", name: "評価", options: [{label:"A",color:"#fee2e2"},{label:"B",color:"#fef3c7"},{label:"C",color:"#dcfce7"}] },
  { id: "list_weather", name: "天候", options: [{label:"晴れ"},{label:"曇り"},{label:"雨"},{label:"雪"},{label:"強風"}] },
];

/**
 * 自由描画要素。座標は作業領域（1000×1600）の絶対座標。
 * points 系（polygon/polyline/pen/leader/cloud）は points が正で、x/y/w/h はその外接矩形。
 * line/arrow/dimension は x1,y1,x2,y2 が正で、x/y/w/h は外接矩形。
 */
export interface DrawEl {
  id: string;
  kind: DrawElKind;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string; // 線色 hex
  strokeWidth: number;
  lineStyle: "solid" | "dashed" | "dotted";
  fillColor?: string | null; // null/未指定 = 塗りなし
  fillOpacity: number; // 0-100
  opacity?: number; // 0-100（全体。既定100）
  rotation?: number; // 度（中心回転・時計回り）
  layerId?: string;
  // 点列（polygon/polyline/pen/leader/cloud 用。絶対座標）
  points?: { x: number; y: number }[];
  // テキスト系
  text?: string;
  fontSize?: number;
  fontBold?: boolean;
  textAlign?: TextAlign9;
  // line/polyline の矢印
  arrowStart?: boolean;
  arrowEnd?: boolean;
  // 表
  rows?: number;
  cols?: number;
  cells?: string[][];
  headerBgColor?: string;
  colWidths?: number[]; // 列幅の比率（未指定=等分）
  rowHeights?: number[]; // 行高の比率（未指定=等分）
  // 寸法線
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  offset?: number; // 寸法線の離れ（測定点列から法線方向へのずれ）
  dimText?: string; // 空なら距離から自動（PC互換: round(距離×5)）
  // ハッチ
  hatchPattern?: HatchPattern;
  hatchSpacing?: number;
  // --- PC互換のための追加フィールド（PC版の詳細スタイルを往復で保持する） ---
  pcLineStyle?: string; // PC側の線種ID（dashdot 等）。lineStyle と対応が取れる場合に優先
  pcHatchPattern?: string; // PC側のハッチパターンID（diag135/gravel 等）
  pcArrowStart?: string; // PC側の始端マーカーID（filled/circle/tick_45 等）
  pcArrowEnd?: string; // PC側の終端マーカーID
  dimExtStyle?: string; // 寸法線の端部スタイル（arrow_in/tick_45 等）
  dimGuideStyle?: string; // 寸法線の補助線スタイル（short/long/none/dashed/center）
  textBoxStyle?: string; // PC側の文字枠スタイル（none/solid/badge 等）
  fontItalic?: boolean;
  fontUnderline?: boolean;
  flipX?: boolean;
  flipY?: boolean;
  cellStyles?: Record<string, TableCellStyle>; // "r_c" キー
  merges?: TableMerge[]; // 表入り版: セル結合
  cellTypes?: Record<string, TableCellType>; // 表入り版: チェック/リスト "r_c" キー
  tableBorders?: TableBorders; // 表入り版: 罫線（表全体プリセット）
  cellBorders?: Record<string, TableCellBorders>; // 表入り版: セル/範囲の辺ごとの個別罫線 "r_c" キー（cellStyles とは分離。未指定時は tableBorders 表示）
  // 付箋（sticky）・日時スタンプ（datestamp）
  stickyShape?: StickyShape;
  stickyColor?: StickyColorId;
  stickyWithDate?: boolean; // 付箋の下部に日時を表示する
  stampShape?: DateStampShape;
  stampTop?: string; // 日時スタンプ上段文字（{DATE} 置換可）
  stampBottom?: string; // 日時スタンプ下段文字（{DATE} 置換可）
  dateAuto?: boolean; // 自動更新（既定: datestamp=true / sticky=false）
  dateFixed?: string; // 固定日時 ISO文字列（自動更新OFF時に表示）
  dateFormat?: DateFormatId;
  headerColBgColor?: string;
  tableBgColor?: string;
  tableTextColor?: string;
  tableBorderColor?: string;
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked?: boolean;
}

export interface PaperSetting {
  size: "a4" | "a3" | "free";
  orient: "portrait" | "landscape";
  showFrame: boolean;
}

export const DEFAULT_LAYERS: Layer[] = [{ id: "L1", name: "レイヤー1", visible: true }];

export const DEFAULT_PAPER: PaperSetting = { size: "a4", orient: "portrait", showFrame: false };

// 工程表モジュールの工程（バーチャートの1行／ネットワーク図の作業矢印）
export interface ScheduleTask {
  id: string;
  name: string;
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD
  progress: number; // 0-100
  color: string; // バーの色（hex）
  nodeId?: string; // 連動するフローノードID（任意）
  predecessors: string[]; // 前工程ID
  order: number; // 表示順
  fromEvent?: string; // ネットワーク図の開始イベントID
  toEvent?: string; // ネットワーク図の終了イベントID
}

// ネットワーク図のイベント（丸）
export interface NetEvent {
  id: string;
  x: number;
  y: number;
}

// ネットワーク図のダミー作業（点線矢印・所要日数0）
export interface NetDummy {
  id: string;
  fromEvent: string;
  toEvent: string;
}

export interface NetworkData {
  events: NetEvent[];
  dummies: NetDummy[];
}

export interface FlowDoc {
  id: string;
  title: string;
  updatedAt: number;
  nodes: FlowNode[];
  edges: FlowEdge[];
  stamps: StampEl[];
  tasks?: ScheduleTask[]; // 工程表（後方互換のため任意。読み込み時に [] へ正規化）
  network?: NetworkData; // ネットワーク図のイベント位置・ダミー作業
  elements?: DrawEl[]; // 自由描画要素（v2）
  layers?: Layer[]; // レイヤー（配列順 = 下→上。v2）
  paper?: PaperSetting; // 用紙設定（v2）
  foreign?: Record<string, unknown>[]; // 変換できなかったPC objectsの保持（v2。再出力時に末尾へ戻す）
  lists?: DocList[]; // 表入り版: 当該ファイル限定のリスト定義
}

export const COLOR_PRESETS: Record<string, { label: string; stroke: string; fill: string; text: string }> = {
  standard: { label: "標準", stroke: "#0f172a", fill: "#ffffff", text: "#0f172a" },
  blue: { label: "ブルー", stroke: "#1d4ed8", fill: "#dbeafe", text: "#1e3a8a" },
  emerald: { label: "エメラルド", stroke: "#047857", fill: "#d1fae5", text: "#064e3b" },
  amber: { label: "アンバー", stroke: "#b45309", fill: "#fef3c7", text: "#78350f" },
  rose: { label: "ローズ", stroke: "#be123c", fill: "#ffe4e6", text: "#881337" },
  purple: { label: "パープル", stroke: "#6d28d9", fill: "#ede9fe", text: "#4c1d95" },
  invert: { label: "反転強調", stroke: "#0f172a", fill: "#0f172a", text: "#ffffff" },
  danger: { label: "危険（赤）", stroke: "#dc2626", fill: "#fee2e2", text: "#7f1d1d" },
  safe: { label: "安全（緑）", stroke: "#059669", fill: "#dcfce7", text: "#14532d" },
};

export const SHAPES: { id: ShapeType; label: string }[] = [
  { id: "process", label: "処理" },
  { id: "terminator", label: "開始・終了" },
  { id: "decision", label: "判断" },
  { id: "document", label: "書類" },
  { id: "database", label: "データベース" },
  { id: "connector", label: "結合子" },
  { id: "input", label: "入出力" },
  { id: "preparation", label: "準備" },
  { id: "manual", label: "手作業" },
  { id: "card2", label: "2段カード" },
  { id: "text", label: "文字のみ" },
];

let seq = 0;
export function uid(prefix = "n"): string {
  seq += 1;
  return `${prefix}_${Date.now().toString(36)}_${seq}`;
}

// 工程バーの色（配色プリセットの線色から）
export const TASK_COLORS: { id: string; label: string; color: string }[] = Object.entries(COLOR_PRESETS)
  .filter(([id]) => id !== "standard" && id !== "invert")
  .map(([id, p]) => ({ id, label: p.label, color: p.stroke }));

export function newTask(partial: Partial<ScheduleTask> = {}): ScheduleTask {
  return {
    id: uid("t"),
    name: "新しい工程",
    start: "",
    end: "",
    progress: 0,
    color: "#1d4ed8",
    predecessors: [],
    order: 0,
    ...partial,
  };
}

export function newNode(partial: Partial<FlowNode> = {}): FlowNode {
  return {
    id: uid("n"),
    x: 390,
    y: 120,
    w: 220,
    h: 68,
    shape: "process",
    text: "新しい工程",
    preset: "standard",
    fillOpacity: 100,
    okng: null,
    parentId: null,
    ...partial,
  };
}

export function newLayer(name: string): Layer {
  return { id: uid("L"), name, visible: true };
}

function boundsOfPoints(pts: { x: number; y: number }[]): { x: number; y: number; w: number; h: number } {
  if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export function newDrawEl(kind: DrawElKind, partial: Partial<DrawEl> = {}): DrawEl {
  const base: DrawEl = {
    id: uid("el"),
    kind,
    x: 390,
    y: 220,
    w: 220,
    h: 120,
    color: "#0f172a",
    strokeWidth: 3.5,
    lineStyle: "solid",
    fillColor: null,
    fillOpacity: 100,
    opacity: 100,
    layerId: "L1",
  };
  switch (kind) {
    case "circle":
      Object.assign(base, { w: 140, h: 140 });
      break;
    case "polygon": {
      const pts = [
        { x: 500, y: 200 },
        { x: 610, y: 330 },
        { x: 390, y: 330 },
      ];
      Object.assign(base, { points: pts, ...boundsOfPoints(pts) });
      break;
    }
    case "line":
    case "arrow":
      Object.assign(base, { x1: 320, y1: 300, x2: 600, y2: 300, x: 320, y: 300, w: 280, h: 0, arrowEnd: kind === "arrow" });
      break;
    case "polyline": {
      const pts = [
        { x: 320, y: 360 },
        { x: 460, y: 240 },
        { x: 620, y: 340 },
      ];
      Object.assign(base, { points: pts, ...boundsOfPoints(pts) });
      break;
    }
    case "pen":
      Object.assign(base, { points: [], x: 320, y: 240, w: 0, h: 0 });
      break;
    case "text":
      Object.assign(base, { text: "テキスト", fontSize: 20, fontBold: false, textAlign: "tl" as TextAlign9, w: 220, h: 40 });
      break;
    case "table":
      Object.assign(base, {
        rows: 3,
        cols: 3,
        cells: [
          ["項目", "基準値", "実測・確認"],
          ["", "", ""],
          ["", "", ""],
        ],
        headerBgColor: "#e2e8f0",
        w: 360,
        h: 120,
        fontSize: 14,
      });
      break;
    case "dimension":
      Object.assign(base, { x1: 320, y1: 420, x2: 620, y2: 420, x: 320, y: 420, w: 300, h: 0, offset: 0, dimText: "", color: "#2563eb", strokeWidth: 2.5 });
      break;
    case "leader": {
      const pts = [
        { x: 420, y: 320 },
        { x: 540, y: 230 },
        { x: 660, y: 230 },
      ];
      Object.assign(base, { points: pts, ...boundsOfPoints(pts), text: "確認箇所", fontSize: 17, fontBold: true, color: "#dc2626" });
      break;
    }
    case "hatch":
      Object.assign(base, { hatchPattern: "diag" as HatchPattern, hatchSpacing: 14, w: 260, h: 160, color: "#64748b", strokeWidth: 2 });
      break;
    case "cloud":
      Object.assign(base, { w: 280, h: 170, color: "#dc2626" });
      break;
    case "sticky":
      Object.assign(base, {
        w: 220, h: 160, text: "メモ", fontSize: 18, fontBold: false,
        textAlign: "tl" as TextAlign9,
        stickyShape: "rounded" as StickyShape, stickyColor: "yellow" as StickyColorId,
        stickyWithDate: false, dateAuto: false, dateFixed: new Date().toISOString(),
        dateFormat: "yyyy/mm/dd" as DateFormatId, strokeWidth: 2,
      });
      break;
    case "datestamp":
      Object.assign(base, {
        w: 150, h: 150, color: "#dc2626", strokeWidth: 3, fontSize: 18, fontBold: true,
        stampShape: "double_circle" as DateStampShape, stampTop: "", stampBottom: "",
        dateAuto: true, dateFixed: new Date().toISOString(),
        dateFormat: "yyyy/mm/dd" as DateFormatId,
      });
      break;
    default:
      break;
  }
  const el = { ...base, ...partial, kind };
  // points / x1.. が指定された場合は外接矩形を合わせる
  if (partial.points && partial.points.length && partial.x === undefined) {
    Object.assign(el, boundsOfPoints(partial.points));
  }
  if (typeof partial.x1 === "number" && typeof partial.x2 === "number" && partial.x === undefined) {
    const b = boundsOfPoints([
      { x: partial.x1, y: partial.y1 ?? 0 },
      { x: partial.x2, y: partial.y2 ?? 0 },
    ]);
    Object.assign(el, b);
  }
  return el;
}

/** 欠けたフィールドを既定値で補う（v1データ・外部データの読み込み時に使う） */
export function normalizeDoc(doc: FlowDoc): FlowDoc {
  const d = (doc || {}) as FlowDoc;
  const layers: Layer[] =
    Array.isArray(d.layers) && d.layers.length
      ? d.layers.map((l) => ({ id: String(l.id || uid("L")), name: String(l.name || "レイヤー"), visible: l.visible !== false, locked: !!l.locked }))
      : DEFAULT_LAYERS.map((l) => ({ ...l }));
  const firstLayer = layers[0].id;
  const layerOf = (id?: string) => (id && layers.some((l) => l.id === id) ? id : firstLayer);
  const nodes: FlowNode[] = (Array.isArray(d.nodes) ? d.nodes : []).map((n) => ({
    ...n,
    fillOpacity: typeof n.fillOpacity === "number" ? n.fillOpacity : 100,
    okng: n.okng ?? null,
    parentId: n.parentId ?? null,
    layerId: layerOf(n.layerId),
  }));
  const STICKY_SHAPES: StickyShape[] = ["arch", "rect", "rounded", "arrow", "bubble", "circle", "ribbon", "hexagon", "dogear", "wave"];
  const STICKY_COLORS: StickyColorId[] = ["yellow", "pink", "green", "blue", "purple", "orange", "craft", "dark", "white"];
  const STAMP_SHAPES: DateStampShape[] = ["circle", "double_circle", "rect", "rounded_rect", "none"];
  const DATE_FORMATS: DateFormatId[] = ["yyyy/mm/dd", "yyyy-mm-dd", "yyyy.mm.dd", "yyyy年mm月dd日", "reiwa", "yyyy/mm/dd hh:mm", "mm/dd", "mm/dd hh:mm"];
  const elements: DrawEl[] = (Array.isArray(d.elements) ? d.elements : []).map((el) => {
    const out: DrawEl = {
      ...el,
      color: el.color || "#0f172a",
      strokeWidth: typeof el.strokeWidth === "number" ? el.strokeWidth : 3.5,
      lineStyle: el.lineStyle || "solid",
      fillOpacity: typeof el.fillOpacity === "number" ? el.fillOpacity : 100,
      layerId: layerOf(el.layerId),
    };
    // 付箋・日時スタンプの任意フィールドを検証し、欠け・不正値は既定値へ（既存JSON互換）
    if (out.kind === "sticky" || out.kind === "datestamp") {
      if (!STICKY_SHAPES.includes(out.stickyShape as StickyShape)) out.stickyShape = "rounded";
      if (!STICKY_COLORS.includes(out.stickyColor as StickyColorId)) out.stickyColor = "yellow";
      if (!STAMP_SHAPES.includes(out.stampShape as DateStampShape)) out.stampShape = "double_circle";
      if (!DATE_FORMATS.includes(out.dateFormat as DateFormatId)) out.dateFormat = "yyyy/mm/dd";
      out.stickyWithDate = !!out.stickyWithDate;
      out.stampTop = typeof out.stampTop === "string" ? out.stampTop : "";
      out.stampBottom = typeof out.stampBottom === "string" ? out.stampBottom : "";
      out.dateAuto = typeof out.dateAuto === "boolean" ? out.dateAuto : out.kind === "datestamp";
      if (typeof out.dateFixed !== "string" || Number.isNaN(new Date(out.dateFixed).getTime())) out.dateFixed = undefined;
      if (typeof out.text !== "string") out.text = out.kind === "sticky" ? "" : out.text;
      if (typeof out.fontSize !== "number") out.fontSize = 18;
    }
    return out;
  });
  const stamps: StampEl[] = (Array.isArray(d.stamps) ? d.stamps : []).map((s) => ({ ...s, layerId: layerOf(s.layerId) }));
  const paper: PaperSetting =
    d.paper && typeof d.paper === "object"
      ? {
          size: d.paper.size === "a3" || d.paper.size === "free" ? d.paper.size : "a4",
          orient: d.paper.orient === "landscape" ? "landscape" : "portrait",
          showFrame: !!d.paper.showFrame,
        }
      : { ...DEFAULT_PAPER };
  return {
    ...d,
    id: d.id || uid("doc"),
    title: d.title || "新しい図",
    updatedAt: typeof d.updatedAt === "number" ? d.updatedAt : Date.now(),
    nodes,
    edges: Array.isArray(d.edges) ? d.edges : [],
    stamps,
    tasks: Array.isArray(d.tasks) ? d.tasks : [],
    elements,
    layers,
    paper,
    foreign: Array.isArray(d.foreign) ? d.foreign : [],
    lists: Array.isArray(d.lists) ? d.lists : undefined,
  };
}
