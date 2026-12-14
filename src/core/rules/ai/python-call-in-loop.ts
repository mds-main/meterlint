import { parsePython } from '../../parser/py-lexer.js';
import type { Rule } from '../../types.js';
import { isPythonAnyAiCall, isPythonFile } from '../helpers.js';

export const aiPythonCallInLoop: Rule = {
  id: 'ai/python-call-in-loop',
  title: 'Python LLM SDK call inside a loop',
  category: 'ai',
  defaultSeverity: 'critical',
  description:
    'Flags OpenAI, Anthropic, or Google GenAI Python calls executed directly inside `for`, `async for`, `while` loops, or comprehensions.',
  costImpact:
    'Iterating over unbounded inputs or request arrays can trigger hundreds of paid LLM calls from a single endpoint or worker run.',
  defaultFix:
    'Use batch APIs (e.g. OpenAI Batch API / batched embeddings), cap iteration count explicitly, or annotate with `# meterlint-ignore ai/python-call-in-loop: bounded`.',
  matchFile: isPythonFile,
  check(ctx) {
    const parsed = parsePython(ctx.file.path, ctx.file.content);
    for (const call of parsed.calls) {
      if (!call.inLoop) continue;
      if (!isPythonAnyAiCall(call.callee)) continue;

      ctx.report({
        line: call.line,
        column: call.column,
        message: `\`${call.callee}()\` is invoked inside a Python loop, risking unbounded LLM API fanout.`,
        snippet: call.snippet,
      });
    }
  },
};
