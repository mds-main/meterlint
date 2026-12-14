import { stripSqlComments } from '../../parser/config-parsers.js';
import { parsePython } from '../../parser/py-lexer.js';
import type { Rule } from '../../types.js';
import { isJsTsFile, isPythonFile, isSqlFile } from '../helpers.js';

const SELECT_STAR_REGEX = /\bSELECT\s+\*\s+FROM\b/i;
const PY_SQL_CALL_NAMES = new Set(['execute', 'executemany', 'fetch', 'fetchrow', 'fetchval', 'text', 'query']);

export const dbSelectStar: Rule = {
  id: 'db/select-star',
  title: 'SELECT * fetches unused wide/TOAST columns over metered egress',
  category: 'db',
  defaultSeverity: 'medium',
  description:
    'Flags `SELECT * FROM` in `.sql` files, tagged JS/TS SQL template literals, and Python DB/SQLAlchemy queries.',
  costImpact:
    'Fetching unused `jsonb`, `text`, or vector embedding columns inflates database network egress, Neon compute RAM, and RSC payload sizes.',
  defaultFix: 'Project only the explicit columns needed by the caller (e.g. `SELECT id, title, created_at FROM ...`).',
  matchFile: (p) => isSqlFile(p) || isJsTsFile(p) || isPythonFile(p),
  check(ctx) {
    if (isSqlFile(ctx.file.path)) {
      const { cleaned } = stripSqlComments(ctx.file.content);
      const lines = cleaned.split(/\r?\n/);
      const rawLines = ctx.file.content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (SELECT_STAR_REGEX.test(lines[i]!)) {
          ctx.report({
            line: i + 1,
            message: '`SELECT * FROM` pulls all columns including large TOAST/JSONB fields over metered egress.',
            snippet: (rawLines[i] ?? '').trim(),
          });
        }
      }
      return;
    }

    if (isPythonFile(ctx.file.path)) {
      const parsed = parsePython(ctx.file.path, ctx.file.content);
      for (const call of parsed.calls) {
        if (!PY_SQL_CALL_NAMES.has(call.shortName)) continue;
        if (call.stringArgs.some((s) => SELECT_STAR_REGEX.test(s))) {
          ctx.report({
            line: call.line,
            column: call.column,
            message: `\`${call.callee}()\` executes \`SELECT * FROM\`, fetching unnecessary columns over metered egress.`,
            snippet: call.snippet,
          });
        }
      }
      return;
    }

    const script = ctx.getScript();
    for (const tpl of script.taggedTemplates) {
      if (!/^(?:sql|raw|prisma|query)$/i.test(tpl.tag)) continue;
      if (SELECT_STAR_REGEX.test(tpl.content)) {
        ctx.report({
          line: tpl.line,
          column: tpl.column,
          message: `Tagged SQL literal \`${tpl.tag}\` uses \`SELECT * FROM\`, fetching unnecessary columns.`,
          snippet: (script.lines[tpl.line - 1] ?? '').trim(),
        });
      }
    }
  },
};
