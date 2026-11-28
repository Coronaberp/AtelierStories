# AtelierStories StoryHaven PostgreSQL Migration

> Execute sequentially in the shared checkout; preserve all unrelated edits and deployed work.

**Goal:** Move existing AtelierStories application and memory data into dedicated databases on the existing StoryHaven PostgreSQL server, recover the affected chat's accepted memory, and prove persistence across reopening and restart.

**Architecture:** Keep the application and memory databases separate. Preserve encrypted credentials and the existing auth/encryption secret. Restore logical PostgreSQL dumps into new databases before changing the active environment. Retain the original PGlite stores and configuration for rollback.

**Tech Stack:** PostgreSQL 16, pgvector, PGlite pg_dump, Node pg, existing AtelierStories service.

**Spec:** User requests in this chat: use actual PostgreSQL, specifically StoryHaven PostgreSQL, and fix memory disappearing after leaving/reentering.

## Constraints

- Do not modify StoryHaven's own tables or credentials.
- Do not delete source stores, user accounts, stories, or accepted memory.
- Never print credentials; keep dumps and temporary configuration private.
- Do not commit shared checkout changes without instruction.
- Serialize cutover, restore, and recovery operations.

## Steps

- [x] Inspect the existing PostgreSQL server and source memory state.
- [x] Prepare dedicated database role/databases and private migration tooling.
- [x] Stop AtelierStories, make consistent backups, and export both stores.
- [x] Restore schema/data, verify every source table and sequence, and preserve rollback.
- [x] Diagnose and reproduce any snapshot/provenance failure before fixing it.
- [x] Point the service at PostgreSQL and activate the verified build/configuration.
- [x] Verify authentication, stories, credentials, memory viewer, reopen, and service restart.
- [x] Remove temporary credentials and test fixtures, and report final state.
