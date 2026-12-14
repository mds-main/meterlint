import type { IgnoreDirective } from '../types.js';

export interface PythonCallSite {
  callee: string;
  shortName: string;
  line: number;
  column: number;
  argText: string;
  kwargNames: Set<string>;
  stringArgs: string[];
  inLoop: boolean;
  snippet: string;
}

export interface ParsedPython {
  filePath: string;
  lines: string[];
  calls: PythonCallSite[];
  ignores: IgnoreDirective[];
}

type PyTokenKind = 'ident' | 'string' | 'number' | 'punct' | 'newline';

interface PyToken {
  kind: PyTokenKind;
  value: string;
  line: number;
  column: number;
  start: number;
  end: number;
  lineIndent: number;
}

function isIdentStart(ch: number): boolean {
  return (ch >= 65 && ch <= 90) || (ch >= 97 && ch <= 122) || ch === 95;
}

function isIdentPart(ch: number): boolean {
  return isIdentStart(ch) || (ch >= 48 && ch <= 57);
}

function parsePyIgnoreComment(comment: string, line: number): IgnoreDirective | null {
  const fileMatch = /meterlint-ignore-file(?:\s+([a-z0-9/_,\s-]+))?/i.exec(comment);
  if (fileMatch) {
    const raw = fileMatch[1]?.split(':')[0]?.trim() ?? '';
    const rules = raw
      ? raw
          .split(/[\s,]+/)
          .map((r) => r.trim())
          .filter((r) => r.includes('/'))
      : [];
    return { line, fileLevel: true, rules };
  }

  const lineMatch = /meterlint-ignore(?:-next-line)?(?:\s+([^\n]+))?/i.exec(comment);
  if (lineMatch) {
    const raw = lineMatch[1]?.split(':')[0]?.trim() ?? '';
    const rules = raw
      ? raw
          .split(/[\s,]+/)
          .map((r) => r.trim())
          .filter((r) => r.includes('/'))
      : [];
    return { line, fileLevel: false, rules };
  }
  return null;
}

function computeLineIndents(lines: string[]): number[] {
  return lines.map((line) => {
    let indent = 0;
    for (let i = 0; i < line.length; i++) {
      const ch = line.charCodeAt(i);
      if (ch === 32) indent++;
      else if (ch === 9) indent += 4;
      else break;
    }
    return indent;
  });
}

