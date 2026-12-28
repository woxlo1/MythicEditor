import * as T from "three";
import { isBbObject, type BbModel } from "./bbmodel";

type Data = Record<string, any>;
const vec = (v: unknown, fallback = 0) => {
  if (v === undefined) return new T.Vector3().setScalar(fallback);
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) throw Error("Invalid XYZ");
  return new T.Vector3(v[0], v[1], v[2]);
};
const radians = Math.PI / 180;

// Interpolation belongs to the outgoing Blockbench key. Preserve Three's
// default (including quaternion slerp) for linear segments and handle the
// numeric Blockbench curves explicitly for mixed tracks.
function applyBbInterpolation(track:T.KeyframeTrack, frames:Data[], values:number[][], rotation:boolean) {
  if (!frames.some(f=>["step","catmullrom","bezier"].includes(f.interpolation))) return;
  const factory = track as unknown as {createInterpolant:(buffer?:Float32Array)=>T.Interpolant};
  const create = factory.createInterpolant.bind(track);
  factory.createInterpolant = buffer => {
    const sampler = create(buffer);
    const sample = sampler.evaluate.bind(sampler);
    sampler.evaluate = time => {
      let lo=0, hi=track.times.length;
      while(lo<hi) {
        const mid=(lo+hi)>>>1;
        if(track.times[mid]<=time) lo=mid+1;
        else hi=mid;
      }
      const segment=lo-1;
      if(segment<0 || segment>=frames.length-1) return sample(time);
      const frame=frames[segment];
      if(frame.interpolation==="step") return sample(track.times[segment]);
      if(frame.interpolation!=="catmullrom" && frame.interpolation!=="bezier") return sample(time);

      const t0=track.times[segment], t1=track.times[segment+1], dt=t1-t0;
      if(!(dt>0)) return sample(time);
      const out=sample(time) as unknown as Float32Array;
      const progress=Math.max(0,Math.min(1,(time-t0)/dt));
      const componentCount=rotation?3:track.getValueSize();
      const curve:number[]=[];
      for(let axis=0;axis<componentCount;axis++) {
        const p1=values[segment][axis], p2=values[segment+1][axis];
        if(frame.interpolation==="catmullrom") {
          const previous=segment>0?segment-1:segment;
          const next=segment+2<values.length?segment+2:segment+1;
          const timePrevious=track.times[previous], timeNext=track.times[next];
          const m1=previous===segment?(p2-p1):(p2-values[previous][axis])*dt/(t1-timePrevious);
          const m2=next===segment+1?(p2-p1):(values[next][axis]-p1)*dt/(timeNext-t0);
          const u=progress, u2=u*u, u3=u2*u;
          curve.push((2*u3-3*u2+1)*p1+(u3-2*u2+u)*m1+(-2*u3+3*u2)*p2+(u3-u2)*m2);
          continue;
        }
        const leftFrame=frames[segment+1];
        const rightTime=Array.isArray(frame.bezier_right_time)?Number(frame.bezier_right_time[axis]??dt/3):dt/3;
        const leftTime=Array.isArray(leftFrame.bezier_left_time)?Number(leftFrame.bezier_left_time[axis]??-dt/3):-dt/3;
        const rightValue=Array.isArray(frame.bezier_right_value)?Number(frame.bezier_right_value[axis]??(p2-p1)/3):(p2-p1)/3;
        const leftValue=Array.isArray(leftFrame.bezier_left_value)?Number(leftFrame.bezier_left_value[axis]??-(p2-p1)/3):-(p2-p1)/3;
        const x1=Math.max(0,Math.min(dt,rightTime)), x2=Math.max(0,Math.min(dt,dt+leftTime));
        const y1=p1+rightValue, y2=p2+leftValue;
        const cubic=(a:number,b:number,c:number,d:number,u:number)=>{
          const v=1-u; return v*v*v*a+3*v*v*u*b+3*v*u*u*c+u*u*u*d;
        };
        let low=0, high=1;
        for(let iteration=0;iteration<20;iteration++) {
          const mid=(low+high)/2;
          if(cubic(0,x1,x2,dt,mid)<time-t0) low=mid; else high=mid;
        }
        curve.push(cubic(p1,y1,y2,p2,(low+high)/2));
      }
      if(rotation) {
        const q=new T.Quaternion().setFromEuler(new T.Euler(curve[0],curve[1],curve[2],"ZYX"));
        out.set(q.toArray());
      } else out.set(curve);
      return out;
    };
    return sampler;
  };
}

