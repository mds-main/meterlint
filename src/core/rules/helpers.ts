import type { CallSite, ParsedScript } from '../types.js';

export function isJsTsFile(filePath: string): boolean {
  return /\.(?:[cm]?[jt]sx?)$/i.test(filePath);
}

export function isPythonFile(filePath: string): boolean {
  return /\.py$/i.test(filePath);
}

export function isSqlFile(filePath: string): boolean {
  return /\.sql$/i.test(filePath);
}

export const PYTHON_AI_GEN_SUFFIXES = [
  '.chat.completions.create',
  '.completions.create',
  '.responses.create',
  '.messages.create',
  '.messages.stream',
  '.generate_content',
  '.generate_content_stream',
];

export const PYTHON_AI_EXTRA_SUFFIXES = [
  '.embeddings.create',
  '.images.generate',
  '.audio.speech.create',
];

export function isPythonAiGenCall(callee: string): boolean {
  return PYTHON_AI_GEN_SUFFIXES.some((suffix) => callee.endsWith(suffix));
}

export function isPythonAnyAiCall(callee: string): boolean {
  return (
    isPythonAiGenCall(callee) ||
    PYTHON_AI_EXTRA_SUFFIXES.some((suffix) => callee.endsWith(suffix))
  );
}

export function isNextConfigFile(filePath: string): boolean {
  return /(?:^|\/)next\.config\.(?:[cm]?js|ts)$/i.test(filePath);
}

export function isMiddlewareFile(filePath: string): boolean {
  return /(?:^|\/)(?:src\/)?(?:middleware|proxy)\.(?:[cm]?[jt]s)$/i.test(filePath);
}

export function isApiRouteFile(filePath: string): boolean {
  return /(?:^|\/)app\/.*\/route\.[jt]sx?$/i.test(filePath) || /(?:^|\/)pages\/api\/.*\.[jt]sx?$/i.test(filePath);
}

export function isPageOrLayoutFile(filePath: string): boolean {
  return /(?:^|\/)app\/(?:.*\/)?(?:page|layout)\.[jt]sx?$/i.test(filePath);
}

export function isWebhookRouteFile(filePath: string): boolean {
  return /(?:^|\/)(?:app\/.*webhooks?.*\/route|pages\/api\/.*webhooks?.*)\.[jt]sx?$/i.test(filePath);
}

export const AI_TEXT_CALL_NAMES = new Set([
  'generateText',
  'streamText',
  'generateObject',
  'streamObject',
]);

export const AI_SDK_METHOD_SUFFIXES = [
  '.chat.completions.create',
  '.completions.create',
  '.responses.create',
  '.messages.create',
  '.messages.stream',
  '.generateContent',
  '.generateContentStream',
];

export const AI_ANY_CALL_NAMES = new Set([
  ...AI_TEXT_CALL_NAMES,
  'embed',
  'embedMany',
  'generateImage',
]);

export const AI_HOST_PATTERN =
  /api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|api\.tokentide\.app|ai-gateway\.vercel\.sh|openrouter\.ai\/api/i;

export function isAiGenerationCall(call: CallSite): boolean {
  if (call.isNew) return false;
  if (AI_TEXT_CALL_NAMES.has(call.callee) || AI_TEXT_CALL_NAMES.has(call.shortName)) {
    return true;
  }
  return AI_SDK_METHOD_SUFFIXES.some((suffix) => call.callee.endsWith(suffix));
}

export function isAnyAiCall(call: CallSite): boolean {
  if (isAiGenerationCall(call)) return true;
  if (AI_ANY_CALL_NAMES.has(call.callee) || AI_ANY_CALL_NAMES.has(call.shortName)) {
    return true;
  }
  if (
    call.callee.endsWith('.embeddings.create') ||
    call.callee.endsWith('.images.generate') ||
    call.callee.endsWith('.audio.speech.create')
  ) {
    return true;
  }
  if (call.shortName === 'fetch' && AI_HOST_PATTERN.test(call.argText)) {
    return true;
  }
  return false;
}

const AUTH_OR_RATELIMIT_PATTERN =
  /\b(?:auth|getSession|getServerSession|requireAuth|requireUser|currentUser|verifyToken|verifyJwt|validateSession|checkAuth|ratelimit|rateLimit|limiter|Ratelimit|checkRateLimit|upstash|arcjet|authorization|x-api-key|CRON_SECRET)\b/i;

export function hasAuthOrRateLimitGuard(script: ParsedScript): boolean {
  return AUTH_OR_RATELIMIT_PATTERN.test(script.codeWithoutComments);
}
