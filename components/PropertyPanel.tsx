"use client";
import React, { useEffect, useRef } from "react";
import {
  COLOR_PRESETS,
  SHAPES,
  type DrawEl,
  type FlowDoc,
  type FlowEdge,
  type FlowNode,
  type HatchPattern,
  type Layer,
  type PaperSetting,
  type ScheduleTask,
  type ShapeType,
  type StampEl,
  type TextAlign9,
} from "@/lib/types";
import { alignElements, dimensionText, type AlignMode } from "@/lib/geometry";
import { addDays, isDelayed, taskDuration, taskForNode } from "@/lib/schedule";
import { evaluateTableCell, normalizeCells } from "@/lib/table";
import {
  EDGE_LABEL_PRESETS,
  SIDE_OPTIONS,
  itemAabb,
  itemLayerId,
  itemRawBounds,
  itemRotation,
  moveItemBy,
  type ItemRef,
} from "./editorOps";

export interface PanelCallbacks {
  patchNode: (id: string, patch: Partial<FlowNode>, pushUndo?: boolean) => void;
  patchElement: (id: string, patch: Partial<DrawEl>, pushUndo?: boolean) => void;
  patchStamp: (id: string, patch: Partial<StampEl>, pushUndo?: boolean) => void;
  patchEdge: (id: string, patch: Partial<FlowEdge>, pushUndo?: boolean) => void;
  patchPaper: (paper: PaperSetting) => void;
  setItemsLayer: (refs: ItemRef[], layerId: string) => void;
  moveItemsTo: (moves: Map<string, { x: number; y: number }>) => void;
  resizeItem: (ref: ItemRef, bounds: { x: number; y: number; w: number; h: number }) => void;
  rotateItem: (ref: ItemRef, deg: number) => void;
  zOrder: (refs: ItemRef[], dir: 1 | -1) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onPaste: () => void;
  pushUndoSnapshot: () => void;
  // ノード用
  onAddNext: (id: string) => void;
  onAddChild: (id: string) => void;
  onAddSibling: (id: string) => void;
  onAddBranch: (id: string) => void;
  onStartConnect: (fromId?: string) => void;
  onBadgeStamp: (nodeId: string) => void;
  onSelectEdge: (edgeId: string) => void;
  // 工程連動
  onAddTask: (nodeId: string) => void;
  onPatchTask: (taskId: string, patch: Partial<ScheduleTask>) => void;
  onFocusTask: (taskId: string, sub: "bar" | "network") => void;
  onEditTask: (taskId: string) => void;
  // エッジ用
  onRewire: (edgeId: string, end: "from" | "to") => void;
  onReverseEdge: (edgeId: string) => void;
  onRemoveEdge: (edgeId: string) => void;
  // その他
  onAutoLayout: () => void;
  onFitView: () => void;
  onOpenStamps: () => void;
  onOpenPresets: () => void;
  onOpenShare: () => void;
  focusTextToken: number;
}

const ALIGN9: TextAlign9[] = ["tl", "tc", "tr", "ml", "mc", "mr", "bl", "bc", "br"];
const ALIGN9_LABEL: Record<TextAlign9, string> = {
  tl: "左上",
  tc: "中上",
  tr: "右上",
  ml: "左中",
  mc: "中央",
  mr: "右中",
  bl: "左下",
  bc: "中下",
  br: "右下",
};

function Align9Grid(props: { value: TextAlign9; onChange: (v: TextAlign9) => void }) {
  return (
    <div className="align9" role="group" aria-label="文字の整列">
      {ALIGN9.map((a) => (
        <button key={a} className={props.value === a ? "on" : ""} title={ALIGN9_LABEL[a]} aria-label={ALIGN9_LABEL[a]} onClick={() => props.onChange(a)}>
          <span className={`align9-dot pos-${a}`} />
        </button>
      ))}
    </div>
  );
}

function NumField(props: { label: string; value: number; min?: number; max?: number; step?: number; onChange: (v: number) => void; onFocus?: () => void }) {
  return (
    <label className="num-field">
      <span>{props.label}</span>
      <input
        type="number"
        value={Math.round(props.value * 10) / 10}
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        onFocus={props.onFocus}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) props.onChange(v);
        }}
      />
    </label>
  );
}

const STROKE_COLORS = ["#0f172a", "#dc2626", "#2563eb", "#059669", "#b45309", "#6d28d9", "#64748b", "#ffffff"];

