# KAGE: SHADOW TRIALS

A 4K atmospheric 2D Shadow Ninja puzzle-platformer & 1v1 duel game.

## How to Play
Open `index.html` directly in any modern browser, or start a local server:

```bash
npm start
```
Then open `http://localhost:8765`.

## Online friend play (WebSocket)
`npm start` now runs both the game and its room relay. On the same Wi-Fi, the host opens
`http://<host-LAN-IP>:8765`, both players select **WebSocket Friend**. The host presses
**Create Room**, then **Copy**, and shares that generated room code. The friend chooses **Join Room** and enters the same code;
both select the same mode/arena and press **Enter the Shadows**. The first player is the host (P1);
the second is P2. Rooms accept exactly two players.
For play over the internet, deploy this Node server or forward TCP port 8765 on the host's router.
For Vercel, the repository-root `vercel.json` publishes `car-game/` as the static site. Solo and local play work there; online friend rooms require the separate Node.js WebSocket relay and are not provided by Vercel's static deployment.

## Game Modes

> Campaign update: the game now has 20 long-form realms, including ten new themed expeditions with additional puzzle routes, enemy mixes, and boss gates.
1. **2P Friend Puzzle Race** — Split-screen adventure across 20 unique, non-repeating realms. Solve blockers (pressure plates, pushable rune crates, crystal levers, portals, wind updrafts), defeat tiered enemies (weak Scouts to the Eclipse Sovereign), dodge enemy weapons, and reach the Torii Finish Gate first! **3 Lives each, no friendly fire** — win by reaching the Torii Gate first or outlasting your friend if they lose all 3 lives.
2. **1v1 Shadow Duel** — Fight your friend head-to-head across 3 hazard-filled arenas using Shurikens, Katana Slash (deflects stars!), Shadow Dash/Parry, and Chakra Ultimates! 3 Lives each.
3. **Solo Shinobi Trial** — Play all 20 realms solo (supports Keyboard + Gamepads, plus optional Shadow AI Rival in 2P/1v1 modes).

## Controls
- **P1 Kuro (Crimson)**: `A`/`D` Move, `W` Jump/Double-Jump/Wall-Jump (`Space` in Solo), `S` Crouch/Dodge, `F` Shuriken, `G` Katana Slash, `H` Shadow Dash/Parry, `E` Chakra Ultimate.
- **P2 Aoi (Azure)**: `←`/`→` Move, `↑` Jump/Double-Jump/Wall-Jump, `↓` Crouch/Dodge, `K`/`Num1` Shuriken, `L`/`Num2` Katana Slash, `;`/`Num3` Shadow Dash/Parry, `'`/`Num0` Chakra Ultimate.
- **Gamepads**: 1 or 2 controllers supported automatically.
- **Mouse attacks**: Click the game canvas to throw a Shuriken; right-click to Katana Slash. In online play, the host's mouse controls P1 and the guest's mouse controls P2.

## Tests
```bash
npm test
```

## Visual Pipeline & Accessibility Settings
Click **⚙ VISUALS** on the main menu or inside the pause screen to customize:
- **Quality Preset**: `Auto (Adaptive)` (auto-scales across `Low`, `Medium`, `High`, and `Ultra` when frame times exceed budget), or pin a specific tier (`Low`–`Ultra`).
- **Bloom**: Toggle downsampled multi-pass bloom (`WebGL2+Canvas2D` post-process with automatic `Canvas2D-Fallback` when WebGL2 is disabled).
- **Screen Shake / Flash Intensity / Particle Density / Motion Blur**: Independent sliders/toggles with photosensitivity flash caps and automatic `prefers-reduced-motion` detection.

### Render Architecture (Zero-Simulation-Impact)
All visual modules live purely in the render layer and never alter gameplay physics, hitboxes, RNG, or online messages:
- `js/pipeline.js`: Seeded `CosmeticRNG`, `ObjectPool`, `SpriteAtlas`, `LightSystem`, `QualityGovernor`, and `WebGL2PostProcessor` (`#gl-post-canvas`).
- `js/characters.js` & `js/enemies.js`: Articulated rigs with Verlet cloth chains (scarf/cape/haori tails), silhouette rims, all 21 enemy tiers up to the Eclipse Sovereign, danger telegraphs, status visuals, and boss phase auras.
- `js/weapons_vfx.js` & `js/ultimates_vfx.js`: Spline projectile ribbons, elemental motes/impacts, swept 3-hit crescent katana trails, and 4-stage cinematic ultimates (`Charge → Release → Impact → Aftermath`) with dual-ultimate LOD scaling.
- `js/environment.js`, `js/hud.js`, `js/engine.js`: 512 px LRU terrain chunk cache, 8-layer parallax skies/light-shafts, tapered updraft wind plumes, crisp `#hud-canvas` vector cooldown rings & eased damage numbers, entity render interpolation, critically-damped camera springs, trauma shake, zoom punch, and hit-stop/slow-mo visual pacing.

## Changelog (this build)
- **AAA 2D Visual Overhaul (Phases 1–9)**:
  - Layered WebGL2 post-processing (`#gl-post-canvas`) with automatic Canvas 2D fallback, separable bloom, per-realm color grading, dynamic 2D colored rim lighting, depth fog, vignette, film grain, and shockwave/chromatic hit distortion.
  - Full Verlet-cloth articulated fighters, distinct silhouettes across all 12 heroes & 21 enemy tiers, upgraded 15 elemental weapons + katana crescent slashes + deflect/parry freeze-frames, and 4-stage cinematic ultimates with dual-ultimate LOD.
  - Terrain offscreen chunk caching, fixed lush Sakura canopies, tapered atmospheric wind plumes, crisp HUD damage trails & cooldown rings, fixed-timestep render interpolation, critically-damped camera springs with velocity look-ahead, and strict dt clamping.
  - Fixed favicon 404s, main menu button clipping on 720p displays, and cross-match HUD combo counter state leaks.
- **Hero HP +100**: every hero now has 235 HP (was 135). Titan Giant Form: 315 max HP (was 215).
- **Controls no longer freeze when mashing buttons**: very fast taps are latched so they are never dropped; browser shortcuts on game keys (Firefox Quick-Find on `'` and `/`, page scrolling, focused-button clicks) are blocked; a frame error can no longer wipe all held keys; sound effects are throttled and can never throw inside the physics step.
- `Shift` is no longer bound (mashing it five times opens the Windows Sticky Keys popup, which steals keyboard focus). Use `H` (P1) / `;` (P2) to dash and `E` (P1) / `'` (P2) for the ultimate.
- **No more blank road**: realms 6-35 now have varied ledges, spike gardens, small chasms, laser lanes, wind shafts, roller bridges, ambushes, moving platforms, pickups and checkpoints along their entire length.
