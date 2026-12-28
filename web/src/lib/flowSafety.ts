/** A list line is unsafe to move or delete if adjacent comments or indented
 * continuation lines might belong to it. Preserve ambiguous YAML verbatim. */
export function isSafeFlowLine(lines: string[], index: number): boolean {
  const line = lines[index];
  if (!line) return false;
  const indent = (line.match(/^\s*/) ?? [""])[0].length;
  if (!/^\s*-\s+\S/.test(line) || /:\s*(?:[|>][-+\d]*|$)/.test(line)) return false;
  for (let i = index - 1; i >= 0; i--) {
    if (!lines[i].trim()) continue;
    if (lines[i].trimStart().startsWith("#")) return false;
    break;
  }
  for (let i = index + 1; i < lines.length; i++) {
    const next = lines[i];
    if (!next.trim()) continue;
    if (next.trimStart().startsWith("#")) return false;
    const nextIndent = (next.match(/^\s*/) ?? [""])[0].length;
    if (nextIndent > indent) return false;
    break;
  }
  return true;
}

/** Join edited logical lines using the original document's newline convention. */
export function joinFlowLines(original: string, lines: string[]): string {
  const newline = original.includes("\r\n") ? "\r\n" : "\n";
  return lines.join(newline);
}
