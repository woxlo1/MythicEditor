import { h } from "preact";
import { useMemo, useState } from "preact/hooks";
import { CatalogIndex } from "../monaco/catalogIndex";

interface SkillNode {
  lineIndex: number;
  raw: string;
  body: string;
  supported: boolean;
}

function readNodes(text: string, catalog: CatalogIndex): SkillNode[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const nodes: SkillNode[] = [];
  let inSkills = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const indent = (line.match(/^\s*/) ?? [""])[0].length;
    const section = /^\s{2}(Skills|OnCooldownSkill|FailedConditionsSkill)\s*:/.exec(line);
    if (section) { inSkills = true; continue; }
    if (indent <= 2 && line.trim() !== "") inSkills = false;
    if (!inSkills) continue;
    const item = /^([ \t]*)-\s?(.*)$/.exec(line);
    if (!item || indent <= 2) continue;
    const body = item[2];
    const name = body.match(/^([A-Za-z][A-Za-z0-9_:.-]*)/)?.[1] ?? "";
    nodes.push({ lineIndex: i, raw: line, body, supported: !!name && !!catalog.mechanic(name.split(":").pop() ?? name) });
  }
  return nodes;
}

function replaceLines(text: string, lines: string[]): string {
  const hadFinalNewline = /\r?\n$/.test(text);
  const next = lines.join("\n");
  return hadFinalNewline || !next ? next : next + "\n";
}

export function SkillFlowView(props: { value: string; catalogIndex: CatalogIndex; readOnly: boolean; onChange: (value: string) => void }) {
  const nodes = useMemo(() => readNodes(props.value, props.catalogIndex), [props.value, props.catalogIndex]);
  const [newMechanic, setNewMechanic] = useState(props.catalogIndex.mechanics[0]?.name ?? "");
  const lines = () => props.value.replace(/\r\n/g, "\n").split("\n");

  function move(index: number, direction: -1 | 1) {
    if (props.readOnly) return;
    const target = index + direction;
    if (target < 0 || target >= nodes.length) return;
    const next = lines();
    const a = nodes[index].lineIndex;
    const b = nodes[target].lineIndex;
    [next[a], next[b]] = [next[b], next[a]];
    props.onChange(replaceLines(props.value, next));
  }

  function edit(index: number, body: string) {
    if (props.readOnly) return;
    const next = lines();
    const current = next[nodes[index].lineIndex];
    const indent = (current.match(/^\s*/) ?? [""])[0];
    next[nodes[index].lineIndex] = `${indent}- ${body}`;
    props.onChange(replaceLines(props.value, next));
  }

  function add() {
    if (props.readOnly || !newMechanic) return;
    const next = lines();
    const last = nodes[nodes.length - 1];
    if (last) {
      const indent = (next[last.lineIndex].match(/^\s*/) ?? ["    "])[0];
      next.splice(last.lineIndex + 1, 0, `${indent}- ${newMechanic}`);
    } else {
      const section = next.findIndex((line) => /^\s{2}(Skills|OnCooldownSkill|FailedConditionsSkill)\s*:/.test(line));
      if (section < 0) return;
      next.splice(section + 1, 0, `    - ${newMechanic}`);
    }
    props.onChange(replaceLines(props.value, next));
  }

  return (
    <div class="skill-flow" aria-label="Skill flow editor">
      <div class="skill-flow-header">
        <div>
          <h3>Skill flow</h3>
          <p>Each card maps to one existing YAML skill line. Unsupported syntax is kept as a Raw node.</p>
        </div>
        {!props.readOnly && (
          <div class="skill-flow-add">
            <select value={newMechanic} onChange={(e) => setNewMechanic((e.target as HTMLSelectElement).value)}>
              {props.catalogIndex.mechanics.slice(0, 200).map((m) => <option value={m.name} key={m.name}>{m.name}</option>)}
            </select>
            <button class="primary" onClick={add}>Add node</button>
          </div>
        )}
      </div>
      {nodes.length === 0 ? (
        <div class="flow-empty">No editable `Skills:` list was found. Use Code view to inspect the original YAML.</div>
      ) : (
        <div class="skill-flow-list">
          {nodes.map((node, index) => (
            <div class={"flow-node " + (node.supported ? "supported" : "raw")} key={node.lineIndex}>
              <div class="flow-node-index">{index + 1}</div>
              <div class="flow-node-body">
                <div class="flow-node-title"><span>{node.supported ? "Mechanic" : "Raw"}</span><code>{node.body.split(/[\s{]/)[0] || "empty"}</code></div>
                <input value={node.body} disabled={props.readOnly} onInput={(e) => edit(index, (e.target as HTMLInputElement).value)} aria-label={`Skill node ${index + 1}`} />
              </div>
              {!props.readOnly && <div class="flow-node-actions"><button onClick={() => move(index, -1)} disabled={index === 0}>↑</button><button onClick={() => move(index, 1)} disabled={index === nodes.length - 1}>↓</button></div>}
              {index < nodes.length - 1 && <div class="flow-connector" aria-hidden="true">↓</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
