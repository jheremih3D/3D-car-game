# Three.js 3D Car Game (Modular ES Modules)

## Folder Structure
- `index.html` — Clean entry HTML + HUD overlay
- `css/styles.css` — Glassmorphic HUD & touch controls stylesheet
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
1. **GitHub Pages:** Upload all files to a GitHub repository and enable GitHub Pages.
2. **Local Server:** Run `python -m http.server 8000` or `npx serve .` and open `http://localhost:8000`.