function ColorRow(props: { label: string; value: string; allowNone?: boolean; onChange: (v: string | null) => void; onFocus?: () => void }) {
  return (
    <div>
      <label className="field-label">{props.label}</label>
      <div className="color-row">
        {props.allowNone && (
          <button className={`color-chip none ${!props.value ? "on" : ""}`} onClick={() => props.onChange(null)} title="なし">
            なし
          </button>
        )}
        {STROKE_COLORS.map((c) => (
          <button
            key={c}
            className={`color-chip ${props.value.toLowerCase() === c ? "on" : ""}`}
            style={{ background: c }}
            aria-label={c}
            onClick={() => props.onChange(c)}
          />
        ))}
        <label className="color-picker">
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(props.value) ? props.value : "#0f172a"}
            onFocus={props.onFocus}
            onChange={(e) => props.onChange(e.target.value)}
          />
          <span>色を選ぶ</span>
        </label>
      </div>
    </div>
  );
}

function LayerSelect(props: { doc: FlowDoc; value: string; onChange: (id: string) => void }) {
  return (
    <div>
      <label className="field-label">レイヤー</label>
      <select className="text-input" value={props.value} onChange={(e) => props.onChange(e.target.value)}>
        {(props.doc.layers || []).map((l: Layer) => (
          <option key={l.id} value={l.id}>
            {l.name}
            {l.visible ? "" : "（非表示）"}
            {l.locked ? "（ロック中）" : ""}
          </option>
        ))}
      </select>
    </div>
  );
}

function RotationField(props: { value: number; onChange: (v: number) => void; onFocus?: () => void }) {
  return (
    <div>
      <label className="field-label">回転 {Math.round(props.value)}°</label>
      <div className="row-btns" style={{ alignItems: "center" }}>
        <input type="range" min={0} max={359} value={Math.round(props.value)} onChange={(e) => props.onChange(Number(e.target.value))} className="range" style={{ flex: 1 }} />
        <NumField label="角度" value={props.value} min={0} max={359} onChange={props.onChange} onFocus={props.onFocus} />
      </div>
      <div className="chip-grid">
        {[0, 45, 90, 180, 270].map((d) => (
          <button key={d} className="chip" onClick={() => props.onChange(d)}>
            {d}°
          </button>
        ))}
      </div>
    </div>
  );
}

function BoundsFields(props: {
  doc: FlowDoc;
  itemRef: ItemRef;
  cb: PanelCallbacks;
}) {
  const b = itemRawBounds(props.doc, props.itemRef);
  if (!b) return null;
  const set = (patch: Partial<{ x: number; y: number; w: number; h: number }>) => {
    props.cb.resizeItem(props.itemRef, { ...b, ...patch });
  };
  return (
    <div>
      <label className="field-label">位置・サイズ</label>
      <div className="num-grid">
        <NumField label="X" value={b.x} onChange={(v) => set({ x: v })} onFocus={props.cb.pushUndoSnapshot} />
        <NumField label="Y" value={b.y} onChange={(v) => set({ y: v })} onFocus={props.cb.pushUndoSnapshot} />
        <NumField label="幅" value={b.w} min={4} onChange={(v) => set({ w: v })} onFocus={props.cb.pushUndoSnapshot} />
        <NumField label="高さ" value={b.h} min={4} onChange={(v) => set({ h: v })} onFocus={props.cb.pushUndoSnapshot} />
      </div>
    </div>
  );
}

const KIND_LABEL: Record<string, string> = {
  rect: "矩形",
  circle: "楕円",
  polygon: "多角形",
  line: "直線",
  arrow: "矢印",
  polyline: "折れ線",
  pen: "フリーペン",
  text: "テキスト",
  table: "表",
  dimension: "寸法線",
  leader: "引出線",
  hatch: "ハッチング",
  cloud: "雲マーク",
};