function tokenizePython(
  source: string,
  lineIndents: number[],
): { tokens: PyToken[]; ignores: IgnoreDirective[] } {
  const tokens: PyToken[] = [];
  const ignores: IgnoreDirective[] = [];
  const len = source.length;
  let i = 0;
  let line = 1;
  let col = 1;

  const advance = (count = 1): void => {
    for (let k = 0; k < count; k++) {
      if (source.charCodeAt(i) === 10) {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };

  while (i < len) {
    const ch = source.charCodeAt(i);

    if (ch === 10) {
      tokens.push({
        kind: 'newline',
        value: '\n',
        line,
        column: col,
        start: i,
        end: i + 1,
        lineIndent: lineIndents[line - 1] ?? 0,
      });
      advance();
      continue;
    }

    if (ch === 32 || ch === 9 || ch === 13) {
      advance();
      continue;
    }

    // Comment `# ...`
    if (ch === 35) {
      const start = i;
      const commentLine = line;
      while (i < len && source.charCodeAt(i) !== 10) advance();
      const directive = parsePyIgnoreComment(source.slice(start, i), commentLine);
      if (directive) ignores.push(directive);
      continue;
    }

    // String prefix (f, r, b, u, fr, rf, br, rb) followed by quote
    let strPrefixLen = 0;
    if (
      (ch === 102 || ch === 70 || ch === 114 || ch === 82 || ch === 98 || ch === 66 || ch === 117 || ch === 85) &&
      i + 1 < len
    ) {
      const c1 = source.charCodeAt(i + 1);
      const c2 = i + 2 < len ? source.charCodeAt(i + 2) : 0;
      if (c1 === 34 || c1 === 39) {
        strPrefixLen = 1;
      } else if (
        (c1 === 102 || c1 === 70 || c1 === 114 || c1 === 82 || c1 === 98 || c1 === 66) &&
        (c2 === 34 || c2 === 39)
      ) {
        strPrefixLen = 2;
      }
    }

    if (ch === 34 || ch === 39 || strPrefixLen > 0) {
      const start = i;
      const startLine = line;
      const startCol = col;
      if (strPrefixLen > 0) advance(strPrefixLen);
      const quote = source.charCodeAt(i);
      const isTriple =
        i + 2 < len && source.charCodeAt(i + 1) === quote && source.charCodeAt(i + 2) === quote;

      if (isTriple) {
        advance(3);
        const contentStart = i;
        while (i < len) {
          const c = source.charCodeAt(i);
          if (c === 92) {
            advance(i + 1 < len ? 2 : 1);
            continue;
          }
          if (
            c === quote &&
            i + 2 < len &&
            source.charCodeAt(i + 1) === quote &&
            source.charCodeAt(i + 2) === quote
          ) {
            const value = source.slice(contentStart, i);
            advance(3);
            tokens.push({
              kind: 'string',
              value,
              line: startLine,
              column: startCol,
              start,
              end: i,
              lineIndent: lineIndents[startLine - 1] ?? 0,
            });
            break;
          }
          advance();
        }
        continue;
      } else {
        advance();
        const contentStart = i;
        let value = '';
        while (i < len) {
          const c = source.charCodeAt(i);
          if (c === 92) {
            advance(i + 1 < len ? 2 : 1);
            continue;
          }
          if (c === quote) {
            value = source.slice(contentStart, i);
            advance();
            break;
          }
          if (c === 10) {
            value = source.slice(contentStart, i);
            break;
          }
          advance();
        }
        tokens.push({
          kind: 'string',
          value,
          line: startLine,
          column: startCol,
          start,
          end: i,
          lineIndent: lineIndents[startLine - 1] ?? 0,
        });
        continue;
      }
    }

    // Numbers
    if (ch >= 48 && ch <= 57) {
      const start = i;
      const startLine = line;
      const startCol = col;
      while (
        i < len &&
        ((source.charCodeAt(i) >= 48 && source.charCodeAt(i) <= 57) ||
          source.charCodeAt(i) === 46 ||
          source.charCodeAt(i) === 95)
      ) {
        advance();
      }
      tokens.push({
        kind: 'number',
        value: source.slice(start, i),
        line: startLine,
        column: startCol,
        start,
        end: i,
        lineIndent: lineIndents[startLine - 1] ?? 0,
      });
      continue;
    }

    // Identifiers
    if (isIdentStart(ch)) {
      const start = i;
      const startLine = line;
      const startCol = col;
      while (i < len && isIdentPart(source.charCodeAt(i))) advance();
      tokens.push({
        kind: 'ident',
        value: source.slice(start, i),
        line: startLine,
        column: startCol,
        start,
        end: i,
        lineIndent: lineIndents[startLine - 1] ?? 0,
      });
      continue;
    }

    // Punctuation
    const start = i;
    const startLine = line;
    const startCol = col;
    const val = source[i]!;
    advance();
    tokens.push({
      kind: 'punct',
      value: val,
      line: startLine,
      column: startCol,
      start,
      end: i,
      lineIndent: lineIndents[startLine - 1] ?? 0,
    });
  }

  return { tokens, ignores };
}

function findMatchingParen(tokens: PyToken[], openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t.kind === 'punct' && t.value === '(') depth++;
    else if (t.kind === 'punct' && t.value === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return tokens.length - 1;
}

function extractKwargsAndStrings(
  tokens: PyToken[],
  startIdx: number,
  endIdx: number,
): { kwargNames: Set<string>; stringArgs: string[] } {
  const kwargNames = new Set<string>();
  const stringArgs: string[] = [];

  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;

  for (let i = startIdx; i <= endIdx && i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t.kind === 'punct') {
      if (t.value === '(') parenDepth++;
      else if (t.value === ')') parenDepth = Math.max(0, parenDepth - 1);
      else if (t.value === '[') bracketDepth++;
      else if (t.value === ']') bracketDepth = Math.max(0, bracketDepth - 1);
      else if (t.value === '{') braceDepth++;
      else if (t.value === '}') braceDepth = Math.max(0, braceDepth - 1);
      continue;
    }

    if (t.kind === 'string') {
      stringArgs.push(t.value);
      // Also capture dict keys like {"max_tokens": 500}
      if (braceDepth >= 1 && tokens[i + 1]?.kind === 'punct' && tokens[i + 1]?.value === ':') {
        kwargNames.add(t.value);
      }
      continue;
    }

    // Keyword argument `name = value` (at call arg depth or nested config constructor)
    if (
      t.kind === 'ident' &&
      tokens[i + 1]?.kind === 'punct' &&
      tokens[i + 1]?.value === '=' &&
      tokens[i + 2]?.value !== '='
    ) {
      kwargNames.add(t.value);
    }
  }

  return { kwargNames, stringArgs };
}

/**
 * Single-pass linear-time O(n) Python structural parser.
 * Tracks indentation-scoped for/while loops, comprehensions, calls, kwargs, and # meterlint-ignore comments.
 */
export function parsePython(filePath: string, content: string): ParsedPython {
  const lines = content.split(/\r?\n/);
  const lineIndents = computeLineIndents(lines);
  const { tokens, ignores } = tokenizePython(content, lineIndents);

  const calls: PythonCallSite[] = [];
  const loopIndentStack: number[] = [];

  // Track statement start to evaluate indentation-based loop exits
  let atLineStart = true;
  let parenBracketDepth = 0;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;

    if (t.kind === 'newline') {
      atLineStart = true;
      continue;
    }

    if (atLineStart && parenBracketDepth === 0) {
      while (
        loopIndentStack.length > 0 &&
        t.lineIndent <= loopIndentStack[loopIndentStack.length - 1]!
      ) {
        loopIndentStack.pop();
      }
      atLineStart = false;

      // Detect `for ...:` / `async for ...:` / `while ...:` statement start
      if (
        (t.kind === 'ident' && (t.value === 'for' || t.value === 'while')) ||
        (t.kind === 'ident' &&
          t.value === 'async' &&
          tokens[i + 1]?.kind === 'ident' &&
          tokens[i + 1]?.value === 'for')
      ) {
        loopIndentStack.push(t.lineIndent);
      }
    }

    if (t.kind === 'punct') {
      if (t.value === '(' || t.value === '[' || t.value === '{') parenBracketDepth++;
      else if (t.value === ')' || t.value === ']' || t.value === '}') {
        parenBracketDepth = Math.max(0, parenBracketDepth - 1);
      }
    }

    // Function / method call: `ident(` (skip `def name(` and `class Name(`)
    if (t.kind === 'punct' && t.value === '(' && i > 0) {
      const prev = tokens[i - 1]!;
      if (prev.kind !== 'ident') continue;
      if (
        prev.value === 'if' ||
        prev.value === 'elif' ||
        prev.value === 'while' ||
        prev.value === 'for' ||
        prev.value === 'return' ||
        prev.value === 'yield' ||
        prev.value === 'assert' ||
        prev.value === 'not'
      ) {
        continue;
      }

      // Reconstruct dotted chain backwards
      let chainStart = i - 1;
      const parts: string[] = [prev.value];
      while (chainStart >= 2) {
        const dot = tokens[chainStart - 1];
        const left = tokens[chainStart - 2];
        if (dot?.kind === 'punct' && dot.value === '.' && left?.kind === 'ident') {
          parts.unshift(left.value);
          chainStart -= 2;
        } else {
          break;
        }
      }

      const beforeChain = tokens[chainStart - 1];
      if (
        beforeChain?.kind === 'ident' &&
        (beforeChain.value === 'def' || beforeChain.value === 'class')
      ) {
        continue;
      }

      const closeIdx = findMatchingParen(tokens, i);
      const argText = content.slice(t.start + 1, tokens[closeIdx]!.start);
      const { kwargNames, stringArgs } = extractKwargsAndStrings(tokens, i + 1, closeIdx - 1);

      // Detect inline list/generator comprehension `[call(...) for x in items]` on the same line
      const lineText = lines[prev.line - 1] ?? '';
      const inComprehension =
        /\bfor\s+\w+\s+in\b/.test(lineText) && lineText.indexOf(prev.value) < lineText.indexOf(' for ');

      calls.push({
        callee: parts.join('.'),
        shortName: parts[parts.length - 1]!,
        line: prev.line,
        column: prev.column,
        argText,
        kwargNames,
        stringArgs,
        inLoop: loopIndentStack.length > 0 || inComprehension,
        snippet: lineText.trim(),
      });
    }
  }

  return { filePath, lines, calls, ignores };
}
