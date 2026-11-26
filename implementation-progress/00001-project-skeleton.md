# S0.1 Project Skeleton Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** in progress

**Goal:** Backend and frontend build, test and run with one command each; the backend serves the frontend and answers a health check.

**Architecture:** A Quarkus backend in `backend/` (Gradle, Kotlin DSL) uses the Quinoa extension to build and test the Vite/TypeScript frontend in `frontend/` and package it into the application. In dev mode Quarkus on port 8080 forwards UI requests to the Vite dev server that Quinoa starts.

**Tech Stack:** Java 25, Quarkus 4.0.1, Quinoa 4.0.0, Gradle 9.8.2 (wrapper, Kotlin DSL), SmallRye Health, REST Assured; Node 24, Vite, TypeScript, Vitest + jsdom.

**Spec:** `docs/superpowers/specs/2026-11-26-tour-planner-design.md`, story S0.1 in `docs/epics/E0-foundation.md`.

## Global Constraints

- Group id / base package: `ch.tourplaner`; artifact id: `tourplaner`.
- Java toolchain 25. Gradle wrapper 9.8.2. Quarkus platform BOM `io.quarkus.platform:quarkus-bom:4.0.1`. Quinoa `io.quarkiverse.quinoa:quarkus-quinoa:4.0.0`.
- Unit tests: backend `src/test/java`, frontend `frontend/test/`. Integration tests: backend `src/integration-test/java` (anything starting the app over HTTP).
- HTTP port 8080. Health at `/q/health` (SmallRye default; `/q` holds Quarkus' technical endpoints, app endpoints will live under `/api`).
- English everywhere; Javadoc on all non-private classes/methods; no commits to `main`.
- Work on branch `feature/s0.1-project-skeleton`, created from `main`. This plan file is committed with Task 1 and its checkboxes are ticked as steps complete.
- Backend `src/test/java` stays empty in this story: the skeleton contains no backend logic of its own; behavior is covered by integration tests.

## Review Focus

1. **Fresh Codespace without Node/Java set up** → devcontainer pins Java 25 and Node 24 (Task 1).
2. **Packaged app run without dev mode** (`java -jar`) must serve the UI → integration tests run against the packaged jar via `quarkusIntTest` (Tasks 1, 3).
3. **Frontend-only change must reach the jar** → frontend sources are declared inputs of the Quarkus build; verified by a rebuild check (Task 3).
4. **`./gradlew build` must fail when a frontend test fails** → Quinoa `run-tests`; verified by a deliberate failure (Task 3).
5. **Build artifacts committed by accident** (`node_modules`, `dist`, `build`, `.gradle`) → `.gitignore` (Task 1).

---

### Task 1: Backend skeleton with health check

**Files:**
- Create: `backend/` (Gradle project: `settings.gradle.kts`, `build.gradle.kts`, `gradle.properties`, wrapper, `src/main/resources/application.properties`)
- Create: `backend/src/integration-test/java/ch/tourplaner/HealthIT.java`
- Create: `.gitignore`, `.devcontainer/devcontainer.json`

**Interfaces:**
- Produces: app on 8080; `GET /q/health` → `{"status":"UP",…}`; Gradle tasks `build` (includes integration tests), `quarkusIntTest`, `quarkusDev`.

- [x] **Step 1: Create branch** `git checkout main && git pull && git checkout -b feature/s0.1-project-skeleton`
- [x] **Step 2: Generate project** from code.quarkus.io (stream `io.quarkus.platform:4.0`, build tool `GRADLE_KOTLIN_DSL`, Java 25, group `ch.tourplaner`, artifact `tourplaner`, extensions `quarkus-rest`, `quarkus-junit`, `rest-assured`, no example code) into `backend/`. Gradle wrapper: generator default 9.9.0 (kept).
- [x] **Step 3: Configure integration tests** in `build.gradle.kts` (the plugin defaults to `src/integrationTest/java` and does not hook `quarkusIntTest` into `check`):
  ```kotlin
  sourceSets { named("integrationTest") { java.setSrcDirs(listOf("src/integration-test/java")) } }
  tasks.check { dependsOn(tasks.named("quarkusIntTest")) }
  ```
- [x] **Step 4: Write failing test** `HealthIT` (`@QuarkusIntegrationTest`): `GET /q/health` → status 200, `body("status", equalTo("UP"))`.
- [x] **Step 5: Run** `cd backend && ./gradlew quarkusIntTest` — expected FAIL (404).
- [x] **Step 6: Add** `io.quarkus:quarkus-smallrye-health`; rerun → PASS.
- [x] **Step 7: Add** `.gitignore` (`build/`, `.gradle/`, `node_modules/`, `dist/`, IDE folders) and `.devcontainer/devcontainer.json` (Java 25 and Node 24 features, forward port 8080).
- [x] **Step 8: Run** `cd backend && ./gradlew build` → BUILD SUCCESSFUL, and `build/test-results/quarkusIntTest/` contains a passed `HealthIT`.
- [x] **Step 9: Commit** "Add Quarkus backend skeleton with health check" (including this plan file).

### Task 2: Frontend skeleton with app shell

**Files:**
- Create: `frontend/` (Vite vanilla-ts: `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts`)
- Create: `frontend/src/appShell.ts`
- Test: `frontend/test/appShell.test.ts`

**Interfaces:**
- Produces: `renderAppShell(root: HTMLElement): void` — renders an `<h1>` with text `TourPlaner` and an empty `<div id="map">` (container for S0.2). npm scripts `dev` (vite), `build`, `test` (`vitest run`). `index.html` has `<title>TourPlaner</title>`. Build output `frontend/dist`.

- [x] **Step 1: Scaffold** non-interactively with a pinned create-vite version and template `vanilla-ts` into `frontend/` (no "install and start" prompt; agent must not hang). Remove template demo code and assets; set `<title>TourPlaner</title>`; add `vitest` and `jsdom` dev dependencies; Vitest environment `jsdom`, include `test/**/*.test.ts`.
- [x] **Step 2: Add stub** `export function renderAppShell(root: HTMLElement): void {}` in `src/appShell.ts`.
- [x] **Step 3: Write failing tests** `appShell.test.ts`:
  - `renders the application title` — after `renderAppShell(root)`, `root.querySelector('h1')?.textContent` equals `'TourPlaner'`
  - `provides a map container` — `root.querySelector('#map')` is not null
- [x] **Step 4: Run** `cd frontend && npm test` — expected FAIL on both assertions.
- [x] **Step 5: Implement** `renderAppShell`; `src/main.ts` calls it with `#app`.
- [x] **Step 6: Run** `npm test` → PASS; `npm run build` → `dist/index.html` exists.
- [x] **Step 7: Commit** "Add Vite frontend skeleton with app shell".

### Task 3: Backend serves frontend; one build command

**Files:**
- Modify: `backend/build.gradle.kts`, `backend/src/main/resources/application.properties`
- Test: `backend/src/integration-test/java/ch/tourplaner/FrontendServedIT.java`

**Interfaces:**
- Consumes: frontend npm scripts `build`, `test`, `dev`.
- Produces: `GET /` serves the frontend; `./gradlew build` = frontend tests + build + integration tests on the packaged jar; `./gradlew quarkusDev` = backend + Vite dev server with live reload.

- [x] **Step 1: Write failing test** `FrontendServedIT` (`@QuarkusIntegrationTest`): `GET /` → 200, content type HTML, body contains `<title>TourPlaner</title>` and `<div id="app">`.
- [x] **Step 2: Run** `./gradlew quarkusIntTest` — expected FAIL (404).
- [x] **Step 3: Add Quinoa** `io.quarkiverse.quinoa:quarkus-quinoa:4.0.0`; `application.properties`: `quarkus.quinoa.ui-dir=../frontend`, `quarkus.quinoa.run-tests=true` (dist dir and dev port use Quinoa's Vite defaults).
- [x] **Step 4: Make frontend sources a build input** in `build.gradle.kts`:
  ```kotlin
  tasks.named("quarkusAppPartsBuild") {
      inputs.files(fileTree("../frontend") { exclude("node_modules/**", "dist/**") })
  }
  ```
- [x] **Step 5: Run** `./gradlew build` → BUILD SUCCESSFUL; output shows the frontend tests ran; `build/test-results/quarkusIntTest/` contains passed `HealthIT` and `FrontendServedIT`.
- [x] **Step 6: Verify rebuild on frontend change**: change the `<h1>` text, `./gradlew build` → `quarkusAppPartsBuild` is not UP-TO-DATE (the frontend test now fails → build FAILS, which also proves failure propagation, Review Focus 4); revert → BUILD SUCCESSFUL.
- [x] **Step 7: Manual check**: `./gradlew quarkusDev`, open port 8080 → page shows "TourPlaner"; edit heading → page reloads with change; revert.
- [x] **Step 7a: Dev mode needs a main Java source** — added `backend/src/main/java/ch/tourplaner/package-info.java` (Quarkus Gradle dev mode does not start without one).
- [x] **Step 8: Commit** "Serve frontend from backend via Quinoa; single build command".

### Task 4: Documentation and story status

**Files:**
- Modify: `README.md`, `.claude/CLAUDE.md`, `docs/superpowers/specs/2026-11-26-tour-planner-design.md`, `docs/epics/E0-foundation.md`, this plan

- [ ] **Step 1: README** — one-line purpose; prerequisites (Java 25, Node 24 — or open in Codespaces); build & test `cd backend && ./gradlew build`; dev mode `./gradlew quarkusDev`; packaged `java -jar build/quarkus-app/quarkus-run.jar`; in Codespaces open the forwarded port 8080 (keep it private).
- [ ] **Step 2: CLAUDE.md** — fill "Build & Run Commands"; Tech Stack line (`.claude/CLAUDE.md:11`) → "Quarkus, Java 25, Gradle (Kotlin DSL)"; Module Architecture: dev-mode sentence → "Quinoa builds the frontend into the backend; in dev mode Quarkus forwards UI requests to the Vite dev server."
- [ ] **Step 3: Design doc** — Java 25, Gradle; replace the "frontend dev server proxies `/api`" sentence with the Quinoa wording above.
- [ ] **Step 4: Documentation check** — glossary and handbook: no change (no new terms, nothing rider-visible). Record this in the plan.
- [ ] **Step 5: Story status** — S0.1 `done` in `docs/epics/E0-foundation.md`; this plan's status `finished`.
- [ ] **Step 6: Run** `cd backend && ./gradlew build` → BUILD SUCCESSFUL.
- [ ] **Step 7: Commit** "Document build and run; mark S0.1 done".
