# Changelog

All notable changes to `meterlint` are documented in this file.

## [0.2.1] - 2026-12-14

### Changed
- Upgraded `.github/workflows/release.yml` to Node 24 pure npm OIDC Trusted Publishing with cryptographic provenance (`--provenance`, zero stored tokens).
- Added live npm version and monthly downloads badges to `README.md`.

## [0.2.0] - 2026-12-14

### Added
- Zero-dependency linear-time $O(n)$ Python structural parser (`src/core/parser/py-lexer.ts`, browser-safe & ReDoS-safe).
- New rule `ai/python-missing-max-tokens`: flags Python OpenAI, Anthropic, and Google GenAI calls missing output token caps (closes #2).
- New rule `ai/python-call-in-loop`: flags Python LLM SDK calls inside `for`, `async for`, `while` loops, and comprehensions.
- Extended `db/select-star` to inspect Python database queries (`execute()`, `text()`, `fetch()`).
- Added a **Python FastAPI + OpenAI** preset to the live GitHub Pages browser playground.

## [0.1.1] - 2026-12-14

### Changed
- Simplified `action.yml` name to `meterlint` for clean GitHub Marketplace listing.
- Added static SVG terminal preview to the first screen of `README.md`.
- Added weekly Dependabot configuration for GitHub Actions and npm devDependencies.

## [0.1.0] - 2026-12-14

### Added
- Zero-dependency linear-time $O(n)$ JS/TS structural lexer (ReDoS-safe) and JSON/TOML/SQL config parsers.
- 20 static bill-bomb and Denial-of-Wallet rules across AI/LLM, Serverless/Edge/CDN, Serverless Databases, and Metered APIs.
- CLI (`npx meterlint`) and programmatic APIs (`meterlint` and browser-safe `meterlint/core`).
- Output formatters: Pretty terminal, JSON, Markdown PR comment, and SARIF 2.1.0.
- Native Node 20 GitHub Action (`uses: mds-main/meterlint@v1`) with sticky PR comments and SARIF support.
- Zero-backend interactive playground deployed to GitHub Pages.
