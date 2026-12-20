# Polaris progress

## Phase 01 · Technical foundation

Completed on December 12, 2026. Approved before Phase 02.

### Technical decisions

- Started from an empty Git repository on Windows x64. Verified npm engine and peer dependency requirements against Node.js 24.11.1 and npm 11.6.2 before installing.
- Pinned Electron 45.7.0, React and React DOM 19.3.1, TypeScript 7.0.2, Vite 8.4.2 and `@vitejs/plugin-react` 6.3.1. Recorded dependency resolution in `package-lock.json` for repeatable installation via `npm ci`.
- Kept Electron main, sandboxed preload and React renderer in distinct modules. The preload exposes zero APIs and the renderer uses browser APIs.
- Used Vite on `127.0.0.1:5173` for development and a secure local Electron origin for built assets. The built app launches without a Vite server.
- Used a plain dark React window to confirm startup while leaving visual identity and editor design for future approval.

### Verification

| Check | Result |
| --- | --- |
| Dependency installation | Passed. npm reported zero known vulnerabilities during installation. |
| `npm run build` | Passed. Strict TypeScript checks and Electron and renderer builds completed. |
| `npm run dev` | Passed. Vite served the page on loopback with a Content Security Policy header. The HMR client connected, and Windows accessibility detected the expected window text. |
| `npm start` | Passed. Windows accessibility detected the expected text in the built Electron window. Both launch commands exited with code 0 when their windows closed. |
| `npm test` | Passed in the normal Windows session, 1 of 1 tests. The smoke check verified the bundled URL, rendered text and stylesheet, secure context, window security preferences and absence of Node globals in the renderer. |

### Limitations and open issues

- The restricted command sandbox could not launch Electron. The desktop smoke test and both window launches passed in the normal Windows session with Electron's renderer sandbox enabled.
- Verification covered Windows x64. Distribution and installer packaging remain future work.
- No unresolved Phase 01 issues.

## Phase 02 · Artistic identity

Completed on December 12, 2026. The identity is open for selection and refinement.

### Artistic decisions

- **The Engraving** pairs eight faceted rays with cross-hatching, concentric rings and a graduated dial. Its toolbar mark keeps the star and one ring.
- **The Silent Star** uses four tapered rays and a cutout at the center. The rendered review led to a continuous contour and a single clear opening that carries through to the small mark.
- **The Astronomer** places a polar star inside a sighting circle with an inclined, partly dashed orbit. Its toolbar mark keeps the inclined orbit, central star and one sighting point.
- The uppercase wordmark treatments use EB Garamond at medium weight with measured spacing, Cormorant Garamond at regular weight with wider spacing and Libre Baskerville at a heavier weight with tighter spacing. Each treatment can be paired with any symbol.
- Midnight uses the supplied palette. The studio adds a warm Paper comparison surface with a darker gold. The base symbol and surface pairs measure 7.74:1 on Midnight and 5.13:1 on Paper. Fine strokes and partial-opacity detail have lower effective contrast.

### Implementation

