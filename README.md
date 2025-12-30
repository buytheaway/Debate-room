# Debate Room

Multi-LLM debate rooms where OpenAI (ChatGPT), Google Gemini, and xAI Grok share a live room, take turns, and stream replies in real time.

## Features
- Real-time SSE streaming with per-agent status.
- Oxford, Free Debate, and Q&A formats.
- Room orchestration with rolling context + summarization.
- Server-only provider calls (no client API keys).
- Export to Markdown, JSON, or PDF.
- PostgreSQL + Prisma (SQLite dev schema available).
- BullMQ + Redis for auto-run.

## Requirements
- Node.js 20+
- pnpm 9+
- PostgreSQL (default)
- Redis (for auto-run)

## Quick start (dev)
```bash
pnpm install
cp .env.example .env
pnpm db:generate
pnpm --filter @debate-room/api prisma:migrate
pnpm dev
```

Open:
- Web: http://localhost:3000
- API: http://localhost:4000

## Docker
```bash
docker compose up --build
```

## SQLite dev mode (optional)
If you want a quick local DB without Postgres:
```bash
cd apps/api
pnpm prisma:generate:sqlite
DATABASE_URL="file:./dev.db" pnpm prisma:db-push:sqlite
```
Then run the API with `DATABASE_URL=file:./dev.db`.

## Configuration
See `.env.example` for all options.

Key settings:
- `OPENAI_API_KEY`, `GEMINI_API_KEY`/`GOOGLE_API_KEY`, `XAI_API_KEY`
- `OPENAI_MODEL`, `GEMINI_MODEL`, `XAI_MODEL`
- `MODERATOR_MODEL` (optional LLM moderator)
- `DATABASE_URL`, `REDIS_URL`
- `APP_URL`, `API_URL`
- `ENABLE_STREAMING`
- `DEFAULT_DEBATE_FORMAT`

## Project structure
```
apps/
  api/            Fastify API + SSE + Prisma
  web/            Next.js UI (App Router)
packages/
  core/           Types, formats, prompt builder
  providers/      Provider adapters (OpenAI, Gemini, xAI)
```

## Where to customize
- Default roles/prompts: `apps/api/src/routes/rooms.ts`
- Debate formats: `packages/core/src/formats.ts`
- Prompt builder: `packages/core/src/prompts.ts`
- Provider adapters: `packages/providers/src/*`
- UI controls and layout: `apps/web/src/app/rooms/[id]/room-client.tsx`

## Optional LLM moderator
Enable the LLM moderator in the room controls. It uses OpenAI with `MODERATOR_MODEL` and adds a brief
format-compliance note plus one follow-up question after each turn.

## Testing
```bash
pnpm test
```

## Troubleshooting
- 401 / invalid key: verify API keys in `.env`.
- Provider timeouts: reduce `maxTokens` or raise model limits.
- Streaming disabled: set `ENABLE_STREAMING=false` in `.env`.
- Redis not running: auto-run will not schedule; use manual Step.

## Security
All provider calls happen server-side. The browser never sees API keys.
