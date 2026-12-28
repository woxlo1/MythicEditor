import { Fragment, h } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";

interface BbElement { name?: string; from?: number[]; to?: number[]; color?: number; }
interface BbTexture { name?: string; source?: string; width?: number; height?: number; }
interface BbModel { name?: string; model_identifier?: string; resolution?: { width?: number; height?: number }; elements?: BbElement[]; outliner?: unknown[]; animations?: Record<string, unknown> | unknown[]; textures?: BbTexture[]; }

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
  const [rangeType, setRangeType] = useState<"none" | "circle" | "box" | "sphere">("none");
  const [rangeSize, setRangeSize] = useState(5);
  const [particles, setParticles] = useState(false);
  const animationNames = Array.isArray(model?.animations) ? model.animations.map((_, i) => `Animation ${i + 1}`) : model?.animations && isObject(model.animations) ? Object.keys(model.animations) : [];
  const [selectedAnimation, setSelectedAnimation] = useState("");
  const [animationTime, setAnimationTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setAnimationTime((value) => value >= 100 ? 0 : value + 1), 100);
    return () => window.clearInterval(timer);
  }, [playing]);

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
  const textures = Array.isArray(model?.textures) ? model.textures.filter((texture) => typeof texture.source === "string" && texture.source.startsWith("data:image/")) : [];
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
      <aside class="model-sidebar"><h3>{model.name || model.model_identifier || fileName}</h3><div class="model-meta">{elements.length} cube elements · {model.resolution?.width ?? "?"}×{model.resolution?.height ?? "?"} texture</div>{textures.length > 0 && <><h4>Textures</h4><div class="model-textures">{textures.map((texture, index) => <figure key={index}><img src={texture.source} alt={texture.name || `Texture ${index + 1}`} /><figcaption>{texture.name || `Texture ${index + 1}`}</figcaption></figure>)}</div></>}<h4>Outliner</h4><div class="model-tree">{Array.isArray(model.outliner) && model.outliner.length ? renderTree(model.outliner) : <div class="model-muted">No outliner data</div>}</div><h4>Animations</h4><div class="model-tree">{Array.isArray(model.animations) ? model.animations.map((_, i) => <div class="model-tree-row" key={i}>▶ Animation {i + 1}</div>) : model.animations && isObject(model.animations) ? Object.keys(model.animations).map((name) => <div class="model-tree-row" key={name}>▶ {name}</div>) : <div class="model-muted">No animations</div>}</div></aside>
      <main class="model-stage"><div class="model-stage-controls"><label>Rotation <input type="range" min="-180" max="180" value={angle} onInput={(e) => setAngle(Number((e.target as HTMLInputElement).value))} /></label><span>{angle}°</span><label>Range <select value={rangeType} onChange={(e) => setRangeType((e.target as HTMLSelectElement).value as typeof rangeType)}><option value="none">None</option><option value="circle">Circle</option><option value="box">Box</option><option value="sphere">Sphere</option></select></label><label>Size <input class="range-size" type="number" min="1" max="32" value={rangeSize} onInput={(e) => setRangeSize(Number((e.target as HTMLInputElement).value))} /></label><label><input type="checkbox" checked={particles} onChange={(e) => setParticles((e.target as HTMLInputElement).checked)} /> Particles</label></div><svg viewBox="0 0 360 300" role="img" aria-label="Simplified bbmodel cube preview"><g transform={`rotate(${angle / 8} 180 150)`}>{elements.map((element, i) => { const from = element.from ?? [0, 0, 0]; const to = element.to ?? from; const a = project(from); const b = project([to[0], from[1], from[2]]); const c = project([from[0], to[1], from[2]]); const width = Math.max(4, Math.abs(b.x - a.x)); const height = Math.max(4, Math.abs(c.y - a.y)); return <rect key={i} x={Math.min(a.x, b.x)} y={Math.min(a.y, c.y)} width={width} height={height} fill={`hsl(${(element.color ?? i * 37) % 360} 65% 58%)`} opacity="0.8" stroke="#e3e3e6" />; })}{rangeType === "circle" && <ellipse cx="180" cy="210" rx={rangeSize * 8} ry={rangeSize * 3} fill="none" stroke="#d992ff" stroke-width="2" stroke-dasharray="5 4" />}{rangeType === "sphere" && <ellipse cx="180" cy="150" rx={rangeSize * 7} ry={rangeSize * 7} fill="rgba(91,156,246,.12)" stroke="#5b9cf6" stroke-width="2" stroke-dasharray="5 4" />}{rangeType === "box" && <rect x={180 - rangeSize * 7} y={150 - rangeSize * 5} width={rangeSize * 14} height={rangeSize * 10} fill="rgba(224,179,65,.12)" stroke="#e0b341" stroke-width="2" stroke-dasharray="5 4" />}{particles && Array.from({ length: 12 }, (_, i) => <circle key={`p-${i}`} cx={150 + (i * 31) % 60} cy={90 + (i * 47) % 110} r="2.5" fill="#6de0d0" />)}</g></svg><div class="model-animation-controls"><select value={selectedAnimation} onChange={(e) => { setSelectedAnimation((e.target as HTMLSelectElement).value); setAnimationTime(0); }}><option value="">No animation selected</option>{animationNames.map((name) => <option value={name} key={name}>{name}</option>)}</select><button onClick={() => setPlaying((value) => !value)} disabled={!selectedAnimation}>{playing ? "Pause" : "Play"}</button><input type="range" min="0" max="100" value={animationTime} disabled={!selectedAnimation} onInput={(e) => setAnimationTime(Number((e.target as HTMLInputElement).value))} /><span>{animationTime}%</span></div><div class="model-notice">Preview limitation: range shapes and particles are visual guides only; they are not connected to MythicMobs mechanics or live hit detection. Animation controls show playback position but do not yet deform bones or reproduce ModelEngine behavior.</div></main>
    </div>}
  </div>;
}
