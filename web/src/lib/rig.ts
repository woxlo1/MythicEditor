import * as T from "three";
import { isBbObject, type BbModel } from "./bbmodel";

type Data = Record<string, any>;
const vec = (v: unknown, fallback = 0) => {
  if (v === undefined) return new T.Vector3().setScalar(fallback);
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) throw Error("Invalid XYZ");
  return new T.Vector3(v[0], v[1], v[2]);
};
const radians = Math.PI / 180;

// Interpolation belongs to the outgoing key. Keep the default sampler for
// ordinary segments, including quaternion slerp, within mixed tracks.
function applySteps(track:T.KeyframeTrack, frames:Data[]) {
  if (!frames.some(f=>f.interpolation==="step")) return;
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
      return sample(frames[lo-1]?.interpolation==="step" ? track.times[lo-1] : time);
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
        for (const frame of keys) {
          if (frame.interpolation && !["linear","step"].includes(frame.interpolation)) warnings.add("Approximated: "+frame.interpolation);
          const point = frame.data_points[0];
          const axes = ["x","y","z"].map(k=>Number(point[k] ?? (channel==="scale"?1:0)));
          if (!axes.every(Number.isFinite) || !Number.isFinite(frame.time)) { warnings.add("Expression / invalid key"); break; }
          const value = vec(axes);
          if (channel === "rotation") {
            const angles = value.multiplyScalar(radians).add(new T.Vector3(bone.rotation.x,bone.rotation.y,bone.rotation.z));
            values.push(...new T.Quaternion().setFromEuler(new T.Euler(angles.x,angles.y,angles.z,"ZYX")).toArray());
          } else values.push(...(channel==="position"?value.add(bone.position):value.multiply(bone.scale)).toArray());
        }
        const rotation = channel === "rotation";
        if (values.length !== keys.length*(rotation?4:3)) continue;
        const Track = rotation ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
        const track = new Track(bone.uuid+"."+(rotation?"quaternion":channel),keys.map((f:Data)=>f.time),values);
        applySteps(track,keys);
        tracks.push(track);
      }
    }
    const name = anim.name || key;
    if (tracks.length) clips.set(name,new T.AnimationClip(name,Number(anim.length)||-1,tracks));
    else warnings.add("Unsupported animation: "+name);
  }
  return {root,bones,clips,warnings};
}
