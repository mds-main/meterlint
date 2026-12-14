import { parsePython } from '../../parser/py-lexer.js';
import type { Rule } from '../../types.js';
import { isPythonAiGenCall, isPythonFile } from '../helpers.js';

const PY_MAX_TOKEN_KWARGS = [
  'max_tokens',
  'max_completion_tokens',
  'max_output_tokens',
  'max_output_token_count',
  'maxOutputTokens',
];

export const aiPythonMissingMaxTokens: Rule = {
  id: 'ai/python-missing-max-tokens',
  title: 'Python LLM SDK call missing output token cap',
  category: 'ai',
  defaultSeverity: 'high',
  description:
    'Flags OpenAI, Anthropic, and Google GenAI Python SDK generation calls that omit `max_tokens`, `max_completion_tokens`, or `max_output_tokens`.',
  costImpact:
    'Unbounded Python LLM completions can emit thousands of output tokens on prompt-injection or repetition loops, multiplying token bills.',
  defaultFix:
    'Pass `max_completion_tokens=500` (OpenAI), `max_tokens=500` (Anthropic), or `max_output_tokens=500` (Google GenAI / OpenAI Responses).',
  matchFile: isPythonFile,
  check(ctx) {
    const parsed = parsePython(ctx.file.path, ctx.file.content);
    for (const call of parsed.calls) {
      if (!isPythonAiGenCall(call.callee)) continue;
      const hasCap = PY_MAX_TOKEN_KWARGS.some((k) => call.kwargNames.has(k));
      if (!hasCap) {
        ctx.report({
          line: call.line,
          column: call.column,
          message: `\`${call.callee}()\` has no output token cap (\`max_completion_tokens\` / \`max_tokens\` / \`max_output_tokens\`).`,
          snippet: call.snippet,
        });
      }
    }
  },
};
