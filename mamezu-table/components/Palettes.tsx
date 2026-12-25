"use client";
import React, { useMemo, useRef, useState } from "react";
import { newLayer, type FlowDoc, type Layer } from "@/lib/types";
import { PRESET_CATEGORIES, PRESETS, type PresetDef } from "@/lib/presets";
import { CATEGORY_NAMES, searchStamps, stampInner, type StampItem } from "@/lib/stamps";

// ---------- スタンプパレット ----------
export interface StampSyncUi {
  busy: boolean;
  message: string;
  error: string;
  meta: { syncedAt: string; total: number } | null;
  url: string;
  onUrlChange: (url: string) => void;
  onSync: () => void;
  onClear: () => void;
}

export function StampPalette(props: {
  stampsAll: StampItem[];
  extraCount: number;
  favs: string[];
  recents: string[];
  badgeMode: boolean;
  onPlace: (item: StampItem) => void;
  onToggleFav: (id: string) => void;
  onImportPack: (f: File) => void;
  sync: StampSyncUi;
}) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("KY");
  const [syncUrlDraft, setSyncUrlDraft] = useState(props.sync.url);
  const packRef = useRef<HTMLInputElement>(null);
  const stampCats = useMemo(() => {
    const cats = [...new Set(props.stampsAll.map((s) => s.cat).filter(Boolean))];
    const order = ["01", "02", "03", "10", "15", "17", "01B", "13", "14", "04", "05", "06", "07", "08", "09", "11", "12"];
    return cats.sort((a, b) => (order.indexOf(a) === -1 ? 99 : order.indexOf(a)) - (order.indexOf(b) === -1 ? 99 : order.indexOf(b)));
  }, [props.stampsAll]);
  const catLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of props.stampsAll) {
      if (s.cat && s.catName && !m.has(s.cat)) m.set(s.cat, s.catName);
    }
    return (c: string) => CATEGORY_NAMES[c] || m.get(c) || "";
  }, [props.stampsAll]);
  const sync = props.sync;
  const syncedAtLabel = sync.meta
    ? new Date(sync.meta.syncedAt).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : "";
  const visible = useMemo(() => {
    if (cat === "RECENT") return props.recents.map((id) => props.stampsAll.find((s) => s.id === id)).filter(Boolean) as StampItem[];
    if (cat === "FAV") return props.stampsAll.filter((s) => props.favs.includes(s.id));
    return searchStamps(props.stampsAll, query, cat);
  }, [props.stampsAll, query, cat, props.favs, props.recents]);

  return (
    <div className="palette">
      <input className="text-input" placeholder="検索（例: 鎖、コード、落下）" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="cat-row">
        <button className={`chip ${cat === "KY" ? "on" : ""}`} onClick={() => setCat("KY")}>KYセット</button>
        <button className={`chip ${cat === "RECENT" ? "on" : ""}`} onClick={() => setCat("RECENT")}>最近</button>
        <button className={`chip ${cat === "FAV" ? "on" : ""}`} onClick={() => setCat("FAV")}>お気に入り</button>
        <button className={`chip ${cat === "ALL" ? "on" : ""}`} onClick={() => setCat("ALL")}>すべて</button>
        {stampCats.map((c) => (
          <button key={c} className={`chip ${cat === c ? "on" : ""}`} onClick={() => setCat(c)}>
            {c} {catLabel(c)}
          </button>
        ))}
      </div>
      <p className="hint">
        {props.badgeMode ? "選んだスタンプをノードのバッジとして添付します。" : "スタンプを選ぶとキャンバスへ配置できます（配置後はドラッグで移動）。"}
        {visible.length > 120 ? ` ${visible.length}件中120件を表示。検索で絞り込んでください。` : ` ${visible.length}件`}
      </p>
      <div className="stamp-grid">
        {visible.slice(0, 120).map((s) => {
          const { viewBox, inner } = stampInner(s.svg);
          return (
            <div key={s.id} className="stamp-card">
              <button className="stamp-main" onClick={() => props.onPlace(s)} title={s.name}>
                <svg viewBox={viewBox} className="stamp-svg" dangerouslySetInnerHTML={{ __html: inner }} />
                <span>{s.name}</span>
              </button>
              <button className={`fav-btn ${props.favs.includes(s.id) ? "on" : ""}`} aria-label="お気に入り" onClick={() => props.onToggleFav(s.id)}>
                ★
              </button>
            </div>
          );
        })}
        {visible.length === 0 && <p className="empty">該当するスタンプがありません。</p>}
      </div>
      <div className="sync-box">
        <p className="sync-title">描画システムと同期</p>
        <p className="hint">
          {sync.meta
            ? `最終同期: ${syncedAtLabel}（同期スタンプ ${sync.meta.total} 点）`
            : "未同期です。同期すると描画システムのスタンプ（v4追加分など）が使えるようになります。"}
        </p>
        <button className="btn primary" onClick={sync.onSync} disabled={sync.busy}>
          {sync.busy ? "同期中…" : "スタンプ同期"}
        </button>
        {sync.message && <p className="hint sync-ok">{sync.message}</p>}
        {sync.error && <p className="hint sync-err">{sync.error}</p>}
        <details className="sync-settings">
          <summary>同期先URLの設定</summary>
          <input
            className="text-input"
            value={syncUrlDraft}
            onChange={(e) => setSyncUrlDraft(e.target.value)}
            placeholder="https://ky-nippo.thanksadd.xyz/api/stamp-packs/bundle"
            aria-label="同期先URL"
          />
          <div className="sync-settings-row">
            <button
              className="btn"
              onClick={() => sync.onUrlChange(syncUrlDraft.trim())}
              disabled={!syncUrlDraft.trim() || syncUrlDraft.trim() === sync.url}
            >
              URLを保存
            </button>
            {sync.meta && (
              <button className="btn danger" onClick={sync.onClear} disabled={sync.busy}>
                同期データを削除
              </button>
            )}
          </div>
          <p className="hint">同期したスタンプはこのブラウザに保存され、次回も使えます。手動で読み込んだパックとは別に管理されます。</p>
        </details>
      </div>
      <p className="hint">表示中は合計{props.stampsAll.length}点（内蔵100点＋KY12点{sync.meta ? `＋同期${sync.meta.total}点` : ""}{props.extraCount ? `＋読み込み${props.extraCount}点` : ""}、重複は除く）。{props.extraCount ? "読み込み分は保存済みで、再読み込み後も使えます。" : "全2,130点は「標準パックJSONを読み込む」でも追加できます。"}</p>
      <button className="btn" onClick={() => packRef.current?.click()}>
        標準パックJSONを読み込む
      </button>
      <input
        ref={packRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) props.onImportPack(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}

// ---------- 略図プリセットパレット ----------
export function PresetPalette(props: { onPick: (p: PresetDef) => void; pickLabel?: string }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("ALL");
  const visible = useMemo(() => {
    const q = query.trim();
    return PRESETS.filter((p) => {
      if (p.key === "blank") return false;
      if (cat !== "ALL" && p.cat !== cat) return false;
      if (!q) return true;
      return q.split(/\s+/).every((w) => `${p.name} ${p.desc} ${p.catLabel}`.includes(w));
    });
  }, [query, cat]);
  return (
    <div className="palette">
      <input className="text-input" placeholder="略図を検索（例: 基礎、足場、防水）" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="cat-row">
        <button className={`chip ${cat === "ALL" ? "on" : ""}`} onClick={() => setCat("ALL")}>
          すべて（{PRESETS.length - 1}件）
        </button>
        {PRESET_CATEGORIES.map((c) => (
          <button key={c.id} className={`chip ${cat === c.id ? "on" : ""}`} onClick={() => setCat(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <div className="preset-list">
        {visible.map((p) => (
          <button key={p.key} className="preset-row" onClick={() => props.onPick(p)}>
            <strong>{p.name}</strong>
            <span>
              {p.catLabel}・{p.desc}
            </span>
            <small>{props.pickLabel || "キャンバス中央へ配置"}</small>
          </button>
        ))}
        {visible.length === 0 && <p className="empty">該当する略図がありません。</p>}
      </div>
    </div>
  );
}

// ---------- レイヤーパネル ----------
export function LayerPanel(props: {
  doc: FlowDoc;
  activeLayerId: string;
  onSetActive: (id: string) => void;
  onChangeLayers: (layers: Layer[]) => void;
  showToast: (msg: string) => void;
}) {
  const layers = props.doc.layers || [];
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    const bump = (id?: string) => m.set(id || layers[0]?.id || "", (m.get(id || layers[0]?.id || "") || 0) + 1);
    props.doc.nodes.forEach((n) => bump(n.layerId));
    (props.doc.elements || []).forEach((el) => bump(el.layerId));
    props.doc.stamps.forEach((s) => bump(s.layerId));
    return m;
  }, [props.doc, layers]);

  const patch = (id: string, p: Partial<Layer>) => {
    props.onChangeLayers(layers.map((l) => (l.id === id ? { ...l, ...p } : l)));
  };
  const move = (id: string, dir: 1 | -1) => {
    const i = layers.findIndex((l) => l.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= layers.length) return;
    const next = [...layers];
    const [it] = next.splice(i, 1);
    next.splice(j, 0, it);
    props.onChangeLayers(next);
  };
  const add = () => {
    const l = newLayer(`レイヤー${layers.length + 1}`);
    props.onChangeLayers([...layers, l]);
    props.onSetActive(l.id);
  };
  const remove = (id: string) => {
    if (layers.length <= 1) {
      props.showToast("レイヤーは1つ以上必要です");
      return;
    }
    props.onChangeLayers(layers.filter((l) => l.id !== id));
    if (props.activeLayerId === id) props.onSetActive(layers.find((l) => l.id !== id)!.id);
  };

  return (
    <div className="palette">
      <p className="hint">上が前面のレイヤーです。新しく描く要素は「編集中」のレイヤーに入ります。非表示のレイヤーは描画・選択の対象外、ロック中は選択できません。</p>
      <div className="layer-list">
        {[...layers].reverse().map((l) => {
          const isActive = l.id === props.activeLayerId;
          return (
            <div key={l.id} className={`layer-row ${isActive ? "active" : ""}`}>
              <button className="layer-eye" aria-label="表示切替" onClick={() => patch(l.id, { visible: !l.visible })} title={l.visible ? "非表示にする" : "表示する"}>
                {l.visible ? "👁" : "🚫"}
              </button>
              <button className="layer-eye" aria-label="ロック切替" onClick={() => patch(l.id, { locked: !l.locked })} title={l.locked ? "ロック解除" : "ロック"}>
                {l.locked ? "🔒" : "🔓"}
              </button>
              <input
                className="layer-name"
                value={l.name}
                onChange={(e) => patch(l.id, { name: e.target.value })}
                onFocus={() => props.onSetActive(l.id)}
                aria-label="レイヤー名"
              />
              <span className="layer-count">{counts.get(l.id) || 0}点</span>
              <button className={`layer-active-btn ${isActive ? "on" : ""}`} onClick={() => props.onSetActive(l.id)}>
                {isActive ? "編集中" : "編集"}
              </button>
              <button className="layer-mini" aria-label="前面へ" onClick={() => move(l.id, 1)}>
                ↑
              </button>
              <button className="layer-mini" aria-label="背面へ" onClick={() => move(l.id, -1)}>
                ↓
              </button>
              <button className="layer-mini danger" aria-label="レイヤー削除" onClick={() => remove(l.id)}>
                削除
              </button>
            </div>
          );
        })}
      </div>
      <button className="btn" onClick={add}>
        ＋レイヤーを追加
      </button>
    </div>
  );
}