export default function PropertyPanel(props: {
  doc: FlowDoc;
  selRefs: ItemRef[];
  cellSel: { r: number; c: number } | null;
  setCellSel: (v: { r: number; c: number } | null) => void;
  today: string;
  cb: PanelCallbacks;
}) {
  const { doc, selRefs, cb } = props;
  const textRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);

  useEffect(() => {
    if (props.cb.focusTextToken > 0) {
      textRef.current?.focus();
      textRef.current?.select?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.cb.focusTextToken]);

  const nodeLabel = (n: FlowNode | undefined | null) => (n ? n.text.split("\n")[0] || "（無題）" : "（不明）");

  // ---- 複数選択 ----
  if (selRefs.length > 1) {
    const items = selRefs
      .filter((r) => r.kind !== "edge")
      .map((r) => {
        const b = itemAabb(doc, r);
        return b ? { id: `${r.kind}:${r.id}`, ref: r, ...b } : null;
      })
      .filter(Boolean) as { id: string; ref: ItemRef; x: number; y: number; w: number; h: number }[];
    const doAlign = (mode: AlignMode) => {
      const result = alignElements(
        items.map((i) => ({ id: i.id, x: i.x, y: i.y, w: i.w, h: i.h })),
        mode
      );
      const moves = new Map<string, { x: number; y: number }>();
      for (const it of items) {
        const t = result.get(it.id);
        if (t) moves.set(it.id, { x: t.x - it.x, y: t.y - it.y });
      }
      cb.moveItemsTo(moves);
    };
    return (
      <div>
        <h3>{selRefs.length}個を選択中</h3>
        <label className="field-label">整列</label>
        <div className="chip-grid">
          <button className="chip" onClick={() => doAlign("left")}>左揃え</button>
          <button className="chip" onClick={() => doAlign("center")}>左右中央</button>
          <button className="chip" onClick={() => doAlign("right")}>右揃え</button>
          <button className="chip" onClick={() => doAlign("top")}>上揃え</button>
          <button className="chip" onClick={() => doAlign("middle")}>上下中央</button>
          <button className="chip" onClick={() => doAlign("bottom")}>下揃え</button>
          <button className="chip" onClick={() => doAlign("distH")} disabled={items.length < 3}>横に等間隔</button>
          <button className="chip" onClick={() => doAlign("distV")} disabled={items.length < 3}>縦に等間隔</button>
        </div>
        <LayerSelect doc={doc} value={itemLayerId(doc, selRefs[0])} onChange={(id) => cb.setItemsLayer(selRefs, id)} />
        <label className="field-label">重なり順</label>
        <div className="row-btns">
          <button className="btn" onClick={() => cb.zOrder(selRefs, 1)}>前面へ</button>
          <button className="btn" onClick={() => cb.zOrder(selRefs, -1)}>背面へ</button>
        </div>
        <div className="row-btns" style={{ marginTop: 12 }}>
          <button className="btn" onClick={cb.onCopy}>コピー</button>
          <button className="btn" onClick={cb.onDuplicate}>複製</button>
          <button className="btn danger" onClick={cb.onDelete}>削除</button>
        </div>
      </div>
    );
  }

  // ---- 未選択: 図の情報・用紙 ----
  if (selRefs.length === 0) {
    const paper = doc.paper || { size: "a4" as const, orient: "portrait" as const, showFrame: false };
    return (
      <div>
        <h3>{doc.title}</h3>
        <p className="hint">
          ノード {doc.nodes.length}・線 {doc.edges.length}・図形 {(doc.elements || []).length}・スタンプ {doc.stamps.length}・工程 {(doc.tasks || []).length}
        </p>
        <div className="row-btns">
          <button className="btn" onClick={() => cb.onStartConnect()}>🔗 つなぐ</button>
          <button className="btn" onClick={cb.onOpenStamps}>スタンプ</button>
          <button className="btn" onClick={cb.onOpenPresets}>略図プリセット</button>
          <button className="btn" onClick={cb.onAutoLayout}>自動整列</button>
          <button className="btn" onClick={cb.onFitView}>全体表示</button>
          <button className="btn" onClick={cb.onOpenShare}>共有・出力</button>
        </div>
        <label className="field-label">用紙設定</label>
        <div className="chip-grid">
          {(
            [
              ["a4", "A4"],
              ["a3", "A3"],
              ["free", "自由"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} className={`chip ${paper.size === id ? "on" : ""}`} onClick={() => cb.patchPaper({ ...paper, size: id })}>
              {label}
            </button>
          ))}
        </div>
        <div className="chip-grid" style={{ marginTop: 6 }}>
          <button className={`chip ${paper.orient === "portrait" ? "on" : ""}`} onClick={() => cb.patchPaper({ ...paper, orient: "portrait" })}>縦</button>
          <button className={`chip ${paper.orient === "landscape" ? "on" : ""}`} onClick={() => cb.patchPaper({ ...paper, orient: "landscape" })}>横</button>
          <button className={`chip ${paper.showFrame ? "on" : ""}`} onClick={() => cb.patchPaper({ ...paper, showFrame: !paper.showFrame })}>
            用紙枠 {paper.showFrame ? "表示中" : "非表示"}
          </button>
        </div>
        <label className="field-label">操作のヒント</label>
        <p className="hint">
          左のツールで描画、選択ツールでドラッグ移動・四隅でリサイズ・上の丸で回転。Shift+クリックや範囲ドラッグで複数選択。
          ノード選択中に Tab=子ノード追加、Enter=兄弟ノード追加、Delete=削除。接続ツールで元→先の順にクリック（ドラッグでも可）。
          コネクタ選択時は両端の丸をドラッグでつなぎ替えできます。
        </p>
      </div>
    );
  }

  const ref = selRefs[0];

  // ---- エッジ ----
  if (ref.kind === "edge") {
    const e = doc.edges.find((x) => x.id === ref.id);
    if (!e) return null;
    const fromNode = doc.nodes.find((n) => n.id === e.from);
    const toNode = doc.nodes.find((n) => n.id === e.to);
    return (
      <div>
        <h3>線の編集</h3>
        <p className="edge-route">
          <strong>{nodeLabel(fromNode)}</strong> → <strong>{nodeLabel(toNode)}</strong>
        </p>
        <label className="field-label">ラベル</label>
        <div className="chip-grid">
          <button className={`chip ${e.label === "" ? "on" : ""}`} onClick={() => cb.patchEdge(e.id, { label: "" }, true)}>ラベルなし</button>
          {EDGE_LABEL_PRESETS.map((lp) => (
            <button key={lp} className={`chip ${e.label === lp ? "on" : ""}`} onClick={() => cb.patchEdge(e.id, { label: lp }, true)}>
              {lp}
            </button>
          ))}
        </div>
        <input
          className="text-input"
          style={{ marginTop: 8 }}
          value={e.label}
          placeholder="自由入力（例: 対策後、再確認）"
          onFocus={cb.pushUndoSnapshot}
          onChange={(ev) => cb.patchEdge(e.id, { label: ev.target.value })}
        />
        <label className="field-label">線の形</label>
        <div className="row-btns">
          {(["elbow", "curve", "straight"] as const).map((st) => (
            <button key={st} className={`btn ${e.style === st ? "on-green" : ""}`} onClick={() => cb.patchEdge(e.id, { style: st }, true)}>
              {st === "elbow" ? "直角" : st === "curve" ? "曲線" : "直線"}
            </button>
          ))}
        </div>
        <label className="field-label">元の接続辺（{nodeLabel(fromNode)}）</label>
        <div className="chip-grid">
          {SIDE_OPTIONS.map((o) => (
            <button key={o.id} className={`chip ${(e.fromSide ?? "auto") === o.id ? "on" : ""}`} onClick={() => cb.patchEdge(e.id, { fromSide: o.id }, true)}>
              {o.label}
            </button>
          ))}
        </div>
        <label className="field-label">先の接続辺（{nodeLabel(toNode)}）</label>
        <div className="chip-grid">
          {SIDE_OPTIONS.map((o) => (
            <button key={o.id} className={`chip ${(e.toSide ?? "auto") === o.id ? "on" : ""}`} onClick={() => cb.patchEdge(e.id, { toSide: o.id }, true)}>
              {o.label}
            </button>
          ))}
        </div>
        <label className="field-label">つなぎ替え・方向</label>
        <div className="row-btns">
          <button className="btn" onClick={() => cb.onRewire(e.id, "from")}>元をつなぎ替え</button>
          <button className="btn" onClick={() => cb.onRewire(e.id, "to")}>先をつなぎ替え</button>
          <button className="btn" onClick={() => cb.onReverseEdge(e.id)}>方向反転</button>
        </div>
        <p className="hint">キャンバス上で線の両端の丸（●）をドラッグすると、近くのノードの辺へ吸着してつなぎ替えられます。吸着しない場所で離すと元の接続に戻ります。</p>
        <div className="row-btns">
          <button className="btn danger" data-testid="btn-delete-edge" onClick={() => cb.onRemoveEdge(e.id)}>
            線を外す（ノードは残ります）
          </button>
        </div>
      </div>
    );
  }

  // ---- ノード ----
  if (ref.kind === "node") {
    const n = doc.nodes.find((x) => x.id === ref.id);
    if (!n) return null;
    const outEdges = doc.edges.filter((e) => e.from === n.id);
    const inEdges = doc.edges.filter((e) => e.to === n.id);
    const lt = taskForNode(doc.tasks || [], n.id);
    return (
      <div>
        <h3>ノード編集</h3>
        <div className="row-btns" style={{ marginBottom: 4 }}>
          <button className="btn" onClick={() => cb.onStartConnect(n.id)}>🔗 つなぐ</button>
          <button className="btn" onClick={() => cb.onAddNext(n.id)}>＋次工程</button>
          <button className="btn" onClick={() => cb.onAddChild(n.id)}>＋子枝</button>
          <button className="btn" onClick={() => cb.onAddSibling(n.id)}>＋兄弟枝</button>
          <button className="btn" onClick={() => cb.onAddBranch(n.id)}>＋分岐</button>
        </div>
        <label className="field-label">テキスト（Tabで子ノード追加）</label>
        <textarea
          ref={textRef as React.RefObject<HTMLTextAreaElement>}
          className="text-input"
          rows={3}
          value={n.text}
          onFocus={cb.pushUndoSnapshot}
          onChange={(e) => cb.patchNode(n.id, { text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Tab") {
              e.preventDefault();
              cb.onAddChild(n.id);
            }
          }}
        />
        {n.shape === "card2" && (
          <>
            <label className="field-label">2段目（補足）</label>
            <input className="text-input" value={n.subText || ""} onFocus={cb.pushUndoSnapshot} onChange={(e) => cb.patchNode(n.id, { subText: e.target.value })} placeholder="担当・期限など" />
          </>
        )}
        <label className="field-label">文字サイズ {n.fontSize || 19}</label>
        <input type="range" min={11} max={36} value={n.fontSize || 19} onChange={(e) => cb.patchNode(n.id, { fontSize: Number(e.target.value) })} className="range" />
        <label className="field-label">文字の整列（9方向）</label>
        <Align9Grid value={n.textAlign || "mc"} onChange={(v) => cb.patchNode(n.id, { textAlign: v }, true)} />
        <label className="field-label">形状</label>
        <div className="chip-grid">
          {SHAPES.map((s) => (
            <button key={s.id} className={`chip ${n.shape === s.id ? "on" : ""}`} onClick={() => cb.patchNode(n.id, { shape: s.id as ShapeType }, true)}>
              {s.label}
            </button>
          ))}
        </div>
        <label className="field-label">配色</label>
        <div className="chip-grid">
          {Object.entries(COLOR_PRESETS).map(([id, p]) => (
            <button key={id} className={`chip ${n.preset === id ? "on" : ""}`} onClick={() => cb.patchNode(n.id, { preset: id }, true)}>
              <span className="swatch" style={{ background: p.fill, borderColor: p.stroke }} />
              {p.label}
            </button>
          ))}
        </div>
        <label className="field-label">塗り不透明度 {n.fillOpacity}%</label>
        <input type="range" min={0} max={100} value={n.fillOpacity} onChange={(e) => cb.patchNode(n.id, { fillOpacity: Number(e.target.value) })} className="range" />
        <BoundsFields doc={doc} itemRef={ref} cb={cb} />
        <RotationField value={itemRotation(doc, ref)} onChange={(v) => cb.rotateItem(ref, v)} onFocus={cb.pushUndoSnapshot} />
        <LayerSelect doc={doc} value={itemLayerId(doc, ref)} onChange={(id) => cb.setItemsLayer([ref], id)} />
        <label className="field-label">OK / NG バッジ</label>
        <div className="row-btns">
          <button className={`btn ${n.okng === "ok" ? "on-green" : ""}`} onClick={() => cb.patchNode(n.id, { okng: n.okng === "ok" ? null : "ok" }, true)}>○ OK</button>
          <button className={`btn ${n.okng === "ng" ? "on-red" : ""}`} onClick={() => cb.patchNode(n.id, { okng: n.okng === "ng" ? null : "ng" }, true)}>× NG</button>
          <button className="btn" onClick={() => cb.onBadgeStamp(n.id)}>スタンプ添付</button>
        </div>
        <label className="field-label">期間（工程表と連動）</label>
        {!lt ? (
          <div className="row-btns">
            <button className="btn" onClick={() => cb.onAddTask(n.id)}>期間を設定する</button>
            <span className="hint">工程表にバーとして現れます</span>
          </div>
        ) : (
          <div>
            <div className="date-row">
              <div>
                <label className="field-label">開始日</label>
                <input type="date" className="text-input" value={lt.start} onChange={(e) => { if (e.target.value) cb.onPatchTask(lt.id, { start: e.target.value, end: addDays(e.target.value, taskDuration(lt) - 1) }); }} />
              </div>
              <div>
                <label className="field-label">終了日</label>
                <input type="date" className="text-input" value={lt.end} onChange={(e) => { if (e.target.value) cb.onPatchTask(lt.id, { end: e.target.value }); }} />
              </div>
            </div>
            <label className="field-label">進捗 {lt.progress}%{isDelayed(lt, props.today) ? "（遅れています）" : ""}</label>
            <input type="range" min={0} max={100} step={5} value={lt.progress} onChange={(e) => cb.onPatchTask(lt.id, { progress: Number(e.target.value) })} className="range" />
            <div className="row-btns">
              <button className="btn" onClick={() => cb.onFocusTask(lt.id, "bar")}>工程表で開く</button>
              <button className="btn" onClick={() => cb.onFocusTask(lt.id, "network")}>ネットワークで開く</button>
              <button className="btn" onClick={() => cb.onEditTask(lt.id)}>工程を詳しく編集</button>
            </div>
          </div>
        )}
        <label className="field-label">このノードの線（{outEdges.length + inEdges.length}本）</label>
        {outEdges.length + inEdges.length === 0 && <p className="hint">線はまだありません。「つなぐ」で他のノードと結べます。</p>}
        <div className="edge-list">
          {outEdges.map((e) => (
            <button key={e.id} className="edge-row" onClick={() => cb.onSelectEdge(e.id)}>
              <span>→ {nodeLabel(doc.nodes.find((x) => x.id === e.to))}</span>
              {e.label && <small>{e.label}</small>}
            </button>
          ))}
          {inEdges.map((e) => (
            <button key={e.id} className="edge-row" onClick={() => cb.onSelectEdge(e.id)}>
              <span>← {nodeLabel(doc.nodes.find((x) => x.id === e.from))}</span>
              {e.label && <small>{e.label}</small>}
            </button>
          ))}
        </div>
        <div className="row-btns" style={{ marginTop: 12 }}>
          <button className="btn" onClick={cb.onCopy}>コピー</button>
          <button className="btn" onClick={cb.onDuplicate}>複製</button>
          <button className="btn danger" onClick={cb.onDelete}>削除</button>
        </div>
      </div>
    );
  }

  // ---- スタンプ ----
  if (ref.kind === "stamp") {
    const s = doc.stamps.find((x) => x.id === ref.id);
    if (!s) return null;
    const host = s.badgeOf ? doc.nodes.find((n) => n.id === s.badgeOf) : null;
    return (
      <div>
        <h3>スタンプ</h3>
        <p className="hint">{s.name}{host ? `（${nodeLabel(host)} のバッジ）` : ""}</p>
        <label className="field-label">サイズ {Math.round(s.w)}</label>
        <input
          type="range"
          min={32}
          max={260}
          value={Math.round(s.w)}
          onChange={(e) => {
            const v = Number(e.target.value);
            cb.patchStamp(s.id, { w: v, h: v * (s.h / Math.max(1, s.w)) });
          }}
          className="range"
        />
        <BoundsFields doc={doc} itemRef={ref} cb={cb} />
        <RotationField value={itemRotation(doc, ref)} onChange={(v) => cb.rotateItem(ref, v)} onFocus={cb.pushUndoSnapshot} />
        <LayerSelect doc={doc} value={itemLayerId(doc, ref)} onChange={(id) => cb.setItemsLayer([ref], id)} />
        <div className="row-btns" style={{ marginTop: 12 }}>
          {s.badgeOf && (
            <button
              className="btn"
              onClick={() => cb.patchStamp(s.id, { badgeOf: null, x: host ? host.x + host.w + 20 : s.x, y: host ? host.y : s.y, w: 96, h: 96 }, true)}
            >
              バッジを外して単体配置
            </button>
          )}
          <button className="btn" onClick={() => cb.zOrder([ref], 1)}>前面へ</button>
          <button className="btn" onClick={() => cb.zOrder([ref], -1)}>背面へ</button>
          <button className="btn" onClick={cb.onDuplicate}>複製</button>
          <button className="btn danger" onClick={cb.onDelete}>削除</button>
        </div>
      </div>
    );
  }

  // ---- 描画要素 ----
  const el = (doc.elements || []).find((x) => x.id === ref.id);
  if (!el) return null;
  const patch = (p: Partial<DrawEl>, push = false) => cb.patchElement(el.id, p, push);
  return (
    <div>
      <h3>{KIND_LABEL[el.kind] || el.kind}</h3>
      {el.kind === "text" && (
        <>
          <label className="field-label">文字</label>
          <textarea
            ref={textRef as React.RefObject<HTMLTextAreaElement>}
            className="text-input"
            rows={3}
            value={el.text || ""}
            onFocus={cb.pushUndoSnapshot}
            onChange={(e) => patch({ text: e.target.value })}
          />
          <label className="field-label">フォントサイズ {el.fontSize || 20}</label>
          <input type="range" min={10} max={48} value={el.fontSize || 20} onChange={(e) => patch({ fontSize: Number(e.target.value) })} className="range" />
          <div className="row-btns">
            <button className={`btn ${el.fontBold ? "on-green" : ""}`} onClick={() => patch({ fontBold: !el.fontBold }, true)}>太字</button>
          </div>
          <label className="field-label">文字の整列</label>
          <Align9Grid value={el.textAlign || "tl"} onChange={(v) => patch({ textAlign: v }, true)} />
        </>
      )}
      {el.kind === "leader" && (
        <>
          <label className="field-label">文字</label>
          <input
            ref={textRef as React.RefObject<HTMLInputElement>}
            className="text-input"
            value={el.text || ""}
            onFocus={cb.pushUndoSnapshot}
            onChange={(e) => patch({ text: e.target.value })}
          />
          <label className="field-label">フォントサイズ {el.fontSize || 17}</label>
          <input type="range" min={10} max={36} value={el.fontSize || 17} onChange={(e) => patch({ fontSize: Number(e.target.value) })} className="range" />
        </>
      )}
      {el.kind === "dimension" && (
        <>
          <label className="field-label">寸法文字（空欄=自動値 {dimensionText({ ...el, dimText: "" })}）</label>
          <input
            ref={textRef as React.RefObject<HTMLInputElement>}
            className="text-input"
            value={el.dimText || ""}
            placeholder="例: 2,400 / L=1,500"
            onFocus={cb.pushUndoSnapshot}
            onChange={(e) => patch({ dimText: e.target.value })}
          />
          <label className="field-label">補助線の離れ（offset） {el.offset || 0}</label>
          <input type="range" min={-120} max={120} value={el.offset || 0} onChange={(e) => patch({ offset: Number(e.target.value) })} className="range" />
        </>
      )}
      {el.kind === "hatch" && (
        <>
          <label className="field-label">パターン</label>
          <div className="chip-grid">
            {(
              [
                ["diag", "斜線"],
                ["cross", "クロス"],
                ["dots", "ドット"],
                ["horizontal", "横線"],
                ["vertical", "縦線"],
              ] as [HatchPattern, string][]
            ).map(([id, label]) => (
              <button key={id} className={`chip ${(el.hatchPattern || "diag") === id ? "on" : ""}`} onClick={() => patch({ hatchPattern: id }, true)}>
                {label}
              </button>
            ))}
          </div>
          <label className="field-label">間隔 {el.hatchSpacing || 14}</label>
          <input type="range" min={6} max={40} value={el.hatchSpacing || 14} onChange={(e) => patch({ hatchSpacing: Number(e.target.value) })} className="range" />
        </>
      )}
      {el.kind === "table" && <TableEditor el={el} cellSel={props.cellSel} setCellSel={props.setCellSel} patch={patch} pushUndoSnapshot={cb.pushUndoSnapshot} textRef={textRef} />}
      {(el.kind === "line" || el.kind === "arrow" || el.kind === "polyline") && (
        <>
          <label className="field-label">矢印</label>
          <div className="row-btns">
            <button className={`btn ${el.arrowStart ? "on-green" : ""}`} onClick={() => patch({ arrowStart: !el.arrowStart }, true)}>始点に矢印</button>
            <button className={`btn ${el.arrowEnd ? "on-green" : ""}`} onClick={() => patch({ arrowEnd: !el.arrowEnd }, true)}>終点に矢印</button>
          </div>
        </>
      )}
      <ColorRow label="線色" value={el.color} onChange={(v) => v && patch({ color: v }, true)} onFocus={cb.pushUndoSnapshot} />
      {el.kind !== "line" && el.kind !== "arrow" && el.kind !== "polyline" && el.kind !== "pen" && el.kind !== "dimension" && el.kind !== "leader" && el.kind !== "hatch" && (
        <>
          <ColorRow label="塗り色" value={el.fillColor || ""} allowNone onChange={(v) => patch({ fillColor: v }, true)} onFocus={cb.pushUndoSnapshot} />
          {el.fillColor && (
            <>
              <label className="field-label">塗り不透明度 {el.fillOpacity}%</label>
              <input type="range" min={0} max={100} value={el.fillOpacity} onChange={(e) => patch({ fillOpacity: Number(e.target.value) })} className="range" />
            </>
          )}
        </>
      )}
      <label className="field-label">線幅 {el.strokeWidth}</label>
      <input type="range" min={1} max={12} step={0.5} value={el.strokeWidth} onChange={(e) => patch({ strokeWidth: Number(e.target.value) })} className="range" />
      <label className="field-label">線種</label>
      <div className="chip-grid">
        {(
          [
            ["solid", "実線"],
            ["dashed", "破線"],
            ["dotted", "点線"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={`chip ${el.lineStyle === id ? "on" : ""}`} onClick={() => patch({ lineStyle: id }, true)}>
            {label}
          </button>
        ))}
      </div>
      <label className="field-label">全体の不透明度 {el.opacity ?? 100}%</label>
      <input type="range" min={10} max={100} value={el.opacity ?? 100} onChange={(e) => patch({ opacity: Number(e.target.value) })} className="range" />
      <BoundsFields doc={doc} itemRef={ref} cb={cb} />
      <RotationField value={itemRotation(doc, ref)} onChange={(v) => cb.rotateItem(ref, v)} onFocus={cb.pushUndoSnapshot} />
      <LayerSelect doc={doc} value={itemLayerId(doc, ref)} onChange={(id) => cb.setItemsLayer([ref], id)} />
      <div className="row-btns" style={{ marginTop: 12 }}>
        <button className="btn" onClick={() => cb.zOrder([ref], 1)}>前面へ</button>
        <button className="btn" onClick={() => cb.zOrder([ref], -1)}>背面へ</button>
        <button className="btn" onClick={cb.onCopy}>コピー</button>
        <button className="btn" onClick={cb.onDuplicate}>複製</button>
        <button className="btn danger" onClick={cb.onDelete}>削除</button>
      </div>
    </div>
  );
}

function TableEditor(props: {
  el: DrawEl;
  cellSel: { r: number; c: number } | null;
  setCellSel: (v: { r: number; c: number } | null) => void;
  patch: (p: Partial<DrawEl>, push?: boolean) => void;
  pushUndoSnapshot: () => void;
  textRef: React.MutableRefObject<HTMLTextAreaElement | HTMLInputElement | null>;
}) {
  const { el } = props;
  const rows = el.rows || 1;
  const cols = el.cols || 1;
  const cells = normalizeCells(el.cells, rows, cols);
  const sel = props.cellSel && props.cellSel.r < rows && props.cellSel.c < cols ? props.cellSel : { r: 0, c: 0 };
  const setCell = (r: number, c: number, v: string) => {
    const next = cells.map((row) => [...row]);
    next[r][c] = v;
    props.patch({ cells: next });
  };
  const addRow = () => {
    const next = [...cells.slice(0, sel.r + 1), new Array(cols).fill(""), ...cells.slice(sel.r + 1)];
    props.patch({ rows: rows + 1, cells: next, h: el.h + 40 }, true);
  };
  const delRow = () => {
    if (rows <= 1) return;
    props.patch({ rows: rows - 1, cells: cells.filter((_, i) => i !== sel.r), h: Math.max(40, el.h - 40) }, true);
    props.setCellSel({ r: Math.max(0, sel.r - 1), c: sel.c });
  };
  const addCol = () => {
    const next = cells.map((row) => [...row.slice(0, sel.c + 1), "", ...row.slice(sel.c + 1)]);
    props.patch({ cols: cols + 1, cells: next, w: el.w + 100, colWidths: undefined }, true);
  };
  const delCol = () => {
    if (cols <= 1) return;
    props.patch({ cols: cols - 1, cells: cells.map((row) => row.filter((_, i) => i !== sel.c)), w: Math.max(80, el.w - 100), colWidths: undefined }, true);
    props.setCellSel({ r: sel.r, c: Math.max(0, sel.c - 1) });
  };
  const colLetter = (c: number) => String.fromCharCode(65 + c);
  return (
    <div>
      <label className="field-label">セル編集（タップで選択。=SUM(A1:A3) 等の数式可）</label>
      <div className="table-editor" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {cells.map((row, r) =>
          row.map((v, c) => (
            <button
              key={`${r}-${c}`}
              className={`table-cell-btn ${sel.r === r && sel.c === c ? "on" : ""} ${r === 0 ? "header" : ""}`}
              onClick={() => props.setCellSel({ r, c })}
              title={`${colLetter(c)}${r + 1}`}
            >
              {evaluateTableCell(el, r, c) || "　"}
            </button>
          ))
        )}
      </div>
      <label className="field-label">
        {colLetter(sel.c)}
        {sel.r + 1} の内容
      </label>
      <input
        ref={props.textRef as React.RefObject<HTMLInputElement>}
        className="text-input"
        value={cells[sel.r]?.[sel.c] ?? ""}
        placeholder="文字または数式（例: =SUM(B2:B4)）"
        onFocus={props.pushUndoSnapshot}
        onChange={(e) => setCell(sel.r, sel.c, e.target.value)}
      />
      <div className="row-btns" style={{ marginTop: 8 }}>
        <button className="btn" onClick={addRow}>行を追加</button>
        <button className="btn" onClick={delRow}>行を削除</button>
        <button className="btn" onClick={addCol}>列を追加</button>
        <button className="btn" onClick={delCol}>列を削除</button>
      </div>
      <ColorRow label="ヘッダー色" value={el.headerBgColor || "#e2e8f0"} onChange={(v) => v && props.patch({ headerBgColor: v }, true)} onFocus={props.pushUndoSnapshot} />
      <label className="field-label">列幅の比率</label>
      {Array.from({ length: cols }, (_, c) => {
        const ratio = el.colWidths?.[c] ?? 1;
        return (
          <div key={c} className="row-btns" style={{ alignItems: "center" }}>
            <span style={{ width: 28, fontWeight: 700 }}>{colLetter(c)}列</span>
            <input
              type="range"
              min={0.4}
              max={3}
              step={0.1}
              value={ratio}
              className="range"
              style={{ flex: 1 }}
              onChange={(e) => {
                const next = Array.from({ length: cols }, (_, i) => el.colWidths?.[i] ?? 1);
                next[c] = Number(e.target.value);
                props.patch({ colWidths: next });
              }}
            />
          </div>
        );
      })}
      <label className="field-label">文字サイズ {el.fontSize || 14}</label>
      <input type="range" min={10} max={28} value={el.fontSize || 14} onChange={(e) => props.patch({ fontSize: Number(e.target.value) })} className="range" />
    </div>
  );
}
