import { h, Fragment } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Api, setCsrfToken, onUnauthorizedHandler } from "./api";
import type { Kind, SessionInfo } from "./types";
import { CatalogIndex, NameIndex } from "./monaco/catalogIndex";
import { Dashboard } from "./views/Dashboard";
import { EntityList } from "./views/EntityList";
import { EditorView, loadMonaco } from "./views/EditorView";
import { FileList } from "./views/FileList";
import { FileEditorView } from "./views/FileEditorView";
import { GraphView } from "./views/GraphView";
import { Toasts } from "./components/Toasts";
import { pushToast } from "./lib/toast";
import { useLocale } from "./lib/i18n";
import { ModelPreview } from "./views/ModelPreview";

type View = "dashboard" | "skills" | "mobs" | "files" | "graph" | "model";

interface OpenEntry {
  kind: Kind;
  id: string;
}

interface OpenFile {
  path: string;
  line: number;
}

export function App() {
  const { locale, setLocale, t } = useLocale();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [authError, setAuthError] = useState(false);
  const [view, setView] = useState<View>("dashboard");
  const [open, setOpen] = useState<OpenEntry | null>(null);
  const [openFile, setOpenFile] = useState<OpenFile | null>(null);
  const [catalogIndex, setCatalogIndex] = useState<CatalogIndex | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const namesRef = useRef(new NameIndex());
  const lastSeqRef = useRef(0);
  const [autosave, setAutosave] = useState(false);
  const [autosaveDelay, setAutosaveDelay] = useState(3000);

  useEffect(() => {
    onUnauthorizedHandler(() => setAuthError(true));
    (async () => {
      try {
        const s = await Api.session();
        setSession(s);
        setCsrfToken(s.csrf);
        const [catalog, status] = await Promise.all([Api.catalog(), Api.status()]);
        setCatalogIndex(new CatalogIndex(catalog));
        setAutosave(status.autosaveDefault);
        setAutosaveDelay(status.autosaveDelayMs);
        await refreshNames();
      } catch {
        setAuthError(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refreshNames() {
    try {
      const [skills, mobs] = await Promise.all([Api.list("skill", "", "", 5000, 0), Api.list("mob", "", "", 5000, 0)]);
      namesRef.current.setSkills(skills.items.map((i) => i.id));
      namesRef.current.setMobs(mobs.items.map((i) => i.id));
      setRefreshToken((t) => t + 1);
    } catch {
      // best-effort; completion just falls back to fewer suggestions
    }
  }

  // poll for changes (own edits + external file changes) to keep lists/completion fresh
  useEffect(() => {
    if (!session) return;
    const t = setInterval(async () => {
      if (document.hidden) return; // nobody is looking: do not spend tunnel bandwidth
      try {
        const res = await Api.changes(lastSeqRef.current, 50);
        if (res.items.length > 0) {
          lastSeqRef.current = res.lastSeq;
          await refreshNames();
        }
      } catch {
        // transient network error; try again next tick
      }
    }, 6000);
    return () => clearInterval(t);
  }, [session]);

  // fetch the editor chunk in the background so the first click on an entry is instant
  useEffect(() => {
    if (!session) return;
    const t = setTimeout(() => {
      loadMonaco().catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [session]);

  function gotoEntry(kind: Kind, id: string) {
    setOpen({ kind, id });
    setView(kind === "mob" ? "mobs" : "skills");
  }

  if (authError) {
    return (
      <div class="center-screen">
        <h2>{t("sessionInvalid")}</h2>
        <p>{t("sessionHint")}</p>
      </div>
    );
  }
  if (!session || !catalogIndex) {
    return <div class="center-screen">{t("loading")} MythicEditor</div>;
  }

  return (
    <div class="app-shell">
      <TopBar session={session} locale={locale} setLocale={setLocale} t={t} onLogout={async () => { await Api.logout(); location.reload(); }} />
      <div class="body-row">
        <div class="sidebar">
          <nav>
            <button class={view === "dashboard" ? "active" : ""} onClick={() => setView("dashboard")}>📊 {t("dashboard")}</button>
            <button class={view === "skills" ? "active" : ""} onClick={() => setView("skills")}>📜 {t("skills")}</button>
            <button class={view === "mobs" ? "active" : ""} onClick={() => setView("mobs")}>👹 {t("mobs")}</button>
            <button class={view === "files" ? "active" : ""} onClick={() => setView("files")}>📁 {t("files")}</button>
            <button class={view === "graph" ? "active" : ""} onClick={() => setView("graph")}>🕸 {t("graph")}</button>
            <button class={view === "model" ? "active" : ""} onClick={() => setView("model")}>🧊 Model</button>
          </nav>
          <div class="section-label">{t("editor")}</div>
          <div style={{ padding: "0 12px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-1)" }}>
              <input type="checkbox" checked={autosave} onChange={(e) => setAutosave((e.target as HTMLInputElement).checked)} />
              {t("autosave")}
            </label>
          </div>
          {(open || openFile) && (
            <Fragment>
              <div class="section-label">Currently Open</div>
              {open && <div style={{ padding: "0 12px 4px", fontFamily: "var(--mono)", fontSize: 12, color: "var(--accent)" }}>{open.kind}: {open.id}</div>}
              {openFile && <div style={{ padding: "0 12px 12px", fontFamily: "var(--mono)", fontSize: 12, color: "var(--accent)", wordBreak: "break-all" }}>file: {openFile.path}</div>}
            </Fragment>
          )}
        </div>
        <div class="main">
          {view === "dashboard" && <Dashboard canReload={session.permissions.reload} onOpenEntry={(k, id) => gotoEntry(k, id)} onNavigate={(v) => setView(v as View)} />}
          {view === "skills" && !open && (
            <EntityList kind="skill" canEdit={session.permissions.edit} refreshToken={refreshToken} onOpen={(id) => setOpen({ kind: "skill", id })} />
          )}
          {view === "mobs" && !open && (
            <EntityList kind="mob" canEdit={session.permissions.edit} refreshToken={refreshToken} onOpen={(id) => setOpen({ kind: "mob", id })} />
          )}
          {open && (view === "skills" || view === "mobs") && (
            <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
              <div style={{ padding: "6px 12px", borderBottom: "1px solid var(--border)" }}>
                <button class="ghost" onClick={() => setOpen(null)}>← Back to list</button>
              </div>
              <div style={{ flex: 1, minHeight: 0 }}>
                <EditorView
                  key={open.kind + ":" + open.id}
                  kind={open.kind}
                  id={open.id}
                  canEdit={session.permissions.edit}
                  canTest={session.permissions.test}
                  catalogIndex={catalogIndex}
                  names={namesRef.current}
                  autosave={autosave}
                  autosaveDelayMs={autosaveDelay}
                  onGotoEntry={gotoEntry}
                  onOpenFile={(file, line) => {
                    setOpenFile({ path: file, line });
                    setView("files");
                  }}
                  onRenamed={(newId) => setOpen({ kind: open.kind, id: newId })}
                  onDeleted={() => {
                    setOpen(null);
                    refreshNames();
                  }}
                />
              </div>
            </div>
          )}
          {view === "files" && !openFile && (
            <FileList refreshToken={refreshToken} onOpen={(file) => setOpenFile({ path: file, line: 1 })} />
          )}
          {view === "files" && openFile && (
            <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
              <div style={{ padding: "6px 12px", borderBottom: "1px solid var(--border)" }}>
                <button class="ghost" onClick={() => setOpenFile(null)}>← Back to files</button>
              </div>
              <div style={{ flex: 1, minHeight: 0 }}>
                <FileEditorView
                  canRestore={session.permissions.admin}
                  key={openFile.path}
                  path={openFile.path}
                  line={openFile.line}
                  canEdit={session.permissions.edit}
                  catalogIndex={catalogIndex}
                  names={namesRef.current}
                  autosave={autosave}
                  autosaveDelayMs={autosaveDelay}
                  onOpenFile={(file, line) => setOpenFile({ path: file, line })}
                />
              </div>
            </div>
          )}
          {view === "graph" && (
            <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
              <div style={{ padding: "6px 12px", borderBottom: "1px solid var(--border)", color: "var(--text-2)", fontSize: 12 }}>
                Skill / Mob relationship graph — click a node to open it, drag to rearrange, scroll to zoom.
              </div>
              <GraphView onSelect={(k, id) => gotoEntry(k as Kind, id)} />
            </div>
          )}
          {view === "model" && <ModelPreview />}
        </div>
      </div>
      <Toasts />
    </div>
  );
}

function TopBar(props: { session: SessionInfo; locale: "en" | "ja"; setLocale: (locale: "en" | "ja") => void; t: (key: any) => string; onLogout: () => void }) {
  return (
    <div class="topbar">
      <span class="brand">MythicEditor</span>
      <span style={{ color: "var(--text-2)" }}>{props.session.playerName}</span>
      <div class="spacer" />
      {!props.session.permissions.edit && <span style={{ color: "var(--yellow)", fontSize: 12 }}>{props.t("viewOnly")}</span>}
      <select class="locale-select" aria-label={props.t("language")} value={props.locale} onChange={(e) => props.setLocale((e.target as HTMLSelectElement).value as "en" | "ja")}>
        <option value="en">EN</option><option value="ja">日本語</option>
      </select>
      <button class="ghost" onClick={props.onLogout}>{props.t("logout")}</button>
    </div>
  );
}
