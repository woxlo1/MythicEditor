import { findYamlSyntaxIssues, type EditorKind } from "./context";
import type { CatalogIndex, NameIndex } from "./catalogIndex";

export interface ProjectDiagnostic {
  severity: "error" | "warning" | "info";
  message: string;
  startLineNumber: number;
  startColumn: number;
  endLineNumber: number;
  endColumn: number;
}

export function computeProjectDiagnostics(text: string, kind: EditorKind, ci: CatalogIndex, names: NameIndex): ProjectDiagnostic[] {
  const diagnostics: ProjectDiagnostic[] = findYamlSyntaxIssues(text).map((issue) => ({
    severity: "error", message: issue.message, startLineNumber: issue.line, startColumn: issue.column,
    endLineNumber: issue.line, endColumn: issue.column + 1
  }));
  const lines = text.split("\n");
  let section = "";
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.replace(/\s+#.*$/, "");
    const indent = (line.match(/^\s*/) ?? [""])[0].length;
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (indent === 0) { section = ""; continue; }
    if (indent <= 2 && !trimmed.startsWith("-")) {
      const key = /^([A-Za-z0-9_]+)\s*:/.exec(trimmed)?.[1]?.toLowerCase() ?? "";
      section = key;
      if (kind === "mob" && key === "type") {
        const value = /^\S+\s*:\s*([^\s#]+)/.exec(trimmed)?.[1] ?? "";
        const known = ci.enumValues("entitytype").some((item) => item.toLowerCase() === value.toLowerCase());
        const custom = names.mobs.some((item) => item.toLowerCase() === value.toLowerCase());
        if (value && !known && !custom && !value.startsWith("<")) diagnostics.push({ severity: "info", message: `Mob Type '${value}' is not a known vanilla entity or indexed mob; verify MythicMobs/addon syntax`, startLineNumber: i + 1, startColumn: raw.indexOf(value) + 1, endLineNumber: i + 1, endColumn: raw.indexOf(value) + value.length + 1 });
      }
      continue;
    }
    if (kind !== "mob" || section !== "skills" || indent < 2 || !trimmed.startsWith("-")) continue;
    const refs = [...trimmed.matchAll(/\b(?:skill|metaskill):([A-Za-z0-9_.-]+)/gi)];
    for (const match of refs) {
      const id = match[1];
      if (!names.skills.some((skill) => skill.toLowerCase() === id.toLowerCase())) {
        const column = raw.indexOf(match[0]) + 1;
        diagnostics.push({ severity: "warning", message: `Unknown skill '${id}'`, startLineNumber: i + 1, startColumn: column, endLineNumber: i + 1, endColumn: column + match[0].length });
      }
    }
  }
  return diagnostics;
}
