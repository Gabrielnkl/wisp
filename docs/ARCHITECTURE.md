# Architecture

## System architecture

Wisp is a TypeScript monorepo managed with pnpm. The first deployment unit is a single Fastify API; the React client and API remain independently runnable. PostgreSQL is the persistence target, accessed through Drizzle ORM. There are no microservices.

```text
React + Vite (apps/web)
        │ HTTP / JSON + SSE
Fastify API (apps/api)
        ├── shared contracts (packages/shared)
        ├── chat + personality modules
        └── Drizzle → PostgreSQL
```

## Module responsibilities

- `apps/web`: presentation, user input, conversation history for the active browser session, and API client concerns. It does not persist conversations.
- `apps/api`: HTTP lifecycle, environment parsing, request validation, CORS, and composition of application services.
- `apps/api/src/personality.ts`: Wisp's behavioral instructions, kept separate from HTTP and provider code.
- `apps/api/src/chat`: chat request mapping, provider interface, OpenAI adapter, and streamed chat route.
- `apps/api/src/db`: database schema and persistence adapters. Keep queries behind application-facing functions as persistence grows.
- `packages/shared`: transport-safe TypeScript types and Zod schemas shared across the client and server.
- `docs`: product intent, system boundaries, and delivery criteria.

Keep domain and use-case logic independent of Fastify and Drizzle as those modules arrive. Add boundaries when there is real behavior to isolate, not speculatively.

## Frontend and backend communication

The web app posts the current message and recent user/assistant history to `POST /chat` as JSON. The API validates the request, adds Wisp's personality instructions, and streams typed Server-Sent Events (`delta`, `done`, or `error`) back to the browser. The browser validates those events and keeps the conversation in memory for the current page session. Shared Zod schemas define request and response contracts and validate data at system boundaries. The API owns authoritative validation and error mapping; client validation improves feedback but does not replace it. `GET /health` remains available for service checks. CORS is restricted to the configured `WEB_ORIGIN`.

The OpenAI API key is read only by the API from the server environment. The model and request timeout are configurable. Without a key, `/chat` returns a clear configuration error and makes no provider request. Provider failures after streaming begins are returned as a generic SSE error; internal details are logged without conversation content.

## Future agent architecture

The current chat flow uses direct TypeScript orchestration and a small provider interface. When richer agent behavior is introduced, keep orchestration in an application module behind an explicit interface. A conversation use case can coordinate context assembly, model calls, policy checks, tool proposals, and response recording. Model providers should remain replaceable behind a small adapter. Do not add a workflow framework until concrete requirements justify it.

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
