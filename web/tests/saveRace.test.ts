import test from "node:test";
import assert from "node:assert/strict";
import { draftChangedSinceSave } from "../src/lib/saveRace";

test("save response recognizes a newer local draft and leaves it dirty", () => {
  const submitted = "damage{a=2}";
  const newerDraft = "damage{a=3}";
  assert.equal(draftChangedSinceSave(submitted, newerDraft), true);
});

test("save response can replace the draft when no newer edit exists", () => {
  const submitted = "damage{a=2}";
  assert.equal(draftChangedSinceSave(submitted, submitted), false);
});
