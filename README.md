# Three.js 3D Car Game (Modular ES Modules)

## Folder Structure
- `index.html` — Clean entry HTML + HUD overlay
- `css/styles.css` — Glassmorphic HUD & touch controls stylesheet
- `css/tailwind.css` — Precompiled Tailwind utilities (generated; do not edit by hand)
- `src/tailwind-input.css`, `tailwind.config.js`, `package.json` — Tailwind build setup
- `models/my_car.glb` — Drop your custom `.glb` car model here (auto-scaled to 4.4m!)
- `js/main.js` — Game initialization & `requestAnimationFrame` loop
- `js/config.js` — Car, Nitro, Camera & `.glb` tuning constants
- `js/core.js` — Shared Three.js scene, renderer, lights & state stores
- `js/car.js` — Arcade driving physics, progressive steering & `.glb` auto-scale loader
- `js/camera.js` — 6-angle camera suite, 360 orbit, look-back & dynamic speed FOV
- `js/collisions.js` — Wall scrape/bounce collisions, stunt ramps, sparks & dynamic props
- `js/ai.js` — Autonomous Rival Racers & City Traffic cars with car-to-car physics
- `js/arcade.js` — Combos, Checkpoint Time-Attack, Police Pursuit, Ghost Car & Garage Save
- `js/minimap.js` — Live Heading-Up Corner Minimap Radar
- `js/effects.js` — Tire skid marks, drift smoke, nitro flames & lap timer
- `js/audio.js` — Procedural Web Audio engine hum, tire screech & impact SFX
- `js/world.js` — Switchable Proving Circuit (Day), Sunset Neon City & Custom `.glb` worlds
- `js/textures.js` — Procedural asphalt, checkered flag & neon window textures
- `js/input.js` — Keyboard, live handling/scale sliders, mobile touch & HUD updater

## Running Locally or on GitHub Pages
> **Note:** This game uses ES modules, so opening `index.html` by double-clicking (a `file://` URL) will NOT work. Serve it over HTTP as shown below.

1. **GitHub Pages:** Upload all files to a GitHub repository and enable GitHub Pages.
2. **Local Server:** Run `python -m http.server 8000` or `npx serve .` and open `http://localhost:8000`.

## Changing Tailwind classes (optional build step)
The game ships with `css/tailwind.css` already compiled, so you do **not** need Node to run it.
If you add or change Tailwind classes in `index.html` or `js/*.js`, regenerate the CSS:

```bash
npm install
npm run build:css
```

## Visual upgrades (v2)
- **Gradient sky dome** with glowing sun/moon and night stars (`js/sky.js`); colours are set per time-of-day preset in `js/world.js`.
- **Neon glow (bloom)** post-processing (`js/postfx.js`). Toggle with **O** or the *Glow FX* button; the choice is remembered. It loads lazily and falls back to normal rendering if unavailable. Off by default on touch devices.
- **Round speedometer**, **speed lines** (stronger under Nitro), **drift sparks**, and **glowing chevron stunt ramps**.
- **Title screen** with PLAY NOW (`js/menu.js`). Change the game title in the `#start-menu` block of `index.html`.
- Tall side panels now scroll internally so the radar and speedometer never get pushed off-screen.

New key: **O** toggles Glow FX.
- **Police upgrade:** cruisers now have a double-flash red/blue lightbar, glowing halos, dash/grille/rear flashers, "POLICE" door lettering, and a red/blue screen-edge pulse when one is close (`js/arcade.js`).
- **Creator credit:** animated "Created by JHEREMIH" on the title screen. To change the name, edit the `.menu-credit` block in `index.html` (one `<span style="--i:N">` per letter).
