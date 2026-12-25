// 工程表モジュール: 日付計算・遅延判定・前工程連動・ネットワーク図（CPM）・出力SVG・PC変換
import type { FlowDoc, NetDummy, NetEvent, ScheduleTask } from "./types";
import { uid } from "./types";

// ---------- 日付ユーティリティ（YYYY-MM-DD、ローカル日付として扱う） ----------
export function parseDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(d.getTime()) ? null : d;
}
export function fmtDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function todayStr(): string {
  return fmtDate(new Date());
}
export function addDays(s: string, n: number): string {
  const d = parseDate(s);
  if (!d) return s;
  d.setDate(d.getDate() + n);
  return fmtDate(d);
}
export function diffDays(a: string, b: string): number {
  const da = parseDate(a);
  const db = parseDate(b);
  if (!da || !db) return 0;
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}
export function weekday(s: string): number {
  const d = parseDate(s);
  return d ? d.getDay() : 0;
}
export const WEEKDAY_LABELS = ["日", "月", "火", "水", "木", "金", "土"];
export function shortDate(s: string): string {
  const d = parseDate(s);
  if (!d) return s;
  return `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAY_LABELS[d.getDay()]})`;
}
export function mondayOf(s: string): string {
  const w = weekday(s);
  return addDays(s, -((w + 6) % 7));
}

// ---------- 工程の基本計算 ----------
export function taskDuration(t: ScheduleTask): number {
  if (!parseDate(t.start) || !parseDate(t.end)) return 1;
  return Math.max(1, diffDays(t.start, t.end) + 1);
}
export function sortedTasks(tasks: ScheduleTask[]): ScheduleTask[] {
  return [...tasks].sort((a, b) => a.order - b.order || a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
}
export function taskForNode(tasks: ScheduleTask[], nodeId: string): ScheduleTask | undefined {
  return tasks.find((t) => t.nodeId === nodeId);
}
// 予定進捗（今日時点で進んでいるべき割合）
export function plannedProgress(t: ScheduleTask, today: string): number {
  const dur = taskDuration(t);
  const elapsed = diffDays(t.start, today) + 1;
  if (elapsed <= 0) return 0;
  if (elapsed >= dur) return 100;
  return Math.round((elapsed / dur) * 100);
}
// 遅延判定: 終了予定日を過ぎて未完了、または進捗が予定より遅れている
export function isDelayed(t: ScheduleTask, today: string): boolean {
  if (t.progress >= 100) return false;
  if (diffDays(t.end, today) > 0) return true;
  return t.progress < plannedProgress(t, today);
}
export function delayDays(t: ScheduleTask, today: string): number {
  if (t.progress >= 100) return 0;
  const over = diffDays(t.end, today);
  if (over > 0) return over;
  const planned = plannedProgress(t, today);
  if (t.progress < planned) return Math.max(1, Math.round(((planned - t.progress) / 100) * taskDuration(t)));
  return 0;
}
export function scheduleRange(tasks: ScheduleTask[], today: string): { start: string; end: string } {
  if (!tasks.length) return { start: addDays(today, -3), end: addDays(today, 10) };
  let start = tasks[0].start;
  let end = tasks[0].end;
  for (const t of tasks) {
    if (t.start < start) start = t.start;
    if (t.end > end) end = t.end;
  }
  if (today < start) start = today;
  if (today > end) end = today;
  return { start: addDays(start, -2), end: addDays(end, 3) };
}

// ---------- 循環チェック ----------
// taskId の前工程に predId を付けると循環するか
export function wouldCycle(tasks: ScheduleTask[], taskId: string, predId: string): boolean {
  if (taskId === predId) return true;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const seen = new Set<string>();
  const stack = [predId];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === taskId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    const t = byId.get(cur);
    if (t) stack.push(...t.predecessors);
  }
  return false;
}
export function successorsOf(tasks: ScheduleTask[], id: string): ScheduleTask[] {
  return tasks.filter((t) => t.predecessors.includes(id));
}

