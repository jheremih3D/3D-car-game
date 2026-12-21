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

## Garage & car library (v3)
- After **PLAY NOW** players land in the **garage**: browse cars with the arrows / chips, pick a paint colour (or any custom colour), and press **DRIVE**. The last choice is remembered. Players can also open it any time from *Tune & Shop -> Change Car*.
- **+ Add your own .glb** lets a player drive their own model (auto-sized, wheels spin if they are separate parts named like `Wheel_*`, paintable if the body material is named `Body`/`Paint`).
- **AI traffic** now uses these same models, always in a different model and colour from the player's car.
- Cars live in `models/cars/` (compressed, about 0.5 MB each). To add one: drop the `.glb` in that folder and add **one line** to `CAR_CATALOG` in `js/carlib.js` (name, file, real length in metres, handling class).
- Wheel parts are detected by name (`Wheel_A_Wheel_0`, ...). Body paint uses materials named `Body*`.
- **Only add cars you have the rights to use.** Check each model's licence (and credit the author where required, e.g. CC-BY).

## Populated worlds (v4)
- **Proving Circuit** now has a grass meadow, round trees and pines (solid near the track), bushes, rocks, flower patches, distant hills and a cheering crowd in both grandstands.
- **Neon City** has street trees along the avenues and a hilly skyline.
- **Sky:** drifting procedural clouds that take on each time of day (white by day, pink/orange at sunset, dim at night).
- **Traffic:** 7 AI cars on the circuit, 6 in the city (all using the garage car models).
- Everything is instanced (few draw calls). In `js/scenery.js`, change `DENSITY` (1 = full, 0.5 = half) for a lighter world; phones use 0.55 automatically.

## Updating the live site (avoid stale cached files)
The title screen shows a small **build N** tag (bottom right). Before each upload run:
```
python bump-build.py
```
It raises the number everywhere so browsers and GitHub Pages load the new files. After uploading, if the tag still shows the old number, press **Ctrl+F5** (or open the link in a private window).

## Fixes in build 5
- Ramps are now solid (their sloped top and sides were see-through because of reversed triangle winding), with a closed underside.
- The game now starts in the **third-person chase camera** (outside and above the car). Press **1-6** or **C** to switch views.

## Performance & graphics quality (build 6)
- **Quality button** (Extras panel) or press **Q**: *Auto -> High -> Medium -> Low -> Minimum*. Each tier changes render resolution, glow, shadow detail, tree/crowd density and cloud detail.
- **Auto** (default) watches the real frame rate and lowers the tier by itself if the game stays under about 42 fps, and remembers where it settled.
- Press **F** to show an **FPS counter** (handy for reports like "it lags on my laptop").
- All car models now download while the player is on the title screen / in the garage, and shaders + textures are pre-warmed before driving starts, so there are no loading stutters mid-race.
- Tuning knobs live in `js/quality.js` (`TIERS`) and `js/scenery.js` (`DENSITY`).

## Photo mode, car personalities, lights and engine sound (build 7)
- **Photo mode (X):** freezes the game, hides the HUD, orbit with the mouse (drag / scroll, or arrow keys and +/-), lens + distance + angle sliders, Day/Sunset/Night buttons, optional "3D CAR - by JHEREMIH" watermark. **Enter** or *Take Photo* saves a PNG (higher resolution on capable PCs).
- **Per-car handling:** each car has its own top speed, acceleration, brakes, drag, steering, grip and drift tendency (`tune` in `js/carlib.js`). The garage stat bars show the real numbers.
- **Lights:** brake lights flare when you brake, white reverse lamps, headlight glow on every car; your car also gets visible beams, a pool of light on the road and a real spotlight that fade in at sunset / night. All AI cars have lights too.
- **Engine sound:** a real multi-gear engine (shift dips, rev limiter, turbo whistle + blow-off, nitro roar, wind, idle burble on V8s/3-cyl) with a different voice per car (`engine` in `js/carlib.js`). The HUD gear matches the engine. The garage has a **Rev engine** button.
- To add a car: drop the .glb in `models/cars/` and add one entry to `CAR_CATALOG` (name, file, length, `classKey`, `tune`, `engine`).

## Slip-angle drifting, unified .GLB pipeline & GPU memory cleanup (build 8)
- **True slip-angle drift physics (`js/car.js`, `js/collisions.js`, `js/effects.js`):** decouples body yaw (`heading`) from the car's velocity vector (`moveHeading`) so handbrake entries and high-speed turns kick the tail out into real counter-steerable drift angles, with realistic lateral speed scrub, counter-steered front wheels, aligned skid-mark ribbons, and velocity-based wall rebound.
- **Unified custom `.glb` loader & lighting (`js/car.js`, `js/lights.js`, `js/world.js`):** loading a custom `.glb` from the HUD *Load Car .glb* button now runs through the same wheel-rigging, paint-neutralizing, proportional nitro-flame, and dynamic headlight/taillight pipeline as the Garage, while disabling duplicate placeholder spotlights and fixing a `dispose()` scoping bug when swapping cars.
- **Environment & traffic GPU disposal (`js/world.js`, `js/ai.js`, `js/carlib.js`):** switching maps now disposes procedural textures, geometries, and cloned per-instance materials cleanly without touching cached catalog `.glb` buffers or user-uploaded custom map scenes.