export function rig(model: BbModel, images: (T.Texture | null)[]) {
  const root = new T.Group();
  const bones = new Map<string,T.Group>();
  const cubes = new Map<string,Data>();
  const warnings = new Set<string>();
  const resolution = model.resolution;
  function cube(data: Data, parent: T.Group, pivot: T.Vector3) {
    if (data.visibility === false) return;
    if (!data.from || !data.to) { warnings.add("Mesh"); return; }
    const low = vec(data.from), high = vec(data.to);
    const origin = vec(data.origin);
    const size = high.clone().sub(low);
    const geometry = new T.BoxGeometry(size.x,size.y,size.z);
    geometry.translate(...low.addScaledVector(size,0.5).sub(origin).toArray());
    const uv = geometry.getAttribute("uv");
    const materials = ["east","west","up","down","south","north"].map((side,i) => {
      const face = data.faces?.[side];
      const texture = images[face?.texture];
      if (face && face.texture != null && !texture) warnings.add("External / missing texture");
      if (texture && Array.isArray(face.uv) && face.uv.length === 4) {
        const [u,v,x,y] = face.uv;
        const corners = [[u,v],[x,v],[x,y],[u,y]];
        [0,1,3,2].forEach((corner,j) => {
          const [a,b] = corners[(corner + 4 - (face.rotation || 0)/90) & 3];
          uv.setXY(i*4+j,a/(resolution?.width || 16),1-b/(resolution?.height || 16));
        });
      }
      return new T.MeshBasicMaterial({map:texture ?? null, visible:!data.faces || !!face && face.texture !== null,
        alphaTest:0.2, color:texture ? 0xffffff : 0x759cd9, side:T.DoubleSide});
    });
    const mesh = new T.Mesh(geometry,materials);
    mesh.position.copy(origin).sub(pivot);
    mesh.rotation.setFromVector3(vec(data.rotation).multiplyScalar(radians),"ZYX");
    parent.add(mesh);
  }
  function visit(items: unknown[], parent: T.Group, pivot: T.Vector3, depth: number) {
    if (depth > 64) throw Error("Outliner too deep");
    for (const item of items) {
      if (typeof item === "string") {
        const data = cubes.get(item);
        if (data) cube(data,parent,pivot);
        else warnings.add("Missing element");
        cubes.delete(item);
      } else if (isBbObject(item) && Array.isArray(item.children)) {
        const group = new T.Group();
        group.visible = item.visibility !== false;
        group.name = String(item.name ?? item.uuid);
        const origin = vec(item.origin);
        group.position.copy(origin).sub(pivot);
        group.rotation.setFromVector3(vec(item.rotation).multiplyScalar(radians),"ZYX");
        group.scale.copy(vec(item.scale,1));
        parent.add(group);
        bones.set(String(item.uuid),group);
        visit(item.children,group,origin,depth+1);
      } else warnings.add("Outliner");
    }
  }
  model.elements?.forEach((e:Data,i)=>cubes.set(e.uuid ?? String(i),e));
  visit(model.outliner ?? [],root,new T.Vector3(),0);
  for (const data of cubes.values()) cube(data,root,new T.Vector3());
  const clips = new Map<string,T.AnimationClip>();
  for (const [key,anim] of Object.entries((model.animations ?? {}) as Record<string,Data>)) {
    const tracks: T.KeyframeTrack[] = [];
    for (const [id, animator] of Object.entries<Data>(anim.animators ?? {})) {
      const bone = bones.get(id);
      if (!bone) { warnings.add("Unbound animator"); continue; }
      for (const channel of ["rotation","position","scale"]) {
        const keys = (animator.keyframes ?? []).filter((f:Data)=>f.channel === channel).sort((a:Data,b:Data)=>a.time-b.time);
        if (!keys.length) continue;
        const values:number[] = [];
        const sourceValues:number[][]=[];
        for (const frame of keys) {
          if (frame.interpolation && !["linear","step","catmullrom","bezier"].includes(frame.interpolation)) warnings.add("Unsupported interpolation: "+frame.interpolation);
          const point = frame.data_points[0];
          const axes = ["x","y","z"].map(k=>Number(point[k] ?? (channel==="scale"?1:0)));
          if (!axes.every(Number.isFinite) || !Number.isFinite(frame.time)) { warnings.add("Expression / invalid key"); break; }
          const value = vec(axes);
          let source: T.Vector3;
          if (channel === "rotation") {
            const angles = value.multiplyScalar(radians).add(new T.Vector3(bone.rotation.x,bone.rotation.y,bone.rotation.z));
            source=angles;
            values.push(...new T.Quaternion().setFromEuler(new T.Euler(angles.x,angles.y,angles.z,"ZYX")).toArray());
          } else {
            source=channel==="position"?value.add(bone.position):value.multiply(bone.scale);
            values.push(...source.toArray());
          }
          sourceValues.push(source.toArray());
        }
        const rotation = channel === "rotation";
        if (values.length !== keys.length*(rotation?4:3)) continue;
        const Track = rotation ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
        const track = new Track(bone.uuid+"."+(rotation?"quaternion":channel),keys.map((f:Data)=>f.time),values);
        applyBbInterpolation(track,keys,sourceValues,rotation);
        tracks.push(track);
      }
    }
    const name = anim.name || key;
    if (tracks.length) clips.set(name,new T.AnimationClip(name,Number(anim.length)||-1,tracks));
    else warnings.add("Unsupported animation: "+name);
  }
  return {root,bones,clips,warnings};
}
