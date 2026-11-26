# TourPlaner

A personal tool to plan multi-day bike tours across Europe along official cycle routes.

## Prerequisites

Java 25 and Node 24 — or open the repository in GitHub Codespaces, which sets both up.

## Build, test and run

All commands run in `backend/`:

| Purpose | Command |
|---|---|
| Build and run all tests (backend and frontend) | `./gradlew build` |
| Run in development mode with live reload | `./gradlew quarkusDev` |
| Regenerate the handbook pictures (needs internet) | `./gradlew handbookScreenshots` |
| Run the packaged application | `java -jar build/quarkus-app/quarkus-run.jar` |

The tool is then available at http://localhost:8080. In Codespaces, open the forwarded port 8080 and keep its visibility private.

## Documentation

- Handbook: [docs/handbook](docs/handbook/README.md)
- Epics and stories: [docs/epics](docs/epics)
- Glossary: [docs/glossary.md](docs/glossary.md)
- Design: [docs/superpowers/specs](docs/superpowers/specs/2026-11-26-tour-planner-design.md)
