import { useState } from "preact/hooks";

export type Locale = "en" | "ja";

const STORAGE_KEY = "mythiceditor.locale";

export function loadLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "ja" || saved === "en") return saved;
  } catch { /* storage may be unavailable */ }
  return typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("ja") ? "ja" : "en";
}

export function persistLocale(locale: Locale) {
  try { localStorage.setItem(STORAGE_KEY, locale); } catch { /* storage may be unavailable */ }
}

const messages = {
  en: {
    dashboard: "Dashboard", skills: "Skills", mobs: "Mobs", files: "Files", graph: "Graph",
    editor: "Editor", autosave: "Autosave", currentlyOpen: "Currently Open", logout: "Logout",
    viewOnly: "Read only (no edit permission)", language: "Language", loading: "Loading…",
    sessionInvalid: "Session expired", sessionHint: "Run /mythiceditor in Minecraft to get a new link.",
  },
  ja: {
    dashboard: "ダッシュボード", skills: "スキル", mobs: "Mob", files: "ファイル", graph: "関係グラフ",
    editor: "エディター", autosave: "自動保存", currentlyOpen: "開いている項目", logout: "ログアウト",
    viewOnly: "閲覧のみ（編集権限なし）", language: "言語", loading: "読み込み中…",
    sessionInvalid: "セッションが無効です", sessionHint: "Minecraft内で /mythiceditor を実行して新しいリンクを取得してください。",
  },
} as const;

export type MessageKey = keyof typeof messages.en;
export function t(locale: Locale, key: MessageKey): string { return messages[locale][key] ?? messages.en[key]; }
export function useLocale() {
  const [locale, setLocaleState] = useState<Locale>(loadLocale);
  function setLocale(locale: Locale) { persistLocale(locale); setLocaleState(locale); }
  return { locale, setLocale, t: (key: MessageKey) => t(locale, key) };
}
