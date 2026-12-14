import { scanSource } from './meterlint.browser.mjs';

const PRESETS = [
  {
    name: 'AI Route Bill-Bomb',
    path: 'app/api/chat/route.ts',
    code: `import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';

export async function POST(req: Request) {
  const { items } = await req.json();

  const results = [];
  for (const item of items) {
    const res = await generateText({
      model: openai('gpt-4o'),
      prompt: item.text,
      tools: { search: searchTool },
    });
    results.push(res.text);
  }

  return Response.json({ results });
}`,
  },
  {
    name: 'Next.js Image & Middleware',
    path: 'next.config.ts',
    code: `import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
};

export default nextConfig;`,
  },
  {
    name: 'Serverless Postgres N+1',
    path: 'app/api/orders/route.ts',
    code: `import { Pool } from 'pg';
import { prisma } from '@/lib/prisma';

export async function GET() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const users = await prisma.user.findMany();

  for (const user of users) {
    await prisma.order.findMany({ where: { userId: user.id } });
  }

  await pool.end();
  return Response.json({ users });
}`,
  },
  {
    name: 'Python FastAPI + OpenAI',
    path: 'app/worker.py',
    code: `from openai import OpenAI

client = OpenAI()

def summarize_all(cursor, docs):
    cursor.execute("SELECT * FROM documents WHERE pending = true")
    results = []
    for doc in docs:
        res = client.chat.completions.create(
            model="gpt-4o",
            messages=[{"role": "user", "content": doc}],
        )
        results.append(res)
    return results`,
  },
  {
    name: 'Unverified Webhook',
    path: 'app/api/webhooks/stripe/route.ts',
    code: `import { generateText } from 'ai';

export async function POST(req: Request) {
  const event = await req.json();
  if (event.type === 'invoice.created') {
    await generateText({
      model: 'gpt-4o-mini',
      prompt: JSON.stringify(event.data),
      maxOutputTokens: 400,
      abortSignal: AbortSignal.timeout(15_000),
    });
  }
  return Response.json({ ok: true });
}`,
  },
];

const filepathEl = document.getElementById('filepath');
const sourceEl = document.getElementById('source');
const presetsEl = document.getElementById('presets');
const scoreEl = document.getElementById('score-value');
const pillsEl = document.getElementById('severity-pills');
const listEl = document.getElementById('findings-list');
const copyBtn = document.getElementById('copy-install');

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderScan() {
  const result = scanSource(filepathEl.value || 'index.ts', sourceEl.value || '');
  const { score, bySeverity } = result.summary;

  scoreEl.textContent = `${score}/100`;
  scoreEl.style.color =
    score >= 85 ? 'var(--green)' : score >= 60 ? 'var(--medium)' : 'var(--critical)';

  pillsEl.innerHTML = ['critical', 'high', 'medium', 'low']
    .filter((sev) => bySeverity[sev] > 0)
    .map((sev) => `<span class="pill pill-${sev}">${bySeverity[sev]} ${sev}</span>`)
    .join('');

  if (result.findings.length === 0) {
    listEl.innerHTML =
      '<div class="clean-state">No bill-bomb or Denial-of-Wallet risks detected in this snippet.</div>';
    return;
  }

  listEl.innerHTML = result.findings
    .map(
      (f) => `
      <div class="finding-card ${f.severity}">
        <div class="finding-top">
          <span class="finding-rule">${escapeHtml(f.ruleId)}</span>
          <span class="finding-loc">${escapeHtml(f.file)}:${f.line} · ${f.severity.toUpperCase()}</span>
        </div>
        <p class="finding-msg">${escapeHtml(f.message)}</p>
        <p class="finding-fix">Fix: ${escapeHtml(f.fix)}</p>
      </div>
    `,
    )
    .join('');
}

PRESETS.forEach((preset, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `preset-btn${idx === 0 ? ' active' : ''}`;
  btn.textContent = preset.name;
  btn.addEventListener('click', () => {
    document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    filepathEl.value = preset.path;
    sourceEl.value = preset.code;
    renderScan();
  });
  presetsEl.appendChild(btn);
});

filepathEl.value = PRESETS[0].path;
sourceEl.value = PRESETS[0].code;
filepathEl.addEventListener('input', renderScan);
sourceEl.addEventListener('input', renderScan);

copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('npx meterlint');
    copyBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyBtn.textContent = 'Copy';
    }, 1500);
  } catch {
    copyBtn.textContent = 'npx meterlint';
  }
});

renderScan();
