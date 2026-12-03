# ADR 0001: Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-12-03
- **Area:** Process

## Context

Spearpoint is growing from a one-file prototype into a full RTS, and much of the work will happen across many build sessions, some of them AI-assisted. Decisions like "why no bundler?" or "why are vehicles squads?" get lost between sessions.

## Decision

Keep Architecture Decision Records in `docs/adr/` using a light version of Michael Nygard's format: Status, Context, Decision, Consequences, Alternatives. Number them in order and never delete one. Supersede it with a new ADR instead.

## Consequences

- **Good:** New sessions can read the "why" before changing anything.
- **Good:** `PROMPT.md` can point at ADRs instead of repeating them.
- **Cost:** A little overhead per decision.

## Alternatives considered

Decisions living only in commit messages: hard to find. A wiki: lives away from the code.
