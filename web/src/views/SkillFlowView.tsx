import { h } from "preact";
import { useMemo, useState } from "preact/hooks";
import { CatalogIndex } from "../monaco/catalogIndex";
import { setSkillParameter } from "../lib/skillParameter";
import { isSafeFlowLine, joinFlowLines } from "../lib/flowSafety";
import { useLocale } from "../lib/i18n";

interface SkillNode {
  lineIndex: number;
  sectionIndex: number;
  raw: string;
  body: string;
  supported: boolean;
  safe: boolean;
}

function readNodes(text: string, catalog: CatalogIndex): SkillNode[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const nodes: SkillNode[] = [];
  let inSkills = false;
  let sectionIndex = -1;
  let itemIndent: number | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const indent = (line.match(/^\s*/) ?? [""])[0].length;
    const section = /^\s{2}(Skills|OnCooldownSkill|FailedConditionsSkill)\s*:/.exec(line);
    if (section) { inSkills = true; sectionIndex = i; itemIndent = null; continue; }
    if (indent <= 2 && line.trim() !== "" && !/^\s*-\s/.test(line)) inSkills = false;
    if (!inSkills) continue;
    const item = /^([ \t]*)-\s?(.*)$/.exec(line);
    if (!item || indent < 2) continue;
    if (itemIndent === null) itemIndent = indent;
    if (indent !== itemIndent) continue;
    const body = item[2];
    const name = body.match(/^([A-Za-z][A-Za-z0-9_:.-]*)/)?.[1] ?? "";
    nodes.push({ lineIndex: i, sectionIndex, raw: line, body, safe: isSafeFlowLine(lines, i), supported: !!name && !!catalog.mechanic(name.split(":").pop() ?? name) });
  }
  return nodes;
}

function replaceLines(text: string, lines: string[]): string {
  return joinFlowLines(text, lines);
}

