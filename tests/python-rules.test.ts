import { describe, expect, it } from 'vitest';
import { parsePython, scanSource } from '../src/core/index.js';

function ruleIds(filePath: string, content: string): string[] {
  return scanSource(filePath, content).findings.map((f) => f.ruleId);
}

describe('Python zero-dependency parser and rules', () => {
  it('ignores calls inside # comments, single/double quotes, and triple-quoted docstrings', () => {
    const py = `
# client.chat.completions.create(model="gpt-4o", messages=[])
"""
client.messages.create(model="claude-sonnet-4-5", messages=[])
"""
doc = "client.responses.create(model='gpt-4o', input='hi')"
`;
    expect(ruleIds('app/doc.py', py)).toHaveLength(0);
  });

  it('ai/python-missing-max-tokens: flags OpenAI, Anthropic, and Google GenAI without token cap', () => {
    expect(
      ruleIds(
        'app/chat.py',
        `resp = client.chat.completions.create(model="gpt-4o", messages=msgs)`,
      ),
    ).toContain('ai/python-missing-max-tokens');

    expect(
      ruleIds(
        'app/chat.py',
        `resp = client.messages.create(model="claude-sonnet-4-5", messages=msgs)`,
      ),
    ).toContain('ai/python-missing-max-tokens');

    expect(
      ruleIds(
        'app/chat.py',
        `resp = client.models.generate_content(model="gemini-2.5-flash", contents="hi")`,
      ),
    ).toContain('ai/python-missing-max-tokens');
  });

  it('ai/python-missing-max-tokens: passes when max_completion_tokens, max_tokens, or max_output_tokens is set', () => {
    expect(
      ruleIds(
        'app/chat.py',
        `resp = client.chat.completions.create(model="gpt-4o", messages=msgs, max_completion_tokens=400)`,
      ),
    ).not.toContain('ai/python-missing-max-tokens');

    expect(
      ruleIds(
        'app/chat.py',
        `resp = client.messages.create(model="claude-sonnet-4-5", messages=msgs, max_tokens=400)`,
      ),
    ).not.toContain('ai/python-missing-max-tokens');

    expect(
      ruleIds(
        'app/chat.py',
        `resp = client.responses.create(model="gpt-4o", input="hi", max_output_tokens=300)`,
      ),
    ).not.toContain('ai/python-missing-max-tokens');
  });

  it('ai/python-call-in-loop: flags calls inside for/async for/while loops and comprehensions, passes after dedent', () => {
    const inLoop = `
async def summarize(items):
    results = []
    for item in items:
        r = await client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": item}],
            max_completion_tokens=200,
        )
        results.append(r)
    return results
`;
    expect(ruleIds('app/worker.py', inLoop)).toContain('ai/python-call-in-loop');

    const comprehension = `
out = [client.embeddings.create(model="text-embedding-3-small", input=x) for x in texts]
`;
    expect(ruleIds('app/embed.py', comprehension)).toContain('ai/python-call-in-loop');

    const outsideLoop = `
def summarize(items):
    for item in items:
        print(item)
    return client.chat.completions.create(
        model="gpt-4o-mini",
        messages=items,
        max_completion_tokens=200,
    )
`;
    expect(ruleIds('app/safe.py', outsideLoop)).not.toContain('ai/python-call-in-loop');
  });

  it('db/select-star: flags SELECT * inside Python DB execute/text calls and passes explicit columns', () => {
    expect(
      ruleIds('app/repo.py', `cursor.execute("SELECT * FROM users WHERE active = true")`),
    ).toContain('db/select-star');

    expect(
      ruleIds('app/repo.py', `stmt = text("SELECT id, email FROM users LIMIT 50")`),
    ).not.toContain('db/select-star');
  });

  it('supports # meterlint-ignore and # meterlint-ignore-file directives in Python', () => {
    const ignored = `
# meterlint-ignore ai/python-missing-max-tokens: bounded externally
resp = client.responses.create(model="gpt-4o", input="hi")
`;
    expect(ruleIds('app/ignored.py', ignored)).toHaveLength(0);

    const fileIgnored = `
# meterlint-ignore-file
for item in items:
    client.chat.completions.create(model="gpt-4o", messages=item)
`;
    expect(ruleIds('app/ignored_file.py', fileIgnored)).toHaveLength(0);
  });

  it('lexes 120 KB adversarial Python input in linear time (< 200ms)', () => {
    const line = 'x = "' + 'a'.repeat(1000) + '"  # ' + 'for '.repeat(200) + '\n';
    const big = line.repeat(65);
    const start = performance.now();
    const parsed = parsePython('app/big.py', big);
    const elapsed = performance.now() - start;
    expect(parsed.lines.length).toBeGreaterThan(60);
    expect(elapsed).toBeLessThan(200);
  });
});
