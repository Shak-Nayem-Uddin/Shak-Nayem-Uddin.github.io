# Prototype: operations story, stages 01 and 02

A real-time Three.js prototype of the first two stages of the home page story. Paper sheets burn away into
points of light that travel along glowing conduits and build a glass data core. It sits after the live
site's own rocket opening (js/peak.js) and uses the site's own Three.js (js/three.module.min.js, r170).

Nothing here is linked from the live site, listed in the sitemap or indexed (noindex).

## Run it on a Mac

1. Open Terminal and go to the folder that holds this repository (the folder with index.html and js/).
2. Start a small local web server (macOS already has Python 3):

       python3 -m http.server 8000

3. Open Chrome or Safari at http://localhost:8000/lab/
4. Scroll slowly. Stop to point at the paper (stage 01) and at the glass core (stage 02).
5. Stop the server with Control + C.

## Switches (add to the address)

- `?debug` shows frame rate, draw calls, triangles, pixel ratio and the GPU name.
- `?tier=A`, `?tier=B`, `?tier=C`, `?tier=D` forces a device tier (D = still images).
- `?at=0.6` holds the story at one point (0 to 1), useful for screenshots.

## Files

- index.html: the test page (opening scene, story section, text panels, design tokens)
- story3d.js: the 3D stage (one module; mounts with window.STORY3D.mount(section), like js/system3d.js)
- vendor/: seven Three.js r170 add-ons (mirror floor, bloom, environment light, rounded box)
- fonts/: Inria Sans, Nunito, Newsreader (self-hosted copies)
- still-01.webp, still-02.webp: tier D images, rendered from this same scene
