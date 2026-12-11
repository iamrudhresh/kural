// A small, strict YAML subset: enough for skill files, nothing more.
//
// Why not a YAML library: skill files are written by people outside the team
// (an NGO, a district office, a shop app), so the loader must give the same
// answer in the browser, in a route handler and in a test, and must fail loudly
// on anything it does not understand rather than guess. Supported:
//
//   key: value            maps, nested by two-space indentation
//   - item                lists of scalars or of maps
//   [a, "b, c"]           inline lists
//   {en: Hi, ta: "..."}   inline maps
//   "quoted" 'quoted'     strings; numbers; true/false/null
//   # comment             whole-line comments only

export type YamlValue = string | number | boolean | null | YamlValue[] | { [key: string]: YamlValue };

export class YamlError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(`${message} (line ${line})`);
    this.line = line;
  }
}

interface Line { indent: number; text: string; no: number }

export function parseYaml(source: string): YamlValue {
  const lines: Line[] = [];
  source.replace(/\r\n?/g, '\n').split('\n').forEach((raw, i) => {
    if (/\t/.test(raw.match(/^\s*/)?.[0] ?? '')) throw new YamlError('Tabs are not allowed for indentation', i + 1);
    const text = raw.trimEnd();
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    lines.push({ indent: text.length - text.trimStart().length, text: trimmed, no: i + 1 });
  });
  if (!lines.length) return null;
  const state = { i: 0 };
  const value = parseBlock(lines, state, lines[0].indent);
  if (state.i < lines.length) throw new YamlError('Unexpected indentation', lines[state.i].no);
  return value;
}

function parseBlock(lines: Line[], state: { i: number }, indent: number): YamlValue {
  return lines[state.i].text.startsWith('- ') || lines[state.i].text === '-'
    ? parseList(lines, state, indent)
    : parseMap(lines, state, indent);
}

function parseList(lines: Line[], state: { i: number }, indent: number): YamlValue[] {
  const out: YamlValue[] = [];
  while (state.i < lines.length && lines[state.i].indent === indent && lines[state.i].text.startsWith('-')) {
    const line = lines[state.i];
    const rest = line.text.slice(1).trim();
    if (!rest) {
      state.i++;
      if (state.i < lines.length && lines[state.i].indent > indent) out.push(parseBlock(lines, state, lines[state.i].indent));
      else out.push(null);
      continue;
    }
    if (isMapEntry(rest)) {
      // "- key: value" opens a map whose other keys sit two spaces deeper than the dash.
      const childIndent = indent + 2;
      const virtual: Line = { indent: childIndent, text: rest, no: line.no };
      const merged = [virtual];
      let j = state.i + 1;
      while (j < lines.length && lines[j].indent >= childIndent) merged.push(lines[j++]);
      const sub = { i: 0 };
      out.push(parseMap(merged, sub, childIndent));
      if (sub.i < merged.length) throw new YamlError('Unexpected indentation', merged[sub.i].no);
      state.i = j;
      continue;
    }
    out.push(parseScalar(rest, line.no));
    state.i++;
  }
  return out;
}

function parseMap(lines: Line[], state: { i: number }, indent: number): { [key: string]: YamlValue } {
  const out: { [key: string]: YamlValue } = {};
  while (state.i < lines.length && lines[state.i].indent === indent) {
    const line = lines[state.i];
    if (line.text.startsWith('- ')) throw new YamlError('A list item where a key was expected', line.no);
    const m = line.text.match(/^("[^"]*"|'[^']*'|[^:]+?):(\s+(.*))?$/);
    if (!m) throw new YamlError(`Expected "key: value", got "${line.text}"`, line.no);
    const key = unquote(m[1].trim());
    if (key in out) throw new YamlError(`Duplicate key "${key}"`, line.no);
    const rest = (m[3] ?? '').trim();
    state.i++;
    if (rest) {
      out[key] = parseScalar(rest, line.no);
    } else if (state.i < lines.length && lines[state.i].indent > indent) {
      out[key] = parseBlock(lines, state, lines[state.i].indent);
    } else if (state.i < lines.length && lines[state.i].indent === indent && lines[state.i].text.startsWith('- ')) {
      // Lists may sit at the same indentation as their key, as many editors write them.
      out[key] = parseList(lines, state, indent);
    } else {
      out[key] = null;
    }
  }
  return out;
}

function isMapEntry(text: string) {
  if (/^["'[{]/.test(text)) return false;
  return /^[^:]+?:(\s|$)/.test(text);
}

function unquote(s: string) {
  if (s.startsWith('"') && s.endsWith('"')) return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, '\n');
  if (s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
  return s;
}

function parseScalar(text: string, no: number): YamlValue {
  const t = text.trim();
  if (t.startsWith('[')) {
    if (!t.endsWith(']')) throw new YamlError('Unclosed [', no);
    const inner = t.slice(1, -1).trim();
    return inner ? splitTop(inner, no).map((p) => parseScalar(p, no)) : [];
  }
  if (t.startsWith('{')) {
    if (!t.endsWith('}')) throw new YamlError('Unclosed {', no);
    const out: { [key: string]: YamlValue } = {};
    const inner = t.slice(1, -1).trim();
    if (!inner) return out;
    for (const part of splitTop(inner, no)) {
      const m = part.match(/^("[^"]*"|'[^']*'|[^:]+?):\s*(.*)$/);
      if (!m) throw new YamlError(`Expected "key: value" inside {}, got "${part}"`, no);
      out[unquote(m[1].trim())] = parseScalar(m[2], no);
    }
    return out;
  }
  if (/^".*"$/.test(t) || /^'.*'$/.test(t)) return unquote(t);
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (t === 'null' || t === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  return t;
}

/** Splits "a, [b, c], 'd, e'" at the commas that are not inside quotes or brackets. */
function splitTop(s: string, no: number): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === quote && s[i - 1] !== '\\') quote = null;
    } else if ((c === '"' || c === "'") && /(^\s*|:\s*)$/.test(s.slice(start, i))) {
      // A quote opens a string only at the start of an item or a value; "patient's" is just a word.
      quote = c;
    }
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') depth--;
    else if (c === ',' && depth === 0) {
      parts.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (quote || depth !== 0) throw new YamlError('Unbalanced quotes or brackets', no);
  const last = s.slice(start).trim();
  if (last) parts.push(last);
  return parts;
}
