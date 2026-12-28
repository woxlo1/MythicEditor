import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {AnimationMixer, Texture, Vector3} from "three";
import {rig} from "../src/lib/rig";

test("Beacon inherits yaw and interpolates local translation and scale",()=>{
  const model = JSON.parse(readFileSync("public/beacon.bbmodel","utf8"));
  const texture = new Texture();
  const {root,bones,clips} = rig(model,[texture]);
  const mixer = new AnimationMixer(root);
  mixer.clipAction(clips.get("Swing")!).play();
  mixer.setTime(0.5);
  const arm = bones.get("arm")!;
  assert.equal(arm.scale.x,1.5);
  assert.equal(arm.position.y,6);
  assert.ok(arm.localToWorld(new Vector3(1,0,0)).distanceTo(new Vector3(1.5/Math.sqrt(2),6,-1.5/Math.sqrt(2)))<1e-5);
  assert.ok((arm.children[0] as any).material.every((m:any)=>m.map===texture));
});
test("mixed step and linear keys survive backwards scrubbing",()=>{
  const {root,bones,clips}=rig({outliner:[{uuid:"b",children:[]}], animations:[{
    name:"test",length:3,animators:{b:{keyframes:[0,1,2].map(time=>({
      time,channel:"position",interpolation:time?"linear":"step",data_points:[{x:time*10}]
    }))}}
  }]},[]);
  const mixer=new AnimationMixer(root);
  mixer.clipAction(clips.get("test")!).play();
  for(const [time,x] of [[1.5,15],[0.75,0],[1,10]]){
    mixer.setTime(time);
    assert.equal(bones.get("b")!.position.x,x);
  }
});
test("hidden bounding cubes do not obscure the visible model",()=>{
  const {root}=rig({elements:[{from:[0,0,0],to:[1,1,1]},{visibility:false,from:[-100,0,0],to:[100,100,100]} as any]},[]);
  assert.equal(root.children.length,1);
});