// ---------- 前工程連動（遅延の波及提案） ----------
export interface ShiftProposal {
  taskId: string;
  name: string;
  oldStart: string;
  oldEnd: string;
  newStart: string;
  newEnd: string;
}
// 変更後の tasks に対して、前工程の終了より前に開始している後工程をずらす提案を作る
export function computeShifts(tasks: ScheduleTask[], changedId: string): ShiftProposal[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const proposals: ShiftProposal[] = [];
  const shifted = new Map<string, { start: string; end: string }>();
  const queue = [changedId];
  const visited = new Set<string>();
  while (queue.length) {
    const curId = queue.shift()!;
    if (visited.has(curId)) continue;
    visited.add(curId);
    const cur = byId.get(curId);
    if (!cur) continue;
    const curEnd = shifted.get(curId)?.end ?? cur.end;
    for (const succ of successorsOf(tasks, curId)) {
      const sStart = shifted.get(succ.id)?.start ?? succ.start;
      const sEnd = shifted.get(succ.id)?.end ?? succ.end;
      // 後工程は前工程の終了翌日以降に開始するのが原則
      const earliest = addDays(curEnd, 1);
      if (diffDays(sStart, earliest) > 0) {
        const delta = diffDays(sStart, earliest);
        const ns = { start: addDays(sStart, delta), end: addDays(sEnd, delta) };
        shifted.set(succ.id, ns);
        const existing = proposals.find((p) => p.taskId === succ.id);
        if (existing) {
          existing.newStart = ns.start;
          existing.newEnd = ns.end;
        } else {
          proposals.push({ taskId: succ.id, name: succ.name, oldStart: succ.start, oldEnd: succ.end, newStart: ns.start, newEnd: ns.end });
        }
        queue.push(succ.id);
      }
    }
  }
  return proposals;
}
export function applyShifts(tasks: ScheduleTask[], proposals: ShiftProposal[]): ScheduleTask[] {
  const map = new Map(proposals.map((p) => [p.taskId, p]));
  return tasks.map((t) => {
    const p = map.get(t.id);
    return p ? { ...t, start: p.newStart, end: p.newEnd } : t;
  });
}

// ---------- ネットワーク図: イベント構築とCPM ----------
export interface NetEdge {
  taskId: string | null; // null = ダミー
  dummyId?: string;
  from: string;
  to: string;
  duration: number;
  name: string;
  critical: boolean;
  float: number;
}
export interface CpmResult {
  events: NetEvent[]; // 番号は numberOf で引く
  numberOf: Map<string, number>;
  earliest: Map<string, number>; // イベント最早時刻（日）
  latest: Map<string, number>; // イベント最遅時刻（日）
  edges: NetEdge[];
  criticalTaskIds: Set<string>;
  projectDuration: number;
  projectStart: string; // 日付換算の基準（最早の開始日）
  taskTimes: Map<string, { est: number; eft: number; lst: number; lft: number; float: number }>;
}

function topoTasks(tasks: ScheduleTask[]): ScheduleTask[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const indeg = new Map(tasks.map((t) => [t.id, 0]));
  for (const t of tasks) for (const p of t.predecessors) if (byId.has(p)) indeg.set(t.id, (indeg.get(t.id) || 0) + 1);
  const queue = tasks.filter((t) => (indeg.get(t.id) || 0) === 0).map((t) => t.id);
  const out: ScheduleTask[] = [];
  const seen = new Set<string>();
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(byId.get(id)!);
    for (const s of successorsOf(tasks, id)) {
      indeg.set(s.id, (indeg.get(s.id) || 0) - 1);
      if ((indeg.get(s.id) || 0) <= 0) queue.push(s.id);
    }
  }
  // 循環が残っていれば残りを末尾に（通常は編集時に防ぐ）
  for (const t of tasks) if (!seen.has(t.id)) out.push(t);
  return out;
}