export function SkillFlowView(props: { value: string; catalogIndex: CatalogIndex; readOnly: boolean; onChange: (value: string) => void }) {
  const nodes = useMemo(() => readNodes(props.value, props.catalogIndex), [props.value, props.catalogIndex]);
  const [newMechanic, setNewMechanic] = useState(props.catalogIndex.mechanics[0]?.name ?? "");
  const [mode, setMode] = useState<"flow" | "timeline">("flow");
  const [selected, setSelected] = useState<number | null>(null);
  const [parameterError, setParameterError] = useState("");
  const lines = () => props.value.replace(/\r\n/g, "\n").split("\n");

  const { locale } = useLocale();
  const ja = locale === "ja";

  function move(index: number, direction: -1 | 1) {
    if (props.readOnly) return;
    const target = index + direction;
    if (target < 0 || target >= nodes.length || nodes[index].sectionIndex !== nodes[target].sectionIndex || !nodes[index].safe || !nodes[target].safe) return;
    const next = lines();
    const a = nodes[index].lineIndex;
    const b = nodes[target].lineIndex;
    [next[a], next[b]] = [next[b], next[a]];
    props.onChange(replaceLines(props.value, next));
  }

  function duplicate(index: number) {
    if (props.readOnly || !nodes[index].safe) return;
    const node = nodes[index];
    const next = lines();
    next.splice(node.lineIndex + 1, 0, next[node.lineIndex]);
    props.onChange(replaceLines(props.value, next));
    setSelected(index + 1);
  }

  function remove(index: number) {
    if (props.readOnly || !nodes[index].safe) return;
    const node = nodes[index];
    const next = lines();
    next.splice(node.lineIndex, 1);
    props.onChange(replaceLines(props.value, next));
    setSelected(index > 0 ? index - 1 : null);
  }

  function edit(index: number, body: string) {
    if (props.readOnly || !nodes[index].safe) return;
    const next = lines();
    const current = next[nodes[index].lineIndex];
    const indent = (current.match(/^\s*/) ?? [""])[0];
    next[nodes[index].lineIndex] = `${indent}- ${body}`;
    props.onChange(replaceLines(props.value, next));
  }

  function parameterValue(body: string, names: string[]): string {
    const name = names.map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    const match = new RegExp(`(?:^|[;{])(?:${name})=([^;}]*)`, "i").exec(body);
    return match?.[1]?.trim() ?? "";
  }

  function updateParameter(index: number, names: string[], value: string) {
    if (props.readOnly || !nodes[index].safe) return;
    const node = nodes[index];
    const next = lines();
    const current = next[node.lineIndex];
    const indent = (current.match(/^\s*/) ?? [""])[0];
    const body = node.body;
    const updated = setSkillParameter(body, names, value);
    if (updated === null) {
      setParameterError("This syntax cannot be edited safely here. Use Code view.");
      return;
    }
    setParameterError("");
    next[node.lineIndex] = `${indent}- ${updated}`;
    props.onChange(replaceLines(props.value, next));
  }

  function add() {
    if (props.readOnly || !newMechanic) return;
    const next = lines();
    const last = nodes[nodes.length - 1];
    if (last) {
      if (!last.safe) { setParameterError("Cannot add after complex YAML. Use Code view."); return; }
      const indent = (next[last.lineIndex].match(/^\s*/) ?? ["    "])[0];
      next.splice(last.lineIndex + 1, 0, `${indent}- ${newMechanic}`);
    } else {
      const section = next.findIndex((line) => /^\s{2}(Skills|OnCooldownSkill|FailedConditionsSkill)\s*:\s*(?:#.*)?$/.test(line));
      if (section < 0) return;
      next.splice(section + 1, 0, `    - ${newMechanic}`);
    }
    props.onChange(replaceLines(props.value, next));
  }

  return (
    <div class="skill-flow" aria-label="Skill flow editor">
      <div class="skill-flow-header">
        <div>
          <h3>{mode === "flow" ? (ja ? "スキルの流れ" : "Skill flow") : (ja ? "推定タイムライン" : "Estimated timeline")}</h3>
          <p>{mode === "flow" ? (ja ? "各カードはYAMLのスキル行に対応します。Rawは未対応の構文です。" : "Each card maps to one YAML skill line. Unsupported syntax is kept as Raw.") : (ja ? "数値の delay 行だけを集計します。実際の発動時刻はサーバーで確認してください。" : "Only numeric delay lines are plotted. Verify timing on the server.")}</p>
        </div>
        <div class="skill-flow-tools">
          <div class="flow-mode-tabs">
            <button class={mode === "flow" ? "active" : ""} onClick={() => setMode("flow")}>Flow</button>
            <button class={mode === "timeline" ? "active" : ""} onClick={() => setMode("timeline")}>{ja ? "タイムライン" : "Timeline"}</button>
          </div>
          {!props.readOnly && mode === "flow" && (
            <div class="skill-flow-add">
              <select value={newMechanic} onChange={(e) => setNewMechanic((e.target as HTMLSelectElement).value)}>
                {props.catalogIndex.mechanics.slice(0, 200).map((m) => <option value={m.name} key={m.name}>{m.name}</option>)}
              </select>
              <button class="primary" onClick={add}>{ja ? "ノード追加" : "Add node"}</button>
            </div>
          )}
        </div>
      </div>
      {parameterError && <div role="alert" class="flow-empty">{parameterError}</div>}
      {nodes.length === 0 ? (
        <div class="flow-empty">No editable `Skills:` list was found. Use Code view to inspect the original YAML.</div>
      ) : mode === "timeline" ? (
        <div class="skill-timeline">
          <div class="timeline-scale"><span>0 ticks</span><span>{ja ? "待機時間はセクションごとに累積します" : "Delays accumulate within each section"}</span></div>
          {(() => {
            let tick = 0;
            return nodes.map((node, index) => {
              if (nodes[index - 1]?.sectionIndex !== node.sectionIndex) tick = 0;
              const wait = /^(delay\s+)(\d{1,6})(\s*(?:#.*)?)$/i.exec(node.body);
              const delay = wait ? Number(wait[2]) : 0;
              const start = tick;
              tick += delay;
              const width = Math.max(12, delay * 4);
              return <div class="timeline-row" key={node.lineIndex}>
                <span class="timeline-label">{index + 1}. {node.body.split(/[\s{]/)[0] || "empty"}</span>
                <div class="timeline-track"><div class={"timeline-bar " + (node.supported ? "supported" : "raw")} style={{ marginLeft: `${start * 4}px`, width: `${width}px` }} title={`${start} ticks${delay ? ` + ${delay} delay` : ""}`} /></div>
                <span>{start}t ({start / 20}s)</span>
                {wait && <input type="number" min="0" max="999999" aria-label={ja ? "待機時間 (tick)" : "Delay ticks"}
                  disabled={props.readOnly || !node.safe} value={delay}
                  onChange={e => {
                    const value = e.currentTarget.value;
                    if (/^\d{1,6}$/.test(value)) edit(index, wait[1] + value + wait[3]);
                    else e.currentTarget.value = wait[2];
                  }} />}
              </div>;
            });
          })()}
        </div>
      ) : (
        <div class="skill-flow-list">
          {nodes.map((node, index) => (
            <div class={"flow-node " + (node.supported ? "supported" : "raw") + (selected === index ? " selected" : "")} key={node.lineIndex} onClick={() => setSelected(index)}>
              <div class="flow-node-index">{index + 1}</div>
              <div class="flow-node-body">
                <div class="flow-node-title"><span>{node.supported ? "Mechanic" : "Raw"}</span><code>{node.body.split(/[\s{]/)[0] || "empty"}</code></div>
                <input value={node.body} disabled={props.readOnly || !node.safe} onInput={(e) => edit(index, (e.target as HTMLInputElement).value)} aria-label={`Skill node ${index + 1}`} />
                {!node.safe && <div class="flow-params-title">{ja ? "複数行やコメントを含む項目はコード画面で編集してください。" : "Complex or commented item: edit in Code view."}</div>}
                {selected === index && node.supported && node.safe && (() => {
                  const name = node.body.match(/^([A-Za-z][A-Za-z0-9_:.-]*)/)?.[1] ?? "";
                  const entry = props.catalogIndex.mechanic(name.split(":").pop() ?? name);
                  const params = props.catalogIndex.paramsFor("mechanic", entry).slice(0, 8);
                  if (!entry || params.length === 0) return null;
                  return <div class="flow-params">
                    <div class="flow-params-title">{ja ? "既知のパラメーター" : "Known parameters"}</div>
                    {parameterError && <div role="alert" class="flow-params-title">{parameterError}</div>}
                    {params.map((param) => <label key={param.names[0]}><span>{param.names[0]} <small>{param.type}</small></span><input value={parameterValue(node.body, param.names)} disabled={props.readOnly} placeholder={param.default || "optional"} onClick={(e) => e.stopPropagation()} onInput={(e) => updateParameter(index, param.names, (e.target as HTMLInputElement).value)} /></label>)}
                  </div>;
                })()}
              </div>
              {!props.readOnly && <div class="flow-node-actions"><button onClick={(e) => { e.stopPropagation(); move(index, -1); }} disabled={!node.safe || index === 0 || !nodes[index - 1]?.safe || nodes[index - 1]?.sectionIndex !== node.sectionIndex}>↑</button><button onClick={(e) => { e.stopPropagation(); move(index, 1); }} disabled={!node.safe || index === nodes.length - 1 || !nodes[index + 1]?.safe || nodes[index + 1]?.sectionIndex !== node.sectionIndex}>↓</button><button onClick={(e) => { e.stopPropagation(); duplicate(index); }} disabled={!node.safe} title="Duplicate node">⧉</button><button class="danger" onClick={(e) => { e.stopPropagation(); remove(index); }} disabled={!node.safe} title="Delete node">×</button></div>}
              {index < nodes.length - 1 && <div class="flow-connector" aria-hidden="true">↓</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
