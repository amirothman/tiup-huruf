# tiup huruf

> *tiup* — to blow · *huruf* — letters

A wind-blown curtain woven from the ASCII art of your image. Swipe across it and
the direction + aggressiveness of your gesture become the wind that blows the
cloth. Pure client-side JavaScript — a CPU Verlet cloth simulation rendered as
thousands of monospaced glyphs in a single instanced **WebGL2** draw call.

Live: **https://tiup.petakajaib.com**

## How it works

- **Physics** (`js/cloth.js`) — a `cols × rows` lattice of Verlet point masses
  joined by distance constraints. The top row is pinned (the curtain rod);
  gravity always pulls down; wind pushes harder the further a point hangs below
  the rod, modulated by a travelling wave so the sheet *billows* rather than
  sliding rigidly.
- **Wind from touch** (`js/wind.js`) — pointer/touch velocity sets the wind
  vector: its **direction** is the way you swipe, its **strength** scales
  (super-linearly) with how fast/aggressive the motion is. A flick is an impulse
  that then decays, so the curtain swings and settles on its own.
- **ASCII** (`js/ascii.js`) — the image is downscaled to exactly the grid
  resolution (cover-fit, undistorted), each cell's luminance picks a glyph from
  a ramp, and its colour tints the character. The conversion is ~milliseconds in
  the browser and re-runs instantly when you change font size or rotate — no
  server round-trip, and the image never leaves your device.
- **Rendering** (`js/renderer.js`, `js/glyphAtlas.js`) — the ramp's characters
  are baked once into a texture atlas; every visible cell is one instance of a
  unit quad. The whole curtain is **one** `drawArraysInstanced` call; only the
  per-instance positions stream to the GPU each frame.

## Controls

- **swipe / drag** anywhere — blow the curtain
- **image** — upload or drag-and-drop any image (or keep the default)
- **font size** — size of the glyphs; smaller = a denser curtain (more threads)
- **wind force** — sensitivity of the wind to your gestures
- **gravity** — how heavily the cloth hangs
- **palette** — the image's own colour, or phosphor green / amber monochrome
- **density** — blocky (10-level) or fine (~70-level) ASCII ramp
- **settle / gust!** — calm it down, or fire a deterministic gust

Mobile-first and fully responsive; resizing or rotating re-weaves the curtain.

## Run locally

No build step — it's plain ES modules. Serve the folder over HTTP:

```bash
python3 -m http.server 8099
# open http://127.0.0.1:8099/
```

## Deploy

Static site served directly by nginx from this directory
(`tiup.petakajaib.com`), TLS via certbot. There is nothing to build and no
service to restart — copying the files in place *is* the deploy.

## Browser support

Requires WebGL2 (every current Chrome / Firefox / Safari / Edge). Falls back to a
short message otherwise.
