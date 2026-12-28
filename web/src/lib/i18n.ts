import { createContext, h, type ComponentChildren } from "preact";
import { useContext, useState } from "preact/hooks";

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
    serverStatus: "Server Status", recentChanges: "Recent Changes", itemsReadOnly: "Items (read-only)", activeSessions: "Active web sessions",
    ready: "ready", loadedNotReady: "loaded, not ready", notFound: "not found", version: "Version", editorVersion: "Editor", autosaveStatus: "Autosave",
    onEvery: "On (every", inactivity: "of inactivity)", offByDefault: "Off by default", rescanFiles: "Rescan files", reloadMythic: "Reload MythicMobs",
    scanning: "Scanning…", reloading: "Reloading…", rescanned: "Rescanned project", changed: "changed", reloaded: "MythicMobs reloaded successfully", noChanges: "No changes yet.", by: "by",
    testSkill: "Test in game", testingSkill: "Testing…", saveBeforeTest: "Save your edits before testing. This runs as you at your current location.",
    confirmTestSkill: "Run this Skill test as you at your current location? Skill effects can change the game world.",
  },
  ja: {
    dashboard: "ダッシュボード", skills: "スキル", mobs: "Mob", files: "ファイル", graph: "関係グラフ",
    editor: "エディター", autosave: "自動保存", currentlyOpen: "開いている項目", logout: "ログアウト",
    viewOnly: "閲覧のみ（編集権限なし）", language: "言語", loading: "読み込み中…",
    sessionInvalid: "セッションが無効です", sessionHint: "Minecraft内で /mythiceditor を実行して新しいリンクを取得してください。",
    serverStatus: "サーバー状態", recentChanges: "最近の変更", itemsReadOnly: "アイテム（読み取り専用）", activeSessions: "Web接続中のセッション",
    ready: "準備完了", loadedNotReady: "読み込み済み・未準備", notFound: "未検出", version: "バージョン", editorVersion: "エディター", autosaveStatus: "自動保存",
    onEvery: "有効（", inactivity: "操作停止後）", offByDefault: "初期状態は無効", rescanFiles: "ファイルを再スキャン", reloadMythic: "MythicMobsをリロード",
    scanning: "スキャン中…", reloading: "リロード中…", rescanned: "プロジェクトを再スキャンしました", changed: "件変更", reloaded: "MythicMobsをリロードしました", noChanges: "変更はありません。", by: "実行者",
    testSkill: "ゲーム内でテスト", testingSkill: "テスト中…", saveBeforeTest: "テスト前に保存してください。自分の現在地で実行します。",
    confirmTestSkill: "自分をCasterとして現在地でSkillをテストしますか？Skillの効果でゲーム内の状態が変わる場合があります。",
  },
} as const;

export type MessageKey = keyof typeof messages.en;
export function t(locale: Locale, key: MessageKey): string { return messages[locale][key] ?? messages.en[key]; }
interface LocaleContextValue { locale: Locale; setLocale: (locale: Locale) => void; t: (key: MessageKey) => string; }
const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider(props: { children?: ComponentChildren }) {
  const [locale, setLocaleState] = useState<Locale>(loadLocale);
  function setLocale(locale: Locale) { persistLocale(locale); setLocaleState(locale); }
  return h(LocaleContext.Provider, { value: { locale, setLocale, t: (key: MessageKey) => t(locale, key) } }, props.children);
}

export function useLocale() {
  const [locale, setLocaleState] = useState<Locale>(loadLocale);
  function setLocale(locale: Locale) { persistLocale(locale); setLocaleState(locale); }
  const context = useContext(LocaleContext);
  return context ?? { locale, setLocale, t: (key: MessageKey) => t(locale, key) };
}
