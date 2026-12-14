# meterlint

[![CI](https://github.com/mds-main/meterlint/actions/workflows/ci.yml/badge.svg)](https://github.com/mds-main/meterlint/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/meterlint.svg)](https://www.npmjs.com/package/meterlint)
[![npm downloads](https://img.shields.io/npm/dm/meterlint.svg)](https://www.npmjs.com/package/meterlint)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](./package.json)
[![Live Playground](https://img.shields.io/badge/playground-try%20online-f97316.svg)](https://mds-main.github.io/meterlint/)

**Zero-dependency static pre-deploy linter that catches serverless, database, and AI bill-bombs and Denial-of-Wallet risks before you deploy.**

No API keys. No cloud credentials. No servers. Runs locally in milliseconds (`npx meterlint`) or in CI via GitHub Actions + SARIF Code Scanning.

**[Try it in your browser (zero backend) →](https://mds-main.github.io/meterlint/)**

<p align="center">
  <img src="./docs/terminal-preview.svg" alt="meterlint CLI output catching serverless, database, and AI bill-bombs in 14ms" width="840" />
</p>

---

## Quick Start

```bash
npx meterlint
```

Example output on a Next.js + Postgres + AI SDK repository:

```text
meterlint v0.1.0  scanned 48 files in 14ms
Bill-Risk Score: 26/100  (2 critical, 2 high, 1 medium, 0 low)

CRITICAL  ai/unguarded-public-endpoint  app/api/chat/route.ts:6:29
  Route handler invokes `generateText()` with no visible auth or rate-limit guard.
  Impact: Denial-of-Wallet vulnerability: automated bots can hammer an unauthenticated LLM endpoint and drain your API balance in minutes.
  Fix:    Verify the authenticated session and enforce a per-user/IP rate limit before calling any LLM API.

CRITICAL  serverless/wildcard-image-remote-patterns  next.config.ts:6:1
  Wildcard `hostname: "**"` / `"*"` in `images.remotePatterns` allows open image-optimization abuse.
  Impact: Denial-of-Wallet attack vector: anyone can proxy arbitrary external high-res images through `/_next/image`.
  Fix:    Restrict `images.remotePatterns` to your exact trusted hostnames.

HIGH      serverless/high-frequency-cron  vercel.json:2:1
  Cron `* * * * *` in vercel.json runs every 1 min (~43,200 runs/month) and can block DB scale-to-zero.
  Fix:    Reduce cron frequency (e.g. hourly/daily) or switch to event-driven webhooks/queues.
```

---

## GitHub Action (PR Comments + SARIF Code Scanning)

Drop `meterlint` into any pull request workflow in 10 seconds:

```yaml
name: meterlint
on: [pull_request]

jobs:
  bill-risk:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
      security-events: write
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - uses: mds-main/meterlint@v1
        with:
          fail-on: high
          comment: true
          sarif-file: meterlint.sarif

      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: meterlint.sarif
```

---

## CLI Options

```bash
meterlint [directory] [options]

  -f, --format <fmt>    pretty | json | markdown | sarif (default: pretty)
  -o, --output <file>   Write report to a file
      --fail-on <sev>   critical | high | medium | low | none (default: high)
      --changed         Scan only git-changed / untracked files
      --base <ref>      Compare against git ref (e.g. origin/main)
  -c, --config <file>   Path to .meterlint.json
      --list-rules      List all built-in rules
      --init            Generate a starter .meterlint.json
```

---

## Programmatic TypeScript API

Install as a devDependency or library:

```bash
npm install -D meterlint
```

```ts
import { scanDirectory, scanSource, formatSarif } from 'meterlint';

// Scan a full repository (Node 20+)
const result = await scanDirectory('.', { changedOnly: false });
console.log(result.summary.score, result.findings);

// Browser/Edge-safe pure source scanning (zero Node imports)
import { scanSource as scanInBrowser } from 'meterlint/core';
const single = scanInBrowser('next.config.ts', sourceText);
```

---

## Built-In Rules (22 Rules Across 4 Metered Surfaces — TS/JS, SQL, Config & Python)

### AI / LLM (`ai/*`)
| Rule | Severity | What it catches |
| --- | --- | --- |
| `ai/missing-max-tokens` | `high` | OpenAI / Anthropic / Gemini / Vercel AI SDK calls omitting `maxOutputTokens` / `max_completion_tokens` / `max_tokens`. |
| `ai/unbounded-agent-steps` | `critical` | Tool-calling `generateText`/`streamText` without `maxSteps` or `stopWhen`. |
| `ai/call-in-loop` | `critical` | LLM API calls nested inside `for`, `while`, `do`, `.map()`, or `.forEach()`. |
| `ai/missing-timeout` | `medium` | LLM calls missing `abortSignal`, `signal`, or `timeout`. |
| `ai/unguarded-public-endpoint` | `critical` | Next.js Route Handlers or `'use server'` actions calling LLMs without auth or rate limiting. |
| `ai/excessive-retries` | `high` | LLM SDK clients configured with `maxRetries > 3`. |
| `ai/python-missing-max-tokens` | `high` | Python OpenAI / Anthropic / Google GenAI calls omitting `max_tokens` / `max_completion_tokens` / `max_output_tokens`. |
| `ai/python-call-in-loop` | `critical` | Python LLM API calls nested inside `for`, `async for`, `while` loops, or comprehensions. |

### Serverless, Edge & CDN (`serverless/*`)
| Rule | Severity | What it catches |
| --- | --- | --- |
| `serverless/wildcard-image-remote-patterns` | `critical` | `next.config.*` `images.remotePatterns` allowing `hostname: '**'` or `'*'`. |
| `serverless/middleware-missing-matcher` | `high` | `middleware.ts`/`proxy.ts` missing `config.matcher` excluding `_next/static`. |
| `serverless/missing-max-duration` | `medium` | AI API routes missing `export const maxDuration`. |
| `serverless/force-dynamic-public-page` | `medium` | Public pages exporting `dynamic = 'force-dynamic'` or `revalidate = 0` without session/cookie reads. |
| `serverless/large-public-asset` | `high` | Binary media `> 2 MB` committed inside `public/`. |
| `serverless/high-frequency-cron` | `high` | `vercel.json`, `wrangler.toml`, or `netlify.toml` crons running every `<= 5` minutes. |
| `serverless/unbounded-static-params` | `medium` | `generateStaticParams()` fetching without `.slice()` / `limit` / `take`. |

### Serverless Databases (`db/*`)
| Rule | Severity | What it catches |
| --- | --- | --- |
| `db/select-star` | `medium` | `SELECT * FROM` in `.sql` files and tagged SQL literals. |
| `db/unbounded-query` | `high` | Prisma `findMany()`, Drizzle `select().from()`, or Supabase `.from().select()` without `take`/`limit`/`range`. |
| `db/query-in-loop` | `high` | ORM or SQL queries inside loops (N+1 amplification). |
| `db/unpooled-serverless-connection` | `high` | `new Pool()`, `new Client()`, or `new PrismaClient()` inside request handler bodies. |

### Metered APIs & Client Polling (`api/*`)
| Rule | Severity | What it catches |
| --- | --- | --- |
| `api/unthrottled-client-polling` | `high` | React `setInterval` polling network endpoints faster than every 10s or missing `clearInterval`. |
| `api/unverified-webhook-handler` | `critical` | Webhook routes processing payloads without cryptographic signature verification. |
| `api/no-store-fetch-in-rsc` | `medium` | `fetch(..., { cache: 'no-store' })` inside Next.js Server Component pages/layouts. |

---

## Configuration & Inline Suppressions

Create `.meterlint.json` (`npx meterlint --init`):

```json
{
  "failOn": "high",
  "publicAssetMaxMB": 2,
  "ignore": ["tests", "fixtures"],
  "rules": {
    "serverless/force-dynamic-public-page": "off",
    "ai/missing-timeout": "high"
  }
}
```

Suppress an intentional single-line or file-level exception:

```ts
// meterlint-ignore ai/call-in-loop: input array capped to max 3 items above
for (const chunk of chunks.slice(0, 3)) {
  ...
}
```

---

## Contributing & Roadmap

- Check the pinned [Roadmap](https://github.com/mds-main/meterlint/issues) for `v0.2` (Python AI/FastAPI, AWS Lambda/DynamoDB, Cloudflare Workers KV/D1) and `v0.3` (ESLint plugin & `--fix` codemods).
- Read [CONTRIBUTING.md](./CONTRIBUTING.md) to add a new rule in 1 file + 2 tests.
- Report security issues via [SECURITY.md](./SECURITY.md).

## License

[MIT](./LICENSE)
