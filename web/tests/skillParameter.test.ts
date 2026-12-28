import test from "node:test";
import assert from "node:assert/strict";
import { setSkillParameter } from "../src/lib/skillParameter";

test("edits only the mechanic block and preserves targeters and comments", () => {
  assert.equal(setSkillParameter("damage{a=2;custom=keep} @PIR{r=5} # note", ["amount", "a"], "7"), "damage{a=7;custom=keep} @PIR{r=5} # note");
  assert.equal(setSkillParameter("damage @PIR{r=5}", ["amount"], "7"), "damage{amount=7} @PIR{r=5}");
});
test("refuses complex syntax and delimiter injection", () => {
  assert.equal(setSkillParameter('damage{message="a;b"}', ["amount"], "7"), null);
  assert.equal(setSkillParameter("damage{a=1}", ["a"], "1;other=2"), null);
  assert.equal(setSkillParameter("damage{a=1", ["a"], "2"), null);
});
