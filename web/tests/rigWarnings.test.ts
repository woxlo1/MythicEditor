import test from "node:test";
import assert from "node:assert/strict";
import {rigWarningLabel} from "../src/lib/rigWarnings";

test("rig warnings are localized without hiding unsupported details",()=>{
  assert.equal(rigWarningLabel("External / missing texture",true),"外部または不足しているテクスチャがあります");
  assert.equal(rigWarningLabel("Unsupported interpolation: bezier-smooth",true),"補間形式「bezier-smooth」は未対応です");
  assert.equal(rigWarningLabel("Unsupported interpolation: bezier-smooth",false),"Unsupported interpolation: bezier-smooth");
});