- The SVG masters and dedicated 24–32 px variants are in `src/renderer/identity/symbols/`. Typography, tokens and the studio layout live in their own files.
- The three fonts are bundled for offline use. Their SIL Open Font License 1.1 texts are kept beside the sources and included in the build. The upstream files came from [Google Fonts at revision 97b86ff6](https://github.com/google/fonts/tree/97b86ff6f36da243cc5de16185f9e82eebec2970/ofl).
- Electron supports the same isolated, sandboxed renderer and restricted asset host. The development and built Content Security Policies admit local images and fonts from their own origins. No runtime dependencies were added.

### Verification

| Check | Result |
| --- | --- |
| Strict TypeScript and production build | Passed via `npm test`. The build emitted all six SVGs, three fonts and three license files. |
| `npm run dev` | Passed. The Identity Studio rendered in the Windows Electron window, Vite's hot-update client connected and the launcher exited with code 0 after the window closed. |
| Electron smoke test | Passed, 1 of 1. It loaded the three fonts and all six SVGs from the bundled origin, exercised concept, wordmark, composition and surface controls, and checked 24 px and 32 px preview dimensions and the Phase 01 security preferences. |
| Rendered Windows review | Inspected captures of the three Midnight pairings, the Astronomer on Paper and the stacked layout at 540 CSS px. Reviewed contour clarity, alignment, spacing and tone. The narrow studio uses vertical scrolling. |

### Open decision

Select and refine the symbol and wordmark together. Phase 03 awaits explicit approval.

## Phase 02.1 · The Engraving refinement

Completed on December 12, 2026. Phase 02 received technical approval. The permanent identity remains open.

### Artwork and typography

- **Original refined** keeps the balanced eight-ray star and graduated dial. Its lighter hatch strokes and quieter corner marks give the facets more separation at presentation size.
- **Celestial refined** extends the vertical tips, shortens the horizontal span and gently elongates the rings on the polar axis.
- **Literary refined** uses fuller facets, one unmarked ring and a single hatch direction.
- Each candidate has its own Ceremonial, Application and Toolbar SVG in `src/renderer/identity/symbols/engraving/`. The three sizes share the same ray tips within each candidate. Application keeps a single ring and broad shading. Toolbar uses stronger outlines and an open hub, with the eight-ray silhouette carrying the identity.
- Ceremonial SVGs use stable IDs for `primary-star`, `secondary-rays`, `engraving-details`, `celestial-rings` and `decorative-marks`. The entrance animation remains a separate phase.
- The studio opens on Original refined for review, with the Celestial wordmark as its preview default. The bundled Cormorant Garamond preview uses weight 470, .265em tracking, a small optical shift and a tighter emblem gap. Classical and all three Phase 02 concepts are available for comparison.

### Verification

| Check | Result |
| --- | --- |
| Strict TypeScript, production build and Electron smoke test | Passed via `npm test` in the Windows desktop session, 1 of 1 tests. |
| SVG structure | Parsed all nine files. Verified the five Ceremonial layer IDs, unique IDs within each file and matching vertical, horizontal and diagonal tip lengths across the three sizes of each candidate. |
| Rendered review | Inspected all three refinements on Midnight and Paper, with 48 px Application and 24–32 px Toolbar previews. Compared the refined Celestial and Classical lockups. Checked the 540 CSS px layout for horizontal overflow. |
| Phase 02 regression | The smoke test exercised the original concepts, wordmarks and composition modes, plus Electron sandbox and context isolation. |

The candidate and wordmark pairing await approval before Phase 03.

## Phase 03 · The cinematic entrance

Completed on December 12, 2026. Original Refined and the Celestial wordmark are the provisional identity for this study.

### Entrance and review

- The Balanced startup runs the four beats on one 2-second timeline. The star and its engraving appear against Midnight, the Celestial wordmark settles, the star and rings enlarge around the hub, and the artwork dissolves into the temporary literary page.
- The arrival page contains a static sample passage and a small amber ember below its last sentence. Motion review is a separate view with Swift (1.5 s), Balanced (2 s), and Contemplative (2.5 s) replays. The existing Identity Studio is accessible from that review.
- The animation embeds the existing Ceremonial SVG from the bundle and targets its named groups. The HTML preloads bundled Cormorant Garamond. Web Animations animates opacity and transforms on a shared clock, with no new runtime dependency or Electron security change.
- Escape and click reveal the page immediately. A hidden window, a canceled track, replay or a change to reduced motion cleans up the previous run. Reduced-motion users reach the static page directly. A bounded font wait and playback timeout keep the page available if startup assets or animation completion fail.

### Verification

| Check | Result |
| --- | --- |
| Strict TypeScript, production build and Electron smoke test | Passed via `npm test` in the Windows desktop session, 1 of 1 tests. The built renderer retained the Phase 01 window security settings. |
| `npm start` | Opened the normal Windows Electron window and revealed the writing composition. The launcher exited with code 0 after the window closed. |
| Playback | Exercised automatic Balanced playback, all three review timings, Escape, click, rapid replay and cancellation of the camera track. Each completed or released the page. |
| Reduced motion and resizing | Emulated a change to reduced motion during a run and confirmed the static page and disabled replay. Resized an active run to 480 CSS px and checked that the centered engraving fit and the run settled. |
| Rendered review | Inspected the writing page and representative Balanced frames in Electron at normal and narrow sizes. Captures are still frames. Frame rate was not measured. |

The timing and transition are ready for review. The writing page is temporary.

## Phase 04.1 · The Writing Room

Completed on December 12, 2026. The layout and finish await selection.

### Composition studies

| Study | Composition | Trade-off |
| --- | --- | --- |
| Literary Room | Centered Cormorant Garamond title, 756 px maximum column and generous EB Garamond rhythm. | Strongest connection to a printed manuscript. The title and its spacing use more of the first screen. |
| Modern Manuscript | Left-aligned EB Garamond title, 714 px column and a higher, tighter opening. | Shows the most prose immediately. The composition has a quieter literary presence. |
| Silent Room | Lower, 660 px column, softer prose ink and quieter toolbar. | The most immersive short preview. The first writing line sits lower on a short window. |

The working recommendation is Literary Room on flat Midnight. The centered title has the clearest literary character and the flat surface keeps the background visually quiet. The grain is available for comparison. The normal launch currently uses the Literary study and short sample as preview defaults.

### Interaction and scope

- The approved entrance leads into a continuous Midnight room with the Original Refined toolbar mark. Appearance, Archive and Save open status notes that explain their availability. The controls have a 42 px target, keyboard focus, hover illumination, press compression and short tooltips.
- Title and prose are temporary editable previews with a native caret and a single manually scrolling manuscript surface. The amber cube is a static 5 × 5 px visual study beneath the sample text.
- Run `npm run review` after building and click the North Star to open the review. Its three manuscript samples, flat/grain switch and Full preview action are separate from normal launch. Motion Review and Identity Studio are available from the review.
- The Electron process and its security settings, bundled identity and fonts, and the cinematic playback remain in use. No runtime dependency was added.

### Verification

| Check | Result |
| --- | --- |
| Strict type checking, production build and Electron smoke test | Passed via `npm test`, 1 of 1 tests. The smoke test also exercised the entrance and previous review tools. |
| Normal start and review launch | Both opened in Windows Electron and exited cleanly. The normal room kept the development review entry out. The review launcher exposed it through the North Star. |
| Writing room behavior | Checked pointer hover and press, tooltip visibility, availability notes and Escape dismissal, native text insertion, long manuscript scrolling, blank state, full preview and a native resize to 480 CSS px. |
| Rendered review | Captured the three compositions in Electron with emulated 1920 × 1080, 1366 × 768 and 480 × 720 renderer viewports. Compared flat and grain and inspected short, long and blank states. Widened Silent Room from 644 to 660 px after spotting a one-word line, and reduced grain opacity and extended it through the toolbar after seeing a visible seam. |

The permanent composition and finish remain open for review.

## Phase 04.2 · The Writing Instrument

Literary Room on flat Midnight is the working composition. The normal launch now opens a blank, temporary draft after the cinematic entrance. The development review keeps the prior layouts, sample manuscripts and review tools.

### Editing and document state

- Separate native `contenteditable="plaintext-only"` fields replace the textareas. Chromium owns editing, clipboard operations, navigation, selection, undo and IME composition. Enter in the title moves to the body after composition. The native caret stays visible.
- The textarea prototype had reliable native editing and simple numeric selection offsets. It did not expose a rendered caret rectangle. A plain-text editable surface provides a DOM selection and range without an editor framework or a layout mirror.
- An in-memory draft records its ID, plain-text fields, active field, UTF-16 selection offsets, scroll position and modification state. Text snapshots are deferred during input and flushed when leaving a field or view. React leaves the active editing DOM in place. The draft and selection are restored when returning from review. Native undo history belongs to each mounted editing session.
- Chromium can represent line breaks as text or as block and break nodes. The snapshot adapter maps both back to plain text. Paragraph direction is resolved independently for both forms. The Arabic fallback comes from the local Windows font stack.

### Caret geometry and scrolling

- The optional **Caret diagnostic** in Writing Room Review reports viewport and scroll-relative caret coordinates, active line bounds, logical selection, focus and composition state. The line guide and tick are review-only. Blank lines use newline or break rectangles where available; a completely empty field uses its first line box as a fallback.
- Future Amber Ember rendering can consume the same measurement while the editor retains ownership of native input. Browser range geometry can choose one of two visual positions at a soft wrap or bidi boundary. Exact visual affinity at such boundaries remains a refinement for the custom cursor.
- The shared scrollport adapter exposes viewport bounds and scroll offsets separately from editing and geometry. Scrolling remains manual.

### Windows Electron verification

- Strict TypeScript and the production build passed. The built desktop smoke test passed, 1 of 1, including the cinematic entrance, Identity Studio, Motion Review and Writing Room Review.
- Verified native typing, navigation, keyboard and mouse selection, undo and redo, Backspace and Delete, title-to-body focus, and copy, cut and multiline plain-text paste with clipboard restoration.
- Checked English, French with combining marks, Arabic and mixed-direction paragraphs. Exercised an emulated Chromium IME composition and commit. Captured ordinary editing, the live diagnostic, and a wrapped title in a narrow window.
- Tested caret geometry at paragraph and blank-line boundaries, after resizing and scrolling, plus focus, selection and scroll restoration when returning from the review.
- In a 94,600 UTF-16 unit manuscript, 40 insertions and deletions measured 4 ms median and 15 ms p95 from the input event to the next animation-frame callback on this Windows host. This measures a renderer interval for one workload, not overall input-to-display latency.

Phase 04.2 awaits review.

## Phase 04.3 · The Living Interface

### Interaction

- Presence shows the North Star, manuscript word count and three availability controls. Native input starts Writing, which lowers the chrome to 30% opacity. Hovering the toolbar and moving keyboard focus into it reveal the controls. A 1,450 ms idle threshold returns to Presence with a single deadline.
- F11 toggles window-local Solitude through Electron and a one-way, payload-free preload subscription. Esc dismisses an open availability panel first, then leaves Solitude. Window bounds stay fixed across the state changes. Hover and visible keyboard focus can still reveal the toolbar.
- The manuscript and scrollport stay mounted. Chrome opacity changes independently of text layout, selection, undo and caret geometry. Word counting uses Unicode word segmentation on idle, outside the input path.
- The availability panel uses an anchored fade, a small scale change and a four-pixel reveal. It can reverse in place. Outside clicks dismiss it. Keyboard dismissal restores the previous manuscript focus and selection when applicable. Feature availability messages remain truthful.
- Writing Room Review includes Live, Presence, Writing and Solitude previews, with an interruptible replay. The earlier layout studies, motion and identity review, and caret diagnostic remain available.

### Motion tokens

| Interaction | Duration |
| --- | ---: |
| Hover | 150 ms |
| Press | 120 ms |
| Release | 200 ms |
| Tooltip | 160 ms after a 220 ms hover delay |
| Panel | 280 ms |
| Writing toolbar fade | 420 ms |
| Solitude fade | 450 ms |

Reduced motion sets the transition durations to zero. Compression applies to the glyph, preserving the 42 px hit area. The caret geometry interface remains independent. Exact visual affinity at soft wraps and bidirectional boundaries stays open for Phase 07.

### Windows Electron verification

- `npm test` passed strict type checking, the production build and the desktop smoke test (1 of 1). The run also covered the earlier cinematic entrance, writing instrument, review tools and caret diagnostic.
- Verified typing, idle recovery, pointer and keyboard reveal, focus-visible styling, rapid panel switching, outside click and Esc dismissal, and restoration of a backward selection. F11 and Esc left the same text field, bounds and scroll position in use. A native resize during Solitude preserved the focused editor and selection. Reduced-motion emulation produced immediate state changes.
- The 5.42-second recording was assembled from actual Electron frames. The manuscript holds its position through dimming, pointer reveal, panel dismissal and Solitude. The timing in the recording represents the capture, not the application's display frame rate.
- Matched the Phase 04.2 workload of 40 edits in a 94,600 UTF-16-unit manuscript. The input-event-to-next-animation-frame callback measured 7 ms median and 15 ms p95, compared with 4 ms and 15 ms in Phase 04.2. This is one workload on one Windows host, not end-to-end display latency.

Phase 04.3 awaits review.

## Writing Room · Review refinements

- The Literary Room title is 17% smaller. The centered alignment, original minimum title block and manuscript measure keep the short-sample body in the same position at a fixed viewport. Modern Manuscript and Silent Room retain their own title sizes.
- Native spelling marks start off in both manuscript fields. **Appearance → Show spelling marks** enables them for the current application session. Electron's available spelling dictionary determines which words are marked.
- The body word count now samples pending edits on a 550 ms cadence during continuous writing, while Writing mode keeps its separate 1,450 ms inactivity deadline. Counting remains outside the immediate input path and waits for active IME composition to finish.
- The Appearance control keeps its split-disc silhouette and shared toolbar proportions, with a single outer stroke and a clearer center divider.
- The native caret, caret geometry and manual scrolling remain in place. The 5 × 5 px Amber Ember and Typewriter Flow remain future phases.
- The Windows Electron captures compare the same settled manuscript at both title sizes. The refined title puts less visual weight on the heading while the prose origin and width match. The smoke test exercised spelling opt-in and opt-out in both fields, a live count of two and then three words during Writing, and the earlier toolbar, editor and entrance checks.

## Phase 05 · Literary Typography

December 14, 2026. All four treatments remain available under **Appearance**. Manuscript is the initial setting for a new draft. The three original layout studies remain available in Writing Room Review.

| Preset | Title at desktop width | Body | Line height | Maximum column |
| --- | --- | --- | ---: | ---: |
| Manuscript | Cormorant Garamond Medium, 54.78 px | EB Garamond Regular, 22 px | 1.85 | 632 px |
| Philosopher | Literata Medium, 45 px | Literata Regular, 21 px | 1.85 | 690 px |
| Novelist | Crimson Pro Medium, 52 px | Crimson Pro Regular, 23 px | 1.76 | 628 px |
| Letter | Courier Prime Regular, 34 px | Courier Prime Regular, 18 px | 1.95 | 672 px |

### Optical decisions

- Philosopher keeps Literata's automatic optical sizing. Its substantial lowercase and wide letters suit a little more width. The title uses slightly closer spacing than the title in Novelist.
- Novelist keeps Crimson Pro at 23 px. On the long sample, the initial 1.85 spacing made successive lines look disconnected. Bringing the baseline interval from 42.55 to 40.48 px keeps the narrative closer together. The narrower column limits the number of words on a line.
- Manuscript keeps the earlier title reduction. Letter uses the regular weight throughout. All four preserve the author's own paragraph breaks, native kerning and shaping. Titles scale with window width. Right-to-left titles use natural tracking and extra vertical space.
- Bundled the unmodified upright faces and SIL Open Font License 1.1 notices from Google Fonts for [Literata](https://github.com/google/fonts/tree/main/ofl/literata), [Crimson Pro](https://github.com/google/fonts/tree/main/ofl/crimsonpro), [Courier Prime](https://github.com/google/fonts/tree/main/ofl/courierprime) and [Noto Naskh Arabic](https://github.com/google/fonts/tree/main/ofl/notonaskharabic). Vite copies all seven font notices into the build. Noto Naskh Arabic is restricted to Arabic ranges and optically scaled to 108% to balance the script alongside Latin text.

### Manuscript state

- Each in-memory draft carries its preset, text scale (80–150% in 5% steps), Midnight atmosphere, active field, selection endpoints and scroll position. The percentage button resets the body size to 100%. Review samples keep their independent settings across views until the window closes.
- Switching type changes styles on the same native editing surface. A live range measures the selected line before and after reflow. If the writer has scrolled away, a visible text position anchors reading instead. Scroll correction runs only on a typography change and remains subject to the document's scroll limits.
- Fixed a long-document issue where the sticky toolbar's containing block ended after one viewport and keyboard focus could scroll the manuscript back toward the top. The room now extends to the full content height.
- No changes to the entrance, Electron permissions, native caret geometry or manual writing behavior. Storage, additional atmospheres, the Amber Ember and Typewriter Flow remain future work.

### Windows Electron verification

- `npm test` passed strict TypeScript checks, production compilation, Vite bundling and the full desktop test (1 of 1). The suite includes the entrance, Identity Studio, Living Interface, word count, editing and caret diagnostics. An early run missed the continuous-count timing window. It passed on subsequent runs without changing the count logic.
- Compared all four styles using the same English, French and vocalized Arabic passage at 1180 × 860 CSS pixels. Checked Philosopher and Novelist at 480 × 720 and deep in a 17,450-word test draft assembled from repeated multilingual chapters. Nine PNGs were captured from the Electron renderer. These were automated editing sessions and visual inspections, with long-session comfort still open for personal review.
- Chromium reported the intended custom fonts for the actual title, prose and Arabic glyphs. SHA-256 checks matched each of the seven built font files and license notices to its local source.
- Verified pointer changes, keyboard focus return, native insertions, undo and redo, and two independent review sample preferences. A backward selection at UTF-16 offset 46,550 in a 90,991-unit draft retained its direction and text through a preset and size change. The line moved 0.85 CSS px in the final run. The toolbar remained at the top.

Phase 05 awaits review. No permanent style choice has been made.

## Phase 06 · The Writing Atmospheres

December 14, 2026. Midnight remains the starting atmosphere. Use **Appearance → Atmosphere** in the writing room or a review sample. Each miniature shows its own title ink, page and accent. A dot and pressed button state identify the selected atmosphere. The panel scrolls independently in short windows.

### Palette and motion

- The writing room and its review controls share semantic colors in `writing/atmospheres.css`. The manuscript, native caret, selection, panel, icons, tooltip, scrollbars and diagnostic derive from the active draft. The independent identity and motion studios retain their own art direction. The cinematic launch remains Midnight.
- Parchment uses a deeper brown accent (#795629) for small controls. Forest uses cool, muted greens for secondary text and selection. Sepia uses warmer paper ink and a chestnut selection. Midnight keeps the approved prose ink.
- Registered CSS colors transition together over 430 ms on the writing view. Reduced motion disables the transition. Switching between light and dark causes a brief dip in contrast as the ink and page exchange brightness. The contrast figures below describe settled colors at full opacity. Writing and Solitude retain their intentional toolbar dimming.
- Each draft holds a typed atmosphere ID in memory. The same editable nodes stay mounted. No character tracking, cursor replacement, Typewriter Flow or persistence was added.

### Contrast ratios

Relative luminance ratios computed from sRGB tokens. Ember estimates use the 65% fill composited over the page, excluding the soft upward light and antialiased edges.

| Atmosphere | Prose | Title | Secondary on panel | Selected text | Static ember |
| --- | ---: | ---: | ---: | ---: | ---: |
| Midnight | 11.10 | 12.62 | 6.41 | 5.94 | 4.23 |
| Parchment | 8.25 | 8.25 | 5.67 | 7.94 | 3.48 |
| Forest | 11.34 | 11.75 | 6.49 | 6.59 | 4.49 |
| Sepia | 10.51 | 10.91 | 6.20 | 6.31 | 4.45 |

### Windows Electron verification

- Strict TypeScript and production build passed. The initial desktop test timed out at 85 seconds. With progress checkpoints added, the complete built Electron suite passed 1 of 1 in 67.36 seconds with the same timeout. The first timeout remains unexplained.
- Inspected all 16 preset and atmosphere combinations using identical English, French and Arabic text. Body bounds remained identical within each preset. Checked the panel at 360 × 540 CSS pixels, independent sample preferences, immediate reduced-motion changes and the static 5 × 5 px ember on all four pages.
- Rapid switches preserved the native editor, manuscript, backward selection, caret coordinates and scroll offset. Insertion, undo and redo across changes passed. The suite also exercised the entrance, review studios, keyboard focus and native editing. No screen-reader testing was performed.
- Captured 22 Electron screenshots and a GIF from 132 screencast frames. GIF playback timing is approximate. Phase 06 awaits review.

## Phase 07 · The Amber Ember

December 14, 2026. Ready for artistic review. The default study uses 65% nominal opacity, 28% illumination and a 65 ms retargetable transform for short horizontal typing movements. The cube is 5 × 5 CSS pixels with a 1 px radius. Its top sits 4 px above the measured line bottom. The upward wash follows the cube. There is no idle animation.

- **Appearance** offers Amber Ember, Native Caret, illumination and reset. These settings last for this session only. The native caret remains available during composition, forced colors and uncertain placement. Reduced motion disables movement. Noncollapsed selections and focus loss hide the overlay.
- In `npm run review`, open the North Star and **Amber Ember studio**. Click in the title or body. Compare A Translucent (56% opacity, 22% light), B Warmth (63%, 35%) and C Minimal (68%, 4%). The studio has temporary opacity, illumination, offset and timing controls. The diagnostic reports horizontal error and line offset. The three studies remain unselected by default.
- Chromium still owns plain-text editing, clipboard and undo. The overlay lives outside the fields. Event-driven measurements share Phase 04.2 geometry without indexing the full document for each live position. One scheduled frame coalesces updates. Large jumps, navigation and line changes skip interpolation. Manual scrolling is unchanged.

### Windows Electron observations

- Final `npm test` passed strict TypeScript, production bundling and both Windows Electron suites (2/2, 64.37 seconds total). Native clipboard checks ran with restoration. In the same 94,600 UTF-16 unit workload, 40 edits measured 5 ms median and 17 ms p95 from input to the next animation-frame callback. Phase 06 measured 4 ms and 17 ms. These single-run samples do not measure end-to-end input latency or frame rate.

- Compared the visible cube center with the painted native caret by coloring the native stroke in the isolated test window and locating its pixels. Absolute horizontal differences in CSS pixels were 0.656 for an empty field, 0.146 for the title, 0.313 for English, 0.135 for French, 0.031 for Arabic and 0.667 for a blank line. The independent pixel comparison measures horizontal position only. The vertical placement is a design offset from the line box.
- In 36 settled comparisons the horizontal center matched the collapsed DOM range. Those checks cover placement against the API and cannot establish visual affinity. At a soft wrap the adjacent glyphs belonged to different lines. At an English-to-Arabic paragraph ending the range differed from the painted caret by 34.715 CSS pixels. The overlay now defers to native rendering at conflicting glyph edges and detected mixed-direction endings. Both directions were regression tested. Complex bidi runs, fragmented nodes and all platform IMEs are not exhaustively covered.
- Checked all 16 typography and atmosphere combinations, empty lines, title editing, mouse and keyboard navigation, native paste, undo/redo, scroll, resize, focus, selection, forced colors, reduced motion and emulated IME composition. Captured writing, wrapping, navigation and multilingual input using Electron screencast frames. GIFs are cropped and sampled for review. The still comparisons enlarge original pixels for inspection.
- Phase 06 follow-up remains open for the brief contrast dip when switching between light and dark, testing with a screen reader and the earlier unexplained 85-second regression timeout. The new cursor suite runs in a separate isolated Electron session. No Typewriter Flow, automatic scrolling, archive or permanent storage was introduced.

## Phase 07.1 · The Signature Instrument

December 15, 2026 · Artistic review pending. The workspace progress file was empty. The history above was restored from the supplied PHASE-07-BASELINE.md. The master ZIP, its fifteen artworks and future specifications remain intact.

### Review and decisions

- Run `npm run review`, click the North Star and open **Amber Ember studio**. Select D · Signature, Adaptive and any return, then Full preview. Reset restores Classic, 65% core, 28% light, fixed 65 ms and Precision. The production defaults and Appearance controls remain unchanged. No candidate is approved.
- Both references were decoded at source cadence with per-frame brightness sampling (363 and 198 frames). Inspected time samples and consecutive frame grids. The dark scene has a narrow contact and soft widening light. The pale scene opens further and returns rapidly while the page stays still. The study keeps the 5 × 5 CSS px core, a contact shadow and a feathered angular light. Signature starts at 59% core and 29% illumination with 38 px extent. Veil and Fan vary the spread. Parchment retains a dark ochre core with a warmer reflection.
- One cancellable Web Animation at a time. Native editing never awaits it. Placement still uses the collapsed selection, neighboring glyphs and visible line box. A single scheduled frame coalesces invalidations without idle polling. Rapid edits use 0 or 18 ms, regular writing 35 ms and deliberate writing 52 ms. Deletion uses 26 ms or the rapid branch. Fixed timing remains adjustable. Large jumps snap.
- Precision lands directly. Dissolve fades only the light over 105 ms. Literary Return brings the light inward from at most 12 px sideways and 5 px above over 150 ms. Both land the core immediately. Eligible events are nearby forward line changes from typing or Enter. Navigation, blur, scrolling, resizing, composition, uncertain placement, new input and reduced motion cancel or suppress decoration. Native selection, clipboard and undo remain with Chromium.

### Measurements

Windows 10.0.26300, Electron 45.7.0, 1040 × 740 CSS px, DPR 1.5, 60 Hz. Scripted Electron input. The baseline and diagnostic recordings preceded renderer edits.

- 94,600 UTF-16 units, 20 insertions and 20 deletions per run. Input event to next animation-frame callback median was 1 ms in each of three runs per condition. Before p95 values were 15/12/9 ms, updated defaults 16/11/12 ms and Signature Adaptive full preview 13/13/14 ms. One extra combined benchmark and tracing harness stalled before reporting. I closed its isolated test window and repeated the workloads separately. These samples do not establish a speedup.
- Separate traced 33-input runs. Median elapsed ms to first observed horizontal error below 1 CSS px at deliberate / normal / rapid pacing were 0.65 / 0.6 / 0.6 Immediate, 34.95 / 47.9 / 40.2 Fixed and 28.3 / 27.7 / 20.15 Adaptive. Only 3 of 12 rapid Fixed targets reached that threshold before replacement versus 12 of 12 Adaptive and Immediate. Median normal-speed completion callbacks were 71.2 ms Fixed and 51.2 ms Adaptive. Interrupted animations do not count as completions. The 150 ms return light finished around 140 ms relative to input in these samples. Animation clocks and event timestamps differ.
- Chromium trace recorded 367 Display::FrameDisplayed events at 363 distinct timestamps across the three modes over 12.88 s. Median interval 16.735 ms, p95 149.754 ms, max 249.958 ms including stillness and pauses. This measures compositor reports. Physical input-to-display latency and sustained FPS remain unmeasured.
- Reproduced native versus collapsed Range differences of 36.125 and 55 CSS px at opposite mixed-direction endings. At one internal split the difference was only 0.135 px. A single logical offset does not encode which visual edge is active. Native fallback remains in all three cases. Horizontal accuracy alone cannot certify all writing systems, vertical design offsets, IMEs or assistive technology.
- Local recordings in local-recordings/polaris-071 include Review.mp4 (normal, baseline first, all motion modes and atmospheres, wrapping, Enter, deletion, navigation, French, English and Arabic), Diagnostics.mp4, Returns-slow.mp4 (three times slower) and Compare.mp4 (synchronized enlarged returns at one fifth speed). Captured timestamps drive playback. Repeated video frames preserve pauses. The baseline deletion exercise leaves a misspelling corrected in later takes.
- Prior screen-reader, cross-atmosphere transition contrast and historical suite timeout follow-ups remain open. No sound, editor redesign, canvas, scrolling assistance, archive or persistence work.
- Strict TypeScript and production build passed. The expanded cursor suite passed 53 settled DOM comparisons with zero measured horizontal difference. Thirteen independent native-pixel checks were within 0.667 CSS px (Signature 0.135 px). Includes empty fields, title, accented text, emoji boundary, Arabic, a blank line, after-wrap and each type preset. Automated checks also exercise rapid retargeting, all three return modes, navigation, interruption and reduced motion.
- During test development, sequential navigation and returns produced a hidden overlay in the short studio viewport. Return checks now establish the same verified origin for each trial, including reduced motion. This does not certify arbitrary accumulated navigation paths. The separate general desktop test passed on the current renderer with all 16 layouts and clipboard restoration, then reproduced the earlier 85 s timeout during typography on a subsequent run. No timeout threshold was changed. Review-slow.mp4 contains the full review at one third speed.
- Final regression status · Both suites passed individually on the current build. Combined runs were inconsistent. One missed the intermediate two-word count, another lost document focus on Philosopher/Parchment and correctly hid the overlay. The general suite passed in 45.53 s on that run. The last combined run timed out after 85 s at Testing chrome. The intermittent stalls are unresolved. No production behavior was changed to bypass these checks.

## Phase 07.1 · Final stabilization

December 16, 2026. D · Signature, Adaptive and Literary Return are the preferred review combination. All alternatives remain in the studio. The production cursor starts with its existing settings.

- **Frame starvation.** The general suite used renderer animation frames both to wait for UI state and to check its deadlines. In a probe against the built app, hiding the Windows window stopped frame callbacks entirely for the full 1.8-second sample. Disabling background throttling restarted delivery while it was still hidden. This reproduced the mechanism that can leave Chrome and typography waits pending until Node kills the fixture at 85 seconds. The old runs did not record focus and visibility events, so their exact last renderer operations cannot be confirmed.
- **Focus and word-count timing.** A native window can lose document focus while the manuscript element remains active. The Ember should hide in that state. The test fixture now emulates document focus for scripted interactions and explicitly turns off emulation to verify real window hide and restore, native caret fallback and preservation of the manuscript insertion offset. The keyboard Escape and selection checks remain in place. The intermediate word-count assertion now observes two words before inserting the third, while the writing state is still active. This removes the race between the test's fixed per-letter sampling and the renderer's throttled count.
- **Isolated runs.** Each suite launches its own Electron process and uses a fresh profile. A storage marker verifies isolation. The fixture holds one debugger attachment for the session, clears per-check media and viewport overrides, detaches and destroys the window at the end. The runner removes the temporary profile after Electron exits. A 75-second main-process watchdog captures native focus events and closes the window if a renderer wait stalls. The outer 85-second limit is unchanged. The throttling override and topmost window are confined to the fixture.
- **Parchment.** The Veil and Fan use a pale gold upward reflection above the ochre core. The core, contact shadow and Classic candidate retain their previous colors. Adaptive motion and bidirectional caret geometry are unchanged.

### Verification

- Strict TypeScript and the production build passed. Both Windows Electron suites then passed together in three consecutive runs on the same build. Total times were 50.11 s, 50.24 s and 50.20 s. Each run exercised native clipboard copy, cut and paste with clipboard restoration. The post-run check found zero remaining suite profiles and zero Electron processes running the suite fixture.
- Each run passed 54 settled positions against the DOM range and 13 comparisons against Chromium's painted caret. Maximum horizontal error against the painted caret remained 0.667 CSS px. Opposite mixed-direction endings still triggered native fallback and reproduced differences of 36.125 and 55 CSS px between the collapsed range and the painted native caret. Forced colors, reduced motion, composition, keyboard focus, selection, undo and redo passed.
- The general suite's 94,600 UTF-16 unit sample measured 7 ms median and 14 ms p95 from input to the next animation-frame callback in all three runs. These callback samples depend on display scheduling and are not physical input-to-display latency. Rapid Adaptive input and interruption checks passed throughout.
- No combined-suite failure reproduced in this verification set. Platform IME and screen-reader coverage still have the previous limitations. The supplied master package and its 15 artworks were retained. Phase 07.2 remains pending review.
- Recorded normal-speed Windows Electron writing in Midnight and Parchment with Signature, Adaptive and Literary Return. Both clips include a paragraph return with the 150 ms illumination animation observed. The encoder used Electron frame timestamps. The recordings are at local-recordings/polaris-071-stabilization/Signature-midnight.mp4 and local-recordings/polaris-071-stabilization/Signature-parchment.mp4.
- The same recording session ran three additional 94,600-unit samples in Parchment with the preferred combination. Medians were 6/7/7 ms and p95 values were 14/14/15 ms. The earlier Midnight study measured 1 ms medians and 13/13/14 ms p95. Different scene and frame scheduling limit direct comparison. The cursor motion code is the same, and the measurements show that p95 stayed within 2 ms of the previous range.

## Phase 07.2 · Amber Resonance

December 16, 2026. Listening review pending.

### Sound and interaction

- Manuscript uses irregular filtered paper contact. Ivory Key adds a soft mechanical impact through short damped modes. Amber Resonance combines paper grain with a warmer muted wood contact. Each bank includes five variations per action, with character, space, deletion and paragraph sounds. Source durations are 45–63, 24–37, 32–48 and 75–100 ms respectively, depending on the bank and variation.
- The local banks are original Polaris synthesis. They contain no third-party samples, and the review audio uses the same source. The bank origin, license status and reproducible synthesis command are documented in src/renderer/writing/sound/assets/README.md.
- Writing Sound is in Appearance and starts off in the Writing Room. The development-only Amber Resonance Studio uses separate session settings and offers isolated action previews plus the same short sequence at two tempos. Explicit audition plays at the selected volume even with live writing sound off. Setting volume to zero, disabling sound, resetting, or leaving the writing surface stops the active mix.
- A single reusable Web Audio context lazily decodes the three local banks on opt-in or audition. The controller uses three voices at most, a 13 ms minimum interval for live edit sounds, bounded gain, and nonrepeating adjacent variants. Sounds from edits occurring before the buffers are ready are skipped. Audio does not await or modify Ember movement, document editing, or React rendering. The existing renderer security policy and offline runtime are preserved. Web Audio buffering and gain behavior follow the W3C Web Audio Recommendation.
- Native input determines playback. Ordinary character insertion, space, deletion and explicit paragraph breaks have their own samples. Paste, undo, redo, wrap, navigation, selection, scrolling and restored text are silent. The tested Chromium composition sequence plays once on commit and remains silent during composition and cancellation. The existing adaptive cursor and native caret fallbacks remain in place.

### Recordings and measurements

- The normal-speed Windows Electron recordings use the same passage, slow and rapid intervals, paragraph returns and deletion. D · Signature, Adaptive and Literary Return were selected in the review surface. Each recording contains 161 played actions. PCM was captured from the live post-gain Web Audio mix using an isolated fixture, then synchronized with Chromium screencast timestamps. The MediaRecorder path failed to start, so the fixture captured PCM directly. The capture path is separate from the shipped player.
- The three 7.3-second isolated WAV previews use the same event order and default volume. Measured integrated loudness was -51.5 LUFS for Manuscript, -52.2 for Ivory Key and -51.6 for Amber Resonance. The previews are sparse, so these values include silence between actions. PCM writing peaks ranged from -26.3 to -25.5 dBFS. Loudness matching was measured, and the artistic listening decision is still open.
- Normal-speed clips are 23.34 s (Manuscript), 23.30 s (Ivory Key) and 23.37 s (Amber Resonance). The six review files are in local-recordings/polaris-072. Each MP4 was decoded through the end and contains 48 kHz mono audio. Physical playback latency and acoustic output at a speaker were not measured.
- The 94,600 UTF-16 unit workload ran three times per condition with the preferred cursor review combination, 20 insertions and 20 deletions each. Sound off medians were 8/7/7 ms and p95 values 15/14/13 ms. Sound on medians were 7/4/7 ms and p95 values 13/13/14 ms. This is input event to the next animation-frame callback on a warm Windows Electron session. No p95 slowdown appeared in this sample. These values do not measure acoustic latency and cannot establish a speedup.
- The master archive checksum matches the previous phase. All fifteen artworks, both Typelo videos and the future specifications remain in that archive.
- The initial regression found a dropped event in the rapid audition. The controller now releases each voice at the decoded end of its contact rather than holding it for the empty remainder of the bank slot. It also releases expired voices by the audio clock if the end callback is late. A second test exposed Chromium's untrusted DevTools composition-ending event. The controller requires matching text from the preceding trusted composition edit before playing that commit. The targeted follow-up passed the exact nine-action audition, one IME commit sound, silent cancellation and the native clipboard check.
- The review environment allowed PCM and video capture, waveform and loudness inspection, and file decoding. It did not provide direct auditory playback to the agent. Listener comfort, the perceived timbre of the three candidates and speaker/headphone variation remain part of listening review.
- Final strict TypeScript and production build passed. Both Electron suites passed together in 52.17 s with native clipboard restoration. The existing assertions and 85-second outer timeout were retained. During reruns the Appearance hover check missed the button after restoring the room. The fixture now settles the view, clears the previous pointer position and verifies the actual hit target before dispatching hover. Its original color, tooltip and press assertions passed. The cursor suite retained 54 settled comparisons and 13 painted-caret comparisons, with a maximum 0.667 CSS px discrepancy and a 0.135 CSS px Signature discrepancy.
- A later recording retry lost its renderer target. The linked deliverables are the complete successful recordings from the same sound banks and preferred settings, captured before the final voice-release and DevTools IME corrections. Each clip contains all 161 scheduled edits in its passage. The fully updated build passed playback, switching, mute, focus, rapid audition and native IME regression checks.

### December 17 · Final build recordings

The six review files were recaptured from the build with the final voice-release and DevTools IME fixes. All three Windows Electron clips use the same passage and the D Signature, Adaptive and Literary Return review settings. Each contains 161 played editing actions and decoded through the end. The first Amber take had a silent gap. The replacement used a fresh Electron session with the regression fixture's document focus isolation and captured all 161 actions.

| Candidate | Isolated WAV | Writing clip |
| --- | --- | --- |
| Manuscript | [Preview](local-recordings/polaris-072/verified-build/manuscript-preview.wav) | [23.57 seconds](local-recordings/polaris-072/verified-build/manuscript-writing.mp4) |
| Ivory Key | [Preview](local-recordings/polaris-072/verified-build/ivory-preview.wav) | [23.40 seconds](local-recordings/polaris-072/verified-build/ivory-writing.mp4) |
| Amber Resonance | [Preview](local-recordings/polaris-072/verified-amber/amber-preview.wav) | [23.49 seconds](local-recordings/polaris-072/verified-amber/amber-writing.mp4) |

The isolated previews measured -51.8, -52.1 and -51.8 LUFS respectively. The technical regression and benchmark results above cover the existing implementation. Direct auditory evaluation and physical playback latency remain open.

## Phase 07.3 · The Quiet Instrument

December 18, 2026. Artistic review pending.

- Appearance now has Typography, Atmosphere, Instrument and Sound tabs. A fixed-height, independently scrollable panel sits at the same toolbar anchor. Each tab has one associated panel and the selected tab is the tab stop. Left, Right, Home and End select immediately. Keyboard opening focuses the selected tab. Escape restores the editor and its selection, or returns to the tool when there is no active manuscript field.
- Reused the toolbar, editor, preferences and cursor/audio engines. CSS transitions retarget from the displayed position. The section indicator takes 210 ms and the selected content enters over 185 ms from 6 px away. Hover, press and release use 135, 90 and 145 ms. The 245 ms open and 185 ms close use distinct curves, and dismissal removes interactivity immediately. Toolbar restoration is 360 ms. Presence, Writing and Solitude animate the chrome while the manuscript keeps its own layout and native state. Reduced motion cancels running interface transitions.
- The previous palette interpolated manuscript ink and paper through the same middle range. Paper, ink, selection and caret colors now update in one style change. Only a faint toolbar accent takes the gradual 360 ms change. The accent is decorative and does not intercept input. The engraved entrance was inspected in the desktop capture and its existing playback was retained.
- The [before](local-recordings/polaris-073/before/motion-writing.mp4) and [after](local-recordings/polaris-073/after/motion-writing.mp4) Windows Electron clips are 11.95 and 11.80 seconds. Both use the same passage and contain 32 played editing actions in the PCM capture. The after clip shows opening and dismissing Appearance, fast tab changes, typography, light and dark palettes, Solitude and live writing with Signature, Adaptive, Literary Return and Amber Resonance. The clips decoded through the end. I inspected frames for the panel, manuscript and entrance. Direct acoustic audition, physical display/audio latency and screen-reader behavior were not verified.
- The 94,600 UTF-16-unit capture benchmark sampled 40 edits per run. The first sound-enabled baseline was 8 ms median and 15 ms p95, and the after run was 4 ms median and 11 ms p95. Two extra baseline repetitions after recording returned 7/64 ms and 697/962 ms. That variance limits direct comparison, so these input-event-to-animation-frame callbacks are not evidence of a speedup or physical input latency. The supplied master archive checksum matched Phase 07.2.

### Acceptance results

- Strict TypeScript and the production build passed with `npm test`. The two complete Electron suites passed on the final renderer in separate invocations. The general suite took 51.37 s and the Ember and sound suite took 14.60 s. The 85-second outer timeout and previous assertions were preserved.
- The general suite sampled 276 frames across all 12 directed atmosphere changes. Minimum contrast was 8.25:1 for prose, 8.25:1 for titles and 5.67:1 for inactive tab labels. It also passed rapid tab changes, open and dismissal, keyboard focus and selection restoration, reduced motion, narrow windows, all 16 typography/atmosphere combinations, and long-document undo/redo. Its 94,600-unit run measured 8 ms median and 13 ms p95. The Ember suite retained 54 checked positions, with 0.667 CSS px maximum difference against 13 painted Chromium caret samples. Forced colors, bidi fallback, IME, and both sound states passed.
- The checks exposed an active transition that needed to be canceled when reduced motion was enabled. A native window also kept reporting 1106 CSS px after losing focus during a resize test. The fixture now restores native focus before the resize, verifies the original 480 CSS-pixel ceiling, and targets Appearance by name in its tab checks. One earlier combined run lost its renderer target at the existing watchdog limit. The final separate runs completed successfully without another timeout.
- The video was captured before the tab labels received their final accessible casing. The displayed labels already used that casing, and the visual motion and audio match the review take.

## Phase 08 · Saving and the Archive

December 18, 2026. Review pending.

### Behavior

- Polaris saves 800 ms after the last change, and at least every 3 seconds during continuous writing. Closing the window writes the final words first. Ctrl+S and **Save now** save at once. A page that has never held words creates no file.
- The last manuscript reopens with its title, text, typography, atmosphere, selection and scroll position. Spelling marks, cursor and writing sound settings are remembered too. New manuscripts use the latest typography and atmosphere.
- **Archive** lists manuscripts by last change, opens them, starts a new one and moves one to the Recycle Bin after a confirmation. **Save** shows the save status and exports plain text.
- A failed save puts an amber dot on Save, retries every 5 seconds and warns before closing. Switching manuscripts waits until the current one is stored.
- Review samples stay temporary. The Ember studio choices are not remembered, and the production cursor defaults are unchanged.

### Storage

- One JSON file per manuscript in `Manuscripts`, with `polaris-preferences.json` beside it, under Electron's user data folder (`%APPDATA%\Polaris`). Plain files were chosen over SQLite because they need no dependency and stay readable without Polaris.
- Each save writes and flushes a temporary file, then replaces the previous version. Overlapping saves are ordered so the newest wins, and deletion cancels a save in flight. Files that cannot be read are left untouched and reported in the Archive.
- One Polaris window can run at a time, so two windows cannot overwrite the same manuscript.
- Files are not encrypted, and there is no version history or automatic backup.

### Verification

- `npm test` passed 11 of 11: five storage checks, the saving run with its three phases, and both earlier desktop suites. The one changed assertion expected Archive and Save to say "unavailable".
- The saving run launched the built app three times on one profile. It covered closing straight after typing, killing the process during continuous typing, creating, switching, deleting and exporting manuscripts, and a simulated write failure with the closing warning and automatic recovery. The save dialog, warning dialog and Recycle Bin call were replaced by stand-ins.
- The long-document sample measured 7 ms median and 14 ms p95 from input to the next animation frame.
- Not tested: Windows shutting down with Polaris open, the real Recycle Bin and dialogs, screen readers, and an archive with hundreds of manuscripts.

## Phase 07.4 · The Literary Room

December 18, 2026. Artistic review pending. Built after Phase 08, on the same renderer. The production values are unchanged.

### Judgment and values

Judged in Electron on flat Midnight at 1106 × 715 CSS px and 150% display scale, using one reflective and one dialogue passage for both profiles.

| Profile | Clearest problem | Variable | Original | Refined |
| --- | --- | --- | --- | --- |
| Philosopher | The title sat closer to the opening sentence (25.8 px) than paragraphs sit to each other (one 38.85 px blank line). | Title-to-body spacing | `clamp(23px, 3.6vh, 38px)`, 25.8 px here | `clamp(36px, 6vh, 56px)`, 42.9 px here |
| Novelist | Crimson Pro's small lowercase left lines about 4 x-heights apart. The long paragraph loosened and short dialogue lines drifted apart. | Line height | 1.76 (40.48 px) | 1.62 (37.26 px, about 3.7 x-heights) |

- Philosopher keeps 21 px, 1.85 and 690 px, averaging about 69 characters per full line. Novelist keeps 23 px, 628 px and its title spacing, averaging about 67. Line breaks are the same before and after.
- Dialogue paragraphs separated by a blank line are distinct in both profiles, so paragraph spacing was not changed. The tighter Novelist line also brings those paragraphs closer, from 80.96 to 74.52 px between baselines.

### Review

- Run `npm run review`, click the North Star and open **Reading comparison**. Choose Reflection or Dialogue, pick Philosopher or Novelist in Appearance, then switch Original / Refined. The line being read stays in place. The choice applies only to these two passages and is not stored.
- Matched images: `Polaris - Start Here/Review Files/03 - Philosopher Original and Refined.png` and `04 - Novelist Original and Refined.png`.

### Verification

- Strict TypeScript and the production build passed, then all 12 tests, including both existing Electron suites. Long-document input measured 7 ms median and 14 ms p95 to the next animation frame.
- A new Electron check places the caret mid-paragraph, changes profile with pointer input, dismisses Appearance and keeps typing. Editor focus, caret offset, undo and a backward selection were preserved. The caret line moved less than 2 px. The Ember stayed within 1 px of its expected position on Midnight, Parchment and at 480 px wide.
- French accents and vocalized Arabic were inspected in the refined profiles on narrow Parchment without clipping. Measured ink height was at most 30.3 px in Novelist's 37.26 px line.
- The first version of the review controls wrapped the header onto another row at 960 px and hid the Ember in the existing cursor suite. The controls moved to their own row, shown only while comparing. No existing assertion was changed.

### Limits

- Italics could not be reviewed. The manuscript is plain text and only upright faces are bundled.
- Paragraphs separated by a single Enter have no extra space in any profile. Plain text gives them no separate paragraph box to space.
- X-height figures are rounded to whole pixels. Judgments come from still images at one display scale, not from a long reading session.

## Phase 07.5a · The Living Canvas, Autumn Reverie

Built on December 18, 2026 as a review study. It awaits artistic review. The normal writing room has no artwork.

### Rendering

- Two Canvas 2D layers sit behind the manuscript. A still layer holds paper grain, mountains, maple and seal, and is redrawn only when the window, column or atmosphere changes. A second layer covers only the left margin and holds the loose leaves. WebGL was not needed.
- `scripts/prepare-autumn-maple.py` lifts paint from a copy of the supplied painting into transparent layers, with a separate dusk recoloring. The original file is only read. The layers total about 1.2 MB and come entirely from the painting, including all nine leaves the artist painted in the air.
- Leaf motion runs in fixed 1/120 s steps from frame timestamps. One slow shared wind, tilt-dependent air resistance, damped rotation and soft margins shape each fall. With nothing moving, only a 400 ms timer remains in Living and nothing in Still.

### Artistic decisions

- The maple stands lower left and the mountains enter from the right. Mist with an irregular edge closes both before the manuscript, with at least 22 px left clear. The landscape is placed from the window, so changing typography moves only the mist.
- Loose leaves hang from painted leaf tips, so nothing is missing from the tree when one leaves. Most fall in front. Two start near the far edge of the canopy and pass behind the trunk.
- Writing quiets the tree. The wait for a leaf resumes about four seconds after the last word and is never owed at once. The measured first leaf came 10.4 s after writing stopped.
- Midnight keeps burgundy, copper and charcoal, without global darkening. Forest and Sepia have no scene yet.

### Review

- Run `npm run review`, click the North Star and open **Living canvas**. Choose Off, Still or Living. Pause motion and Release a leaf are for review only, and nothing is stored.
- `Polaris - Start Here/Autumn Reverie Review/`: `1 - Parchment.png`, `2 - Midnight.png` and `3 - Recording.mp4` (71 s: composition, typing, thinking pause, full descent, then Still, Living and Off). After artistic approval, the intended direction is an optional environment under Appearance, Off by default. The clip is the real window at normal speed, without sound. The random wait before a first leaf was counted as already served, and the leaf was drawn from those in front. The thinking pause was not shortened.

### Verification

- Strict TypeScript, the production build and all 13 tests passed. In 800 simulated falls the descent took 11 to 22 s, median 16 s, with a median drift of 24 px and 55 to 61 px at the 90th percentile.
- The new Electron check found no painted pixels under the manuscript on Parchment at 1600, 1106, 900 and 560 px, on Midnight and in all four typography profiles. Text layout, editor focus, undo and Ember alignment were unchanged.
- Hiding the window, Pause and Solitude each held the same leaf and continued it without a jump. Scrolling, rapid mode switching, reduced motion and forced colors also passed.
- With 94,600 units, input to the next frame measured 6 to 7 ms median with the artwork off and 1 to 8 ms with a leaf falling, across four runs. The 95th percentile was 13 to 15 ms in both cases. The low medians come from where a key lands between frames, not from faster typing. Drawing one frame took 0.3 ms median and 0.6 ms p95 at 60 Hz.
- Two test fixtures could start before the page had mounted. They now wait for the manuscript. No assertion was relaxed.

### Limits

- The painting's rights are unverified. Its derived layers are bundled in every build, so clear or remove them before distributing Polaris.
- If another window covers Polaris without hiding it, Windows can slow its frames and a falling leaf slows with them.
- Windows narrower than roughly 900 px show no tree. Higher refresh rates, battery use and long writing sessions were not measured.

## Phase 07.5b · Autumn Reverie, artistic and motion refinement

Built on December 18, 2026. It stays in review mode and awaits final artistic approval.

### Why leaves went unnoticed

- Most hung from the lowest branches and fell only about 140 px, red against red or across the trunk, and faded over the open paper where they would have shown best. The earliest automatic leaf came about 10 s into a pause and often much later.

### Changes

- **Tree edge.** `silhouette.ts` prunes the tree leaf by leaf to the margin it has, using a guide prepared from the painting (`tree-reach.webp`). A leaf is whole or absent, and is kept only with the branch that carries it. Selected branches reach farther. Where foliage had to stop, the painting's own loose leaves finish the outline. Only the ground thins gradually.
- **Leaves.** Release points are found on the pruned tree, and the longest falls over bare paper are favored. Leaves gather speed gently, drift unevenly, turn edge-on and differ slightly in size, tone and nearness. They keep their full strength until the last few pixels before the manuscript. At their widest they measure about 12 to 25 px at 1106 px and 16 to 31 px at 1600 px. That is above the 9 to 18 px guide, kept so a loose leaf matches the painted ones beside it.
- **Response.** No leaf lets go while the writer types. From 5 s of quiet the chance rises: the first leaf of a pause comes at a median of about 10 s (10th to 90th percentile 7 to 15 s, modelled from the release rule). Later leaves keep a 14 s cooldown and then average one every 26 s. A falling leaf is never reset by typing.
- **Mist.** The mountains are split into two still distances. Faint mist thins each one, wandering over roughly a minute and a half and redrawn four times a second.
- **Paper.** Fiber behind the text was compared with the flat page and rejected, since it read as creases between the lines. It stays in the side margins.

### Verification

- Types, build and all 13 tests passed on the final code. Two earlier full runs each had one failure, in a different suite, when the test window lost focus or was slowed by outside activity. Each passed when repeated without a code change.
- The protected-space check found a faint rim of painted leaf 2 px inside the manuscript's breathing space. It is now cut at the limit, and the check also covers the mist layers.
- Simulated falls took 10 to 21 s, with medians of 13 to 15 s. Frames held 16.7 ms median and 17.2 ms p95 at 60 Hz, with 0.2 ms of drawing.
- Compared with 07.5a in alternating runs: a falling leaf costs the same (about 50 to 57% of one processor core in the graphics process, for both versions). Rest rises from about 3% to 4% because of the mist, and memory by about 40 MB. Typing in 94,600 units was as quick with the artwork as without.

### Review

- `Autumn Reverie Review/4 - Refined Recording.mp4` (42 s, normal speed, no sound) and `5 - Refined Midnight.png`. In the clip the leaf released by itself 7 s after the last word. The cooldown was counted as served and only leaves in front were allowed.

### Limits

- The 07.5a limits still apply, including artwork rights, narrow windows, high refresh rates and battery use. If Windows slows a covered or minimized window, a falling leaf slows with it and then continues without a jump.

**Approved.** On December 19, 2026 Autumn Reverie received final artistic approval. Its composition and animation at commit 2bec521 are the artistic baseline for Living Canvas. It stays private and review-only until distribution rights are cleared. Battery use and displays above 60 Hz are still untested.

## Phase 07.5c · The Poetry of Water, Valley of Water

Built on December 19, 2026 from `14-valley-of-water` (`IMG_4990(1).jpeg`). It is review-only and awaits artistic review.

### Scene

- The painting's left and right thirds stand in the two margins, with the manuscript over its middle. Both painted waterfalls and both ends of the lake are visible. Edges dissolve along the paint: light reaches farthest and shadow sinks into the page first.
- Midnight keeps the painting's dark tones. Parchment shows it as a pale umber wash. Forest and Sepia have no scene yet.
- **Waterfalls.** Each was traced by hand and separated from the rock behind it. Only its own painted light brightens and thins, traveling downward and gathering speed. Gaps the painter left stay empty.
- **Lake.** Each water pixel looks at the painted reflection through slow ripples that crowd together toward the far shore. Trees, stones and banks are masked out.
- **Mist.** Very faint cloud drifts between the distant ridges, redrawn four times a second.
- The water quiets while the writer types, but never stops. Pause, Solitude, reduced motion and a hidden window hold it exactly.
- Plain Canvas 2D was enough, at about 30 drawings a second. No shader was added.

### Structure

- `PaintedScene.ts` now holds the lifecycle both scenes share. Autumn Reverie's drawing and motion code was not changed: against the approved Midnight screenshot, the tree and manuscript areas are identical and the mountains differ by at most 2 levels of 255, from drifting mist.
- `npm run review`, the North Star, then **Living canvas** now offers both paintings. Nothing is stored, and production defaults are unchanged.

### Verification

- All 14 tests passed. In the single full run, two suites that measure exact window geometry failed because the test window had been moved off the display. With that placement limited to the canvas suites, both passed when rerun.
- A new suite compares every pixel: in 0.9 s, waterfalls and lake changed and no pixel outside them did. The scene stayed clear of the manuscript at 1600, 1106, 900 and 560 px, and while scrolling.
- Typing in 94,600 units measured 5 ms median and 12 to 13 ms p95, the same as without artwork. One drawing took 1.4 ms median at 1106 px, 2.6 ms at 1280 px and 4.7 ms at 1600 px, on a display scaled to 150%.
- Visible water uses about 23% of one processor core (10% page, 13% graphics). Hidden or paused, it draws nothing.
- Test windows now ignore the real mouse, after clicks from someone using the computer changed a scene during a check.

### Review

- `Polaris - Start Here/Valley of Water Review/`: `1 - Midnight.png` and `2 - Recording.mp4` (29 s, normal speed, no sound: composition, writing with Ember, a pause, writing again).

### Limits

- The source is 1080 x 868 px, so it looks soft on large or high-density windows.
- At the default window size only the near end of the lake fits the left margin. Below about 900 px there is no scene.
- The water runs all the time it is visible, so its battery cost matters more than Autumn's and is not yet measured. Neither are displays above 60 Hz.
- The painting's rights are unverified. Its derived layers are bundled in every build, so clear or remove them before distributing Polaris.

**Approved.** On December 19, 2026 Valley of Water received artistic approval at commit 13c02fb. Like Autumn Reverie, it stays private and review-only.

## Phase 07.5d · Silent Winter

Built on December 19, 2026 from `07-silent-winter` (`IMG_4983(1).jpeg`). It is review-only and awaits artistic review.

### Scene

- The snow-laden fir and bare trees stand in the left margin, the fence and old trees in the right. The manuscript covers the painting's empty path.
- Shadows and snow lean toward muted blue and silver. The painter's ivory sky stays warm. Midnight is the principal version; Parchment becomes a pale silver wash.
- **Snow at three depths.** Distant flakes are small, slow and faint, and pass behind the nearer trunks, the fir and the fence. Middle flakes hesitate and drift sideways. Near flakes are few, larger and blurred.
- Every flake has its own size, speed, uneven shape and air, and is replaced by a new one when it lands. Nothing loops.
- Snow quiets while the writer types, but never stops. Still and reduced motion show the painting without snow. Pause, Solitude and a hidden window hold every flake.
- No mist was added. This painting has no distant mountains, and the snow already gives depth.

### Structure

- `WinterScene.ts` extends the shared `PaintedScene.ts`. The two approved scenes were not changed. Layers come from `scripts/prepare-silent-winter.py`.
- `npm run review`, the North Star, then **Living canvas** now offers three paintings. Production defaults are unchanged.

### Verification

- All 15 tests passed. In the single full run the new winter suite failed on a mistake in its own check; corrected, it passed when rerun alone. The other 14 passed the first time.
- The painting's pixels did not change while snow fell. The scene stayed clear of the manuscript at 1600, 1106, 900 and 560 px, and while scrolling.
- Typing in 94,600 units measured 5 ms median without the scene and 6 ms with it, p95 13 and 11 ms. One drawing took about 1 ms, 29 times a second.
- Visible snow uses about 33% of one processor core (13% page, 20% graphics), against 23% for Valley of Water. Hidden or paused, it draws nothing.

### Review

- `Polaris - Start Here/Silent Winter Review/`: `1 - Midnight.png` and `2 - Recording.mp4` (27 s, normal speed, no sound).

### Limits

- The source is 920 x 921 px, so it looks soft in large windows. Below about 900 px there is no scene.
- Battery use and displays above 60 Hz are still untested for all three scenes.
- The painting's rights are unverified. Its derived layers are bundled in every build, so clear or remove them before distributing Polaris.

**Approved.** On December 19, 2026 Silent Winter received artistic approval at commit d915e9a. Like the first two scenes, it stays private and review-only.

## Phase 07.5e · Eternal Night

Built on December 19, 2026 from `06-eternal-night` (`IMG_4982(1).jpeg`). It is review-only and awaits artistic review.

### Scene

- The ruined abbey stands in the left margin. The right margin opens on the moon, the lake and the sailing boat, which would otherwise lie beneath the words. Wider windows also show the castle.
- Shadows settle into midnight blue. The painter's moonlight stays a muted gold, and the moon is the one clear light. Parchment becomes a pale blue-gray wash without stars.
- **Clouds.** The painted cloud leans and gathers over minutes, with a slow change of light for depth. Neighboring strokes move together, so the brushwork holds.
- **Stars.** The painting has none. A few small dabs were added in its open sky, away from the moon. Each brightens and dims on its own over many seconds and never goes out.
- **Water.** Reflections slip sideways along their own row in the lake and the dark pool below it.
- The moon, ruin, trees, boat, island and figures never move. The night quiets while the writer types, but never stops.

### Structure

- `NightScene.ts` extends the shared `PaintedScene.ts`. The three approved scenes were not changed. Layers come from `scripts/prepare-eternal-night.py`.
- Sky, lake and pools take turns being drawn, which halved the work of each drawing.
- With a fourth painting in the review toolbar, hiding **Release a leaf** moved the page by 22 px. The button now stays in place and is disabled for scenes without leaves.

### Verification

- All 16 tests have passed, but not in one run. Five failed in the single full run and passed when rerun:
  - Valley, Winter and Night failed on the 22 px toolbar shift, now fixed. Night then needed one expectation in its new test corrected, about how many stars fit a short window.
  - The opening animation and Ember checks each failed once and passed on the rerun. The cause was not found.
- In 2.5 s, only sky and water pixels changed; none elsewhere did. The scene stayed clear of the manuscript at 1600, 1106, 900 and 560 px, and while scrolling.
- Typing in 94,600 units measured 6 ms median without the scene and 5 ms with it, p95 13 and 11 ms.
- One drawing took about 6 ms median and 9 ms p95 at 1280 px on a display scaled to 150%, 30 times a second. Valley of Water took 2.6 ms.
- Visible, it uses about 31% of one processor core (15% page, 16% graphics). Hidden or paused, it draws nothing.

### Review

- `Polaris - Start Here/Eternal Night Review/`: `1 - Midnight.png` and `2 - Recording.mp4` (28 s, normal speed, no sound).

### Limits

- The source is 1000 x 750 px, so it looks soft in large windows. Below about 900 px there is no scene.
- In short windows the top fade hides most of the sky, so only one or two stars show.
- Battery use and displays above 60 Hz are still untested for all four scenes.
- The painting's rights are unverified. Its derived layers are bundled in every build, so clear or remove them before distributing Polaris.

### Motion correction (December 19, 2026)

The composition is accepted. The first movement was not: it made the whole environment seem to move. This section replaces the Clouds, Stars, Water, drawing and cost notes above.

- **Cause.** The whole sky was bent by up to 18 px and its brightness varied, and the entire lake and dark pool were slid sideways.
- **Now.** The painting is drawn once for each size and never again. Everything that moves is on a separate layer above it, cut by soft masks:
  - Thin cloud crosses only the open upper sky, passing behind the abbey and leaves and clear of the moon and horizon. Two ribbons at different speeds, each taking over ten minutes to repeat.
  - Stars vary less than before, each on its own.
  - Short strokes of light wake and fade in place on the lake, mostly along the moon's reflection, and on its small reflection in the pool. Nothing travels.
- **Checked.** Over about 24 s at 1600 px, the moon, abbey window, boat, horizon, castle, ground and manuscript did not change by a single level. Around the abbey, island, oak and shore bushes, the changed pixels were mapped and lie in open sky or water.
- The Eternal Night suite now requires the painting to stay pixel-identical and the moving layer to leave its landmarks untouched. It passed. The other suites were not rerun, because only this scene changed.
- Typing is unaffected (6 ms median with and without). Visible, the scene still uses about 31% of one processor core (14% page, 17% graphics).
- `1 - Midnight.png` and `2 - Recording.mp4` (27 s) in the review folder show the corrected version. Its movement awaits approval.

### Second motion correction (December 19, 2026)

The environment still seemed to move after the first correction. That check had compared the app's own frames at rest, not the recording and not the app while writing.

- **The recording was faulty.** Its compression made the whole picture pulse slightly from time to time, abbey, rocks and trees included. Recorded again at higher quality, the average change in those still areas fell from 0.05-0.16 to 0.005 levels of 255.
- **The scene was also too busy.** Glints covered the whole lake and dimmed while writing, and cloud crossed the sky too quickly.
  - Light now touches only the narrow path of the moon's reflection, is fainter and slower, and no longer dims while writing. The rest of the lake and the dark pool are still.
  - Clouds are softer, fainter and a third of their former speed.
- **Measured in the default window.** The painted area changing by more than 3 levels in about 2 s fell from 4.3% to 0.8% at rest, and from 2.1% to 0.3% while writing.
- **In use.** While typing, adding lines, scrolling, moving the pointer and opening Appearance, the painting's position and size did not change. Changing typography or window size does lay it out again.
- The Eternal Night suite passed. The other suites were not rerun, because only this scene changed. It now uses about 27% of one processor core.
- Whether this resolves the impression of movement is for the user to judge. The review folder holds the new still and recording.

## Phase 07.5f: The Forgotten City (December 19, 2026)

The fifth Living Canvas study. Review-only, and awaiting artistic approval.

### Scene

- **Painting.** `03-london-nocturne`, the moonlit Thames at Westminster. No original carries the title "The Forgotten City"; this was the strongest architectural painting of the collection. It shows a historic city with people in it, not a ruined one.
- **Composition.** The moon, bridge and river stand in the left margin, the clock tower, lamps and embankment in the right. Its strong green is quieted toward bronze in Midnight. Parchment is a pale ink wash.
- **Still.** The painting is drawn once for each size and never redrawn. Towers, bridge, boats, people and moon do not move.
- **Living.** Light wakes on a narrow path below the moon and in the painted lamp reflections. The lamps and the lit clock vary slightly, each on its own. Very faint mist drifts in the low sky, behind the buildings.

### Structure

- Eternal Night's class became the shared `StillScene.ts`. `NightScene.ts` and `CityScene.ts` now hold only their own settings. Eternal Night's painting was identical before and after, compared by fingerprint in the default window.
- Layers come from `scripts/prepare-forgotten-city.py`. The mist reuses Eternal Night's cloud ribbon.

### Verification

- The new test and Eternal Night's test passed: no painting pixel changed, nothing moving touched the landmarks, and the manuscript, typing, Pause, Solitude, hidden window and reduced motion held.
- In the default window, 1.4% of the painted area changed by more than 3 levels in about 2 s at rest, and 0.5% while writing.
- In the recording, the still areas checked on the embankment side changed by about 0.005 levels of 255 on average.
- At 94,600 units, typing measured 6 ms median without the scene and 5 ms with it, p95 12 and 13 ms. One drawing took 3 ms median, about 15 times a second.
- Autumn Reverie's test also passed, before the last refinements to this scene. Valley of Water, Silent Winter and the other suites were not rerun; their scene code was not changed.

### Review

- `Polaris - Start Here/The Forgotten City Review/`: `1 - Midnight.png` and `2 - Recording.mp4` (normal speed, no sound).

### Limits

- The source is 1199 x 712 px, so it looks soft in large windows. Below about 900 px there is no scene.
- In the default window the figures nearest the page are partly dissolved.
- The painting's rights are unverified. Its derived layers are bundled in every build, so clear or remove them before distributing Polaris.

## Living Canvas · Phase closed (December 19, 2026)

The five environments are considered satisfactory for now. Further paintings and refinements are deferred. At the user's request they can now be used in everyday writing: **Appearance > Atmosphere** lists them, with **No painting** as the default and a switch for movement. The choice is remembered. Nothing loads until a painting is chosen. The artwork remains unverified, so it must not be distributed. Copies without it hide these controls.

A cleaned copy of the project is on GitHub. `scripts/prepare-public.sh` makes it: the artwork, everything made from it and personal details are removed from every commit. Never push this repository itself.

## Phase 08.1 · Typewriter Flow (December 19, 2026)

Optional, under **Appearance > Instrument**. Off by default and remembered.

### Behavior

- The line being written rests a little above the middle. The page follows only when that line leaves a small zone, usually once for each new line and never for letters within a line.
- The page glides for about half a second without overshooting. Faster writing extends the same glide instead of restarting it.
- The wheel, a touch or a click stops it at once. Dragging the scrollbar does too. It resumes with the next edit.
- Arrow and page keys move the page only when the caret nears an edge. Selections and unfinished input-method text never move it.
- After a window resize the line returns to its place at once. With reduced motion there is no glide.
- `useTypewriterFlow.ts` only scrolls. It never changes the text, selection or layout. The only layout change is extra room below the last line.
- The Ember travels with the page. Its own small movement is no longer cancelled by a glide.

### Verification

- All 18 tests passed in one run, including a new one for this phase. It covers wrapping, paragraphs, manual scrolling during a glide, arrow keys, selection, undo and redo, a long paste, Arabic, Japanese composition, resizing, panels, reduced motion and a restart.
- Largest step of a glide at 60 Hz: 2.7 px. The Ember did not move relative to its line.
- At 94,592 units, typing measured 7.8 ms median and 14.6 ms p95.
- The main desktop test has sometimes failed while leaving Solitude. It did so before this phase too and passed when rerun. The cause is unknown.
- Not tested: a real touch screen and displays above 60 Hz. Scrollbar dragging was checked in Phase 08.2.

`Polaris - Start Here/Typewriter Flow Review/Demonstration.mp4` (32 s, normal speed, no sound) shows wrapping, a new paragraph, scrolling back by hand and writing again.

## Phase 08.2 · Reliable saving and a complete Archive (December 19, 2026)

### Already worked, kept as it was

Automatic saving, Ctrl+S, atomic writes, saving on close, text recovery after a crash, the failed-save warning with automatic retry, damaged files left untouched, typography and atmosphere per manuscript, creating and opening manuscripts, and text export.

### Corrected

- After a restart the caret did not return to its place, because the page cannot take focus during the entrance. It now returns when the entrance ends.
- The caret position was stored only on closing or leaving the page. It now goes with every save, so it survives a crash too.
- Deleting the open manuscript could lose words typed since the last save. They are now stored first.
- The painting was one setting for all writing. Each manuscript now keeps its own. Older files take the last painting chosen until they are opened and saved.
- Ctrl+S gave no visible answer. A small "Saved" now appears under the Save icon for 1.8 seconds and moves nothing. Pressing the Save icon also saves.

### Added to the Archive

- Search through titles and full texts. Capitals, accents and Arabic vowel marks do not matter.
- Sorting by last change or creation. The choice is remembered.
- Renaming, for open and closed manuscripts.
- **Recently deleted**. Deleting moves the file to `Manuscripts\Deleted`, where it can be restored whole. Only from there can it go to the Windows Recycle Bin. Nothing empties it automatically.
- Markdown export. The title becomes a heading and single line breaks are kept. Markdown symbols in the text are not escaped.
- Another manuscript fades in over 240 ms, or appears at once with reduced motion.

### Verification

- All 20 tests passed in one run, two of them new.
- With Typewriter Flow on: a real Ctrl+V through the Windows clipboard, and dragging the scrollbar during a glide. The page stays where it is dragged until the next word. Both use simulated input.
- Set `POLARIS_NATIVE_CLIPBOARD=1` to include the clipboard check. It restores the previous clipboard.

### Before Windows packaging

- Choose a packager and add an app icon, installer and version. None exist yet.
- Decide whether to sign the app. Unsigned installers trigger a Windows warning.
- Decide whether the review tools ship. Packaged builds already start without them.
- Keep the paintings out of any shared build until their rights are cleared, and choose a license.
- There is no history of earlier versions of a manuscript and no automatic backup.

## Polaris 1.0 · Windows installer (December 19, 2026)

`npm run package` makes `release/Polaris-Setup-1.0.0.exe` (126 MB, x64) with electron-builder. `release/` is not in Git.

- It installs for the current Windows user by default, with a Start Menu shortcut. The last page offers a desktop shortcut, unticked.
- The icon is the engraved North Star: the application drawing, and the toolbar drawing at 40 px and below.
- The installed app opens on the entrance and the Writing Room. The review studios cannot be opened in it.
- Writings and preferences stay in `%APPDATA%\Polaris`, apart from the program. Development builds use the same folder, so nothing had to move. Installing again and uninstalling leave it alone.
- **Archive > Back up all writings** copies every manuscript, Recently deleted and the preferences into a dated folder, with a note on how to bring them back.
- Chromium's proxy search at startup is off, so the app makes no network request.
- This installer contains the five paintings. It is for personal use and must not be shared. One built from the public repository has no paintings.

### Verification

- All 21 tests passed in one run on the final code.
- The final installer was run through its pages, and the app used with a separate profile, no Node on the path and name lookups blocked: entrance, writing, painting, Typewriter Flow, reopening, the Archive, installing again over a running copy just after typing, and uninstalling. No words were lost, and a network log of the first session showed no requests.

### Remaining limits

- The installer is not signed. Windows SmartScreen may warn about it.
- There are no automatic updates or automatic backups, and no earlier versions of a manuscript. Restoring a backup means copying files by hand.
- Tested on one Windows 11 computer.
- Sharing Polaris needs cleared rights for the paintings, or a build without them, and a license.

## Polaris 1.1 · The typewriter, the room and the opening (December 20, 2026)

### The typewriter cursor

- Optional, under Appearance > Instrument. A carriage rides a rail under the line being written. Choosing it also switches on Typewriter Flow.
- A hammer strikes for each letter, the rollers turn as far as they travel, the body leans with its speed, and the return lever flips on a new line. The margin stop ahead lights up within 74 px of the end, on the left for right-to-left pages.
- Its lamp brightens with writing and dims after a pause. With reduced motion, the mechanism stays still.

### The writing room

- A warm pool of light and a darker edge settle around the page while writing. They are hidden beside a painting.
- Soft focus rests the lines above the current one while writing and restores them on a pause. On by default, and it can be switched off.
- Controls were redrawn, and a new atmosphere spreads from the chosen swatch as a circle of light.

### The opening

- A lamp warms, the North Star turns into place, and the name is set letter by letter along a rail. The star then travels to its place in the toolbar while the page is uncovered. It lasts 2.2, 2.9 or 3.6 seconds and can be skipped.

### Sound

- Added Hush, a calm synthesized set, now the default choice. Writing Sound still starts off. Follow my pace makes it softer and deeper as writing speeds up.
- Up to six sounds may overlap. The earlier limit of three could drop a keystroke in a fast run.

### Verification

- All 22 tests passed on the final code, with none skipped.
- Lowest contrast under the carriage at full light, with Soft focus on: Midnight 4.87:1, Parchment 6.06:1, Forest 4.78:1, Sepia 5.11:1.
- At 92,080 units, the second frame after a keystroke arrived after 24.2 ms (median) and 31.3 ms (p95) with the typewriter cursor.
- The opening ran at a median of 16.7 ms per frame. On one cold launch, four frames were slower than 40 ms, the longest 102 ms as it began.
- The 1.1.0 installer passed the isolated check: install, write offline, reopen, reinstall over a running copy, and uninstall with every writing kept.

### Remaining limits

- The installer is unsigned and contains the private paintings, so it must not be shared.
- Sound was measured and tested, but its character needs the writer's own ear.

## Polaris 1.2 · Sharper paintings, scenes that answer, and a clearer interface (December 20, 2026)

### The paintings

- City and Valley now come from public domain photographs of the same works on Wikimedia Commons. Night, Winter and Autumn were enlarged on this computer with Real-ESRGAN and blended with the supplied originals. The app's pictures are 2 to 2.5 times finer. Sources are in `Living Canvas/ARTWORK-SOURCES.md`, and the supplied files are untouched.
- Forest and Sepia show the paintings too.
- Paint fades out completely before the text column, so the page behind the words is one plain color.

### Scenes that answer

- A click loosens a leaf, rings the water, shakes snow free, or brightens the waterfall, stars and lamps. Moving the pointer over a margin does the same more gently.
- Nothing new begins while writing. Let the scene move turns all movement off.

### The interface

- Appearance is now Scene, Text, Cursor and Sound. Scenes are chosen from their pictures, with the page color below them.
- A first visit shows the same pictures in one card, which leaves with the first word typed.
- Controls are flat and transparent: icons rest on the page, tabs are words over a thin gold line, and panels are glass with small corners.

### A lighter start

- Scenes and review tools load only when used, and only the chosen sound set is read.
- Pictures are held as bitmaps that are closed when a scene leaves. Before this, memory grew with every painting visited, to 413 MB on a walk through all five. The same walk now ends at 238 MB.

### Verification

- All 23 tests passed in one run on the final code, with none skipped.
- Panel text over the paintings, measured from real pixels in all 20 combinations of scene and page color at 1760 x 990: at least 4.61:1.
- Page memory with a painting open: 165 to 214 MB, against 151 to 200 MB in 1.1, with pictures of 4 to 6 times as many pixels.
- Autumn with a leaf falling, both versions at 60 frames a second: 1.0% page and 3.8% graphics processor time, against 1.0% and 3.4% in 1.1.
- The 1.2.0 installer passed the isolated check: install, write offline, reopen, reinstall over a running copy, and uninstall with every writing kept. No network attempts were recorded.

### Remaining limits

- The installer is unsigned and contains the private paintings, so it must not be shared.
- The finest strokes in Night, Winter and Autumn are an interpretation made by the enlargement.
- Autumn holds about 130 to 170 MB more graphics memory than in 1.1. Its cause was not found.
- Tested on one Windows 11 computer.

## Polaris 1.3 · A real library, notes and finished articles (December 20, 2026)

### One database

- Every writing, note and setting now lives in one SQLite file, `%APPDATA%\Polaris\Polaris.db`. It uses the SQLite built into Electron (`node:sqlite`, 3.54.1), so nothing was added to the app. This replaces the one-file-per-manuscript decision of Phase 08: notes, finished pieces and search across them need to change together.
- A save is one transaction that waits for the disk (write-ahead log, full synchronization). The test stops a process by force in the middle of constant saving: the last reported save is always whole.
- Manuscripts from 1.2 move in when 1.3 first opens. Each is compared word for word before its file is set aside, unchanged, in `Manuscripts\Moved into Polaris.db`. Damaged files are left where they are and reported.
- The first opening of a day keeps a copy of the library in `Backups`, and the last seven stay. If the database is ever damaged, it is kept beside the library, Polaris returns to its newest good copy and says so in the Archive.
- Back up all writings makes the database plus a Markdown file of every writing. Bring back a backup adds what is missing. Words that differ from those already here arrive as a second piece, so nothing is replaced.
- A writing leaves for the Recycle Bin as one complete file. Put back in `Manuscripts`, it returns with its notes.

### Notes

- A small button at the side of the page, or Ctrl+Shift+M, opens the notes over the margin. The page does not move. In a narrow window the button joins the controls at the top.
- Notes written with words selected keep those words, and tapping them finds them again in the text. Notes are changed in place, save themselves, and a deleted one can be taken back.
- They are the writer's own: exports leave them out unless they are included on purpose.

### Finished pieces

- Save > Finish and read it keeps a writing as an article in the scene, page color and typeface it was last written in. Each scene has its own arrangement: the maple stands beside the title, the valley dissolves into the page, the winter path leads into the text, the title waits in the dark under the moon, and the city hangs as a framed plate. A plain page has the north star.
- The design stays when the page changes later, until the writer chooses to use the current look. Edit returns to the same place in the text. Return to drafts undoes finishing.
- Copies without the private paintings use the same arrangement of color, type and a small drawing for each scene.

### The Archive

- Drafts show their first words on their own paper, and finished pieces show their scene. All, Drafts and Finished choose between them, and search also reads notes.

### Verification

- All 27 tests passed in one run on the final code, with none skipped.
- With 1,000 writings of about 20,000 letters: list 29 ms, search 44 ms, one save 2.4 ms. A save of one million letters took 22 ms.
- Text of finished pieces, measured from real pixels in ten combinations of scene, page color and typeface, at 1440 and 640 px: at least 5.1:1. Nothing scrolls sideways.
- The 1.3.0 installer passed the isolated check: install, take in a 1.2 library word for word, write offline, reopen, finish and note a piece, reinstall over a running copy, and uninstall with every writing kept. No network attempts were recorded, and the real library was not touched.

### Remaining limits

- The library is not encrypted. The daily copies are on the same disk, so a backup elsewhere is still needed.
- A writing sent to the Recycle Bin can remain in the last seven daily copies, and in its old 1.2 file if it had one.
- Polaris 1.2 cannot read the database. Going back means using the files kept in `Manuscripts\Moved into Polaris.db`, without later changes.
- Finished pieces can be read in Polaris and exported as text, but not yet exported or printed with their design.
- The installer is unsigned and contains the private paintings, so it must not be shared.
- Tested on one Windows 11 computer.

### The paintings on GitHub (December 20, 2026)

- The project owner decided to publish the app's own pictures of all five scenes with the source. Two are marked public domain, and the sources of the other three are still unidentified. `src/renderer/writing/canvas/assets/ABOUT.md` says so for each. The supplied artworks, the review captures and the installer are still not published.

## Polaris 1.4 · Two original places, a new opening and a calmer hand (December 20, 2026)

The owner found two scenes static, "just painting from behind", and the cursor wrong while words are removed. They praised Silent Winter and the feel of typing, so both were the measure for this work.

### Eternal Night and The Forgotten City

- Both paintings are gone. The scenes are now original places, described in code and drawn by `scripts/art` (`python scripts/art/build.py`, about five minutes on this computer). No painting or photograph is used.
- Eternal Night is a frozen valley: mountains, spruces, a lake, a lit cabin and a moon. The aurora is woven live and reflected in the water. Stars twinkle, the chimney smokes, and touching the sky or the lake brings a meteor or a ring.
- The Forgotten City is half drowned: towers, a broken aqueduct, a moored boat and a quay with one lamp. Paper lanterns rise at three depths, windows wake near the pointer, and a touch lets another lantern go.
- Each landscape is four sheets that are drawn once. Weather passes between them, and they shift by at most 10 px with the pointer, which is what gives depth. Both have their own paper version for Parchment.
- Scenes still stay in the margins, fade out completely before the page, rest while the writer writes, and begin nothing new then. `StillScene.ts` and the two scripts for the old paintings were removed.

### The cursor

- When words are taken back, the Ember, the typewriter's machine and the removed letters now move as one, in about a tenth of a second. Typing was not changed.
- Unevenness of the movement, lower is smoother: single Backspace 0.94 to 1.00 before, 0.33 to 0.34 now. Held Backspace 1.74 before, 0.34 with the Ember and 0.60 with the typewriter. While deleting, the Ember used to drift up to 26.6 px from the machine. Now it does not leave it.

### The opening and the introduction

- The opening is a long exposure of the northern sky: every star draws its trail around Polaris, the name arrives, the trails gather back into their stars, and the North Star goes to its place in the toolbar as the page appears. It opens at the Contemplative pace the owner chose, 4.2 s, and can be skipped as before.
- The first visit has three short steps on one card: the place, the cursor, and where things are. It takes no focus, and the first word sends it away.

### Buttons and transitions

- Buttons are transparent with one hairline. The main one has a gold hairline instead of a gold block. A thin gold line marks what is open.
- In a wide window the tools show their names. In a smaller one they stay icons with their labels on hover.
- Switching from one tool to another reshapes the open panel instead of closing it. A cover in the Archive grows into its article. Reduced motion turns all of this off.

### Verification

- The production build and the type check passed on the final code.
- All 27 tests passed in one run on the final code, with none skipped.
- Both new scenes: the measured landmarks did not change by a single pixel while light and weather moved. Drawing took 2.7 ms (p95) for Eternal Night and 2.3 ms for The Forgotten City, about 30 times a second, and typing in a text of 94,600 units stayed at 13 to 15 ms (p95).
- Panel text over a moving scene once measured 4.52:1 on the Sepia page, too close to the 4.5:1 minimum, so the panels were made slightly more solid. The least is now 5.01:1 over every scene on every page.
- The scene test now checks more and takes 60 to 90 seconds. Its time limit was raised from 75 to 120 seconds, and no check was removed.
- The opening at 4.2 s runs at 60 frames a second. In two measured openings, 95% of frames came within 29 ms in every part, with single longer ones of up to 78 ms, and once 237 ms.
- The 1.4.0 installer passed the isolated check: install, take in a 1.2 library word for word, write offline, reopen, finish and note a piece, reinstall over a running copy, and uninstall with every writing kept. No network attempts were recorded, and the real library was not touched.

### Remaining limits

- The installer is unsigned and contains pictures whose rights are not verified, so it must not be shared.
- A single frame of the opening can still come late while the app itself is loading.
- Autumn Reverie and Silent Winter still come from paintings whose sources are not identified.
- Tested on one Windows 11 computer.

## Polaris 1.4.1 · A first start for someone new (December 20, 2026)

The owner wanted to give Polaris to a friend, and for that friend to find it at its best.

- A library that has never kept a setting now starts with the Typewriter cursor, Typewriter Flow, and Silent Winter alive beside the Midnight page. A library that has kept settings, such as the owner's, keeps every choice it made, and the old defaults for anything it never chose.
- The introduction has five steps on one card: Welcome, which says what Polaris is and that it stays offline, then Place, Cursor, Text with the four typefaces and the text size, and Tools. It still takes no focus, and the first word sends it away.
- The earlier tests now start from the classic settings on purpose. A new test opens Polaris as a new writer, checks the typewriter, the moving snow, the black page and the five steps, chooses a typeface in the introduction, and finds it kept after a restart.
