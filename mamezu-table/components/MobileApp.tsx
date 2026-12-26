"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  COLOR_PRESETS,
  SHAPES,
  newDrawEl,
  newNode,
  newTask,
  normalizeDoc,
  uid,
  type DrawEl,
  type EdgeSide,
  type FlowDoc,
  type FlowEdge,
  type FlowNode,
  type HatchPattern,
  type Layer,
  type PaperSetting,
  type ScheduleTask,
  type ShapeType,
  type DateFormatId,
  type DateStampShape,
  type StickyColorId,
  type StickyShape,
  type StampEl,
} from "@/lib/types";
import ScheduleView, { ensureNetwork, type SchedSubtab } from "./ScheduleView";
import TaskSheet from "./TaskSheet";
import PropertyPanel, { type PanelCallbacks } from "./PropertyPanel";
import { LayerPanel, PresetPalette, StampPalette } from "./Palettes";
import NextcloudPanel from "./NextcloudPanel";
import { ncRequestConfig } from "@/lib/ncSettings";
import {
  addDays,
  applyShifts,
  buildNetwork,
  buildNetworkSvg,
  buildScheduleSvg,
  computeCpm,
  computeShifts,
  isDelayed,
  shortDate,
  taskForNode,
  todayStr,
  type ShiftProposal,
} from "@/lib/schedule";
import {
  GRID,
  WORLD_H,
  WORLD_W,
  dimensionLinePoints,
  dimensionText,
  elementBounds,
  elementPath,
  leaderPoints,
  nearestSide,
  paperRect,
  rotatePoint,
  shapePath,
  snapPoint,
  textAnchor,
  treeLayout,
  wrapText,
  type Pt,
} from "@/lib/geometry";
import { TEMPLATES, blankDoc, buildKyPoster1Doc } from "@/lib/templates";
import { MODULE_SLOTS } from "@/lib/modules";
import { allStamps, parseStampPack, stampInner, type StampItem } from "@/lib/stamps";
import { DEFAULT_BUNDLE_URL, diffStamps } from "@/lib/stampSync";
import {
  clearSyncedPack,
  loadImportedPack,
  loadSyncMeta,
  loadSyncSettings,
  loadSyncedPack,
  saveImportedPack,
  saveSyncMeta,
  saveSyncSettings,
  saveSyncedPack,
  type StampSyncMeta,
} from "@/lib/stampSyncStore";
import { fromPcSheets, toPcSheets, toPcSheetsWithReport, type ConvertReport } from "@/lib/pcCompat";
import { exportPdf } from "@/lib/pdf";
import { buildPreset, type PresetDef } from "@/lib/presets";
import { borderDash, evaluateTableCell, isMergeCovered, mergeAt, ratioSpans, tableBorderSegments } from "@/lib/table";
import { DATE_FORMATS, STAMP_SHAPES, STICKY_PRESETS, STICKY_SHAPES, datestampLayout, datestampPaths, elDateText, fitFontSize, stickyFoldPath, stickyPath, stickyPreset } from "@/lib/stickyDate";
import { loadDocs, loadFavs, loadRecents, saveDocs, saveFavs, saveRecents } from "@/lib/storage";
import {
  buildAutoTestDoc,
  buildClipboard,
  buildShowcaseDoc,
  cloneDoc,
  deleteItems,
  edgePathD,
  explicitSideNear,
  itemAabb,
  itemLayerId,
  itemRawBounds,
  itemRotation,
  moveItemBy,
  opAddBranch,
  opAddChild,
  opAddEdge,
  opAddNext,
  opAddSibling,
  opDeleteEdge,
  opPlaceStamp,
  opReverseEdge,
  opRewireEdge,
  opUpdateEdge,
  pasteClipboard,
  refKey,
  reorderItem,
  rotatedAnchor,
  routeUi,
  scaleItemTo,
  setItemRotation,
  simplifyPoints,
  type ClipboardData,
  type ItemRef,
} from "./editorOps";
import { buildExportSvg, downloadFile } from "./exportSvg";

type ToolId =
  | "select"
  | "node"
  | "connect"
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
  | "sticky"
  | "datestamp"
  | "stamp"
  | "preset"
  | "eraser";

const TOOLS: { id: ToolId; label: string; icon: string }[] = [
  { id: "select", label: "選択", icon: "↖" },
  { id: "node", label: "フロー", icon: "▭" },
  { id: "connect", label: "接続", icon: "🔗" },
  { id: "rect", label: "矩形", icon: "▭" },
  { id: "circle", label: "楕円", icon: "○" },
  { id: "polygon", label: "多角形", icon: "⬠" },
  { id: "line", label: "直線", icon: "╱" },
  { id: "arrow", label: "矢印", icon: "→" },
  { id: "polyline", label: "折れ線", icon: "⌐" },
  { id: "pen", label: "ペン", icon: "✎" },
  { id: "text", label: "文字", icon: "T" },
  { id: "table", label: "表", icon: "▦" },
  { id: "dimension", label: "寸法", icon: "↔" },
  { id: "leader", label: "引出", icon: "➤" },
  { id: "hatch", label: "ハッチ", icon: "▨" },
  { id: "cloud", label: "雲", icon: "☁" },
  { id: "sticky", label: "付箋", icon: "🗒" },
  { id: "datestamp", label: "日時印", icon: "㊞" },
  { id: "stamp", label: "スタンプ", icon: "★" },
  { id: "preset", label: "略図", icon: "▤" },
  { id: "eraser", label: "消しゴム", icon: "⌫" },
];

type Draft =
  | { kind: "rectlike"; tool: "rect" | "circle" | "hatch" | "cloud" | "sticky" | "datestamp"; start: Pt; cur: Pt }
  | { kind: "line"; tool: "line" | "arrow"; start: Pt; cur: Pt }
  | { kind: "points"; tool: "polygon" | "polyline"; pts: Pt[]; cur: Pt }
  | { kind: "pen"; pts: Pt[] }
  | { kind: "dimension"; p1: Pt; cur: Pt }
  | { kind: "leader"; p1: Pt; cur: Pt };

interface EndpointDrag {
  edgeId: string;
  end: "from" | "to";
  x: number;
  y: number;
  snapId: string | null;
  snapSide: Exclude<EdgeSide, "auto"> | null;
}

type DragState =
  | { mode: "pan"; sx: number; sy: number; tx: number; ty: number; moved: boolean }
  | { mode: "pinch"; dist: number }
  | { mode: "move"; start: Pt; startDoc: FlowDoc; primary: ItemRef; origTopLeft: Pt; moved: boolean; undoPushed: boolean; tapRef: ItemRef; wasSingle: boolean; startClient: Pt }
  | { mode: "resize"; ref: ItemRef; corner: string; orig: { x: number; y: number; w: number; h: number }; center: Pt; rotation: number; startDoc: FlowDoc; moved: boolean; undoPushed: boolean }
  | { mode: "rotate"; ref: ItemRef; center: Pt; startAngle: number; origRot: number; startDoc: FlowDoc; moved: boolean; undoPushed: boolean }
  | { mode: "rubber"; start: Pt; additive: boolean }
  | { mode: "edgeTap"; id: string; startClient: Pt; moved: boolean; wasSingle: boolean }
  | { mode: "endpoint"; edgeId: string; end: "from" | "to"; moved: boolean }
  | { mode: "connectDrag"; fromId: string; fromTap: Pt; startClient: Pt; moved: boolean }
  | { mode: "draw" }
  | { mode: "pen" };

type SheetKind = null | "props" | "layers" | "stamps" | "presets" | "share" | "tools";
type RightTab = "props" | "layers" | "stamps" | "presets";
type PreviewKind = null | "schedule" | "scheduleWeek" | "network";

function opAddTask(doc: FlowDoc, forNodeId?: string): { doc: FlowDoc; taskId: string } {
  const d = cloneDoc(doc);
  d.tasks = d.tasks || [];
  const today = todayStr();
  const node = forNodeId ? d.nodes.find((n) => n.id === forNodeId) : undefined;
  const last = d.tasks.length ? [...d.tasks].sort((a, b) => a.order - b.order)[d.tasks.length - 1] : undefined;
  const start = last ? addDays(last.end, 1) : today;
  const task = newTask({
    name: node ? node.text.split("\n")[0] || "新しい工程" : "新しい工程",
    start,
    end: addDays(start, 2),
    nodeId: forNodeId,
    predecessors: last && !forNodeId ? [last.id] : [],
    order: d.tasks.length,
  });
  d.tasks.push(task);
  const built = buildNetwork(d.tasks, d.network);
  d.tasks = built.tasks;
  d.network = { events: built.events, dummies: built.dummies };
  return { doc: d, taskId: task.id };
}

