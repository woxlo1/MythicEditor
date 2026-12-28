import { h } from "preact";
import { useMemo, useState } from "preact/hooks";

interface BbElement { name?: string; from?: number[]; to?: number[]; color?: number; }
interface BbModel { name?: string; model_identifier?: string; resolution?: { width?: number; height?: number }; elements?: BbElement[]; outliner?: unknown[]; animations?: Record<string, unknown> | unknown[]; }

function isObject(value: unknown): value is Record<string, unknown> { return !!value && typeof value === "object"; }
function treeLabel(node: unknown): string {
  if (!isObject(node)) return "Unnamed";
  return typeof node.name === "string" ? node.name : typeof node.uuid === "string" ? node.uuid.slice(0, 8) : "Group";
}
function renderTree(nodes: unknown[], depth = 0): h.JSX.Element[] {
  const out: h.JSX.Element[] = [];
  nodes.forEach((node, index) => {
    out.push(<div class="model-tree-row" style={{ paddingLeft: `${depth * 14 + 6}px` }} key={`${depth}-${index}-${treeLabel(node)}`}>▸ {treeLabel(node)}</div>);
    if (isObject(node) && Array.isArray(node.children)) out.push(...renderTree(node.children, depth + 1));
  });
  return out;
}

export function ModelPreview() {
  const [model, setModel] = useState<BbModel | null>(null);
  const [fileName, setFileName] = useState("");
  const [angle, setAngle] = useState(25);
  const [error, setError] = useState<string | null>(null);

  async function load(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    setError(null);
    try {
      const parsed = JSON.parse(await file.text());
      if (!isObject(parsed)) throw new Error("The file root is not a JSON object.");
      setModel(parsed as BbModel);
    } catch (e: any) {
      setModel(null);
      setError(e?.message ?? "Could not parse the bbmodel file.");
    }
  }

  const elements = Array.isArray(model?.elements) ? model.elements : [];
  const bounds = useMemo(() => {
    const points = elements.flatMap((e) => [e.from ?? [], e.to ?? []]).filter((p) => p.length >= 3) as number[][];
    if (!points.length) return { min: [-16, -16, -16], max: [16, 16, 16] };
    return { min: [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.min(...points.map((p) => p[2]))], max: [Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1])), Math.max(...points.map((p) => p[2]))] };
  }, [elements]);
  const scale = 7;
  const project = (p: number[]) => ({ x: 180 + (p[0] - p[2]) * scale * 0.7, y: 210 - p[1] * scale + (p[0] + p[2]) * scale * 0.35 });

  return <div class="model-preview">
    <div class="model-toolbar"><div><h1>Model Preview</h1><p>Local Blockbench `.bbmodel` inspector and lightweight cube preview.</p></div><label class="model-file-button">Open .bbmodel<input type="file" accept=".bbmodel,application/json" onChange={(e) => load((e.target as HTMLInputElement).files?.[0])} /></label></div>
    {error && <div class="model-error">{error}</div>}
    {!model ? <div class="model-empty"><h2>Load a Blockbench model</h2><p>Select a `.bbmodel` file. The file stays in your browser and is not uploaded.</p></div> : <div class="model-layout">
      <aside class="model-sidebar"><h3>{model.name || model.model_identifier || fileName}</h3><div class="model-meta">{elements.length} cube elements · {model.resolution?.width ?? "?"}×{model.resolution?.height ?? "?"} texture</div><h4>Outliner</h4><div class="model-tree">{Array.isArray(model.outliner) && model.outliner.length ? renderTree(model.outliner) : <div class="model-muted">No outliner data</div>}</div><h4>Animations</h4><div class="model-tree">{Array.isArray(model.animations) ? model.animations.map((_, i) => <div class="model-tree-row" key={i}>▶ Animation {i + 1}</div>) : model.animations && isObject(model.animations) ? Object.keys(model.animations).map((name) => <div class="model-tree-row" key={name}>▶ {name}</div>) : <div class="model-muted">No animations</div>}</div></aside>
      <main class="model-stage"><div class="model-stage-controls"><label>Rotation <input type="range" min="-180" max="180" value={angle} onInput={(e) => setAngle(Number((e.target as HTMLInputElement).value))} /></label><span>{angle}°</span></div><svg viewBox="0 0 360 300" role="img" aria-label="Simplified bbmodel cube preview"><g transform={`rotate(${angle / 8} 180 150)`}>{elements.map((element, i) => { const from = element.from ?? [0, 0, 0]; const to = element.to ?? from; const a = project(from); const b = project([to[0], from[1], from[2]]); const c = project([from[0], to[1], from[2]]); const width = Math.max(4, Math.abs(b.x - a.x)); const height = Math.max(4, Math.abs(c.y - a.y)); return <rect key={i} x={Math.min(a.x, b.x)} y={Math.min(a.y, c.y)} width={width} height={height} fill={`hsl(${(element.color ?? i * 37) % 360} 65% 58%)`} opacity="0.8" stroke="#e3e3e6" />; })}</g></svg><div class="model-notice">Preview limitation: rotations, textures, bone transforms, animation playback, and ModelEngine-specific behavior are not represented by this lightweight viewer yet.</div></main>
    </div>}
  </div>;
}
