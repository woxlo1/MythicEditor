import test from "node:test";
import assert from "node:assert/strict";
import { isSafeFlowLine, joinFlowLines } from "../src/lib/flowSafety";

test("only standalone lines are safe to restructure", () => {
  const lines = ["Skill:", "  Skills:", "  - damage{a=1;unknown=yes} @Addon{r=2} # inline", "  - delay 5", "  - nested:", "    - child", "  - message{m=hello}", "  # attached comment", "  - damage{a=4}", "  Other: value"];
  assert.equal(isSafeFlowLine(lines, 2), true);
  assert.equal(isSafeFlowLine(lines, 3), true);
  assert.equal(isSafeFlowLine(lines, 4), false);
  assert.equal(isSafeFlowLine(lines, 6), false);
  assert.equal(isSafeFlowLine(lines, 8), false);
  assert.equal(isSafeFlowLine(["  - message:", "      text: |", "        content"], 0), false);
});

test("flow line edits preserve newline style and final newline state", () => {
  for (const text of ["a\r\nb\r\n", "a\r\nb", "a\nb\n", "a\nb"]) {
    const lines = text.replace(/\r\n/g, "\n").split("\n");
    assert.equal(joinFlowLines(text, lines), text);
  }
});