export default function MobileApp() {
  const [docs, setDocs] = useState<FlowDoc[]>([]);
  const [doc, setDoc] = useState<FlowDoc | null>(null);
  const [selRefs, setSelRefs] = useState<ItemRef[]>([]);
  const [view, setView] = useState({ scale: 0.36, tx: 0, ty: 10 });
  const [tool, setTool] = useState<ToolId>("select");
  const [nodeShape, setNodeShape] = useState<ShapeType>("process");
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);
  const [hatchOpt, setHatchOpt] = useState<HatchPattern>("diag");
  const [stickyShapeOpt, setStickyShapeOpt] = useState<StickyShape>("rounded");
  const [stickyColorOpt, setStickyColorOpt] = useState<StickyColorId>("yellow");
  const [stampShapeOpt, setStampShapeOpt] = useState<DateStampShape>("double_circle");
  const [dateFormatOpt, setDateFormatOpt] = useState<DateFormatId>("yyyy/mm/dd");
  const [, setNowTick] = useState(0);
  // 自動更新の日時表示を分単位で進める
  useEffect(() => {
    const t = setInterval(() => setNowTick((v) => v + 1), 30000);
    return () => clearInterval(t);
  }, []);
  const [activeLayerId, setActiveLayerId] = useState("L1");
  const [rightTab, setRightTab] = useState<RightTab>("props");
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [badgeNodeId, setBadgeNodeId] = useState<string | null>(null);
  const [pendingStamp, setPendingStamp] = useState<StampItem | null>(null);
  const [snapOn, setSnapOn] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [guides, setGuides] = useState<{ x?: number; y?: number }[]>([]);
  const [toast, setToast] = useState("");
  const [saved, setSaved] = useState(true);
  const [extraStamps, setExtraStamps] = useState<StampItem[]>([]);
  const [syncedStamps, setSyncedStamps] = useState<StampItem[]>([]);
  const [syncMeta, setSyncMeta] = useState<StampSyncMeta | null>(null);
  const [syncUrl, setSyncUrl] = useState(DEFAULT_BUNDLE_URL);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState("");
  const [syncError, setSyncError] = useState("");
  const syncedRef = useRef<StampItem[]>([]);
  const syncMetaRef = useRef<StampSyncMeta | null>(null);
  const [favs, setFavs] = useState<string[]>([]);
  const [recents, setRecents] = useState<string[]>([]);
  const [testResult, setTestResult] = useState("");
  const [mainTab, setMainTab] = useState<"flow" | "schedule">("flow");
  const [schedSubtab, setSchedSubtab] = useState<SchedSubtab>("bar");
  const [taskSheetId, setTaskSheetId] = useState<string | null>(null);
  const [cascade, setCascade] = useState<ShiftProposal[] | null>(null);
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const [previewKind, setPreviewKind] = useState<PreviewKind>(null);
  const [connect, setConnect] = useState<{ fromId: string | null; fromTap?: Pt } | null>(null);
  const [connectCursor, setConnectCursor] = useState<Pt | null>(null);
  const [rewire, setRewire] = useState<{ edgeId: string; end: "from" | "to" } | null>(null);
  const [endpointDrag, setEndpointDrag] = useState<EndpointDrag | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [rubber, setRubber] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [multiMode, setMultiMode] = useState(false);
  const [cellSel, setCellSel] = useState<{ r: number; c: number } | null>(null);
  const [cursorWorld, setCursorWorld] = useState<Pt>({ x: 0, y: 0 });
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [importReport, setImportReport] = useState<{ report: ConvertReport; skipped: number; viaMobileMeta: boolean; title: string } | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfIncludeSchedule, setPdfIncludeSchedule] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [ncAutoSave, setNcAutoSave] = useState(false);
  const [ncFiles, setNcFiles] = useState<Record<string, string>>({});
  const [ncStatus, setNcStatus] = useState("");
  const [focusTextToken, setFocusTextToken] = useState(0);
  const today = todayStr();

  const undoRef = useRef<string[]>([]);
  const redoRef = useRef<string[]>([]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const dragRef = useRef<DragState | null>(null);
  const endpointDragRef = useRef<EndpointDrag | null>(null);
  const lastTapRef = useRef<{ key: string; t: number }>({ key: "", t: 0 });
  const lastClickRef = useRef<{ t: number; x: number; y: number }>({ t: 0, x: 0, y: 0 });
  const fileRef = useRef<HTMLInputElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ncHashRef = useRef<Record<string, string>>({});
  const ncAutoSaveRef = useRef(false);
  const ncFilesRef = useRef<Record<string, string>>({});
  const clipboardRef = useRef<ClipboardData | null>(null);
  const pasteCountRef = useRef(0);
  const spaceRef = useRef(false);
  const docRef = useRef<FlowDoc | null>(null);
  const selRef = useRef<ItemRef[]>([]);

  useEffect(() => {
    docRef.current = doc;
    selRef.current = selRefs;
    (window as unknown as Record<string, unknown>).__MAMEZU__ = {
      getDoc: () => docRef.current,
      getSel: () => selRef.current,
    };
  }, [doc, selRefs]);

  const isPc = useCallback(() => typeof window !== "undefined" && window.innerWidth >= 1024, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  }, []);

  useEffect(() => {
    setDocs(loadDocs());
    setFavs(loadFavs());
    setRecents(loadRecents());
    try {
      const a = localStorage.getItem("mamezu_nc_autosave") === "1";
      setNcAutoSave(a);
      ncAutoSaveRef.current = a;
      const f = JSON.parse(localStorage.getItem("mamezu_nc_files") || "{}") as Record<string, string>;
      setNcFiles(f);
      ncFilesRef.current = f;
    } catch {}
    // スタンプ同期: 保存済み同期パックと設定を読み込む
    setSyncUrl(loadSyncSettings().url);
    const meta = loadSyncMeta();
    setSyncMeta(meta);
    syncMetaRef.current = meta;
    void loadSyncedPack().then((data) => {
      if (data) {
        setSyncedStamps(data.items);
        syncedRef.current = data.items;
      }
    });
    // 手動読み込みパック（標準パック等）も保存済みなら復元する
    void loadImportedPack().then((data) => {
      if (data) setExtraStamps(data.items);
    });
  }, []);

  // ---------- スタンプ同期 ----------
  const syncStamps = useCallback(async () => {
    setSyncBusy(true);
    setSyncError("");
    setSyncMessage("描画システムから取得しています…");
    try {
      const res = await fetch("/api/stamps/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: syncUrl, knownHash: syncMetaRef.current?.hash || undefined }),
      });
      const j = (await res.json()) as {
        ok?: boolean;
        error?: string;
        hash?: string;
        unchanged?: boolean;
        pack?: unknown;
        errors?: { id: string; reason: string }[];
      };
      if (!res.ok || !j.ok) throw new Error(j.error || "同期に失敗しました");
      if (j.unchanged) {
        setSyncMessage("更新はありませんでした（前回と同じ内容です）。");
        showToast("スタンプは最新です");
        return;
      }
      const items = parseStampPack(j.pack);
      if (!items.length) throw new Error("同期データを取り込めませんでした");
      const diff = diffStamps(syncedRef.current, items);
      const syncedAt = new Date().toISOString();
      const categories = ((j.pack as { categories?: { id: string; name: string; icon: string }[] })?.categories || []).map((c) => ({
        id: c.id,
        name: c.name,
        icon: c.icon || "",
      }));
      const saved = await saveSyncedPack({ hash: j.hash || "", syncedAt, categories, items });
      const meta: StampSyncMeta = { hash: j.hash || "", syncedAt, total: diff.total, added: diff.added, updated: diff.updated, removed: diff.removed };
      saveSyncMeta(meta);
      setSyncMeta(meta);
      syncMetaRef.current = meta;
      setSyncedStamps(items);
      syncedRef.current = items;
      const convNote = j.errors?.length ? `（変換できなかったスタンプ ${j.errors.length} 点）` : "";
      const saveNote = saved ? "" : "（ブラウザ保存に失敗したため、再読み込みで消えます）";
      setSyncMessage(`同期完了: 全 ${diff.total} 点（追加 ${diff.added}・更新 ${diff.updated}・削除 ${diff.removed}）${convNote}${saveNote}`);
      showToast(`スタンプを同期しました（${diff.total}点）`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "同期に失敗しました";
      setSyncError(`${msg} 既存のスタンプはそのまま使えます。`);
      setSyncMessage("");
    } finally {
      setSyncBusy(false);
    }
  }, [syncUrl, showToast]);

  const clearSync = useCallback(async () => {
    await clearSyncedPack();
    setSyncedStamps([]);
    syncedRef.current = [];
    setSyncMeta(null);
    syncMetaRef.current = null;
    setSyncMessage("同期データを削除しました。");
    setSyncError("");
  }, []);

  const changeSyncUrl = useCallback((url: string) => {
    setSyncUrl(url);
    saveSyncSettings({ url });
  }, []);

  // ---------- Nextcloud連携 ----------
  const sheetsJsonOf = useCallback((d: FlowDoc) => JSON.stringify({ sheets: toPcSheetsWithReport(d).sheets }, null, 2), []);

  const setNcFileFor = useCallback((docId: string, name: string) => {
    const next = { ...ncFilesRef.current, [docId]: name };
    ncFilesRef.current = next;
    setNcFiles(next);
    try {
      localStorage.setItem("mamezu_nc_files", JSON.stringify(next));
    } catch {}
  }, []);

  const ncSaveNow = useCallback(
    async (d: FlowDoc, name: string, quiet = false): Promise<boolean> => {
      const data = sheetsJsonOf(d);
      if (ncHashRef.current[d.id] === data) return true;
      try {
        const nc = ncRequestConfig();
        const res = await fetch("/api/nextcloud/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(nc ? { name, data, nc } : { name, data }),
        });
        const j = await res.json();
        if (!res.ok || !j.ok) throw new Error(j.error || "保存に失敗しました");
        ncHashRef.current[d.id] = data;
        setNcFileFor(d.id, j.name);
        setNcStatus(`Nextcloudへ保存済み ${new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}`);
        return true;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "不明なエラー";
        setNcStatus(`Nextcloud自動保存に失敗: ${msg}（ローカル保存は継続中）`);
        if (!quiet) showToast(`Nextcloudへの保存に失敗しました: ${msg}`);
        return false;
      }
    },
    [sheetsJsonOf, setNcFileFor, showToast]
  );

  const maybeNcAutosave = useCallback(
    (d: FlowDoc) => {
      if (!ncAutoSaveRef.current) return;
      const name = ncFilesRef.current[d.id];
      if (!name) return;
      if (ncTimer.current) clearTimeout(ncTimer.current);
      ncTimer.current = setTimeout(() => {
        ncSaveNow(d, name, true);
      }, 2500);
    },
    [ncSaveNow]
  );

  const handleNcAutosaveChange = useCallback(
    (v: boolean) => {
      setNcAutoSave(v);
      ncAutoSaveRef.current = v;
      try {
        localStorage.setItem("mamezu_nc_autosave", v ? "1" : "0");
      } catch {}
      const d = docRef.current;
      if (v && d && ncFilesRef.current[d.id]) ncSaveNow(d, ncFilesRef.current[d.id], true);
      if (v && d && !ncFilesRef.current[d.id]) setNcStatus("自動保存を有効にしました。先に一度手動で保存してください");
    },
    [ncSaveNow]
  );

  const handleNcSaved = useCallback(
    (name: string) => {
      const d = docRef.current;
      if (!d) return;
      setNcFileFor(d.id, name);
      ncHashRef.current[d.id] = sheetsJsonOf(d);
      setNcStatus(`Nextcloudへ保存済み ${new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}`);
    },
    [setNcFileFor, sheetsJsonOf]
  );

  const persist = useCallback((d: FlowDoc) => {
    setSaved(false);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      setDocs((prev) => {
        const next = [d, ...prev.filter((p) => p.id !== d.id)].sort((a, b) => b.updatedAt - a.updatedAt);
        saveDocs(next);
        return next;
      });
      setSaved(true);
      maybeNcAutosave(d);
    }, 400);
  }, [maybeNcAutosave]);

  const pushUndoSnapshot = useCallback(() => {
    const cur = docRef.current;
    if (!cur) return;
    undoRef.current.push(JSON.stringify(cur));
    if (undoRef.current.length > 60) undoRef.current.shift();
    redoRef.current = [];
  }, []);

  const applyDoc = useCallback(
    (d: FlowDoc, pushUndo = true) => {
      if (pushUndo) pushUndoSnapshot();
      const nd = { ...d, updatedAt: Date.now() };
      setDoc(nd);
      docRef.current = nd;
      persist(nd);
    },
    [persist, pushUndoSnapshot]
  );

  const applyScheduleDoc = useCallback(
    (next: FlowDoc, opts?: { pushUndo?: boolean; changedTaskId?: string; structural?: boolean }) => {
      applyDoc(next, opts?.pushUndo ?? false);
      if (opts?.changedTaskId) {
        const proposals = computeShifts(next.tasks || [], opts.changedTaskId);
        if (proposals.length) setCascade(proposals);
      }
    },
    [applyDoc]
  );

  const openScheduleTab = useCallback(
    (sub: SchedSubtab = "bar") => {
      if (doc) {
        const ensured = ensureNetwork(doc);
        if (ensured !== doc) applyDoc(ensured, false);
      }
      setMainTab("schedule");
      setSchedSubtab(sub);
    },
    [doc, applyDoc]
  );

  const addTask = useCallback(
    (forNodeId?: string) => {
      if (!doc) return;
      const { doc: nd, taskId } = opAddTask(doc, forNodeId);
      applyDoc(nd, true);
      setTaskSheetId(taskId);
    },
    [doc, applyDoc]
  );

  const fitView = useCallback((d: FlowDoc) => {
    const wrap = wrapRef.current;
    const cw = wrap?.clientWidth || 390;
    const ch = wrap?.clientHeight || 600;
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    const grow = (x: number, y: number, w: number, h: number) => {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + w);
      maxY = Math.max(maxY, y + h);
    };
    d.nodes.forEach((n) => grow(n.x, n.y, n.w, n.h));
    d.stamps.forEach((s) => grow(s.x, s.y, s.w, s.h));
    (d.elements || []).forEach((el) => {
      const b = elementBounds(el);
      grow(b.x, b.y, b.w, b.h);
    });
    if (!isFinite(minX)) {
      minX = 0;
      minY = 0;
      maxX = WORLD_W;
      maxY = 700;
    }
    const scale = Math.max(0.1, Math.min((cw - 32) / (maxX - minX + 60), (ch - 32) / (maxY - minY + 60), 1.3));
    const tx = (cw - (maxX - minX) * scale) / 2 - minX * scale;
    const ty = Math.max(12, (ch - (maxY - minY) * scale) / 2 - minY * scale);
    setView({ scale, tx, ty });
  }, []);

  const openDoc = useCallback(
    (dIn: FlowDoc) => {
      const d = normalizeDoc(dIn);
      undoRef.current = [];
      redoRef.current = [];
      clipboardRef.current = null;
      setDoc(d);
      docRef.current = d;
      setSelRefs([]);
      setTool("select");
      setConnect(null);
      setRewire(null);
      setEndpointDrag(null);
      endpointDragRef.current = null;
      setDraft(null);
      setSheet(null);
      setMainTab("flow");
      setTaskSheetId(null);
      setActiveLayerId(d.layers?.[0]?.id || "L1");
      setCellSel(null);
      setTimeout(() => fitView(d), 40);
    },
    [fitView]
  );

  const createFromTemplate = useCallback(
    (id: string) => {
      const t = TEMPLATES.find((x) => x.id === id);
      const d = t ? t.build() : blankDoc();
      setDocs((prev) => {
        const next = [d, ...prev];
        saveDocs(next);
        return next;
      });
      openDoc(d);
      return d;
    },
    [openDoc]
  );

  const createFromPreset = useCallback(
    (p: PresetDef) => {
      const built = buildPreset(p.key, { x: 80, y: 140 });
      const d = normalizeDoc({
        id: uid("doc"),
        title: p.name.replace(/^\S+\s+/, ""),
        updatedAt: Date.now(),
        nodes: [],
        edges: [],
        stamps: [],
        tasks: [],
        elements: built.elements,
      });
      setDocs((prev) => {
        const next = [d, ...prev];
        saveDocs(next);
        return next;
      });
      openDoc(d);
      showToast(`略図「${p.name}」で新しい図を作りました`);
    },
    [openDoc, showToast]
  );

  // ---------- 検証・スクリーンショット用モード ----------
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const screen = params.get("screen");
    if (params.get("test") !== "1") {
      if (screen && screen !== "home") {
        if (screen === "draw" || screen === "draw-select" || screen === "layers") {
          const d = buildShowcaseDoc();
          setDocs((prev) => {
            const next = [d, ...prev];
            saveDocs(next);
            return next;
          });
          openDoc(d);
          if (screen === "draw-select")
            setTimeout(() => {
              const tbl = (d.elements || []).find((e) => e.kind === "table");
              if (tbl) {
                setSelRefs([{ kind: "element", id: tbl.id }]);
                setCellSel({ r: 1, c: 1 });
                if (!isPc()) setSheet("props");
              }
            }, 300);
          if (screen === "layers")
            setTimeout(() => {
              if (isPc()) setRightTab("layers");
              else setSheet("layers");
            }, 300);
          return;
        }
        if (screen === "nextcloud") {
          const d = createFromTemplate("safety");
          setTimeout(() => setSheet("share"), 400);
          return;
        }
        if (screen === "autotest") {
          const d = buildAutoTestDoc();
          setDocs((prev) => {
            const next = [d, ...prev];
            saveDocs(next);
            return next;
          });
          openDoc(d);
          return;
        }
        const schedScreens = ["schedule", "network", "schedule-edit", "schedule-export", "network-export", "flow-schedule"];
        const kyScreens = ["connect", "edge", "flow"];
        const d = createFromTemplate(kyScreens.includes(screen) ? "ky-poster1" : schedScreens.includes(screen) ? "schedule-sample" : "safety");
        if (screen === "connect")
          setTimeout(() => {
            setTool("connect");
            setConnect({ fromId: d.nodes[2]?.id || null });
            setConnectCursor({ x: 620, y: 470 });
          }, 300);
        if (screen === "edge") setTimeout(() => setSelRefs([{ kind: "edge", id: d.edges[2]?.id || "" }]), 300);
        if (screen === "stamps")
          setTimeout(() => {
            if (isPc()) setRightTab("stamps");
            else setSheet("stamps");
          }, 300);
        if (screen === "presets")
          setTimeout(() => {
            if (isPc()) setRightTab("presets");
            else setSheet("presets");
          }, 300);
        if (screen === "edit")
          setTimeout(() => {
            setSelRefs([{ kind: "node", id: d.nodes[1]?.id || d.nodes[0].id }]);
            if (!isPc()) setSheet("props");
          }, 300);
        if (screen === "share") setTimeout(() => setSheet("share"), 300);
        if (screen === "pdf") setTimeout(() => setPdfOpen(true), 300);
        if (screen === "schedule") setTimeout(() => { setMainTab("schedule"); setSchedSubtab("bar"); }, 300);
        if (screen === "network") setTimeout(() => { setMainTab("schedule"); setSchedSubtab("network"); }, 300);
        if (screen === "schedule-edit") setTimeout(() => { setMainTab("schedule"); setSchedSubtab("bar"); setTaskSheetId((d.tasks || [])[2]?.id || null); }, 300);
        if (screen === "schedule-export") setTimeout(() => setPreviewKind("schedule"), 300);
        if (screen === "network-export") setTimeout(() => setPreviewKind("network"), 300);
      }
      return;
    }
    const log: string[] = [];
    let d = TEMPLATES[0].build();
    log.push(`template:${d.nodes.length}nodes`);
    let r = opAddNext(d, d.nodes[0].id);
    d = r.doc;
    r = opAddChild(d, d.nodes[1].id);
    d = r.doc;
    r = opAddSibling(d, r.newId);
    d = r.doc;
    r = opAddBranch(d, d.nodes[2].id);
    d = r.doc;
    log.push(`flowOps:${d.nodes.length}nodes/${d.edges.length}edges`);
    const ky = allStamps([]).find((s) => s.id === "hiyari_ok_point_call")!;
    r = opPlaceStamp(d, ky, 700, 200, null);
    d = r.doc;
    log.push(`stamps:${d.stamps.length}`);
    saveDocs([d]);
    const reloaded = loadDocs()[0];
    log.push(`reload:${reloaded && reloaded.nodes.length === d.nodes.length ? "ok" : "ng"}`);
    const pc = toPcSheets(d);
    const back = fromPcSheets(pc);
    log.push(`roundtrip:${back && back.doc.nodes.length === d.nodes.length && back.doc.edges.length === d.edges.length ? "ok" : "ng"}`);
    const pcOnly = JSON.parse(JSON.stringify(pc));
    delete pcOnly.sheets[0].mobile;
    const conv = fromPcSheets(pcOnly);
    log.push(`pcConvert:nodes=${conv?.doc.nodes.length} edges=${conv?.doc.edges.length} skipped=${conv?.skipped}`);
    const svg = buildExportSvg(d);
    log.push(`svg:${svg.includes("<svg") && svg.length > 500 ? "ok" : "ng"}`);
    // 自由描画要素の往復
    const sc = buildShowcaseDoc();
    const scPc = toPcSheetsWithReport(sc);
    const scBack = fromPcSheets(scPc);
    log.push(`showcaseRoundtrip:elements=${scBack?.doc.elements?.length}/${sc.elements?.length} layers=${scBack?.doc.layers?.length}`);
    const scPcOnly = JSON.parse(JSON.stringify(scPc));
    delete scPcOnly.sheets[0].mobile;
    const scConv = fromPcSheets(scPcOnly);
    log.push(`showcasePcConvert:elements=${scConv?.doc.elements?.length} skipped=${scConv?.skipped} reportSkipped=${scConv?.report.skipped.map((s) => `${s.type}x${s.count}`).join(",")}`);
    const scSvg = buildExportSvg(sc);
    log.push(`showcaseSvg:table=${scSvg.includes("実測") ? "ok" : "ng"} hatch=${scSvg.includes("hatch-") ? "ok" : "ng"}`);
    // 工程表
    const sd = TEMPLATES.find((t) => t.id === "schedule-sample")!.build();
    const cpm1 = computeCpm(sd);
    log.push(`cpmDuration:${cpm1?.projectDuration}`);
    const backS = fromPcSheets(toPcSheets(sd));
    log.push(`schedRoundtrip:${backS && (backS.doc.tasks || []).length === (sd.tasks || []).length ? "ok" : "ng"}`);
    // 手動接続
    const kyDoc = buildKyPoster1Doc();
    const mc1 = opAddEdge(kyDoc, kyDoc.nodes[0].id, kyDoc.nodes[0].id);
    log.push(`mcSelf:${mc1.error ? "blocked" : "BAD"}`);
    const mc2 = opAddEdge(kyDoc, kyDoc.nodes[0].id, kyDoc.nodes[1].id);
    log.push(`mcDup:${mc2.error ? "blocked" : "BAD"}`);
    const mc3 = opAddEdge(kyDoc, kyDoc.nodes[1].id, kyDoc.nodes[0].id, { x: kyDoc.nodes[0].x + kyDoc.nodes[0].w / 2, y: kyDoc.nodes[0].y + kyDoc.nodes[0].h });
    const mc3Edge = mc3.doc.edges.find((e) => e.id === mc3.edgeId);
    log.push(`mcReverse:${mc3.edgeId ? `ok sides=${mc3Edge?.fromSide}/${mc3Edge?.toSide}` : "BAD"}`);
    const mc4 = opRewireEdge(mc3.doc, mc3.edgeId, "to", kyDoc.nodes[3].id, { x: kyDoc.nodes[3].x, y: kyDoc.nodes[3].y + 36 });
    const mc4Edge = mc4.doc.edges.find((e) => e.id === mc3.edgeId);
    log.push(`mcRewire:${!mc4.error && mc4Edge?.to === kyDoc.nodes[3].id ? `ok toSide=${mc4Edge?.toSide}` : "BAD"}`);
    const mc7 = opDeleteEdge(mc4.doc, mc3.edgeId);
    log.push(`mcDelete:${mc7.edges.length === kyDoc.edges.length && mc7.nodes.length === kyDoc.nodes.length ? "ok" : "BAD"}`);
    d = sd;
    setDocs([d]);
    openDoc(d);
    setTestResult(log.join(" | "));
    (window as unknown as Record<string, unknown>).__TEST__ = log.join(" | ");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- 派生状態 ----------
  const layers: Layer[] = doc?.layers || [];
  const layerById = useMemo(() => new Map(layers.map((l) => [l.id, l])), [layers]);
  const layerVisible = useCallback((id?: string) => layerById.get(id || layers[0]?.id || "")?.visible !== false, [layerById, layers]);
  const layerLocked = useCallback((id?: string) => !!layerById.get(id || layers[0]?.id || "")?.locked, [layerById, layers]);

  const singleRef = selRefs.length === 1 ? selRefs[0] : null;
  const selectedNode: FlowNode | null = useMemo(() => {
    if (!doc || singleRef?.kind !== "node") return null;
    return doc.nodes.find((n) => n.id === singleRef.id) || null;
  }, [doc, singleRef]);
  const selectedEdge: FlowEdge | null = useMemo(() => {
    if (!doc || singleRef?.kind !== "edge") return null;
    return doc.edges.find((e) => e.id === singleRef.id) || null;
  }, [doc, singleRef]);
  const selectedStamp: StampEl | null = useMemo(() => {
    if (!doc || singleRef?.kind !== "stamp") return null;
    return doc.stamps.find((s) => s.id === singleRef.id) || null;
  }, [doc, singleRef]);
  const selectedElement: DrawEl | null = useMemo(() => {
    if (!doc || singleRef?.kind !== "element") return null;
    return (doc.elements || []).find((e) => e.id === singleRef.id) || null;
  }, [doc, singleRef]);

  const stampsAll = useMemo(() => allStamps([...syncedStamps, ...extraStamps]), [syncedStamps, extraStamps]);
  const docCpm = useMemo(() => (doc ? computeCpm(doc) : null), [doc]);

  const toWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = wrapRef.current?.getBoundingClientRect();
      const x = clientX - (rect?.left || 0);
      const y = clientY - (rect?.top || 0);
      return { x: (x - view.tx) / view.scale, y: (y - view.ty) / view.scale, sx: x, sy: y };
    },
    [view]
  );

  const viewCenterWorld = useCallback(() => {
    const rect = wrapRef.current?.getBoundingClientRect();
    return toWorld((rect?.left || 0) + (rect?.width || 390) / 2, (rect?.top || 0) + (rect?.height || 600) / 2);
  }, [toWorld]);

  const snapTol = Math.max(6, Math.min(30, 13 / view.scale));
  const snapPt = useCallback(
    (p: Pt, excludeIds: string[] = []): Pt => {
      if (!doc) return p;
      const r = snapPoint(p, doc, { tolerance: snapTol, grid: snapOn, excludeIds });
      setGuides(r.guides);
      return r.point;
    },
    [doc, snapTol, snapOn]
  );

  const nodeAt = useCallback(
    (p: Pt): FlowNode | null => {
      if (!doc) return null;
      for (let i = doc.nodes.length - 1; i >= 0; i--) {
        const n = doc.nodes[i];
        if (!layerVisible(n.layerId) || layerLocked(n.layerId)) continue;
        const q = n.rotation ? rotatePoint(p, { x: n.x + n.w / 2, y: n.y + n.h / 2 }, -n.rotation) : p;
        if (q.x >= n.x && q.x <= n.x + n.w && q.y >= n.y && q.y <= n.y + n.h) return n;
      }
      return null;
    },
    [doc, layerVisible, layerLocked]
  );

  // ---------- 基本編集 ----------
  const undo = useCallback(() => {
    const cur = docRef.current;
    if (!cur || !undoRef.current.length) return;
    redoRef.current.push(JSON.stringify(cur));
    const prev = JSON.parse(undoRef.current.pop()!) as FlowDoc;
    setDoc(prev);
    docRef.current = prev;
    persist(prev);
    setSelRefs([]);
    setConnect(null);
    setRewire(null);
    setDraft(null);
  }, [persist]);
  const redo = useCallback(() => {
    const cur = docRef.current;
    if (!cur || !redoRef.current.length) return;
    undoRef.current.push(JSON.stringify(cur));
    const next = JSON.parse(redoRef.current.pop()!) as FlowDoc;
    setDoc(next);
    docRef.current = next;
    persist(next);
    setSelRefs([]);
    setConnect(null);
    setRewire(null);
    setDraft(null);
  }, [persist]);

  const patchNode = useCallback(
    (id: string, patch: Partial<FlowNode>, push = false) => {
      if (!doc) return;
      const nd = cloneDoc(doc);
      const t = nd.nodes.find((n) => n.id === id);
      if (!t) return;
      Object.assign(t, patch);
      applyDoc(nd, push);
    },
    [doc, applyDoc]
  );
  const patchElement = useCallback(
    (id: string, patch: Partial<DrawEl>, push = false) => {
      if (!doc) return;
      const nd = cloneDoc(doc);
      const t = (nd.elements || []).find((e) => e.id === id);
      if (!t) return;
      Object.assign(t, patch);
      applyDoc(nd, push);
    },
    [doc, applyDoc]
  );
  const patchStamp = useCallback(
    (id: string, patch: Partial<StampEl>, push = false) => {
      if (!doc) return;
      const nd = cloneDoc(doc);
      const t = nd.stamps.find((s) => s.id === id);
      if (!t) return;
      Object.assign(t, patch);
      applyDoc(nd, push);
    },
    [doc, applyDoc]
  );
  const patchEdge = useCallback(
    (id: string, patch: Partial<FlowEdge>, push = false) => {
      if (!doc) return;
      applyDoc(opUpdateEdge(doc, id, patch), push);
    },
    [doc, applyDoc]
  );

  const deleteSelection = useCallback(() => {
    if (!doc || !selRefs.length) return;
    applyDoc(deleteItems(doc, selRefs), true);
    setSelRefs([]);
    setSheet(null);
    showToast("削除しました（↩で戻せます）");
  }, [doc, selRefs, applyDoc, showToast]);

  const copySelection = useCallback(() => {
    if (!doc || !selRefs.length) return;
    clipboardRef.current = buildClipboard(doc, selRefs);
    pasteCountRef.current = 0;
    showToast("コピーしました");
  }, [doc, selRefs, showToast]);

  const pasteClipboardAction = useCallback(() => {
    if (!doc || !clipboardRef.current) return;
    pasteCountRef.current += 1;
    const { doc: nd, refs } = pasteClipboard(doc, clipboardRef.current, 24 * pasteCountRef.current);
    applyDoc(nd, true);
    setSelRefs(refs);
  }, [doc, applyDoc]);

  const duplicateSelection = useCallback(() => {
    if (!doc || !selRefs.length) return;
    const clip = buildClipboard(doc, selRefs);
    const { doc: nd, refs } = pasteClipboard(doc, clip, 28);
    applyDoc(nd, true);
    setSelRefs(refs);
  }, [doc, selRefs, applyDoc]);

  const selectAll = useCallback(() => {
    if (!doc) return;
    const refs: ItemRef[] = [];
    doc.nodes.forEach((n) => {
      if (layerVisible(n.layerId) && !layerLocked(n.layerId)) refs.push({ kind: "node", id: n.id });
    });
    (doc.elements || []).forEach((el) => {
      if (layerVisible(el.layerId) && !layerLocked(el.layerId)) refs.push({ kind: "element", id: el.id });
    });
    doc.stamps.forEach((s) => {
      if (!s.badgeOf && layerVisible(s.layerId) && !layerLocked(s.layerId)) refs.push({ kind: "stamp", id: s.id });
    });
    setSelRefs(refs);
  }, [doc, layerVisible, layerLocked]);

  // ---------- 接続 ----------
  const startConnect = useCallback(
    (fromId?: string) => {
      setRewire(null);
      setDraft(null);
      setTool("connect");
      setConnect({ fromId: fromId || null });
      setSheet(null);
      showToast(fromId ? "接続: 先のノードをクリック（ドラッグでも可）" : "接続: 元のノードをクリック → 先のノードをクリック");
    },
    [showToast]
  );

  const createEdge = useCallback(
    (fromId: string, toId: string, toTap: Pt, fromTap?: Pt) => {
      if (!doc) return;
      const r = opAddEdge(doc, fromId, toId, toTap, fromTap);
      if (r.error) {
        showToast(r.error);
        if (r.existingId) {
          setConnect(null);
          setTool("select");
          setSelRefs([{ kind: "edge", id: r.existingId }]);
        }
        return;
      }
      applyDoc(r.doc, true);
      setConnect(null);
      setTool("select");
      setSelRefs([{ kind: "edge", id: r.edgeId }]);
      if (!isPc()) setSheet("props");
      showToast("線をつなぎました。ラベルを付けられます");
    },
    [doc, applyDoc, showToast, isPc]
  );

  const startRewire = useCallback(
    (edgeId: string, end: "from" | "to") => {
      setConnect(null);
      setTool("select");
      setRewire({ edgeId, end });
      setSheet(null);
      showToast(end === "from" ? "元をつなぎ替え: 新しい元のノードをタップ（端点ドラッグでも可）" : "先をつなぎ替え: 新しい先のノードをタップ（端点ドラッグでも可）");
    },
    [showToast]
  );

  const applyRewire = useCallback(
    (edgeId: string, end: "from" | "to", newNodeId: string, tap?: Pt, snapSide?: Exclude<EdgeSide, "auto"> | null) => {
      if (!doc) return;
      const r = opRewireEdge(doc, edgeId, end, newNodeId, tap, snapSide);
      if (r.error) {
        showToast(r.error);
        return;
      }
      applyDoc(r.doc, true);
      setSelRefs([{ kind: "edge", id: edgeId }]);
      showToast("つなぎ替えました");
    },
    [doc, applyDoc, showToast]
  );

  const removeEdge = useCallback(
    (edgeId: string) => {
      if (!doc) return;
      applyDoc(opDeleteEdge(doc, edgeId), true);
      setSelRefs([]);
      setSheet(null);
      setRewire(null);
      showToast("接続を外しました（ノードは残ります）");
    },
    [doc, applyDoc, showToast]
  );

  const reverseEdge = useCallback(
    (edgeId: string) => {
      if (!doc) return;
      const r = opReverseEdge(doc, edgeId);
      if (r.error) {
        showToast(r.error);
        return;
      }
      applyDoc(r.doc, true);
      showToast("線の向きを反転しました");
    },
    [doc, applyDoc, showToast]
  );

  const snapForEndpoint = useCallback(
    (pt: Pt, edgeId: string, end: "from" | "to"): { snapId: string | null; snapSide: Exclude<EdgeSide, "auto"> | null } => {
      if (!doc) return { snapId: null, snapSide: null };
      const edge = doc.edges.find((e) => e.id === edgeId);
      if (!edge) return { snapId: null, snapSide: null };
      const oppositeId = end === "from" ? edge.to : edge.from;
      const threshold = Math.max(36, 44 / view.scale);
      let best: FlowNode | null = null;
      let bestD = threshold;
      for (const n of doc.nodes) {
        if (n.id === oppositeId) continue;
        if (!layerVisible(n.layerId) || layerLocked(n.layerId)) continue;
        const a = itemAabb(doc, { kind: "node", id: n.id }) || n;
        const cx = Math.max(a.x, Math.min(pt.x, a.x + a.w));
        const cy = Math.max(a.y, Math.min(pt.y, a.y + a.h));
        const d = Math.hypot(pt.x - cx, pt.y - cy);
        if (d <= bestD) {
          bestD = d;
          best = n;
        }
      }
      if (!best) return { snapId: null, snapSide: null };
      return { snapId: best.id, snapSide: nearestSide(best, pt) };
    },
    [doc, view.scale, layerVisible, layerLocked]
  );

  // ---------- ツール切替・配置 ----------
  const switchTool = useCallback(
    (t: ToolId) => {
      setDraft(null);
      setGuides([]);
      setRewire(null);
      if (t === "connect") {
        startConnect(selectedNode?.id);
        return;
      }
      setConnect(null);
      setTool(t);
      if (t === "stamp") {
        if (isPc()) setRightTab("stamps");
        else setSheet("stamps");
      }
      if (t === "preset") {
        if (isPc()) setRightTab("presets");
        else setSheet("presets");
      }
    },
    [startConnect, selectedNode, isPc]
  );

  const addElement = useCallback(
    (el: DrawEl, opts?: { focusText?: boolean; openProps?: boolean }) => {
      if (!doc) return;
      const nd = cloneDoc(doc);
      nd.elements = nd.elements || [];
      nd.elements.push(el);
      applyDoc(nd, true);
      setSelRefs([{ kind: "element", id: el.id }]);
      setTool("select");
      setDraft(null);
      setGuides([]);
      if (el.kind === "table") setCellSel({ r: 0, c: 0 });
      if (opts?.focusText) setFocusTextToken((v) => v + 1);
      if (!isPc() && opts?.openProps) setSheet("props");
    },
    [doc, applyDoc, isPc]
  );

  const placeNodeAt = useCallback(
    (p: Pt) => {
      if (!doc) return;
      const w = nodeShape === "connector" ? 84 : nodeShape === "decision" ? 260 : 220;
      const h = nodeShape === "decision" ? 110 : nodeShape === "connector" ? 84 : 68;
      const node = newNode({
        x: Math.max(0, p.x - w / 2),
        y: Math.max(0, p.y - h / 2),
        w,
        h,
        shape: nodeShape,
        text: SHAPES.find((s) => s.id === nodeShape)?.label || "工程",
        layerId: activeLayerId,
      });
      const nd = cloneDoc(doc);
      nd.nodes.push(node);
      applyDoc(nd, true);
      setSelRefs([{ kind: "node", id: node.id }]);
      setTool("select");
      setFocusTextToken((v) => v + 1);
      if (!isPc()) setSheet("props");
    },
    [doc, nodeShape, activeLayerId, applyDoc, isPc]
  );

  const placeStampItem = useCallback(
    (item: StampItem) => {
      if (!doc) return;
      setRecents((prev) => {
        const next = [item.id, ...prev.filter((x) => x !== item.id)];
        saveRecents(next);
        return next;
      });
      if (badgeNodeId) {
        const { doc: nd } = opPlaceStamp(doc, item, 0, 0, badgeNodeId, activeLayerId);
        applyDoc(nd, true);
        setSelRefs([{ kind: "node", id: badgeNodeId }]);
        setBadgeNodeId(null);
        setSheet(null);
        showToast("バッジを添付しました");
        return;
      }
      setPendingStamp(item);
      setTool("stamp");
      setSheet(null);
      showToast("配置先をキャンバスでクリックしてください");
    },
    [doc, badgeNodeId, activeLayerId, applyDoc, showToast]
  );

  const toggleFav = useCallback((id: string) => {
    setFavs((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      saveFavs(next);
      return next;
    });
  }, []);

  const insertPreset = useCallback(
    (p: PresetDef) => {
      if (!doc) return;
      const c = viewCenterWorld();
      const built = buildPreset(p.key, { x: c.x - 440, y: c.y - 280 });
      const nd = cloneDoc(doc);
      nd.elements = nd.elements || [];
      const refs: ItemRef[] = [];
      for (const el of built.elements) {
        const copy = { ...el, id: uid("el"), layerId: activeLayerId };
        nd.elements.push(copy);
        refs.push({ kind: "element", id: copy.id });
      }
      applyDoc(nd, true);
      setSelRefs(refs);
      setTool("select");
      setSheet(null);
      if (isPc()) setRightTab("props");
      showToast(`略図「${p.name}」を配置しました（${refs.length}点）`);
    },
    [doc, viewCenterWorld, activeLayerId, applyDoc, showToast, isPc]
  );

  const finishPointsDraft = useCallback(() => {
    if (!draft || draft.kind !== "points") return;
    const pts = draft.pts;
    if (draft.tool === "polygon" && pts.length < 3) {
      showToast("多角形は3点以上で確定できます");
      return;
    }
    if (draft.tool === "polyline" && pts.length < 2) {
      showToast("折れ線は2点以上で確定できます");
      return;
    }
    const el = newDrawEl(draft.tool, { points: pts, layerId: activeLayerId, fillColor: draft.tool === "polygon" ? "#dbeafe" : null, fillOpacity: 50 });
    addElement(el);
  }, [draft, activeLayerId, addElement, showToast]);

  // ---------- 入出力 ----------
  const exportSvgPng = useCallback(
    async (svg: string, name: string) => {
      const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("img"));
        img.src = url;
      });
      const canvas = document.createElement("canvas");
      canvas.width = img.width * 2;
      canvas.height = img.height * 2;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => {
        if (b) downloadFile(name, b);
      }, "image/png");
      showToast("PNGを保存しました");
    },
    [showToast]
  );

  const exportPng = useCallback(async () => {
    if (!doc) return;
    await exportSvgPng(buildExportSvg(doc), `${doc.title || "mamezu"}.png`);
  }, [doc, exportSvgPng]);

  const exportJson = useCallback(() => {
    if (!doc) return;
    const { sheets, report } = toPcSheetsWithReport(doc);
    downloadFile(`${doc.title || "mamezu"}.json`, new Blob([JSON.stringify({ sheets }, null, 2)], { type: "application/json" }));
    const converted = Object.values(report.converted).reduce((a, b) => a + b, 0);
    showToast(`JSONを書き出しました（変換 ${converted}件${report.notes.length ? `・注記 ${report.notes.length}件` : ""}）`);
  }, [doc, showToast]);

  const runPdfExport = useCallback(async () => {
    if (!doc) return;
    setPdfBusy(true);
    try {
      const res = await exportPdf(doc, { includeSchedule: pdfIncludeSchedule && (doc.tasks || []).length > 0 });
      downloadFile(`${doc.title || "mamezu"}.pdf`, new Blob([res.bytes as BlobPart], { type: "application/pdf" }));
      setPdfOpen(false);
      setSheet(null);
      showToast(`PDFを出力しました（${res.pages}ページ${res.skippedStamps > 0 ? `・変換できなかったスタンプ ${res.skippedStamps}件` : ""}）`);
    } catch (e) {
      showToast(`PDF出力に失敗しました: ${e instanceof Error ? e.message : "不明なエラー"}`);
    } finally {
      setPdfBusy(false);
    }
  }, [doc, pdfIncludeSchedule, showToast]);

  const importParsed = useCallback(
    (parsed: unknown, ncName?: string) => {
      const result = fromPcSheets(parsed);
      if (!result) {
        showToast("読み込める形式ではありませんでした");
        return;
      }
      setDocs((prev) => {
        const next = [result.doc, ...prev.filter((p) => p.id !== result.doc.id)];
        saveDocs(next);
        return next;
      });
      openDoc(result.doc);
      if (ncName) {
        setNcFileFor(result.doc.id, ncName);
        ncHashRef.current[result.doc.id] = sheetsJsonOf(result.doc);
      }
      setImportReport({ report: result.report, skipped: result.skipped, viaMobileMeta: result.viaMobileMeta, title: result.doc.title });
    },
    [openDoc, showToast, setNcFileFor, sheetsJsonOf]
  );

  const importJsonFile = useCallback(
    async (f: File) => {
      try {
        importParsed(JSON.parse(await f.text()));
      } catch {
        showToast("JSONの読み込みに失敗しました");
      }
    },
    [importParsed, showToast]
  );

  const handleNcImport = useCallback(
    (parsed: unknown, fileName: string) => {
      setSheet(null);
      importParsed(parsed, fileName);
    },
    [importParsed]
  );

  const importPackFile = useCallback(
    async (f: File) => {
      try {
        const items = parseStampPack(JSON.parse(await f.text()));
        if (!items.length) {
          showToast("スタンプパックとして読み込めませんでした");
          return;
        }
        setExtraStamps(items);
        const saved = await saveImportedPack({ importedAt: new Date().toISOString(), items });
        showToast(
          saved
            ? `スタンプ ${items.length} 点を読み込みました（保存済み。再読み込み後も使えます）`
            : `スタンプ ${items.length} 点を読み込みました（ブラウザ保存に失敗したため、再読み込みで消えます）`
        );
      } catch {
        showToast("パックの読み込みに失敗しました");
      }
    },
    [showToast]
  );

  const openNodeFromSchedule = useCallback(
    (nodeId: string) => {
      setMainTab("flow");
      setSelRefs([{ kind: "node", id: nodeId }]);
      setTaskSheetId(null);
      if (doc) {
        const n = doc.nodes.find((x) => x.id === nodeId);
        const wrap = wrapRef.current;
        if (n && wrap) {
          const scale = Math.max(view.scale, 0.5);
          setView({ scale, tx: wrap.clientWidth / 2 - (n.x + n.w / 2) * scale, ty: wrap.clientHeight / 2 - (n.y + n.h / 2) * scale });
        }
      }
    },
    [doc, view.scale]
  );

  const focusTaskInSchedule = useCallback(
    (taskId: string, sub: SchedSubtab = "bar") => {
      setSheet(null);
      openScheduleTab(sub);
      setFocusTaskId(taskId);
    },
    [openScheduleTab]
  );

  // ---------- レイヤー ----------
  const changeLayers = useCallback(
    (nextLayers: Layer[]) => {
      if (!doc) return;
      const nd = cloneDoc(doc);
      const removed = (nd.layers || []).filter((l) => !nextLayers.some((x) => x.id === l.id)).map((l) => l.id);
      nd.layers = nextLayers;
      if (removed.length) {
        const first = nextLayers[0].id;
        nd.nodes.forEach((n) => {
          if (n.layerId && removed.includes(n.layerId)) n.layerId = first;
        });
        (nd.elements || []).forEach((el) => {
          if (el.layerId && removed.includes(el.layerId)) el.layerId = first;
        });
        nd.stamps.forEach((s) => {
          if (s.layerId && removed.includes(s.layerId)) s.layerId = first;
        });
        setSelRefs((prev) => prev.filter((r) => !removed.includes(itemLayerId(nd, r))));
      }
      applyDoc(nd, true);
    },
    [doc, applyDoc]
  );

  const setItemsLayer = useCallback(
    (refs: ItemRef[], layerId: string) => {
      if (!doc) return;
      const nd = cloneDoc(doc);
      for (const r of refs) {
        if (r.kind === "node") {
          const n = nd.nodes.find((x) => x.id === r.id);
          if (n) n.layerId = layerId;
        } else if (r.kind === "element") {
          const el = (nd.elements || []).find((x) => x.id === r.id);
          if (el) el.layerId = layerId;
        } else if (r.kind === "stamp") {
          const s = nd.stamps.find((x) => x.id === r.id);
          if (s) s.layerId = layerId;
        }
      }
      applyDoc(nd, true);
    },
    [doc, applyDoc]
  );

  const panelCb: PanelCallbacks = useMemo(
    () => ({
      patchNode,
      patchElement,
      patchStamp,
      patchEdge,
      patchPaper: (paper: PaperSetting) => {
        if (doc) applyDoc({ ...doc, paper }, true);
      },
      patchLists: (lists) => {
        if (doc) applyDoc({ ...doc, lists }, true);
      },
      setItemsLayer,
      moveItemsTo: (moves) => {
        if (!doc) return;
        const nd = cloneDoc(doc);
        for (const [key, delta] of moves) {
          const [kind, id] = key.split(/:(.+)/).filter(Boolean);
          moveItemBy(nd, { kind: kind as ItemRef["kind"], id }, delta.x, delta.y);
        }
        applyDoc(nd, true);
      },
      resizeItem: (ref, bounds) => {
        if (!doc) return;
        const nd = cloneDoc(doc);
        scaleItemTo(nd, ref, bounds);
        applyDoc(nd, false);
      },
      rotateItem: (ref, deg) => {
        if (!doc) return;
        const nd = cloneDoc(doc);
        setItemRotation(nd, ref, deg);
        applyDoc(nd, false);
      },
      zOrder: (refs, dir) => {
        if (!doc) return;
        let nd = doc;
        const ordered = dir === 1 ? [...refs].reverse() : refs;
        for (const r of ordered) nd = reorderItem(nd, r, dir);
        applyDoc(nd, true);
      },
      onDelete: deleteSelection,
      onDuplicate: duplicateSelection,
      onCopy: copySelection,
      onPaste: pasteClipboardAction,
      pushUndoSnapshot,
      onAddNext: (id) => {
        if (!doc) return;
        const r = opAddNext(doc, id);
        applyDoc(r.doc, true);
        setSelRefs([{ kind: "node", id: r.newId }]);
        setFocusTextToken((v) => v + 1);
      },
      onAddChild: (id) => {
        if (!doc) return;
        const r = opAddChild(doc, id);
        applyDoc(r.doc, true);
        setSelRefs([{ kind: "node", id: r.newId }]);
        setFocusTextToken((v) => v + 1);
      },
      onAddSibling: (id) => {
        if (!doc) return;
        const r = opAddSibling(doc, id);
        applyDoc(r.doc, true);
        setSelRefs([{ kind: "node", id: r.newId }]);
        setFocusTextToken((v) => v + 1);
      },
      onAddBranch: (id) => {
        if (!doc) return;
        const r = opAddBranch(doc, id);
        applyDoc(r.doc, true);
        setSelRefs([{ kind: "node", id: r.newId }]);
      },
      onStartConnect: startConnect,
      onBadgeStamp: (nodeId) => {
        setBadgeNodeId(nodeId);
        if (isPc()) setRightTab("stamps");
        else setSheet("stamps");
      },
      onSelectEdge: (edgeId) => setSelRefs([{ kind: "edge", id: edgeId }]),
      onAddTask: addTask,
      onPatchTask: (taskId, patch) => {
        if (!doc) return;
        applyScheduleDoc({ ...doc, tasks: (doc.tasks || []).map((t) => (t.id === taskId ? { ...t, ...patch } : t)) }, { changedTaskId: taskId });
      },
      onFocusTask: focusTaskInSchedule,
      onEditTask: (taskId) => setTaskSheetId(taskId),
      onRewire: startRewire,
      onReverseEdge: reverseEdge,
      onRemoveEdge: removeEdge,
      onAutoLayout: () => {
        if (doc) applyDoc(treeLayout(doc), true);
      },
      onFitView: () => {
        if (doc) fitView(doc);
      },
      onOpenStamps: () => switchTool("stamp"),
      onOpenPresets: () => switchTool("preset"),
      onOpenShare: () => setSheet("share"),
      onRefreshDateStamps: () => {
        if (!doc) return;
        const nowIso = new Date().toISOString();
        let count = 0;
        const nd = cloneDoc(doc);
        nd.elements = (nd.elements || []).map((el) => {
          if (el.kind === "datestamp" || (el.kind === "sticky" && el.stickyWithDate)) {
            count++;
            return { ...el, dateFixed: nowIso };
          }
          return el;
        });
        if (!count) {
          showToast("日時スタンプ・日時付き付箋がありません");
          return;
        }
        applyDoc(nd, true);
        showToast(`日時を一括更新しました（${count}件）`);
      },
      focusTextToken,
    }),
    [doc, patchNode, patchElement, patchStamp, patchEdge, setItemsLayer, deleteSelection, duplicateSelection, copySelection, pasteClipboardAction, pushUndoSnapshot, applyDoc, startConnect, addTask, applyScheduleDoc, focusTaskInSchedule, startRewire, reverseEdge, removeEdge, fitView, switchTool, focusTextToken, isPc]
  );

  // ---------- キーボード ----------
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === " ") spaceRef.current = true;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName || "";
      const editing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable;
      if (editing) {
        if (e.key === "Escape") (target as HTMLElement).blur();
        return;
      }
      if (!docRef.current || mainTab !== "flow") return;
      const mod = e.ctrlKey || e.metaKey;
      const sel = selRef.current;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && e.key.toLowerCase() === "c") {
        copySelection();
        return;
      }
      if (mod && e.key.toLowerCase() === "v") {
        pasteClipboardAction();
        return;
      }
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicateSelection();
        return;
      }
      if (mod && e.key.toLowerCase() === "a") {
        e.preventDefault();
        selectAll();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (sel.length) {
          e.preventDefault();
          deleteSelection();
        }
        return;
      }
      if (e.key === "Escape") {
        if (draft) setDraft(null);
        else if (rewire) setRewire(null);
        else if (connect) {
          setConnect(null);
          setTool("select");
        } else if (tool !== "select") setTool("select");
        else setSelRefs([]);
        return;
      }
      const singleNode = sel.length === 1 && sel[0].kind === "node" ? sel[0].id : null;
      if (singleNode && e.key === "Tab") {
        e.preventDefault();
        panelCb.onAddChild(singleNode);
        return;
      }
      if (singleNode && e.key === "Enter" && tag !== "BUTTON") {
        e.preventDefault();
        panelCb.onAddSibling(singleNode);
        return;
      }
      if (draft?.kind === "points" && e.key === "Enter") {
        finishPointsDraft();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " ") spaceRef.current = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [undo, redo, copySelection, pasteClipboardAction, duplicateSelection, selectAll, deleteSelection, draft, rewire, connect, tool, mainTab, panelCb, finishPointsDraft]);

  // ---------- ポインタ操作 ----------
  const hitItemRef = (target: Element): ItemRef | null => {
    const nodeEl = target.closest?.("[data-node-id]");
    if (nodeEl) return { kind: "node", id: nodeEl.getAttribute("data-node-id")! };
    const elEl = target.closest?.("[data-element-id]");
    if (elEl) return { kind: "element", id: elEl.getAttribute("data-element-id")! };
    const stampEl = target.closest?.("[data-stamp-id]");
    if (stampEl) return { kind: "stamp", id: stampEl.getAttribute("data-stamp-id")! };
    return null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!doc || mainTab !== "flow") return;
    svgRef.current?.setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const w = toWorld(e.clientX, e.clientY);
    const p: Pt = { x: w.x, y: w.y };
    setCursorWorld(p);
    setMenuOpen(null);
    if (pointersRef.current.size === 2) {
      if (endpointDragRef.current) {
        endpointDragRef.current = null;
        setEndpointDrag(null);
      }
      const pts = [...pointersRef.current.values()];
      dragRef.current = { mode: "pinch", dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) };
      return;
    }
    const target = e.target as Element;
    // パン（中ボタン / スペース）
    if (e.button === 1 || spaceRef.current) {
      dragRef.current = { mode: "pan", sx: w.sx, sy: w.sy, tx: view.tx, ty: view.ty, moved: false };
      return;
    }
    // 端点ハンドル
    const endpointEl = target.closest?.("[data-edge-handle]");
    if (endpointEl) {
      const edgeId = endpointEl.getAttribute("data-edge-id")!;
      const end = endpointEl.getAttribute("data-edge-handle") as "from" | "to";
      dragRef.current = { mode: "endpoint", edgeId, end, moved: false };
      const snap = snapForEndpoint(p, edgeId, end);
      const ed: EndpointDrag = { edgeId, end, x: p.x, y: p.y, snapId: snap.snapId, snapSide: snap.snapSide };
      endpointDragRef.current = ed;
      setEndpointDrag(ed);
      return;
    }
    // リサイズ・回転ハンドル
    const handleEl = target.closest?.("[data-handle]");
    if (handleEl && singleRef && singleRef.kind !== "edge") {
      const b = itemRawBounds(doc, singleRef);
      if (!b) return;
      const center = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
      if (handleEl.getAttribute("data-handle") === "rotate") {
        dragRef.current = {
          mode: "rotate",
          ref: singleRef,
          center,
          startAngle: Math.atan2(p.y - center.y, p.x - center.x),
          origRot: itemRotation(doc, singleRef),
          startDoc: cloneDoc(doc),
          moved: false,
          undoPushed: false,
        };
      } else {
        dragRef.current = {
          mode: "resize",
          ref: singleRef,
          corner: handleEl.getAttribute("data-corner") || "se",
          orig: b,
          center,
          rotation: itemRotation(doc, singleRef),
          startDoc: cloneDoc(doc),
          moved: false,
          undoPushed: false,
        };
      }
      return;
    }

    // つなぎ替え（タップ方式）
    if (rewire) {
      const n = nodeAt(p);
      if (n) {
        const { edgeId, end } = rewire;
        setRewire(null);
        applyRewire(edgeId, end, n.id, p);
        return;
      }
      dragRef.current = { mode: "pan", sx: w.sx, sy: w.sy, tx: view.tx, ty: view.ty, moved: false };
      return;
    }

    // 接続ツール
    if (tool === "connect") {
      const n = nodeAt(p);
      if (n) {
        dragRef.current = { mode: "connectDrag", fromId: n.id, fromTap: p, startClient: { x: e.clientX, y: e.clientY }, moved: false };
        setConnectCursor(p);
        return;
      }
      dragRef.current = { mode: "pan", sx: w.sx, sy: w.sy, tx: view.tx, ty: view.ty, moved: false };
      return;
    }

    // スタンプ配置待ち
    if (tool === "stamp") {
      if (pendingStamp) {
        const { doc: nd, newId } = opPlaceStamp(doc, pendingStamp, Math.max(0, p.x - 48), Math.max(0, p.y - 48), null, activeLayerId);
        applyDoc(nd, true);
        setSelRefs([{ kind: "stamp", id: newId }]);
        setPendingStamp(null);
        setTool("select");
        showToast("スタンプを配置しました");
      } else {
        switchTool("stamp");
      }
      return;
    }

    // 描画ツール
    if (tool !== "select" && tool !== "eraser") {
      const sp = snapPt(p);
      switch (tool) {
        case "node":
          placeNodeAt(sp);
          return;
        case "text":
          addElement(newDrawEl("text", { x: sp.x, y: sp.y, layerId: activeLayerId }), { focusText: true, openProps: true });
          return;
        case "table": {
          const cells = Array.from({ length: tableRows }, (_, r) =>
            Array.from({ length: tableCols }, (_, c) => (r === 0 ? ["項目", "基準値", "実測・確認", "備考"][c] || `列${c + 1}` : ""))
          );
          addElement(
            newDrawEl("table", { x: sp.x, y: sp.y, w: Math.max(240, tableCols * 130), h: Math.max(80, tableRows * 42), rows: tableRows, cols: tableCols, cells, layerId: activeLayerId }),
            { openProps: true }
          );
          return;
        }
        case "rect":
        case "circle":
        case "hatch":
        case "cloud":
        case "sticky":
        case "datestamp":
          setDraft({ kind: "rectlike", tool, start: sp, cur: sp });
          dragRef.current = { mode: "draw" };
          return;
        case "line":
        case "arrow":
          setDraft({ kind: "line", tool, start: sp, cur: sp });
          dragRef.current = { mode: "draw" };
          return;
        case "polygon":
        case "polyline": {
          const now = Date.now();
          const isDbl = now - lastClickRef.current.t < 380 && Math.hypot(e.clientX - lastClickRef.current.x, e.clientY - lastClickRef.current.y) < 16;
          lastClickRef.current = { t: now, x: e.clientX, y: e.clientY };
          if (isDbl && draft?.kind === "points") {
            finishPointsDraft();
            return;
          }
          if (draft?.kind === "points" && draft.tool === tool) {
            setDraft({ ...draft, pts: [...draft.pts, sp], cur: sp });
          } else {
            setDraft({ kind: "points", tool, pts: [sp], cur: sp });
          }
          return;
        }
        case "pen":
          setDraft({ kind: "pen", pts: [p] });
          dragRef.current = { mode: "pen" };
          return;
        case "dimension":
          if (draft?.kind === "dimension") {
            const el = newDrawEl("dimension", { x1: draft.p1.x, y1: draft.p1.y, x2: sp.x, y2: sp.y, offset: 44, layerId: activeLayerId });
            addElement(el, { focusText: true, openProps: true });
          } else {
            setDraft({ kind: "dimension", p1: sp, cur: sp });
          }
          return;
        case "leader":
          if (draft?.kind === "leader") {
            const tmp = newDrawEl("leader", { points: [draft.p1, sp], layerId: activeLayerId });
            const pts = leaderPoints(tmp);
            addElement(newDrawEl("leader", { points: pts, layerId: activeLayerId }), { focusText: true, openProps: true });
          } else {
            setDraft({ kind: "leader", p1: sp, cur: sp });
          }
          return;
        default:
          return;
      }
    }

    // 消しゴム
    if (tool === "eraser") {
      const edgeEl = target.closest?.("[data-edge-id]");
      const ref = hitItemRef(target);
      if (ref) {
        applyDoc(deleteItems(doc, [ref]), true);
        setSelRefs([]);
        showToast("消しました");
      } else if (edgeEl) {
        removeEdge(edgeEl.getAttribute("data-edge-id")!);
      }
      return;
    }

    // 選択ツール
    const cellEl = target.closest?.("[data-cell]");
    const ref = hitItemRef(target);
    if (ref) {
      if (cellEl && ref.kind === "element") {
        const [r, c] = (cellEl.getAttribute("data-cell") || "0,0").split(",").map(Number);
        setCellSel({ r, c });
        const el0 = doc.elements?.find((x) => x.id === ref.id);
        const ct = el0?.cellTypes?.[`${r}_${c}`];
        if (el0 && ct?.kind === "check" && selRefs.length === 1 && selRefs[0].kind === "element" && selRefs[0].id === ref.id) {
          const nextState = (e.altKey ? 2 : ct.state === 1 ? 0 : 1) as 0 | 1 | 2;
          patchElement(el0.id, { cellTypes: { ...el0.cellTypes, [`${r}_${c}`]: { kind: "check", state: nextState } } }, true);
          return;
        }
      }
      const key = refKey(ref);
      const already = selRefs.some((r) => refKey(r) === key);
      const additive = e.shiftKey || multiMode;
      let nextSel = selRefs;
      if (additive) {
        nextSel = already ? selRefs.filter((r) => refKey(r) !== key) : [...selRefs.filter((r) => r.kind !== "edge"), ref];
        setSelRefs(nextSel);
        if (already) return;
      } else if (!already) {
        nextSel = [ref];
        setSelRefs(nextSel);
      }
      const b = itemRawBounds(doc, ref);
      if (!b) return;
      dragRef.current = {
        mode: "move",
        start: p,
        startDoc: cloneDoc(doc),
        primary: ref,
        origTopLeft: { x: b.x, y: b.y },
        moved: false,
        undoPushed: false,
        tapRef: ref,
        wasSingle: selRefs.length === 1 && already,
        startClient: { x: e.clientX, y: e.clientY },
      };
      return;
    }
    const edgeEl = target.closest?.("[data-edge-id]");
    if (edgeEl) {
      const id = edgeEl.getAttribute("data-edge-id")!;
      const wasSingle = selRefs.length === 1 && selRefs[0].kind === "edge" && selRefs[0].id === id;
      setSelRefs([{ kind: "edge", id }]);
      dragRef.current = { mode: "edgeTap", id, startClient: { x: e.clientX, y: e.clientY }, moved: false, wasSingle };
      return;
    }
    // 空白: マウスは範囲選択、タッチはパン
    if (e.pointerType === "mouse" && e.button === 0) {
      dragRef.current = { mode: "rubber", start: p, additive: e.shiftKey || multiMode };
      setRubber({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
    } else {
      dragRef.current = { mode: "pan", sx: w.sx, sy: w.sy, tx: view.tx, ty: view.ty, moved: false };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const w = toWorld(e.clientX, e.clientY);
    const p: Pt = { x: w.x, y: w.y };
    setCursorWorld(p);
    if (!doc || !dragRef.current) {
      if (tool === "connect" || draft?.kind === "points" || draft?.kind === "dimension" || draft?.kind === "leader") {
        setConnectCursor(p);
        if (draft?.kind === "points") setDraft({ ...draft, cur: snapPt(p) });
        if (draft?.kind === "dimension") setDraft({ ...draft, cur: snapPt(p) });
        if (draft?.kind === "leader") setDraft({ ...draft, cur: snapPt(p) });
      }
      return;
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const drag = dragRef.current;
    switch (drag.mode) {
      case "pinch": {
        if (pointersRef.current.size !== 2) return;
        const pts = [...pointersRef.current.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const rect = wrapRef.current?.getBoundingClientRect();
        const sx = (pts[0].x + pts[1].x) / 2 - (rect?.left || 0);
        const sy = (pts[0].y + pts[1].y) / 2 - (rect?.top || 0);
        setView((v) => {
          const ns = Math.max(0.1, Math.min(2.4, v.scale * (dist / (drag.dist || dist))));
          const wx = (sx - v.tx) / v.scale;
          const wy = (sy - v.ty) / v.scale;
          return { scale: ns, tx: sx - wx * ns, ty: sy - wy * ns };
        });
        drag.dist = dist;
        return;
      }
      case "pan": {
        const dx = w.sx - drag.sx;
        const dy = w.sy - drag.sy;
        if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
        setView((v) => ({ ...v, tx: drag.tx + dx, ty: drag.ty + dy }));
        return;
      }
      case "rubber":
        setRubber({ x1: drag.start.x, y1: drag.start.y, x2: p.x, y2: p.y });
        return;
      case "endpoint": {
        drag.moved = true;
        const snap = snapForEndpoint(p, drag.edgeId, drag.end);
        const ed: EndpointDrag = { edgeId: drag.edgeId, end: drag.end, x: p.x, y: p.y, snapId: snap.snapId, snapSide: snap.snapSide };
        endpointDragRef.current = ed;
        setEndpointDrag(ed);
        return;
      }
      case "connectDrag": {
        if (Math.hypot(e.clientX - drag.startClient.x, e.clientY - drag.startClient.y) > 6) drag.moved = true;
        setConnectCursor(p);
        if (drag.moved && connect?.fromId !== drag.fromId) setConnect({ fromId: drag.fromId, fromTap: drag.fromTap });
        return;
      }
      case "edgeTap":
        if (Math.hypot(e.clientX - drag.startClient.x, e.clientY - drag.startClient.y) > 6) drag.moved = true;
        return;
      case "draw": {
        if (draft?.kind === "rectlike" || draft?.kind === "line") setDraft({ ...draft, cur: snapPt(p) });
        return;
      }
      case "pen": {
        if (draft?.kind === "pen") {
          const last = draft.pts[draft.pts.length - 1];
          if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 3) setDraft({ kind: "pen", pts: [...draft.pts, p] });
        }
        return;
      }
      case "move": {
        const dx = p.x - drag.start.x;
        const dy = p.y - drag.start.y;
        if (!drag.moved && Math.hypot(e.clientX - drag.startClient.x, e.clientY - drag.startClient.y) < 4) return;
        if (!drag.undoPushed) {
          undoRef.current.push(JSON.stringify(drag.startDoc));
          if (undoRef.current.length > 60) undoRef.current.shift();
          redoRef.current = [];
          drag.undoPushed = true;
        }
        drag.moved = true;
        const excludeIds = selRefs.map((r) => r.id);
        const snapped = snapPoint({ x: drag.origTopLeft.x + dx, y: drag.origTopLeft.y + dy }, drag.startDoc, {
          tolerance: snapTol,
          grid: snapOn,
          excludeIds,
        });
        setGuides(snapped.guides);
        const adx = snapped.point.x - drag.origTopLeft.x;
        const ady = snapped.point.y - drag.origTopLeft.y;
        const nd = cloneDoc(drag.startDoc);
        for (const r of selRefs) moveItemBy(nd, r, adx, ady);
        setDoc({ ...nd, updatedAt: Date.now() });
        docRef.current = nd;
        persist(nd);
        return;
      }
      case "resize": {
        if (!drag.undoPushed) {
          undoRef.current.push(JSON.stringify(drag.startDoc));
          redoRef.current = [];
          drag.undoPushed = true;
        }
        drag.moved = true;
        const q = drag.rotation ? rotatePoint(p, drag.center, -drag.rotation) : p;
        const sp = snapPoint(q, drag.startDoc, { tolerance: snapTol, grid: snapOn, excludeIds: [drag.ref.id] });
        setGuides(sp.guides);
        const pt = sp.point;
        const o = drag.orig;
        const minW = drag.ref.kind === "node" ? 60 : 6;
        const minH = drag.ref.kind === "node" ? 30 : 6;
        let nb = { ...o };
        if (drag.corner.includes("e")) nb.w = Math.max(minW, pt.x - o.x);
        if (drag.corner.includes("s")) nb.h = Math.max(minH, pt.y - o.y);
        if (drag.corner.includes("w")) {
          const right = o.x + o.w;
          nb.x = Math.min(pt.x, right - minW);
          nb.w = right - nb.x;
        }
        if (drag.corner.includes("n")) {
          const bottom = o.y + o.h;
          nb.y = Math.min(pt.y, bottom - minH);
          nb.h = bottom - nb.y;
        }
        const nd = cloneDoc(drag.startDoc);
        scaleItemTo(nd, drag.ref, nb);
        setDoc({ ...nd, updatedAt: Date.now() });
        docRef.current = nd;
        persist(nd);
        return;
      }
      case "rotate": {
        if (!drag.undoPushed) {
          undoRef.current.push(JSON.stringify(drag.startDoc));
          redoRef.current = [];
          drag.undoPushed = true;
        }
        drag.moved = true;
        const ang = Math.atan2(p.y - drag.center.y, p.x - drag.center.x);
        let deg = drag.origRot + ((ang - drag.startAngle) * 180) / Math.PI;
        if (e.shiftKey) deg = Math.round(deg / 15) * 15;
        const nd = cloneDoc(drag.startDoc);
        setItemRotation(nd, drag.ref, deg);
        setDoc({ ...nd, updatedAt: Date.now() });
        docRef.current = nd;
        persist(nd);
        return;
      }
      default:
        return;
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    const drag = dragRef.current;
    dragRef.current = null;
    if (!doc || !drag) return;
    const w = toWorld(e.clientX, e.clientY);
    const p: Pt = { x: w.x, y: w.y };
    switch (drag.mode) {
      case "endpoint": {
        const ed = endpointDragRef.current;
        endpointDragRef.current = null;
        setEndpointDrag(null);
        if (ed && ed.snapId) {
          const snapNode = doc.nodes.find((n) => n.id === ed.snapId);
          const tapPt = snapNode && ed.snapSide ? rotatedAnchor(snapNode, ed.snapSide) : p;
          applyRewire(drag.edgeId, drag.end, ed.snapId, tapPt, ed.snapSide);
        } else if (drag.moved) {
          showToast("近くのノードに吸着しなかったため、元の接続に戻しました");
        }
        return;
      }
      case "connectDrag": {
        const target = nodeAt(p);
        if (drag.moved) {
          if (target && target.id !== drag.fromId) {
            createEdge(drag.fromId, target.id, p, drag.fromTap);
          } else {
            setConnect({ fromId: drag.fromId, fromTap: drag.fromTap });
            showToast(target ? "同じノード同士はつなげません。先のノードをクリックしてください" : "先のノードをクリックしてください");
          }
        } else {
          // クリック
          if (connect?.fromId && connect.fromId !== drag.fromId) {
            createEdge(connect.fromId, drag.fromId, p, connect.fromTap);
          } else {
            setConnect({ fromId: drag.fromId, fromTap: drag.fromTap });
            showToast("接続: 先のノードをクリックしてください");
          }
        }
        return;
      }
      case "draw": {
        setGuides([]);
        if (draft?.kind === "rectlike") {
          const x = Math.min(draft.start.x, draft.cur.x);
          const y = Math.min(draft.start.y, draft.cur.y);
          let ww = Math.abs(draft.cur.x - draft.start.x);
          let hh = Math.abs(draft.cur.y - draft.start.y);
          if (ww < 10 || hh < 10) {
            ww = draft.tool === "circle" || draft.tool === "datestamp" ? 150 : draft.tool === "sticky" ? 220 : 240;
            hh = draft.tool === "circle" || draft.tool === "datestamp" ? 150 : draft.tool === "sticky" ? 160 : 150;
          }
          const el =
            draft.tool === "hatch"
              ? newDrawEl("hatch", { x, y, w: ww, h: hh, hatchPattern: hatchOpt, layerId: activeLayerId })
              : draft.tool === "sticky"
                ? newDrawEl("sticky", { x, y, w: ww, h: hh, stickyShape: stickyShapeOpt, stickyColor: stickyColorOpt, dateFormat: dateFormatOpt, layerId: activeLayerId })
                : draft.tool === "datestamp"
                  ? newDrawEl("datestamp", { x, y, w: ww, h: hh, stampShape: stampShapeOpt, dateFormat: dateFormatOpt, layerId: activeLayerId })
                  : newDrawEl(draft.tool, { x, y, w: ww, h: hh, layerId: activeLayerId, fillColor: draft.tool === "rect" || draft.tool === "circle" ? "#dbeafe" : null, fillOpacity: 50 });
          addElement(el, draft.tool === "sticky" || draft.tool === "datestamp" ? { focusText: true, openProps: true } : undefined);
        } else if (draft?.kind === "line") {
          const len = Math.hypot(draft.cur.x - draft.start.x, draft.cur.y - draft.start.y);
          const end = len < 10 ? { x: draft.start.x + 220, y: draft.start.y } : draft.cur;
          addElement(newDrawEl(draft.tool, { x1: draft.start.x, y1: draft.start.y, x2: end.x, y2: end.y, layerId: activeLayerId }));
        }
        setDraft(null);
        return;
      }
      case "pen": {
        setGuides([]);
        if (draft?.kind === "pen") {
          const pts = simplifyPoints(draft.pts);
          if (pts.length >= 2) addElement(newDrawEl("pen", { points: pts, layerId: activeLayerId }));
          else setDraft(null);
        }
        return;
      }
      case "rubber": {
        const r = rubber;
        setRubber(null);
        if (!r) return;
        const rx = Math.min(r.x1, r.x2);
        const ry = Math.min(r.y1, r.y2);
        const rw = Math.abs(r.x2 - r.x1);
        const rh = Math.abs(r.y2 - r.y1);
        if (rw < 4 && rh < 4) {
          if (!drag.additive) setSelRefs([]);
          return;
        }
        const hit = (b: { x: number; y: number; w: number; h: number }) => b.x < rx + rw && b.x + b.w > rx && b.y < ry + rh && b.y + b.h > ry;
        const refs: ItemRef[] = [];
        doc.nodes.forEach((n) => {
          if (layerVisible(n.layerId) && !layerLocked(n.layerId) && hit(itemAabb(doc, { kind: "node", id: n.id }) || n)) refs.push({ kind: "node", id: n.id });
        });
        (doc.elements || []).forEach((el) => {
          if (layerVisible(el.layerId) && !layerLocked(el.layerId) && hit(itemAabb(doc, { kind: "element", id: el.id }) || elementBounds(el))) refs.push({ kind: "element", id: el.id });
        });
        doc.stamps.forEach((s) => {
          if (!s.badgeOf && layerVisible(s.layerId) && !layerLocked(s.layerId) && hit(s)) refs.push({ kind: "stamp", id: s.id });
        });
        setSelRefs(drag.additive ? [...selRefs, ...refs.filter((r) => !selRefs.some((x) => refKey(x) === refKey(r)))] : refs);
        return;
      }
      case "pan":
        if (!drag.moved && tool === "select" && !multiMode) setSelRefs([]);
        return;
      case "move": {
        setGuides([]);
        if (!drag.moved) {
          const now = Date.now();
          const key = refKey(drag.tapRef);
          if (drag.wasSingle && lastTapRef.current.key === key && now - lastTapRef.current.t < 450) {
            if (isPc()) setFocusTextToken((v) => v + 1);
            else setSheet("props");
          }
          lastTapRef.current = { key, t: now };
        }
        return;
      }
      case "edgeTap": {
        if (!drag.moved) {
          const now = Date.now();
          const key = `edge:${drag.id}`;
          if (drag.wasSingle && lastTapRef.current.key === key && now - lastTapRef.current.t < 450) {
            if (!isPc()) setSheet("props");
          }
          lastTapRef.current = { key, t: now };
        }
        return;
      }
      case "resize":
      case "rotate":
        setGuides([]);
        return;
      default:
        return;
    }
  };

  const onWheel = (e: React.WheelEvent) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    const sx = e.clientX - (rect?.left || 0);
    const sy = e.clientY - (rect?.top || 0);
    setView((v) => {
      const ns = Math.max(0.1, Math.min(2.4, v.scale * (e.deltaY < 0 ? 1.1 : 0.9)));
      const wx = (sx - v.tx) / v.scale;
      const wy = (sy - v.ty) / v.scale;
      return { scale: ns, tx: sx - wx * ns, ty: sy - wy * ns };
    });
  };

  // ---------- 描画ヘルパー ----------
  const byId = useMemo(() => new Map((doc?.nodes || []).map((n) => [n.id, n])), [doc]);
  const nodeLabel = (n: FlowNode | undefined | null) => (n ? n.text.split("\n")[0] || "（無題）" : "（不明）");

  const renderNodeText = (n: FlowNode, text: string, box: { x: number; y: number; w: number; h: number }, fs: number, fill: string, bold: boolean) => {
    const align = n.textAlign || "mc";
    const a = textAnchor(align, box);
    const lines = wrapText(text, Math.max(20, box.w), fs);
    const lh = fs * 1.25;
    const blockH = lines.length * lh;
    const v = align[0];
    const startY = v === "t" ? box.y + fs * 0.9 : v === "m" ? box.y + box.h / 2 - blockH / 2 + fs * 0.9 : box.y + box.h - blockH + fs * 0.9;
    return lines.map((ln, i) => (
      <text key={i} x={a.x} y={startY + i * lh} fontSize={fs} fontWeight={bold ? "bold" : "normal"} textAnchor={a.anchor} fill={fill} style={{ pointerEvents: "none", userSelect: "none" }}>
        {ln}
      </text>
    ));
  };

  const renderNode = (n: FlowNode) => {
    if (!doc) return null;
    const p = COLOR_PRESETS[n.preset] || COLOR_PRESETS.standard;
    const isSel = selRefs.some((r) => r.kind === "node" && r.id === n.id);
    const isConnectSource = tool === "connect" && connect?.fromId === n.id;
    const isSnapTarget = endpointDrag?.snapId === n.id;
    const connectTarget = tool === "connect" && connect?.fromId && connect.fromId !== n.id;
    const rewireTarget = !!rewire && selectedEdge && (rewire.end === "from" ? selectedEdge.to : selectedEdge.from) !== n.id;
    const linkedTask = taskForNode(doc.tasks || [], n.id);
    const taskDelayed = linkedTask ? isDelayed(linkedTask, today) : false;
    const taskCritical = linkedTask ? docCpm?.criticalTaskIds.has(linkedTask.id) : false;
    const fs = n.fontSize || 19;
    const badges = doc.stamps.filter((s) => s.badgeOf === n.id && layerVisible(s.layerId));
    const cx = n.x + n.w / 2;
    const cy = n.y + n.h / 2;
    return (
      <g key={n.id} data-node-id={n.id} transform={n.rotation ? `rotate(${n.rotation} ${cx} ${cy})` : undefined} style={{ cursor: tool === "connect" ? "pointer" : "grab" }}>
        {shapePath(n) ? (
          <path d={shapePath(n)} fill={p.fill} fillOpacity={n.fillOpacity / 100} stroke={p.stroke} strokeWidth={isSel ? 5 : 3.5} />
        ) : (
          <rect x={n.x} y={n.y} width={n.w} height={n.h} fill="transparent" />
        )}
        {n.shape === "card2" && <line x1={n.x} y1={n.y + 32} x2={n.x + n.w} y2={n.y + 32} stroke={p.stroke} strokeWidth={2.5} />}
        {n.shape === "card2" ? (
          <>
            {renderNodeText(n, n.text, { x: n.x + 10, y: n.y + 2, w: n.w - 20, h: 28 }, 16, p.text, true)}
            {n.subText && renderNodeText(n, n.subText, { x: n.x + 10, y: n.y + 36, w: n.w - 20, h: n.h - 40 }, 15, p.text, false)}
          </>
        ) : (
          renderNodeText(n, n.text, { x: n.x + (n.shape === "decision" ? n.w * 0.22 : 10), y: n.y + 6, w: n.w - (n.shape === "decision" ? n.w * 0.44 : 20), h: n.h - 12 }, fs, p.text, true)
        )}
        {n.okng && (
          <g style={{ pointerEvents: "none" }}>
            <circle cx={n.x + n.w - 2} cy={n.y + 2} r={17} fill={n.okng === "ok" ? "#059669" : "#dc2626"} stroke="#fff" strokeWidth={2.5} />
            <text x={n.x + n.w - 2} y={n.y + 9} fontSize={19} fontWeight="bold" textAnchor="middle" fill="#fff">
              {n.okng === "ok" ? "○" : "×"}
            </text>
          </g>
        )}
        {badges.map((s, i) => {
          const { viewBox, inner } = stampInner(s.svg);
          return (
            <g key={s.id} data-stamp-id={s.id}>
              <rect x={n.x + n.w - 24 - i * 52} y={n.y - 28} width={56} height={56} rx={10} fill="#ffffff" stroke="#94a3b8" strokeWidth={1.5} />
              <svg x={n.x + n.w - 22 - i * 52} y={n.y - 26} width={52} height={52} viewBox={viewBox} dangerouslySetInnerHTML={{ __html: inner }} />
            </g>
          );
        })}
        {taskDelayed && <rect x={n.x - 4} y={n.y - 4} width={n.w + 8} height={n.h + 8} fill="none" stroke="#dc2626" strokeWidth={3} rx={10} style={{ pointerEvents: "none" }} />}
        {linkedTask && (
          <g style={{ pointerEvents: "none" }}>
            <rect x={n.x + n.w / 2 - 86} y={n.y + n.h + 6} width={172} height={26} rx={13} fill={taskDelayed ? "#fee2e2" : "#ffffff"} stroke={taskDelayed ? "#dc2626" : "#94a3b8"} strokeWidth={1.5} />
            <text x={n.x + n.w / 2} y={n.y + n.h + 24} fontSize={14} fontWeight="bold" textAnchor="middle" fill={taskDelayed ? "#dc2626" : "#334155"}>
              {shortDate(linkedTask.start)}〜{shortDate(linkedTask.end)} {linkedTask.progress}%{taskCritical ? " ★CP" : ""}
            </text>
          </g>
        )}
        {isConnectSource && (
          <g style={{ pointerEvents: "none" }}>
            <rect x={n.x - 7} y={n.y - 7} width={n.w + 14} height={n.h + 14} fill="none" stroke="#059669" strokeWidth={Math.max(3, 4 / view.scale)} rx={12} />
            <circle cx={n.x - 2} cy={n.y - 2} r={Math.max(13, 15 / view.scale)} fill="#059669" stroke="#fff" strokeWidth={2.5} />
            <text x={n.x - 2} y={n.y + 4} fontSize={Math.max(13, 14 / view.scale)} fontWeight="bold" textAnchor="middle" fill="#fff">
              元
            </text>
          </g>
        )}
        {isSnapTarget && (
          <rect x={n.x - 7} y={n.y - 7} width={n.w + 14} height={n.h + 14} fill="none" stroke="#059669" strokeWidth={Math.max(3, 4 / view.scale)} strokeDasharray="10 6" rx={12} style={{ pointerEvents: "none" }} />
        )}
        {(connectTarget || rewireTarget) && (
          <rect x={n.x - 4} y={n.y - 4} width={n.w + 8} height={n.h + 8} fill="none" stroke={rewireTarget ? "#2563eb" : "#059669"} strokeWidth={1.5} strokeDasharray="4 6" rx={10} opacity={0.55} style={{ pointerEvents: "none" }} />
        )}
      </g>
    );
  };

  const dashArray = (el: DrawEl) =>
    el.lineStyle === "dashed" ? `${el.strokeWidth * 3.4} ${el.strokeWidth * 2.2}` : el.lineStyle === "dotted" ? `0.1 ${el.strokeWidth * 2.4}` : undefined;

  const renderElement = (el: DrawEl) => {
    const locked = layerLocked(el.layerId);
    const cx = el.x + el.w / 2;
    const cy = el.y + el.h / 2;
    const b = elementBounds({ ...el, rotation: 0 });
    const hitW = Math.max(16, 24 / view.scale);
    const common = {
      stroke: el.color,
      strokeWidth: el.strokeWidth,
      strokeDasharray: dashArray(el),
      strokeLinecap: (el.lineStyle === "dotted" ? "round" : "butt") as "round" | "butt",
    };
    let inner: React.ReactNode = null;
    switch (el.kind) {
      case "table": {
        const rows = el.rows || 1;
        const cols = el.cols || 1;
        const colSpans = ratioSpans(el.w, cols, el.colWidths);
        const rowSpans = ratioSpans(el.h, rows, el.rowHeights);
        const fs = el.fontSize || 14;
        const isSelTable = singleRef?.kind === "element" && singleRef.id === el.id;
        const lineEl = (key: string, x1: number, y1: number, x2: number, y2: number, b?: { width: number; style: string; color?: string }, defW = 1.4) => {
          const wdt = b ? b.width : defW;
          if (!wdt) return null;
          const col = b?.color || el.tableBorderColor || el.color;
          if (b?.style === "double") {
            const dx = x1 === x2 ? 1.6 : 0, dy = y1 === y2 ? 1.6 : 0;
            return (<g key={key} style={{ pointerEvents: "none" }}>
              <line x1={x1 - dx} y1={y1 - dy} x2={x2 - dx} y2={y2 - dy} stroke={col} strokeWidth={Math.max(0.75, wdt / 2)} />
              <line x1={x1 + dx} y1={y1 + dy} x2={x2 + dx} y2={y2 + dy} stroke={col} strokeWidth={Math.max(0.75, wdt / 2)} />
            </g>);
          }
          return <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeWidth={wdt} strokeDasharray={b ? borderDash(b.style, wdt) : undefined} strokeLinecap={b?.style === "dotted" ? "round" : "butt"} style={{ pointerEvents: "none" }} />;
        };
        inner = (
          <>
            <rect x={el.x} y={el.y} width={el.w} height={el.h} fill={el.tableBgColor || el.fillColor || "#ffffff"} />
            {Array.from({ length: rows }, (_, r) =>
              Array.from({ length: cols }, (_, c) => {
                if (isMergeCovered(el.merges, r, c)) return null;
                const m = mergeAt(el.merges, r, c);
                const cw = colSpans.slice(c, c + (m?.cs || 1)).reduce((a, sp) => a + sp.size, 0);
                const ch = rowSpans.slice(r, r + (m?.rs || 1)).reduce((a, sp) => a + sp.size, 0);
                const cx0 = el.x + colSpans[c].start, cy0 = el.y + rowSpans[r].start;
                const st = el.cellStyles?.[`${r}_${c}`] || {};
                const ct = el.cellTypes?.[`${r}_${c}`];
                const listDef = ct?.kind === "list" ? (doc?.lists || []).find((l) => l.id === ct.listId) : undefined;
                const v = evaluateTableCell(el, r, c);
                const listOpt = listDef?.options.find((o) => o.label === v);
                const bg = st.bg || listOpt?.color || (r === 0 && el.headerBgColor ? el.headerBgColor : c === 0 && el.headerColBgColor ? el.headerColBgColor : undefined);
                const cfs = st.fontSize || fs;
                const align = st.align || "mc";
                const lines = ct?.kind === "check" ? (v ? wrapText(v, cw - 34, cfs) : []) : v ? wrapText(v, cw - 10, cfs) : [];
                const cellSelected = isSelTable && cellSel?.r === r && cellSel?.c === c;
                const tx = align[1] === "l" ? cx0 + 5 + (ct?.kind === "check" ? 24 : 0) : align[1] === "r" ? cx0 + cw - 5 : cx0 + cw / 2 + (ct?.kind === "check" ? 12 : 0);
                const anchor = align[1] === "l" ? "start" : align[1] === "r" ? "end" : "middle";
                const blockH = lines.length * cfs * 1.25;
                const ty0 = align[0] === "t" ? cy0 + 4 + cfs * 0.9 : align[0] === "b" ? cy0 + ch - 4 - blockH + cfs * 0.9 : cy0 + ch / 2 - blockH / 2 + cfs * 0.9;
                const box = Math.min(18, ch - 8);
                return (
                  <g key={`${r}-${c}`}>
                    <rect data-cell={`${r},${c}`} x={cx0} y={cy0} width={cw} height={ch}
                      fill={cellSelected ? "#f59e0b" : bg || "#ffffff"} fillOpacity={cellSelected ? 0.28 : bg ? 1 : 0.001}
                      stroke={cellSelected ? "#f59e0b" : "none"} strokeWidth={cellSelected ? 2.5 : 0} />
                    {st.diagonal && <line x1={cx0} y1={cy0 + ch} x2={cx0 + cw} y2={cy0} stroke={el.color} strokeWidth={1.4} style={{ pointerEvents: "none" }} />}
                    {ct?.kind === "check" && (
                      <g style={{ pointerEvents: "none" }}>
                        <rect x={cx0 + 5} y={cy0 + ch / 2 - box / 2} width={box} height={box} rx={3} fill={ct.state === 1 ? "#059669" : "#ffffff"} stroke={ct.state === 2 ? "#94a3b8" : "#0f172a"} strokeWidth={1.6} />
                        {ct.state === 1 && <path d={`M ${cx0 + 8} ${cy0 + ch / 2} l ${box * 0.28} ${box * 0.3} l ${box * 0.45} ${-box * 0.55}`} fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" />}
                        {ct.state === 2 && <line x1={cx0 + 8} y1={cy0 + ch / 2} x2={cx0 + 5 + box - 3} y2={cy0 + ch / 2} stroke="#94a3b8" strokeWidth={2.4} strokeLinecap="round" />}
                      </g>
                    )}
                    {lines.map((ln, i) => (
                      <text key={i} x={tx} y={ty0 + i * cfs * 1.25} fontSize={cfs}
                        fontWeight={st.bold || (r === 0 && st.bold !== false) ? "bold" : "normal"}
                        fontStyle={st.italic ? "italic" : undefined}
                        textDecoration={[st.underline ? "underline" : "", st.strike ? "line-through" : ""].filter(Boolean).join(" ") || undefined}
                        textAnchor={anchor} fill={st.text || el.tableTextColor || "#0f172a"}
                        opacity={ct?.kind === "list" && v && listDef && !listOpt ? 0.45 : 1}
                        style={{ pointerEvents: "none", userSelect: "none" }}>{ln}</text>
                    ))}
                    {ct?.kind === "list" && <text x={cx0 + cw - 4} y={cy0 + ch / 2 + 4} fontSize={11} textAnchor="end" fill="#64748b" style={{ pointerEvents: "none" }}>▾</text>}
                  </g>
                );
              })
            )}
            {tableBorderSegments(el).map((sg) => {
              if (sg.orient === "v") {
                const x = el.x + (sg.boundary === 0 ? 0 : sg.boundary === cols ? el.w : colSpans[sg.boundary].start);
                return lineEl(`v${sg.boundary}-${sg.index}`, x, el.y + rowSpans[sg.index].start, x, el.y + rowSpans[sg.index].start + rowSpans[sg.index].size, sg.style);
              }
              const y = el.y + (sg.boundary === 0 ? 0 : sg.boundary === rows ? el.h : rowSpans[sg.boundary].start);
              return lineEl(`h${sg.boundary}-${sg.index}`, el.x + colSpans[sg.index].start, y, el.x + colSpans[sg.index].start + colSpans[sg.index].size, y, sg.style);
            })}
          </>
        );
        break;
      }
      case "text": {
        const fs = el.fontSize || 20;
        const a = textAnchor(el.textAlign || "tl", { x: el.x + 4, y: el.y + 4, w: el.w - 8, h: el.h - 8 });
        const lines = wrapText(el.text || "", Math.max(20, el.w - 8), fs);
        const lh = fs * 1.3;
        const blockH = lines.length * lh;
        const v = (el.textAlign || "tl")[0];
        const startY = v === "t" ? el.y + 4 + fs * 0.9 : v === "m" ? el.y + el.h / 2 - blockH / 2 + fs * 0.9 : el.y + el.h - 4 - blockH + fs * 0.9;
        inner = (
          <>
            <rect x={el.x} y={el.y} width={el.w} height={el.h} fill={el.fillColor || "#ffffff"} fillOpacity={el.fillColor ? (el.fillOpacity ?? 100) / 100 : 0.001} />
            {lines.map((ln, i) => (
              <text key={i} x={a.x} y={startY + i * lh} fontSize={fs} fontWeight={el.fontBold ? "bold" : "normal"} textAnchor={a.anchor} fill={el.color} style={{ pointerEvents: "none", userSelect: "none" }}>
                {ln}
              </text>
            ))}
          </>
        );
        break;
      }
      case "dimension": {
        const { p1, p2 } = dimensionLinePoints(el);
        const t = dimensionText(el);
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;
        const tw = Math.max(40, [...t].length * 11 + 16);
        inner = (
          <>
            <path d={elementPath(el)} fill="none" stroke="rgba(0,0,0,0)" strokeWidth={hitW} style={{ pointerEvents: "stroke" }} />
            <path d={elementPath(el)} fill="none" {...common} style={{ pointerEvents: "none" }} />
            <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} {...common} markerStart={`url(#arr-${el.id})`} markerEnd={`url(#arr-${el.id})`} style={{ pointerEvents: "none" }} />
            <rect x={mx - tw / 2} y={my - 25} width={tw} height={21} fill="#ffffff" style={{ pointerEvents: "none" }} />
            <text x={mx} y={my - 9} fontSize={15} fontWeight="bold" textAnchor="middle" fill={el.color} style={{ pointerEvents: "none", userSelect: "none" }}>
              {t}
            </text>
          </>
        );
        break;
      }
      case "leader": {
        const pts = leaderPoints(el);
        const elbow = pts[1] || pts[0];
        const end = pts[pts.length - 1];
        const right = end.x >= elbow.x;
        inner = (
          <>
            <path d={elementPath(el)} fill="none" stroke="rgba(0,0,0,0)" strokeWidth={hitW} style={{ pointerEvents: "stroke" }} />
            <path d={elementPath(el)} fill="none" {...common} markerStart={`url(#arr-${el.id})`} style={{ pointerEvents: "none" }} />
            <text x={right ? elbow.x + 6 : elbow.x - 6} y={elbow.y - 6} fontSize={el.fontSize || 17} fontWeight={el.fontBold ? "bold" : "normal"} textAnchor={right ? "start" : "end"} fill={el.color} style={{ pointerEvents: "none", userSelect: "none" }}>
              {el.text || ""}
            </text>
          </>
        );
        break;
      }
      case "sticky": {
        const x = Math.min(el.x, el.x + el.w), y = Math.min(el.y, el.y + el.h);
        const w = Math.abs(el.w), h = Math.abs(el.h);
        const preset = stickyPreset(el);
        const fs = el.fontSize || 18;
        const padX = el.stickyShape === "circle" || el.stickyShape === "hexagon" ? w * 0.16 : 14;
        const lines = wrapText(el.text || "", Math.max(20, w - padX * 2), fs);
        const tapeW = Math.min(64, w * 0.34);
        const fold = stickyFoldPath(x, y, w, h, el.stickyShape);
        inner = (
          <>
            <path d={stickyPath(x, y, w, h, el.stickyShape)} fill={preset.bg} fillOpacity={(el.fillOpacity ?? 100) / 100} stroke={preset.border} strokeWidth={el.strokeWidth} strokeDasharray={dashArray(el)} strokeLinejoin="round" />
            {fold && <path d={fold} fill={preset.accent} stroke={preset.border} strokeWidth={Math.max(1, el.strokeWidth * 0.7)} style={{ pointerEvents: "none" }} />}
            <rect x={x + w / 2 - tapeW / 2} y={y + 5} width={tapeW} height={16} rx={3} fill={preset.accent} fillOpacity={0.75} style={{ pointerEvents: "none" }} />
            {lines.map((ln, i) => (
              <text key={i} x={x + padX} y={y + 34 + fs * 0.9 + i * fs * 1.3} fontSize={fs} fontWeight={el.fontBold ? "bold" : "normal"} fill={preset.text} style={{ pointerEvents: "none", userSelect: "none" }}>
                {ln}
              </text>
            ))}
            {el.stickyWithDate && (
              <text x={x + w - 10} y={y + h - 10} fontSize={fitFontSize(elDateText(el), w - 20, 13)} textAnchor="end" fill={preset.text} opacity={0.75} style={{ pointerEvents: "none", userSelect: "none" }}>
                {elDateText(el)}
              </text>
            )}
          </>
        );
        break;
      }
      case "datestamp": {
        const x = Math.min(el.x, el.x + el.w), y = Math.min(el.y, el.y + el.h);
        const w = Math.abs(el.w), h = Math.abs(el.h);
        const lay = datestampLayout(el, x, y, w, h);
        const cx2 = x + w / 2;
        const sepW = Math.max(1.4, el.strokeWidth * 0.7);
        inner = (
          <>
            {datestampPaths(x, y, w, h, el.stampShape).map((d, i) => (
              <path key={i} d={d} fill={el.fillColor || "none"} fillOpacity={el.fillColor ? (el.fillOpacity ?? 100) / 100 : undefined} {...common} strokeLinejoin="round" />
            ))}
            {lay.sepTopY !== null && <line x1={cx2 - lay.sepHalfW} y1={lay.sepTopY} x2={cx2 + lay.sepHalfW} y2={lay.sepTopY} stroke={el.color} strokeWidth={sepW} style={{ pointerEvents: "none" }} />}
            {lay.sepBottomY !== null && <line x1={cx2 - lay.sepHalfW} y1={lay.sepBottomY} x2={cx2 + lay.sepHalfW} y2={lay.sepBottomY} stroke={el.color} strokeWidth={sepW} style={{ pointerEvents: "none" }} />}
            {lay.top && <text x={cx2} y={lay.topY} fontSize={lay.topFs} fontWeight="bold" textAnchor="middle" fill={el.color} style={{ pointerEvents: "none", userSelect: "none" }}>{lay.top}</text>}
            <text x={cx2} y={lay.dateY} fontSize={lay.dateFs} fontWeight="bold" textAnchor="middle" fill={el.color} style={{ pointerEvents: "none", userSelect: "none" }}>{lay.date}</text>
            {lay.bottom && <text x={cx2} y={lay.bottomY} fontSize={lay.bottomFs} fontWeight="bold" textAnchor="middle" fill={el.color} style={{ pointerEvents: "none", userSelect: "none" }}>{lay.bottom}</text>}
          </>
        );
        break;
      }
      case "hatch":
        inner = <rect x={el.x} y={el.y} width={el.w} height={el.h} fill={`url(#hatch-${el.id})`} {...common} />;
        break;
      default: {
        const d = elementPath(el);
        const isStrokeOnly = el.kind === "line" || el.kind === "arrow" || el.kind === "polyline" || el.kind === "pen";
        inner = (
          <>
            <path d={d} fill="none" stroke="rgba(0,0,0,0)" strokeWidth={hitW} style={{ pointerEvents: "stroke" }} />
            <path
              d={d}
              fill={el.fillColor && !isStrokeOnly ? el.fillColor : "none"}
              fillOpacity={el.fillColor ? (el.fillOpacity ?? 100) / 100 : undefined}
              {...common}
              strokeLinejoin="round"
              markerStart={el.arrowStart ? `url(#arr-${el.id})` : undefined}
              markerEnd={el.arrowEnd ? `url(#arr-${el.id})` : undefined}
              style={{ pointerEvents: "none" }}
            />
            {!isStrokeOnly && el.fillColor == null && <path d={d} fill="#ffffff" fillOpacity={0.001} style={{ pointerEvents: "all" }} />}
          </>
        );
        break;
      }
    }
    return (
      <g
        key={el.id}
        data-element-id={el.id}
        transform={el.rotation ? `rotate(${el.rotation} ${cx} ${cy})` : undefined}
        opacity={el.opacity !== undefined && el.opacity < 100 ? el.opacity / 100 : undefined}
        style={{ cursor: "grab", pointerEvents: locked ? "none" : undefined }}
      >
        <rect x={b.x} y={b.y} width={Math.max(1, b.w)} height={Math.max(1, b.h)} fill="transparent" style={{ pointerEvents: el.kind === "line" || el.kind === "arrow" || el.kind === "polyline" || el.kind === "pen" || el.kind === "dimension" || el.kind === "leader" ? "none" : "all" }} />
        {inner}
      </g>
    );
  };

  const renderStampEl = (s: StampEl) => {
    if (s.badgeOf) return null;
    const { viewBox, inner } = stampInner(s.svg);
    const cx = s.x + s.w / 2;
    const cy = s.y + s.h / 2;
    return (
      <g key={s.id} data-stamp-id={s.id} transform={s.rotation ? `rotate(${s.rotation} ${cx} ${cy})` : undefined} style={{ cursor: "grab", pointerEvents: layerLocked(s.layerId) ? "none" : undefined }}>
        <rect x={s.x} y={s.y} width={s.w} height={s.h} fill="#ffffff" fillOpacity={0.001} />
        <svg x={s.x} y={s.y} width={s.w} height={s.h} viewBox={viewBox} dangerouslySetInnerHTML={{ __html: inner }} />
      </g>
    );
  };

  const renderEdge = (e: FlowEdge) => {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) return null;
    if (!layerVisible(b.layerId)) return null;
    const routed = routeUi(a, b, e.style, { fromSide: e.fromSide, toSide: e.toSide });
    const { pts, label } = routed;
    const d = edgePathD(pts, e.style);
    const isSelEdge = singleRef?.kind === "edge" && singleRef.id === e.id;
    const isDraggingThis = endpointDrag?.edgeId === e.id;
    const hitW = Math.max(22, 30 / view.scale);
    const labelW = e.label ? Math.max(52, [...e.label].length * 17 + 20) : 0;
    return (
      <g key={e.id} opacity={isDraggingThis ? 0.25 : 1}>
        <path data-edge-id={e.id} d={d} fill="none" stroke="rgba(0,0,0,0)" strokeWidth={hitW} style={{ pointerEvents: "stroke", cursor: "pointer" }} />
        <path d={d} fill="none" stroke={isSelEdge ? "#f59e0b" : "#0f172a"} strokeWidth={isSelEdge ? 5 : 3} markerEnd={isSelEdge ? "url(#arrSel)" : "url(#arr)"} style={{ pointerEvents: "none" }} />
        {e.label && (
          <g data-edge-id={e.id} style={{ cursor: "pointer" }}>
            <rect x={label.x - labelW / 2} y={label.y - 15} width={labelW} height={28} rx={14} fill="#ffffff" stroke={isSelEdge ? "#f59e0b" : "#0f172a"} strokeWidth={isSelEdge ? 3 : 2} />
            <text x={label.x} y={label.y + 6} fontSize={16} fontWeight="bold" textAnchor="middle" fill="#0f172a" style={{ pointerEvents: "none", userSelect: "none" }}>
              {e.label}
            </text>
          </g>
        )}
      </g>
    );
  };

  const renderSelectionOverlay = () => {
    if (!doc || !selRefs.length) return null;
    const handleR = Math.max(7, Math.min(18, 10 / view.scale));
    return (
      <g>
        {selRefs
          .filter((r) => r.kind !== "edge")
          .map((r) => {
            const b = itemRawBounds(doc, r);
            if (!b) return null;
            const rot = itemRotation(doc, r);
            const cx = b.x + b.w / 2;
            const cy = b.y + b.h / 2;
            const isSingle = selRefs.length === 1;
            const corners: { id: string; x: number; y: number; cursor: string }[] = [
              { id: "nw", x: b.x - 6, y: b.y - 6, cursor: "nwse-resize" },
              { id: "ne", x: b.x + b.w + 6, y: b.y - 6, cursor: "nesw-resize" },
              { id: "sw", x: b.x - 6, y: b.y + b.h + 6, cursor: "nesw-resize" },
              { id: "se", x: b.x + b.w + 6, y: b.y + b.h + 6, cursor: "nwse-resize" },
            ];
            return (
              <g key={refKey(r)} transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined}>
                <rect x={b.x - 6} y={b.y - 6} width={b.w + 12} height={b.h + 12} fill="none" stroke="#f59e0b" strokeWidth={2.5 / view.scale + 1} strokeDasharray="7 5" rx={8} style={{ pointerEvents: "none" }} />
                {isSingle && (
                  <>
                    <line x1={cx} y1={b.y - 6} x2={cx} y2={b.y - 6 - handleR * 2.6} stroke="#f59e0b" strokeWidth={2} style={{ pointerEvents: "none" }} />
                    <circle data-handle="rotate" cx={cx} cy={b.y - 6 - handleR * 3.2} r={handleR} fill="#ffffff" stroke="#f59e0b" strokeWidth={3} style={{ cursor: "grab", touchAction: "none" }} />
                    <text x={cx} y={b.y - 6 - handleR * 3.2 + handleR * 0.4} fontSize={handleR * 1.1} textAnchor="middle" fill="#b45309" style={{ pointerEvents: "none", userSelect: "none" }}>
                      ⟳
                    </text>
                    {corners.map((c) => (
                      <rect
                        key={c.id}
                        data-handle="resize"
                        data-corner={c.id}
                        x={c.x - handleR * 0.8}
                        y={c.y - handleR * 0.8}
                        width={handleR * 1.6}
                        height={handleR * 1.6}
                        fill="#f59e0b"
                        stroke="#ffffff"
                        strokeWidth={2}
                        style={{ cursor: c.cursor, touchAction: "none" }}
                      />
                    ))}
                  </>
                )}
              </g>
            );
          })}
      </g>
    );
  };

  const renderDraft = () => {
    if (!draft) return null;
    const previewStroke = "#2563eb";
    switch (draft.kind) {
      case "rectlike": {
        const x = Math.min(draft.start.x, draft.cur.x);
        const y = Math.min(draft.start.y, draft.cur.y);
        const w = Math.abs(draft.cur.x - draft.start.x);
        const h = Math.abs(draft.cur.y - draft.start.y);
        const el = newDrawEl(draft.tool, { x, y, w, h, hatchPattern: hatchOpt, color: previewStroke });
        return <path d={elementPath(el)} fill={draft.tool === "hatch" ? `url(#hatch-draft)` : "#2563eb"} fillOpacity={draft.tool === "hatch" ? 1 : 0.14} stroke={previewStroke} strokeWidth={2.5} strokeDasharray="6 4" style={{ pointerEvents: "none" }} />;
      }
      case "line":
        return (
          <line x1={draft.start.x} y1={draft.start.y} x2={draft.cur.x} y2={draft.cur.y} stroke={previewStroke} strokeWidth={3} strokeDasharray="6 4" markerEnd={draft.tool === "arrow" ? "url(#arrPrev)" : undefined} style={{ pointerEvents: "none" }} />
        );
      case "points": {
        const pts = [...draft.pts, draft.cur];
        const d = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ") + (draft.tool === "polygon" && draft.pts.length >= 2 ? " Z" : "");
        return (
          <g style={{ pointerEvents: "none" }}>
            <path d={d} fill={draft.tool === "polygon" ? "#2563eb" : "none"} fillOpacity={0.1} stroke={previewStroke} strokeWidth={2.5} strokeDasharray="6 4" />
            {draft.pts.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={5} fill="#ffffff" stroke={previewStroke} strokeWidth={2.5} />
            ))}
          </g>
        );
      }
      case "pen":
        return <path d={draft.pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ")} fill="none" stroke="#0f172a" strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" style={{ pointerEvents: "none" }} />;
      case "dimension": {
        const el = newDrawEl("dimension", { x1: draft.p1.x, y1: draft.p1.y, x2: draft.cur.x, y2: draft.cur.y, offset: 44 });
        const { p1, p2 } = dimensionLinePoints(el);
        return (
          <g style={{ pointerEvents: "none" }}>
            <circle cx={draft.p1.x} cy={draft.p1.y} r={6} fill="#ffffff" stroke={previewStroke} strokeWidth={2.5} />
            <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={previewStroke} strokeWidth={2.5} strokeDasharray="6 4" />
            <text x={(p1.x + p2.x) / 2} y={(p1.y + p2.y) / 2 - 10} fontSize={16} fontWeight="bold" textAnchor="middle" fill={previewStroke}>
              {dimensionText(el)}
            </text>
          </g>
        );
      }
      case "leader": {
        const tmp = newDrawEl("leader", { points: [draft.p1, draft.cur] });
        const pts = leaderPoints(tmp);
        return (
          <g style={{ pointerEvents: "none" }}>
            <path d={pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ")} fill="none" stroke="#dc2626" strokeWidth={2.5} strokeDasharray="6 4" />
            <circle cx={draft.p1.x} cy={draft.p1.y} r={6} fill="#ffffff" stroke="#dc2626" strokeWidth={2.5} />
          </g>
        );
      }
      default:
        return null;
    }
  };

  const renderConnectPreview = () => {
    if (!doc || tool !== "connect" || !connect?.fromId) return null;
    const src = byId.get(connect.fromId);
    if (!src) return null;
    const cursor = connectCursor || { x: src.x + src.w / 2, y: src.y + src.h + 80 };
    const target = nodeAt(cursor);
    const fromSide = explicitSideNear(src, connect.fromTap);
    if (target && target.id !== src.id) {
      const toSide = explicitSideNear(target, cursor);
      const routed = routeUi(src, target, "elbow", { fromSide, toSide });
      return <path d={edgePathD(routed.pts, "elbow")} fill="none" stroke="#059669" strokeWidth={4} strokeDasharray="10 6" markerEnd="url(#arrPrev)" style={{ pointerEvents: "none" }} />;
    }
    const side = fromSide !== "auto" ? fromSide : nearestSide(src, cursor);
    const a = rotatedAnchor(src, side);
    return (
      <g style={{ pointerEvents: "none" }}>
        <line x1={a.x} y1={a.y} x2={cursor.x} y2={cursor.y} stroke="#059669" strokeWidth={3.5} strokeDasharray="9 6" markerEnd="url(#arrPrev)" />
        <circle cx={cursor.x} cy={cursor.y} r={6} fill="#ffffff" stroke="#059669" strokeWidth={2.5} />
      </g>
    );
  };

  const renderEdgeHandles = () => {
    if (!doc || rewire || singleRef?.kind !== "edge") return null;
    const e = doc.edges.find((x) => x.id === singleRef.id);
    if (!e) return null;
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) return null;
    const { pts } = routeUi(a, b, e.style, { fromSide: e.fromSide, toSide: e.toSide });
    if (pts.length < 2) return null;
    const handleR = Math.min(26, Math.max(10, 15 / view.scale));
    const pFrom = pts[0];
    const pTo = pts[pts.length - 1];
    return (
      <g>
        <circle data-edge-handle="from" data-edge-id={e.id} cx={pFrom.x} cy={pFrom.y} r={handleR} fill="#f59e0b" stroke="#ffffff" strokeWidth={3} style={{ cursor: "grab", touchAction: "none" }} />
        <circle cx={pFrom.x} cy={pFrom.y} r={handleR * 0.38} fill="#ffffff" style={{ pointerEvents: "none" }} />
        <circle data-edge-handle="to" data-edge-id={e.id} cx={pTo.x} cy={pTo.y} r={handleR} fill="#f59e0b" stroke="#ffffff" strokeWidth={3} style={{ cursor: "grab", touchAction: "none" }} />
        <circle cx={pTo.x} cy={pTo.y} r={handleR * 0.38} fill="#ffffff" style={{ pointerEvents: "none" }} />
      </g>
    );
  };

  const renderEndpointPreview = () => {
    if (!doc || !endpointDrag) return null;
    const e = doc.edges.find((x) => x.id === endpointDrag.edgeId);
    if (!e) return null;
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) return null;
    const routed = routeUi(a, b, e.style, { fromSide: e.fromSide, toSide: e.toSide });
    const fixedNode = endpointDrag.end === "from" ? b : a;
    const fixedSide = endpointDrag.end === "from" ? routed.toSide : routed.fromSide;
    const fixed = rotatedAnchor(fixedNode, fixedSide);
    const pt = { x: endpointDrag.x, y: endpointDrag.y };
    const snapNode = endpointDrag.snapId ? byId.get(endpointDrag.snapId) : null;
    let previewD = "";
    let endPt = pt;
    if (snapNode && endpointDrag.snapSide) {
      endPt = rotatedAnchor(snapNode, endpointDrag.snapSide);
      const sides =
        endpointDrag.end === "from"
          ? { fromSide: endpointDrag.snapSide as EdgeSide, toSide: fixedSide as EdgeSide }
          : { fromSide: fixedSide as EdgeSide, toSide: endpointDrag.snapSide as EdgeSide };
      const prev = endpointDrag.end === "from" ? routeUi(snapNode, fixedNode, e.style, sides) : routeUi(fixedNode, snapNode, e.style, sides);
      previewD = edgePathD(prev.pts, e.style);
    } else {
      const mid = Math.abs(pt.x - fixed.x) >= Math.abs(pt.y - fixed.y) ? { x: pt.x, y: fixed.y } : { x: fixed.x, y: pt.y };
      previewD = edgePathD(endpointDrag.end === "from" ? [pt, mid, fixed] : [fixed, mid, pt], "elbow");
    }
    return (
      <g style={{ pointerEvents: "none" }}>
        <path d={previewD} fill="none" stroke="#059669" strokeWidth={4} strokeDasharray="10 6" markerEnd="url(#arrPrev)" />
        <circle cx={endPt.x} cy={endPt.y} r={Math.min(30, Math.max(11, 17 / view.scale))} fill={snapNode ? "#059669" : "#ffffff"} stroke="#059669" strokeWidth={3} />
        {snapNode && (
          <text x={snapNode.x + snapNode.w / 2} y={snapNode.y - 16} fontSize={17} fontWeight="bold" textAnchor="middle" fill="#059669">
            ここへつなぐ
          </text>
        )}
      </g>
    );
  };

  const hatchPatternDef = (id: string, pattern: HatchPattern, spacing: number, color: string) => {
    const s = Math.max(6, spacing);
    switch (pattern) {
      case "cross":
        return (
          <pattern key={id} id={id} width={s} height={s} patternUnits="userSpaceOnUse">
            <path d={`M 0 ${s} L ${s} 0 M 0 0 L ${s} ${s}`} stroke={color} strokeWidth={1.4} />
          </pattern>
        );
      case "dots":
        return (
          <pattern key={id} id={id} width={s} height={s} patternUnits="userSpaceOnUse">
            <circle cx={s / 2} cy={s / 2} r={1.8} fill={color} />
          </pattern>
        );
      case "horizontal":
        return (
          <pattern key={id} id={id} width={s} height={s} patternUnits="userSpaceOnUse">
            <path d={`M 0 ${s / 2} H ${s}`} stroke={color} strokeWidth={1.4} />
          </pattern>
        );
      case "vertical":
        return (
          <pattern key={id} id={id} width={s} height={s} patternUnits="userSpaceOnUse">
            <path d={`M ${s / 2} 0 V ${s}`} stroke={color} strokeWidth={1.4} />
          </pattern>
        );
      default:
        return (
          <pattern key={id} id={id} width={s} height={s} patternUnits="userSpaceOnUse">
            <path d={`M 0 ${s} L ${s} 0`} stroke={color} strokeWidth={1.4} />
          </pattern>
        );
    }
  };

  // ---------- ホーム ----------
  if (!doc) {
    return (
      <main className="home">
        <header className="home-head">
          <div>
            <h1>豆図モバイル</h1>
            <p>現場でKY・手順・ヒヤリをその場で図に。作図・略図・工程表まで、PCとスマホ両対応。仕上げはPC版へ。</p>
          </div>
        </header>
        <button
          className="ky-btn"
          onClick={() => {
            const d = blankDoc();
            setDocs((prev) => {
              const next = [d, ...prev];
              saveDocs(next);
              return next;
            });
            openDoc(d);
          }}
        >
          新しい図を作る
        </button>
        <section>
          <h2>テンプレート</h2>
          <div className="tpl-grid">
            {TEMPLATES.map((t) => (
              <button key={t.id} className="tpl-card" onClick={() => createFromTemplate(t.id)}>
                <strong>{t.name}</strong>
                <span>{t.desc}</span>
              </button>
            ))}
            <button
              className="tpl-card"
              onClick={() => {
                const d = buildShowcaseDoc();
                setDocs((prev) => {
                  const next = [d, ...prev];
                  saveDocs(next);
                  return next;
                });
                openDoc(d);
              }}
            >
              <strong>作図見本</strong>
              <span>図形・表・寸法・ハッチ・レイヤーの見本</span>
            </button>
          </div>
        </section>
        <section>
          <h2>略図プリセットから新規作成</h2>
          <PresetPalette onPick={createFromPreset} pickLabel="この略図で新規作成" />
        </section>
        <section>
          <h2>最近の図</h2>
          {docs.length === 0 && <p className="empty">まだ図がありません。テンプレートから作ってみてください。</p>}
          <div className="doc-grid">
            {docs.map((d) => (
              <div key={d.id} className="doc-card">
                <button className="doc-open" onClick={() => openDoc(d)}>
                  <strong>{d.title}</strong>
                  <span>
                    {new Date(d.updatedAt).toLocaleString("ja-JP")}・ノード{d.nodes.length}・図形{(d.elements || []).length}・スタンプ{d.stamps.length}
                    {(d.tasks || []).length ? `・工程${(d.tasks || []).length}` : ""}
                  </span>
                </button>
                <button
                  className="doc-del"
                  aria-label="削除"
                  onClick={() => {
                    if (confirm(`「${d.title}」を削除しますか？`)) {
                      const next = docs.filter((x) => x.id !== d.id);
                      setDocs(next);
                      saveDocs(next);
                    }
                  }}
                >
                  削除
                </button>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h2>Nextcloud</h2>
          <NextcloudPanel mode="home" onImport={handleNcImport} showToast={showToast} />
        </section>
        <section>
          <h2>今後の機能</h2>
          {MODULE_SLOTS.filter((m) => m.status === "planned").map((m) => (
            <div key={m.id} className="module-slot">
              {m.name}（{m.note}）
            </div>
          ))}
        </section>
        <div className="home-actions">
          <button className="btn" onClick={() => fileRef.current?.click()}>
            JSONを読み込む（PC版互換）
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importJsonFile(f);
            e.target.value = "";
          }}
        />
        {renderImportReport()}
        {testResult && (
          <div id="test-result" className="test-result">
            {testResult}
          </div>
        )}
        {toast && <div className="toast">{toast}</div>}
      </main>
    );
  }

  function renderImportReport() {
    if (!importReport) return null;
    const { report } = importReport;
    const convertedEntries = Object.entries(report.converted);
    return (
      <div className="sheet-backdrop" onClick={() => setImportReport(null)}>
        <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="読み込み結果">
          <div className="sheet-head">
            <strong>JSON読み込み結果</strong>
            <button onClick={() => setImportReport(null)}>閉じる</button>
          </div>
          <p className="hint">「{importReport.title}」を読み込みました{importReport.viaMobileMeta ? "（同梱データから復元）" : "（PC形式の図形から変換）"}。</p>
          {convertedEntries.length > 0 && (
            <>
              <label className="field-label">変換できた要素</label>
              <div className="chip-grid">
                {convertedEntries.map(([k, v]) => (
                  <span key={k} className="chip on">
                    {k}: {v}件
                  </span>
                ))}
              </div>
            </>
          )}
          {report.skipped.length > 0 && (
            <>
              <label className="field-label">変換できなかった要素（再書き出し時に保持されます）</label>
              <div className="chip-grid">
                {report.skipped.map((s) => (
                  <span key={s.type} className="chip">
                    {s.type}: {s.count}件
                  </span>
                ))}
              </div>
            </>
          )}
          {importReport.skipped === 0 && report.skipped.length === 0 && <p className="hint">変換できなかった要素はありません。</p>}
          {report.notes.length > 0 && (
            <>
              <label className="field-label">注記</label>
              {report.notes.map((n, i) => (
                <p key={i} className="hint">
                  ・{n}
                </p>
              ))}
            </>
          )}
          <div className="row-btns" style={{ marginTop: 12 }}>
            <button className="btn on-green" onClick={() => setImportReport(null)}>
              図を開く
            </button>
          </div>
        </div>
      </div>
    );
  }

  const paper = doc.paper || { size: "a4" as const, orient: "portrait" as const, showFrame: false };
  const pr = paperRect(paper);
  const activeLayer = layers.find((l) => l.id === activeLayerId) || layers[0];

  const menuItem = (label: string, fn: () => void, disabled = false) => (
    <button
      className="menu-item"
      disabled={disabled}
      onClick={() => {
        setMenuOpen(null);
        fn();
      }}
    >
      {label}
    </button>
  );

  const renderShareContent = () => (
    <div>
      <div className="share-list">
        <button className="btn big" data-testid="btn-pdf" onClick={() => setPdfOpen(true)}>
          PDFを出力（{paper.size === "free" ? "自由" : paper.size.toUpperCase()} {paper.orient === "landscape" ? "横" : "縦"}）
        </button>
        <button className="btn big" onClick={exportPng}>
          PNG画像を保存（朝礼・共有用）
        </button>
        <button className="btn big" onClick={() => downloadFile(`${doc.title || "mamezu"}.svg`, new Blob([buildExportSvg(doc)], { type: "image/svg+xml" }))}>
          SVGを保存（ベクター）
        </button>
        <button className="btn big" data-testid="btn-export-json" onClick={exportJson}>
          JSONを書き出す（PC版で開ける）
        </button>
        <button className="btn big" data-testid="btn-import-json" onClick={() => fileRef.current?.click()}>
          JSONを読み込む（PC版互換）
        </button>
      </div>
      <label className="field-label">Nextcloud</label>
      <NextcloudPanel
        mode="editor"
        docTitle={doc.title}
        getSheetsJson={() => (docRef.current ? sheetsJsonOf(docRef.current) : null)}
        onImport={handleNcImport}
        onSaved={handleNcSaved}
        autosave={ncAutoSave}
        onAutosaveChange={handleNcAutosaveChange}
        autosaveStatus={ncStatus}
        currentFile={ncFiles[doc.id]}
        showToast={showToast}
      />
      <label className="field-label">工程表・ネットワーク図の出力（A4横）</label>
      <div className="share-list">
        <button className="btn big" onClick={() => setPreviewKind("schedule")}>
          工程表プレビュー・保存
        </button>
        <button className="btn big" onClick={() => setPreviewKind("scheduleWeek")}>
          今週の工程プレビュー・保存
        </button>
        <button className="btn big" onClick={() => setPreviewKind("network")}>
          ネットワーク図プレビュー・保存
        </button>
      </div>
      <p className="hint">PCで仕上げる: 書き出したJSONをPC版「豆図スタジオ」のJSON読み込みで開くと、図形・線・文字・スタンプとして編集できます。スマホで開き直すと元の構造のまま復元されます。変換できなかった要素は読み込み時に件数を表示し、再書き出し時に保持されます。</p>
    </div>
  );

  return (
    <main className="editor">
      <header className="topbar">
        <button className="icon-btn" aria-label="ホームへ戻る" onClick={() => { setDoc(null); setSelRefs([]); setSheet(null); }}>
          ‹
        </button>
        <div className="menubar pc-only">
          <div className="menu-wrap">
            <button className="menu-btn" onClick={() => setMenuOpen(menuOpen === "file" ? null : "file")}>
              ファイル
            </button>
            {menuOpen === "file" && (
              <div className="menu-panel">
                {menuItem("新規作成", () => {
                  const d = blankDoc();
                  setDocs((prev) => {
                    const next = [d, ...prev];
                    saveDocs(next);
                    return next;
                  });
                  openDoc(d);
                })}
                {menuItem("開く（JSON読み込み）", () => fileRef.current?.click())}
                {menuItem("保存（JSON書き出し）", exportJson)}
                {menuItem("Nextcloudへ保存／から開く", () => setSheet("share"))}
                {menuItem("PDF出力", () => setPdfOpen(true))}
                {menuItem("PNG出力", exportPng)}
                {menuItem("SVG出力", () => downloadFile(`${doc.title || "mamezu"}.svg`, new Blob([buildExportSvg(doc)], { type: "image/svg+xml" })))}
                {menuItem("ホームへ戻る", () => setDoc(null))}
              </div>
            )}
          </div>
          <div className="menu-wrap">
            <button className="menu-btn" onClick={() => setMenuOpen(menuOpen === "edit" ? null : "edit")}>
              編集
            </button>
            {menuOpen === "edit" && (
              <div className="menu-panel">
                {menuItem("元に戻す (Ctrl+Z)", undo)}
                {menuItem("やり直す (Ctrl+Shift+Z)", redo)}
                {menuItem("コピー (Ctrl+C)", copySelection, !selRefs.length)}
                {menuItem("貼付け (Ctrl+V)", pasteClipboardAction, !clipboardRef.current)}
                {menuItem("複製 (Ctrl+D)", duplicateSelection, !selRefs.length)}
                {menuItem("削除 (Delete)", deleteSelection, !selRefs.length)}
                {menuItem("すべて選択 (Ctrl+A)", selectAll)}
                {menuItem("自動整列（マインドマップ）", () => applyDoc(treeLayout(doc), true))}
              </div>
            )}
          </div>
          <div className="menu-wrap">
            <button className="menu-btn" onClick={() => setMenuOpen(menuOpen === "view" ? null : "view")}>
              表示
            </button>
            {menuOpen === "view" && (
              <div className="menu-panel">
                {menuItem(`用紙枠 ${paper.showFrame ? "✓" : ""}`, () => applyDoc({ ...doc, paper: { ...paper, showFrame: !paper.showFrame } }, true))}
                {menuItem(`グリッド ${showGrid ? "✓" : ""}`, () => setShowGrid(!showGrid))}
                {menuItem(`スナップ ${snapOn ? "✓" : ""}`, () => setSnapOn(!snapOn))}
                {menuItem("全体表示", () => fitView(doc))}
                {menuItem("レイヤーパネル", () => setRightTab("layers"))}
                {menuItem("スタンプパレット", () => setRightTab("stamps"))}
                {menuItem("略図プリセット", () => setRightTab("presets"))}
              </div>
            )}
          </div>
        </div>
        <input className="title-input" value={doc.title} onChange={(e) => applyDoc({ ...doc, title: e.target.value }, false)} aria-label="図のタイトル" />
        <span className={`save-dot ${saved ? "ok" : ""}`} title={saved ? "保存済み" : "保存中"} />
        <button className="icon-btn" aria-label="元に戻す" onClick={undo}>
          ↩
        </button>
        <button className="icon-btn" aria-label="やり直す" onClick={redo}>
          ↪
        </button>
        <div className="pc-only tab-switch">
          <button className={mainTab === "flow" ? "on" : ""} onClick={() => setMainTab("flow")}>
            図
          </button>
          <button className={mainTab === "schedule" ? "on" : ""} onClick={() => openScheduleTab()}>
            工程表
          </button>
        </div>
        <button className="share-btn" onClick={() => setSheet("share")}>
          共有・出力
        </button>
      </header>

      {mainTab === "schedule" ? (
        <ScheduleView
          doc={doc}
          today={today}
          subtab={schedSubtab}
          setSubtab={setSchedSubtab}
          focusTaskId={focusTaskId}
          onFocusConsumed={() => setFocusTaskId(null)}
          onDocChange={applyScheduleDoc}
          onEditTask={(id) => setTaskSheetId(id)}
          onAddTask={addTask}
          onOpenNode={openNodeFromSchedule}
          showToast={showToast}
        />
      ) : (
        <div className="editor-body">
          <nav className="tool-rail" aria-label="ツール">
            {TOOLS.map((t) => (
              <button key={t.id} data-testid={`tool-${t.id}`} className={`tool-btn ${tool === t.id ? "on" : ""}`} onClick={() => switchTool(t.id)} title={t.label}>
                <span className="tool-icon">{t.icon}</span>
                <span className="tool-label">{t.label}</span>
              </button>
            ))}
            <button className={`tool-btn ${multiMode ? "on" : ""}`} onClick={() => setMultiMode(!multiMode)} title="複数選択モード">
              <span className="tool-icon">▦</span>
              <span className="tool-label">複数</span>
            </button>
            <button className={`tool-btn ${snapOn ? "on" : ""}`} onClick={() => setSnapOn(!snapOn)} title="スナップ">
              <span className="tool-icon">🧲</span>
              <span className="tool-label">吸着</span>
            </button>
            <button className="tool-btn sp-only" onClick={() => setSheet("layers")} title="レイヤー">
              <span className="tool-icon">≣</span>
              <span className="tool-label">レイヤー</span>
            </button>
            <button className="tool-btn" onClick={() => applyDoc(treeLayout(doc), true)} title="自動整列">
              <span className="tool-icon">🌳</span>
              <span className="tool-label">整列</span>
            </button>
            <button className="tool-btn" onClick={() => fitView(doc)} title="全体表示">
              <span className="tool-icon">⛶</span>
              <span className="tool-label">全体</span>
            </button>
          </nav>

          <div className="canvas-wrap" ref={wrapRef}>
            <svg
              ref={svgRef}
              className="canvas"
              data-testid="canvas"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onWheel={onWheel}
              style={{ touchAction: "none", cursor: tool === "select" ? "default" : tool === "connect" ? "pointer" : "crosshair" }}
            >
              <defs>
                <pattern id="grid" width={GRID} height={GRID} patternUnits="userSpaceOnUse">
                  <path d={`M ${GRID} 0 L 0 0 0 ${GRID}`} fill="none" stroke="#e2e8f0" strokeWidth={0.7} />
                </pattern>
                <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#0f172a" />
                </marker>
                <marker id="arrSel" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#f59e0b" />
                </marker>
                <marker id="arrPrev" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#059669" />
                </marker>
                {(doc.elements || [])
                  .filter((el) => el.arrowStart || el.arrowEnd || el.kind === "dimension" || el.kind === "leader")
                  .map((el) => (
                    <marker key={el.id} id={`arr-${el.id}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                      <path d="M 0 0 L 10 5 L 0 10 z" fill={el.color} />
                    </marker>
                  ))}
                {(doc.elements || []).filter((el) => el.kind === "hatch").map((el) => hatchPatternDef(`hatch-${el.id}`, el.hatchPattern || "diag", el.hatchSpacing || 14, el.color))}
                {hatchPatternDef("hatch-draft", hatchOpt, 14, "#2563eb")}
              </defs>
              <g transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}>
                {showGrid && <rect x={0} y={0} width={WORLD_W} height={WORLD_H} fill="url(#grid)" />}
                <rect x={0} y={0} width={WORLD_W} height={WORLD_H} fill="none" stroke="#cbd5e1" strokeWidth={2} />
                {paper.showFrame && (
                  <g style={{ pointerEvents: "none" }}>
                    <path d={`M 0 0 H ${WORLD_W} V ${WORLD_H} H 0 Z M ${pr.x} ${pr.y} V ${pr.y + pr.h} H ${pr.x + pr.w} V ${pr.y} Z`} fill="#0f172a" fillOpacity={0.07} fillRule="evenodd" />
                    <rect x={pr.x} y={pr.y} width={pr.w} height={pr.h} fill="none" stroke="#f59e0b" strokeWidth={3} strokeDasharray="14 8" />
                    <text x={pr.x + 12} y={pr.y + 28} fontSize={20} fill="#b45309" fontWeight="bold">
                      {paper.size === "free" ? "自由サイズ" : `${paper.size.toUpperCase()} ${paper.orient === "landscape" ? "横" : "縦"}`} 印刷枠
                    </text>
                  </g>
                )}
                {layers.map((layer) => {
                  if (!layer.visible) return null;
                  return (
                    <g key={layer.id}>
                      {doc.edges.filter((e) => itemLayerId(doc, { kind: "edge", id: e.id }) === layer.id).map(renderEdge)}
                      {(doc.elements || []).filter((el) => (el.layerId || layers[0].id) === layer.id).map(renderElement)}
                      {doc.nodes.filter((n) => (n.layerId || layers[0].id) === layer.id).map(renderNode)}
                      {doc.stamps.filter((s) => (s.layerId || layers[0].id) === layer.id).map(renderStampEl)}
                    </g>
                  );
                })}
                {renderEndpointPreview()}
                {renderConnectPreview()}
                {renderDraft()}
                {renderSelectionOverlay()}
                {renderEdgeHandles()}
                {rubber && (
                  <rect
                    x={Math.min(rubber.x1, rubber.x2)}
                    y={Math.min(rubber.y1, rubber.y2)}
                    width={Math.abs(rubber.x2 - rubber.x1)}
                    height={Math.abs(rubber.y2 - rubber.y1)}
                    fill="#2563eb"
                    fillOpacity={0.12}
                    stroke="#2563eb"
                    strokeWidth={1.5 / view.scale}
                    strokeDasharray="6 4"
                    style={{ pointerEvents: "none" }}
                  />
                )}
                {guides.map((g, i) =>
                  g.x !== undefined ? (
                    <line key={`gx${i}`} x1={g.x} y1={0} x2={g.x} y2={WORLD_H} stroke="#ec4899" strokeWidth={1.5 / view.scale} style={{ pointerEvents: "none" }} />
                  ) : g.y !== undefined ? (
                    <line key={`gy${i}`} x1={0} y1={g.y} x2={WORLD_W} y2={g.y} stroke="#ec4899" strokeWidth={1.5 / view.scale} style={{ pointerEvents: "none" }} />
                  ) : null
                )}
              </g>
            </svg>
            <div className="zoom-label">{Math.round(view.scale * 100)}%</div>
            {(tool === "connect" || rewire || pendingStamp || draft) && (
              <div className="mode-banner" role="status">
                <span>
                  {pendingStamp
                    ? `スタンプ「${pendingStamp.name}」の配置先をクリック`
                    : rewire
                      ? rewire.end === "from"
                        ? "元をつなぎ替え: 新しい元のノードをタップ"
                        : "先をつなぎ替え: 新しい先のノードをタップ"
                      : draft?.kind === "points"
                        ? `${draft.tool === "polygon" ? "多角形" : "折れ線"}: 点を追加中（${draft.pts.length}点）。ダブルクリックか「確定」で完了`
                        : draft?.kind === "dimension"
                          ? "寸法線: 2点目をクリック"
                          : draft?.kind === "leader"
                            ? "引出線: 折れ点をクリック"
                            : connect?.fromId
                              ? "接続: 先のノードをタップ"
                              : "接続: 元のノード → 先のノードの順にタップ"}
                </span>
                {draft?.kind === "points" && (
                  <button onClick={finishPointsDraft} data-testid="btn-finish-points">
                    確定
                  </button>
                )}
                <button
                  onClick={() => {
                    setDraft(null);
                    setRewire(null);
                    setPendingStamp(null);
                    setConnect(null);
                    setTool("select");
                  }}
                >
                  やめる
                </button>
              </div>
            )}
            {endpointDrag && (
              <div className="mode-banner endpoint" role="status">
                <span>{endpointDrag.snapId ? "離すとここへつなぎ替えます" : "つなぎ替え先のノードへドラッグ（離すと元に戻ります）"}</span>
              </div>
            )}
            {(tool === "node" || tool === "table" || tool === "hatch" || tool === "sticky" || tool === "datestamp") && (
              <div className="options-bar">
                {tool === "node" && (
                  <>
                    <span className="options-label">形状</span>
                    {SHAPES.map((s) => (
                      <button key={s.id} className={`chip ${nodeShape === s.id ? "on" : ""}`} onClick={() => setNodeShape(s.id as ShapeType)}>
                        {s.label}
                      </button>
                    ))}
                    <span className="hint">キャンバスをクリックで配置</span>
                  </>
                )}
                {tool === "table" && (
                  <>
                    <span className="options-label">行</span>
                    <input type="number" min={1} max={12} value={tableRows} onChange={(e) => setTableRows(Math.max(1, Math.min(12, Number(e.target.value) || 1)))} className="options-num" />
                    <span className="options-label">列</span>
                    <input type="number" min={1} max={8} value={tableCols} onChange={(e) => setTableCols(Math.max(1, Math.min(8, Number(e.target.value) || 1)))} className="options-num" />
                    <span className="hint">キャンバスをクリックで配置</span>
                  </>
                )}
                {tool === "sticky" && (
                  <>
                    <span className="options-label">形状</span>
                    {STICKY_SHAPES.map((sh) => (
                      <button key={sh.id} className={`chip ${stickyShapeOpt === sh.id ? "on" : ""}`} onClick={() => setStickyShapeOpt(sh.id)}>
                        {sh.label}
                      </button>
                    ))}
                    <span className="options-label">色</span>
                    {(Object.entries(STICKY_PRESETS) as [StickyColorId, (typeof STICKY_PRESETS)[StickyColorId]][]).map(([id, preset]) => (
                      <button key={id} className={`chip ${stickyColorOpt === id ? "on" : ""}`} onClick={() => setStickyColorOpt(id)}>
                        <span className="swatch" style={{ background: preset.bg, borderColor: preset.border }} />
                        {preset.label}
                      </button>
                    ))}
                    <span className="hint">ドラッグ／クリックで配置</span>
                  </>
                )}
                {tool === "datestamp" && (
                  <>
                    <span className="options-label">枠</span>
                    {STAMP_SHAPES.map((sh) => (
                      <button key={sh.id} className={`chip ${stampShapeOpt === sh.id ? "on" : ""}`} onClick={() => setStampShapeOpt(sh.id)}>
                        {sh.label}
                      </button>
                    ))}
                    <span className="options-label">形式</span>
                    {DATE_FORMATS.map((fmt) => (
                      <button key={fmt.id} className={`chip ${dateFormatOpt === fmt.id ? "on" : ""}`} onClick={() => setDateFormatOpt(fmt.id)}>
                        {fmt.label}
                      </button>
                    ))}
                    <span className="hint">ドラッグ／クリックで配置（自動更新）</span>
                  </>
                )}
                {tool === "hatch" && (
                  <>
                    <span className="options-label">パターン</span>
                    {(
                      [
                        ["diag", "斜線"],
                        ["cross", "クロス"],
                        ["dots", "ドット"],
                        ["horizontal", "横線"],
                        ["vertical", "縦線"],
                      ] as [HatchPattern, string][]
                    ).map(([id, label]) => (
                      <button key={id} className={`chip ${hatchOpt === id ? "on" : ""}`} onClick={() => setHatchOpt(id)}>
                        {label}
                      </button>
                    ))}
                    <span className="hint">ドラッグで範囲を指定</span>
                  </>
                )}
              </div>
            )}
          </div>

          <aside className="right-panel">
            <div className="panel-tabs" role="tablist">
              <button className={rightTab === "props" ? "on" : ""} onClick={() => setRightTab("props")}>
                プロパティ
              </button>
              <button className={rightTab === "layers" ? "on" : ""} onClick={() => setRightTab("layers")}>
                レイヤー
              </button>
              <button className={rightTab === "stamps" ? "on" : ""} onClick={() => setRightTab("stamps")}>
                スタンプ
              </button>
              <button className={rightTab === "presets" ? "on" : ""} onClick={() => setRightTab("presets")}>
                略図
              </button>
            </div>
            <div className="panel-body">
              {rightTab === "props" && (
                <PropertyPanel doc={doc} selRefs={selRefs} cellSel={cellSel} setCellSel={setCellSel} today={today} cb={panelCb} />
              )}
              {rightTab === "layers" && (
                <LayerPanel doc={doc} activeLayerId={activeLayerId} onSetActive={setActiveLayerId} onChangeLayers={changeLayers} showToast={showToast} />
              )}
              {rightTab === "stamps" && (
                <StampPalette stampsAll={stampsAll} extraCount={extraStamps.length} favs={favs} recents={recents} badgeMode={!!badgeNodeId} onPlace={placeStampItem} onToggleFav={toggleFav} onImportPack={importPackFile} sync={{ busy: syncBusy, message: syncMessage, error: syncError, meta: syncMeta, url: syncUrl, onUrlChange: changeSyncUrl, onSync: () => void syncStamps(), onClear: () => void clearSync() }} />
              )}
              {rightTab === "presets" && <PresetPalette onPick={insertPreset} />}
            </div>
          </aside>

          <div className="status-bar pc-only">
            <span>ズーム {Math.round(view.scale * 100)}%</span>
            <span>
              座標 X:{Math.round(cursorWorld.x)} Y:{Math.round(cursorWorld.y)}
            </span>
            <span>選択 {selRefs.length}件</span>
            <span>レイヤー: {activeLayer?.name || "-"}</span>
            <span>ツール: {TOOLS.find((t) => t.id === tool)?.label}</span>
            <span>{saved ? "保存済み" : "保存中…"}</span>
            <span className="status-right">Tab=子ノード / Enter=兄弟ノード / Delete=削除 / Ctrl+C・V・D</span>
          </div>
        </div>
      )}

      {mainTab === "flow" && selRefs.length > 0 && tool === "select" && !rewire && (
        <div className="quick-bar sp-only">
          {selectedNode && (
            <>
              <button className="connect-btn" onClick={() => startConnect(selectedNode.id)}>
                🔗つなぐ
              </button>
              <button onClick={() => panelCb.onAddNext(selectedNode.id)}>＋次工程</button>
              <button onClick={() => panelCb.onAddChild(selectedNode.id)}>＋子枝</button>
              <button onClick={() => panelCb.onAddSibling(selectedNode.id)}>＋兄弟枝</button>
              <button onClick={() => panelCb.onAddBranch(selectedNode.id)}>＋分岐</button>
            </>
          )}
          {selectedEdge && (
            <>
              <span className="quick-label">
                {nodeLabel(doc.nodes.find((n) => n.id === selectedEdge.from))} → {nodeLabel(doc.nodes.find((n) => n.id === selectedEdge.to))}
              </span>
              <button onClick={() => patchEdge(selectedEdge.id, { label: "はい" }, true)}>はい</button>
              <button onClick={() => patchEdge(selectedEdge.id, { label: "いいえ" }, true)}>いいえ</button>
              <button onClick={() => startRewire(selectedEdge.id, "from")}>元をつなぎ替え</button>
              <button onClick={() => startRewire(selectedEdge.id, "to")}>先をつなぎ替え</button>
              <button className="danger" data-testid="btn-delete-edge-sp" onClick={() => removeEdge(selectedEdge.id)}>
                線を外す
              </button>
            </>
          )}
          {(selectedElement || selectedStamp || selRefs.length > 1) && <span className="quick-label">{selRefs.length > 1 ? `${selRefs.length}個を選択中` : selectedElement ? "図形を選択中" : selectedStamp?.name}</span>}
          <button onClick={() => setSheet("props")}>編集</button>
          <button onClick={duplicateSelection}>複製</button>
          <button className="danger" onClick={deleteSelection}>
            削除
          </button>
        </div>
      )}

      <nav className="tabbar sp-only">
        <button className={mainTab === "flow" ? "on" : ""} onClick={() => setMainTab("flow")}>
          図
        </button>
        <button className={mainTab === "schedule" ? "on" : ""} onClick={() => openScheduleTab()}>
          工程表{(doc.tasks || []).some((t) => isDelayed(t, today)) ? `（遅延${(doc.tasks || []).filter((t) => isDelayed(t, today)).length}）` : ""}
        </button>
        <button
          onClick={() => {
            setMainTab("flow");
            switchTool("stamp");
          }}
        >
          スタンプ
        </button>
        <button onClick={() => setSheet("share")}>共有</button>
      </nav>

      {taskSheetId && (doc.tasks || []).find((t) => t.id === taskSheetId) && (
        <TaskSheet
          doc={doc}
          task={(doc.tasks || []).find((t) => t.id === taskSheetId)!}
          today={today}
          onChange={(next, opts) => applyScheduleDoc(next, opts)}
          onClose={() => {
            const id = taskSheetId;
            setTaskSheetId(null);
            if (id) {
              const proposals = computeShifts(doc.tasks || [], id);
              if (proposals.length) setCascade(proposals);
            }
          }}
          onOpenFlow={openNodeFromSchedule}
          showToast={showToast}
        />
      )}

      {cascade && (
        <div className="sheet-backdrop" onClick={() => setCascade(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <strong>後工程もずらしますか？</strong>
              <button onClick={() => setCascade(null)}>しない</button>
            </div>
            <p className="hint">前工程の変更で、以下の後工程が前工程の終了より前に始まっています。開始日をずらして整合させますか？</p>
            <div className="cascade-list">
              {cascade.map((p) => (
                <div key={p.taskId} className="cascade-row">
                  <strong>{p.name}</strong>
                  <span>
                    {shortDate(p.oldStart)}〜{shortDate(p.oldEnd)} → {shortDate(p.newStart)}〜{shortDate(p.newEnd)}
                  </span>
                </div>
              ))}
            </div>
            <div className="row-btns">
              <button
                className="btn on-green"
                onClick={() => {
                  applyDoc({ ...doc, tasks: applyShifts(doc.tasks || [], cascade) }, true);
                  setCascade(null);
                  showToast("後工程をずらしました");
                }}
              >
                ずらす
              </button>
              <button className="btn" onClick={() => setCascade(null)}>
                そのまま
              </button>
            </div>
          </div>
        </div>
      )}

      {previewKind && (
        <div className="sheet-backdrop" onClick={() => setPreviewKind(null)}>
          <div className="sheet sheet-tall" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <strong>{previewKind === "network" ? "ネットワーク図 A4横プレビュー" : previewKind === "scheduleWeek" ? "今週の工程 A4横プレビュー" : "工程表 A4横プレビュー"}</strong>
              <button onClick={() => setPreviewKind(null)}>閉じる</button>
            </div>
            <div
              className="export-preview"
              dangerouslySetInnerHTML={{
                __html: previewKind === "network" ? buildNetworkSvg(doc) : buildScheduleSvg(doc, { weekOnly: previewKind === "scheduleWeek" }),
              }}
            />
            <div className="row-btns">
              <button
                className="btn"
                onClick={() => {
                  const svg = previewKind === "network" ? buildNetworkSvg(doc) : buildScheduleSvg(doc, { weekOnly: previewKind === "scheduleWeek" });
                  const name = previewKind === "network" ? "ネットワーク図" : previewKind === "scheduleWeek" ? "今週の工程" : "工程表";
                  exportSvgPng(svg, `${doc.title}_${name}.png`);
                }}
              >
                PNGを保存
              </button>
              <button
                className="btn"
                onClick={() => {
                  const svg = previewKind === "network" ? buildNetworkSvg(doc) : buildScheduleSvg(doc, { weekOnly: previewKind === "scheduleWeek" });
                  const name = previewKind === "network" ? "ネットワーク図" : previewKind === "scheduleWeek" ? "今週の工程" : "工程表";
                  downloadFile(`${doc.title}_${name}.svg`, new Blob([svg], { type: "image/svg+xml" }));
                }}
              >
                SVGを保存
              </button>
            </div>
          </div>
        </div>
      )}

      {sheet === "props" && (
        <div className="sheet-backdrop" onClick={() => setSheet(null)}>
          <div className="sheet sheet-tall" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <strong>プロパティ</strong>
              <button onClick={() => setSheet(null)}>閉じる</button>
            </div>
            <PropertyPanel doc={doc} selRefs={selRefs} cellSel={cellSel} setCellSel={setCellSel} today={today} cb={panelCb} />
          </div>
        </div>
      )}

      {sheet === "layers" && (
        <div className="sheet-backdrop" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <strong>レイヤー</strong>
              <button onClick={() => setSheet(null)}>閉じる</button>
            </div>
            <LayerPanel doc={doc} activeLayerId={activeLayerId} onSetActive={setActiveLayerId} onChangeLayers={changeLayers} showToast={showToast} />
          </div>
        </div>
      )}

      {sheet === "stamps" && (
        <div className="sheet-backdrop" onClick={() => { setSheet(null); setBadgeNodeId(null); }}>
          <div className="sheet sheet-tall" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <strong>{badgeNodeId ? "バッジにするスタンプ" : "スタンプ"}</strong>
              <button onClick={() => { setSheet(null); setBadgeNodeId(null); }}>閉じる</button>
            </div>
            <StampPalette stampsAll={stampsAll} extraCount={extraStamps.length} favs={favs} recents={recents} badgeMode={!!badgeNodeId} onPlace={placeStampItem} onToggleFav={toggleFav} onImportPack={importPackFile} sync={{ busy: syncBusy, message: syncMessage, error: syncError, meta: syncMeta, url: syncUrl, onUrlChange: changeSyncUrl, onSync: () => void syncStamps(), onClear: () => void clearSync() }} />
          </div>
        </div>
      )}

      {sheet === "presets" && (
        <div className="sheet-backdrop" onClick={() => setSheet(null)}>
          <div className="sheet sheet-tall" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <strong>略図プリセット</strong>
              <button onClick={() => setSheet(null)}>閉じる</button>
            </div>
            <PresetPalette onPick={insertPreset} />
          </div>
        </div>
      )}

      {sheet === "share" && (
        <div className="sheet-backdrop" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <strong>共有・出力</strong>
              <button onClick={() => setSheet(null)}>閉じる</button>
            </div>
            {renderShareContent()}
          </div>
        </div>
      )}

      {pdfOpen && (
        <div className="sheet-backdrop" onClick={() => setPdfOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="PDF出力">
            <div className="sheet-head">
              <strong>PDF出力</strong>
              <button onClick={() => setPdfOpen(false)}>閉じる</button>
            </div>
            <p className="hint">
              用紙: {paper.size === "free" ? "自由サイズ" : paper.size.toUpperCase()}・{paper.orient === "landscape" ? "横" : "縦"}
              {paper.showFrame ? "（枠・タイトル付き）" : ""}。用紙の変更はプロパティ（未選択時）からできます。
            </p>
            <label className="pred-item" style={{ marginBottom: 10 }}>
              <input type="checkbox" checked={pdfIncludeSchedule} disabled={!(doc.tasks || []).length} onChange={(e) => setPdfIncludeSchedule(e.target.checked)} />
              <span>工程表・ネットワーク図のページを含める</span>
              <small>{(doc.tasks || []).length ? `工程${(doc.tasks || []).length}件` : "工程がありません"}</small>
            </label>
            <div className="row-btns">
              <button className="btn on-green" data-testid="btn-pdf-run" disabled={pdfBusy} onClick={runPdfExport}>
                {pdfBusy ? "出力中…" : "PDFを出力"}
              </button>
              <button className="btn" onClick={() => setPdfOpen(false)}>
                キャンセル
              </button>
            </div>
          </div>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) importJsonFile(f);
          e.target.value = "";
        }}
      />
      {renderImportReport()}
      {testResult && (
        <div id="test-result" className="test-result">
          {testResult}
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
