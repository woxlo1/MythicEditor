/** Updates only a simple mechanic argument block. Complex syntax requires code editing. */
export function setSkillParameter(body: string, names: string[], value: string): string | null {
  if (!names.length || /[;{}\r\n]/.test(value)) return null;
  const head = /^([A-Za-z0-9_:.-]+)(\{([^{}"']*)\})?/.exec(body);
  if (!head) return null;
  const rest = body.slice(head[0].length);
  if (rest && !/^\s/.test(rest)) return null;
  const parts = head[3] === undefined || head[3] === "" ? [] : head[3].split(";");
  if (parts.some((part) => !/^\s*[A-Za-z0-9_.-]+\s*=/.test(part))) return null;
  const index = parts.findIndex((part) => names.some((name) => part.split("=")[0].trim().toLowerCase() === name.toLowerCase()));
  if (index >= 0) parts[index] = parts[index].replace(/=.*/, () => `=${value}`);
  else parts.push(`${names[0]}=${value}`);
  return `${head[1]}{${parts.join(";")}}${rest}`;
}
