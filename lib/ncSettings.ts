// Nextcloud接続設定（ブラウザ保存）。設定画面で入力した値を localStorage に保存し、
// APIリクエストごとにサーバへ渡す。サーバ側 .env 設定がある場合はフォールバックとして使われる。

export interface NcSettings {
  url: string;
  user: string;
  appPassword: string;
  dir: string;
}

const KEY = "mamezu_nc_settings";

export const emptyNcSettings: NcSettings = { url: "", user: "", appPassword: "", dir: "Mamezu" };

export function loadNcSettings(): NcSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...emptyNcSettings };
    const j = JSON.parse(raw) as Partial<NcSettings>;
    return {
      url: typeof j.url === "string" ? j.url : "",
      user: typeof j.user === "string" ? j.user : "",
      appPassword: typeof j.appPassword === "string" ? j.appPassword : "",
      dir: typeof j.dir === "string" && j.dir.trim() ? j.dir : "Mamezu",
    };
  } catch {
    return { ...emptyNcSettings };
  }
}

export function saveNcSettings(s: NcSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

export function clearNcSettings(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

export function ncSettingsMissing(s: NcSettings): string[] {
  const missing: string[] = [];
  if (!s.url.trim()) missing.push("URL");
  if (!s.user.trim()) missing.push("ユーザー名");
  if (!s.appPassword) missing.push("アプリパスワード");
  return missing;
}

export function ncSettingsComplete(s: NcSettings): boolean {
  return ncSettingsMissing(s).length === 0;
}

// APIへ渡す接続情報。ブラウザ設定が揃っているときだけ返し、無ければ undefined（サーバ側 .env に任せる）
export function ncRequestConfig(): NcSettings | undefined {
  const s = loadNcSettings();
  return ncSettingsComplete(s) ? s : undefined;
}
