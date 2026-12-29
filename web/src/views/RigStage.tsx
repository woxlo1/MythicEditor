import {h} from "preact";
import {useEffect,useRef,useState} from "preact/hooks";
import * as T from "three";
import {rig} from "../lib/rig";
import {rigWarningLabel} from "../lib/rigWarnings";
import {embeddedBbTextures,type BbModel} from "../lib/bbmodel";
import {useLocale} from "../lib/i18n";

export function RigStage({model}:{model:BbModel}) {
  const ja = useLocale().locale === "ja";
  const canvas = useRef<HTMLCanvasElement>(null);
  const [sceneData,setSceneData] = useState<ReturnType<typeof rig>>();
  const [error,setError] = useState("");
  const [name,select] = useState("");
  const [time,seek] = useState(0);
  const [playing,play] = useState(false);
  const [yaw,rotate] = useState(30);
  const [zoom,scale] = useState(1);
  const [radius,resize] = useState(0);
  const [rangeShape,setRangeShape] = useState<"none"|"sphere"|"circle"|"box">("none");
  const [particles,show] = useState(false);
  const draw = useRef<()=>void>(()=>{});
  const clip = sceneData?.clips.get(name);
  const active = useRef<T.AnimationClip>();
  useEffect(()=>{
    let renderer:T.WebGLRenderer | undefined;
    const scene = new T.Scene();
    const textures:T.Texture[] = [];
    try {
      const maps = model.textures?.map(t=>{
        if (!embeddedBbTextures({textures:[t]}).length) return null;
        const map = new T.TextureLoader().load(t.source!,()=>draw.current(),undefined,()=>setError("Texture decode failed"));
        map.colorSpace=T.SRGBColorSpace;
        map.magFilter=T.NearestFilter;
        textures.push(map);
        return map;
      }) ?? [];
      const data = rig(model,maps);
      scene.add(data.root);
      renderer = new T.WebGLRenderer({canvas:canvas.current!,alpha:true,antialias:true});
      renderer.setSize(900,600,false);
      const sphere = new T.Box3().setFromObject(data.root).getBoundingSphere(new T.Sphere());
      const span = Math.max(1,sphere.radius)*1.5;
      const camera = new T.OrthographicCamera(-span*1.5,span*1.5,span,-span,0.01,span*20);
      const attack = new T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>(new T.SphereGeometry(1,20,12),new T.MeshBasicMaterial({wireframe:true,color:0xc783ff,transparent:true,opacity:0.3}));
      const sparks = new T.Points(new T.BufferGeometry().setFromPoints(Array.from({length:48},(_,i)=>
        new T.Vector3(Math.cos(i*2.4),i/24-1,Math.sin(i*2.4)))),new T.PointsMaterial({color:0x67ffee,size:4,sizeAttenuation:false}));
      scene.add(attack,sparks);
      const mixer = new T.AnimationMixer(data.root);
      setSceneData(data);
      draw.current=()=>renderer?.render(scene,camera);
      controls.current=(angle,z,r,shape,visible,animation,seconds)=>{
        camera.position.set(Math.sin(angle)*4,2,Math.cos(angle)*4).multiplyScalar(span).add(sphere.center);
        camera.lookAt(sphere.center);
        camera.zoom=z;
        camera.updateProjectionMatrix();
        attack.visible=r>0 && shape!=="none";
        const geometry = shape==="box" ? new T.BoxGeometry(2,2,2) : shape==="circle" ? new T.CircleGeometry(1,32) : new T.SphereGeometry(1,20,12);
        if(shape==="circle") geometry.rotateX(-Math.PI/2);
        attack.material.wireframe=shape!=="circle";
        attack.material.opacity=shape==="circle"?0.14:shape==="box"?0.14:0.3;
        if(attack.geometry.type!==geometry.type) {
          attack.geometry.dispose();
          attack.geometry=geometry;
        } else geometry.dispose();
        attack.scale.setScalar(r*16);
        sparks.visible=visible;
        sparks.scale.setScalar(r*16 || span/2);
        sparks.rotation.y=seconds*2;
        if(active.current !== animation) {
          mixer.stopAllAction();
          active.current = animation;
        }
        if(animation){
          mixer.clipAction(animation).setLoop(T.LoopOnce,1).play().clampWhenFinished=true;
          mixer.setTime(seconds);
        }
        draw.current();
      };
    } catch(e){setError(String(e));}
    return ()=>{
      draw.current=()=>{};
      scene.traverse(obj=>{
        if(obj instanceof T.Mesh || obj instanceof T.Points){
          obj.geometry.dispose();
          for(const mat of [obj.material].flat()) mat.dispose();
        }
      });
      textures.forEach(t=>t.dispose());
      renderer?.dispose();
    };
  },[model]);
  const controls = useRef<(angle:number,z:number,r:number,shape:"none"|"sphere"|"circle"|"box",visible:boolean,anim:T.AnimationClip|undefined,seconds:number)=>void>(()=>{});
  useEffect(()=>controls.current(yaw*Math.PI/180,zoom,radius,rangeShape,particles,clip,time),[sceneData,yaw,zoom,radius,rangeShape,particles,clip,time]);
  useEffect(()=>{
    if(!playing || !clip || clip.duration<=0) return;
    let last=performance.now(), frame:number;
    function step(now:number){
      const elapsed=(now-last)/1000;
      last=now;
      seek(t=>(t+elapsed)%clip!.duration);
      frame=requestAnimationFrame(step);
    }
    frame=requestAnimationFrame(step);
    return ()=>cancelAnimationFrame(frame);
  },[playing,clip]);
  return <main class="model-stage">
    <div class="model-stage-controls">
      <label>{ja?"回転":"Rotation"}<input type="range" min="-180" max="180" value={yaw} onInput={e=>rotate(+e.currentTarget.value)}/></label>
      <label>{ja?"倍率":"Zoom"}<input type="range" min=".1" max="3" step=".05" value={zoom} onInput={e=>scale(+e.currentTarget.value)}/></label>
      <label>{ja?"範囲ガイド":"Range guide"}<select value={rangeShape} onChange={e=>setRangeShape(e.currentTarget.value as typeof rangeShape)}><option value="none">{ja?"なし":"None"}</option><option value="sphere">{ja?"球":"Sphere"}</option><option value="circle">{ja?"円":"Circle"}</option><option value="box">{ja?"箱":"Box"}</option></select></label>
      <label>{ja?"半径 (ブロック)":"Radius (blocks)"}<input class="range-size" type="number" min="0" max="64" value={radius} onInput={e=>resize(Math.min(64,Math.max(0,+e.currentTarget.value)))}/></label>
      <label><input type="checkbox" checked={particles} onChange={e=>show(e.currentTarget.checked)}/>{ja?"粒子":"Particles"}</label>
    </div>
    {error && <div role="alert">{error}</div>}
    <canvas ref={canvas} style={{width:"100%",background:"var(--bg-0)"}} aria-label="3D"/>
    <div class="model-animation-controls">
      <select value={name} onChange={e=>{select(e.currentTarget.value);play(false);seek(0)}}>
        <option value="">{ja?"静止姿勢":"Rest pose"}</option>
        {Array.from(sceneData?.clips.keys() ?? []).map(n=><option key={n}>{n}</option>)}
      </select>
      <button disabled={!clip} onClick={()=>play(!playing)}>{playing?(ja?"一時停止":"Pause"):(ja?"再生":"Play")}</button>
      <input aria-label="Seconds" type="range" min="0" max={clip?.duration ?? 0} step=".001" disabled={!clip} value={time} onInput={e=>{play(false);seek(+e.currentTarget.value)}}/>
      <span>{time.toFixed(2)}s / {clip?.duration ?? 0}s</span>
    </div>
    <div class="model-notice">{ja?"範囲・粒子は手動の目安表示で、スキルYAMLから読み込んでいません。ModelEngineとの一致も未確認です。":"Range and particles are manual visual guides; they are not read from Skill YAML. ModelEngine parity is also unverified."} {Array.from(sceneData?.warnings ?? []).map(w=>rigWarningLabel(w,ja)).join(" · ")}</div>
  </main>;
}
