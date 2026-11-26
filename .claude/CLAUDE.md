# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview
- A Project to plan bike tours based on official bike routes.
- Personal, single-user tool for multi-day tours across Europe (Switzerland often start/destination).
- Design: `docs/superpowers/specs/2026-11-26-tour-planner-design.md`.

## Tech Stack
- Backend: Quarkus, Java 25, Gradle (Kotlin DSL). Stateless — no database, no server-side plan storage.
- Frontend: TypeScript, Vite, MapLibre GL.
- Plan state lives only in the client (browser storage + downloadable JSON plan file).
- External services (OpenStreetMap ecosystem): Nominatim, Overpass, Waymarked Trails, BRouter, OpenFreeMap tiles. Respect their usage policies (rate limits, identifying User-Agent).

## Build & Run Commands
Run in `backend/`:
- `./gradlew build` — builds backend and frontend, runs frontend tests (via Quinoa), backend unit tests and integration tests (`quarkusIntTest`, against the packaged jar).
- `./gradlew quarkusDev` — dev mode on port 8080 with live reload for backend and frontend.
- `java -jar build/quarkus-app/quarkus-run.jar` — run the packaged application.
- `./gradlew handbookScreenshots` — regenerates the handbook pictures in `docs/handbook/images` (needs internet; not part of `build`).
- Frontend only (in `frontend/`): `npm test`, `npm run build`.

## Module Architecture
- `backend/` — Quarkus REST API. Domain logic (route joining, gap detection, stage splitting) is framework-free; external services are accessed via adapter interfaces so tests can replace them.
- `frontend/` — map UI; owns the plan, editing, save/load.
- Quinoa builds the frontend into the backend; in dev mode Quarkus forwards UI requests to the Vite dev server.
- Tests: backend unit tests `backend/src/test/java`, integration tests `backend/src/integration-test/java`; frontend unit tests `frontend/test`.
- Browser integration tests use Playwright for Java (headless Chromium) against the packaged app, with external services faked via request routing. The devcontainer installs Chromium; keep the npx Playwright version equal to the Java one.
- Handbook pictures: scenarios in `backend/src/integration-test/java/ch/tourplaner/handbook`, tagged `handbook`, one test method per picture. They load the live map and run only via `handbookScreenshots`.

## Working Directives
- Use English in Code, Properties/Preferences, Plan and implementation-progress.
- Use English for documentation. 
- For documentation representing the state of the system (e.g. most of what is in /docs except superpowers directory) as well as comment in code, do not document things like "this was changed in task " or "before it was like y" or "this closes issue z", etc.
- **Epics and stories** live in `docs/epics/E<n>-<epicName>.md` and are implemented in number order. One story = one iteration.
- **Work in small increments.** Plan the next small increment — store the `iteration-plan` for each iteration in folder `implementation-progress` as a file `5DigitIterationNumber-NameOfFeature.md`. Then let it review and improve the plan. Only then start the implementation. Track the implementation progress in the plan. Mark each checklist item as done in the plan file immediately after completing it.
- **Always use TDD.** Create unit tests (in folder `test`), integration tests (in folder `integration-test` — it is an integration test as soon as other processes are involved, like file system, Mock or real servers, HTTP server, etc. A `contextLoads()` test alone is never sufficient — every implemented behavior must have a test that verifies its actual output). This is a todo to cleanup into this.
- Prefer clean code. Short, easy to read.
- Where reasonable use patterns.
- Only add comments to explain complicated code.
- Add documentation to all public, protected, package private classes, methods and fields.
- Use existing libraries when it saves 30 or more lines of code.
- For diagrams use mermaid
- never commit or merge to main
- **When reviewing code.** Verify that there are
  - No cyclic dependencies between modules and packages
  - Classes are named according to specification/glossar
  - Classes are in proper packages
  - Classes are not to big
  - Clean architecture practices are followed.
  - Tests have been implemented and cover relevant functionality
  - The documentation has been updated to reflect changes and decisions.
  - The glossar has been updated when required.

## Definition of Done

A task is done when:
- The iteration-plan is marked as finished in the plan.
- Tests (Unit, Integration) are written and pass.
- The task's requirements are implemented.
- All documentation is updated
- The story's status in `docs/epics/` is updated.
- For user-visible stories: the handbook chapter in `docs/handbook/` is updated and its screenshots are regenerated with `./gradlew handbookScreenshots`.

## Documentation requirements
- Documentation is for human readers. The idea is to provide enough information to understand how something works. But no implementation details.
- The glossary should be kept up-tpo-date, but not be to complex.
- Every task requires validation if the documentation already contains the aspect.
  - If it does: update to match the changes.
  - If it does not: add a new md file or extend an existing md file.
  - validate if abstraction is fine, short and concise and not to detailed.
