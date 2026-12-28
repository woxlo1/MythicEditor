import { h, Fragment } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Api } from "../api";
import type { EntryFull, Kind } from "../types";
import { ApiError, ConflictInfo } from "../types";
import { CatalogIndex, NameIndex } from "../monaco/catalogIndex";
import { pushToast } from "../lib/toast";
import { draftChangedSinceSave } from "../lib/saveRace";
import type { Diagnostic } from "../monaco/providers";
import { SkillFlowView } from "./SkillFlowView";
import { useLocale } from "../lib/i18n";
import type * as monaco from "monaco-editor/esm/vs/editor/editor.api";

// Monaco is ~2 MB: it lives in its own chunk that is only fetched when an entry is opened (and prefetched by App
// shortly after start-up), so the dashboard / lists / graph appear quickly even through a slow tunnel.
type MonacoModule = typeof import("../monaco/MonacoEditor");
let monacoModule: MonacoModule | null = null;
let monacoLoading: Promise<MonacoModule> | null = null;

export function loadMonaco(): Promise<MonacoModule> {
  if (monacoModule) return Promise.resolve(monacoModule);
  if (!monacoLoading) {
    monacoLoading = import("../monaco/MonacoEditor").then(
      (m) => (monacoModule = m),
      (e) => {
        monacoLoading = null; // allow a retry after a network error
        throw e;
      }
    );
  }
  return monacoLoading;
}

const REFERENCE_URL = "https://git.mythiccraft.io/mythiccraft/MythicMobs/-/wikis/home";

export type Theme = "dark" | "light";

interface LocalHistoryItem {
  id: string;
  time: number;
  label: string;
  text: string;
}

function historyKey(kind: Kind, id: string) { return `mythiceditor.history.${kind}.${id}`; }
function loadLocalHistory(kind: Kind, id: string): LocalHistoryItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(historyKey(kind, id)) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x.text === "string").slice(0, 20) : [];
  } catch { return []; }
}
function saveLocalHistory(kind: Kind, id: string, items: LocalHistoryItem[]) {
  try { localStorage.setItem(historyKey(kind, id), JSON.stringify(items.slice(0, 20))); } catch { /* storage may be unavailable */ }
}

