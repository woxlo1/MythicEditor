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
