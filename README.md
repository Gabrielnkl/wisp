# Wisp

Wisp turns intentions into possibilities, and possibilities into reality.

**Imagine it. Want it. Make it happen.**

## Getting started

Requirements: Node.js 22+, pnpm 10, and Docker Compose for persistent notes.

```sh
pnpm install
cp .env.example .env
docker compose up -d postgres
pnpm db:migrate
pnpm dev
```

Add an OpenAI API key to `OPENAI_API_KEY` in `.env` to enable replies. The OpenAI
key stays on the API server. Select a different model with `OPENAI_MODEL`. Set `TAVILY_API_KEY` to enable public web search; without it, Wisp reports that search is unavailable and continues without it.

Notes are scoped to the server-configured `WISP_OWNER_ID` (default `local`). M2 has no authentication yet, so run this API as a single-user/private deployment until user identity is added.

The web app runs at <http://localhost:5173>; the API runs at <http://localhost:3000>.
Check the API with `curl http://localhost:3000/health`.

Run `pnpm typecheck`, `pnpm test`, and `pnpm build` for project checks.

## Workspace

- `apps/web`: React + Vite client
- `apps/api`: Fastify server and PostgreSQL/Drizzle boundary
- `packages/shared`: shared types and Zod schemas
- `docs`: product, architecture, and milestone plans

See [Product](docs/PRODUCT.md), [Architecture](docs/ARCHITECTURE.md), and [Roadmap](docs/ROADMAP.md).
