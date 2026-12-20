# Polaris

## Vision

Polaris is a minimalist, artistic Windows desktop application for writing philosophical reflections, essays, stories, memories and personal thoughts. Its typography, color, light and interaction should combine the character of classical literature with the clarity and fluidity of modern desktop software.

Polaris is intended to work entirely offline, with no required server, cloud service or paid hosting.

## Architecture

| Location | Responsibility |
| --- | --- |
| `src/main/` | Electron lifecycle, native window, session permissions and bundled asset delivery. |
| `src/main/library.cts` | Manuscript and preference files. Has no Electron dependency and is tested on its own. |
| `src/preload/` | Sandboxed CommonJS preload entry. It exposes the Solitude shortcut and a small set of library calls. |
| `src/shared/` | Types shared by the desktop and renderer code. |
| `src/renderer/` | React UI and custom CSS. Browser code runs with Node integration disabled. |
| `scripts/` | Local development launcher and Vite server lifecycle. |
| `tests/` | Storage, saving and desktop checks against the built app in isolated test profiles. |
| `dist/` | Generated Electron entry points and bundled renderer assets. |

TypeScript checks the main and preload processes, renderer and Vite configuration in strict mode. TypeScript emits CommonJS for Electron and Vite builds the renderer. The production window serves bundled assets from the secure `polaris://app` origin. Development uses a loopback-only Vite server. Electron enables sandboxing and context isolation and denies permissions, page-initiated navigation, pop-ups and webviews. A Content Security Policy limits asset sources in each mode. See the [Electron security checklist](https://www.electronjs.org/docs/latest/tutorial/security/) and [protocol API](https://www.electronjs.org/docs/latest/api/protocol).

Phase 01 uses Electron, React, TypeScript, Vite and custom CSS. SVG is the intended format for custom icons and artistic assets. Writings, notes and settings are stored locally in one SQLite database, built into Electron (one JSON file per manuscript before 1.3). Motion remains a candidate for a later approved phase.

## Development principles

- Treat each phase as an independent creative and engineering assignment. Begin the next phase after explicit approval.
- Discuss significant design decisions before implementation and preserve approved work.
- Favor focused features, readable modules and a small dependency set.
- Verify dependency compatibility before installation and exercise the real desktop application before reporting results.

## Local commands

Use Node.js 24 and npm 11. Run `npm.cmd ci` to install the locked dependencies. Electron may download its Windows runtime on first use. Run `npm.cmd exec --no -- install-electron` to fetch it ahead of time.

| Command | Purpose |
| --- | --- |
| `npm.cmd run dev` | Compile Electron code and open the app against Vite with renderer hot updates. Restart after main or preload changes. |
| `npm.cmd run typecheck` | Check TypeScript in strict mode. |
| `npm.cmd run build` | Check types and write the desktop and renderer build to `dist/`. |
| `npm.cmd start` | Open the built window using local assets. Run the build first. |
| `npm.cmd test` | Build, then run the storage, saving and desktop checks one after another. |
