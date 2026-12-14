import { describe, expect, it } from 'vitest';
import { rules, scanSource } from '../src/core/index.js';

function ruleIds(filePath: string, content: string, sizeBytes?: number): string[] {
  return scanSource(filePath, content, undefined, sizeBytes).findings.map((f) => f.ruleId);
}

describe('meterlint v0.2 rule catalog (22 rules)', () => {
  it('registers exactly 22 unique rules', () => {
    expect(rules).toHaveLength(22);
    expect(new Set(rules.map((r) => r.id)).size).toBe(22);
  });

  // --- AI / LLM (6) ---
  it('ai/missing-max-tokens: flags missing cap, passes with maxOutputTokens / max_completion_tokens', () => {
    expect(
      ruleIds('src/ai.ts', `await generateText({ model, prompt: 'hi', abortSignal: s });`),
    ).toContain('ai/missing-max-tokens');

    expect(
      ruleIds(
        'src/ai.ts',
        `await generateText({ model, prompt: 'hi', maxOutputTokens: 500, abortSignal: s });`,
      ),
    ).not.toContain('ai/missing-max-tokens');

    expect(
      ruleIds(
        'src/ai.ts',
        `await openai.chat.completions.create({ model: 'gpt-4o', messages, max_completion_tokens: 400, timeout: 10000 });`,
      ),
    ).not.toContain('ai/missing-max-tokens');
  });

  it('ai/unbounded-agent-steps: flags tools without maxSteps/stopWhen, passes with maxSteps', () => {
    expect(
      ruleIds(
        'src/agent.ts',
        `await generateText({ model, prompt, tools: { lookup }, maxOutputTokens: 500, abortSignal: s });`,
      ),
    ).toContain('ai/unbounded-agent-steps');

    expect(
      ruleIds(
        'src/agent.ts',
        `await generateText({ model, prompt, tools: { lookup }, maxSteps: 5, maxOutputTokens: 500, abortSignal: s });`,
      ),
    ).not.toContain('ai/unbounded-agent-steps');
  });

  it('ai/call-in-loop: flags LLM call inside for/.map(), passes outside loop', () => {
    expect(
      ruleIds(
        'src/batch.ts',
        `for (const item of items) { await generateText({ model, prompt: item, maxOutputTokens: 200, abortSignal: s }); }`,
      ),
    ).toContain('ai/call-in-loop');

    expect(
      ruleIds(
        'src/batch.ts',
        `items.map((x) => openai.embeddings.create({ model: 'text-embedding-3-small', input: x, timeout: 5000 }));`,
      ),
    ).toContain('ai/call-in-loop');

    expect(
      ruleIds(
        'src/batch.ts',
        `await embedMany({ model, values: items, abortSignal: AbortSignal.timeout(10000) });`,
      ),
    ).not.toContain('ai/call-in-loop');
  });

  it('ai/missing-timeout: flags missing abortSignal/timeout, passes with AbortSignal.timeout', () => {
    expect(
      ruleIds('src/chat.ts', `await generateText({ model, prompt: 'hi', maxOutputTokens: 200 });`),
    ).toContain('ai/missing-timeout');

    expect(
      ruleIds(
        'src/chat.ts',
        `await generateText({ model, prompt: 'hi', maxOutputTokens: 200, abortSignal: AbortSignal.timeout(15000) });`,
      ),
    ).not.toContain('ai/missing-timeout');
  });

  it('ai/unguarded-public-endpoint: flags unauthenticated AI route, passes when session/rateLimit present', () => {
    expect(
      ruleIds(
        'app/api/chat/route.ts',
        `export const maxDuration = 30;
         export async function POST(req: Request) {
           return Response.json(await generateText({ model, prompt: 'hi', maxOutputTokens: 200, abortSignal: AbortSignal.timeout(10000) }));
         }`,
      ),
    ).toContain('ai/unguarded-public-endpoint');

    expect(
      ruleIds(
        'app/api/chat/route.ts',
        `export const maxDuration = 30;
         export async function POST(req: Request) {
           const session = await getSession(req);
           if (!session) return new Response('Unauthorized', { status: 401 });
           return Response.json(await generateText({ model, prompt: 'hi', maxOutputTokens: 200, abortSignal: AbortSignal.timeout(10000) }));
         }`,
      ),
    ).not.toContain('ai/unguarded-public-endpoint');
  });

  it('ai/excessive-retries: flags maxRetries > 3, passes maxRetries <= 3', () => {
    expect(
      ruleIds('src/openai.ts', `const client = new OpenAI({ maxRetries: 10 });`),
    ).toContain('ai/excessive-retries');

    expect(
      ruleIds('src/openai.ts', `const client = new OpenAI({ maxRetries: 2 });`),
    ).not.toContain('ai/excessive-retries');
  });

  // --- Serverless / Edge / CDN (7) ---
  it('serverless/wildcard-image-remote-patterns: flags hostname "**", passes explicit domain', () => {
    expect(
      ruleIds(
        'next.config.ts',
        `export default { images: { remotePatterns: [{ protocol: 'https', hostname: '**' }] } };`,
      ),
    ).toContain('serverless/wildcard-image-remote-patterns');

    expect(
      ruleIds(
        'next.config.ts',
        `export default { images: { remotePatterns: [{ protocol: 'https', hostname: 'cdn.example.com' }] } };`,
      ),
    ).not.toContain('serverless/wildcard-image-remote-patterns');
  });

  it('serverless/middleware-missing-matcher: flags missing matcher, passes matcher excluding _next/static', () => {
    expect(
      ruleIds('middleware.ts', `export function middleware(req: Request) { return; }`),
    ).toContain('serverless/middleware-missing-matcher');

    expect(
      ruleIds(
        'middleware.ts',
        `export function middleware(req: Request) { return; }
         export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };`,
      ),
    ).not.toContain('serverless/middleware-missing-matcher');
  });

  it('serverless/missing-max-duration: flags AI route missing maxDuration, passes when exported', () => {
    expect(
      ruleIds(
        'app/api/summarize/route.ts',
        `export async function POST(req: Request) {
           const session = await auth();
           await generateText({ model, prompt: 'x', maxOutputTokens: 200, abortSignal: AbortSignal.timeout(10000) });
         }`,
      ),
    ).toContain('serverless/missing-max-duration');

    expect(
      ruleIds(
        'app/api/summarize/route.ts',
        `export const maxDuration = 30;
         export async function POST(req: Request) {
           const session = await auth();
           await generateText({ model, prompt: 'x', maxOutputTokens: 200, abortSignal: AbortSignal.timeout(10000) });
         }`,
      ),
    ).not.toContain('serverless/missing-max-duration');
  });

  it('serverless/force-dynamic-public-page: flags unauthenticated force-dynamic, passes ISR or auth', () => {
    expect(
      ruleIds('app/blog/page.tsx', `export const dynamic = 'force-dynamic'; export default function Page() { return null; }`),
    ).toContain('serverless/force-dynamic-public-page');

    expect(
      ruleIds('app/blog/page.tsx', `export const revalidate = 300; export default function Page() { return null; }`),
    ).not.toContain('serverless/force-dynamic-public-page');
  });

  it('serverless/large-public-asset: flags > 2MB media in public/, passes small asset', () => {
    expect(ruleIds('public/hero.mp4', '', 8 * 1024 * 1024)).toContain('serverless/large-public-asset');
    expect(ruleIds('public/logo.png', '', 120 * 1024)).not.toContain('serverless/large-public-asset');
  });

  it('serverless/high-frequency-cron: flags */2 cron in vercel.json/wrangler.toml, passes hourly cron', () => {
    expect(
      ruleIds('vercel.json', `{ "crons": [{ "path": "/api/sync", "schedule": "*/2 * * * *" }] }`),
    ).toContain('serverless/high-frequency-cron');

    expect(
      ruleIds('wrangler.toml', `[triggers]\ncrons = ["* * * * *"]`),
    ).toContain('serverless/high-frequency-cron');

    expect(
      ruleIds('vercel.json', `{ "crons": [{ "path": "/api/sync", "schedule": "0 3 * * *" }] }`),
    ).not.toContain('serverless/high-frequency-cron');
  });

  it('serverless/unbounded-static-params: flags unbounded fetch, passes sliced params', () => {
    expect(
      ruleIds(
        'app/posts/[slug]/page.tsx',
        `export async function generateStaticParams() { const rows = await db.select().from(posts); return rows; }`,
      ),
    ).toContain('serverless/unbounded-static-params');

    expect(
      ruleIds(
        'app/posts/[slug]/page.tsx',
        `export async function generateStaticParams() { const rows = await db.select().from(posts).limit(100); return rows; }`,
      ),
    ).not.toContain('serverless/unbounded-static-params');
  });

  // --- Database (4) ---
  it('db/select-star: flags SELECT * in .sql and sql``, passes explicit column list', () => {
    expect(ruleIds('queries/users.sql', `SELECT * FROM users WHERE active = true;`)).toContain(
      'db/select-star',
    );
    expect(ruleIds('src/db.ts', 'const rows = await sql`SELECT * FROM documents`;')).toContain(
      'db/select-star',
    );
    expect(ruleIds('queries/users.sql', `SELECT id, email FROM users LIMIT 50;`)).not.toContain(
      'db/select-star',
    );
  });

  it('db/unbounded-query: flags Prisma/Drizzle/Supabase without limit, passes with take/limit', () => {
    expect(ruleIds('src/users.ts', `await prisma.user.findMany({ where: { active: true } });`)).toContain(
      'db/unbounded-query',
    );
    expect(
      ruleIds('src/users.ts', `await prisma.user.findMany({ where: { active: true }, take: 50 });`),
    ).not.toContain('db/unbounded-query');

    expect(ruleIds('src/users.ts', `await db.select().from(users);`)).toContain('db/unbounded-query');
    expect(ruleIds('src/users.ts', `await db.select().from(users).limit(50);`)).not.toContain(
      'db/unbounded-query',
    );

    expect(ruleIds('src/users.ts', `await supabase.from('orders').select('id');`)).toContain(
      'db/unbounded-query',
    );
    expect(
      ruleIds('src/users.ts', `await supabase.from('orders').select('id').range(0, 49);`),
    ).not.toContain('db/unbounded-query');
  });

  it('db/query-in-loop: flags N+1 DB call in loop, passes batched query', () => {
    expect(
      ruleIds(
        'src/orders.ts',
        `for (const id of ids) { await prisma.order.findUnique({ where: { id } }); }`,
      ),
    ).toContain('db/query-in-loop');

    expect(
      ruleIds(
        'src/orders.ts',
        `await prisma.order.findMany({ where: { id: { in: ids } }, take: 100 });`,
      ),
    ).not.toContain('db/query-in-loop');
  });

  it('db/unpooled-serverless-connection: flags new Pool() inside route handler, passes module-scope Pool', () => {
    expect(
      ruleIds(
        'app/api/items/route.ts',
        `export async function GET() { const pool = new Pool({ connectionString: url }); return Response.json([]); }`,
      ),
    ).toContain('db/unpooled-serverless-connection');

    expect(
      ruleIds(
        'app/api/items/route.ts',
        `const pool = new Pool({ connectionString: url });
         export async function GET() { return Response.json([]); }`,
      ),
    ).not.toContain('db/unpooled-serverless-connection');
  });

  // --- Metered APIs & Polling (3) ---
  it('api/unthrottled-client-polling: flags <10s setInterval fetch, passes >=15s with clearInterval', () => {
    expect(
      ruleIds(
        'components/Status.tsx',
        `'use client';
         useEffect(() => { setInterval(() => fetch('/api/status'), 2000); }, []);`,
      ),
    ).toContain('api/unthrottled-client-polling');

    expect(
      ruleIds(
        'components/Status.tsx',
        `'use client';
         useEffect(() => { const id = setInterval(() => { if (!document.hidden) fetch('/api/status'); }, 30000); return () => clearInterval(id); }, []);`,
      ),
    ).not.toContain('api/unthrottled-client-polling');
  });

  it('api/unverified-webhook-handler: flags unverified webhook route, passes constructEvent', () => {
    expect(
      ruleIds(
        'app/api/webhooks/stripe/route.ts',
        `export async function POST(req: Request) { const body = await req.json(); return Response.json({ ok: true }); }`,
      ),
    ).toContain('api/unverified-webhook-handler');

    expect(
      ruleIds(
        'app/api/webhooks/stripe/route.ts',
        `export async function POST(req: Request) {
           const raw = await req.text();
           const event = stripe.webhooks.constructEvent(raw, req.headers.get('stripe-signature')!, secret);
           return Response.json({ id: event.id });
         }`,
      ),
    ).not.toContain('api/unverified-webhook-handler');
  });

  it('api/no-store-fetch-in-rsc: flags no-store fetch in Server Component, passes revalidate', () => {
    expect(
      ruleIds(
        'app/pricing/page.tsx',
        `export default async function Pricing() { const res = await fetch('https://api.example.com/plans', { cache: 'no-store' }); return null; }`,
      ),
    ).toContain('api/no-store-fetch-in-rsc');

    expect(
      ruleIds(
        'app/pricing/page.tsx',
        `export default async function Pricing() { const res = await fetch('https://api.example.com/plans', { next: { revalidate: 300 } }); return null; }`,
      ),
    ).not.toContain('api/no-store-fetch-in-rsc');
  });
});
