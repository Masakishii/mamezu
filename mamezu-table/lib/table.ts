// 表（DrawEl table / PC版 table）の数式評価とセル配置計算。
// 数式は PC版 evaluateTableCell と同仕様（SUM/AVERAGE/MIN/MAX/COUNT・セル参照・四則演算）。

import type { TableBorders, TableCellType, TableMerge } from "./types";

export interface TableLike {
  rows?: number;
  cols?: number;
  cells?: string[][];
  cellTypes?: Record<string, TableCellType>;
  merges?: TableMerge[];
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

/** セルの表示値を評価する（= で始まる数式は計算、それ以外はそのまま） */
export function evaluateTableCell(tbl: TableLike, r: number, c: number, visited: Set<string> = new Set()): string {
  const raw = String(tbl.cells?.[r]?.[c] ?? "");
  if (!raw.startsWith("=")) return raw;
  const key = `${r}_${c}`;
  if (visited.has(key)) return "#LOOP";
  visited.add(key);
  try {
    let exprRaw = raw.slice(1).trim();
    // COUNTIF(範囲,"文字列") は文字列の大文字小文字を保つため先に評価
    exprRaw = exprRaw.replace(/COUNTIF\(\s*([A-Za-z]+\d+)\s*:\s*([A-Za-z]+\d+)\s*,\s*"([^"]*)"\s*\)/gi, (_m, a: string, b: string, cond: string) => {
      const m1 = a.match(/^([A-Za-z]+)(\d+)$/)!, m2 = b.match(/^([A-Za-z]+)(\d+)$/)!;
      const c1 = colLettersToIndex(m1[1].toUpperCase()), r1 = Number(m1[2]) - 1;
      const c2 = colLettersToIndex(m2[1].toUpperCase()), r2 = Number(m2[2]) - 1;
      let n = 0;
      for (let rr = Math.min(r1, r2); rr <= Math.max(r1, r2); rr++)
        for (let cc = Math.min(c1, c2); cc <= Math.max(c1, c2); cc++)
          if (evaluateTableCell(tbl, rr, cc, new Set(visited)) === cond) n++;
      return String(n);
    });
    let expr = exprRaw.toUpperCase();
    const getNum = (rr: number, cc: number): number => {
      const v = parseFloat(evaluateTableCell(tbl, rr, cc, new Set(visited)));
      return isNaN(v) ? 0 : v;
    };
    const expandRange = (a: string, b: string): number[] => {
      const m1 = a.match(/^([A-Z]+)(\d+)$/);
      const m2 = b.match(/^([A-Z]+)(\d+)$/);
      if (!m1 || !m2) return [];
      const c1 = colLettersToIndex(m1[1]);
      const r1 = Number(m1[2]) - 1;
      const c2 = colLettersToIndex(m2[1]);
      const r2 = Number(m2[2]) - 1;
      const vals: number[] = [];
      for (let rr = Math.min(r1, r2); rr <= Math.max(r1, r2); rr++) {
        for (let cc = Math.min(c1, c2); cc <= Math.max(c1, c2); cc++) vals.push(getNum(rr, cc));
      }
      return vals;
    };
    expr = expr.replace(/(COUNTCHECK|PROGRESS)\(([A-Z]+\d+):([A-Z]+\d+)\)/g, (_m, fn: string, p1: string, p2: string) => {
      const m1 = p1.match(/^([A-Z]+)(\d+)$/)!, m2 = p2.match(/^([A-Z]+)(\d+)$/)!;
      const c1 = colLettersToIndex(m1[1]), r1 = Number(m1[2]) - 1;
      const c2 = colLettersToIndex(m2[1]), r2 = Number(m2[2]) - 1;
      let done = 0, total = 0;
      for (let rr = Math.min(r1, r2); rr <= Math.max(r1, r2); rr++)
        for (let cc = Math.min(c1, c2); cc <= Math.max(c1, c2); cc++) {
          const t = tbl.cellTypes?.[`${rr}_${cc}`];
          if (t?.kind === "check") { if (t.state !== 2) total++; if (t.state === 1) done++; }
        }
      if (fn === "COUNTCHECK") return String(done);
      return String(total ? Math.round((done / total) * 1000) / 10 : 0);
    });
    expr = expr.replace(/(SUM|AVERAGE|AVG|MIN|MAX|COUNT)\(([A-Z]+\d+):([A-Z]+\d+)\)/g, (_m, fn: string, p1: string, p2: string) => {
      const vals = expandRange(p1, p2);
      if (!vals.length) return "0";
      if (fn === "SUM") return String(vals.reduce((a, b) => a + b, 0));
      if (fn === "AVERAGE" || fn === "AVG") return String(vals.reduce((a, b) => a + b, 0) / vals.length);
      if (fn === "MIN") return String(Math.min(...vals));
      if (fn === "MAX") return String(Math.max(...vals));
      if (fn === "COUNT") return String(vals.length);
      return "0";
    });
    expr = expr.replace(/([A-Z]+)(\d+)/g, (_m, colL: string, rowN: string) => String(getNum(Number(rowN) - 1, colLettersToIndex(colL))));
    if (!/^[0-9+\-*/().\s]+$/.test(expr)) return raw;
    const val = Function(`"use strict"; return (${expr});`)() as number;
    return Number.isFinite(val) ? String(Math.round(val * 100) / 100) : "#ERR";
  } catch {
    return "#ERR";
  }
}

