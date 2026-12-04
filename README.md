# Sammy Astrophotography: astrophotography site

A static site: no build step, no backend, free on GitHub Pages.

## Adding a photo (the Studio)
1. Start the local server:
   ```powershell
   powershell -ExecutionPolicy Bypass -File serve.ps1
   ```
2. Open **http://localhost:8080/studio.html**
3. Drop in your **final image** and **one raw sub** (any single frame, saved as JPG/PNG; linear is fine).
4. Type the **target** (`M42`, `Heart Nebula`, `NGC 7000`, `Sh2-129`…), pick or create your **rig** (it's remembered), and enter **exposures per filter**, nights and Bortle.
5. Click **Process capture**. The Studio then:
   - identifies the target: type, constellation, distance and a fact (built-in list, or the CDS Sesame/SIMBAD name lookup)
   - **plate-solves** the image against Gaia DR3 / UCAC4 / Tycho-2 star catalogs to measure its exact centre, scale, rotation and mirroring
   - **registers your sub to the final** by matching star triangles, then matches its brightness
   - builds the web image + thumbnail
   - finds every NGC / IC / Sharpless object in the frame
   - extracts the photo's colour palette (each photo page takes on its own accent colour)
   - writes the description, fact sheet and all derived numbers
6. Check the preview (matched stars / objects / aligned sub), then **Save to site**. With `serve.ps1` running it writes straight into `photos/` and `js/photos-data.js`.
7. Commit and push (GitHub Desktop is easiest). Done.

Your rigs live in the browser (localStorage). Click **Save rig** once and they're there next time.
To redo an existing capture, use **Re-process an existing capture** at the bottom of the Studio.

## Pages
| Page | What's on it |
|---|---|
| `index.html` | Eyepiece hero that slews between targets, ticker, latest captures, integration simulator, light-travel timeline, all-sky map, "Tonight" planner, logbook charts |
| `archive.html` | Grid or sortable logbook table, filter by type, search (including gear) |
| `photo.html?id=…` | Loupe, live RA/Dec under the cursor, **Annotate** (labelled objects), RA/Dec **grid**, **Moon to scale**, pixel-matched **DSS2 survey wipe**, specs, filter split, best months, palette, facts, integration slider |
| `atlas.html` | Zoomable real sky (Aladin Lite). Natural colour by default; Gaia / Hα / infrared views. Your photos sit at their solved positions, with field outlines, constellations, a tour, and **Verify**, which circles catalog stars so you can see the alignment is right |
| `studio.html` | The add-a-photo pipeline (not linked in the main nav, only in the footer) |

Extras: **Night vision** (red-light mode for use at the telescope, press `N`) and keyboard shortcuts (press `?`).

## Settings
Edit `js/config.js` for your name, headline, home location (used by "Tonight") and social links.

## Publish free on GitHub Pages
1. Create a repo (`yourname.github.io` gives you the root URL).
2. Upload everything in this folder (`index.html` at the root).
3. In the repo, open **Settings → Pages → Deploy from a branch → main / root**.
4. Custom domain later: buy one, add it under **Settings → Pages → Custom domain**, and set the DNS records GitHub shows. HTTPS is free.

## Credits (kept in the footer)
ESA Gaia DR3, Tycho-2, UCAC4, NGC 2000, Sharpless catalog via CDS VizieR · Mellinger Milky Way panorama · DSS2 (STScI) · Aladin Lite and hips2fits (CDS, Strasbourg) · constellation data from d3-celestial.
