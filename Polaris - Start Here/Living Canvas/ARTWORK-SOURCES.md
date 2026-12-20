# Artwork provenance and research references

## Supplied artworks
All fifteen JPEGs are copied exactly from user uploads. Their image dimensions, SHA-256 hashes and original filenames are recorded in SCENES.json. No original source URL or confirmed reproduction-rights license came with these files. Do not assume a painting is public domain solely because it looks old; even a historic work can have uncertain reproduction provenance or local restrictions. Some sources may be modern paintings, reproductions or digitally generated; no authenticity claim is made. Use references for private development/review, not public redistribution, until artist/date, original work, image provider and permitted reuse are established. Preserve all originals and metadata. Replace production copies only with verified matching reproductions, with user approval and recorded source/licensing/changes. Do not remove signatures or watermarks.

03 London Nocturne: strong visual candidate for John Atkinson Grimshaw, Reflections on the Thames, Westminster (1880). Compare with authoritative gallery reproduction before marking confirmed: https://artnap.com/artwork/wd-Q110724954 and https://www.pinacopedia.com/en/o/reflejos-en-el-tamesis-westminster-grimshaw.html . These are identification leads, not a reproduction license. 04 Forgotten Lane resembles Grimshaw's moonlit lane subjects, but exact painting/artist/date unconfirmed. The remaining works are identified by visual scene only.

## Technical references
- MDN requestAnimationFrame: https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame — use callback timestamp rather than fixed step assumptions, consider background suspension.
- MDN CSS and JavaScript animation performance: https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/CSS_JavaScript_animation_performance — compare compositor-friendly transformations and measure actual rendering.
- Valve water flow talk, SIGGRAPH 2010 course archive: https://advances.realtimerendering.com/s2010/index.html — directional flow map concept; use a minimal adaptation of principle, not copied production game assets.
- Further implementation references from earlier design brief (recheck access and licenses before copying any code): https://web.dev/articles/animations-guide ; https://motion.dev/docs/react-layout-animations ; https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html ; https://www.madebyevan.com/webgl-water/ .

Scene parameters and quality targets in this package are proposed experiments, not measured results or universal research requirements.

## Additional artwork references (11–15)
The maple tree with airborne leaves, two songbirds in maple branches, mounted pheasant scroll, waterfall valley and alpine village are user-supplied references only. Artist, title, age, origin, historical authenticity and reuse rights remain unverified. Do not interpret decorative seals as proof of authenticity. All five originals are retained byte-for-byte.

## Sharper versions (December 20, 2026)

Every `original.jpeg` is untouched. Beside five of them, `sharp.jpg` is the same painting at a higher resolution. `scripts/restore-paintings.py` makes the app's pictures from it.

Two are photographs of the same works, downloaded with the owner's approval from Wikimedia Commons, where both are marked public domain. They line up with the supplied files without any shift.

- 03 London Nocturne, 5181 x 3076: John Atkinson Grimshaw, Reflections on the Thames, Westminster (1880), Leeds Art Gallery. https://commons.wikimedia.org/wiki/File:Reflections_on_the_Thames,_Westminster_-_Grimshaw,_John_Atkinson.jpg
- 14 Valley of Water, 2368 x 1904: August Wilhelm Leu, Obersee bei Berchtesgaden, Belvedere, Vienna. Commons file name: August Wilhelm Leu - Obersee bei Berchtesgaden - 12 - Österreichische Galerie Belvedere.jpg

No sharper photograph was found for the other three. 06 Eternal Night, 07 Silent Winter and 11 Maple in the Wind were enlarged on this computer with Real-ESRGAN (v0.2.5.0, BSD 3-Clause), then given back the supplied file's own color and broad light, with 16% of the plain enlargement and a trace of grain. Reduced to the original size, they differ from the supplied files by 3 to 4 levels of 255 on average. Their finest strokes are therefore an interpretation, not a record. Their rights are still unverified.

Later on December 20, 2026 the project owner decided to publish the app's pictures of the five scenes, knowing that three sources are unidentified. The supplied files stay private.

## Two scenes without a painting (Polaris 1.4, December 20, 2026)

Eternal Night and The Forgotten City no longer use 06 or 03. Both are now original places drawn by `scripts/art`. Of the app's scenes, only Autumn Reverie (11) and Silent Winter (07) still have unidentified sources. The supplied files are kept unchanged.
