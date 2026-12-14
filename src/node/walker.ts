import { lstat, readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import type { FileInput } from '../core/types.js';

const SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  '.next',
  '.nuxt',
  '.svelte-kit',
  '.vercel',
  '.turbo',
  'dist',
  'build',
  'out',
  'coverage',
  '.cache',
  '__pycache__',
  '.venv',
  'vendor',
]);

const TEXT_FILE_PATTERN =
  /\.(?:[cm]?[jt]sx?|py|sql|toml|ya?ml)$/i;

const CONFIG_JSON_NAMES = new Set([
  'vercel.json',
  'wrangler.json',
  'wrangler.jsonc',
  'package.json',
]);

const PUBLIC_MEDIA_PATTERN =
  /\.(?:mp4|mov|webm|avi|mkv|wav|mp3|flac|png|jpe?g|tiff|bmp|gif|pdf|zip)$/i;

const MAX_TEXT_BYTES = 1024 * 1024; // 1 MB safety cap per source file

function toPosix(p: string): string {
  return sep === '\\' ? p.split('\\').join('/') : p;
}

async function loadIgnoreLines(rootDir: string): Promise<string[]> {
  const patterns: string[] = [];
  for (const name of ['.gitignore', '.meterlintignore']) {
    try {
      const raw = await readFile(join(rootDir, name), 'utf8');
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('!')) continue;
        patterns.push(trimmed.replace(/^\//, '').replace(/\/$/, ''));
      }
    } catch {
      // Ignore missing ignore files
    }
  }
  return patterns;
}

function matchesIgnore(relPosix: string, patterns: string[]): boolean {
  for (const pat of patterns) {
    if (!pat) continue;
    if (pat.includes('*')) {
      // Simple suffix/extension wildcard like `*.min.js` or `*.log`
      if (pat.startsWith('*.')) {
        const ext = pat.slice(1);
        if (relPosix.endsWith(ext)) return true;
      }
      continue;
    }
    if (
      relPosix === pat ||
      relPosix.startsWith(`${pat}/`) ||
      relPosix.split('/').includes(pat)
    ) {
      return true;
    }
  }
  return false;
}

export interface WalkOptions {
  onlyFiles?: Set<string>;
}

export async function collectFiles(rootDir: string, options?: WalkOptions): Promise<FileInput[]> {
  const absRoot = resolve(rootDir);
  const ignorePatterns = await loadIgnoreLines(absRoot);
  const results: FileInput[] = [];

  async function walk(currentDir: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      // Never follow symlinks to prevent traversal or infinite loops
      if (entry.isSymbolicLink()) continue;

      const absPath = join(currentDir, entry.name);
      const relPosix = toPosix(relative(absRoot, absPath));

      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        if (matchesIgnore(relPosix, ignorePatterns)) continue;
        await walk(absPath);
        continue;
      }

      if (!entry.isFile()) continue;
      if (matchesIgnore(relPosix, ignorePatterns)) continue;
      if (options?.onlyFiles && !options.onlyFiles.has(relPosix)) continue;

      const isPublicMedia =
        /(?:^|\/)public\//i.test(relPosix) && PUBLIC_MEDIA_PATTERN.test(entry.name);
      const isTextSource =
        TEXT_FILE_PATTERN.test(entry.name) || CONFIG_JSON_NAMES.has(entry.name.toLowerCase());

      if (!isPublicMedia && !isTextSource) continue;

      let stat;
      try {
        stat = await lstat(absPath);
      } catch {
        continue;
      }

      if (isPublicMedia) {
        results.push({
          path: relPosix,
          content: '',
          sizeBytes: stat.size,
        });
        continue;
      }

      if (stat.size > MAX_TEXT_BYTES) continue;

      try {
        const content = await readFile(absPath, 'utf8');
        results.push({
          path: relPosix,
          content,
          sizeBytes: stat.size,
        });
      } catch {
        // Skip unreadable files
      }
    }
  }

  await walk(absRoot);
  return results;
}
