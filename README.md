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
- **Automatic saving and the Archive.** Your words are saved as you write, and your last manuscript reopens where you left it. The Archive searches, sorts, renames and restores manuscripts, and you can export as text or Markdown.
- **Private by design.** No account, server or cloud. Each manuscript is a plain JSON file on your computer.

![The Writing Room in Parchment](docs/parchment.jpg)

## Run it

You need Windows, [Node.js](https://nodejs.org/) 24 and npm 11.

```powershell
git clone https://github.com/mallaz-adam/Polaris-.git
cd Polaris-
npm ci
npm run build
npm start
```

There is no installer to download yet, but you can build one with `npm run package`.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Develop with live updates |
| `npm run review` | Open the build with the design review tools |
| `npm run typecheck` | Check the types |
| `npm test` | Build, then run the storage, saving and desktop tests |
| `npm run package` | Build the Windows installer into `release` |

The desktop tests open real windows and are sensitive to focus and timing, so leave the computer alone while they run.

## Your manuscripts

They live in `%APPDATA%\Polaris\Manuscripts`. Back up that folder: files are not encrypted, and there is no version history or online copy.

## Living Canvas

Living Canvas places a painting in the margins beside the page, where only natural details move, such as water, snow, mist or lamplight. The details answer your pointer: a leaf comes loose, water rings, snow shakes free. They rest while you write, and the page behind your words stays one plain color. There are five scenes, chosen from their pictures on the first visit or in Appearance: Autumn Reverie, Valley of Water, Silent Winter, Eternal Night and The Forgotten City.

**The paintings are not in this repository.** Their reproduction rights have not been verified, so the originals, the layers made from them and the review captures are kept private. The scene code and preparation scripts are here. Without the images, the choice of paintings is hidden, their tests are skipped, and the rest of Polaris works normally.

## How it is built

Electron, React, TypeScript and Vite, with custom CSS and the Canvas 2D API. React is the only runtime library. The window is sandboxed and isolated, and denies permissions, pop-ups and page-initiated navigation.

| Location | Contents |
| --- | --- |
| `src/main`, `src/preload` | The Windows app, storage and security |
| `src/renderer/writing` | The Writing Room, cursor, sound and Living Canvas |
| `src/renderer/library` | Saving, preferences and the Archive |
| `tests` | Storage, saving and desktop tests |

- [PROJECT.md](PROJECT.md): vision, architecture and principles
- [PROGRESS.md](PROGRESS.md): every phase, with its decisions, measurements and limits. Some recordings it mentions are not included here.

## Status

Polaris 1.2 is a complete personal writing app for Windows. There is no download yet, but you can build the installer yourself. It is not signed. Living Canvas cannot be distributed until the rights to its paintings are cleared.

## Credits and license

Polaris is created and directed by [mallaz-adam](https://github.com/mallaz-adam) and built with AI coding assistants.

The bundled typefaces are licensed under the SIL Open Font License. Each font folder includes its license text.

No license has been chosen for Polaris itself yet, so please ask before reusing its code or design.
