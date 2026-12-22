"use client";
import React from "react";
import type { FlowDoc, ScheduleTask } from "@/lib/types";
import { TASK_COLORS, uid } from "@/lib/types";
import {
  addDays,
  buildNetwork,
  computeCpm,
  delayDays,
  diffDays,
  isDelayed,
  plannedProgress,
  shortDate,
  sortedTasks,
  taskDuration,
  wouldCycle,
} from "@/lib/schedule";

interface Props {
  doc: FlowDoc;
  task: ScheduleTask;
  today: string;
  onChange: (next: FlowDoc, opts?: { pushUndo?: boolean; structural?: boolean }) => void;
  onClose: () => void;
  onOpenFlow: (nodeId: string) => void;
  showToast: (msg: string) => void;
}

export default function TaskSheet({ doc, task, today, onChange, onClose, onOpenFlow, showToast }: Props) {
  const tasks = doc.tasks || [];
  const cpm = computeCpm(doc);
  const times = cpm?.taskTimes.get(task.id);
  const delayed = isDelayed(task, today);

  const patch = (p: Partial<ScheduleTask>, structural = false) => {
    let next: FlowDoc = { ...doc, tasks: tasks.map((t) => (t.id === task.id ? { ...t, ...p } : t)) };
    if (structural) {
      const built = buildNetwork(next.tasks || [], doc.network);
      next = { ...next, tasks: built.tasks, network: { events: built.events, dummies: built.dummies } };
    }
    onChange(next, { structural });
  };

  const setStart = (v: string) => {
    if (!v) return;
    const dur = taskDuration(task);
    patch({ start: v, end: addDays(v, dur - 1) });
  };
  const setEnd = (v: string) => {
    if (!v) return;
    if (diffDays(task.start, v) < 0) {
      showToast("終了日は開始日以降にしてください");
      return;
    }
    patch({ end: v });
  };
  const setDuration = (dur: number) => {
    const d = Math.max(1, Math.min(365, Math.floor(dur) || 1));
    patch({ end: addDays(task.start, d - 1) });
  };
  const togglePred = (predId: string) => {
    const has = task.predecessors.includes(predId);
    if (!has && wouldCycle(tasks, task.id, predId)) {
      showToast("循環になるため前工程にできません");
      return;
    }
    const predecessors = has ? task.predecessors.filter((p) => p !== predId) : [...task.predecessors, predId];
    patch({ predecessors }, true);
  };

  const duplicate = () => {
    const copy: ScheduleTask = {
      ...task,
      id: uid("t"),
      name: `${task.name}（複製）`,
      nodeId: undefined,
      predecessors: [...task.predecessors],
      order: tasks.length,
      start: addDays(task.end, 1),
      end: addDays(task.end, taskDuration(task)),
    };
    let next: FlowDoc = { ...doc, tasks: [...tasks, copy] };
    const built = buildNetwork(next.tasks || [], doc.network);
    next = { ...next, tasks: built.tasks, network: { events: built.events, dummies: built.dummies } };
    onChange(next, { pushUndo: true, structural: true });
    onClose();
    showToast("工程を複製しました");
  };
  const remove = () => {
    let next: FlowDoc = {
      ...doc,
      tasks: tasks.filter((t) => t.id !== task.id).map((t) => ({ ...t, predecessors: t.predecessors.filter((p) => p !== task.id) })),
    };
    const built = buildNetwork(next.tasks || [], doc.network);
    next = { ...next, tasks: built.tasks, network: { events: built.events, dummies: built.dummies } };
    onChange(next, { pushUndo: true, structural: true });
    onClose();
    showToast("工程を削除しました");
  };

  const others = sortedTasks(tasks.filter((t) => t.id !== task.id));

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <strong>工程の編集</strong>
          <button onClick={onClose}>閉じる</button>
        </div>
        {times && (
          <div className="cpm-info">
            最早 {times.est}〜{times.eft}日 ／ 最遅 {times.lst}〜{times.lft}日 ／ 余裕 {times.float}日
            {times.float === 0 && <span className="cp-badge">クリティカルパス</span>}
            {delayed && <span className="delay-badge">遅れ{delayDays(task, today)}日</span>}
          </div>
        )}
        <label className="field-label">工程名</label>
        <input className="text-input" value={task.name} onChange={(e) => patch({ name: e.target.value })} />
        <div className="date-row">
          <div>
            <label className="field-label">開始日</label>
            <input type="date" className="text-input" value={task.start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <label className="field-label">終了日</label>
            <input type="date" className="text-input" value={task.end} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <div>
            <label className="field-label">所要日数</label>
            <input type="number" min={1} max={365} className="text-input" value={taskDuration(task)} onChange={(e) => setDuration(Number(e.target.value))} />
          </div>
        </div>
        <p className="hint">{shortDate(task.start)} 〜 {shortDate(task.end)}（{taskDuration(task)}日間）</p>
        <label className="field-label">進捗 {task.progress}%（予定 {plannedProgress(task, today)}%）</label>
        <input type="range" min={0} max={100} step={5} value={task.progress} onChange={(e) => patch({ progress: Number(e.target.value) })} className="range" />
        <div className="row-btns">
          <button className="btn" onClick={() => patch({ progress: 0 })}>未着手</button>
          <button className="btn on-green" onClick={() => patch({ progress: 100 })}>完了にする</button>
        </div>
        <label className="field-label">色</label>
        <div className="chip-grid">
          {TASK_COLORS.map((c) => (
            <button key={c.id} className={`chip ${task.color === c.color ? "on" : ""}`} onClick={() => patch({ color: c.color })}>
              <span className="swatch" style={{ background: c.color, borderColor: c.color }} />
              {c.label}
            </button>
          ))}
        </div>
        <label className="field-label">前工程（終わってから始まる工程）</label>
        {others.length === 0 && <p className="hint">他の工程がありません。</p>}
        <div className="pred-list">
          {others.map((o) => {
            const checked = task.predecessors.includes(o.id);
            const cyclic = !checked && wouldCycle(tasks, task.id, o.id);
            return (
              <label key={o.id} className={`pred-item ${cyclic ? "disabled" : ""}`}>
                <input type="checkbox" checked={checked} disabled={cyclic} onChange={() => togglePred(o.id)} />
                <span>{o.name}</span>
                <small>{shortDate(o.start)}〜{shortDate(o.end)}{cyclic ? "（循環）" : ""}</small>
              </label>
            );
          })}
        </div>
        <label className="field-label">フロー図との連動</label>
        <div className="row-btns">
          <select
            className="text-input select-input"
            value={task.nodeId || ""}
            onChange={(e) => patch({ nodeId: e.target.value || undefined })}
          >
            <option value="">連動なし</option>
            {doc.nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.text.split("\n")[0] || "（文字なし）"}
              </option>
            ))}
          </select>
          {task.nodeId && (
            <button className="btn" onClick={() => onOpenFlow(task.nodeId!)}>
              フローで開く
            </button>
          )}
        </div>
        <div className="row-btns" style={{ marginTop: 16 }}>
          <button className="btn" onClick={duplicate}>複製</button>
          <button className="btn danger" onClick={remove}>削除</button>
        </div>
      </div>
    </div>
  );
}
