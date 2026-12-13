# S3.4 Review Leftovers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** finished

**Goal:** Close the three small findings left open by the final review of S3.4 (iteration 00014). No behaviour change.

**Scope:** one frontend unit test, two Javadoc fixes in an integration test, one wording fix in the handbook. No story status changes (S3.4 is already done). No new screenshots: the wording fix does not change any picture.

## Global Constraints

- Branch `chore/s3.4-review-leftovers` from `main`. Never commit to `main`; one PR.
- Mark each step `[x]` right after completing it.

## Decisions (agreed with the user)

| Leftover | Decision |
|---|---|
| `legMode.test.ts` 'goes back when the route cannot be loaded' uses the same leg | Rewrite as 00014 planned it: ✎ on another leg while an unapplied section is being edited, load fails. |
| `DefineLegIT.java` Javadoc misplaced; `editButton()` undocumented | Fix only these two spots; other private helpers stay as they are. |
| Handbook chapter 04 uses two wordings for the leg mode bar | Use "at the top of the map" everywhere. |

## Task 1: Test a failed ✎ load on another leg

**File:** `frontend/test/route/legMode.test.ts`, `describe('edit')`, test `goes back when the route cannot be loaded`.

- [x] Replace the test body. Setup like `edit drops an unapplied section`: a further destination `stop` at `position(1500, 0)`, `to` becomes a stop, the leg `to → stop` gets `applied(950, 1000)`. Then `mode.start(from.id, to.id)` and `await mode.click(box, point)`, so leg `from → to` has an unapplied section in `editing`. Remember `before = mode.state()`. Let `loadRoute` reject with `RoutesUnavailableError`.
- [x] Act: `mode.edit({ from: to.id, to: stop.id, index: 0 })`.
- [x] Assert: `hint` called with exactly `('Routes are unavailable right now.')` (one argument); `mode.state()` is `before` (`toBe`), i.e. still editing the unapplied section of `from → to`; the leg `to → stop` in the store still holds its section unchanged.
- [x] Run `npm test` in `frontend/`. The test is expected to pass against the current code. If it fails, the code has a bug: stop and debug it before going on (systematic debugging), then extend this plan with the fix.

## Task 2: Javadoc in DefineLegIT

**File:** `backend/src/integration-test/java/ch/tourplaner/DefineLegIT.java`

- [x] Move `/** The legs of the stored plan as JSON text. */` from above `lastSectionPoint()` to directly above `legsJson()`.
- [x] Add a one-line Javadoc to `editButton()` describing the ✎ button it locates.

## Task 3: Handbook wording

**File:** `docs/handbook/04-defining-legs.md`

- [x] In the section about ✎, change "the bar above the map" to "the bar at the top of the map".
- [x] Check the other handbook chapters for further wordings of this bar (`grep -n "bar" docs/handbook/*.md`) and align them.

## Task 4: Verify and finish

- [x] Run `./gradlew build` in `backend/` (frontend tests, unit tests, integration tests); all pass.
- [x] Set **Status:** finished; commit and open the PR.