export function loadTheme(): Theme {
  try {
    return localStorage.getItem("mythiceditor.theme") === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

/** Browser download of plain text as a .yml file (UTF-8, LF line endings). */
export function downloadYml(filenameBase: string, text: string) {
  const safe = filenameBase.replace(/[^A-Za-z0-9_.\-]/g, "_") || "entry";
  const name = /\.ya?ml$/i.test(safe) ? safe : safe + ".yml";
  const body = text.replace(/\r\n/g, "\n").endsWith("\n") ? text.replace(/\r\n/g, "\n") : text.replace(/\r\n/g, "\n") + "\n";
  const blob = new Blob([body], { type: "text/yaml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function EditorView(props: {
  kind: Kind;
  id: string;
  canEdit: boolean;
  canTest?: boolean;
  catalogIndex: CatalogIndex | null;
  names: NameIndex;
  onGotoEntry: (kind: Kind, id: string) => void;
  onDeleted: () => void;
  onRenamed: (newId: string) => void;
  /** Opens the whole file this entry lives in (every entry, not just this one). */
  onOpenFile?: (file: string, line: number) => void;
  autosave: boolean;
  autosaveDelayMs: number;
}) {
  const [entry, setEntry] = useState<EntryFull | null>(null);
  const [text, setText] = useState("");
  const textRef = useRef("");
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const [conflict, setConflict] = useState<ConflictInfo | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [showDuplicate, setShowDuplicate] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showNew, setShowNew] = useState<Kind | null>(null);
  const [newMenu, setNewMenu] = useState(false);
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const [mod, setMod] = useState<MonacoModule | null>(monacoModule);
  const [monacoError, setMonacoError] = useState(false);
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);
  const [editorMode, setEditorMode] = useState<"code" | "flow">("code");
  const [history, setHistory] = useState<LocalHistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [testResult, setTestResult] = useState("");
  const [testing, setTesting] = useState(false);
  const [confirmTest, setConfirmTest] = useState(false);
  const { t } = useLocale();

  useEffect(() => {
    if (mod) return;
    let alive = true;
    loadMonaco().then(
      (m) => alive && setMod(m),
      () => alive && setMonacoError(true)
    );
    return () => {
      alive = false;
    };
  }, [mod]);
  const dirtyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Api.get(props.kind, props.id)
      .then((e) => {
        if (cancelled) return;
        setEntry(e);
        textRef.current = e.text;
        setText(e.text);
        setHistory(loadLocalHistory(props.kind, props.id));
        setSaveState("saved");
        dirtyRef.current = false;
      })
      .catch((e: any) => pushToast("error", e?.body?.message ?? e?.message ?? "Failed to load entry"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.kind, props.id]);

  useEffect(() => {
    mod?.setEditorTheme(theme);
    try {
      localStorage.setItem("mythiceditor.theme", theme);
    } catch {
      /* storage may be unavailable */
    }
  }, [theme, loading, mod]);

  function updateText(next: string) {
    textRef.current = next;
    setText(next);
    dirtyRef.current = true;
    setSaveState("dirty");
  }

  async function save(force = false) {
    if (!entry) return;
    const submitted = textRef.current;
    setSaveState("saving");
    try {
      if (submitted !== entry.text) {
        const snapshot: LocalHistoryItem = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, time: Date.now(), label: "Before save", text: submitted };
        setHistory((previous) => {
          const next = [snapshot, ...previous.filter((item) => item.text !== submitted)].slice(0, 20);
          saveLocalHistory(props.kind, entry.id, next);
          return next;
        });
      }
      const saved = await Api.update(props.kind, entry.id, submitted, entry.hash, force);
      setEntry(saved);
      const newerDraft = draftChangedSinceSave(submitted, textRef.current);
      if (!newerDraft) {
        textRef.current = saved.text;
        setText(saved.text);
      }
      dirtyRef.current = newerDraft;
      setSaveState(newerDraft ? "dirty" : "saved");
      setConflict(null);
      if (saved.id !== entry.id) props.onRenamed(saved.id);
      if (saved.warnings.length) saved.warnings.forEach((w) => pushToast("info", w, 8000));
      pushToast(newerDraft ? "info" : "success", newerDraft ? `Saved earlier changes; newer edits remain unsaved (${saved.id})` : `Saved ${saved.id}`, 3000);
    } catch (e: any) {
      if (e instanceof ApiError && e.body.code === "conflict") {
        setConflict(e.body as unknown as ConflictInfo);
        setSaveState("error");
        return;
      }
      setSaveState("error");
      pushToast("error", e?.body?.message ?? e?.message ?? "Save failed");
    }
  }

  async function runSkillTest() {
    if (props.kind !== "skill" || !props.canTest || testing) return;
    setTesting(true);
    setTestResult("");
    try {
      const result = await Api.testSkill(entry?.id ?? props.id);
      setTestResult(`${result.message} · caster ${result.caster} · current player location`);
    } catch (error: any) {
      setTestResult(error?.body?.message ?? error?.message ?? "Skill test failed");
    } finally {
      setTesting(false);
    }
  }

  // autosave
  useEffect(() => {
    if (!props.autosave || saveState !== "dirty") return;
    const t = setTimeout(() => save(false), props.autosaveDelayMs);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, props.autosave, saveState]);

  // Ctrl+S
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (props.canEdit) save(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, entry, props.canEdit]);

  // warn on browser close with unsaved changes
  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  // ---- toolbar actions ------------------------------------------------------------------------------

  /** Clean: format the document, then strip trailing whitespace and extra blank lines at the end. */
  async function clean() {
    const ed = editorRef.current;
    if (!ed || !props.canEdit) return;
    try {
      await ed.getAction("editor.action.formatDocument")?.run();
    } catch {
      /* formatter is best-effort */
    }
    const model = ed.getModel();
    if (!model) return;
    let v = model.getValue().replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").replace(/\n+$/, "");
    v += "\n";
    if (v !== model.getValue()) {
      ed.executeEdits("clean", [{ range: model.getFullModelRange(), text: v }]);
    }
    ed.focus();
  }

  function undo() {
    const ed = editorRef.current;
    if (!ed) return;
    ed.focus();
    ed.trigger("toolbar", "undo", null);
  }

  function download() {
    if (!entry) return;
    downloadYml(entry.id, editorRef.current?.getValue() ?? text);
  }

  function requestNew(kind: Kind) {
    setNewMenu(false);
    if (dirtyRef.current && !window.confirm("未保存の変更があります。破棄して新規作成しますか？")) return;
    setShowNew(kind);
  }

  function openWholeFile() {
    if (!entry || !props.onOpenFile) return;
    if (dirtyRef.current && !window.confirm("未保存の変更があります。破棄してファイル全体を開きますか？")) return;
    dirtyRef.current = false;
    props.onOpenFile(entry.file, entry.line);
  }

  function onEditorReady(ed: monaco.editor.IStandaloneCodeEditor) {
    editorRef.current = ed;
  }

  async function gotoDefinition(word: string) {
    const knownKinds: Kind[] = ["skill", "mob", "item", "droptable"];
    if (props.names.skills.includes(word)) { props.onGotoEntry("skill", word); return; }
    if (props.names.mobs.includes(word)) { props.onGotoEntry("mob", word); return; }
    for (const k of knownKinds) {
      const def = await Api.definition(k, word).catch(() => null);
      if (def?.found) {
        props.onGotoEntry(k, word);
        return;
      }
    }
    pushToast("info", `No definition found for '${word}'`);
  }

  async function doDelete() {
    if (!entry) return;
    try {
      await Api.remove(props.kind, entry.id, entry.hash, false);
      pushToast("success", `Deleted ${entry.id}`);
      props.onDeleted();
    } catch (e: any) {
      pushToast("error", e?.body?.message ?? e?.message ?? "Delete failed");
    }
  }

  if (loading) return <div class="center-screen">Loading…</div>;
  if (!entry) return <div class="center-screen">Not found.</div>;

  const editable = props.canEdit;

  return (
    <div class={"editor-shell mg " + theme}>
      <div class="mg-toolbar">
        <div class="mg-group">
          {props.kind === "skill" && <>
            <button class={"mg-btn " + (editorMode === "code" ? "active" : "")} onClick={() => setEditorMode("code")}>Code</button>
            <button class={"mg-btn " + (editorMode === "flow" ? "active" : "")} onClick={() => setEditorMode("flow")}>Flow</button>
          </>}
        </div>
        <div class="mg-group">
          {editable && (
            <button class="mg-btn" onClick={() => save(false)} disabled={saveState === "saving"} title="Ctrl+S">Save</button>
          )}
        </div>
        <div class="mg-group">
          {editable && <button class="mg-btn" onClick={clean} title="整形（インデント統一・行末空白削除）">Clean</button>}
          {editable && <button class="mg-btn" onClick={undo} title="Ctrl+Z">Undo</button>}
          {editable && (
            <span class="mg-split">
              <button class="mg-btn" onClick={() => requestNew(props.kind)}>New</button>
              <button class="mg-btn mg-caret" onClick={() => setNewMenu((v) => !v)} aria-label="New menu">▾</button>
              {newMenu && (
                <div class="mg-menu" onMouseLeave={() => setNewMenu(false)}>
                  <button onClick={() => requestNew("skill")}>New Skill</button>
                  <button onClick={() => requestNew("mob")}>New Mob</button>
                </div>
              )}
            </span>
          )}
        </div>
        <div class="mg-group">
          <button class="mg-btn" onClick={download} title={`${entry.id}.yml としてダウンロード`}>Download</button>
          {props.kind === "skill" && props.canTest && <button class="mg-btn" onClick={() => setConfirmTest(true)} disabled={testing || saveState !== "saved"} title={t("saveBeforeTest")}>{testing ? t("testingSkill") : t("testSkill")}</button>}
        </div>
        {props.onOpenFile && (
          <div class="mg-group">
            <button class="mg-btn" onClick={openWholeFile} title={`${entry.file} をファイル全体として編集します`}>ファイル全体を編集</button>
          </div>
        )}
        <div class="mg-group">
          <button class="mg-btn" onClick={() => setShowHelp(true)}>Help</button>
        </div>
        <div class="mg-group">
          <button class="mg-btn" onClick={() => setShowHistory(true)} title="ブラウザに保存されたこの項目の編集履歴">History ({history.length})</button>
        </div>
        <div class="mg-group">
          <a class="mg-btn" href={REFERENCE_URL} target="_blank" rel="noopener noreferrer" title="MythicMobs Wiki を新しいタブで開く">Reference</a>
        </div>
        <div class="mg-spacer" />
        {editable && (
          <div class="mg-group">
            <button class="mg-btn" onClick={() => setShowDuplicate(true)}>Duplicate</button>
            <button class="mg-btn danger" onClick={() => setShowDelete(true)}>Delete</button>
          </div>
        )}
        <span class="mg-meta">
          <span class="entry-id">{entry.id}</span>
          <span class="entry-file">{entry.file}:{entry.line}</span>
          <span class={"save-state " + saveState}>
            {saveState === "saved" && "Saved"}
            {saveState === "dirty" && "Unsaved changes"}
            {saveState === "saving" && "Saving…"}
            {saveState === "error" && "Save failed"}
          </span>
        </span>
        <button class="mg-btn mg-icon" title="エディターのテーマ切替 (ダーク/ライト)" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>💡</button>
      </div>

      {entry.warnings.length > 0 && (
        <div style={{ background: "#4a3a1a", color: "#e0b341", padding: "6px 12px", fontSize: 12 }}>
          {entry.warnings.join(" / ")}
        </div>
      )}

      {diagnostics.length > 0 && (
        <div class="diagnostics-panel" role="status" aria-label="Diagnostics">
          <div class="diagnostics-summary">
            <span class="diagnostics-title">Diagnostics</span>
            <span class="diagnostics-count error">{diagnostics.filter((d) => d.severity === 8).length} errors</span>
            <span class="diagnostics-count warning">{diagnostics.filter((d) => d.severity === 4).length} warnings</span>
            <span class="diagnostics-count info">{diagnostics.filter((d) => d.severity === 2).length} info</span>
          </div>
          <div class="diagnostics-list">
            {diagnostics.map((d, index) => (
              <button
                class={"diagnostic-item " + (d.severity === 8 ? "error" : d.severity === 4 ? "warning" : "info")}
                key={index}
                onClick={() => {
                  const editor = editorRef.current;
                  if (!editor) return;
                  editor.revealLineInCenter(d.startLineNumber);
                  editor.setPosition({ lineNumber: d.startLineNumber, column: d.startColumn });
                  editor.focus();
                }}
              >
                <span class="diagnostic-location">{d.startLineNumber}:{d.startColumn}</span>
                <span>{d.message}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div class="editor-body">
        {testResult && <div role="status" style={{ padding: "6px 12px", color: "var(--text-1)", fontSize: 12 }}>{testResult}</div>}
        <div class="editor-main">
          {editorMode === "flow" && props.kind === "skill" && props.catalogIndex ? (
            <SkillFlowView value={text} catalogIndex={props.catalogIndex} readOnly={!editable} onChange={updateText} />
          ) : !mod ? (
            <div class="center-screen">{monacoError ? "エディターの読み込みに失敗しました。ページを再読み込みしてください。" : "エディターを読み込み中…"}</div>
          ) : (
          <mod.MonacoEditor
            value={text}
            kind={props.kind}
            catalogIndex={props.catalogIndex}
            names={props.names}
            readOnly={!editable}
            onChange={(t) => updateText(t)}
            onGotoDefinition={gotoDefinition}
            onDiagnostics={setDiagnostics}
            onReady={onEditorReady}
          />
          )}
        </div>
            </div>

      {conflict && (
        <ConflictModal
          conflict={conflict}
          myText={text}
          onReload={() => {
            textRef.current = conflict.server.text;
            setText(conflict.server.text);
            setEntry({ ...entry, text: conflict.server.text, hash: conflict.server.hash });
            setConflict(null);
            setSaveState("saved");
            dirtyRef.current = false;
            pushToast("info", "Reloaded the server version. Your local edits were discarded.");
          }}
          onOverwrite={() => save(true)}
          onCancel={() => setConflict(null)}
        />
      )}
      {confirmTest && <ConfirmModal
        title={t("testSkill")}
        body={`${entry.id} · ${t("confirmTestSkill")}`}
        confirmLabel={t("testSkill")}
        danger
        onCancel={() => setConfirmTest(false)}
        onConfirm={() => { setConfirmTest(false); void runSkillTest(); }}
      />}
      {showDelete && (
        <ConfirmModal
          title={`Delete ${entry.id}?`}
          body="This moves the current file to the backups folder before removing the entry; it can be restored from there."
          confirmLabel="Delete"
          danger
          onCancel={() => setShowDelete(false)}
          onConfirm={() => {
            setShowDelete(false);
            doDelete();
          }}
        />
      )}
      {showDuplicate && (
        <DuplicateModal
          kind={props.kind}
          sourceId={entry.id}
          onClose={() => setShowDuplicate(false)}
          onDuplicated={(id) => {
            setShowDuplicate(false);
            props.onGotoEntry(props.kind, id);
          }}
        />
      )}
      {showNew && (
        <NewModal
          kind={showNew}
          onClose={() => setShowNew(null)}
          onCreated={(k, id) => {
            setShowNew(null);
            dirtyRef.current = false;
            props.onGotoEntry(k, id);
          }}
        />
      )}
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
      {showHistory && (
        <HistoryModal
          history={history}
          currentText={text}
          onClose={() => setShowHistory(false)}
          onRestore={(item) => {
            textRef.current = item.text;
            setText(item.text);
            dirtyRef.current = true;
            setSaveState("dirty");
            setShowHistory(false);
            pushToast("info", "Restored a local history snapshot. Save to write it to the server.", 5000);
          }}
        />
      )}
    </div>
  );
}

// ---- modals -------------------------------------------------------------------------------------------

export function ConflictModal(props: { conflict: ConflictInfo; myText: string; onReload: () => void; onOverwrite: () => void; onCancel: () => void }) {
  return (
    <div class="modal-backdrop">
      <div class="modal" style={{ width: 560 }}>
        <h2>File changed externally</h2>
        <p style={{ color: "var(--text-1)" }}>{props.conflict.message}</p>
        <div class="diff">
          <strong>Server version ({props.conflict.server.file}):</strong>
          <pre>{props.conflict.server.text}</pre>
        </div>
        <div class="actions">
          <button onClick={props.onCancel}>Cancel</button>
          <button onClick={props.onReload}>Reload server version</button>
          <button class="primary" onClick={props.onOverwrite}>Overwrite with mine</button>
        </div>
      </div>
    </div>
  );
}

export function ConfirmModal(props: { title: string; body: string; confirmLabel: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && props.onCancel()}>
      <div class="modal">
        <h2>{props.title}</h2>
        <p style={{ color: "var(--text-1)" }}>{props.body}</p>
        <div class="actions">
          <button onClick={props.onCancel}>Cancel</button>
          <button class={props.danger ? "danger" : "primary"} onClick={props.onConfirm}>{props.confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

function DuplicateModal(props: { kind: Kind; sourceId: string; onClose: () => void; onDuplicated: (id: string) => void }) {
  const [id, setId] = useState(props.sourceId + "Copy");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: Event) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const d = await Api.duplicate(props.kind, props.sourceId, id, null);
      props.onDuplicated(d.id);
    } catch (e: any) {
      setErr(e?.body?.message ?? e?.message ?? "Failed to duplicate");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div class="modal">
        <h2>Duplicate {props.sourceId}</h2>
        <form onSubmit={submit}>
          <div class="row">
            <label>New name</label>
            <input type="text" autofocus value={id} onInput={(e) => setId((e.target as HTMLInputElement).value)} />
          </div>
          {err && <div style={{ color: "var(--red)", fontSize: 12 }}>{err}</div>}
          <div class="actions">
            <button type="button" class="ghost" onClick={props.onClose}>Cancel</button>
            <button type="submit" class="primary" disabled={busy || !id}>{busy ? "Duplicating…" : "Duplicate"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function NewModal(props: { kind: Kind; onClose: () => void; onCreated: (kind: Kind, id: string) => void }) {
  const [id, setId] = useState("");
  const [file, setFile] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: Event) {
    e.preventDefault();
    if (!/^[A-Za-z0-9_][A-Za-z0-9_.\-]{0,63}$/.test(id)) {
      setErr("Use letters, digits, '_', '-' or '.' (max 64 characters), no spaces.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const created = await Api.create(props.kind, id, file.trim() || null, null as any);
      pushToast("success", `Created ${created.id}`, 2000);
      props.onCreated(props.kind, created.id);
    } catch (e: any) {
      setErr(e?.body?.message ?? e?.message ?? "Failed to create");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div class="modal">
        <h2>New {props.kind === "skill" ? "Skill" : "Mob"}</h2>
        <form onSubmit={submit}>
          <div class="row">
            <label>Name</label>
            <input type="text" autofocus value={id} onInput={(e) => setId((e.target as HTMLInputElement).value)} placeholder={props.kind === "skill" ? "FireBall" : "ExampleBoss"} />
          </div>
          <div class="row">
            <label>File (任意 / 例: Skills/MySkills.yml)</label>
            <input type="text" value={file} onInput={(e) => setFile((e.target as HTMLInputElement).value)} />
          </div>
          {err && <div style={{ color: "var(--red)", fontSize: 12 }}>{err}</div>}
          <div class="actions">
            <button type="button" class="ghost" onClick={props.onClose}>Cancel</button>
            <button type="submit" class="primary" disabled={busy || !id}>{busy ? "Creating…" : "Create"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function HelpModal(props: { onClose: () => void }) {
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div class="modal" style={{ width: 520 }}>
        <h2>Help</h2>
        <table class="help-table">
          <tbody>
            <tr><td><b>Save</b></td><td>編集内容をサーバーのymlへ保存します (Ctrl+S)</td></tr>
            <tr><td><b>Clean</b></td><td>インデント整形と行末の空白削除を行います</td></tr>
            <tr><td><b>Undo</b></td><td>直前の編集を元に戻します (Ctrl+Z / Ctrl+Y でやり直し)</td></tr>
            <tr><td><b>New</b></td><td>新しいSkill / Mobを作成します (▾で種類を選択)</td></tr>
            <tr><td><b>Download</b></td><td>現在のエディターの内容を <code>名前.yml</code> としてダウンロードします (未保存の編集も含む)</td></tr>
            <tr><td><b>Reference</b></td><td>MythicMobs公式Wikiを新しいタブで開きます</td></tr>
            <tr><td><b>💡</b></td><td>ダーク / ライトテーマの切替</td></tr>
          </tbody>
        </table>
        <p style={{ color: "var(--text-2)", fontSize: 12 }}>
          Ctrl+Space: 補完 · F12 / Ctrl+クリック: 定義へ移動 · Ctrl+F: 検索 · Alt+↑/↓: 行の移動 · Ctrl+/: コメント切替
        </p>
        <div class="actions"><button class="primary" onClick={props.onClose}>Close</button></div>
      </div>
    </div>
  );
}

function HistoryModal(props: { history: LocalHistoryItem[]; currentText: string; onClose: () => void; onRestore: (item: LocalHistoryItem) => void }) {
  const [selected, setSelected] = useState<LocalHistoryItem | null>(props.history[0] ?? null);
  const changedLines = selected ? selected.text.split("\n").reduce((count, line, index) => count + (line !== props.currentText.split("\n")[index] ? 1 : 0), 0) : 0;
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div class="modal history-modal">
        <h2>Local edit history</h2>
        <p class="history-note">Snapshots are stored only in this browser for this entry. They are not shared server history.</p>
        {props.history.length === 0 ? <div class="flow-empty">No saved snapshots yet. Edit and save this entry to create one.</div> : (
          <div class="history-layout">
            <div class="history-list">
              {props.history.map((item) => <button class={selected?.id === item.id ? "selected" : ""} key={item.id} onClick={() => setSelected(item)}>{new Date(item.time).toLocaleString()}<small>{item.label}</small></button>)}
            </div>
            <div class="history-preview">
              {selected ? <><div class="history-meta">{changedLines} changed line(s)</div><pre>{selected.text}</pre></> : <div class="flow-empty">Select a snapshot.</div>}
            </div>
          </div>
        )}
        <div class="actions"><button onClick={props.onClose}>Close</button>{selected && <button class="primary" onClick={() => props.onRestore(selected)}>Restore selected</button>}</div>
      </div>
    </div>
  );
}

