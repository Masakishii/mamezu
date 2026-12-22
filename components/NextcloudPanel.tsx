"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  clearNcSettings,
  emptyNcSettings,
  loadNcSettings,
  ncSettingsComplete,
  ncSettingsMissing,
  saveNcSettings,
  type NcSettings,
} from "@/lib/ncSettings";

interface NcStatus {
  configured: boolean;
  missing: string[];
  url: string;
  user: string;
  dir: string;
}

interface NcFile {
  name: string;
  size: number;
  modified: string;
}

interface Props {
  mode: "home" | "editor";
  docTitle?: string;
  getSheetsJson?: () => string | null;
  onImport: (parsed: unknown, fileName: string) => void;
  onSaved?: (name: string) => void;
  autosave?: boolean;
  onAutosaveChange?: (v: boolean) => void;
  autosaveStatus?: string;
  currentFile?: string;
  showToast: (msg: string) => void;
}

function fmtSize(n: number): string {
  if (!n) return "-";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function fmtDate(iso: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "-" : d.toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function defaultName(title?: string): string {
  const base = (title || "mamezu").replace(/[\\/:*?"<>|]/g, "_").trim() || "mamezu";
  return base.endsWith(".json") ? base : `${base}.json`;
}

export default function NextcloudPanel(props: Props) {
  const { mode, docTitle, getSheetsJson, onImport, onSaved, autosave, onAutosaveChange, autosaveStatus, currentFile, showToast } = props;
  const [envStatus, setEnvStatus] = useState<NcStatus | null>(null);
  const [statusErr, setStatusErr] = useState("");
  const [saved, setSaved] = useState<NcSettings>({ ...emptyNcSettings });
  const [form, setForm] = useState<NcSettings>({ ...emptyNcSettings });
  const [showSettings, setShowSettings] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState("");
  const [files, setFiles] = useState<NcFile[]>([]);
  const [listErr, setListErr] = useState("");
  const [busy, setBusy] = useState("");
  const [query, setQuery] = useState("");
  const [saveName, setSaveName] = useState("");
  const [testMsg, setTestMsg] = useState("");
  const nameTouched = useRef(false);

  const browserComplete = ncSettingsComplete(saved);
  const source: "browser" | "env" | "none" = browserComplete ? "browser" : envStatus?.configured ? "env" : "none";
  const display = browserComplete
    ? { url: saved.url, user: saved.user, dir: saved.dir }
    : envStatus
      ? { url: envStatus.url, user: envStatus.user, dir: envStatus.dir }
      : null;

  // ブラウザ設定が揃っているときだけ接続情報を送る（無ければサーバ側 .env に任せる）
  // cfg=null は「接続情報を送らない」明示指定（設定削除直後など）
  const ncBody = useCallback(
    (extra: Record<string, unknown> = {}, cfg?: NcSettings | null): Record<string, unknown> => {
      const use = cfg === null ? undefined : (cfg ?? (browserComplete ? saved : undefined));
      return use ? { ...extra, nc: use } : extra;
    },
    [browserComplete, saved]
  );

  useEffect(() => {
    if (!nameTouched.current) setSaveName(currentFile || defaultName(docTitle));
  }, [docTitle, currentFile]);

  const loadList = useCallback(
    async (cfg?: NcSettings | null) => {
      setBusy("list");
      setListErr("");
      try {
        const res = await fetch("/api/nextcloud/list", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(ncBody({}, cfg)),
        });
        const j = await res.json();
        if (!res.ok || !j.ok) throw new Error(j.error || "一覧を取得できませんでした");
        setFiles(j.files as NcFile[]);
      } catch (e) {
        setListErr(e instanceof Error ? e.message : "一覧を取得できませんでした");
      } finally {
        setBusy("");
      }
    },
    [ncBody]
  );

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/nextcloud/status");
      const j = await res.json();
      if (!res.ok || !j.ok) throw new Error(j.error || "状態を取得できませんでした");
      setEnvStatus(j as NcStatus);
      setStatusErr("");
      return j as NcStatus;
    } catch (e) {
      setStatusErr(e instanceof Error ? e.message : "状態を取得できませんでした");
      return null;
    }
  }, []);

  useEffect(() => {
    const s = loadNcSettings();
    setSaved(s);
    setForm(s);
    loadStatus().then((env) => {
      if (ncSettingsComplete(s)) {
        loadList(s);
      } else if (env?.configured) {
        // ブラウザ未設定でもサーバ設定があれば一覧を出す。フォームにはURL等だけ下書きする
        setForm((f) => ({ ...f, url: f.url || env.url, user: f.user || env.user, dir: env.dir || f.dir }));
        loadList();
      }
    });
    // 初期表示のみ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runTest = useCallback(
    async (cfg?: NcSettings): Promise<boolean> => {
      setBusy("test");
      setTestMsg("");
      try {
        const res = await fetch("/api/nextcloud/test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(ncBody({}, cfg)),
        });
        const j = await res.json();
        if (!res.ok || !j.ok) throw new Error(j.error || "接続テストに失敗しました");
        setTestMsg("接続できました");
        showToast("Nextcloudへ接続できました");
        loadList(cfg);
        return true;
      } catch (e) {
        setTestMsg(e instanceof Error ? e.message : "接続テストに失敗しました");
        return false;
      } finally {
        setBusy("");
      }
    },
    [loadList, ncBody, showToast]
  );

  const saveSettings = useCallback(() => {
    const missing = ncSettingsMissing(form);
    if (missing.length > 0) {
      setSettingsMsg(`入力が不足しています（${missing.join(" / ")}）`);
      return;
    }
    const s: NcSettings = { url: form.url.trim().replace(/\/+$/, ""), user: form.user.trim(), appPassword: form.appPassword, dir: form.dir.trim() || "Mamezu" };
    saveNcSettings(s);
    setSaved(s);
    setForm(s);
    setSettingsMsg("接続設定をこのブラウザに保存しました");
    showToast("Nextcloudの接続設定を保存しました");
    loadList(s);
  }, [form, loadList, showToast]);

  const testSettings = useCallback(async () => {
    const missing = ncSettingsMissing(form);
    if (missing.length > 0) {
      setSettingsMsg(`入力が不足しています（${missing.join(" / ")}）`);
      return;
    }
    const s: NcSettings = { url: form.url.trim().replace(/\/+$/, ""), user: form.user.trim(), appPassword: form.appPassword, dir: form.dir.trim() || "Mamezu" };
    const ok = await runTest(s);
    setSettingsMsg(ok ? "接続できました。「保存」でこのブラウザに保存できます" : "接続できませんでした。入力内容を確認してください");
  }, [form, runTest]);

  const clearSettings = useCallback(() => {
    clearNcSettings();
    setSaved({ ...emptyNcSettings });
    setForm({ ...emptyNcSettings });
    setSettingsMsg("ブラウザに保存した接続設定を削除しました");
    showToast("ブラウザの接続設定を削除しました");
    if (envStatus?.configured) {
      loadList(null);
    } else {
      setFiles([]);
    }
  }, [envStatus, loadList, showToast]);

  const doSave = useCallback(async () => {
    const json = getSheetsJson?.();
    if (!json) {
      showToast("保存できる図がありません");
      return;
    }
    const name = saveName.trim() || defaultName(docTitle);
    if (files.some((f) => f.name === name) && name !== currentFile) {
      if (!confirm(`Nextcloudに「${name}」が既にあります。上書きしますか？`)) return;
    }
    setBusy("save");
    try {
      const res = await fetch("/api/nextcloud/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ncBody({ name, data: json })),
      });
      const j = await res.json();
      if (!res.ok || !j.ok) throw new Error(j.error || "保存に失敗しました");
      setSaveName(j.name);
      nameTouched.current = false;
      showToast(`Nextcloudへ保存しました（${j.dir}/${j.name}）`);
      onSaved?.(j.name);
      loadList();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "保存に失敗しました");
    } finally {
      setBusy("");
    }
  }, [getSheetsJson, saveName, docTitle, files, currentFile, showToast, onSaved, loadList, ncBody]);

  const doOpen = useCallback(
    async (name: string) => {
      setBusy(`open:${name}`);
      try {
        const res = await fetch("/api/nextcloud/open", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(ncBody({ name })),
        });
        const j = await res.json();
        if (!res.ok || !j.ok) throw new Error(j.error || "読み込みに失敗しました");
        onImport(j.data, name);
      } catch (e) {
        showToast(e instanceof Error ? e.message : "読み込みに失敗しました");
      } finally {
        setBusy("");
      }
    },
    [onImport, showToast, ncBody]
  );

  const doDelete = useCallback(
    async (name: string) => {
      if (!confirm(`Nextcloudの「${name}」を削除しますか？`)) return;
      setBusy(`del:${name}`);
      try {
        const res = await fetch("/api/nextcloud/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(ncBody({ name })),
        });
        const j = await res.json();
        if (!res.ok || !j.ok) throw new Error(j.error || "削除に失敗しました");
        showToast(`「${name}」を削除しました`);
        loadList();
      } catch (e) {
        showToast(e instanceof Error ? e.message : "削除に失敗しました");
      } finally {
        setBusy("");
      }
    },
    [loadList, showToast, ncBody]
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? files.filter((f) => f.name.toLowerCase().includes(q)) : files;
  }, [files, query]);

  const settingsForm = (
    <div className="nc-settings" data-testid="nc-settings">
      <label className="field-label">接続設定</label>
      <div className="nc-field">
        <span>Nextcloud URL</span>
        <input
          data-testid="nc-set-url"
          value={form.url}
          onChange={(e) => setForm({ ...form, url: e.target.value })}
          placeholder="http://127.0.0.1:8080"
          autoCapitalize="off"
          autoCorrect="off"
        />
      </div>
      <div className="nc-field">
        <span>ユーザー名</span>
        <input
          data-testid="nc-set-user"
          value={form.user}
          onChange={(e) => setForm({ ...form, user: e.target.value })}
          placeholder="Nextcloudのユーザー名"
          autoCapitalize="off"
          autoCorrect="off"
        />
      </div>
      <div className="nc-field">
        <span>アプリパスワード</span>
        <div className="nc-pass-row">
          <input
            data-testid="nc-set-pass"
            type={showPass ? "text" : "password"}
            value={form.appPassword}
            onChange={(e) => setForm({ ...form, appPassword: e.target.value })}
            placeholder="発行したアプリパスワード"
            autoComplete="off"
          />
          <button type="button" className="btn" data-testid="nc-set-showpass" onClick={() => setShowPass((v) => !v)}>
            {showPass ? "隠す" : "表示"}
          </button>
        </div>
      </div>
      <div className="nc-field">
        <span>保存フォルダ</span>
        <input data-testid="nc-set-dir" value={form.dir} onChange={(e) => setForm({ ...form, dir: e.target.value })} placeholder="Mamezu" />
      </div>
      <div className="row-btns">
        <button className="btn on-green" data-testid="nc-set-save" onClick={saveSettings}>
          保存
        </button>
        <button className="btn" data-testid="nc-set-test" disabled={busy === "test"} onClick={testSettings}>
          この内容で接続テスト
        </button>
        {browserComplete && (
          <button className="btn" data-testid="nc-set-clear" onClick={clearSettings}>
            ブラウザの設定を削除
          </button>
        )}
      </div>
      {settingsMsg && (
        <p className="hint" data-testid="nc-set-msg">
          {settingsMsg}
        </p>
      )}
      <p className="hint">
        接続情報はこのブラウザに保存されます。共用端末では使わないでください。アプリパスワードは Nextcloud の「設定 → セキュリティ →
        デバイスとセッション」で発行します（ログインパスワードは入力しないでください）。
      </p>
    </div>
  );

  if (statusErr) {
    return (
      <div className="nc-panel">
        <p className="hint">Nextcloudの状態を取得できませんでした: {statusErr}</p>
        <button className="btn" onClick={loadStatus}>
          再取得
        </button>
      </div>
    );
  }
  if (!envStatus) return <p className="hint">Nextcloudの状態を確認中…</p>;

  if (source === "none") {
    return (
      <div className="nc-panel" data-testid="nc-unconfigured">
        <p className="hint">Nextcloud連携は未設定です。下の接続設定から入力してください。保存先フォルダは無ければ自動で作られます。</p>
        {settingsForm}
      </div>
    );
  }

  return (
    <div className="nc-panel" data-testid="nc-panel">
      <p className="hint">
        接続先: {display?.url}（{display?.user}）・保存先フォルダ: {display?.dir}・設定元: {source === "browser" ? "このブラウザ" : "サーバ設定"}
        {currentFile ? `・この図の保存先: ${currentFile}` : ""}
      </p>
      <div className="row-btns">
        <button className="btn" data-testid="nc-test" disabled={busy === "test"} onClick={() => runTest()}>
          {busy === "test" ? "テスト中…" : "接続テスト"}
        </button>
        <button className="btn" disabled={busy === "list"} onClick={() => loadList()}>
          一覧を更新
        </button>
        <button className="btn" data-testid="nc-settings-toggle" onClick={() => setShowSettings((v) => !v)}>
          {showSettings ? "接続設定を閉じる" : "接続設定"}
        </button>
      </div>
      {testMsg && <p className="hint">{testMsg}</p>}
      {showSettings && settingsForm}

      {mode === "editor" && (
        <>
          <label className="field-label">Nextcloudへ保存</label>
          <div className="nc-save-row">
            <input
              className="nc-name"
              data-testid="nc-save-name"
              value={saveName}
              onChange={(e) => {
                nameTouched.current = true;
                setSaveName(e.target.value);
              }}
              placeholder="ファイル名（.json）"
            />
            <button className="btn on-green" data-testid="nc-save" disabled={busy === "save"} onClick={doSave}>
              {busy === "save" ? "保存中…" : "保存"}
            </button>
          </div>
          <label className="pred-item" style={{ marginTop: 8 }}>
            <input type="checkbox" data-testid="nc-autosave" checked={!!autosave} onChange={(e) => onAutosaveChange?.(e.target.checked)} />
            <span>Nextcloudへ自動保存</span>
            <small>{currentFile ? `保存先: ${currentFile}` : "変更を自動で保存します。先に一度手動で保存してください"}</small>
          </label>
          {autosaveStatus && <p className="hint">{autosaveStatus}</p>}
        </>
      )}

      <label className="field-label">Nextcloudから開く</label>
      <input className="nc-search" data-testid="nc-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ファイル名で検索" />
      {listErr && <p className="hint">一覧を取得できませんでした: {listErr}</p>}
      {!listErr && shown.length === 0 && <p className="hint">{busy === "list" ? "読み込み中…" : "保存された図はありません"}</p>}
      <div className="nc-list">
        {shown.map((f) => (
          <div key={f.name} className="nc-item">
            <div className="nc-meta">
              <strong>{f.name}</strong>
              <span>
                {fmtDate(f.modified)}・{fmtSize(f.size)}
              </span>
            </div>
            <button className="btn" data-testid={`nc-open-${f.name}`} disabled={busy === `open:${f.name}`} onClick={() => doOpen(f.name)}>
              開く
            </button>
            <button className="btn" data-testid={`nc-del-${f.name}`} disabled={busy === `del:${f.name}`} onClick={() => doDelete(f.name)}>
              削除
            </button>
          </div>
        ))}
      </div>
      <p className="hint">保存形式はPC版JSONです。Nextcloud上のファイルはPC版「豆図スタジオ」でも開けます。</p>
    </div>
  );
}
