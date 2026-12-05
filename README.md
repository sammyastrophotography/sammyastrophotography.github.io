# Sammy Astrophotography

Deep-sky astrophotography, plate-solved and mapped onto the real sky.
Live at **https://sammyastrophotography.github.io**. A static site on GitHub Pages: no build step, no backend.

| Page | What's on it |
|---|---|
| `index.html` | Liquid-glass hero (sky tonight, latest capture), latest captures, integration simulator, light-travel timeline, all-sky map, "Tonight" planner, logbook |
| `archive.html` | Every capture as big images, or a sortable logbook table |
| `photo.html?id=…` | Loupe, live RA/Dec, object labels, RA/Dec grid, Moon to scale, DSS2 survey wipe, specs, integration slider |
| `atlas.html` | Zoomable real sky (Aladin Lite). Photos sit at their solved positions, with field outlines and a Verify mode |

## Owner tools (private, on this computer only)
The Studio (`studio.html`, `js/studio.js`, `js/pipeline.js`, `js/placer.js`) and the local server (`serve.ps1`, `Studio.cmd`)
are listed in `.gitignore`, so they are never uploaded. The Studio also refuses to run anywhere except `localhost`.

**Adding a photo:** double-click **`Studio.cmd`**. Drop in the final image and one sub, type the target, pick your saved rig,
enter exposures, then **Process capture → Save & publish**. The Studio plate-solves the image, aligns the sub, writes
everything, then commits and pushes to GitHub for you. The live site updates about a minute later.

**If plate solving fails** (or a placement looks off): the manual placement editor opens. Drag, scale, rotate and mirror the
photo over the DSS2 sky until the stars line up (turn on *Catalog stars* to help), then **Apply placement**.
For existing captures use **Fix atlas placement by hand** in the Studio.

## Settings
`js/config.js`: name, headline, live URL, home location (used by "Tonight") and social links.

## Credits (kept in the footer)
ESA Gaia DR3, Tycho-2, UCAC4, NGC 2000 and the Sharpless catalog via CDS VizieR · Mellinger Milky Way panorama · DSS2 (STScI) ·
Aladin Lite and hips2fits (CDS, Strasbourg) · constellation data from d3-celestial.
