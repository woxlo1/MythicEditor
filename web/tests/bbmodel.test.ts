import test from "node:test";
import assert from "node:assert/strict";
import { bbAnimationNames, bbModelBounds, embeddedBbTextures, parseBbModel } from "../src/lib/bbmodel";

test("parses bbmodel JSON and rejects malformed roots/elements", () => {
  assert.equal(parseBbModel('{"name":"Test","elements":[]}').name, "Test");
  assert.throws(() => parseBbModel("[]"), /root is not a JSON object/);
  assert.throws(() => parseBbModel('{"elements":{}}'), /elements field must be an array/);
});

test("extracts named animations and embedded safe image sources only", () => {
  assert.deepEqual(bbAnimationNames({ animations: { walk: {}, idle: {} } }), ["walk", "idle"]);
  assert.deepEqual(bbAnimationNames({ animations: [{ name: "Swing" }, {}] }), ["Swing", "Animation 2"]);
  assert.deepEqual(embeddedBbTextures({ textures: [
    { source: "data:image/png;base64,AAAA" },
    { source: "https://example.invalid/texture.png" },
    { source: "data:text/html;base64,AAAA" }
  ] }), [{ source: "data:image/png;base64,AAAA" }]);
});

test("computes model bounds and provides a safe empty fallback", () => {
  assert.deepEqual(bbModelBounds([{ from: [-2, 0, 4], to: [3, 8, 9] }]), { min: [-2, 0, 4], max: [3, 8, 9] });
  assert.deepEqual(bbModelBounds([]), { min: [-16, -16, -16], max: [16, 16, 16] });
});
