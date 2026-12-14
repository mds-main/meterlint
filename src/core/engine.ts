import { stripSqlComments } from './parser/config-parsers.js';
import { parseScript } from './parser/js-lexer.js';
import { parsePython } from './parser/py-lexer.js';
import { ALL_RULES } from './rules/index.js';
import {
  SEVERITY_ORDER,
  SEVERITY_PENALTY,
  type FileInput,
  type Finding,
  type IgnoreDirective,
  type ParsedScript,
  type ResolvedScanConfig,
  type RuleCategory,
  type ScanConfig,
  type ScanResult,
  type Severity,
} from './types.js';

export const METERLINT_VERSION = '0.2.1';

export function resolveConfig(config?: ScanConfig): ResolvedScanConfig {
  return {
    rules: config?.rules ?? {},
    ignore: config?.ignore ?? [],
    publicAssetMaxMB: config?.publicAssetMaxMB ?? 2,
    failOn: config?.failOn ?? 'high',
  };
}

function normalizePath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/^\.\//, '');
}

function isPathIgnored(filePath: string, patterns: string[]): boolean {
  const norm = normalizePath(filePath);
  for (const raw of patterns) {
    const p = normalizePath(raw).replace(/\/\*+$/, '').replace(/^\*+\//, '');
    if (!p) continue;
    if (norm === p || norm.startsWith(`${p}/`) || norm.includes(p)) {
      return true;
    }
  }
  return false;
}

function extractHashIgnores(content: string): IgnoreDirective[] {
  const ignores: IgnoreDirective[] = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const match = /#\s*meterlint-ignore(?:-next-line)?(?:\s+([^\n]+))?/i.exec(lines[i]!);
    if (!match) continue;
    const raw = match[1]?.split(':')[0]?.trim() ?? '';
    const rules = raw
      ? raw
          .split(/[\s,]+/)
          .map((r) => r.trim())
          .filter((r) => r.includes('/'))
      : [];
    ignores.push({ line: i + 1, fileLevel: false, rules });
  }
  return ignores;
}

function isSuppressed(ignores: IgnoreDirective[], ruleId: string, line: number): boolean {
  for (const dir of ignores) {
    const matchesRule = dir.rules.length === 0 || dir.rules.includes(ruleId);
    if (!matchesRule) continue;
    if (dir.fileLevel) return true;
    if (dir.line === line || dir.line === line - 1) return true;
  }
  return false;
}

export function shouldFail(result: ScanResult, failOn: Severity | 'none'): boolean {
  if (failOn === 'none') return false;
  const threshold = SEVERITY_ORDER[failOn];
  return result.findings.some((f) => SEVERITY_ORDER[f.severity] >= threshold);
}

export function scanFiles(files: readonly FileInput[], config?: ScanConfig): ScanResult {
  const start = Date.now();
  const resolved = resolveConfig(config);
  const findings: Finding[] = [];
  let filesScanned = 0;

  for (const rawFile of files) {
    const normalizedPath = normalizePath(rawFile.path);
    if (isPathIgnored(normalizedPath, resolved.ignore)) continue;

    const file: FileInput = { ...rawFile, path: normalizedPath };
    filesScanned++;

    let cachedScript: ParsedScript | null = null;
    const getScript = (): ParsedScript => {
      if (!cachedScript) {
        cachedScript = parseScript(file.path, file.content);
      }
      return cachedScript;
    };

    let cachedExtraIgnores: IgnoreDirective[] | null = null;
    const getIgnores = (): IgnoreDirective[] => {
      if (cachedScript) return cachedScript.ignores;
      if (!cachedExtraIgnores) {
        if (/\.sql$/i.test(file.path)) {
          cachedExtraIgnores = stripSqlComments(file.content).ignores;
        } else if (/\.py$/i.test(file.path)) {
          cachedExtraIgnores = parsePython(file.path, file.content).ignores;
        } else if (/\.(?:toml|ya?ml)$/i.test(file.path)) {
          cachedExtraIgnores = extractHashIgnores(file.content);
        } else {
          cachedExtraIgnores = [];
        }
      }
      return cachedExtraIgnores;
    };

    for (const rule of ALL_RULES) {
      const override = resolved.rules[rule.id];
      if (override === 'off') continue;
      if (rule.matchFile && !rule.matchFile(file.path)) continue;

      const severity: Severity = override ?? rule.defaultSeverity;
      rule.check({
        file,
        config: resolved,
        getScript,
        report(issue) {
          const ignores = getIgnores();
          if (isSuppressed(ignores, rule.id, issue.line)) return;
          findings.push({
            ruleId: rule.id,
            title: rule.title,
            category: rule.category,
            severity,
            file: file.path,
            line: issue.line,
            column: issue.column ?? 1,
            message: issue.message,
            costImpact: rule.costImpact,
            fix: issue.fix ?? rule.defaultFix,
            ...(issue.snippet !== undefined && issue.snippet.length > 0
              ? { snippet: issue.snippet }
              : {}),
          });
        },
      });
    }
  }

  findings.sort((a, b) => {
    const sevDiff = SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity];
    if (sevDiff !== 0) return sevDiff;
    const fileDiff = a.file.localeCompare(b.file);
    if (fileDiff !== 0) return fileDiff;
    return a.line - b.line;
  });

  const bySeverity: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };
  const byCategory: Record<RuleCategory, number> = {
    ai: 0,
    serverless: 0,
    db: 0,
    api: 0,
  };

  let penalty = 0;
  for (const f of findings) {
    bySeverity[f.severity]++;
    byCategory[f.category]++;
    penalty += SEVERITY_PENALTY[f.severity];
  }

  return {
    version: METERLINT_VERSION,
    findings,
    summary: {
      filesScanned,
      totalFindings: findings.length,
      score: Math.max(0, 100 - penalty),
      bySeverity,
      byCategory,
    },
    durationMs: Date.now() - start,
  };
}

export function scanSource(
  filePath: string,
  content: string,
  config?: ScanConfig,
  sizeBytes?: number,
): ScanResult {
  return scanFiles(
    [{ path: filePath, content, ...(sizeBytes !== undefined ? { sizeBytes } : {}) }],
    config,
  );
}
