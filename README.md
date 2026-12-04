# MAHSR Connect · overnight build kit
Start with PROMPT.md. Place this folder beside the application source. It is a specification and reference pack. The coding agent creates and tests the application in the destination repository. A working local submission is the deliverable. The kit does not require an account or a key to implement the complete sample journey.

## Read in order
1. PRD.md defines the passenger experience, scope and priority.
2. design.md defines what to draw and how it behaves. Seven visual references and twelve original interface icons are in assets/.
3. contracts.md and data/scenario.json give the shared data, transition rules and expected calculations.
4. phases.md gives the sequence and time estimates. checks.md gives the acceptance gates and maps them to the organizer's requirements.
5. integrations.md specifies optional live services, fallbacks, source links and key setup. submission.md covers the presentation and judge walkthrough.
6. state.md preserves the team's discussion, including ideas still under consideration. The original organizer brief is in sources/. Newer decisions in PRD.md govern this build. When a concept image disagrees with the fixture, use the fixture.

## First run and handover
Inspect the working directory before scaffolding. Reuse an existing app if present. Choose app/ beside this kit for a fresh project. Do not overwrite unrelated work. The app README must give the tested runtime versions, dependency install, one local start command, demo start/reset, tests, production build, key-free fallback and optional live setup. A fresh browser must reach a useful planner. Provide a clearly labelled “Try a sample trip” for immediate judge access. Avoid an account wall.
Maintain BUILD_LOG.md and STATUS.md in the app root using the templates. Persist the database between restarts. Keep the current runnable version after each phase. No external publishing, paid provisioning, real tickets or messages are part of the build.

## Try the editable references
Open ui-reference/search.html to switch between three rail filters and inspect calculated journeys. Open ui-reference/index.html to trigger a platform change. Both work as local files with no external libraries. Run python3 verify-kit.py to validate the package and fixture oracles. These two references are starting points; implement booking and all app gates in the build repo.
