# Architecture

## System architecture

Wisp is a TypeScript monorepo managed with pnpm. The first deployment unit is a single Fastify API; the React client and API remain independently runnable. PostgreSQL is the persistence target, accessed through Drizzle ORM. There are no microservices.

```text
React + Vite (apps/web)
        │ HTTP / JSON
Fastify API (apps/api)
        ├── shared contracts (packages/shared)
        ├── application modules (future)
        └── Drizzle → PostgreSQL
```

## Module responsibilities

- `apps/web`: presentation, user input, and API client concerns. It should not own business rules.
- `apps/api`: HTTP lifecycle, environment parsing, request validation, and composition of application services.
- `apps/api/src/db`: database schema and persistence adapters. Keep queries behind application-facing functions as persistence grows.
- `packages/shared`: transport-safe TypeScript types and Zod schemas shared across the client and server.
- `docs`: product intent, system boundaries, and delivery criteria.

Keep domain and use-case logic independent of Fastify and Drizzle as those modules arrive. Add boundaries when there is real behavior to isolate, not speculatively.

## Frontend and backend communication

The web app calls the API over HTTP using JSON. Shared Zod schemas define request and response contracts and validate data at system boundaries. The API owns authoritative validation and error mapping; client validation improves feedback but does not replace it. The initial health endpoint demonstrates a typed response. Authentication, CORS policy, and API versioning will be selected when deployment needs are known.

## Future agent architecture

When agent behavior is introduced, keep orchestration in an application module behind an explicit interface. A conversation use case can coordinate context assembly, model calls, policy checks, tool proposals, and response recording. Model providers should be replaceable behind a small adapter. Start with direct TypeScript orchestration; do not add a workflow framework until concrete requirements justify it.

## Memory and tool execution

Separate short-lived conversation context from durable user memory. Persist only information with a clear user benefit, record provenance and timestamps, and support inspection, correction, and deletion. Avoid treating model-generated inferences as confirmed facts.

Represent tool calls as structured proposals with validated inputs and explicit execution states. Enforce authorization in the API, check permissions at execution time, and require user confirmation for consequential or externally visible actions. Record outcomes so the assistant can distinguish proposed, attempted, completed, and failed work. Never report success without an execution result.

## Security and authorization

- Parse environment variables and validate untrusted HTTP input with Zod.
- Keep credentials in local environment or a secrets manager; commit examples only.
- Use least-privilege database credentials and parameterized ORM queries.
- Treat conversation content and tool output as untrusted input.
- Scope stored data to its owner and design for export and deletion.
- Require clear authorization before external or consequential actions; make revocation possible.
- Avoid logging secrets or unnecessary personal content.
