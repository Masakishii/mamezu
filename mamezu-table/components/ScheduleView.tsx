"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import type { FlowDoc, ScheduleTask } from "@/lib/types";
import { uid } from "@/lib/types";
import {
  WEEKDAY_LABELS,
  addDays,
  buildNetwork,
  computeCpm,
  delayDays,
  diffDays,
  isDelayed,
  layoutNetwork,
  parseDate,
  scheduleRange,
  shortDate,
  sortedTasks,
  taskDuration,
  taskForNode,
  weekday,
} from "@/lib/schedule";

export type SchedSubtab = "bar" | "network";
type ScaleMode = "day" | "week" | "month";

interface Props {
  doc: FlowDoc;
  today: string;
  subtab: SchedSubtab;
  setSubtab: (s: SchedSubtab) => void;
  focusTaskId: string | null;
  onFocusConsumed: () => void;
  onDocChange: (next: FlowDoc, opts?: { pushUndo?: boolean; changedTaskId?: string; structural?: boolean }) => void;
  onEditTask: (taskId: string) => void;
  onAddTask: (forNodeId?: string) => void;
  onOpenNode: (nodeId: string) => void;
  showToast: (msg: string) => void;
}

const NAME_W = 118;
const ROW_H = 46;

export default function ScheduleView(props: Props) {
  const { doc, today, subtab, setSubtab } = props;
  const tasks = useMemo(() => sortedTasks(doc.tasks || []), [doc.tasks]);
  const cpm = useMemo(() => computeCpm(doc), [doc]);
  const [scaleMode, setScaleMode] = useState<ScaleMode>("day");
  const [delayedOnly, setDelayedOnly] = useState(false);
  const [showTimes, setShowTimes] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  const range = useMemo(() => scheduleRange(tasks, today), [tasks, today]);
  const days = diffDays(range.start, range.end) + 1;
  const dayW = scaleMode === "day" ? 46 : scaleMode === "week" ? 17 : 7;
  const visibleTasks = delayedOnly ? tasks.filter((t) => isDelayed(t, today)) : tasks;
  const unsetNodes = doc.nodes.filter((n) => !taskForNode(tasks, n.id));

  const scrollToToday = () => {
    const el = scrollRef.current;
    if (!el) return;
    const x = diffDays(range.start, today) * dayW - el.clientWidth / 3;
    el.scrollTo({ left: Math.max(0, x), behavior: "smooth" });
  };
  useEffect(() => {
    if (subtab === "bar") setTimeout(scrollToToday, 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtab, scaleMode]);

  // フォーカス対象へスクロール
  useEffect(() => {
    if (!props.focusTaskId || subtab !== "bar") return;
    const el = document.getElementById(`sched-row-${props.focusTaskId}`);
    if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
    const t = setTimeout(() => props.onFocusConsumed(), 1600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.focusTaskId, subtab]);

  return (
    <div className="sched">
      <div className="sched-controls">
        <div className="seg">
          <button className={subtab === "bar" ? "on" : ""} onClick={() => setSubtab("bar")}>バー</button>
          <button className={subtab === "network" ? "on" : ""} onClick={() => setSubtab("network")}>ネットワーク</button>
        </div>
        {subtab === "bar" ? (
          <>
            <div className="seg">
              {(["day", "week", "month"] as ScaleMode[]).map((m) => (
                <button key={m} className={scaleMode === m ? "on" : ""} onClick={() => setScaleMode(m)}>
                  {m === "day" ? "日" : m === "week" ? "週" : "月"}
                </button>
              ))}
            </div>
            <button className="mini-btn" onClick={scrollToToday}>今日へ</button>
            <button className={`mini-btn ${delayedOnly ? "on-red" : ""}`} onClick={() => setDelayedOnly(!delayedOnly)}>遅延のみ</button>
          </>
        ) : (
          <>
            <button className="mini-btn" onClick={() => relayout()}>自動レイアウト</button>
            <button className={`mini-btn ${showTimes ? "on" : ""}`} onClick={() => setShowTimes(!showTimes)}>最早/最遅</button>
          </>
        )}
        <button className="mini-btn primary" onClick={() => props.onAddTask()}>＋工程</button>
      </div>

      {cpm && (
        <div className="sched-summary">
          全工期 {cpm.projectDuration}日（{shortDate(cpm.projectStart)}開始）・クリティカルパス {cpm.criticalTaskIds.size}工程
          {tasks.some((t) => isDelayed(t, today)) && <span className="delay-note">・遅延 {tasks.filter((t) => isDelayed(t, today)).length}工程</span>}
        </div>
      )}

      {tasks.length === 0 ? (
        <div className="sched-empty">
          <p>工程がまだありません。</p>
          <p>「＋工程」から追加するか、フロー図のノードに期間を付けると工程表に現れます。</p>
          <button className="btn" onClick={() => props.onAddTask()}>工程を追加する</button>
        </div>
      ) : subtab === "bar" ? (
        <Gantt {...props} tasks={visibleTasks} allTasks={tasks} range={range} days={days} dayW={dayW} scrollRef={scrollRef} cpm={cpm} />
      ) : (
        <Network {...props} cpm={cpm} showTimes={showTimes} />
      )}

      {subtab === "bar" && unsetNodes.length > 0 && (
        <div className="unset-box">
          <div className="unset-head">期間が未設定のノード（タップで期間を設定）</div>
          <div className="unset-list">
            {unsetNodes.map((n) => (
              <button key={n.id} className="unset-chip" onClick={() => props.onAddTask(n.id)}>
                {n.text.split("\n")[0] || "（文字なし）"}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  function relayout() {
    if (!doc.network) return;
    const pos = layoutNetwork(doc.tasks || [], doc.network.events, doc.network.dummies);
    const next: FlowDoc = {
      ...doc,
      network: {
        ...doc.network,
        events: doc.network.events.map((e) => ({ ...e, ...(pos.get(e.id) || {}) })),
      },
    };
    props.onDocChange(next, { pushUndo: true });
    props.showToast("自動レイアウトしました");
  }
}

// ---------- バーチャート ----------
function Gantt(
  props: Props & {
    tasks: ScheduleTask[];
    allTasks: ScheduleTask[];
    range: { start: string; end: string };
    days: number;
    dayW: number;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    cpm: ReturnType<typeof computeCpm>;
  }
) {
  const { doc, today, tasks, range, days, dayW, cpm } = props;
  const [drag, setDrag] = useState<null | {
    taskId: string;
    mode: "move" | "left" | "right" | "reorder";
    startX: number;
    startY: number;
    origStart: string;
    origEnd: string;
    origIndex: number;
    curStart: string;
    curEnd: string;
    curIndex: number;
    moved: boolean;
  }>(null);
  const dragRef = useRef<typeof drag>(null);
  const lastEndRef = useRef<{ moved: boolean; t: number }>({ moved: false, t: 0 });

  const innerW = NAME_W + days * dayW;
  const xOf = (date: string) => NAME_W + diffDays(range.start, date) * dayW;

  const beginDrag = (e: React.PointerEvent, t: ScheduleTask, mode: "move" | "left" | "right" | "reorder") => {
    e.stopPropagation();
    try {
      (e.target as Element).setPointerCapture?.(e.pointerId);
    } catch {}
    const idx = tasks.findIndex((x) => x.id === t.id);
    const d = { taskId: t.id, mode, startX: e.clientX, startY: e.clientY, origStart: t.start, origEnd: t.end, origIndex: idx, curStart: t.start, curEnd: t.end, curIndex: idx, moved: false };
    dragRef.current = d;
    setDrag(d);
  };
  const moveDrag = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    if (d.mode === "reorder") {
      const delta = Math.round((e.clientY - d.startY) / ROW_H);
      const curIndex = Math.max(0, Math.min(tasks.length - 1, d.origIndex + delta));
      if (curIndex !== d.curIndex || Math.abs(e.clientY - d.startY) > 6) {
        const nd = { ...d, curIndex, moved: true };
        dragRef.current = nd;
        setDrag(nd);
      }
      return;
    }
    const deltaDays = Math.round((e.clientX - d.startX) / dayW);
    if (deltaDays === 0 && !d.moved) return;
    let curStart = d.origStart;
    let curEnd = d.origEnd;
    if (d.mode === "move") {
      curStart = addDays(d.origStart, deltaDays);
      curEnd = addDays(d.origEnd, deltaDays);
    } else if (d.mode === "left") {
      curStart = addDays(d.origStart, deltaDays);
      if (diffDays(curStart, d.origEnd) < 0) curStart = d.origEnd;
    } else if (d.mode === "right") {
      curEnd = addDays(d.origEnd, deltaDays);
      if (diffDays(d.origStart, curEnd) < 0) curEnd = d.origStart;
    }
    const nd = { ...d, curStart, curEnd, moved: true };
    dragRef.current = nd;
    setDrag(nd);
  };
  const endDrag = () => {
    const d = dragRef.current;
    dragRef.current = null;
    lastEndRef.current = { moved: !!d?.moved, t: Date.now() };
    setDrag(null);
    if (!d || !d.moved) return;
    const all = doc.tasks || [];
    if (d.mode === "reorder") {
      const ordered = [...tasks];
      const [movedTask] = ordered.splice(d.origIndex, 1);
      ordered.splice(d.curIndex, 0, movedTask);
      const orderMap = new Map(ordered.map((t, i) => [t.id, i]));
      const next: FlowDoc = { ...doc, tasks: all.map((t) => ({ ...t, order: orderMap.get(t.id) ?? t.order })) };
      props.onDocChange(next, { pushUndo: true });
      return;
    }
    const next: FlowDoc = {
      ...doc,
      tasks: all.map((t) => (t.id === d.taskId ? { ...t, start: d.curStart, end: d.curEnd } : t)),
    };
    props.onDocChange(next, { pushUndo: true, changedTaskId: d.taskId });
  };

  const displayTasks = useMemo(() => {
    if (!drag || drag.mode !== "reorder") return tasks;
    const arr = [...tasks];
    const [m] = arr.splice(drag.origIndex, 1);
    arr.splice(drag.curIndex, 0, m);
    return arr;
  }, [tasks, drag]);

  return (
    <div className="gantt-scroll" ref={props.scrollRef}>
      <div className="gantt-inner" style={{ width: innerW }}>
        {/* 日付ヘッダー */}
        <div className="gantt-head" style={{ height: 40 }}>
          <div className="gantt-name-head" style={{ width: NAME_W }}>工程</div>
          {Array.from({ length: days }, (_, i) => {
            const d = addDays(range.start, i);
            const dd = parseDate(d)!;
            const w = weekday(d);
            const show = dayW >= 30 || (dayW >= 14 && (w === 1 || i === 0)) || (dayW < 14 && dd.getDate() === 1);
            return (
              <div key={d} className={`gantt-day ${w === 0 ? "sun" : w === 6 ? "sat" : ""}`} style={{ left: NAME_W + i * dayW, width: dayW }}>
                {show && (
                  <>
                    <span className="gd-num">{dayW < 14 ? `${dd.getMonth() + 1}月` : dd.getDate()}</span>
                    {dayW >= 30 && <span className="gd-wd">{WEEKDAY_LABELS[w]}</span>}
                  </>
                )}
              </div>
            );
          })}
        </div>
        {/* 行 */}
        <div className="gantt-body" style={{ height: displayTasks.length * ROW_H }}>
          {/* 週末・グリッド */}
          {Array.from({ length: days }, (_, i) => {
            const d = addDays(range.start, i);
            const w = weekday(d);
            return <div key={d} className={`gantt-col ${w === 0 || w === 6 ? "weekend" : ""}`} style={{ left: NAME_W + i * dayW, width: dayW }} />;
          })}
          {/* 今日ライン */}
          {today >= range.start && today <= range.end && (
            <div className="today-line" style={{ left: xOf(today) + dayW / 2 }}>
              <span>今日</span>
            </div>
          )}
          {displayTasks.map((t, i) => {
            const isDragged = drag?.taskId === t.id && drag.mode !== "reorder";
            const start = isDragged ? drag!.curStart : t.start;
            const end = isDragged ? drag!.curEnd : t.end;
            const delayed = isDelayed(t, today);
            const critical = cpm?.criticalTaskIds.has(t.id);
            const focused = props.focusTaskId === t.id;
            const bx = xOf(start);
            const bw = Math.max(dayW * 0.6, (diffDays(start, end) + 1) * dayW);
            return (
              <div key={t.id} id={`sched-row-${t.id}`} className={`gantt-row ${focused ? "focused" : ""}`} style={{ top: i * ROW_H, height: ROW_H }}>
                <div className="gantt-name" style={{ width: NAME_W }}>
                  <span
                    className="drag-handle"
                    onPointerDown={(e) => beginDrag(e, t, "reorder")}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    style={{ touchAction: "none" }}
                  >
                    ≡
                  </span>
                  <button className="gantt-name-btn" onClick={() => props.onEditTask(t.id)}>
                    <span className={delayed ? "delayed-text" : ""}>{t.name}</span>
                    <small>
                      {shortDate(t.start)}〜{shortDate(t.end)}
                      {critical ? " ★CP" : ""}
                      {delayed ? ` 遅れ${delayDays(t, today)}日` : ""}
                    </small>
                  </button>
                </div>
                <div
                  className={`gantt-bar ${delayed ? "delayed" : ""} ${critical ? "critical" : ""} ${focused ? "focused" : ""}`}
                  style={{ left: bx, width: bw, background: `${t.color}33`, borderColor: delayed ? "#dc2626" : t.color }}
                  onPointerDown={(e) => beginDrag(e, t, "move")}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onClick={() => {
                    if (lastEndRef.current.moved && Date.now() - lastEndRef.current.t < 350) return;
                    props.onEditTask(t.id);
                  }}
                >
                  <div className="gantt-bar-fill" style={{ width: `${t.progress}%`, background: t.color }} />
                  <span className="gantt-bar-label">{t.progress}%</span>
                  <span
                    className="bar-edge left"
                    onPointerDown={(e) => beginDrag(e, t, "left")}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                  />
                  <span
                    className="bar-edge right"
                    onPointerDown={(e) => beginDrag(e, t, "right")}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                  />
                </div>
                {t.nodeId && (
                  <button className="flow-jump" style={{ left: bx + bw + 6, top: 10 }} onClick={() => props.onOpenNode(t.nodeId!)}>
                    フロー
                  </button>
                )}
              </div>
            );
          })}
          {displayTasks.length === 0 && <p className="empty" style={{ padding: 16 }}>該当する工程がありません。</p>}
        </div>
      </div>
    </div>
  );
}

// ---------- ネットワーク図 ----------
function Network(props: Props & { cpm: ReturnType<typeof computeCpm>; showTimes: boolean }) {
  const { doc, cpm } = props;
  const [view, setView] = useState({ scale: 0.62, tx: 10, ty: 10 });
  const [selEvent, setSelEvent] = useState<string | null>(null);
  const [dummyMode, setDummyMode] = useState(false);
  const [dummyFrom, setDummyFrom] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragRef = useRef<null | { mode: "event" | "pan" | "pinch"; id?: string; startX: number; startY: number; origX: number; origY: number; moved: boolean; pinchDist?: number }>(null);
  const [evPreview, setEvPreview] = useState<{ id: string; x: number; y: number } | null>(null);

  const events = doc.network?.events || [];
  const evById = new Map(events.map((e) => [e.id, e]));

  const fit = () => {
    if (!events.length) return;
    const wrap = wrapRef.current;
    const cw = wrap?.clientWidth || 390;
    const ch = wrap?.clientHeight || 480;
    const minX = Math.min(...events.map((e) => e.x)) - 60;
    const minY = Math.min(...events.map((e) => e.y)) - 60;
    const maxX = Math.max(...events.map((e) => e.x)) + 60;
    const maxY = Math.max(...events.map((e) => e.y)) + 90;
    const fitScale = Math.min(cw / (maxX - minX), ch / (maxY - minY), 1.1);
    const scale = Math.max(0.5, fitScale);
    setView({ scale, tx: -minX * scale + 4, ty: ch / 2 - ((minY + maxY) / 2) * scale });
  };
  useEffect(() => {
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!cpm) {
    return <div className="sched-empty"><p>ネットワーク図を作るには工程が必要です。</p></div>;
  }

  const toWorld = (cx: number, cy: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    return { x: (cx - (rect?.left || 0) - view.tx) / view.scale, y: (cy - (rect?.top || 0) - view.ty) / view.scale, sx: cx - (rect?.left || 0), sy: cy - (rect?.top || 0) };
  };

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const w = toWorld(e.clientX, e.clientY);
    if (pointers.current.size === 2) {
      const pts = [...pointers.current.values()];
      dragRef.current = { mode: "pinch", startX: w.sx, startY: w.sy, origX: view.tx, origY: view.ty, moved: true, pinchDist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) };
      return;
    }
    const evEl = (e.target as Element).closest?.("[data-event-id]") as Element | null;
    if (evEl) {
      const id = evEl.getAttribute("data-event-id")!;
      const ev = evById.get(id)!;
      dragRef.current = { mode: "event", id, startX: w.x, startY: w.y, origX: ev.x, origY: ev.y, moved: false };
      return;
    }
    dragRef.current = { mode: "pan", startX: w.sx, startY: w.sy, origX: view.tx, origY: view.ty, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const d = dragRef.current;
    if (!d) return;
    const w = toWorld(e.clientX, e.clientY);
    if (d.mode === "pinch" && pointers.current.size === 2) {
      const pts = [...pointers.current.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const rect = wrapRef.current?.getBoundingClientRect();
      const sx = (pts[0].x + pts[1].x) / 2 - (rect?.left || 0);
      const sy = (pts[0].y + pts[1].y) / 2 - (rect?.top || 0);
      setView((v) => {
        const ns = Math.max(0.15, Math.min(2.4, v.scale * (dist / (d.pinchDist || dist))));
        const wx = (sx - v.tx) / v.scale;
        const wy = (sy - v.ty) / v.scale;
        return { scale: ns, tx: sx - wx * ns, ty: sy - wy * ns };
      });
      d.pinchDist = dist;
      return;
    }
    if (d.mode === "pan") {
      const dx = w.sx - d.startX;
      const dy = w.sy - d.startY;
      if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
      setView((v) => ({ ...v, tx: d.origX + dx, ty: d.origY + dy }));
      return;
    }
    if (d.mode === "event" && d.id) {
      const dx = w.x - d.startX;
      const dy = w.y - d.startY;
      if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
      if (d.moved) setEvPreview({ id: d.id, x: d.origX + dx, y: d.origY + dy });
    }
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    if (d.mode === "event" && d.id) {
      if (d.moved && evPreview) {
        const next: FlowDoc = {
          ...doc,
          network: { ...doc.network!, events: events.map((ev) => (ev.id === d.id ? { ...ev, x: Math.round(evPreview.x), y: Math.round(evPreview.y) } : ev)) },
        };
        props.onDocChange(next, { pushUndo: true });
      } else {
        handleEventTap(d.id);
      }
      setEvPreview(null);
    }
  };

  const reachable = (from: string, to: string): boolean => {
    const seen = new Set<string>();
    const stack = [from];
    while (stack.length) {
      const cur = stack.pop()!;
      if (cur === to) return true;
      if (seen.has(cur)) continue;
      seen.add(cur);
      for (const e of cpm.edges) if (e.from === cur) stack.push(e.to);
    }
    return false;
  };

  const handleEventTap = (id: string) => {
    if (dummyMode) {
      if (!dummyFrom) {
        setDummyFrom(id);
        props.showToast("ダミーの終点イベントをタップしてください");
        return;
      }
      if (dummyFrom === id) {
        setDummyFrom(null);
        return;
      }
      if (reachable(id, dummyFrom)) {
        props.showToast("循環になるためダミーを追加できません");
        setDummyFrom(null);
        setDummyMode(false);
        return;
      }
      const next: FlowDoc = {
        ...doc,
        network: { ...doc.network!, dummies: [...(doc.network?.dummies || []), { id: uid("dm"), fromEvent: dummyFrom, toEvent: id }] },
      };
      // ダミーで結ばれた工程の前工程も同期する
      syncPredecessorsFromNetwork(next);
      props.onDocChange(next, { pushUndo: true, structural: true });
      setDummyFrom(null);
      setDummyMode(false);
      props.showToast("ダミー作業を追加しました");
      return;
    }
    setSelEvent(selEvent === id ? null : id);
  };

  // ネットワークの接続から predecessors を再計算する
  const syncPredecessorsFromNetwork = (d: FlowDoc) => {
    const tasks = d.tasks || [];
    const dummies = d.network?.dummies || [];
    // イベントへ到達できる作業集合を求める
    const predsOfEvent = (evId: string, seen: Set<string>): Set<string> => {
      const out = new Set<string>();
      for (const t of tasks) if (t.toEvent === evId) out.add(t.id);
      for (const dm of dummies) {
        if (dm.toEvent === evId && !seen.has(dm.fromEvent)) {
          seen.add(dm.fromEvent);
          predsOfEvent(dm.fromEvent, seen).forEach((x) => out.add(x));
        }
      }
      return out;
    };
    d.tasks = tasks.map((t) => {
      if (!t.fromEvent) return t;
      const preds = [...predsOfEvent(t.fromEvent, new Set())].filter((p) => p !== t.id);
      return { ...t, predecessors: preds };
    });
  };

  const addTaskFromEvent = () => {
    const fromId = selEvent || events.reduce((best, ev) => ((cpm.earliest.get(ev.id) || 0) > (cpm.earliest.get(best) || 0) ? ev.id : best), events[0].id);
    const from = evById.get(fromId)!;
    const newEv = { id: uid("ev"), x: from.x + 190, y: from.y };
    const est = cpm.earliest.get(fromId) || 0;
    const start = addDays(cpm.projectStart, est);
    const task: ScheduleTask = {
      id: uid("t"),
      name: "新しい作業",
      start,
      end: addDays(start, 2),
      progress: 0,
      color: "#1d4ed8",
      predecessors: [],
      order: (doc.tasks || []).length,
      fromEvent: fromId,
      toEvent: newEv.id,
    };
    const next: FlowDoc = {
      ...doc,
      tasks: [...(doc.tasks || []), task],
      network: { events: [...events, newEv], dummies: doc.network?.dummies || [] },
    };
    syncPredecessorsFromNetwork(next);
    props.onDocChange(next, { pushUndo: true, structural: true });
    props.onEditTask(task.id);
  };

  const R = 26;
  const evPos = (id: string) => {
    if (evPreview && evPreview.id === id) return evPreview;
    return evById.get(id)!;
  };

  return (
    <div className="network-wrap">
      <div className="network-tools">
        <button className="mini-btn primary" onClick={addTaskFromEvent}>＋作業{selEvent ? `（${cpm.numberOf.get(selEvent)}番から）` : ""}</button>
        <button className={`mini-btn ${dummyMode ? "on" : ""}`} onClick={() => { setDummyMode(!dummyMode); setDummyFrom(null); }}>＋ダミー</button>
        <button className="mini-btn" onClick={fit}>全体表示</button>
        <span className="net-legend">赤＝クリティカルパス</span>
      </div>
      <div className="network-canvas" ref={wrapRef}>
        <svg className="canvas" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} style={{ touchAction: "none" }}>
          <defs>
            <marker id="narr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#0f172a" />
            </marker>
            <marker id="narrR" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#dc2626" />
            </marker>
            <marker id="narrF" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#f59e0b" />
            </marker>
          </defs>
          <g transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}>
            {cpm.edges.map((e, i) => {
              const a = evPos(e.from);
              const b = evPos(e.to);
              if (!a || !b) return null;
              const ang = Math.atan2(b.y - a.y, b.x - a.x);
              const sx = a.x + Math.cos(ang) * R;
              const sy = a.y + Math.sin(ang) * R;
              const ex = b.x - Math.cos(ang) * (R + 5);
              const ey = b.y - Math.sin(ang) * (R + 5);
              const focused = e.taskId && props.focusTaskId === e.taskId;
              const col = focused ? "#f59e0b" : e.critical ? "#dc2626" : "#0f172a";
              const lt = Math.abs(b.x - a.x) > 260 ? 0.3 : 0.5;
              const mx = sx + (ex - sx) * lt;
              const my = sy + (ey - sy) * lt;
              const nthFrom = cpm.edges.slice(0, i).filter((o) => o.from === e.from && o.taskId).length;
              const below = nthFrom % 2 === 1;
              return (
                <g key={i}>
                  <line x1={sx} y1={sy} x2={ex} y2={ey} stroke={col} strokeWidth={focused ? 5 : e.critical ? 3.5 : 2} strokeDasharray={e.taskId ? undefined : "7 5"} markerEnd={`url(#${focused ? "narrF" : e.critical ? "narrR" : "narr"})`} />
                  {e.taskId && (
                    <>
                      <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="transparent" strokeWidth={26} style={{ cursor: "pointer" }} onClick={() => props.onEditTask(e.taskId!)} />
                      <text x={mx} y={below ? my + 22 : my - 8} fontSize={14} fontWeight="bold" textAnchor="middle" fill={col} style={{ pointerEvents: "none" }}>{e.name}</text>
                      <text x={mx} y={below ? my + 39 : my + 17} fontSize={12.5} textAnchor="middle" fill={col} style={{ pointerEvents: "none" }}>
                        {e.duration}日{e.float > 0 ? `（余裕${e.float}日）` : ""}
                      </text>
                    </>
                  )}
                  {!e.taskId && e.dummyId && (
                    <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="transparent" strokeWidth={22} style={{ cursor: "pointer" }} onClick={() => {
                      if (confirm("このダミー作業を削除しますか？")) {
                        const next: FlowDoc = { ...doc, network: { ...doc.network!, dummies: (doc.network?.dummies || []).filter((d) => d.id !== e.dummyId) } };
                        syncPredecessorsFromNetwork(next);
                        props.onDocChange(next, { pushUndo: true, structural: true });
                      }
                    }} />
                  )}
                </g>
              );
            })}
            {events.map((ev) => {
              const p = evPos(ev.id);
              const isSel = selEvent === ev.id || dummyFrom === ev.id;
              return (
                <g key={ev.id} data-event-id={ev.id} style={{ cursor: "grab" }}>
                  <circle cx={p.x} cy={p.y} r={R} fill="#ffffff" stroke={isSel ? "#f59e0b" : "#0f172a"} strokeWidth={isSel ? 4 : 2.5} />
                  <text x={p.x} y={p.y + 6} fontSize={17} fontWeight="bold" textAnchor="middle" fill="#0f172a" style={{ pointerEvents: "none" }}>
                    {cpm.numberOf.get(ev.id)}
                  </text>
                  {props.showTimes && (
                    <text x={p.x} y={p.y + R + 17} fontSize={12} textAnchor="middle" fill="#475569" style={{ pointerEvents: "none" }}>
                      早{cpm.earliest.get(ev.id)} / 遅{cpm.latest.get(ev.id)}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>
      <p className="hint net-hint">丸はドラッグで移動、作業（矢印）タップで編集。丸を選んで「＋作業」でその先に作業を追加できます。</p>
    </div>
  );
}

// ネットワーク未構築時の初期化（親から呼ぶ）
export function ensureNetwork(doc: FlowDoc): FlowDoc {
  const tasks = doc.tasks || [];
  if (!tasks.length) return doc;
  if (doc.network?.events?.length && tasks.every((t) => t.fromEvent && t.toEvent)) return doc;
  const built = buildNetwork(tasks, doc.network);
  return { ...doc, tasks: built.tasks, network: { events: built.events, dummies: built.dummies } };
}
export { taskDuration };
