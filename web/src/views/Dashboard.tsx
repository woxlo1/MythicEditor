import { h } from "preact";
import { useEffect, useState } from "preact/hooks";
import { Api } from "../api";
import type { ChangeItem, StatusInfo } from "../types";
import { useLocale } from "../lib/i18n";

export function Dashboard(props: { canReload: boolean; onOpenEntry: (kind: "skill" | "mob", id: string) => void; onNavigate: (view: string) => void }) {
  const [status, setStatus] = useState<StatusInfo | null>(null);
  const [changes, setChanges] = useState<ChangeItem[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [operation, setOperation] = useState<"rescan" | "reload" | null>(null);
  const [operationMessage, setOperationMessage] = useState<string | null>(null);
  const { t } = useLocale();

  async function refresh() {
    try {
      const [s, c] = await Promise.all([Api.status(), Api.changes(0, 20)]);
      setStatus(s);
      setChanges(c.items.slice().reverse());
    } catch (e: any) {
      setErr(e?.message ?? "Failed to load status");
    }
  }

  useEffect(() => {
    refresh();
    const t = setInterval(() => {
      if (!document.hidden) refresh(); // skip while the tab is in the background
    }, 15000);
    return () => clearInterval(t);
  }, []);

  async function runOperation(type: "rescan" | "reload") {
    if (operation) return;
    setOperation(type);
    setOperationMessage(null);
    try {
      if (type === "rescan") {
        const result = await Api.rescan();
        setOperationMessage(`${t("rescanned")} (${result.changed} ${t("changed")})`);
      } else {
        await Api.reload();
        setOperationMessage(t("reloaded"));
      }
      await refresh();
    } catch (e: any) {
      setOperationMessage(e?.body?.message ?? e?.message ?? `${type} failed`);
    } finally {
      setOperation(null);
    }
  }

  if (err) return <div class="center-screen">{err}</div>;
  if (!status) return <div class="center-screen">Loading…</div>;

  return (
    <div class="dashboard">
      <h1 style={{ marginTop: 0 }}>{t("dashboard")}</h1>
      <div class="cards">
        <div class="card"><div class="n">{status.counts.skill ?? 0}</div><div class="l">{t("skills")}</div></div>
        <div class="card"><div class="n">{status.counts.mob ?? 0}</div><div class="l">{t("mobs")}</div></div>
        <div class="card"><div class="n">{status.counts.item ?? 0}</div><div class="l">{t("itemsReadOnly")}</div></div>
        <div class="card"><div class="n">{status.activeSessions}</div><div class="l">{t("activeSessions")}</div></div>
      </div>

      <h2>{t("serverStatus")}</h2>
      <div class="cards">
        <div class="card">
          <div style={{ display: "flex", alignItems: "center" }}>
            <span class={"status-dot " + (status.mythicPresent && status.mythicReady ? "ok" : status.mythicPresent ? "warn" : "bad")} />
            MythicMobs {status.mythicPresent ? (status.mythicReady ? t("ready") : t("loadedNotReady")) : t("notFound")}
          </div>
          <div class="l">{t("version")} {status.mythicVersion || "unknown"}</div>
          {props.canReload && <div class="dashboard-actions"><button onClick={() => runOperation("rescan")} disabled={!!operation}>{operation === "rescan" ? t("scanning") : t("rescanFiles")}</button><button class="primary" onClick={() => runOperation("reload")} disabled={!!operation || !status.mythicPresent}>{operation === "reload" ? t("reloading") : t("reloadMythic")}</button></div>}
        </div>
        <div class="card">
          <div>{t("editorVersion")} v{status.editorVersion}</div>
          <div class="l">Index v{status.indexVersion} · last scan {status.lastScanDurationMs}ms</div>
        </div>
        <div class="card">
          <div>{t("autosaveStatus")}</div>
          <div class="l">{status.autosaveDefault ? `${t("onEvery")} ${status.autosaveDelayMs}ms ${t("inactivity")}` : t("offByDefault")}</div>
        </div>
      </div>
      {operationMessage && <div class="operation-message" role="status">{operationMessage}</div>}

      <h2>{t("recentChanges")}</h2>
      <ul class="changes-list">
        {changes.length === 0 && <li>{t("noChanges")}</li>}
        {changes.map((c) => (
          <li key={c.seq}>
            <span class="act">{c.action}</span> {c.kind ? `${c.kind} ` : ""}
            {c.id ? (
              <a href="#" onClick={(e) => { e.preventDefault(); if (c.kind === "skill" || c.kind === "mob") props.onOpenEntry(c.kind as any, c.id); }} style={{ color: "inherit" }}>
                {c.id}
              </a>
            ) : c.file}
            {" "}{t("by")} {c.actor} · {new Date(c.time).toLocaleTimeString()}
          </li>
        ))}
      </ul>
    </div>
  );
}
