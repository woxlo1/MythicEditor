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
test("catmullrom keyframes curve between neighboring positions",()=>{
  const {root,bones,clips,warnings}=rig({outliner:[{uuid:"b",children:[]}],animations:[{
    name:"curve",length:3,animators:{b:{keyframes:[0,1,2,3].map((time)=>({
      time,channel:"position",interpolation:time===1?"catmullrom":"linear",data_points:[{x:[0,1,1,0][time]}]
    }))}}
  }]},[]);
  const mixer=new AnimationMixer(root);
  mixer.clipAction(clips.get("curve")!).play();
  mixer.setTime(1.5);
  assert.ok(Math.abs(bones.get("b")!.position.x-1.125)<1e-5);
  assert.equal(warnings.size,0);
});
test("bezier keyframes honor time and value handles",()=>{
  const {root,bones,clips,warnings}=rig({outliner:[{uuid:"b",children:[]}],animations:[{
    name:"bezier",length:1,animators:{b:{keyframes:[
      {time:0,channel:"position",interpolation:"bezier",data_points:[{x:0}],bezier_right_time:[0.25,0,0],bezier_right_value:[2,0,0]},
      {time:1,channel:"position",data_points:[{x:1}],bezier_left_time:[-0.25,0,0],bezier_left_value:[-2,0,0]}
    ]}}
  }]},[]);
  const mixer=new AnimationMixer(root);
  mixer.clipAction(clips.get("bezier")!).play();
  mixer.setTime(0.25);
  assert.ok(Math.abs(bones.get("b")!.position.x-0.723507)<1e-4);
  assert.equal(warnings.size,0);
});
test("bezier keys without explicit handles remain linear",()=>{
  const {root,bones,clips}=rig({outliner:[{uuid:"b",children:[]}],animations:[{
    name:"bezier-default",length:1,animators:{b:{keyframes:[
      {time:0,channel:"position",interpolation:"bezier",data_points:[{x:0}]},
      {time:1,channel:"position",data_points:[{x:1}]}
    ]}}
  }]},[]);
  const mixer=new AnimationMixer(root);
  mixer.clipAction(clips.get("bezier-default")!).play();
  mixer.setTime(0.25);
  assert.ok(Math.abs(bones.get("b")!.position.x-0.25)<1e-5);
});
test("hidden bounding cubes do not obscure the visible model",()=>{
  const {root}=rig({elements:[{from:[0,0,0],to:[1,1,1]},{visibility:false,from:[-100,0,0],to:[100,100,100]} as any]},[]);
  assert.equal(root.children.length,1);
});
