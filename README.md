# Wisp

Wisp turns intentions into possibilities, and possibilities into reality.

**Imagine it. Want it. Make it happen.**

## Getting started

Requirements: Node.js 22+ and pnpm 10. Docker Compose is optional; M1 does not use PostgreSQL.

```sh
pnpm install
cp .env.example .env
pnpm dev
```

Add an OpenAI API key to `OPENAI_API_KEY` in `.env` to enable replies. The OpenAI
key stays on the API server. Select a different model with `OPENAI_MODEL`.
Start PostgreSQL with `docker compose up -d postgres` when a later milestone needs persistence.

The web app runs at <http://localhost:5173>; the API runs at <http://localhost:3000>.
Check the API with `curl http://localhost:3000/health`.

Run `pnpm typecheck`, `pnpm test`, and `pnpm build` for project checks.

## Workspace

- `apps/web`: React + Vite client
- `apps/api`: Fastify server and PostgreSQL/Drizzle boundary
- `packages/shared`: shared types and Zod schemas
- `docs`: product, architecture, and milestone plans

See [Product](docs/PRODUCT.md), [Architecture](docs/ARCHITECTURE.md), and [Roadmap](docs/ROADMAP.md).