// predecessors からイベント割り当てを作る（既存の位置は署名一致で引き継ぐ）
export function buildNetwork(tasksIn: ScheduleTask[], prev?: { events: NetEvent[]; dummies: NetDummy[] }): { tasks: ScheduleTask[]; events: NetEvent[]; dummies: NetDummy[] } {
  const tasks = topoTasks(tasksIn).map((t) => ({ ...t }));
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const events: NetEvent[] = [];
  const dummies: NetDummy[] = [];
  const newEvent = (): NetEvent => {
    const ev: NetEvent = { id: uid("ev"), x: 80, y: 80 };
    events.push(ev);
    return ev;
  };
  const startEv = newEvent();
  // 後工程集合が同じ作業は終了イベントを共有する
  const succKey = (t: ScheduleTask) => successorsOf(tasks, t.id).map((s) => s.id).sort().join(",");
  const headBySuccKey = new Map<string, string>();
  for (const t of tasks) {
    const preds = t.predecessors.filter((p) => byId.has(p)).map((p) => byId.get(p)!);
    if (!preds.length) {
      t.fromEvent = startEv.id;
    } else {
      const heads = [...new Set(preds.map((p) => p.toEvent!))];
      if (heads.length === 1) {
        t.fromEvent = heads[0];
      } else {
        const merge = newEvent();
        for (const h of heads) dummies.push({ id: uid("dm"), fromEvent: h, toEvent: merge.id });
        t.fromEvent = merge.id;
      }
    }
    const key = succKey(t);
    if (headBySuccKey.has(key)) {
      t.toEvent = headBySuccKey.get(key)!;
    } else {
      const ev = newEvent();
      t.toEvent = ev.id;
      headBySuccKey.set(key, ev.id);
    }
    // 同じ開始・終了イベントの並行矢印は重なって読めないため、専用イベント＋ダミーで分離する
    const parallel = tasks.some((o) => o !== t && o.fromEvent === t.fromEvent && o.toEvent === t.toEvent);
    if (parallel) {
      const own = newEvent();
      dummies.push({ id: uid("dm"), fromEvent: own.id, toEvent: t.toEvent! });
      t.toEvent = own.id;
    }
  }
  // 位置: 前回の署名（入ってくる作業ID集合＋出ていく作業ID集合）で引き継ぎ、なければ自動レイアウト
  const signature = (evId: string, ts: ScheduleTask[], dms: NetDummy[]) => {
    const inc = ts.filter((t) => t.toEvent === evId).map((t) => t.id).sort().join(",");
    const out = ts.filter((t) => t.fromEvent === evId).map((t) => t.id).sort().join(",");
    const dm = dms.filter((d) => d.toEvent === evId || d.fromEvent === evId).length;
    return `${inc}|${out}|${dm > 0 ? "d" : ""}`;
  };
  const prevBySig = new Map<string, NetEvent>();
  if (prev) {
    // 前回タスクの割り当ては現在の tasksIn 側にある
    for (const ev of prev.events) prevBySig.set(signature(ev.id, tasksIn, prev.dummies), ev);
  }
  const layout = layoutNetwork(tasks, events, dummies);
  for (const ev of events) {
    const old = prevBySig.get(signature(ev.id, tasks, dummies));
    if (old) {
      ev.x = old.x;
      ev.y = old.y;
    } else {
      const p = layout.get(ev.id);
      if (p) {
        ev.x = p.x;
        ev.y = p.y;
      }
    }
  }
  return { tasks, events, dummies };
}

