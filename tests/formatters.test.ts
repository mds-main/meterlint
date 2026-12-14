import { describe, expect, it } from 'vitest';
import {
  formatJson,
  formatMarkdown,
  formatPretty,
  formatSarif,
  PR_COMMENT_MARKER,
  scanSource,
} from '../src/core/index.js';

describe('Output formatters', () => {
  const sampleResult = scanSource(
    'app/api/chat/route.ts',
    `export async function POST(req: Request) {
      return Response.json(await generateText({ model, prompt: 'hi' }));
    }`,
  );

  it('formats Pretty output without ANSI when color=false', () => {
    const out = formatPretty(sampleResult, { color: false });
    expect(out).toContain('Bill-Risk Score:');
    expect(out).toContain('ai/missing-max-tokens');
    expect(out).not.toContain('\x1b[');
  });

  it('formats valid JSON output', () => {
    const parsed = JSON.parse(formatJson(sampleResult));
    expect(parsed.summary.totalFindings).toBeGreaterThan(0);
    expect(Array.isArray(parsed.findings)).toBe(true);
  });

  it('formats Markdown PR comment with sticky marker', () => {
    const md = formatMarkdown(sampleResult);
    expect(md).toContain(PR_COMMENT_MARKER);
    expect(md).toContain('| Severity | Rule | Location | Finding |');
    expect(md).toContain('ai/missing-max-tokens');
  });

  it('formats spec-compliant SARIF 2.1.0 output', () => {
    const sarif = JSON.parse(formatSarif(sampleResult));
    expect(sarif.version).toBe('2.1.0');
    expect(sarif.runs).toHaveLength(1);
    expect(sarif.runs[0].tool.driver.name).toBe('meterlint');
    expect(sarif.runs[0].tool.driver.rules).toHaveLength(22);
    expect(sarif.runs[0].results.length).toBe(sampleResult.findings.length);
    expect(sarif.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri).toBe(
      'app/api/chat/route.ts',
    );
  });
});
