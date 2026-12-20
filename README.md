# Polaris

**A quiet, literary writing room for Windows. Fully offline.**

Polaris is a desktop app for essays, stories, memories and philosophical reflections. It brings the character of classical books to a modern editor: careful typography, calm color, and motion that never competes with the words.

![The Writing Room in Midnight](docs/midnight.jpg)

## What it does

- **Four literary typographies.** Manuscript, Philosopher, Novelist and Letter, each with its own typeface, measure and line height.
- **Four atmospheres.** Midnight, Parchment, Forest and Sepia.
- **The Amber Ember.** A small glowing cursor that follows your writing, with the native caret as a fallback.
- **The Typewriter cursor.** Optional. A small brass carriage rolls along a rail under your line, strikes each letter, lights the words above it and returns on a new line.
- **Typewriter Flow.** Optional. The line you are writing stays near the middle of the window, and scrolling by hand always wins.
- **Soft focus.** Earlier lines rest while you write and return when you pause.
- **Writing Sound.** Four original, synthesized sound sets. The calm one, Hush, can follow the pace of your writing. Off by default.
- **Solitude.** Press F11 to leave only the page.
- **A real library.** Every writing, note and setting lives in one SQLite database on your computer. Your words are saved as you write, survive a crash, and your last manuscript reopens where you left it.
- **Finished articles.** Finish a writing and Polaris sets it as an article, designed after the scene, page color and typeface you wrote it in. You can keep editing it.
- **Notes at the side.** Select words and note them, or simply add a thought. Notes open over the margin, so the page never moves.
- **The Archive.** Drafts and finished pieces stand side by side with their own covers. Search reads titles, words and notes, and deleted writings can be restored.
- **Private by design.** No account, server or cloud. Export as text or Markdown whenever you like.

![The Writing Room in Parchment](docs/parchment.jpg)

## Run it

You need Windows, [Node.js](https://nodejs.org/) 24 and npm 11.

Get the project, then double-click **`Start Polaris.cmd`** in its folder. It installs what is missing, builds Polaris and opens it. Or type the same steps in PowerShell:

```powershell
git clone https://github.com/mallaz-adam/Polaris-.git
cd Polaris-
npm.cmd ci
npm.cmd run build
npm.cmd start
```

The commands say `npm.cmd` because PowerShell blocks plain `npm` on many Windows computers. The first start also downloads Electron, so it needs the internet once and can take a minute.

There is no installer to download yet, but you can build one with `npm.cmd run package`.

| Command | Purpose |
| --- | --- |
| `npm.cmd run dev` | Develop with live updates |
| `npm.cmd run review` | Open the build with the design review tools |
| `npm.cmd run typecheck` | Check the types |
| `npm.cmd test` | Build, then run the storage, saving and desktop tests |
| `npm.cmd run package` | Build the Windows installer into `release` |

The desktop tests open real windows and are sensitive to focus and timing, so leave the computer alone while they run.

## Your manuscripts

They live in `%APPDATA%\Polaris\Polaris.db`, an ordinary SQLite file that other programs can read too. Polaris keeps a copy of it from each of the last seven days you opened it, in `Backups` beside it, and returns to the newest one if the file is ever damaged.

Those copies are on the same disk, so make your own as well: **Archive > Back up all writings** writes the database and a readable Markdown file of every writing to a folder you choose, and **Bring back a backup** adds them again without replacing anything. The library is not encrypted, and there is no online copy.

Manuscripts from Polaris 1.2 and earlier move into the database when it first opens. Their original files are kept, unchanged, in `Manuscripts\Moved into Polaris.db`.

## Living Canvas

Living Canvas places a landscape in the margins beside the page, where only natural details move, such as water, snow, mist or lamplight. The details answer your pointer: a leaf comes loose, water rings, a paper lantern rises. They rest while you write, and the page behind your words stays one plain color. There are five scenes, chosen from their pictures on the first visit or in Appearance: Autumn Reverie, Valley of Water, Silent Winter, Eternal Night and The Forgotten City.

Eternal Night and The Forgotten City were made for Polaris. They are small worlds written in code and drawn by `scripts/art`, with real depth between their towers, trees and water.

**About the paintings.** The other three scenes come from paintings, and the pictures the app shows are included. Valley of Water is August Wilhelm Leu's *Obersee bei Berchtesgaden*, which is marked public domain. The sources of Autumn Reverie and Silent Winter have not been identified, so check their rights before reusing them. [ABOUT.md](src/renderer/writing/canvas/assets/ABOUT.md) says what is known about each. The original files are not here, so the scripts that prepare those three cannot be run from this repository. If the pictures are removed, Polaris hides the scenes and everything else still works.

## How it is built

Electron, React, TypeScript and Vite, with custom CSS, the Canvas 2D API and the SQLite that is built into Electron. React is the only runtime library. The window is sandboxed and isolated, and denies permissions, pop-ups and page-initiated navigation.

| Location | Contents |
| --- | --- |
| `src/main`, `src/preload` | The Windows app, storage and security |
| `src/renderer/writing` | The Writing Room, cursor, sound and Living Canvas |
| `src/renderer/library` | Saving, notes, preferences and the Archive |
| `src/renderer/article` | Finished pieces and their designs |
| `tests` | Storage, saving and desktop tests |

- [PROJECT.md](PROJECT.md): vision, architecture and principles
- [PROGRESS.md](PROGRESS.md): every phase, with its decisions, measurements and limits. Some recordings it mentions are not included here.

## Status

Polaris 1.4 is a complete personal writing app for Windows. There is no download yet, but you can build the installer yourself. It is not signed.

## Credits and license

Polaris is created and directed by [mallaz-adam](https://github.com/mallaz-adam) and built with AI coding assistants.

The bundled typefaces are licensed under the SIL Open Font License. Each font folder includes its license text.

No license has been chosen for Polaris itself yet, so please ask before reusing its code or design. The paintings are separate from that: see [About the paintings](#living-canvas).