// 層分け自動レイアウト（左→右）
export function layoutNetwork(tasks: ScheduleTask[], events: NetEvent[], dummies: NetDummy[]): Map<string, { x: number; y: number }> {
  const layer = new Map<string, number>();
  const edges: { from: string; to: string }[] = [
    ...tasks.filter((t) => t.fromEvent && t.toEvent).map((t) => ({ from: t.fromEvent!, to: t.toEvent! })),
    ...dummies.map((d) => ({ from: d.fromEvent, to: d.toEvent })),
  ];
  for (const ev of events) layer.set(ev.id, 0);
  for (let i = 0; i < events.length + 2; i++) {
    let changed = false;
    for (const e of edges) {
      const want = (layer.get(e.from) || 0) + 1;
      if (want > (layer.get(e.to) || 0)) {
        layer.set(e.to, want);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const byLayer = new Map<number, NetEvent[]>();
  for (const ev of events) {
    const l = layer.get(ev.id) || 0;
    if (!byLayer.has(l)) byLayer.set(l, []);
    byLayer.get(l)!.push(ev);
  }
  const pos = new Map<string, { x: number; y: number }>();
  for (const [l, evs] of byLayer) {
    evs.forEach((ev, i) => pos.set(ev.id, { x: 70 + l * 190, y: 90 + i * 130 }));
  }
  return pos;
}

export function computeCpm(doc: FlowDoc): CpmResult | null {
  const tasks = doc.tasks || [];
  if (!tasks.length) return null;
  const events = doc.network?.events || [];
  const dummies = doc.network?.dummies || [];
  if (!events.length || tasks.some((t) => !t.fromEvent || !t.toEvent)) return null;
  const evIds = events.map((e) => e.id);
  const edges: NetEdge[] = [
    ...tasks.map((t) => ({ taskId: t.id as string | null, from: t.fromEvent!, to: t.toEvent!, duration: taskDuration(t), name: t.name, critical: false, float: 0 })),
    ...dummies.map((d) => ({ taskId: null, dummyId: d.id, from: d.fromEvent, to: d.toEvent, duration: 0, name: "", critical: false, float: 0 })),
  ];
  // 前進計算
  const earliest = new Map<string, number>(evIds.map((id) => [id, 0]));
  for (let i = 0; i < evIds.length + 2; i++) {
    let changed = false;
    for (const e of edges) {
      const v = (earliest.get(e.from) || 0) + e.duration;
      if (v > (earliest.get(e.to) || 0)) {
        earliest.set(e.to, v);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const projectDuration = Math.max(...evIds.map((id) => earliest.get(id) || 0));
  // 後退計算
  const latest = new Map<string, number>(evIds.map((id) => [id, projectDuration]));
  for (let i = 0; i < evIds.length + 2; i++) {
    let changed = false;
    for (const e of edges) {
      const v = (latest.get(e.to) ?? projectDuration) - e.duration;
      if (v < (latest.get(e.from) ?? projectDuration)) {
        latest.set(e.from, v);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const criticalTaskIds = new Set<string>();
  const taskTimes = new Map<string, { est: number; eft: number; lst: number; lft: number; float: number }>();
  for (const e of edges) {
    const est = earliest.get(e.from) || 0;
    const lft = latest.get(e.to) ?? projectDuration;
    e.float = lft - est - e.duration;
    e.critical = e.float === 0;
    if (e.taskId) {
      if (e.critical) criticalTaskIds.add(e.taskId);
      taskTimes.set(e.taskId, { est, eft: est + e.duration, lst: lft - e.duration, lft, float: e.float });
    }
  }
  // イベント番号: 層→y順
  const layerPos = layoutNetwork(tasks, events, dummies);
  const ordered = [...events].sort((a, b) => {
    const la = layerPos.get(a.id)?.x || 0;
    const lb = layerPos.get(b.id)?.x || 0;
    if (la !== lb) return la - lb;
    return a.y - b.y;
  });
  const numberOf = new Map<string, number>(ordered.map((e, i) => [e.id, i + 1]));
  const projectStart = tasks.reduce((m, t) => (t.start < m ? t.start : m), tasks[0].start);
  return { events, numberOf, earliest, latest, edges, criticalTaskIds, projectDuration, projectStart, taskTimes };
}

// ネットワーク編集後: ESTから開始日を再計算（所要日数は維持）
export function syncDatesFromCpm(tasks: ScheduleTask[], cpm: CpmResult): ScheduleTask[] {
  return tasks.map((t) => {
    const times = cpm.taskTimes.get(t.id);
    if (!times) return t;
    const start = addDays(cpm.projectStart, times.est);
    const end = addDays(start, taskDuration(t) - 1);
    return { ...t, start, end };
  });
}

// ---------- A4横 工程表SVG ----------
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function buildScheduleSvg(doc: FlowDoc, opts: { weekOnly?: boolean; today?: string } = {}): string {
  const today = opts.today || todayStr();
  const tasks = sortedTasks(doc.tasks || []);
  const cpm = computeCpm(doc);
  let range = scheduleRange(tasks, today);
  if (opts.weekOnly) {
    const mon = mondayOf(today);
    range = { start: mon, end: addDays(mon, 6) };
  }
  const days = diffDays(range.start, range.end) + 1;
  const W = 1123; // A4横 96dpi
  const H = 794;
  const nameW = 190;
  const top = 92;
  const chartW = W - nameW - 36;
  const dayW = chartW / days;
  const rowH = Math.min(44, Math.max(24, (H - top - 60) / Math.max(1, tasks.length)));
  const x0 = 18 + nameW;
  const xOf = (date: string) => x0 + diffDays(range.start, date) * dayW;
  let body = "";
  body += `<text x="18" y="36" font-size="24" font-weight="bold" fill="#0f172a">${esc(doc.title)} 工程表${opts.weekOnly ? "（今週）" : ""}</text>`;
  body += `<text x="18" y="62" font-size="13" fill="#475569">${shortDate(range.start)} 〜 ${shortDate(range.end)}　作成日 ${shortDate(today)}${cpm ? `　全工期 ${cpm.projectDuration}日` : ""}</text>`;
  // 日付ヘッダー
  for (let i = 0; i < days; i++) {
    const d = addDays(range.start, i);
    const x = x0 + i * dayW;
    const w = weekday(d);
    if (w === 0 || w === 6) body += `<rect x="${x}" y="${top - 34}" width="${dayW}" height="${tasks.length * rowH + 34}" fill="#f1f5f9"/>`;
    body += `<line x1="${x}" y1="${top - 34}" x2="${x}" y2="${top + tasks.length * rowH}" stroke="#e2e8f0" stroke-width="1"/>`;
    if (dayW >= 13) {
      const dd = parseDate(d)!;
      body += `<text x="${x + dayW / 2}" y="${top - 20}" font-size="11" text-anchor="middle" fill="${w === 0 ? "#dc2626" : w === 6 ? "#2563eb" : "#334155"}">${dd.getDate()}</text>`;
      body += `<text x="${x + dayW / 2}" y="${top - 6}" font-size="10" text-anchor="middle" fill="#64748b">${WEEKDAY_LABELS[w]}</text>`;
    } else if (w === 1) {
      const dd = parseDate(d)!;
      body += `<text x="${x + 2}" y="${top - 8}" font-size="10" fill="#334155">${dd.getMonth() + 1}/${dd.getDate()}</text>`;
    }
  }
  body += `<line x1="${x0 + days * dayW}" y1="${top - 34}" x2="${x0 + days * dayW}" y2="${top + tasks.length * rowH}" stroke="#e2e8f0"/>`;
  // 行
  tasks.forEach((t, i) => {
    const y = top + i * rowH;
    const delayed = isDelayed(t, today);
    const critical = cpm?.criticalTaskIds.has(t.id);
    body += `<line x1="18" y1="${y + rowH}" x2="${W - 18}" y2="${y + rowH}" stroke="#e2e8f0"/>`;
    body += `<text x="18" y="${y + rowH / 2 + 5}" font-size="13" font-weight="${delayed ? "bold" : "normal"}" fill="${delayed ? "#dc2626" : "#0f172a"}">${esc(t.name)}${critical ? " ★" : ""}</text>`;
    const bx = Math.max(x0, xOf(t.start));
    const bx2 = Math.min(x0 + days * dayW, xOf(t.end) + dayW);
    if (bx2 > bx) {
      const bh = Math.min(20, rowH - 8);
      const by = y + (rowH - bh) / 2;
      body += `<rect x="${bx}" y="${by}" width="${bx2 - bx}" height="${bh}" rx="4" fill="${t.color}" fill-opacity="0.25" stroke="${delayed ? "#dc2626" : t.color}" stroke-width="${critical ? 2.5 : 1.2}"/>`;
      const pw = ((bx2 - bx) * t.progress) / 100;
      if (pw > 0) body += `<rect x="${bx}" y="${by}" width="${pw}" height="${bh}" rx="4" fill="${t.color}"/>`;
      body += `<text x="${bx + 5}" y="${by + bh / 2 + 4}" font-size="11" font-weight="bold" fill="${t.progress > 12 ? "#ffffff" : "#0f172a"}">${t.progress}%</text>`;
      if (delayed) body += `<text x="${bx2 + 6}" y="${by + bh / 2 + 4}" font-size="11" font-weight="bold" fill="#dc2626">遅れ${delayDays(t, today)}日</text>`;
    }
  });
  // 今日ライン
  if (today >= range.start && today <= range.end) {
    const tx = xOf(today) + dayW / 2;
    body += `<line x1="${tx}" y1="${top - 34}" x2="${tx}" y2="${top + tasks.length * rowH}" stroke="#dc2626" stroke-width="2"/>`;
    body += `<text x="${tx}" y="${top + tasks.length * rowH + 18}" font-size="11" font-weight="bold" text-anchor="middle" fill="#dc2626">今日</text>`;
  }
  body += `<text x="18" y="${H - 14}" font-size="11" fill="#64748b">★＝クリティカルパス　赤＝遅延工程　バーの塗り＝進捗</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#ffffff"/>${body}</svg>`;
}

// ---------- A4横 ネットワーク図SVG ----------
export function buildNetworkSvg(doc: FlowDoc, opts: { showTimes?: boolean } = {}): string {
  const cpm = computeCpm(doc);
  const W = 1123;
  const H = 794;
  let body = `<text x="18" y="36" font-size="24" font-weight="bold" fill="#0f172a">${esc(doc.title)} ネットワーク図</text>`;
  if (!cpm) {
    body += `<text x="18" y="80" font-size="15" fill="#475569">工程がまだありません。</text>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#ffffff"/>${body}</svg>`;
  }
  body += `<text x="18" y="62" font-size="13" fill="#475569">全工期 ${cpm.projectDuration}日（${shortDate(cpm.projectStart)}開始）　赤＝クリティカルパス　点線＝ダミー作業</text>`;
  const evById = new Map(cpm.events.map((e) => [e.id, e]));
  const xs = cpm.events.map((e) => e.x);
  const ys = cpm.events.map((e) => e.y);
  const minX = Math.min(...xs) - 60;
  const minY = Math.min(...ys) - 70;
  const maxX = Math.max(...xs) + 60;
  const maxY = Math.max(...ys) + 80;
  const scale = Math.min((W - 36) / (maxX - minX), (H - 130) / (maxY - minY));
  const px = (x: number) => 18 + (x - minX) * scale;
  const py = (y: number) => 84 + (y - minY) * scale;
  const R = 24 * Math.max(0.7, Math.min(1.2, scale));
  // 矢印（同じ開始イベントの矢印はラベルを上下に振り分ける）
  const fromCount = new Map<string, number>();
  for (const e of cpm.edges) {
    const a = evById.get(e.from)!;
    const b = evById.get(e.to)!;
    const x1 = px(a.x);
    const y1 = py(a.y);
    const x2 = px(b.x);
    const y2 = py(b.y);
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const sx = x1 + Math.cos(ang) * R;
    const sy = y1 + Math.sin(ang) * R;
    const ex = x2 - Math.cos(ang) * (R + 4);
    const ey = y2 - Math.sin(ang) * (R + 4);
    const col = e.critical ? "#dc2626" : "#0f172a";
    const wdt = e.critical ? 3.5 : 2;
    const dash = e.taskId ? "" : ` stroke-dasharray="7 5"`;
    body += `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width="${wdt}"${dash} marker-end="url(#narr${e.critical ? "R" : ""})"/>`;
    if (e.taskId) {
      const lt = Math.abs(b.x - a.x) > 260 ? 0.3 : 0.5;
      const mx = sx + (ex - sx) * lt;
      const my = sy + (ey - sy) * lt;
      const nth = fromCount.get(e.from) || 0;
      fromCount.set(e.from, nth + 1);
      const below = nth % 2 === 1;
      const nameY = below ? my + 20 : my - 8;
      const durY = below ? my + 36 : my + 16;
      body += `<text x="${mx}" y="${nameY}" font-size="13" font-weight="bold" text-anchor="middle" fill="${col}">${esc(e.name)}</text>`;
      body += `<text x="${mx}" y="${durY}" font-size="12" text-anchor="middle" fill="${col}">${e.duration}日${e.float > 0 ? `（余裕${e.float}日）` : ""}</text>`;
    }
  }
  // イベント
  for (const ev of cpm.events) {
    const x = px(ev.x);
    const y = py(ev.y);
    body += `<circle cx="${x}" cy="${y}" r="${R}" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>`;
    body += `<text x="${x}" y="${y + 6}" font-size="17" font-weight="bold" text-anchor="middle" fill="#0f172a">${cpm.numberOf.get(ev.id)}</text>`;
    if (opts.showTimes !== false) {
      body += `<text x="${x}" y="${y + R + 16}" font-size="11" text-anchor="middle" fill="#475569">早${cpm.earliest.get(ev.id)} / 遅${cpm.latest.get(ev.id)}</text>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><marker id="narr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#0f172a"/></marker><marker id="narrR" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#dc2626"/></marker></defs><rect width="${W}" height="${H}" fill="#ffffff"/>${body}</svg>`;
}

// ---------- PC形式への変換（表＋バー図形＋ネットワーク図形） ----------
type Obj = Record<string, unknown>;

export function scheduleToPcObjects(doc: FlowDoc, originY: number, today: string): Obj[] {
  const tasks = sortedTasks(doc.tasks || []);
  if (!tasks.length) return [];
  const cpm = computeCpm(doc);
  const objs: Obj[] = [];
  const mark = { mobileSchedule: true };
  const x0 = 60;
  let y = originY;
  objs.push({ ...mark, type: "text", x: x0, y: y + 22, text: `工程表（${doc.title}）`, color: "#0f172a", fontSize: 22, fontBold: true, textBoxStyle: "none", opacity: 100 });
  y += 36;
  // 表オブジェクト（工程名・開始・終了・進捗・状態）
  const cells: string[][] = [["工程名", "開始", "終了", "進捗", "状態"]];
  for (const t of tasks) {
    const delayed = isDelayed(t, today);
    const critical = cpm?.criticalTaskIds.has(t.id);
    cells.push([t.name, shortDate(t.start), shortDate(t.end), `${t.progress}%`, t.progress >= 100 ? "完了" : delayed ? `遅れ${delayDays(t, today)}日` : critical ? "CP" : "進行中"]);
  }
  const rows = cells.length;
  const cols = 5;
  objs.push({ ...mark, type: "table", x: x0, y, w: cols * 130, h: rows * 34, rows, cols, cells, headerBgColor: "#dbeafe", cellStyles: {}, color: "#0f172a", opacity: 100 });
  y += rows * 34 + 28;
  // バーチャート（rect＋text）
  const range = scheduleRange(tasks, today);
  const days = diffDays(range.start, range.end) + 1;
  const nameW = 180;
  const dayW = Math.max(14, Math.min(34, 760 / days));
  const rowH = 30;
  const cx0 = x0 + nameW;
  for (let i = 0; i < days; i++) {
    const d = addDays(range.start, i);
    const dd = parseDate(d)!;
    if (dayW >= 16 || weekday(d) === 1) {
      objs.push({ ...mark, type: "text", x: Math.round(cx0 + i * dayW), y: y + 14, text: `${dd.getDate()}`, color: "#475569", fontSize: 12, fontBold: false, textBoxStyle: "none", opacity: 100 });
    }
  }
  y += 20;
  tasks.forEach((t, i) => {
    const ry = y + i * rowH;
    const delayed = isDelayed(t, today);
    objs.push({ ...mark, type: "text", x: x0, y: ry + 18, text: t.name, color: delayed ? "#dc2626" : "#0f172a", fontSize: 14, fontBold: delayed, textBoxStyle: "none", opacity: 100 });
    const bx = cx0 + diffDays(range.start, t.start) * dayW;
    const bw = taskDuration(t) * dayW;
    objs.push({ ...mark, type: "rect", x: Math.round(bx), y: ry + 5, w: Math.round(bw), h: 18, color: delayed ? "#dc2626" : t.color, strokeWidth: 2, lineStyle: "solid", fillTint: true, opacity: 100 });
    if (t.progress > 0) objs.push({ ...mark, type: "rect", x: Math.round(bx), y: ry + 5, w: Math.round((bw * t.progress) / 100), h: 18, color: t.color, strokeWidth: 2, lineStyle: "solid", fillTint: true, opacity: 100 });
    objs.push({ ...mark, type: "text", x: Math.round(bx + bw + 6), y: ry + 18, text: `${t.progress}%`, color: "#0f172a", fontSize: 13, fontBold: true, textBoxStyle: "none", opacity: 100 });
  });
  if (today >= range.start && today <= range.end) {
    const tx = cx0 + diffDays(range.start, today) * dayW + dayW / 2;
    objs.push({ ...mark, type: "polyline", points: [{ x: Math.round(tx), y: y - 16 }, { x: Math.round(tx), y: y + tasks.length * rowH }], color: "#dc2626", strokeWidth: 2.5, lineStyle: "solid", arrowStart: "none", arrowEnd: "none", opacity: 100 });
    objs.push({ ...mark, type: "text", x: Math.round(tx - 14), y: y + tasks.length * rowH + 16, text: "今日", color: "#dc2626", fontSize: 13, fontBold: true, textBoxStyle: "none", opacity: 100 });
  }
  y += tasks.length * rowH + 44;
  // ネットワーク図（circle＋polyline＋text）
  if (cpm) {
    objs.push({ ...mark, type: "text", x: x0, y: y + 22, text: `ネットワーク図（全工期${cpm.projectDuration}日）`, color: "#0f172a", fontSize: 22, fontBold: true, textBoxStyle: "none", opacity: 100 });
    y += 40;
    const evById = new Map(cpm.events.map((e) => [e.id, e]));
    const minX = Math.min(...cpm.events.map((e) => e.x));
    const minY = Math.min(...cpm.events.map((e) => e.y));
    const R = 26;
    const px = (v: number) => x0 + (v - minX) + R;
    const py = (v: number) => y + (v - minY) + R;
    for (const e of cpm.edges) {
      const a = evById.get(e.from)!;
      const b = evById.get(e.to)!;
      const col = e.critical ? "#dc2626" : "#0f172a";
      objs.push({ ...mark, type: "polyline", points: [{ x: Math.round(px(a.x)), y: Math.round(py(a.y)) }, { x: Math.round(px(b.x)), y: Math.round(py(b.y)) }], color: col, strokeWidth: e.critical ? 4 : 2.5, lineStyle: e.taskId ? "solid" : "dashed", arrowStart: "none", arrowEnd: "filled", opacity: 100 });
      if (e.taskId) {
        const mx = (px(a.x) + px(b.x)) / 2;
        const my = (py(a.y) + py(b.y)) / 2;
        objs.push({ ...mark, type: "text", x: Math.round(mx - 40), y: Math.round(my - 8), text: `${e.name} ${e.duration}日`, color: col, fontSize: 14, fontBold: true, textBoxStyle: "solid", opacity: 100 });
      }
    }
    for (const ev of cpm.events) {
      objs.push({ ...mark, type: "circle", x: Math.round(px(ev.x) - R), y: Math.round(py(ev.y) - R), w: R * 2, h: R * 2, color: "#0f172a", strokeWidth: 2.5, lineStyle: "solid", fillTint: false, opacity: 100 });
      objs.push({ ...mark, type: "text", x: Math.round(px(ev.x) - 8), y: Math.round(py(ev.y) + 6), text: `${cpm.numberOf.get(ev.id)}`, color: "#0f172a", fontSize: 17, fontBold: true, textBoxStyle: "none", opacity: 100 });
      objs.push({ ...mark, type: "text", x: Math.round(px(ev.x) - 30), y: Math.round(py(ev.y) + R + 16), text: `早${cpm.earliest.get(ev.id)}/遅${cpm.latest.get(ev.id)}`, color: "#475569", fontSize: 12, fontBold: false, textBoxStyle: "none", opacity: 100 });
    }
  }
  return objs;
}
