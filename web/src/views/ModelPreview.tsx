import { RigStage } from "./RigStage";
import { Fragment, h } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { bbAnimationNames, bbModelBounds, embeddedBbTextures, isBbObject, parseBbModel, type BbModel } from "../lib/bbmodel";

function treeLabel(node: unknown): string {
  if (!isBbObject(node)) return "Unnamed";
  return typeof node.name === "string" ? node.name : typeof node.uuid === "string" ? node.uuid.slice(0, 8) : "Group";
}
function renderTree(nodes: unknown[], depth = 0): h.JSX.Element[] {
  const out: h.JSX.Element[] = [];
  nodes.forEach((node, index) => {
    out.push(<div class="model-tree-row" style={{ paddingLeft: `${depth * 14 + 6}px` }} key={`${depth}-${index}-${treeLabel(node)}`}>▸ {treeLabel(node)}</div>);
    if (isBbObject(node) && Array.isArray(node.children)) out.push(...renderTree(node.children, depth + 1));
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
  const [error, setError] = useState<string | null>(null);


  async function load(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    setError(null);
    try {
      const parsed = parseBbModel(await file.text());
      setModel(parsed);
    } catch (e: any) {
      setModel(null);
      setError(e?.message ?? "Could not parse the bbmodel file.");
    }
  }

  const elements = Array.isArray(model?.elements) ? model.elements : [];
  const textures = model ? embeddedBbTextures(model) : [];
  const animationNames = model ? bbAnimationNames(model) : [];
  const bounds = useMemo(() => {
    return bbModelBounds(elements);
  }, [elements]);

  return <div class="model-preview">
    <button onClick={async ()=>{
      try {
        const res = await fetch("./beacon.bbmodel");
        if (!res.ok) throw Error(res.statusText);
        await load(new File([await res.blob()],"beacon.bbmodel"));
      } catch(e){setError(String(e));}
    }}>Beacon.bbmodel · Demo</button>
    <div class="model-toolbar"><div><h1>Model Preview</h1><p>Local Blockbench `.bbmodel` inspector and 3D animation preview.</p></div><label class="model-file-button">Open .bbmodel<input type="file" accept=".bbmodel,application/json" onChange={(e) => load((e.target as HTMLInputElement).files?.[0])} /></label></div>
    {error && <div class="model-error">{error}</div>}
    {!model ? <div class="model-empty"><h2>Load a Blockbench model</h2><p>Select a `.bbmodel` file. The file stays in your browser and is not uploaded.</p></div> : <div class="model-layout">
      <aside class="model-sidebar"><h3>{model.name || model.model_identifier || fileName}</h3><div class="model-meta">{elements.length} cube elements · {model.resolution?.width ?? "?"}×{model.resolution?.height ?? "?"} texture</div>{textures.length > 0 && <><h4>Textures</h4><div class="model-textures">{textures.map((texture, index) => <figure key={index}><img src={texture.source} alt={texture.name || `Texture ${index + 1}`} /><figcaption>{texture.name || `Texture ${index + 1}`}</figcaption></figure>)}</div></>}<h4>Outliner</h4><div class="model-tree">{Array.isArray(model.outliner) && model.outliner.length ? renderTree(model.outliner) : <div class="model-muted">No outliner data</div>}</div><h4>Animations</h4><div class="model-tree">{animationNames.map((name) => <div class="model-tree-row" key={name}>▶ {name}</div>)}</div></aside>
      <RigStage key={fileName} model={model}/>
    </div>}
  </div>;
}
