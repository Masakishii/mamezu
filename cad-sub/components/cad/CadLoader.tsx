"use client";

/**
 * CADサブのクライアント側ローダー。
 *
 * 試作HTMLの4スクリプトは、グローバル変数を共有する古典スクリプトとして
 * 順序どおりに読み込む（①定義・エンジン → ②状態/描画 → ③操作 → ④パネル/入出力）。
 * 描画エンジン（連続線・スナップ・座標変換）は 01 に分離したまま触らない。
 * 巨大なブロックデータ（gzip+base64）は public/cad-assets/data/ から取得し、
 * 試作と同じ id の text/plain 要素として差し込んでから初期化する。
 *
 * 豆図へ組み込むときは basePath に豆図側の接頭辞を渡す（単体では空）。
 * Nextcloud接続情報は将来も画面設定・ブラウザ保存とし、.env には置かない（未接続）。
 */
import { useEffect } from "react";

const PDF_JS_CDN =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";

const DATA_FILES: Array<{ id: string; path: string }> = [
  { id: "stampBlockData", path: "/cad-assets/data/stamp-blocks.txt" },
  { id: "emojiBlockData", path: "/cad-assets/data/emoji-blocks.txt" },
  { id: "catBlockData", path: "/cad-assets/data/cat-blocks.txt" },
];

const SCRIPTS = [
  "/cad-assets/01-definitions-engine.js",
  "/cad-assets/02-state-render.js",
  "/cad-assets/03-operations.js",
  "/cad-assets/04-panels-io-selftest.js",
  "/cad-assets/05-advanced.js",
];

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(`script load failed: ${src}`));
    document.body.appendChild(el);
  });
}

export default function CadLoader({ basePath = "" }: { basePath?: string }) {
  useEffect(() => {
    const w = window as unknown as { __cadSubLoaded?: boolean };
    if (w.__cadSubLoaded) return;
    w.__cadSubLoaded = true;

    (async () => {
      // ブロックデータ（約650KB）を先に用意する。失敗しても基本ブロックで起動する。
      await Promise.all(
        DATA_FILES.map(async ({ id, path }) => {
          try {
            const res = await fetch(basePath + path);
            if (!res.ok) return;
            const el = document.createElement("script");
            el.type = "text/plain";
            el.id = id;
            el.textContent = await res.text();
            document.body.appendChild(el);
          } catch {
            /* データなしでも起動を止めない */
          }
        }),
      );
      // PDF下絵用（試作と同じCDN。読めなくてもCAD本体は動く）
      try {
        await loadScript(PDF_JS_CDN);
      } catch {
        /* PDF下絵だけ無効になる */
      }
      for (const src of SCRIPTS) {
        await loadScript(basePath + src);
      }
    })().catch((err) => {
      const chip = document.getElementById("testChip");
      if (chip) chip.textContent = `読込エラー: ${String(err)}`;
    });
  }, [basePath]);

  return null;
}