/** 比率配列から各区間の開始位置と幅を求める（比率未指定・不正は等分） */
export function ratioSpans(total: number, count: number, ratios?: number[]): { start: number; size: number }[] {
  const n = Math.max(1, count);
  let rs = ratios && ratios.length === n ? ratios.map((r) => (typeof r === "number" && r > 0 ? r : 1)) : new Array(n).fill(1);
  const sum = rs.reduce((a, b) => a + b, 0) || n;
  const out: { start: number; size: number }[] = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const size = (total * rs[i]) / sum;
    out.push({ start: acc, size });
    acc += size;
  }
  return out;
}

/** cells を rows×cols に整える（不足は空文字、余分は切り捨て） */
export function normalizeCells(cells: string[][] | undefined, rows: number, cols: number): string[][] {
  const out: string[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: string[] = [];
    for (let c = 0; c < cols; c++) row.push(String(cells?.[r]?.[c] ?? ""));
    out.push(row);
  }
  return out;
}

// ---- 表入り版ヘルパー ----
export function mergeAt(merges: TableMerge[] | undefined, r: number, c: number): TableMerge | undefined {
  return (merges || []).find((m) => r >= m.r && r < m.r + m.rs && c >= m.c && c < m.c + m.cs);
}
export function isMergeCovered(merges: TableMerge[] | undefined, r: number, c: number): boolean {
  const m = mergeAt(merges, r, c);
  return !!m && !(m.r === r && m.c === c);
}
/** 行・列の挿入/削除に合わせて merges / cellStyles / cellTypes のキーを追従させる */
export function remapTableMeta<T extends { merges?: TableMerge[]; cellStyles?: Record<string, unknown>; cellTypes?: Record<string, unknown> }>(
  el: T, axis: "row" | "col", op: "insert" | "delete", index: number
): Partial<T> {
  const shiftKey = (key: string): string | null => {
    const [r, c] = key.split("_").map(Number);
    if (axis === "row") {
      if (op === "delete" && r === index) return null;
      return `${op === "insert" && r > index ? r + 1 : op === "delete" && r > index ? r - 1 : r}_${c}`;
    }
    if (op === "delete" && c === index) return null;
    return `${r}_${op === "insert" && c > index ? c + 1 : op === "delete" && c > index ? c - 1 : c}`;
  };
  const remapRec = (rec?: Record<string, unknown>) => {
    if (!rec) return undefined;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rec)) { const nk = shiftKey(k); if (nk) out[nk] = v; }
    return out;
  };
  const merges = (el.merges || []).flatMap((m) => {
    const start = axis === "row" ? m.r : m.c;
    const span = axis === "row" ? m.rs : m.cs;
    let ns = start, nspan = span;
    if (op === "insert") { if (index < start) ns = start + 1; else if (index < start + span - 1) nspan = span + 1; }
    else { if (index < start) ns = start - 1; else if (index < start + span) nspan = span - 1; }
    if (nspan < 1 || (nspan === 1 && (axis === "row" ? m.cs : m.rs) === 1)) return [];
    return [axis === "row" ? { ...m, r: ns, rs: nspan } : { ...m, c: ns, cs: nspan }];
  });
  return { merges, cellStyles: remapRec(el.cellStyles), cellTypes: remapRec(el.cellTypes) } as Partial<T>;
}
export const BORDER_PRESETS: Record<string, { label: string; borders: TableBorders }> = {
  standard: { label: "標準", borders: {} },
  submit: { label: "提出用", borders: { outer: { width: 2.5, style: "solid" }, inner: { width: 0.75, style: "solid" }, headerBottom: { width: 2.5, style: "solid" } } },
  none: { label: "格子なし", borders: { outer: { width: 1.4, style: "solid" }, inner: { width: 0, style: "solid" } } },
  headerOnly: { label: "見出し下線のみ", borders: { outer: { width: 0, style: "solid" }, innerV: { width: 0, style: "solid" }, innerH: { width: 0.75, style: "solid" }, headerBottom: { width: 2.5, style: "solid" } } },
  bold: { label: "全格子太線", borders: { outer: { width: 4, style: "solid" }, inner: { width: 2.5, style: "solid" }, headerBottom: { width: 4, style: "solid" } } },
};
export function borderDash(style: string, w: number): string | undefined {
  return style === "dashed" ? `${w * 3.4} ${w * 2.2}` : style === "dotted" ? `0.1 ${w * 2.4}` : undefined;
}
