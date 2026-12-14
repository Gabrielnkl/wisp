# Roadmap

Milestones build on one another, with user trust and truthful reporting applying throughout.

## M0: Project foundation

**Objectives:** Establish the workspace, web and API applications, shared contracts, PostgreSQL/Drizzle boundary, baseline checks, and product/architecture documentation.

**Acceptance criteria:** pnpm workspace installs reproducibly; web and API run independently; `GET /health` returns a validated response; PostgreSQL starts with Compose; type checks, tests, and builds pass; no secrets are committed.

## M1: Personality and conversational experience

**Objectives:** Define Wisp's conversational voice and deliver a useful text conversation experience with a provider-backed streaming API.

**Acceptance criteria:** Conversation UI works across desktop and mobile; system behavior reflects product personality; users can start, continue, and reset a conversation; assistant responses stream progressively; recent turns provide context; errors and loading states are clear; no action is claimed without evidence. The API key stays server-side, and provider calls can be mocked in tests.

## M2: Agent orchestration and tool execution

**Objectives:** Add a provider-neutral orchestration loop, typed tool registry, bounded execution, observable lifecycle events, and PostgreSQL-backed notes.

**Acceptance criteria:** Tool arguments are schema-validated and permission-checked; only registered tools execute; calculator, current time, optional web search, and persistent notes work; tool results return to the model for a final response; SSE exposes concise lifecycle states without private reasoning; iteration and timeout bounds are enforced; failures are surfaced accurately; orchestration behavior is covered by mocked tests.

## M3: Persistent memory

**Objectives:** Persist conversations and user-approved memory with transparent controls.

**Acceptance criteria:** Data is scoped to its owner; users can inspect, edit, and delete stored memory; migrations are repeatable; memory use is traceable and never silently promotes guesses to facts.

## M4: Proactive behavior

**Objectives:** Let Wisp surface timely ideas and follow-ups based on user goals and preferences.

**Acceptance criteria:** Proactive behavior is opt-in and adjustable; frequency and quiet periods are respected; suggestions explain their context; users can dismiss or disable them; no external action happens without authorization.

## M5: Autonomous workflows

**Objectives:** Support longer, multi-step workflows with checkpoints, resumability, and bounded autonomy.

**Acceptance criteria:** Workflows expose plans and progress; permissions and limits are checked at each step; interruption, retry, and cancellation are supported; irreversible actions require confirmation; final reports match recorded outcomes.

## M6: Voice and companion experience

**Objectives:** Add voice input/output and make Wisp feel like a cohesive, accessible companion across interaction modes.

**Acceptance criteria:** Voice interactions can be started and stopped reliably; users can review or correct recognized input; text remains available as an equivalent mode; privacy controls explain audio handling; latency, accessibility, and interruption behavior meet defined product targets.
