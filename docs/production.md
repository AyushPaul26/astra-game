# ASTRA — The Bell of Two Shores

**Current development stage** · [Renderer profiling](#renderer-profiling). Earlier builds cover [PC presentation](#pc-presentation), [Red gate combat](#red-gate-combat), [Resident Chapter I](#resident-chapter-i), [Chapter I coastal route](#chapter-i-coastal-route), [Chapter I motion](#chapter-i-motion), [Chapter I character studies](#chapter-i-character-studies), [local actor import](#local-actor-import), [movement and shoulder camera](#movement-and-shoulder-camera), [Chapter I greybox](#chapter-i-greybox), [combat](#combat-shortcuts) and the [unchanged control](#unchanged-control).

## Unchanged control

**PASS for baseline capture and reproducibility.** The workspace build and an independent extraction of the original ZIP passed the development checks. No game code, assets, story IDs, save schema or archive contents changed. A match includes the gameplay defects below. The continuous Chapter I route, final art, balance and target hardware performance remain unverified.

[Run report](../dev/evidence/report.json) · [ZIP replay comparison](../dev/evidence/replay.json) · [Asset inventory](asset-inventory.md) · [Input recording](../dev/evidence/browser/walk-turn-stop-fight.mp4) · [Fixed views](#rendered-evidence)

### Reproduce

Run from the directory containing [index.html](../index.html).

```powershell
python dev/baseline/run.py
```

The observed environment was Windows 11, Python 3.12.10, Node v24.11.1, Pillow 12.3, Playwright Python 1.65.1 with Chromium 158.0.8127.18, and FFmpeg and FFprobe 9.1 on PATH. The development runner needs those tools or compatible versions, a local Playwright Chromium install, WebGL and an H.264 encoder. The game itself needs only a WebGL browser.

- The runner copies the shipping tree into a new temporary directory. Each run writes a fresh `tmp/baseline-runs/run-*/` directory and prints its path. Look first at `report.json`. A nonzero exit indicates a mismatch or a failed check. The runner never updates the expected results.
- Append `--control` to that command to replay the archived build after source changes. The runner checks the ZIP digest and extracts only manifest entries. Keep the ZIP beside the root entry point. The ordinary run intentionally flags divergence from the control even when a change is intentional.
- Node creates no browser storage. Each browser case uses a new, disposable offline context on the copied file URL. Only the fresh entry check follows a normal new game. The six fixed views and the clip seed an isolated checkpoint and settings, then use **Continue**. No installed browser profile, real checkpoint or existing save is read or cleared.
- The two runs matched on all 99 file hashes, the CSV, all 16 logic JSON files, and the six fixed camera, player, settings and HUD records. Live input timing and rendered pixels can vary. The replay comparison covers the fields listed in its JSON.

### Source identity

No Git revision was available at this game root. [Control manifest](../dev/baseline/control.json) and [working copy observation](../dev/evidence/source.json) list per-file SHA-256 values. The ID hashes the compact JSON object of relative paths and digests with keys sorted. The 99 files include the two root documents, HTML, CSS and the complete `assets/`, `engine/` and `output/` trees.

| Object | SHA-256 |
| --- | --- |
| 99-file manifest | `1f04c4f953cd955a36754d471241f9b1c0557e976586ccc6c1966cedcf1fad92` |
| [Astra-The-Bell-of-Two-Shores.zip](../Astra-The-Bell-of-Two-Shores.zip) | `d83c2d4b76c988d018051e0658a7039ba50c61a859d76fc98aaf2f3d7f1d50a2` |

### Startup and data flow

The [README](../README.md) supports opening the file locally or serving the same tree over static HTTP. Only the offline file entry was exercised here. There is no account step. Inputs include keyboard, mouse and touch. Story is the default difficulty, with Standard available. Auto selects High or Performance based on software-renderer detection. Performance uses the internal key `low`.

[Offline steps, saves, loaded scripts and logs](../dev/evidence/browser/offline.json) · **PASS**. Empty storage → Play → `opening` → Skip Scene → `moor` in 3D → reload → Continue → `moor` → Esc and Restart encounter → `moor` → Main menu and Chronicle, Prologue → `opening` → New Story and Begin from the prologue → `opening`. The fresh profile used Story, Auto, normal camera, sound on at 0.66, reduced motion off and touch off. All eight browser cases in the working run reported zero page exceptions, console errors, warnings, failed requests and HTTP(S) requests. The [second offline log](../dev/evidence/archive-browser/offline.json) covers the ZIP replay.

| Local storage key | Contents |
| --- | --- |
| `astra-story-01` | Node cursor, `choices` including crews and testimony, chapter-entry choice snapshots in `seen`, endings and record of kills, parries and retries |
| `astra-settings-01` | Difficulty, quality, sound, volume, motion reduction, wide camera and touch controls |

**Load order.** [index.html](../index.html) lines 10–19 load ten deferred classic scripts under `engine/`. The order is `vendor/three.min.js` → `vistas.js` → `surface-data.js` → `surfaces.js` → `world.js` → `actors.js` → `places.js` → `story.js` → `arena.js` → `app.js`. Both Node and the browser reported **Three.js r128**.

**Runtime path**

1. [app.js](../engine/app.js) lines 151–187 read a node, clear the previous arena, save the cursor and chapter snapshot, then display a scene, choice, quiz, ending or run. Lines 394–408 handle choice requirements. Lines 468–499 forward controls. The animation loop at 522 caps elapsed time at 0.16 s.
2. [story.js](../engine/story.js) provides the declarative `AstraStory` table. A run selects stage, hero, kit, objective, waves and successor. After completion the app accumulates statistics and follows `next`.
3. [arena.js](../engine/arena.js) lines 62–129 construct the world, load the stage and spawn fighters and objectives. `input` at 210 handles key transitions. `tick` at 840 advances the player, enemy actions, crowd spacing, projectiles, effects, goals and HUD in steps of at most 25 ms, with hit stop. Drawing follows the player.
4. [actors.js](../engine/actors.js) builds each weighted fighter in `fighter` at line 30. The pose logic at 241 animates equipment and body. The arena samples the weapon along its current transform for melee contact.
5. [world.js](../engine/world.js) creates the renderer at 463 and loads the themed stage at 507. It calls its own `addStageDetails` and then [places.js](../engine/places.js) `detail` at 168 for architecture, props, obstacles, loose objects and tethers. The visible scene and obstacle list are separate. `World.follow` and `draw` at 684 and 722 update the shoulder camera, atmosphere and render passes.

## Input-only checks

No `Astra-Baseline.cjs` was found in the project, archive or supplied files. [simulate.cjs](../dev/baseline/simulate.cjs) implements the requested fallback. [Observed JSON](../dev/evidence/logic/baseline.json) matches the frozen [expected JSON](../dev/baseline/expected.json). Each linked trace includes initial and final state, input ticks and event history.

Each case creates a new Standard arena with the shipped stage, geometry, rig and combat code. Node skips the DOM app, image decoding, the initial draw and subsequent rendering. A call to the stub renderer would throw. Controls enter through `Arena.input`. There are no player or enemy position writes, damage changes or forced completions by the harness. It advances `Arena.tick(1 / 60, true)`. Input indices count elapsed ticks, starting at zero. Event ticks count completed updates.

### Bow alone

Press **L** on ticks 0, 30, 60 and so on. Release on ticks 5, 35, 65 and so on. Stop on the game result or at 3,000 ticks (50 seconds). No movement, aiming, lock or guard inputs. A shot counts a launch with a `bow` cue. Releases during interruption can fail. Elapsed time is ticks divided by 60. The arena clock slows during hit stop. Openings count increases in the boss clasp timer.

| Trace | Result | Tick | Elapsed s | Arena s | HP | Kills | Shots / releases | Openings |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [gateFight](../dev/evidence/logic/gateFight.json) | Complete | 608 | 10.133 | 9.813 | 92 | 6 | 20 / 21 | 0 |
| [duel](../dev/evidence/logic/duel.json) | Complete | 360 | 6.000 | 5.800 | 100 | 1 | 12 / 12 | 0 |
| [escort](../dev/evidence/logic/escort.json) | Complete | 459 | 7.650 | 7.430 | 72 | 3 | 13 / 16 | 0 |
| [stairs](../dev/evidence/logic/stairs.json) | Complete | 639 | 10.650 | 10.290 | 96 | 6 | 22 / 22 | 0 |
| [oniFight](../dev/evidence/logic/oniFight.json) | Complete | 295 | 4.917 | 4.817 | 78 | 0 | 9 / 10 | 1 |
| [rescueTower](../dev/evidence/logic/rescueTower.json) | Complete | 116 | 1.933 | 1.933 | 100 | 0 | 4 / 4 | 0 |

Kurogane slammed on tick 125. All three clasps released within that single opening, on ticks 155, 194 and 245. The encounter completed with zero kills. The tower tanks released on ticks 29 and 67. An additional [tower tap test](../dev/evidence/logic/tower-taps.json) pressed and released L in the same tick at 0 and 30. Both shots registered, the tanks released on ticks 25 and 63 and the encounter completed on tick 112 (1.867 s, 100 HP, zero kills).

### Traversal, hazards and solid objects

| Evidence | Inputs | Observed control behavior |
| --- | --- | --- |
| [Backward shutter](../dev/evidence/logic/backward-smoke.json) | `paperGuard` W for 74 ticks, idle 12, S and tap Shift at 86, hold S 24 ticks | At z = 1.75 the shutter opened on press and wave 1 began. Minimum z stayed 1.75, end z = 6.274. The player never crossed the plane at 1.5. |
| [Forward comparison](../dev/evidence/logic/forward-smoke.json) | Repeat with W and Shift | Opened immediately and crossed to z = −2.776. |
| [Fire, no guard](../dev/evidence/logic/fire-none.json) | `burningPier` W+A into the first flame | Contact tick 42. Damage 7, HP 93, zero Focus. |
| [Fire, held guard](../dev/evidence/logic/fire-held.json) | Same approach, Q from tick 0 | Contact tick 92. Damage 1.54, HP 98.46, zero Focus. Guard changes travel speed. |
| [Fire, timed guard](../dev/evidence/logic/fire-timed.json) | Same approach, Q at tick 38 | Contact tick 43. Zero damage, 100 HP, one perfect guard and 25 Focus. Nearest enemy was 8.044 units away. |
| [Hall desk](../dev/evidence/logic/hall-desk.json) | `duel` W from spawn through tick 259 | Entered footprint at 243, near center at 251 (x −0.049, z −13.399), exited at 259. Feet y = 0 under desk top y = 0.975. |
| [Market counter](../dev/evidence/logic/market-counter.json) | `tokens` W 30 ticks, D 125 | Entered footprint at 115, near center at 122 (x 9.556, z 6.06). Feet y = 0 under top y = 0.845. Still inside at x = 10.25 when the check stopped. |

Furniture tests cast a downward ray at each modeled top to confirm the mesh. The recorded overlap is the actor origin inside the footprint at ground height. The market result establishes penetration only. These probes stop after the observation and do not claim chapter completion.

## Story graph

[All chains, decisions, unmet requirements and node counts](../dev/evidence/logic/graph.json) · **PASS**. Original 50 nodes and nine legal routes. Observed 50 nodes, all reachable, and nine legal routes. There are 26 scenes, 15 runs, three choices, three quizzes and three endings. No missing destination, unreachable node, invalid quiz answer or cycle was detected.

The traversal starts at `opening`, copies choice flags along each branch, filters every option by all `requires` keys and follows the correct answer at each quiz. It treats runs as edges. It excludes retries and menu navigation. **This is a graph walk. No full playthrough or ending is established by it.**

| Harbor choice | Tomoe choice | Legal endings | Count |
| --- | --- | --- | ---: |
| Crews | Public testimony | Shared, Keeper, Silence | 3 |
| Crews | Signed confession | Keeper, Silence | 2 |
| Signal tower | Public testimony | Keeper, Silence | 2 |
| Signal tower | Signed confession | Keeper, Silence | 2 |

`harborTurn` sets `crews` and `testimony` sets the testimony flag. At `lastChoice`, Shared requires both. The walker recorded three rejected Shared branches. Shared has one route, Keeper four and Silence four.

### Story and control discrepancies

The [treatment](../output/pdf/Astra-The-Bell-of-Two-Shores.pdf) (pp. 6 and 12) and [comic](../output/pdf/Astra-The-Bell-of-Two-Shores-Comic.pdf) (pp. 5–8) guide the intended Chapter I journey and ending rules. The choice requirements agree. Chapter I currently follows `arrival` → `lamp` → `bellRings` → `gateFight` → `twoKnocks` → `debt`.

- The skiff Hurry, docking, festival climb and Tomoe’s omission are compressed into the opening illustrated exchange. The lamp interaction directs the player to a shrine. The comic asks the player to speak to a clerk and take the lamp down to the water.
- Day gate and night gate are separately spawned flat encounters. The ascent, Nao holding the gate, sleeve pin and approach to Mira do not form a continuous playable route. The arrow and reunion are narrated.
- The two knocks and answering scrape survive in the script. The cue table has no distinct knock-and-scrape sequence. No dialogue, signal, character identity, choice or ending was changed.

## Rendered evidence

**PASS for evidence collection.** Six full-page PNGs show the actual HTML HUD over the live WebGL view. I inspected all six images and sampled the recorded clip. Each still uses a fresh checkpoint at the original spawn, no control inputs and 90 rendered ticks of 1/60 s. After 1.5 simulation seconds, the observer holds the frame and waits for temporary banners to clear. The normal camera has 54° vertical FOV, yaw 0 and pitch 0.24 radians. The camera is at (1, 2.6036, 13.1072) except for Kurogane’s arena at (1, 2.6036, 9.3072).

The browser reported ANGLE on Intel UHD Graphics (0x0000A78B), D3D11, WebGL 2.0. The game’s software-renderer flag was false. The captures use **Standard, High, reduced motion off, normal camera, DPR 1**. At **1920 × 1080** CSS and output size, the main WebGL buffer was **1580 × 889**. The High preset caps the width at 1580. The mirror target was **512 × 288** and the directional shadow map was **1536 × 1536**. Each fixed sample contained 90 main renders, 90 shadow renders and 30 reflections, excluding entry.

The first three numeric columns give median draw calls / triangles per occurrence. The final two give p50 / p95 milliseconds. Each JSON links by filename to the adjacent raw frame data. The table uses the working copy run throughout.

| View and stage | Main | Reflection | Shadow | Frame start interval | Arena tick incl. draw |
| --- | ---: | ---: | ---: | ---: | ---: |
| [moor](../dev/evidence/browser/moor.png) · [storm log](../dev/evidence/browser/moor.json) | 123 / 175,204 | 113 / 174,820 | 97 / 180,654 | 54.7 / 85.4 | 7.6 / 14.9 |
| [lamp](../dev/evidence/browser/lamp.png) · [gate log](../dev/evidence/browser/lamp.json) | 115 / 332,316 | 107 / 346,626 | 94 / 350,526 | 72.5 / 124.6 | 7.2 / 17.5 |
| [gateFight](../dev/evidence/browser/gateFight.png) · [gateNight log](../dev/evidence/browser/gateFight.json) | 148 / 381,288 | 140 / 395,598 | 124 / 399,258 | 54.6 / 80.8 | 8.2 / 20.8 |
| [paperGuard](../dev/evidence/browser/paperGuard.png) · [market log](../dev/evidence/browser/paperGuard.json) | 94 / 116,806 | 91 / 116,516 | 72 / 120,338 | 36.0 / 59.9 | 5.7 / 13.6 |
| [duel](../dev/evidence/browser/duel.png) · [hall log](../dev/evidence/browser/duel.json) | 75 / 60,216 | 66 / 59,840 | 54 / 58,816 | 29.8 / 56.5 | 5.3 / 13.1 |
| [oniFight](../dev/evidence/browser/oniFight.png) · [bell log](../dev/evidence/browser/oniFight.json) | 119 / 151,380 | 116 / 152,086 | 95 / 160,070 | 39.5 / 52.9 | 7.0 / 19.9 |
| [Live gate clip](../dev/evidence/browser/walk-turn-stop-fight.mp4) · [log](../dev/evidence/browser/walk-turn-stop-fight.json) | 119 / 351,320 | 101 / 351,900 | 124 / 399,258 | 63.6 / 82.7 | 10.4 / 19.7 |

**Measurement limits.** [observe.js](../dev/baseline/observe.js) uses `performance.now()` for consecutive tick starts and CPU wall time around ticks and render calls, including driver waits. Percentiles use nearest rank. Initial entry is reported separately. Renderer counters are read after each camera render. Shadow counts come from the delta inside the shadow call before r128 resets its counters. Main submission time already includes the nested shadow work. Adding their durations would double-count it. The logs also include point and line counts.

Headless scheduling, driver waits, host load and video recording affect these intervals. No GPU timers or display presentation times were measured. The README’s earlier 900 × 506 test uses a different setup. The 4 GB RTX 3050 laptop target of steady 60 fps at 1080p output is **unmeasured**. Software-rendered runs can verify behavior and framing only.

### Continuous input recording

[Watch the gate sequence](../dev/evidence/browser/walk-turn-stop-fight.mp4) · [Inputs, cues and outcome](../dev/evidence/browser/walk-turn-stop-fight.json) · [143 live frames](../dev/evidence/browser/walk-turn-stop-fight-frames.json)

The silent H.264 viewport recording includes the menu and actual HUD. It runs 12.96 s at 25 encoded frames/s, 324 video frames. The game used its native animation loop with 143 sampled main passes, 143 shadows and 47 reflections. No fixed simulation clock was imposed on this clip. The video frame rate is an encoding setting.

| Seconds from Arena.enter | Input and observed result |
| --- | --- |
| 2.661–4.126 | Hold W. Right-drag 74 px across and 12 px down from 3.233 to 3.922. Yaw reached −0.444 rad. Release W. |
| 4.305–5.295 | Speed dropped below 0.15. Toggle F at 4.752, hold Q from 4.759 to 5.295. Guard cue at 5.096. |
| 5.299–9.634 | Tap J, J, K, J, K, J, J, K. First hit at 5.468. Heavy cue at 9.937. |
| 10.416–10.804 | Hold and release L. No bow launch cue in this live sample. |

The recording ended in wave 1 with one kill, 53.14 HP, zero parries and the fight still active. The [ZIP replay](../dev/evidence/archive-browser/walk-turn-stop-fight.json) reached wave 2 with three kills and 97 HP. Real-time key delivery varies with frame timing. The live check requires observable walk, turn, stop and contact. The deterministic bow tests above supply the exact combat comparison.

## Ranked fixes for a later stage

1. **Make bow success depend on the encounter.** Short repeated releases cleared five Standard fights without movement. A pair of instantaneous taps solved the tower. Review `fireBow` targeting, draw strength, target exposure and clasp eligibility. Test charge, aim and distinct boss openings on Standard while preserving Story assistance.
2. **Make collision and objective triggers agree with visible geometry.** Tie the desk and counter to matching solid footprints and require an actual forward crossing for the shutter. Recheck both dodge directions and both ground paths. Relevant code is `World` stage detail, `places.detail`, `Arena.move` and `Arena.dodge`.
3. **Separate floor fire from parryable attacks.** The hazard calls `takeDamage(7)` without an attacker and still enters the guard reward path. Distinguish the damage source before awarding Focus or a parry. Recheck all three fire cases and ordinary weapon parries.

## Handoff and rollback

The initial capture verifier failed with a missing `frames` key after serializing the raw frames separately. Passing the retained list into the verifier fixed the development code. Both full runs subsequently passed. No final harness check remains failed. The observed bow, shutter, fire and furniture issues are deliberately retained in the reference fixture. A full playthrough, listening test, visual approval and target-device benchmark remain open.

**Files added**

- [This record](production.md), [inventory notes](asset-inventory.md), the [CSV](../dev/evidence/assets.csv) and [development evidence](../dev/evidence/) including the source scan, reports, individual traces, images, clip and replay comparison.
- [run.py](../dev/baseline/run.py), [simulate.cjs](../dev/baseline/simulate.cjs), [browser_checks.py](../dev/baseline/browser_checks.py), [observe.js](../dev/baseline/observe.js), [control.json](../dev/baseline/control.json) and [expected.json](../dev/baseline/expected.json). None is loaded by the game.
- Scratch copies, trial recordings and inspection sheets under `tmp/baseline-audit/` and `tmp/baseline-runs/`. Keep these, `dev/` and this documentation outside the shipping archive.

**Safe rollback.** Open the unchanged root entry point to play as before. To retire this stage, move only the listed additions and this stage’s scratch directories to an archive outside the game after checking for later work. Leave existing project files, browser storage and the supplied ZIP alone. If a separate known-good tree is needed, verify the ZIP digest above and extract it into a new empty folder. Never overwrite a working tree or refresh the expected fixture from a changed build.

## Combat shortcuts

**PASS for the requested combat checks.** The five stationary Standard bow traces went from five wins to zero. Every playable node was completed separately on both difficulties and replayed from recorded inputs. The full campaign, player difficulty ratings and RTX 3050 performance remain unmeasured.

[Watch the three-slam win](../dev/combat/evidence/browser/three-slams-gameplay.mp4) · [First failing tests](../dev/combat/evidence/failing-first.json) · [78 final checks](../dev/combat/evidence/logic/report.json) · [Working tree fingerprints](../dev/combat/evidence/browser/working.json)

### Run this stage

From the game root, with the tools listed in the control record, run the following commands separately.

```powershell
node dev/combat/run.cjs
python dev/combat/browser.py
```

The first command runs the original input script, checks the new acceptance criteria and saves the input histories for all 30 wins. The second compares the verified control ZIP and development build in separate offline Playwright contexts. It records live footage, tests startup and checks an old-format save. Both write fresh directories under `tmp/combat-runs/` and print their paths. The retained evidence under `dev/combat/evidence/` is separate. For the original reference only, use `python dev/baseline/run.py --control`. Running the old fingerprint check on the changed development tree will flag intentional differences.

### Playing and engineering decisions

- **Bow.** Hold L, drag with the right mouse button or swipe to aim, then release at **Ready**. An open sight shows manual aim. A closed diamond shows assistance. Hold to 0.70 s for maximum charge. Releasing before 0.22 s cancels by default. Settings → Short bow taps in Story → Finish draw waits for the minimum and fires if uninterrupted. Settings → Bow aim assist can disable correction on either difficulty.
- **Commitment.** The player's single action is idle, guard, draw, release, recovery, melee, dodge, stun or dead. Only idle, guard and draw accept a fresh combat action. Melee owns its one buffered strike. Draw can be interrupted. Release occupies the first 0.07 s of a 0.38 s commitment. Timings use simulation time, including hit stop. A held key cannot silently restart a guard or draw. Pause, blur, touch cancellation and death clear pending input. A committed move resumes after pause with its remaining time.
- **Aim and travel.** Standard assist requires a visible candidate within 0.07 rad of aim and 0.15 in aspect-corrected projection distance. Story allows 0.29 rad and 0.49. Both check sight from the bow and camera. Arrows carry their launch velocity and gravity. Unassisted aim is zeroed at 16 world units. Each substep sweeps the travelled segment and sorts ground, solid scenery, cover volumes, actors and objectives by entry time. Bodies use bounded upright cylinders, objectives use spheres. Returning rings can pass through distinct opponents before hitting cover.
- **Kurogane.** Each slam exposes the first remaining clasp for 2.25 s on Standard or 2.80 s on Story. The active ring brightens, faces the player and shows its remaining time in the mission hint. A shot must be eligible at launch and hit the correct clasp during the same unused opening. The first valid hit spends it. A miss keeps the current clasp available until the timer expires. The next slam reopens that clasp. The tower uses ordered targets without a slam requirement.
- **Guard.** Q must be active and facing the impact within 1.24 rad on Standard or 1.48 rad on Story. A fresh guard can parry a front melee blow for 0.29 s. Projectiles use their incoming direction and can be blocked without a parry reward. Waves and fire bypass guard. Jump or dodge the wave. The lamp checks the active guard action.
- **Shutter.** Mira must cross from the positive z side in a forward smoke step. The crossing is interpolated against the shutter at z = 1.5, within 1.8 units of its center and no more than 0.45 above the deck. Pressing Shift near it cannot open it by itself.

The first gate windup began at 2.950 arena seconds on both profiles. At tick 177, start L. After 32 more ticks, Q interrupted the draw and parried on both difficulties. Shift at the same moment avoided damage. In the release test, let go after 14 ticks and press Q 26 ticks later. The shot landed and the fresh guard parried on both profiles. These measured windows supported keeping the requested 0.22 / 0.38 s timings. Enemy HP and windups were unchanged.

### Original inputs and adversarial cases

Each Standard trace starts fresh, presses L for ticks 0–4 of every 30, releases before tick 5 and stops on result or 3,000 ticks. The linked logs retain all input edges. All five produced zero shots and zero kills.

| Trace | Previous result | Current result | Elapsed s | End HP | Openings |
| --- | --- | --- | ---: | ---: | ---: |
| [gateFight](../dev/combat/evidence/logic/original-inputs/gateFight.json) | Win | Death | 14.500 | 0 | 0 |
| [duel](../dev/combat/evidence/logic/original-inputs/duel.json) | Win | Timeout | 50.000 | 82 | 0 |
| [escort](../dev/combat/evidence/logic/original-inputs/escort.json) | Win | Death | 13.917 | 0 | 0 |
| [stairs](../dev/combat/evidence/logic/original-inputs/stairs.json) | Win | Death | 14.833 | 0 | 0 |
| [oniFight](../dev/combat/evidence/logic/original-inputs/oniFight.json) | Win | Death | 19.100 | 0 | 5 |

- [Repeated tower taps](../dev/combat/evidence/logic/original-inputs/rescueTower.json) and [two instantaneous taps](../dev/combat/evidence/logic/original-inputs/tower-taps.json) timed out without a launch. A manual shot from 24.795 units with assistance off and 6 px of upward aim hit an exposed clasp.
- [Unguarded fire](../dev/combat/evidence/logic/original-inputs/fire-none.json), [held Q](../dev/combat/evidence/logic/original-inputs/fire-held.json) and [Q at tick 38](../dev/combat/evidence/logic/original-inputs/fire-timed.json) each cost 7 HP, leaving 93 HP, zero parries and zero Focus.
- W for 74 ticks, idle for 12, then [S + Shift](../dev/combat/evidence/logic/original-inputs/backward-smoke.json) failed to open the shutter, ending at z = 6.274. [W + Shift](../dev/combat/evidence/logic/original-inputs/forward-smoke.json) crossed to z = −2.776 and started wave 1. A side approach outside the opening failed.
- [Mechanics checks](../dev/combat/mechanics.cjs) cover high, low, off-axis and disabled-assist shots, cover and target order in a single step, a shielding enemy, covered, premature, expired, duplicate and out-of-order clasp impacts, and retry after expiry. They also exercise repeated keys, stunned release, held guard during melee and recovery, rear impacts, projectile direction, waves, fire, death and interrupted queues. Some isolated tests inject cover, spawn projectiles or call the damage handler to control contact geometry. These cases are excluded from the encounter wins.
- The [graph walk](../dev/combat/evidence/logic/original-inputs/graph.json) still finds 50 reachable nodes and nine legal routes. Neither the story script nor the ending requirements changed.

### Encounter completions

The [input driver](../dev/combat/play.cjs) reads current positions and telegraphs. It uses only `Arena.input` and `Arena.pointer` at 1/60 s with rendering disabled. No positions, HP, damage or success flags are set by the driver. It follows objectives, closes distance for J/J/K chains, throws Mira’s ring, aims at each tank and jumps the three waves before firing. Each recording was replayed in a new arena with no feedback decisions. All 30 event histories and outcomes matched exactly.

Each cell links the input trace and gives **elapsed seconds / remaining HP / kills / bow shots**. These are separate encounter starts, with no claim of a continuous playthrough.

| Encounter | Standard | Story |
| --- | --- | --- |
| `moor` | [3.167 / 100 / 0 / 0](../dev/combat/evidence/logic/standard-moor.json) | [3.167 / 100 / 0 / 0](../dev/combat/evidence/logic/story-moor.json) |
| `lamp` | [2.750 / 100 / 0 / 0](../dev/combat/evidence/logic/standard-lamp.json) | [2.750 / 100 / 0 / 0](../dev/combat/evidence/logic/story-lamp.json) |
| `gateFight` | [13.050 / 100 / 6 / 0](../dev/combat/evidence/logic/standard-gateFight.json) | [15.133 / 96.4 / 6 / 0](../dev/combat/evidence/logic/story-gateFight.json) |
| `burningPier` | [10.967 / 84 / 3 / 0](../dev/combat/evidence/logic/standard-burningPier.json) | [10.533 / 100 / 3 / 0](../dev/combat/evidence/logic/story-burningPier.json) |
| `rescueCrews` | [8.633 / 97 / 2 / 0](../dev/combat/evidence/logic/standard-rescueCrews.json) | [8.950 / 100 / 2 / 0](../dev/combat/evidence/logic/story-rescueCrews.json) |
| `rescueTower` | [3.083 / 100 / 0 / 2](../dev/combat/evidence/logic/standard-rescueTower.json) | [3.083 / 100 / 0 / 2](../dev/combat/evidence/logic/story-rescueTower.json) |
| `paperGuard` | [10.067 / 92 / 5 / 0](../dev/combat/evidence/logic/standard-paperGuard.json) | [9.633 / 100 / 5 / 0](../dev/combat/evidence/logic/story-paperGuard.json) |
| `tokens` | [6.933 / 100 / 0 / 0](../dev/combat/evidence/logic/standard-tokens.json) | [6.933 / 100 / 0 / 0](../dev/combat/evidence/logic/story-tokens.json) |
| `duel` | [6.667 / 86 / 1 / 0](../dev/combat/evidence/logic/standard-duel.json) | [7.317 / 97.92 / 1 / 0](../dev/combat/evidence/logic/story-duel.json) |
| `escort` | [11.617 / 57 / 3 / 0](../dev/combat/evidence/logic/standard-escort.json) | [13.050 / 93.76 / 3 / 0](../dev/combat/evidence/logic/story-escort.json) |
| `tidalSteps` | [4.850 / 100 / 0 / 0](../dev/combat/evidence/logic/standard-tidalSteps.json) | [4.850 / 100 / 0 / 0](../dev/combat/evidence/logic/story-tidalSteps.json) |
| `astra` | [4.850 / 100 / 0 / 0](../dev/combat/evidence/logic/standard-astra.json) | [4.850 / 100 / 0 / 0](../dev/combat/evidence/logic/story-astra.json) |
| `stairs` | [12.033 / 84 / 6 / 0](../dev/combat/evidence/logic/standard-stairs.json) | [13.900 / 100 / 6 / 0](../dev/combat/evidence/logic/story-stairs.json) |
| `oniFight` | [13.183 / 100 / 0 / 3](../dev/combat/evidence/logic/standard-oniFight.json) | [13.817 / 100 / 0 / 3](../dev/combat/evidence/logic/story-oniFight.json) |
| `flame` | [6.933 / 100 / 0 / 0](../dev/combat/evidence/logic/standard-flame.json) | [6.933 / 100 / 0 / 0](../dev/combat/evidence/logic/story-flame.json) |

The Standard boss trace held A through tick 54 to clear the boss’s silhouette. Jumps occurred at 152, 398 and 644. The 25-tick draws started at 191, 437 and 683, with releases at 216, 462 and 708. Both difficulties required three distinct slams and three shots. The tower cleared with two aimed releases on each difficulty.

### Browser proof

The [second full browser run](../dev/combat/evidence/browser/repeat.json) verified the same development fingerprint. Both tower and boss wins repeated at 100 HP. The second live gate sample ended in wave 1 at 53.14 HP with one kill. Real-time input and render cadence vary. The recordings and timings below describe the first samples.

All recorded cases opened a local copy offline with disposable profiles. [Offline entry](../dev/combat/evidence/browser/offline.json) exercised Play, Continue, restart, Chronicle and New Story. The [settings check](../dev/combat/evidence/browser/settings.json) loaded a previous-format save, changed both new options in Settings, reloaded, and verified the previous preferences, cursor, choices, chapter snapshots, endings and counters. The captured runs had no page exceptions, console errors, warnings, failed requests or external requests.

| Matched views | Control | Development | Sampling |
| --- | --- | --- | --- |
| Tower | [PNG](../dev/combat/evidence/browser/before-rescueTower.png) · [log](../dev/combat/evidence/browser/before-rescueTower.json) | [PNG](../dev/combat/evidence/browser/after-rescueTower.png) · [log](../dev/combat/evidence/browser/after-rescueTower.json) | Tick 100, 100 main, 100 shadow, 33 reflection |
| First opening | [PNG](../dev/combat/evidence/browser/before-oniFight.png) · [log](../dev/combat/evidence/browser/before-oniFight.json) | [PNG](../dev/combat/evidence/browser/after-oniFight.png) · [log](../dev/combat/evidence/browser/after-oniFight.json) | Tick 148, 148 main, 148 shadow, 49 reflection |

Each pair aimed and held L for the final 34 ticks. Camera, target, pitch, yaw, output, buffer and existing settings matched. The new defaults are assist enabled and short taps cancelled. I inspected both pairs and sampled all three live recordings. The videos are continuous silent browser captures with the original HUD during gameplay. The completed tower and boss logs sample HUD visibility again after transition into the following scene, when it is hidden.

- [Standard boss win from first visible gameplay](../dev/combat/evidence/browser/three-slams-gameplay.mp4) · [Full capture](../dev/combat/evidence/browser/three-slams.mp4) · [Inputs and passes](../dev/combat/evidence/browser/three-slams.json). Browser keyboard and right-drag input. Slams occurred at 2.020, 6.148 and 10.264 arena seconds. Jump at 2.503, 6.656 and 10.756. Release L at 3.203, 7.323 and 11.456. Contacts at 3.665, 7.990 and 12.014 each closed the window. Completed with 100 HP. The full recording is 21.00 s including the menu and loading veil. The 13.92 s viewing copy removes the first 7.08 s only. No gameplay was cut or retimed.
- [Tower](../dev/combat/evidence/browser/tower.mp4) · [Inputs and passes](../dev/combat/evidence/browser/tower.json). A paused draw and a simulated window blur each returned to idle with zero arrows. Two subsequent aimed releases opened both tanks. Completed with 100 HP.
- [Gate walk, turn, stop and fight](../dev/combat/evidence/browser/walk-turn-stop-fight.mp4) · [Inputs and passes](../dev/combat/evidence/browser/walk-turn-stop-fight.json). W from 1.307 to 2.568 s after entry with right-drag, F, Q, J J K J K J J K, L from 8.539 to 8.924. Reached wave 2 with three kills and 100 HP. This clip ends during combat.

Chromium 158 on Intel UHD via ANGLE D3D11, WebGL 2, Standard, High, normal camera, DPR 1. Output 1920 × 1080, main 1580 × 889, shadow 1536 × 1536 and reflection 512 × 288. Live main / shadow / reflection counts were 261 / 261 / 87 for the boss, 82 / 82 / 27 for the tower and 158 / 158 / 52 at the gate. The observer measured CPU wall time with `performance.now()` as in the control. Video encoding at 25 fps does not measure frame delivery. The capture host is outside the specified target and there were no GPU timers.

### Failures, scope and rollback

- Before gameplay edits, 33 of the first 38 assertions failed on the verified original. These included missing state support, repeated bow wins, instant shutter activation, perfect guard on fire and invalid objective credit. After the first repair pass two tower checks still failed. A movement cylinder reached above the visible ferry and blocked a legitimate arrow. Limiting the slip volumes to hull height leaves higher cover to the ferry mesh. Both tests now pass.
- The first image comparison treated the new settings as drift. The verifier now checks the original fields and the new defaults explicitly. The earlier fixture, script order, save keys, story, HP values and control ZIP are intact. No art or content was added.
- **Remaining work.** The desk and counter still need movement collision work in a later stage. Projectile checks here do not change walking collision. Flight uses gravity-integrated short line segments with static mesh tests and simplified body volumes. Physical touch devices, manual play balance, a continuous Chapter I run and target laptop performance are unverified. The tower markers still use the supplied symbolic rings.
- **Changed files.** [arena.js](../engine/arena.js) owns actions, aiming, impacts, guard, smoke and objectives. [world.js](../engine/world.js) and [places.js](../engine/places.js) supply projectile queries and ferry heights. [app.js](../engine/app.js), [index.html](../index.html) and [style.css](../style.css) provide controls, preferences and the sight. Development-only additions are the [runner](../dev/combat/run.cjs), [arena harness](../dev/combat/harness.cjs), [mechanics cases](../dev/combat/mechanics.cjs), [win and replay driver](../dev/combat/play.cjs), [browser checks](../dev/combat/browser.py) and [evidence](../dev/combat/evidence/). This record was updated. Keep `dev/` and `tmp/` outside the shipping bundle.
- **Safe rollback.** Verify the original ZIP digest in the control section, then extract into a fresh folder and open its `index.html`. For a selective rollback, back up the current tree first. Compare the six changed paths against the [development manifest](../dev/combat/evidence/browser/working.json) and [control manifest](../dev/combat/evidence/browser/archive.json). Restore only those files if they have no later edits, otherwise merge the changes manually. No browser data needs to be cleared.

## Chapter I greybox

**PASS for the requested greybox checks.** Both routes work in the offline game. The development build starts with the original layout. Select **Settings → Chapter I greybox → Done**, then enter or restart the Chapter I lamp or gate fight checkpoint. An unlocked Chapter I can also be replayed from the Chronicle. Press **G** during play to toggle collision and navigation. The ordinary third-person camera remains in control. The side camera exists only in the capture script.

- [Route plan and heights](../dev/greybox/evidence/logic/plan.png) · [Vector plan](../dev/greybox/evidence/logic/plan.svg) · [Level data](../dev/greybox/evidence/logic/level.json)
- [Player view](../dev/greybox/evidence/views/walk.mp4) · [Side view with overlay](../dev/greybox/evidence/views/side-overlay.mp4) · [Same side view without overlay](../dev/greybox/evidence/views/side.mp4)
- [24 passing checks](../dev/greybox/evidence/logic/checks.json) · [78 passing combat regressions](../dev/greybox/evidence/combat.json) · [Build fingerprints](../dev/greybox/evidence/views/source.json)

### Reproduce the checks

Use PowerShell in the folder containing `index.html`. The Node checks require no package install. The diagram and captures used Python 3.12.10, Playwright 1.65.1 with local Chromium, and FFmpeg 9.1 with ffprobe. Node was v24.11.1. All captures and results go to fresh directories under `tmp/`. Keep `dev/`, `tmp/` and these notes outside the playable distribution.

```powershell
node dev/greybox/check.cjs
$run = Get-ChildItem -LiteralPath tmp/greybox-runs -Directory -Filter 'run-*' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
python dev/greybox/plan.py $run.FullName
node dev/combat/run.cjs
python dev/greybox/capture.py
```

Use `python dev/greybox/capture.py --stills` for frames alone. The [plan generator](../dev/greybox/plan.py) reads the level export and both recorded walks. A repeat run reproduced every greybox test JSON file byte for byte. The development [checks](../dev/greybox/check.cjs) use the existing [arena harness](../dev/combat/harness.cjs) with 1/60 s ticks, normal controls, no rendering, no actor teleports and unchanged damage. Separate geometry probes use temporary vectors to test invalid locations, recovery, large displacement, prop approach and path coverage. The [capture driver](../dev/greybox/capture.py) and [input replay](../dev/greybox/replay.js) use a fresh offline file copy and a new browser context per view. Each checkpoint is seeded only inside that disposable context. The driver uses the actual Settings checkbox, Continue, G where specified and the game HUD.

### Layout and shared queries

The authored axes are east +X, up +Y and north −Z. Lengths are metres. Water sits at −0.30. The deck of Hurry starts at (−6.60, 0.45, 17.55). The 5 m gangway climbs from 0.45 to 1.50. Turn right before the angled rope rack. Three 6 m wide treads rise 0.20 each to 1.70, 1.90 and 2.10. Each tread runs 1 m. Continuing east instead leads to a lower path and a 3 m ramp at 20% grade. Both paths enter the 16 × 11 m court. The lamp is at (1, 2.10, −7.25) with 2.18 m reach. The red gate stands at Z = −13. A low screen to the west leaves the central fight lane open.

- [places.js](../engine/places.js) supplies 11 walkable patches, 66 oriented solids including edge runs and lamps, 23 navigation points, 32 links, hero and wave spawns and the lamp interaction. The blockout meshes follow the same patch heights and grades. The overlay draws cyan surfaces and normals, coral solids, lime navigation, gold spawns and interaction range, and white actor capsules. The hall desk and all ten market counters use separate furniture colliders in either setting.
- [world.js](../engine/world.js) exposes `world.space` for support, prop tops, placement, sweeps, movement, traces and steering. A 0.34 m radius, 1.90 m tall upright capsule uses swept faces and rounded corners, up to four sliding contacts and support samples at most 0.12 m apart. Steps are capped at 0.24 m and slopes at 30°. Invalid ground recovers to the last supported point or a checked spawn. Shore edges stop bodies even in a jump. Camera and arrows use the visible finite heights. The camera tests its damped boom against surfaces and solids. Authored navigation links are clearance tested, with shortest distances precomputed and live endpoints checked against the same geometry.
- [arena.js](../engine/arena.js) uses the layout for player and enemy feet, jumps, landings, crowd movement, spawns, marker height, interactions, rings, shock effects, cover and arrow flight. The raised ground receives the existing character shadows. Other stages retain flat support, their original limits and scenery queries, with the two furniture additions. [app.js](../engine/app.js) exposes the opt-in and G. No save keys, actor scale, art files, story IDs, choices or endings changed.
- The approved story still advances from `lamp` through `bellRings` to `gateFight` and `twoKnocks`. The night encounter starts on the lamp side of the court. The story transition and checkpoint boundaries remain. No new continuous story sequence or final environment art was added.

### Observed results

| Check | Result |
| --- | --- |
| Outbound and return | [Steps out, ramp back](../dev/greybox/evidence/logic/stairs.json) and [ramp out, steps back](../dev/greybox/evidence/logic/ramp.json) both returned to Hurry before another ascent and a successful E interaction. First approaches measured 30.81 and 44.79 horizontal metres to the interaction stop. |
| Water and rails | W+D slid 1.08 m along the jetty with X held at −4.6151. A diagonal W+A dodge and jump landed at (−8.5849, 0.45, 10.5666). Running and jumping at the court rail stopped at X = 9.5849. A separate 35 m sweep stopped there too. |
| Supports and spawning | Gangway normal (0, 0.9787, 0.2055). The 0.20 m step was accepted, a 0.40 m change and 45° normal rejected. Occupied spawns relocated, an unreachable spawn failed explicitly and an invalid test point recovered to (−6.5, 0.45, 12). All 31,784 valid standing samples on a 0.10 m floor grid had a direct link into the connected graph. |
| Camera and reveal | Five rays across the lintel struck the post at tick 112. All five hit the gate again at 202 and 304. A 360° orbit near the west gate support shortened the boom to 0.866 m and recovered to 4.119 m without an intervening solid in the tested sight segment. |
| Cover | From the same court location, face west, hold L for 24 ticks and release. [Level aim](../dev/greybox/evidence/logic/clear.json) cleared the 0.77 m screen. [Downward aim](../dev/greybox/evidence/logic/blocked.json) hit the angled screen on the fourth flight tick. A separate jump landed on top at Y = 2.87 and walked off. |
| Pursuit | [Input and all three enemy tracks](../dev/greybox/evidence/logic/pursuit.json). Hold S on ticks 0–75, A on 94–168 and S on 187–339. All three crossed each tread and reached the jetty. The largest single height change was 0.20 m. One reached Hurry and Arun had 89 HP by tick 538. Additional side and stern rail retreats also ended in enemy contact. |
| Furniture | Arun walked into the desk in the hall and stopped at Z = −12.2349. A jump peaked at 0.9183 and landed clear of the desk. Mira stopped against a counter at X = 8.3649, jumped onto its 0.845 m top and walked back down to floor level. |
| Gate combat | Select a target every 12 ticks, approach with W and pointer turns beyond 1.98 m, release W in range and request J, J, K in sequence on eligible 24-tick beats. First J at tick 96 and first K at 144. [Standard](../dev/greybox/evidence/logic/gate-standard.json) completed at tick 580 with six kills and 97 HP. [Story](../dev/greybox/evidence/logic/gate-story.json) completed at 552 with six kills and 100 HP. The logs include every input and the distinct arena clock during hit stops. |
| Compatibility | The original lamp layout still completed. Switching between both layouts, gate night, market, hall and boss in one session selected the correct geometry. The earlier 78 combat checks passed separately with the original layout. |

### Recorded views

The walk starts with W on ticks 0–152, D on 171–245 and W on 264–340. E is pressed and released at 359. All three walks record identical positions, ground IDs and grounded flags through tick 398. All finish with the lamp lit. The first 358 movement ticks also match the Node stairs trace to four decimal places. [Player trace](../dev/greybox/evidence/views/walk.json) · [Side trace](../dev/greybox/evidence/views/side.json) · [Overlay trace](../dev/greybox/evidence/views/side-overlay.json)

- [Original layout at entry](../dev/greybox/evidence/views/original-000.png) and [greybox at entry](../dev/greybox/evidence/views/walk-000.png) use the same checkpoint, preset and starting camera settings. The spawn locations differ by design. [Post](../dev/greybox/evidence/views/walk-112.png) · [Turn](../dev/greybox/evidence/views/walk-202.png) · [Stairs](../dev/greybox/evidence/views/walk-304.png) · [Lit lamp](../dev/greybox/evidence/views/walk-398.png)
- [Gangway with overlay](../dev/greybox/evidence/views/side-overlay-112.png) and [clean](../dev/greybox/evidence/views/side-112.png). [Steps with overlay](../dev/greybox/evidence/views/side-overlay-304.png) and [clean](../dev/greybox/evidence/views/side-304.png). [Night pursuit at tick 202](../dev/greybox/evidence/views/pursuit-202.png) and [actor heights](../dev/greybox/evidence/views/pursuit.json) show a runner at 1.70 on the first tread and two shades on the 2.10 apron.
- Chromium reported Intel UHD Graphics (ANGLE D3D11), High preset, 1580 × 889 internal buffer and 1920 × 1080 output. The greybox uses the main scene and directional shadow map, with the reflection pass and weather display disabled. The diagnostic camera draws an additional view for capture. Renderer counters in JSON describe the last render call only. Each silent clip contains 200 full-viewport samples at 30 fps over 6.67 s of fixed simulation. Real-time frame pacing and RTX 3050 performance remain unmeasured. No page errors, console warnings, failed requests or external requests were logged.

### Failed checks, limits and rollback

- [Eight of the initial nine checks failed](../dev/greybox/evidence/before-failed.json) on the pre-stage copy, including both furniture overlaps. The old lamp control passed. Early route tests struck a lantern or pedestal before reaching the intended rail. The test routes now target open sections of rail. An initial camera test also pushed too close during the turn. Moving the post to the gangway kept the sightline change and left room at the bend.
- A [jump against the desk](../dev/greybox/evidence/desk-jump-failed.json) exposed a rounded capsule edge clipping on descent. The vertical update now separates those contacts. [Two rail retreats](../dev/greybox/evidence/rail-failed.json) exposed excess clearance at live navigation endpoints. The live test now uses the body radius. [Exact contact](../dev/greybox/evidence/contact-failed.json) accepts endpoint roundoff and [standing on cover](../dev/greybox/evidence/cover-failed.json) gives pursuers a reachable approach beside the prop.
- **Limits.** This is a plain test layout. Support is sampled at the body root. The existing animated feet have no per-foot IK on individual treads. The route uses authored paths and static solids. This pass does not certify final animation, human play balance, every possible edge or a seamless campaign. The 4 GB RTX 3050 laptop test at 1080p and 60 fps remains outstanding.
- **Safe rollback.** Turn off the checkbox and restart for the old Chapter I layout. The independent furniture fixes remain active. For full code rollback, back up edits first. The [pre-stage archive](../dev/greybox/pre-greybox.zip) contains only the four changed engine files. Its SHA-256 is `663396fed98e210de458862df99670ef26ec45234190d1055abc04d236271d5f`. All four originals match the [previous development manifest](../dev/combat/evidence/browser/working.json). Extract into a separate copy and compare against the recorded post-stage hashes before replacing anything. Merge later work manually. The original game ZIP and baseline fixtures remain untouched.

## Movement and shoulder camera

**PASS for the deterministic trace and camera checks. PARTIAL for live display timing.** Across 30, 60 and 120 Hz schedules the greatest player-position difference at common samples was 0.000000 m at the logged precision. The live RTX 3050 A test submitted a changed view within two draws of each tested input. One 74.7 ms interval interrupted the run. A physical screen and input device were not instrumented.

### Try the controls

Open [index.html](../index.html) locally. For the measured route, enable **Chapter I greybox** in Settings before entering or restarting the gate fight. The new controls and timing also work with the original layout. The settings and progress keys are unchanged.

| Control | Effect |
| --- | --- |
| Right drag or swipe | Manual look. Movement beyond the dead zone releases soft lock. |
| M | Capture mouse look during play. Press M or Esc to release. Pause, blur and chapter changes also release capture. Right drag remains available if the browser refuses capture. |
| C | Swap left and right shoulders. |
| F and X | F toggles soft lock. X cycles living opponents within 21 m. The body can strafe independently of the view. A dodge keeps its initial direction and suspends lock steering. |
| Settings | Independent horizontal and vertical sensitivity, bow look multiplier and pointer dead zone in pixels. Defaults are 100%, 100%, 100% and 1 px. Reduced motion removes camera kick and shake. No gait bob drives the camera. |

[Settings](../dev/motion/evidence/live/controls.png) · [Left-shoulder aim](../dev/motion/evidence/live/aim.png) · [Browser control events](../dev/motion/evidence/live/controls.json)

### Why a fixed simulation

The [previous bounded steps](../dev/motion/evidence/before/result.json) divided each render interval into pieces of at most 25 ms. At 30 Hz that produced two 1/60 s steps per display, at 60 one and at 120 one 1/120 s step. Camera damping still ran once per display. At 120 Hz the enemy hit before the intended dodge and the retreat ended at 54 HP. The same keys ended at 87 HP at 30 and 60. This exceeded the 0.05 m tolerance. The [new measurements](../dev/motion/evidence/fixed/result.json) justify keeping a fixed simulation. The earlier build did not support C or X, so compare rates **within** each build.

| Build and schedule | Net displacement from spawn | Largest player delta vs own 60 Hz | Largest camera delta vs own 60 Hz | Final HP |
| --- | ---: | ---: | ---: | ---: |
| Previous 30 | 9.750 m | 0 m | 1.000 m | 87 |
| Previous 60 | 9.750 m | Reference | Reference | 87 |
| Previous 120 | 11.154 m | 3.955 m | 7.409 m | 54 |
| Fixed 30, 60 and 120 | 7.406 m | 0 m | 0 m | 89 |

All three fixed runs ended at (−0.258987, 1.500000, 1.623237) after 540 simulation ticks and 540 camera integrations. Eight hit-stop ticks gave 8.92 s of arena time over 9 s of active play. A 0.60 s pause brought each recording to 9.60 s. Net displacement measures start to finish. Summing the 60 Hz path gives 25.310 m. Sampling only every other point gives 25.148 m because the chords shorten bends.

### Matched input recordings

The offline browser recorded the actual viewport and HUD once per scheduled frame. The clocks below refer to playback time. Each silent movie uses the same [input tape](../dev/motion/evidence/fixed/inputs.json). Encoding a 120 fps replay does not establish real-time throughput.

| Schedule | Recording | Draw samples with lock, excluding pause | Samples with clipped sole or weapon | Frame data |
| --- | --- | ---: | ---: | --- |
| 30 | [288 frames](../dev/motion/evidence/views/30.mp4) | 81 | 0 | [30 Hz](../dev/motion/evidence/views/30.json) |
| 60 | [576 frames](../dev/motion/evidence/views/60.mp4) | 162 | 0 | [60 Hz](../dev/motion/evidence/views/60.json) |
| 120 | [1,152 frames](../dev/motion/evidence/views/120.mp4) | 324 | 0 | [120 Hz](../dev/motion/evidence/views/120.json) |

- Start with S. At 0.70 s turn 90° on the second step and use W, D and A to stop at the post. Swap shoulders at 2.83 s, turn a full circle from 3.10 to 4.27 s, then swap back. F at 4.50 s selects opponent 2. X at 4.77 s selects opponent 0. D and Shift at 4.93 s start the dodge. Measured yaw change during the locked dodge was zero.
- Jump at 5.47 s, pause at 5.67 s, resume at 6.27 s. J at 6.60 s, K at 6.90 s and J at 7.40 s drive the exchange. F at 7.80 s unlocks. L at 7.90 s arrives during committed melee and correctly fails to interrupt it. A separate free draw for 0.50 s and release produced one matching arrow at every rate. Finish with W then S. The trace ends during combat.
- [Turn before](../dev/motion/evidence/views/before-046.png) · [Turn after](../dev/motion/evidence/views/60-046.png) · [Dodge before](../dev/motion/evidence/views/before-310.png) · [Dodge after](../dev/motion/evidence/views/60-310.png) · [Pause](../dev/motion/evidence/views/60-360.png) · [Strike](../dev/motion/evidence/views/60-454.png) · [Reduced motion strike](../dev/motion/evidence/views/reduced-454.png)

### Camera, input and timing evidence

- [14 motion checks](../dev/motion/evidence/fixed/checks.json) cover control edges, the three rates, pause, aiming, contact, interpolation and motion reduction. A 400 ms hitch executed six ticks and dropped 300 ms. A repeated strike keydown produced one request. A paused release, held movement and commands issued during pause did not leak into play. Four additional press times per rate (0.1, 7.9, 8.6 and 15.4 ms) produced movement in one or two scheduled frames. Reversing an established run changed Z velocity from −6.121 to +1.547 m/s in two ticks. Releasing for 14 ticks reduced speed to 0.018 m/s.
- A 0.20 m camera sweep checks floors, oriented solids and height-limited obstacles. A second clearance check clips only the interpolated pose. No 0.16 m torso-to-camera test hit geometry on the recorded route. At 60 Hz the orbit boom ranged from 3.040 to 4.879 m. A stationary post test with alternating sub-threshold pointer noise had 0.000000 m radius spread over 120 ticks. On release it grew monotonically from 3.121 to 3.856 m by sample 15 and 4.131 m by sample 90. Camera-right vertical component stayed zero at recorded precision.
- The projection checks sampled heel and toe on both boot bones and the base and tip of the locked opponent’s weapon. Those points were inside the frame in all locked samples. Other fighters can still obscure part of the target. A close foreground rail fades around the player. The same rail still blocks bodies and arrows.
- [Reduced motion](../dev/motion/evidence/views/reduced.json) kept the same damage, hit-stop timing and 83 trail-bearing 60 Hz frames. Peak kick fell from 0.09915 m to zero. On the original prologue, [six main renders and two reflection renders](../dev/motion/evidence/live/quality.json) occurred with each motion setting. Both retained a 1536 shadow map and the High preset.
- [Live input log](../dev/motion/evidence/live/live.json) used a separate headless Chromium session with ANGLE D3D11 on the NVIDIA GeForce RTX 3050 A Laptop GPU. Windows reported 4,292,870,144 bytes of adapter memory. Output was 1920 × 1080, internal buffer 1580 × 889 on High. The greybox uses a main render and shadow map, without the original deck reflection pass. The browser launch requested the high-performance GPU for testing only. No system graphics preference changed.
- Over 288 live draw-start intervals following 12 warm-up draws, mean cadence was 59.38 Hz, median 16.65 ms, p95 17.90 ms and maximum 74.70 ms. One interval exceeded 25 ms near the first wave. No simulation time was discarded. The source of the hitch was not profiled. The short sample does not establish a sustained 60 fps or a full-game frame budget.

| Live key | Draws to first changed pose | DOM dispatch to draw submission |
| --- | ---: | ---: |
| S | 2 | 30.3 ms |
| A | 2 | 21.4 ms |
| D | 1 | 18.5 ms |
| W | 2 | 28.5 ms |
| Space | 1 | 14.1 ms |
| J | 1 | 18.2 ms |

The live probe drove browser keyboard events on the real animation-frame loop. It counted the first submitted draw with movement along the requested axis, a jump rise, or a melee pose and changed projected blade. Submission time is a CPU-side measurement. GPU completion, physical display scanout and hardware input delay remain unmeasured.

### Implementation and reproduction

- [app.js](../engine/app.js) timestamps keyboard, mouse and touch edges, handles pause and pointer capture, and exposes settings. [arena.js](../engine/arena.js) consumes events once at the nearest 60 Hz boundary, bounds catch-up at six steps and advances to the upper endpoint of each render interval. It blends roots, skeletons, held weapons, projectiles and the camera for intermediate displays and restores the authoritative pose before the next tick. Hit stop keeps combat at 40% speed for its timed ticks. Camera and input stay on real ticks. [actors.js](../engine/actors.js) blends stride and lateral steps from resolved travel.
- [world.js](../engine/world.js) handles viewport aspect and size, shoulder and lens transitions, instant boom retraction, delayed return, upright framing and separate quality choices. [places.js](../engine/places.js) supplies the foreground rail material. [README](../README.md) documents the controls. The existing story, local save keys, audio and assets are unchanged.
- Development tools are the [tape](../dev/motion/tape.js), [measurement driver](../dev/motion/measure.cjs), [checks](../dev/motion/checks.cjs), [browser observer](../dev/motion/replay.js), [capture runner](../dev/motion/capture.py) and [live probe](../dev/motion/live.py). Run from the project root with the existing Node, Python, Playwright Chromium, FFmpeg and ffprobe installation. The browser uses disposable offline copies and distinct test profiles. Run live timing without another capture in progress.

```powershell
python dev/motion/capture.py --before-logic
node dev/motion/measure.cjs
node dev/greybox/check.cjs
node dev/combat/run.cjs
python dev/motion/live.py
python dev/motion/capture.py
```

Use `--stills` on the last command to skip video encoding. The runners print fresh folders under `tmp/`. Prior [24 greybox checks](../dev/motion/evidence/greybox.json) and [78 combat checks](../dev/motion/evidence/combat.json) passed. Keep captures and development files outside the shipping tree.

### Failures, limitations and safe rollback

- [Initial rotation drift](../dev/motion/evidence/early-rotation.json) came from restoring Euler-controlled joints through equivalent quaternions. Saving the original group angles removed the divergent hit. An [off-boundary press](../dev/motion/evidence/early-offset.json) originally took three 120 Hz frames. Sampling to the nearest tick fixed the extra frame. The first browser drag assertion sampled a partial move. The probe now waits for the full requested displacement.
- An [early dodge frame](../dev/motion/evidence/early-rail.png) showed the balustrade hiding the legs even with the body origin in view. The final framing tests use actual boot landmarks. The first aim test assumed L could start a draw mid-strike. That press is now checked for rejection and free aiming has an independent replay.
- Remaining work is to profile the isolated long interval, verify input-to-display delay on a physical monitor and playtest more wall and enemy arrangements. This stage does not certify all camera angles, physical touch devices or final animation quality.
- **Rollback.** Back up any later edits first. Compare the [current fingerprints](../dev/motion/evidence/views/source.json) with the [pre-stage fingerprints](../dev/greybox/evidence/views/source.json). The [pre-motion ZIP](../dev/motion/pre-motion.zip) contains exactly the six changed runtime and README paths. Its SHA-256 is `b8102de4c608e64ea1858f4eb601d01c59c08e4d9a625120c2cc6b42b18729d8`. Every archived file matched the prior manifest. Restore into a separate copy and merge any subsequent changes manually. No browser data needs to be cleared. The original archive and control fixture remain unchanged.

## Local actor import

**PASS for the offline actor import stage.** The first gate wave can run two independent copies of an original animated test GLB. The default game keeps the existing fighters. The repository contained no authored glTF, GLB, FBX or Blender character rig. Reed is a minimal engineering proxy with rigidly weighted segments, one LOD and five short clips. No production character art, animation quality, balance or release approval is implied.

### Try it offline

1. Open [index.html](../index.html) from disk. Select **Settings → Test GLB** and enter or restart Chapter I’s gate fight. The first two Drowned Armor enemies use Reed. The runner and both heroes retain the original models. Both gate layouts work. Escape during preload returns to the title. A load failure leaves an explanation in the objective and starts the normal fight.
2. For immediate inspection without a save, open the [rig viewer](../dev/rig/viewer.html). Drag to orbit, scroll to zoom, change actions, pause, freeze A or turn on skeletons. Cyan points indicate joints and red points indicate sockets. Gold marks the existing blade contact sample. The sample follows the sword’s local centreline and has a small offset from the curved mesh point. See the [viewer capture](../dev/rig/evidence/viewer.png) and [control check](../dev/rig/evidence/viewer.json).
3. Turn the setting off and restart to restore the original models. Existing save IDs, choices, story and both storage keys are unchanged. Only the optional `rigTest` preference was added to `astra-settings-01`. No migration is necessary.

### Files and ownership

- The ten deferred classic scripts in `index.html` keep their original order. The [default startup trace](../dev/rig/evidence/off.json) lists them. The installed Three.js is r128. Its bytes and MIT license match npm `three@0.128.0`. [Vendor notes](../engine/vendor/ACTOR-TOOLS.md) record the exact classic `GLTFLoader-r128.js` and `SkeletonUtils-r128.js` sources. The validator checks all four hashes. No migration or CDN is involved.
- `engine/actors.js` lazily loads those helpers, `engine/rig-check.js`, `engine/rig.js` and `assets/models/actor.bundle.js` relative to the original script. The bundle contains a manifest and GLB bytes as base64. The browser decodes those bytes and calls `GLTFLoader.parse`. This keeps the file entry independent of cross-origin access to JSON, binary and image files.
- `engine/app.js` starts a gate preload before encounter creation. Timeout is six seconds. A transition or return to title aborts its waiter and guards against stale completion. An already started script or r128 decode can finish in the background. An unclaimed parse is disposed on settlement. `engine/arena.js` passes the lease through the existing fighter factory and releases instances before generic world cleanup.
- `engine/rig.js` shares a parsed template, geometry, materials, textures and clips. Each instance has its own skeleton, mixer, clip actions, socket nodes, blade and ring. The adapter exposes `root`, `transforms`, `pose`, `sample`, `ring` and `scale`. The gate holds one reference and each actor holds one. Repeated release is safe. The last release frees shared render resources. Loaded script code and the packed source bytes may remain in the page.
- [Manifest](../assets/models/manifest.json), [test GLB](../assets/models/reed-test.glb) and the offline bundle come from [art/source/build-reed.cjs](../art/source/build-reed.cjs). It generates the mesh, skin, two sockets, [animations](../assets/animations/README.md) and [materials](../assets/materials/README.md) locally. All art here is original. The manifest records permission, creator, version, axes, units, rig hierarchy, slots, bounds, collision intent, maps, budgets and use. The gameplay capsule and combat rules remain owned by the existing simulation.
- `README.md` includes offline startup. `dev/rig` contains `pack.cjs`, `validate.cjs`, `viewer.html`, `viewer.js`, `browser.py`, `replay.js`, rollback bytes and evidence. The [release check](../dev/rig/evidence/release-check.json) found four changed and ten added files in the [109-file runtime and reference tree](../dev/rig/evidence/source.json). Package only `index.html`, `style.css`, `engine`, `assets`, `output`, `README.md` and `REFERENCE-NOTES.md`. Exclude `art`, `dev`, `tmp`, `docs` and old archives. New captures are development-only.

### Reproduce and validate

Run from the game root. The first command is the complete offline validator. It needs Node only, tested with 24.11.1. It exits nonzero on failure. The other commands run the isolated browser cases and prior regression suites.

```powershell
node dev/rig/validate.cjs
python dev/rig/browser.py
node dev/motion/measure.cjs
node dev/greybox/check.cjs
node dev/combat/run.cjs
```

The browser checks used Python 3.12.10, Playwright 1.65.1 with Chromium 158.0.8127.18, Pillow 12.3.0 and FFmpeg/ffprobe 9.1. Use `--stills` to omit encoding. The harness copies runtime files into a temporary directory, verifies the prior build against its hashes, opens offline browser contexts and seeds disposable checkpoints only. Results go to `tmp/rig-runs/views-*`. The viewer and real-time Story test use ordinary frame scheduling. The Standard comparison controls ticks explicitly.

- Rebuild the test fixture in a development copy with `node art/source/build-reed.cjs`. A clean rebuild matched all three generated files byte for byte. Repack a changed GLB with `node dev/rig/pack.cjs`. Both commands overwrite their generated outputs.
- For another permitted actor, use a separate staging folder with a matching manifest whose `file` names the output GLB. Run `node dev/rig/validate.cjs staging/manifest.json staging/actor.gltf`, then `node dev/rig/pack.cjs staging/manifest.json staging/actor.gltf`. Either input can also be a GLB. Review the generated triplet together before promoting it to `assets/models`. The shipped proxy mutations and bundle comparison are specific to the default command.
- Supported input is a plain glTF 2.0 triangle skin in right-handed metres, +Y up, −Z forward, feet at origin, applied scale, one scene and one skin. Use a named root first, named joints and hand sockets, inverse binds, four normalized influences, normals, UV0, linear or step TR tracks and the five mapped actions. The profile targets gate `shade` only. Use one binary buffer, embedded or relative local resources for JSON input, and PNG textures. The packer embeds them. Compression, morphs, additional skeletons, extensions and arbitrary artist exports need separate review.
- [Validation](../dev/rig/evidence/validation.json) rejected all 15 negative cases, including missing and truncated buffers, bad dimensions, weights, joint indices, duplicate IDs, absent sockets and wrong texture usage. External BIN and PNG round trips passed. The independent [Khronos report](../dev/rig/evidence/khronos.json) used `gltf-validator@2.0.0-dev.3.10` with zero errors, warnings, infos or hints. It is an additional check outside the offline validator.
- Reed measures 1.91 m and has 1,856 vertices, 1,136 triangles, 13 joints, one material and one estimated main-pass body draw per instance. Weapons, rings, shadows and other passes are extra. Two 8 × 8 maps estimate 684 bytes total using RGBA8 × 4/3 rounded up per image for mipmaps. This is an estimate. Browser checks verified r128 sRGB encoding for colour and linear encoding for packed data. The adapter also treats emissive as colour and normal and occlusion as data.

### Observed encounter and lifetime checks

| Check | Result and evidence |
| --- | --- |
| Real-time Story entry | [PASS](../dev/rig/evidence/live.json) on the original layout. Enabled through Settings, pressed W, moved 3.47 m along Z, observed two independent action times, paused with Escape and returned to the main menu with zero live references. |
| Standard Chapter I greybox | [Before](../dev/rig/evidence/before.json) and [after](../dev/rig/evidence/after.json) each used 240 ticks at 1/60 s with `Arena.input`. W down/up at ticks 2/24, F at 43/46, J at 184/190 and 210/216. Attack landed at tick 158 before and 157 with Reed, taking Arun from 100 to 87 HP. Both ended at 91 HP, enemy HP 4, 48 and 0. No position or damage edits. This four-second check covers contact only. |
| Independent animation | [PASS](../dev/rig/evidence/cycles.json). Separate skeletons, every bone, sockets and mixers with shared geometry and material. Freezing A’s mixer for eight ticks held its local grip and sample within 1e−6 m. B’s grip moved 0.217 m and sample moved 0.226 m relative to its root. |
| Attachments | [PASS](../dev/rig/evidence/after.json). Over 209 ticks with two spawned rigs, idle, stride, wind, strike and hit appeared. Maximum error against the expected sword sample in the moving Weapon_R frame was below 4e−15 m. This measures transform consistency. The curved tip is outside this check. |
| Failure UI | [Missing bundle](../dev/rig/evidence/missing.json) and [malformed GLB](../dev/rig/evidence/malformed.json) each ran the original three enemies with normal movement and [visible feedback](../dev/rig/evidence/missing.png). The missing file generated the expected local file error. Both emitted one fallback warning. No uncaught page errors or external requests. |
| Cancellation and sharing | [Escape during delayed preload](../dev/rig/evidence/cancel.json) returned to title without stale entry. [Cancellation during parse](../dev/rig/evidence/cycles.json) preserved a concurrent waiter, then disposed the final abandoned decode. Releasing one actor twice left its sibling usable. The last reference disposed the observed shared geometry, material and colour texture once each. |
| Ten gate load/unload cycles | [PASS](../dev/rig/evidence/cycles.json). Every loaded sample at tick 84 had 31 geometries, 11 textures, 14 programs, 4 dynamic children and 3 references. Every clear followed by a world draw returned to 20 geometries, 5 textures, 11 programs, no dynamic children and zero entries, actors or references. Static scenery stays loaded. These counts come from Three.js and the actor cache. Heap and driver memory remain unmeasured. |
| Previous checks | [14/14 movement](../dev/rig/evidence/motion.log), [24/24 greybox](../dev/rig/evidence/greybox.log), [78/78 combat](../dev/rig/evidence/combat.log). |

The [continuous HUD clip](../dev/rig/evidence/gate.mp4) has [120 frames at 30 fps](../dev/rig/evidence/video.json), sampled every two ticks with sound off. High preset on ANGLE D3D11, NVIDIA GeForce RTX 3050 A Laptop GPU. Internal resolution 1580 × 889, captured output 1920 × 1080. The replay measures simulation behaviour. Live 60 fps and physical input latency remain unmeasured here.

| Tick | Existing fighters | Reed proxy |
| --- | --- | --- |
| 56 | [Arrival](../dev/rig/evidence/before-56.png) | [Arrival](../dev/rig/evidence/after-56.png) |
| 98 | [Approach](../dev/rig/evidence/before-98.png) | [Approach](../dev/rig/evidence/after-98.png) |
| 164 | [Strike](../dev/rig/evidence/before-164.png) | [Strike](../dev/rig/evidence/after-164.png) |

### Failed checks, limits and rollback

The first Khronos run flagged a skinned mesh below a parent and two empty sockets. The generator now emits the mesh beside the rig root and tags the sockets. An early input trace interrupted the enemy before its strike. The recorded trace delays the counterattack. The first freeze probe sampled tick 30, before the wave spawned. The current probe starts at 54. Randomized spawn particles also made dynamic child counts vary at tick 54. The lifetime test renders there and compares again at tick 84 after those effects expire. The final runs passed.

The proxy changes the contact time by one tick in this trace. Keep it opt-in. A final approved Drowned Armor export, provisionally `assets/models/drowned-armor.glb`, its editable source, permission record and authored attack clips are still missing. Validate final blade reach and timings separately. No story, hero or save conflict was found. No new production art has been accepted.

**Safe rollback.** First disable Test GLB to bypass the optional path. For a source rollback, preserve subsequent edits and compare the [current file hashes](../dev/rig/evidence/source.json) with the [pre-stage manifest](../dev/motion/evidence/views/source.json). Expand [pre-rig.zip](../dev/rig/pre-rig.zip) into a separate working copy. Its four files match the earlier manifest and its SHA-256 is `5398054a6780e6b855478e5da84befced9899c6991a385ba06a94a7e2d6af728`. Merge any later changes manually. Omit only the ten new runtime paths listed in the [release check](../dev/rig/evidence/release-check.json) from the restored copy. Leave browser saves intact. The original control ZIP is unchanged.

## Chapter I character studies

**PARTIAL for Stage 06.** Import, editable source, re-export, material, input and fallback tests passed for two explicitly labelled proxies. Final character review remains open. The user confirmed that the panels and written request were the available direction. No separate artist brief A, authored character models or final textures were supplied. The [working artist handoff](../art/source/strait/ARTIST-HANDOFF.md) records the interpretation, proposed filenames and outstanding deliverables. No external character asset was introduced.

### Play and inspect

Open [index.html](../index.html) offline. Choose **Settings → Chapter I character proxies → Medium** or **Reduced** and enter or restart the lamp or gate encounter. The option defaults to Off. It takes priority over the earlier Test GLB checkbox. Turn both off to return to the original actors. The single optional preference `characterStudy` uses the existing settings key. No story, save IDs, choice logic, ending, gameplay capsule, camera, difficulty or attack timing changed.

Open [the offline character viewer](../dev/characters/review.html) for an immediate inspection without a checkpoint. Switch detail, lighting, camera, clip and equipment. Drag to orbit or pause and scrub. The studio places the lowest sole vertex on the floor when displaying rotation-only stress poses. Actual game placement remains controlled by the Arena. The studio matches the gate and gateNight light colours and intensities with a fixed inspection direction. In-game lighting and scenery appear separately below.

The [portrait, prologue panels and prior shoulder view](../dev/characters/evidence/refs0.png) and [b1–b8](../dev/characters/evidence/refs1.png) informed the studies. Arun has a dark tie, loose locks, gold hoop, shaped brows, indigo lamellar layers, red scarf, back embroidery, mooring line, hook and flask. The shell uses a broken gold crescent, a gap above the collar, exposed water, one reduced shoulder and hanging cords. The liquid is represented by a tinted surface, rings and drops. It has no fluid simulation. The head, cords and arms have separate motion phases. The dramatic expressions in the panels still require a facial rig and artist-directed shapes.

| View | Medium | Reduced |
| --- | --- | --- |
| Neutral front | [Pair](../dev/characters/evidence/front-0.png) | [Pair](../dev/characters/evidence/front-1.png) |
| Sunset back | [Pair](../dev/characters/evidence/back-0.png) | [Pair](../dev/characters/evidence/back-1.png) |
| Neutral side | [Pair](../dev/characters/evidence/side-0.png) | [Pair](../dev/characters/evidence/side-1.png) |
| First bell | [Stride](../dev/characters/evidence/bell-0.png) | [Stride](../dev/characters/evidence/bell-1.png) |
| Head and shoulder | [Arun](../dev/characters/evidence/face-0.png) · [Shell](../dev/characters/evidence/neck-0.png) | [Arun](../dev/characters/evidence/face-1.png) · [Shell](../dev/characters/evidence/neck-1.png) |
| Extreme elbow and knee | [Flexion](../dev/characters/evidence/flex-0.png) | [Flexion](../dev/characters/evidence/flex-1.png) |
| Overhead wind-up | [Pair](../dev/characters/evidence/overhead-0.png) | [Pair](../dev/characters/evidence/overhead-1.png) |
| Removable equipment hidden | [Back](../dev/characters/evidence/unmounted-0.png) | [Back](../dev/characters/evidence/unmounted-1.png) |
| Gate shoulder, same input at tick 216 | [Original](../dev/characters/evidence/before-216.png) · [Medium](../dev/characters/evidence/medium-216.png) | [Reduced](../dev/characters/evidence/reduced-216.png) |
| No HUD, fighting distance | [Medium](../dev/characters/evidence/medium-view-216.png) | [Reduced](../dev/characters/evidence/reduced-view-216.png) |
| Projected silhouettes at 720p | [Medium](../dev/characters/evidence/medium-profile-216.png) | [Reduced](../dev/characters/evidence/reduced-profile-216.png) |

### Source, export and changed files

- [Strait.blend](../art/source/strait/Strait.blend) is the saved editable source. Four named collections contain separate skinned parts, armatures, socket empties, packed images, material nodes and seven saved actions each. [build.py](../art/source/strait/build.py) generates the initial proxy scene. Running it again in place would replace artist edits. Work in a separate copy when regenerating. [export.py](../art/source/strait/export.py) reads the saved meshes, point colours, material parameters, packed maps, weights and keys directly from the reopened scene. It exports this bounded profile with the original Stage 05 axes, units and offline packaging. No Blender installation is needed to play.
- [export.ps1](../dev/characters/export.ps1) defaults to a scratch export and byte comparison. [pack.cjs](../dev/characters/pack.cjs) preflights all four models and checks matching joint and clip sets, props, detail reduction and bundle integrity. [The second export](../dev/characters/evidence/export.log) matched the four published GLBs, manifests and offline scripts **byte for byte** using Blender 5.3.0 and Node 24.11.1. The saved scene hash is in [verification.json](../dev/characters/evidence/verification.json). Repeatability of the GLBs was tested from the saved scene. Blender file serialization across versions was not measured.
- `assets/models/strait` contains [Arun 0](../assets/models/strait/arun-0.json), [Arun 1](../assets/models/strait/arun-1.json), [Drowned 0](../assets/models/strait/drowned-0.json) and [Drowned 1](../assets/models/strait/drowned-1.json), each with a matching GLB and embedded local JS bundle. Level 0 is medium and level 1 is reduced. Selection is explicit at entry. No automatic distance thresholds have been established. The twelve files add 8,044,564 bytes on disk including both raw GLBs and JS copies. The game requests only the selected JS resources. It loads Arun alone at the lamp.
- `engine/app.js` adds opt-in selection, `engine/actors.js` shares the original pose controller and lazily loads the requested pair, `engine/rig-check.js` validates the new profile and `engine/rig.js` binds the 19 joints, removable props and shared palette within each actor. Independent fighters retain separate bones and playback state. Arun follows the existing combat movement including bow and guard. The shell uses its own clips, with a 66-frame stride against Arun’s 48-frame studio stride at 60 Hz. The viewer’s fold and overhead clips are diagnostics. `README.md` documents entry. Stage 05’s Reed remains available.
- `dev/characters/review.html` and `review.js` provide studio controls. `check.py`, `take.js` and `verify.py` handle isolated game replays, comparisons and evidence. [Runtime fingerprints](../dev/characters/evidence/source.json) cover 121 files. Keep `art`, `dev`, `tmp`, `docs`, prior archives, captures and the editable Blender file out of the playable bundle.

### Reproduce

Use a development copy at the game root. The first two commands check the packages and compare a fresh export without overwriting runtime files. Add `-Blender 'path to blender.exe'` if necessary. Only after intentional edits, `./dev/characters/export.ps1 -Publish` writes the new validated set. The Playwright command prints a new isolated results directory. Supply that directory to `verify.py` to verify a new run. The example below verifies the recorded run.

```powershell
node dev/characters/pack.cjs
./dev/characters/export.ps1
python dev/characters/check.py
python dev/characters/verify.py dev/characters/evidence
node dev/rig/validate.cjs
python dev/rig/browser.py --stills
node dev/motion/measure.cjs
node dev/greybox/check.cjs
node dev/combat/run.cjs
```

Tested on Windows with Python 3.12.10, Playwright 1.65.1, Chromium 158.0.8127.18, Pillow 12.3.0 and FFmpeg/ffprobe 9.1. All browser tests use offline contexts. Checkpoints and preferences exist only in isolated profiles. `--stills` omits encoding. The [continuous four-second clip](../dev/characters/evidence/gate.mp4) includes the actual HUD and no sound. [Stream metadata](../dev/characters/evidence/clip.json) confirms 120 frames at 1280 × 720 and 30 fps. Six decoded frames were inspected. Simulation advanced at 1/60 s with presentation every second tick. High preset used 1280 × 720 internally on NVIDIA GeForce RTX 3050 A Laptop GPU via ANGLE D3D11. The clip schedule does not measure sustained fps, latency or VRAM.

### Observations

- **PASS for import and live controls.** [Story mode](../dev/characters/evidence/live.json) used the settings dialog and normal frame loop. With Reed checked, selecting Medium loaded the intended pair. Holding W moved Arun 3.43 m along Z. Escape paused. Main menu released both entries and all five references. Other checks cover [the lamp at sunset](../dev/characters/evidence/lamp-56.png) and [greybox](../dev/characters/evidence/grey-56.png). Each GLB passed the Stage 05 profile. The independent Khronos checks reported zero errors and warnings on [Arun 0](../dev/characters/evidence/kh-arun-0.glb.json), [Arun 1](../dev/characters/evidence/kh-arun-1.glb.json), [shell 0](../dev/characters/evidence/kh-drowned-0.glb.json) and [shell 1](../dev/characters/evidence/kh-drowned-1.glb.json). Each has two informational unused UV attributes on untextured primitives.
- **PASS for the matched trace.** [Before](../dev/characters/evidence/before.json), [medium](../dev/characters/evidence/medium.json) and [reduced](../dev/characters/evidence/reduced.json) used ordinary `Arena.input` on Standard. Press/release ticks were W 1/39, F 45/47, J 104/110, K 140/145 and L 195/220. The runner interrupted the draw at tick 214. All three ended at tick 240 with the same player position, 89 HP, enemy HP 48/11/35 and zero kills. The [separate bow and enemy trace](../dev/characters/evidence/attack.json) used L 10/34, W 36/61 and then no input. One arrow left a shell at 21 HP. Shell contacts at ticks 204 and 356 and a runner at 278 left Arun at 63 HP. Neither run attempts an encounter win.
- **PASS within sampled bounds for grip and drape.** Maximum socket origin and sword sample error was below 3.0 × 10⁻⁸ m. This checks the weapon hierarchy and existing contact convention. Finger contact requires separate review. The rear panel was sampled every four ticks against two rounded torso and belt envelopes. Medium had 51,773 samples with 40.7 mm minimum clearance. Reduced had 14,472 samples with 45.2 mm minimum clearance. No sampled point breached those envelopes. Full mesh intersections, free edges against arms and gear and cloth physics remain outside this check.
- **PASS for test shadows and equipment.** [Studio checks](../dev/characters/evidence/review.json) toggled the shadow caster and measured 24,523 medium and 24,207 reduced lower-frame pixels changing by over five luma levels. Compare the neutral fronts against [medium without shadows](../dev/characters/evidence/no-shadow-0.png) and [reduced without shadows](../dev/characters/evidence/no-shadow-1.png). Each suit’s marked props and sword can be hidden without detaching its skeleton.
- **PARTIAL for identification.** In my [HUD-free view](../dev/characters/evidence/medium-view-216.png) the red cloth, high tie and ferry coil read against the cold broad plates, asymmetry and crescents. At tick 216 Arun projected to 366 pixels and the two suits to 254 and 215 pixels. At tick 56 suits were just 99 and 114 pixels tall. Their water and cords become harder to distinguish. [One crowded view](../dev/characters/evidence/attack-view-158.png) and its [profile](../dev/characters/evidence/attack-profile-158.png) show overlap. Profiles use projected triangles at the real camera pose without scenery occlusion. No independent blind identification study or artist sign-off has occurred.
- **PASS for fallback and regressions.** A [missing Arun bundle](../dev/characters/evidence/missing.json) and [malformed suit](../dev/characters/evidence/bad.json) after Arun loaded both produced [visible fallback](../dev/characters/evidence/bad-56.png), ordinary movement and no live references. Intentional failures logged a local request error or validation warning. No uncaught page errors or external requests. Stage 05 [validation](../dev/characters/evidence/rig.log), [Reed lifecycle](../dev/characters/evidence/stage05/cycles.json), [14 motion](../dev/characters/evidence/motion.log), [24 greybox](../dev/characters/evidence/greybox.log) and [78 combat](../dev/characters/evidence/combat.log) checks passed.

### Measured geometry and resource costs

These counts cover skinned bodies and attached wardrobe only. A GLB contains three mesh nodes, batched into separate Three.js skinned meshes per material primitive. The native actors use a single mesh with four groups. Geometry bytes sum the unique typed vertex and index arrays. Texture bytes estimate RGBA8 plus mipmaps rounded up per map. Materials, controls and sizes are recorded in the [model report](../dev/characters/evidence/characters.log) and replay JSON.

| Actor | Triangles | Three meshes | Materials | Body draws | Geometry bytes | Estimated texture bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original Arun | 17,956 | 1 | 4 | 4 | 919,792 | 3,495,256 shared |
| Arun medium | 32,662 | 10 | 6 | 10 | 1,340,804 | 699,052 |
| Arun reduced | 10,110 | 10 | 6 | 10 | 431,156 | 174,764 |
| Original shade | 16,204 | 1 | 4 | 4 | 835,296 | Same shared set |
| Shell medium | 20,096 | 8 | 5 | 8 | 848,192 | 174,764 |
| Shell reduced | 7,058 | 8 | 5 | 8 | 310,892 | 43,692 |

Arun uses separate woven fabric, lacquer, leather, bronze, skin and hair responses. The shell substitutes water for skin and hair. Colour maps use sRGB and packed roughness and metallic data use linear encoding. Based on screen coverage, each suit has two small tiling maps with point tint. Arun uses 256² medium or 128² reduced. The shell uses 128² or 64². These studies lack artist-painted close-up textures.

For Arun and the two shades, independent skeletons share shell geometry. The original three bodies used 2,590,384 geometry bytes. Medium used 2,188,996 and reduced 742,048. Body draws increased from 12 to 26 in both studies. The original runner still uses the old shared maps, so the new pair adds approximately 873,816 texture bytes at medium or 218,456 at reduced. Full-scene renderer counts at tick 56 rose from 60 geometries, 26 textures and 35 programs to 75, 30 and 37 in either profile. These counts exclude any inference about driver memory. A later production pass should batch compatible prop surfaces while retaining removal.

### Issues and rollback

Early close-ups exposed scalp and scarf clipping. The cap and wrap were widened and strap ends were tucked under the cloth. The overhead inspection camera initially cropped the sword and now frames the full stroke. An intermediate generator failed on an uninitialized leg coordinate. Moving that detail into the leg section fixed the build. Blender reported that its optional user thumbnail cache could not be written. The scene itself saved, reopened and produced identical exports.

Final review remains blocked on artist-authored models and materials, expression and deformation work, an independent identification test, and clearance under more movements. The [handoff](../art/source/strait/ARTIST-HANDOFF.md) lists the specific missing assets. Do not promote these proxies as final designs.

**Rollback.** Turn both previews off for the existing game. Preserve later edits before source rollback. Compare the [current fingerprint](../dev/characters/evidence/source.json) against [Stage 05](../dev/rig/evidence/source.json). The [pre-stage ZIP](../dev/characters/pre-characters.zip) contains the five changed runtime and README files plus unchanged `engine/arena.js`. SHA-256 `d770c1c1a1acb699abb0f29880253d1b1165d2703bdadb2fada5ffb0db248643`. All archived files match the preceding manifest. Restore only the five changed files into a separate copy, omit the twelve new `assets/models/strait` paths listed in [verification](../dev/characters/evidence/verification.json) and merge later changes manually. Leave saves and the original control ZIP intact.

## Chapter I motion

**PARTIAL for Stage 07.** The playable study and engineering checks pass. Final animation and character approval remain open. The supplied Arun rig had seven studio actions, including a stride and stress poses. It lacked the requested travel and combat performances. All 32 replacements are original hand-keyed **blocking studies**. No outside assets or services were used. [Motion brief B](motion-brief-B.md) records the unproduced animator takes, delivery files, exact action list, sockets and timing.

### Try it

Open [index.html](../index.html) locally. **Chapter I keyframe study** is enabled on the next entry at the lamp and red gate, including on the original Arun rig. For the recorded appearance choose **Chapter I character proxies → Medium**. Hold **Z** while moving to walk. Release Z to run. **F** locks, **J** chains light cuts, **K** commits to a heavy, **Q** guards and **L** draws until released. The approach with the three steps uses the existing optional greybox. The fight recordings use the original court.

[Watch the offline comparison](../tmp/action-runs/run-92h85o2n/review.html) or [download the review ZIP](../tmp/action-runs/run-92h85o2n/Astra-motion-review.zip). The page contains four uninterrupted input takes and six matched pairs of gameplay views at completed ticks 24, 134, 144, 168, 194 and 224. The Stage 06 control was reconstructed in a fresh folder and checked against every file in its manifest. Identical inputs can produce different outcomes after contact. [Flat walk and pivot](../tmp/action-runs/run-92h85o2n/flat.mp4) · [Hurry and the steps](../tmp/action-runs/run-92h85o2n/steps.mp4) · [Three cuts](../tmp/action-runs/run-92h85o2n/combo.mp4) · [Bow](../tmp/action-runs/run-92h85o2n/bow.mp4).

[Open the rig viewer](../dev/action/viewer.html) via file URL. Select an action and drag to orbit. Play at ⅛, ¼, ½ or normal speed, scrub, or step by 1/60 s. The foot rings distinguish plant and lift, with the current status also in text. The hilt-to-tip trail highlights the contact window. The viewer previews in place. Use the game probes for world-space drift, movement and hits.

### Integration and changed files

- [Runtime bank](../assets/animations/arun-study.js) and [clip notes](../assets/animations/README.md) hold local rotation, hip displacement, stride, foot windows, bow reach and action markers. Attack advances are cumulative distances in metres. See [timing](motion-brief-B.md#sword-timing-in-seconds). The impact accent shapes the fastest part of the cut. Only contact with a target causes damage.
- [Controller](../engine/motion.js), [native actor](../engine/actors.js) and [imported rig](../engine/rig.js) share one adapter. Each actor owns its transition state, plants and secondary motion. Cubic interpolation, short transition blends, distance-driven cycle phase, grounded lower-body travel during aim or guard, scarf and hair springs, and a two-bone solve drive the study. A contact holds a world ankle and sole orientation until lift, a mode change or loss of support or reach. The solve rejects over 27 cm of support difference and over 56 cm horizontal reach. The pelvis correction is limited to 22 cm down and 9 cm up. Airborne feet do not plant.
- [Arena](../engine/arena.js) alone owns facing, velocity, collisions and movement of the actor root. The lunge curve requests velocity through the same movement and collision code. Fixed ticks evaluate pose and grip before sweeping the blade. The previous sample and a per-strike target set live only on the simulation attack. Blade samples use the actual tip and base on the curved sword. The bow has two articulated string halves, a hand-held arrow and a single nock release. Only the simulation advances the cue clock. Fractional presentation recomputes attachments and restores transforms. Step sounds follow new foot contacts. A blow during heavy wind-up uses stagger fitted to the existing stun. Death plays through the fall and then hands off to the existing menu.
- [Application](../engine/app.js) and [README](../README.md) expose the setting, Z walk and classic local script preload with failure fallback. No new required script in `index.html`. No change to save keys, IDs, chapters, hero selection, choices, endings or combat damage. The optional motion bank is separate from Reed's embedded GLB tracks.
- [Blender source](../art/source/motion/Arun-keys.blend) and [rebuild script](../art/source/motion/studies.py) use an editable copy of Stage 06. Local joint keys are editable, with action markers rounded to frames and exact event times in metadata. Runtime grip values and lunge data are included as metadata. The browser bank is authoritative. The game evaluates its own interpolation, springs, terrain and inverse kinematics. [Reopen checks](../dev/action/evidence/reopen.json) verified 32 actions, durations, marker counts and keyed hip displacement in Blender 5.3.
- Development-only [test and review files](../dev/action) include `check.cjs`, `chapter.cjs`, `tapes.js`, `probe.js`, `browser.js`, `review.py`, `report.py`, `playback.py`, `viewer.html`, `viewer.js`, `make-scene.cjs`, `pre-action.zip` and [small evidence files](../dev/action/evidence). Authoring, test profiles, the review ZIP and recordings stay outside the shipping tree.

### Reproduce

From the game root in PowerShell, run the first command for the input and timing regression. Browser evidence additionally uses Python, Playwright with local Chromium, Pillow, FFmpeg and ffprobe. The browser command prints the new capture folder. It copies the release tree into temporary folders, uses isolated offline contexts and seeds only the selected checkpoint and settings. The Node driver uses no browser storage. Neither driver edits positions, damage or health.

```powershell
node dev/action/check.cjs
python dev/action/review.py
$take = (Get-ChildItem -Directory -LiteralPath tmp/action-runs -Filter "run-*" | Sort-Object CreationTime -Descending | Select-Object -First 1).FullName
python dev/action/report.py $take
python dev/action/playback.py $take
node dev/action/make-scene.cjs
```

The two review commands above use the newest run folder. Use the printed folder if running more than one review. The last command uses `BLENDER` or the local Windows Blender 5.3 executable. It builds in a fresh folder, saves a copy and reopens it. No animator file is overwritten. Earlier fallback checks use `node dev/combat/run.cjs`, `node dev/greybox/check.cjs`, `node dev/motion/measure.cjs`, `node dev/characters/pack.cjs` and `node dev/rig/validate.cjs`. The earlier Node harness omits optional motion scripts. Fallback runs passed 78 combat cases, 24 geometry cases, 14 camera and movement cases, both character levels and the rig validator. Those checks exercise the previous path.

### Measurements and acceptance

[Key counts, event times, inputs, states, contacts and rate results](../dev/action/evidence/checks.json) · [All eight checkpoint input logs](../dev/action/evidence/chapter.json) · [Medium-rig mesh check](../dev/action/evidence/subframe.json) · [Matched source hashes](../dev/action/evidence/verification.json).

**PASS for the engineering traces.** Sixteen fresh Standard input tapes reached all 32 studies in the original-rig simulation. At 30, 60 and 120 scheduled display frames per second, each completed tick matched the 60 Hz run for root position, clip, time, cycle, blade tip and HP to eight decimals. Hit and shot logs matched exactly. No extra contact, damage or projectile event ran during display. The Node renderer was disabled, with the draw hook measuring the interpolated pose. The 120 Hz test uses both fractional and whole frames. Command timestamps are zero-based edges before a simulation tick. Outcomes are completed tick counts. Hit stop advances the action clock at 40% while the 60 Hz step clock continues.

| Check | Observed result |
| --- | --- |
| [Flat wood](../dev/action/evidence/flat.json) | Z and W from Hurry, D at 116, A at 133, S at 169 and release at 198. Two 90° turns, one 180° pivot, right stop and idle. Ten continuous plant intervals. Original rig sole-reference drift at 30 / 60 / 120 Hz was under 0.001 / under 0.001 / 1.4063 mm. |
| [Imported boots](../dev/action/evidence/subframe.json) | Actual skinned heel and toe vertices on both boots. At 120 Hz the worst Euclidean drift from first contact was **1.241 mm** across 740 comparisons. Worst vertical error from the 0.45 m deck was **1.205 mm**. At 30 Hz drift was below 0.001 mm across 172 comparisons. Target under 30 mm. |
| [Steps](../dev/action/evidence/steps.json) | Z walk, run up the gangway, stop, D at the rack, stop, then Z and W up the steps and D across the top. Medium rig soles measured 1.70, 1.90 and 2.10 m at ticks 392, 438 and 462. Each matches the support directly beneath the boot. Maximum downward pelvis adjustment on this take was 0.216 m. |
| [Strafe](../dev/action/evidence/strafe.json), [reverse](../dev/action/evidence/left.json), [turn](../dev/action/evidence/turn.json) and [moving aim](../dev/action/evidence/aim.json) | Both diagonal lock strafes, backpedal and opposite pivot entered their clips. A moving draw held a left strafe underneath, then loosed one shot. |
| [Jump and dodge](../dev/action/evidence/air.json) | W, Space at 22, Shift at 93. Jump, landing, dodge and stop. Zero airborne locks. |
| [Wall lunge](../dev/action/evidence/wall.json) | A held into the left rail through 82, K at 45. Heavy requested 0.756 m. Root X stayed between −7.83497 and −7.83490 m over 46 samples. No crossing or target damage. |
| [Combo](../dev/action/evidence/combo.json) | W 0–40, F 45, J 130 / 146 / 172. The same suit took one hit per cut at 144 / 169 / 193, at clip times 0.23333 / 0.20000 / 0.15000 s. HP 48 → 26 → 4 → 0. The separate [heavy](../dev/action/evidence/heavy.json) at 122 landed once at 144 for 37. |
| [Bow](../dev/action/evidence/string.json) | L down 10 and up 34. Draw, hold and one release. Shot tick 35 from the left-hand nock. Hit tick 49 for 27. Maximum observed grip-to-wrist error below 0.000001 m. Both string halves and the arrow tail met the pull socket on all 38 checked 120 Hz draw frames. Sampled base and tip matched the sword-local blade reference points. Finger deformation still needs visual review. |
| [Interrupt](../dev/action/evidence/interrupt.json), [stagger](../dev/action/evidence/counter.json), [rear](../dev/action/evidence/rear.json), [deflect](../dev/action/evidence/parry.json) | L 206–223 interrupted by a real enemy, HP 87 and zero shots. K 209 interrupted before contact, no outgoing hit and no extra stun time. Walking away with Z and S produced a rear hit. Q 210–229 yielded one parry at 100 HP. |
| [Death](../dev/action/evidence/defeat.json) and reset | Idle on Standard. Original rig reached zero HP at 870 and a single death callback at 917. A fresh entry restored idle, 100 HP, zero held keys and zero arrows. The medium-rig fight reached defeat at 867 and stopped at 913. Enemy animation and contact differ between rigs. |
| [Checkpoints](../dev/action/evidence/chapter.json) | Separate input-only plays with the original rig and new controller, no render. Both lamp layouts completed on Story and Standard. Gate fights killed all six on each. Original court ended at 828 / 683 ticks and the raised court at 703 / 656, Standard then Story. These are isolated runs, without a continuous playthrough of the intervening narrative. |

Plant drift starts at the first sampled sole or vertex position of each foot and contact ID. The first fractional frame that straddles a lift or plant is excluded. The metric covers the static flat test only. The faster gangway approach separately reached 7.936 mm peak interpolated reference drift on its flat section at 120 Hz. Stair checks sample support heights. They do not verify every toe in transition.

### Browser and capture checks

Chromium 158.0.8127.18 in an isolated offline profile, Three.js r128, ANGLE D3D11 on NVIDIA GeForce RTX 3050 A Laptop GPU. High preset, 1280 × 720 drawing buffer and output, hardware scale 1. The ordinary scene, HUD, high shadow updates and existing auxiliary mirror when enabled were retained. The mirror refreshes every third render or on demand. The greybox has its own plain surfaces. The uninterrupted silent MP4s used two fixed ticks per presented frame with the game’s actual input path and HUD. FFprobe confirmed 30/1 and 117, 265, 116 and 53 frames for flat, steps, combo and bow. [Playback checks](../dev/action/evidence/playback.json) also opened each video in the comparison page. Wall-clock throughput, 1080p and sustained 60 fps GPU performance were not measured.

The medium rig ran all 16 input sequences through WebGL and reached all 32 actions. The [slow-motion control check](../dev/action/evidence/controls.json) exercised ⅛ speed, side view, the bone overlay, pause and both one-frame buttons. [Original rig](../dev/action/evidence/native.json), [medium](../dev/action/evidence/combo.json) and [reduced](../dev/action/evidence/reduced.json) agreed on the three-hit outcome. [Before](../dev/action/evidence/before.json), [opt-out](../dev/action/evidence/off.json) and [missing bank](../dev/action/evidence/missing.json) all produced the original two contacts at 170 and 195 on this input. The deliberate file omission in the temporary copy produced the expected file error and fallback warning. The fight remained playable. [Live keyboard input](../dev/action/evidence/live.json) also entered walk and returned to idle with zero held keys under the unmodified game loop. No external request or uncaught page error was observed. [Viewer](../dev/action/evidence/viewer.json) checked finite transforms across all studies.

### Corrections, remaining work and rollback

- Early tests read a stale foot matrix, then compared the capsule’s tread with the trailing foot. The probe now updates joint matrices, checks the actual support under each sole and independently skins heel and toe vertices. The 237-tick guard test originally rounded up at 30 Hz. It now ends at the same 238-tick boundary on all schedules.
- An interrupted draw left an invisible nocked state. Stowing now clears the arrow, release detaches it once, and the draw line was moved outside the chest plate after viewer inspection. A high-damage-only stagger was unreachable at the gate. An interrupted heavy wind-up now exercises that study without adding damage or stun. The viewer test initially selected the wrong string for the eighth-speed option. A follow-up playback script referred to the wrong screenshot directory variable. Both test issues were corrected and the checks reran cleanly. Blender could not write its optional user thumbnail cache. The editable file saved and reopened.
- **Remaining Stage 07 work.** Final acting and contact polish, artist-authored curves, hand and finger fit, weapon and cloth clearance, balance through pivot and recovery, review on the final rig, and a continuous Hurry-to-Mira playtest. The browser viewer and sidecar keys are engineering studies. No sign-off on final animation, production art, game balance or performance. The optional character proxies still have the Stage 06 limitations.
- **Safe rollback.** Turn off the motion study and restart the encounter. For source rollback, first preserve any later edits. Work in a separate copy. Compare the [123-file manifest](../dev/action/evidence/source.json) with the [121-file Stage 06 manifest](../dev/characters/evidence/source.json). Restore only the six archived originals from [pre-action.zip](../dev/action/pre-action.zip) and omit the two new runtime files `engine/motion.js` and `assets/animations/arun-study.js`. Every archived original was matched to Stage 06. Archive SHA-256 `1d9caa1552559e1a4cd6d1a74533db795a016e80eb4a8e1e6f39438ff1971883`. The [verification record](../dev/action/evidence/verification.json) lists exact changes, current and previous hashes, and media checksums. Keep later changes, the original ZIP and all saves intact.

## Chapter I coastal route

**Stage 08 · PARTIAL for continuous enemy readability.** The location is playable. The shrine, surface and reflection-off checks passed in the captured views. The first wave separates from the ground in both lighting tests. In the pursuit view two suits overlap behind Arun. Keep this open for review in motion. Character art, fight logic, spacing, camera, animation, other chapters, story, choices and save keys are unchanged.

[Offline layer viewer](../tmp/coast-runs/run-l1ujqqn9/review.html) · [20-second walk](../tmp/coast-runs/run-l1ujqqn9/Hurry.mp4) · [Portable evidence](../tmp/coast-runs/run-l1ujqqn9/Astra-shore-review.zip) · [Colour and materials guide](shore-guide.md) · [Results](../dev/coast/evidence/metrics.json)

### Play and scope

Open `index.html` locally and enter Chapter I. **Chapter I coastal route** is on by default. **Chapter I greybox** overrides it on entry. Disable both to use the original court. On High, **Reflect passing skiffs** can be switched off independently. Restart the checkpoint after changing the route. G still shows the collision and navigation overlay. Use **Chapter I character proxies → Medium** for the captured cast. The original cast remains the default. The old ZIP and the offline control remain untouched.

- Added `engine/shore.js` and changed `engine/app.js`, `engine/places.js`, `engine/world.js` and `engine/arena.js`. The local script loads only on opted-in Chapter I entries. It uses the existing runtime and artwork. No new external dependencies or downloaded assets. The five-file delta is relative to the [Stage 07 snapshot](../dev/action/evidence/source.json). The [new 124-file manifest](../dev/coast/evidence/source.json) is `d37925c9379616c21c568cb1be2700beef9fddcc80b802bc29b9f2274a22d3f4`.
- Used the b paintings and the physical map scale in [the guide](shore-guide.md). Read `surfaces.js`, the local map payload in `surface-data.js`, the panoramas in `vistas.js`, the scene and level code before the environment work. Geometry, shaders and placement were authored here for ASTRA. A sky panorama contributes only to the sky. Navigation still uses the 03 surfaces and all 66 colliders. Off-route dressing adds no walkable area.
- The fairlead has separated strands, a timber piling and a swinging paper light. The bend frames drying cloth, boot traffic, the lamp tender, a cable hoist and a repaired rope rack. Worn stair lips, the red gate, mixed patched plaster and shutter bays, a stepped landing and uneven roofs give the court depth. Six skiffs cross the channels. The single bronze bell hangs beyond the red gate. The tender is a simple articulated stand-in. The hoist is a timed mechanism. Neither is interactive.
- One shadow-casting directional key, a hemisphere and four finite warm practical lights. The wind clock drives cloth, trees and water. Dark wet hems, reduced normal variation in eight shallow wet areas, a tide band and local cast/contact shadows replace a uniformly reflective floor. Wetness is a surface cue. There is no fluid or cloth solver. The water pass approximates sails and hulls. It omits rigging, mast, lights, people and architecture.

### What the evidence establishes

| Check | Result | Observation |
| --- | --- | --- |
| 01 and 03 bookmarks | PASS | Reused both archived 01 lamp and battle cameras, targets and FOV at tick 90. The old location now looks across the channel. New captures are separate. Replayed the exact 03 walk and pursuit inputs plus the side inspection views. The earlier movement and camera revisions remain in the reconstructed 07 control and all new views. Matched player and enemy positions, camera transform, target and lens at six-decimal recording precision across layers. |
| Marker-free shrine | PASS in the recorded views | The close post interrupts the gate view, the steps reveal the bell and gate and E lights the physical lamp. Core and floating ring were hidden on every coastal lamp bookmark. HUD wayfinding text and the proximity prompt remain for accessibility. No blind player navigation study. |
| Sunset and first bell | PARTIAL | At tick 65 three dark silhouettes read against the lighter court. Mean absolute grayscale changes in matching 24 × 36 chest patches, compared with the same shot with enemies hidden, were 104.89 / 53.32 / 115.61 before and 77.56 / 30.89 / 85.42 after. Values are 8-bit and include shading. The centre suit has the least contrast. At tick 202 the retreat lines up pursuers. These measurements describe specific frames and cannot establish readability for every attack. |
| Wet and dry materials | PASS | Same UVs and neutral key. Wood 91.114 wet vs 100.791 dry, stone 108.977 vs 133.443. The neutral viewer also compares lacquer and bronze. Foot plants emitted 16 visible prints on the short trace. Zero remained after standing still. The 36-print pool shrinks marks over the last 2.2 s of their 6.6 s lifetime. |
| Reflection-off anchoring | PASS | All ten views had zero skiff passes, support error 0 m and a body shadow plus one shadow per sole within 11.5 cm of its own support. Both soles measured 0 m from the ground at rest. At sprint tick 202 both are airborne, so only the body shadow is expected. |
| Walk in motion | PASS | 1,200 fixed ticks, 600 displayed samples, 30 fps, silent 1920 × 1080 MP4. The real HUD stays on. Input holds Z and W with right-drag turns, then E at tick 1174. Crossed Hurry, jetty, gangway, turn, all three steps, apron and court. Lamp lit, 41 contacts, max vertical root-to-support difference 0 m. 1,200 torso and head rays found no opaque environment intersections on this tape. The test excludes the transparent rail cutaway. It cannot cover all possible orbits. |
| Gameplay parity | PASS | The 24 earlier greybox tests passed. The Node driver compared separate lamp and gate checkpoints on both difficulties, original and raised, with and without dressing. Matched inputs, events, time and results. On the raised route the lamp completed at tick 410. W at 36, pointer corrections and J/J/K at 120/144/168 begin the attack sequence. Six kills, 100 HP and zero shots at 703 ticks Standard and 656 Story. [Every input and cue](../dev/coast/evidence/chapter.json). Eighteen layout changes checked light cleanup and fallback. No continuous story or ending claim. |
| Offline | PASS | Isolated offline Chromium profiles. Default Story/Auto with normal W keyboard input moved Arun. In a second disposable copy with only `engine/shore.js` missing, the expected local resource failure displayed “Original shore active.” Movement worked in the original court. No other runtime errors, warnings or external requests in the normal captures. |

**Story and reference distinctions.** The story introduces the suits after the bell. The earlier-light enemy shot is a diagnostic using the same fight at sunset. This never spawns foes early during play. The 01 bookmark records a camera in the old map. It cannot follow the new boat spawn at the same world coordinates. The geometry tier isolates the environment in neutral clay and retains the live characters and HUD. The 20-second video is scheduled normal-speed gameplay. Live frame timings come from a different run.

### Rendering and cost

Chromium 158.0.8127.18 headless, ANGLE D3D11 on NVIDIA GeForce RTX 3050 A Laptop GPU. Standard, High, medium character study, motion reduction off. Output 1920 × 1080. Preset scaling draws High at 1580 × 889 and Low at 640 × 360. Browser memory capacity, panel presentation, power mode and sustained thermal performance were unmeasured.

[Live intervals](../dev/coast/evidence/cadence.json) cover the same 1,200 simulation ticks driven through the normal browser display loop. One walk averaged 60.01 callbacks/s over 1,199 intervals and 19,981.3 ms. Median 16.6 ms, p95 17.9 ms, p99 18.3 ms, zero intervals above 20 ms, zero dropped simulation time and 154 mirror refreshes. The recorded movie samples at half that cadence and used 83 refreshes. Both lit the lamp. The live run used the normal interpolation and timing with deterministic input edges before simulation. No readbacks or screenshots in that run. This does not certify 60 fps on a physical display, native 1080p rendering, 4 GB memory use or an entire fight.

The profiler wraps each renderer call and subtracts the nested shadow subpass. CPU submission uses `performance.now()` and the separate synchronized total ends with a 1 × 1 pixel readback. Six draws warm each trial. Three 24-frame trials per dock variant rotate the order. Court and Low use one 24-frame trial each. Counts are medians per invocation. CPU times are milliseconds. No GPU timer queries.

| View and pass | Size | Invocations / draws | Calls | Triangles | CPU p50 / p95 |
| --- | --- | --- | --- | --- | --- |
| Dock · main | 1580 × 889 | 72 / 72 | 167 | 290,943 | 1.3 / 2.3 |
| Dock · shadow | 1536 × 1536 | 72 / 72 | 113 | 234,822 | 0.3 / 0.6 |
| Dock · selected skiffs | 320 × 180 | 24 / 72 | 8 | 1,968 | 0.1 / 0.2 |
| Dock · full skiffs, test only | 320 × 180 | 24 / 72 | 32 | 6,784 | 0.4 / 0.8 |
| First bell · main | 1580 × 889 | 24 / 24 | 159 | 329,207 | 1.6 / 2.0 |
| First bell · shadow | 1536 × 1536 | 24 / 24 | 147 | 288,070 | 0.5 / 0.7 |
| Low dock · main | 640 × 360 | 24 / 24 | 167 | 290,943 | 1.8 / 3.2 |
| Low dock · shadow | 512 × 512 | 8 / 24 | 113 | 234,822 | 0.4 / 0.9 |

The High water pass runs once every three displayed frames with a near skiff in the frustum. Its contribution fades between 18 and 22 metres. Reflection-off, the measured gate view and Low each recorded zero water passes. No independent post, contact shadow, footprint or lantern render. The hull-and-sail version preserves moving reflections at 75% fewer mirror draw calls and about 71% fewer mirror triangles. Disabling the pass entirely saved more work and removed the moving reflection. Synchronized full-frame p50 / p95 were 4.1 / 26.8 ms for the chosen version, 4.7 / 6.9 for full skiffs, 4.0 / 5.6 with water off, 5.0 / 6.3 at the bell and 8.4 / 15.0 on Low. The selected version had worse synchronized tail latency in the first trial. Its lower geometry and submission cost are measured. No claim of a faster GPU frame in every case.

### Reproduce

Use the development root with Node, Python, Playwright Chromium, Pillow, FFmpeg and FFprobe. Each script prints a new folder under `tmp/coast-runs`. Run one at a time for timing. Pass those new paths to the report in the order shown. Existing archive and manifests are read only. Temporary profiles use isolated local storage with networking off.

```powershell
node dev/greybox/check.cjs
node dev/coast/check.cjs
python dev/coast/live.py
python dev/coast/movie.py
python dev/coast/review.py
python dev/coast/cadence.py
python dev/coast/report.py tmp/coast-runs/run-l1ujqqn9 tmp/coast-runs/walk-ldstryyi tmp/coast-runs/live-8t4w07iw tmp/coast-runs/test-Jd3xRn tmp/coast-runs/raf-mr11lf31
python dev/coast/playback.py tmp/coast-runs/run-l1ujqqn9
```

The development files in `dev/coast` include the scripts above, `preview.py` for staging, `camera.js` for locked captures, `walk.js` for inputs, `sight.js` for camera rays, `neutral.js` for material checks, `passes.js` for instrumentation, `review.template.html`, `pre-coast.zip` and compact JSON in `evidence`. Large captures and the portable review stay outside the runtime. [Playback record](../dev/coast/evidence/playback.json) covers all 82 selectable views, full MP4 playback to 20 s and 600 decoded frames. The portable ZIP passed CRC and individual media hashes. ZIP SHA-256 `ce302c332669bcc00e8307d6f2c1ab299c0b0304fa9bb269b06705a8978f7f35`.

### Failed checks, remaining work and rollback

- Early shader and identifier errors were fixed before capture. A rail crossed the deck, a tree obscured the bell and repeated water highlights distracted from the route. Adjusted the rail, tree and water shading. The first walk exposed a roof and branches across the camera near frame 260. Moved that house, tree and the nearby skiff beyond the turn. Rebuilt the blank side of the distant tower. Dark shutters behind the left foe gave a 3.23-level difference in mean chest/background grayscale. Hanging patterned panels lifted that difference to 77.15 at the same bookmark. Re-recorded after those edits.
- A failed assertion required a sole shadow during the airborne part of a stride. The revised test checks the body plus actual sole distances. The first viewer check treated a canceled local video request as a playback failure. The full check preserved 17 Chromium `ERR_ABORTED` events for local MP4 reads and verified playback to the end with zero media errors. Only canceled requests for that exact MP4 are distinguished. All other failures remain fatal. No canceled media requests occurred in the game itself.
- **Remaining in 08.** Review tracking across the pursuit and side approach with a player. The tick 202 overlap limits how much the environment can separate individual silhouettes. Preserve the current movement and combat for this stage. Validate the frame-time outlier in a longer live trace with GPU instrumentation if performance sign-off is needed. The cast and lamp tender remain studies. No art or release approval is implied.
- **Safe rollback.** For the original court uncheck both route switches, then restart. For source rollback preserve later edits first, work in a separate copy and compare the 07 and 08 manifests. Restore only `engine/app.js`, `engine/arena.js`, `engine/places.js` and `engine/world.js` from [pre-coast.zip](../dev/coast/pre-coast.zip) and omit the new `engine/shore.js`. The archive also holds unchanged copies of `README.md` and `engine/surfaces.js`. All six match Stage 07. Archive SHA-256 `786496c26dfa4091f509d8cd98cc24229c41ddfb32292af8d8dcbbab32d6471a`. The 123-file control was reconstructed and verified before comparison. Keep user saves, the original archive and unrelated modifications intact.

## Resident Chapter I

**09 · PASS for the tested route and checkpoint criteria. Temporary performances and crowd art remain under review.** The game now keeps one player, scene and camera from `arrival` through `twoKnocks`. The first compulsory illustration after boarding the route is the original Chapter II `debt`. [Watch the take and compare nine views](../tmp/resident-runs/take-ycckbgkq/review.html) · [MP4](../tmp/resident-runs/take-ycckbgkq/Festival.mp4) · [Offline review ZIP](../tmp/resident-runs/take-ycckbgkq/Astra-Chapter-I-review.zip) · [Verification](../dev/resident/evidence/verification.json).

### Play and recovery

Open [index.html](../index.html) locally. Play through the prologue or select the unlocked Chapter I from Chronicle. Leave the coastal route and **Chapter I in-world story** on with greybox off. Walk up the ramp from Hurry, turn right by the rope rack and use E at the shrine. E can queue the lighting while Tomoe finishes. N or the skip button advances dialogue. You still light the wick, fight, signal the crossing, shoot the cuff, scrape and look at the channel yourself.

Break the first charge, then use E on the court after the suits have landed to send the children through. Clear both waves. The last suit is spared. Get in front of the red post, hold L to aim at the gold cuff and release. E offers a sighted automatic draw and shot from a clear position. A miss leaves the suit alive. Standard gives 4.5 s per opening and Story gives 8 s, with a 1.34 s pause between them. Approach after both knocks and use E to scrape. Follow Mira’s request through the gate to the back rail. Right-drag toward the channel or use E for guidance. After looking for 0.8 s use E again for `debt`.

For the original b-series interludes turn off **Chapter I in-world story**, then start Chapter I in Chronicle. Changing routes takes effect on entry. The other settings still allow the greybox and old court. No save keys changed.

### Ownership, edits and narrative decisions

- The 124-file [08 control](../dev/coast/evidence/source.json) was verified before changes and reconstructed for comparison. The [09 runtime](../dev/resident/evidence/source.json) has 125 files, fingerprint `67851de856a975ec6f8b561168b740b27fea9eff9bc2f6499c47adf8ce3f2717`. No outside assets, music or services were added. The story graph, both heroes, choices, three endings, prologue and archived control remain in place.
- Previously every `app.next` cleared the arena and `displayGameUI` switched to a panel or loaded a new encounter. In `engine/app.js`, Chapter I now boots the coastal lamp arena once. `engine/arena.js` creates the new `engine/port.js` controller in `enter`, delegates area interactions and objectives to it on each fixed step and disposes it in `clear`. Internal boundaries update the HUD and save directly. Only leaving for `debt` commits the area’s kills and parries and returns to normal story dispatch. Settings, failed optional script loading and older saves have separate fallback paths.
- `index.html` and `style.css` add captions and a skip control. `engine/actors.js` exposes the existing skinned joints for acting. `engine/places.js` defines the plaster wall and adjusts navigation, `engine/shore.js` blends the light, sky, water and bell in place, and `engine/world.js` provides the final look down from the rail. `engine/app.js` adds local murmur, wash, knocks and scrape effects.
- `astra-story-01.cursor` remains authoritative. Its optional `port` snapshot stores the matching ID, position, body and camera angles, wave, safety, shadow loss, roll, knocks, scrape and combat totals. Lamp location and ignition follow the checkpoint. Older saves without area data use the appropriate entry point. A reload restores a boundary, so partial waves and individual attack poses restart. Death retry reuses the scene and hero, clears temporary combat objects and restores the saved wave with full health. The first stroke, each knock and the scrape save separately.
- The source transitions from “Get in” to an already docked walk and jumps from a fight to a narrated pin. The resident interpretation starts alongside Hurry, retains the greeting and seven-year caption, lets player movement carry the passage to dusk and turns the final narrated shot into an action. Register and sleeve lines use `engine/story.js`. The unchanged illustrated path retains the narration. The crowd’s 42 other shadows plus Nao’s account for 43. The two children are part of the 42. The player opens their escape and must survive until they are safe. The children follow a timed retreat with no individual injury simulation.

### Evidence and results

| Check | Observation |
|---|---|
| Principal performances before crowd work | [Nao](../dev/resident/evidence/arrival.json), [Tomoe](../dev/resident/evidence/lamp.json) and [Mira](../dev/resident/evidence/twoKnocks.json) each had an independent 18-bone skinned figure and moving hands. Inspected the gunwale, palm-mounted roll and sleeve against b1, b3 and b8 in the running game before adding extras. [First study](../tmp/resident-runs/actors-x5pqk6to/) |
| [Continuous Standard recording](../dev/resident/evidence/take.json) | One world load and one arena entry. Two clears including empty setup and departure. No panel during the five beats, identity change or browser errors. First ticks were 1, 654, 1833, 2733 and 3901. Chapter II follows the last input. |
| [Standard inputs](../dev/resident/evidence/standard.json) | At 60 Hz leave at tick 622. E at 1796, wick at 1833, stroke at 2187. Approach with W and pointer. J/J/K presses start at 2894/2918/2942 and repeat at 24-tick intervals in range. E at 2978 signals the children. Second attack sequence starts at 3398. Hold L from 3862 to 3895, knocks at 3922 and 3951, E scrape at 4127, E exit at 4894. Finished with 80 HP, five kills, one arrow and one pinned suit. |
| [Story inputs](../dev/resident/evidence/story.json) | Assisted shot and guided look reached `debt` at 4741 ticks, 100 HP, five kills and one arrow. The shared harness reports its base `lamp` encounter as running because the controller dispatches the exit. Use `end`, the boundaries and browser save for completion. Both traces and both recovery JSON files reproduced byte for byte. |
| [Checkpoints](../dev/resident/evidence/skip-reload.json) and [browser reloads](../dev/resident/evidence/reload.json) | Ten saved states including stroke, second wave and knock counts. Real offline reload plus skip at all five IDs using isolated saves. Correct carried or lit state, distinct actors, no extra stroke and no skip past required play. |
| [Death menu](../dev/resident/evidence/death.json) and [miss](../dev/resident/evidence/retry.json) | Idling after loading wave two killed Arun at tick 966. Retry encounter kept the hero and scene, children safe and lamp lit. In the input test, a vertical miss with assistance off and an E press against the closed cuff failed to pin. The next opening accepted a fresh assisted shot. |
| [Live controls](../dev/resident/evidence/live.json) | Separate unmodified frame loop from `cut`, then Play, skip the prologue’s last scene, hold W through N, release, Escape, Resume and W again. Seven-year caption visible, movement continued and released correctly. No errors. |
| [Muted replay](../dev/resident/evidence/muted.json) and missing files | 22 nonempty caption samples include the first stroke, loss, knocks, scrape, Mira and water. Missing [port](../dev/resident/evidence/script.json) or [shore](../dev/resident/evidence/shore.json) showed illustrated arrival and a playable lamp. Missing [motion and Arun bundle](../dev/resident/evidence/rig.json) retained the resident route with original fighters. [Explicit opt-out](../dev/resident/evidence/illustrated.json) reached the illustrated route. Only deliberately removed files produced missing-resource errors. |
| [Comparison](../dev/resident/evidence/before.json) | All nine approach samples matched player position. The instrumented muted replay also matched camera position and FOV at all nine. No claim of identical lighting or matching frames after the wick. |

The offline Chromium 158 recording uses High at 1280 × 720 with the live HUD. The separate live check reported the NVIDIA GeForce RTX 3050 A Laptop GPU through ANGLE D3D11. The take uses recorded Arena inputs, two fixed simulation ticks per displayed frame, and game sound effects scheduled on an offline audio clock. FFprobe measured 2,448 H.264 frames at 30 fps and 81.6 s of both video and stereo AAC. Verified nonzero decoded mix near each logged cue, offline playback, seeking and ZIP CRC. These measurements do not establish real-time 1080p performance or audio latency. The full take is a scheduled replay. The live keyboard test covers the entrance.

### Repeat from the game root

Use local Node, Python with Playwright Chromium and Pillow, FFmpeg and FFprobe. Each test prints its own new directory. Substitute those names below. The original pre-crowd study is retained separately. Re-running `show.py` today includes the crowd. The optional local viewer ZIP contains only review material, SHA-256 `95cdc25c8601d6375d52935c6406861c882f2b403912b9af7820a2f461aaf0a9`.

```powershell
node dev/resident/route.cjs
$test = 'tmp/resident-runs/test-sCtw4g'
python dev/resident/show.py
python dev/resident/qa.py $test
python dev/resident/live.py
python dev/resident/control.py $test
python dev/resident/capture.py $test
python dev/resident/capture.py $test --movie
python dev/resident/report.py tmp/resident-runs/take-ycckbgkq tmp/resident-runs/before-z6wb10z6 tmp/resident-runs/views-wj2s8vpu tmp/resident-runs/test-sCtw4g tmp/resident-runs/qa-zrg1ccb_ tmp/resident-runs/actors-x5pqk6to tmp/resident-runs/live-pcxbjisk
node dev/coast/check.cjs
node dev/greybox/check.cjs
node dev/motion/measure.cjs
node dev/combat/run.cjs
```

The scripts, `take.js`, `review.html`, control ZIP and compact JSON live in `dev/resident`. Movies, all screenshots, game copies and the viewer are excluded from shipping. The earlier optional paths passed the coastal checks including 18 transitions, greybox checks, 14 movement checks and 78 combat checks. Runtime JS syntax passed. Test contexts are isolated from player profiles.

### Corrections, limitations and rollback

- Initial checks found a blocked navigation link by the new wall and a missed cuff at about 4 m with the 16 m bow zero. Rerouted the link and used the target distance during the cuff challenge. A valid hit still needs a clear path and the same open window at impact. Review also led to local light for Mira, a lowered conversational blade and a view of water from the rail.
- The first role-count assertion included the restored pinned suit as a duplicate. It now checks each role and the extra suit separately. Extended the cold browser wait. Made the new caption probe optional for the 08 control, and used the existing local Playwright cache for the review player after the default lookup failed. All were rechecked.
- **Remaining in 09.** Nao, Tomoe and Mira are temporary programmatically posed local figures. The gunwale brace, eye lines, hands, cloth and crowd paths are approximate. The script gives the crowd a shared reaction and choreographs their withdrawal. There is no lip sync or voice track. Artist-authored final rigs and performance animation for those three roles have not been supplied. Review sightlines on free camera detours and the retreat with players before art approval. No release or frame-rate sign-off.
- **Safe rollback.** Disable the in-world option for the illustrated path. For exact 08 source recovery make a fresh copy and preserve later edits. Compare manifests, restore only `index.html`, `style.css` and `engine/{app,arena,actors,places,shore,world}.js` from [pre-resident.zip](../dev/resident/pre-resident.zip), and omit `engine/port.js` in that copy. Verify against the 124 control hashes as in `control.py`. Archive SHA-256 `803541b0a411532f49656fc036bb221692e51c280a9e4b7d93bd345857ee9ea1`. Leave saves and other edits intact.

## Red gate combat

**10 · PARTIAL.** Technical checks passed for the resident Chapter I gate. A first-time player still needs to describe a hit and try a different response. The isolated form and its two-round automation are ready. No human playtest, final animation approval or live frame-rate claim is recorded.

[Play ASTRA](../index.html) · [Watch and compare](../tmp/exchange-runs/review-vz6_grkf/review.html) · [Mixed take](../tmp/exchange-runs/review-vz6_grkf/Gate.mp4) · [Offline review ZIP](../tmp/exchange-runs/film-xsg9m2eo/Astra-Gate-review.zip) · [Isolated first play](../tmp/exchange-runs/trial-5fz5_pg0/game/index.html) · [Verification](../dev/exchange/evidence/verification.json)

### Scope and operation

The starting [09 manifest](../dev/resident/evidence/source.json) matched all 125 runtime files. [10 manifest](../dev/exchange/evidence/source.json) · `06917fcb2d79f68da1d3029a1b30574e422fa3b39068d8de580d5174315da202`. Open the original index locally, use the in-world coastal Chapter I and leave greybox off. The new rules are scoped to the resident area. The illustrated fallback, greybox and later chapters retain their earlier balance. The five original L traces therefore have a separate resident-gate counterpart. Both routes still use the same offline r128 script chain. No save changes, third-party assets or new services.

- In `engine/arena.js`, `attackRows` and `responses` set anticipation, active intervals, end, root travel, tracking cutoff, recovery, legal cancels, reactions, sounds and Story overrides. `GateCombat` handles the new decisions and keeps the original sweep, per-target set, movement constraints, recoil, formations, arrows, lock and fixed-step hit stop. `engine/motion.js` maps elapsed attack time onto authored contact and closing keys. Presentation only updates attachments. The shorter riposte reuses the second light clip. The finisher and heavy use retimed existing studies.
- In `engine/actors.js` and `engine/rig.js` a shade brings its forearm across its neck and winds back. The runner drops its shoulder before it commits, then turns its side. The archer raises the bow, draws against a moving string, fixes an aim point and checks for obstruction again at release. A hit from the bow during the draw interrupts the shot. The register and gateposts provide cover. Only one enemy can commit at a time. A new attack requires time in view. Waiting fighters try open flanks and archers search for a navigable sight line. A committed swing can still connect if the player turns away.
- `engine/app.js` adds spatialized local effects, controls and separate switches for advice and windup rings. `engine/port.js` keeps the child signal, two waves and the retryable nonlethal pin. `index.html` and `style.css` add the optional **T** timeline with the seed, tick, buffered key, phase bars and recent events. The movie has shake disabled. The opposite shoulder tests also disable rings and combat advice.
- Use J for the chain, K to break an incoming brace, Q facing the blade, then J to riposte. Shift and a direction evade. F locks, X switches and manual look unlocks. Hold L and release for an arrow. E still signals the children, assists the open cuff and answers both knocks with a scrape. In the original all-lethal fallback the last suit dies. In the resident version the sixth suit remains as the pin target after five kills.

| Move | Active seconds from start | End | Tracking ends | Root travel budget |
|---|---|---|---|---|
| J 1 and 2 | 0.140–0.310 | 0.420 | 0.105 | 0.43 m |
| J 3 | 0.225–0.438 | 0.640 | 0.140 | 0.56 m |
| K | 0.390–0.625 | 0.940 | 0.190 | 0.77 m |
| Riposte | 0.108–0.286 | 0.480 | 0.085 | 0.69 m |
| Shade | 0.690–0.974 | 1.830 | 0.360 | 0.44 m |
| Runner | 0.650–1.060 | 2.080 | 0.250 | 2.83 m |
| Archer | 1.040–1.200 | 2.160 | 0.710 | Stationary |

Distances are tuning inputs. Collision, target distance and velocity can shorten a lunge. Story adds 190, 200 and 260 ms of anticipation to shade, runner and archer, respectively. Its fresh guard lasts 315 ms versus 195 ms on Standard. Riposte eligibility is 1.09 s versus 0.77 s. Story retains wider bow assistance. A light can dodge at 310 ms or chain at 350 ms. A heavy exposes Arun until its first dodge cancel at 840 ms. Hit stop slows the simulation to 40% in whole ticks. Contact settings range from 12 ms on a glance to 71 ms on a riposte.

### Replays and tests

Actual key and pointer edges at 60 Hz are in the linked tapes. No teleport, health edits, damage overrides or test-pattern detector drive a win. The adaptive input script generates a tape and starts a fresh arena to replay the edges without the decision code. The seed governs formation variation and combat particles. Audio noise is not bit reproducible. Inputs use elapsed ticks before the next step. Events refer to the resulting simulation step. Reported HP includes healing. Every tape ended in `debt` with both children safe, five kills, one successful pin, two knocks and the player scrape.

| Approach | Standard | Story | Example from Standard |
|---|---|---|---|
| Defensive | [94.58 HP, 4 deflections](../dev/exchange/evidence/defense-standard.json) | [100 HP, 3 deflections](../dev/exchange/evidence/defense-story.json) | Q at 270, deflect 278, J at 282, riposte lands 292, recovery 303. Pin 1186. |
| Aggressive | [100 HP](../dev/exchange/evidence/aggressive-standard.json) | [100 HP](../dev/exchange/evidence/aggressive-story.json) | Approach with W and pointer. J at 162, 183 and 204. Two early glances and a hit taken at 232. K at 786 breaks the brace at 813. Pin 988. |
| Mixed | [91 HP, 4 shots](../dev/exchange/evidence/mixed-standard.json) | [100 HP, 4 shots](../dev/exchange/evidence/mixed-story.json) | L from 123–147 and 174–198. E at 225. K at 237 breaks the brace at 264. The rush hits at 335. J at 354 punishes the exposed side at 368. L from 807–831 interrupts the archer at 838. Last L from 1062–1094 pins at 1101. |

- [20 focused checks](../dev/exchange/evidence/checks.json) include cancel and release, pause, stun, a late shoulder sidestep, a locked target swap, post and wall cover, archer navigation and a timed miss, one commitment at a time, death, aim support and fallback motion. Synthetic sweep fixtures used offsets of 0.54 and 0.56 m around the 0.55 m radius. The inner and a second body each took one hit after two samples. The outer body took none. Fixture results are separate from the wins.
- Compared recorded J edges four, six and eight ticks before the first legal chain with 67, 100 and 133 ms buffers. The four-tick option dropped the six-tick press. The eight-tick option retained the oldest tested press. Kept **100 ms**. A legal command starts on input. A pending guard or draw requires its key to stay held. Pause, focus loss and interruption clear that pending command.
- [Original L traces](../dev/exchange/evidence/original-L.json) use Standard at 60 Hz, five held ticks out of 30 until death, completion or 50 s. All five had zero wins, shots and kills. Gate, escort, stairs and oni ended in death at ticks 870, 835, 890 and 1146. The duel timed out at 82 HP. The new resident test died at 20.1167 s with zero shots and kills. The earlier combat suite passed 78 cases. Also ran the greybox, motion (14/14), coastal (18 transitions) and local rig checks.
- [Continuous route evidence](../tmp/resident-runs/test-Za1kY2/) covers the walk from Hurry on both difficulties, ten skip/restores and wave-two death at tick 1130, retry, missed shot, expired window and fresh pin. [Browser QA](../tmp/resident-runs/qa-l1yn45hy/) checked the original five saves, death menu, opt-out and deliberately missing bundles. Those route runs preceded the logging-only correction for idle action age. The final three Standard browser replays match Node event steps, kinds, roles, move IDs and targets from the gate to `debt`.
- The High 1280 × 720 take uses Chromium offline, the real HUD, pre-recorded edges, two 60 Hz ticks per presented frame and game effects rendered through a synchronized offline audio clock. FFprobe measured 977 H.264 frames at 30 fps and stereo AAC, both 32.567 s. Tested local playback, slow motion, seek through the end, decoded sound near the cues, all 26 frame selections and archive CRC. No live 1080p/60 measurement. The [before run](../tmp/exchange-runs/control-lpgkbasd/) matches camera and hero positions at 210, 228, 244 and 260. The later positions diverge as contacts and recoil change.
- [Opposite shoulder](../dev/exchange/evidence/visibility-off.json), [medium](../dev/exchange/evidence/visibility-medium.json) and [reduced](../dev/exchange/evidence/visibility-reduced.json) showed the first shade and runner contacts at 278 and 369 with warning rings, coaching, sound and shake off. Character and weapon overlap is still possible at close range. Temporary rigs and procedural enemy poses remain in use.

### First-play check and repeat commands

The [separate test](../tmp/exchange-runs/trial-5fz5_pg0/game/index.html) is a disposable game copy with its own local keys. A player explains the first hit, repeats the seed with a different response, then records the result and can save a local JSON. Nothing is sent. [Automated form proof](../dev/exchange/evidence/trial-automation.json) records idle and held-guard outcomes at the same first shade contact. It does not establish comprehension. **Outstanding** · obtain one first-time player's unprompted explanation of the cause and their changed response on the second attempt. Compare it with the exported event log. The suite has no such observations yet.

From the game root use local Node, Python, Playwright with Chromium, Pillow, FFmpeg and FFprobe. The drivers print fresh folder names. Substitute those printed names on rerun. The review builder accepts folder names relative to `tmp/exchange-runs`. The last argument selects the earlier combat suite. The illustrated route is kept separate from the resident fight.

```powershell
node dev/exchange/check.cjs
node dev/exchange/run.cjs 90741
node dev/exchange/run.cjs --replay dev/exchange/evidence/mixed-standard.json
node dev/combat/run.cjs
node dev/resident/route.cjs
python dev/resident/qa.py tmp/resident-runs/test-Za1kY2
python dev/exchange/control.py
python dev/exchange/capture.py tmp/exchange-runs/tapes-lVn5vZ
python dev/exchange/capture.py tmp/exchange-runs/tapes-lVn5vZ --movie
python dev/exchange/sight.py
python dev/exchange/trial.py
python dev/exchange/report.py control-lpgkbasd tapes-lVn5vZ checks-JYeIwx views-5mznf77i film-xsg9m2eo sight-kly0t0sc trial-5fz5_pg0 ../combat-runs/run-bUrAGV
node dev/rig/validate.cjs
node dev/greybox/check.cjs
node dev/motion/measure.cjs
node dev/coast/check.cjs
```

`dev/exchange` holds these checks plus `harness.cjs`, `trial.js`, `review.html`, `pre-exchange.zip` and compact evidence. Large captures and trial copies stay under `tmp`. The final browser run used `tapes-vi9qsQ` and all six were byte-identical to the later `tapes-lVn5vZ`. ZIP SHA-256 `c2f10e445fb1dc89d700f13981e982d90c9653475277306aef1c1020105aa238`.

### Corrections and rollback

- Red checks first showed the old queue executing an early second swing and losing an evade just before recovery. Early fight views showed waiting fighters crowding the player when a berth was obstructed. The revised slots prefer the landing flank and avoid the children. The archer initially alternated between graph points by the narrow aisle. Finishing the approach to the turn fixed that. The archer went from behind the register to a clear line before drawing.
- The first graze fixture accidentally triggered spawn separation. The new points clear the spawn radius. The timeline test now drains the DOM key timestamps before advancing the separate recording clock. The trial initially read the default prologue before the isolated save was seeded. Its script now runs before app initialization and protects typed answers from gameplay keys. A missing start time on the initial idle produced a non-finite debug age. Defaulted it to zero and repeated the captures.
- **Safe rollback.** Use the illustrated Chapter I setting for the earlier path. For exact Stage 09 work in a separate copy. Preserve newer edits and restore only `engine/{actors,app,arena,motion,port,rig}.js`, `index.html` and `style.css` from [pre-exchange.zip](../dev/exchange/pre-exchange.zip), SHA-256 `01195f1d96b68bda6b818d6e89d90ae00ea1b073322f72df7df85070d7ca57fe`. `control.py` verifies the reconstructed 125-file 09 snapshot. Keep normal saves, the existing game ZIP and unrelated work intact.

## PC presentation

**11 · PARTIAL.** The automated slice passed the checks below. A physical controller session and a hardware listening check are still open. Neither recorded voices nor field recordings were supplied. The player-facing defaults use contextual guidance and the original Story profile. The optional developer tools require `?dev=1`. The current project remains the development copy. The original ZIP and Stage 01 fixture are untouched.

[Play locally](../index.html) · [Independent PC ZIP](../tmp/presentation/package-zvoj1ytc/Astra-PC-Stage-11.zip) · [Review with six matched comparisons](../tmp/presentation/review-cck67x00/index.html) · [Quiet walk](../tmp/presentation/walk-pv5i_5k9/Walk.mp4) · [Guided fight](../tmp/presentation/combat-52tvtds_/Gate.mp4) · [Checks and capture metadata](../dev/presentation/evidence/verification.json)

### Scope, decisions and sources

- Compared all 125 Stage 10 files before editing. [Stage 11 manifest](../dev/presentation/evidence/source.json) covers 129 files, SHA-256 `db5909616880f68d8a7d40be925ce84e4829fe84516e5e750375e66fe9d4490f`. Original story IDs, Three r128, save slots, prologue jump, both heroes, choice graph and endings remain intact. Reused and extended the existing settings key. The controls, audio and command help serve the shared app. Resident Chapter I has the specific spatial staging. The muted traversal ended at `debt`.
- Changed `index.html`, `style.css`, `engine/app.js`, `engine/arena.js`, `engine/port.js` and `README.md`. New `engine/controls.js` maps named actions to canonical legacy input codes at the simulation boundary. Multiple simultaneous sources own one action until the last release. Held/toggled walk, guard and draw clear on pause or lost focus. Controller reconnect requires neutral. Remapping rejects conflicts, reserves arrows and menu navigation and keeps right drag. Keyboard-only look, stick dead zone, separate sensitivities, invert, motion reduction, aim assist and an optional extra 120 ms of deflection timing are independent.
- New `engine/presentation.js` uses the presented camera, one active objective and a ray against level collision. Occluders suppress the spatial key. Behind-camera and edge positions give direction without a floating interaction key. A likely enemy overlap defers to the upper prompt. Lock and attack direction have distinct shape or text. The lower stack reserves space for captions, the boss, messages and optional commands. Health appears under threat or when damaged. Focus becomes actionable in Chapter VI. Hidden mode leaves the player’s caption preference and essential signals intact. Standalone story panels keep their readable text. Pause uses inline SVG.
- Moved GameAudio to `engine/audio.js`. The 14 mono 16 kHz PCM16 effects in `assets/audio/strait.js` are original project work generated locally with `art/source/strait-audio.py` and NumPy, without third-party samples or music. SHA-256 `e964f8a1374b7a022bf4aab902c970f3ab368c9a9e1133105887b4fcedd8028e`. The existing synth covers uncached and missing clips. Ambient, dialogue and signal, action and UI buses have caps of 4, 3, 10 and 2 events respectively. Same-cue repeats within 45 ms are suppressed. Nearby repeats are attenuated. The bell ducks ambience to a target of 14% and starts restoring it at 1.35 s. Stereo pan and attenuation use listener-relative positions at emission. Long sounds do not continuously track a moving listener. No HRTF claim.
- **Reference tension.** The treatment describes the sleeve in relation to Kurogane, while the playable gate and comic stage an empty suit. This stage retains the existing nonlethal pin and red-post signal. The dialogue bus currently carries movement near the cast and the sibling signal. No spoken lines are synthesized or implied. Missing recordings include Nao, Arun, Mira, Tomoe and festival voices, shoe contacts on timber, wet paving and puddles, lamellar and fabric movement, blade, guard and string foley, post knocks, scrape, hull creaks, water and bell tails. Original designed effects stand in for recorded foley. Chapter I uses authored plant and nock events. Legacy procedural travel uses its existing grounded stride threshold and fallback bow release.
- Development changes live in `dev/presentation/` plus the startup assertion in `dev/combat/run.cjs`. The original expected script list is still required on pre-presentation copies. This version requires the same order with exactly the four new local scripts before `app.js`. Older developer capture utilities that expect unflagged T, G or preview settings belong to their historical builds. No permanent developer controls appear in a normal launch.

### Measured results

- **PASS** · [Package smoke test](../tmp/presentation/package-zvoj1ytc/package.json). The [copy at the project root](../Astra-PC-Stage-11.zip) matches the checked package. The independent ZIP contains 123 entries, 30,952,403 bytes, SHA-256 `1e7c4c2b83df2433f950c0cf011a7aa8ce6ac51acf8a04d8484c2d88d4048835`. CRC checked, extracted to a new directory and tested via offline Chromium file URLs with isolated storage. Fresh Play reached the mooring and Continue reached the resident port. W, keyboard turn, pause and resume worked with the live loop. Geometry was available via the development query. No captures, authoring sources or QA tools are in the package.
- **PASS** · [Keyboard, mouse, audio and lock](../tmp/presentation/devices-to9m_o_1/gateFight.json), [synth and mooring](../tmp/presentation/devices-to9m_o_1/moor.json), [touch Astra](../tmp/presentation/devices-to9m_o_1/stairs.json). Tab and Enter opened controls and binding capture. J conflicted and H replaced Q. A held J plus left mouse press, keyboard release and mouse release produced one press and one release. Blur during a ready draw cancelled without firing and suspended sound. The next deliberate release emitted one shot. The bus test observed 10 action voices, one accepted knock in a burst of 32 and gain recovery above .92. Chapter VI touch first returned the low Focus cue at 35. Ordinary touch strikes earned 100. One tap then spent it and emitted one pulse.
- **PASS** · Nine isolated action tests, 20 Stage 10 combat checks, 78 earlier checks and the exact Stage 10 mixed Standard replay. [Foot contacts](../tmp/presentation/foley-jGZRE7/footsteps.json) use Z + A for 37 ticks, settle for 12, then Z + W for 437 across a real puddle. All three surfaces sounded. [Standard guard](../tmp/presentation/foley-jGZRE7/guard-false.json) and [timing assist](../tmp/presentation/foley-jGZRE7/guard-true.json) used Q at elapsed tick 262 through 286. Impact at zero-based tick 277 blocked at 97.14 HP or deflected at 100 HP respectively. [Bow release](../tmp/presentation/foley-jGZRE7/bow.json) used L from 123 to 147. No shot sounded during the input callback. One arrow and sound followed in the evaluated pose.
- **PASS** · [Muted playthrough](../tmp/presentation/muted-c3eieasl/muted.json). Standard 60 Hz inputs, no damage or transform edits, one resident world from arrival through both waves, five defeated, one spared and no compulsory panel before Chapter II. Even with ordinary captions toggled off, the mute override displayed the first knock, both knocks and scrape at sampled ticks 4042, 4083 and 4252. Actual cue events were 4031, 4060 and 4239. The light, bell, nonlethal shot, water look and answer completed. This is evidence for the requested slice only.
- **PASS under emulation** · [Standard-mapped virtual controller](../tmp/presentation/pad-l1vb5kah/controller.json) in Story difficulty. A Gamepad API double supplied buttons and analog axes to the application poller. The test scheduled frames, drew selected views and provided the existing gate checkpoint. It selected Continue, navigated pause and Controls, disconnected during draw, confirmed held A did not resume, then returned through neutral. The two waves, five kills, assisted sleeve shot, scrape and water look reached `debt`. No physical pad, operating-system mapping or gamepad-only browser audio activation was verified. Touch used Chromium emulation.
- **PASS** · 32 HUD samples including 160% captions with high contrast at 1280×720, 1920×1080 and 2560×1080. [Layout conflicts](../tmp/presentation/views-49rydbbd/layout.json) were empty for the measured visible HUD boxes. Matching comparison cameras and player positions agree within 1 mm. High preset, reduced motion, DPR 1. Output text uses the full viewport. WebGL drawing buffers measured 1280×720, 1580×889 and 1580×667 respectively on ANGLE reporting an NVIDIA GeForce RTX 3050 A Laptop GPU. The existing High internal width cap is unchanged. Some model overlap remains possible during free camera motion. These samples do not prove every pose or screen size.
- **PASS** · [Exploration recording log](../tmp/presentation/walk-pv5i_5k9/recording.json) and [combat recording log](../tmp/presentation/combat-52tvtds_/recording.json). No visible HUD boxes over all 210 exploration frames. Always-visible guidance enabled over the 975-frame fight and exchange. No detected HUD box collisions or overflow during either take. Browser playbacks used the resident walk tape and the mixed Standard tape, respectively. The combat tape includes the L draw at 807, release at 831 and interrupt sound at elapsed index 837, the 838th simulation tick. Both clips use real DOM, 1280×720 H.264, AAC stereo from the game graph, scheduled 60 Hz simulation and 30 recorded frames per second. They do not measure live performance, controller latency or speaker quality.

### Reproduce in the development copy

Use the game root, Node, Python with Playwright Chromium and Pillow, plus FFmpeg and FFprobe. Only regeneration of the source effects needs NumPy. All tests use isolated contexts or in-memory arenas. Every capture creates a fresh folder under `tmp/presentation`. Replace the route folder and final report arguments with the printed directory names on a new run. The packaged file test uses a live loop. Gameplay tapes use fixed ticks for comparison.

```powershell
node dev/presentation/actions.cjs
node dev/presentation/contacts.cjs
node dev/combat/run.cjs
node dev/exchange/check.cjs
node dev/exchange/run.cjs --replay dev/exchange/evidence/mixed-standard.json
node dev/resident/route.cjs
python -B dev/presentation/before.py
python -B dev/presentation/devices.py
python -B dev/presentation/controller.py
python -B dev/presentation/media.py tmp/resident-runs/test-oYy8v1 views
python -B dev/presentation/media.py tmp/resident-runs/test-oYy8v1 walk
python -B dev/presentation/media.py tmp/resident-runs/test-oYy8v1 combat
python -B dev/presentation/media.py tmp/resident-runs/test-oYy8v1 muted
python -B dev/presentation/pack.py
python -B dev/presentation/report.py control-_73ca8p0 views-49rydbbd walk-pv5i_5k9 combat-52tvtds_ muted-c3eieasl pad-l1vb5kah devices-to9m_o_1 foley-jGZRE7 package-zvoj1ytc
```

### Corrections, limits and rollback

The first startup test caught the missing prior-node reference after removing the banner. Restoring it fixed the prologue handoff. A test initialization typo prevented the browser probe from starting and was corrected. The initial muted still missed the first knock because the tape bookmark was after impact. Sampling the actual event interval fixed the evidence. The initial gain recovery probe ended its only ambient voice before recovery and timed out. It now observes an active surf tail and the next surf event. The old script order assertion initially failed 1 of 78 tests. The revised version checks both exact orders and the original fixture remains unchanged. A first resize test captured the previous drawing buffer while CSS was settling. The final test waits for actual canvas dimensions and asserts the width cap and aspect before accepting each frame.

The remaining hands-on checks are a physical standard gamepad, actual touch device, listening on laptop speakers and headphones, browser audio activation and usability review. Recorded foley and dialogue are pending. The prior first-time combat comprehension check remains open. No performance or release approval is inferred.

For rollback, preserve any newer edits and reconstruct Stage 10 in a separate folder with `python -B dev/presentation/before.py` as the verification reference. Restore the six existing shared files listed above and `dev/combat/run.cjs` from [pre-presentation.zip](../dev/presentation/pre-presentation.zip), SHA-256 `375171817fc18cb01d6b449d5bfd37dcef0594177f697045f34c627e7ffc8d8b`. Omit the four new runtime scripts in that copy. Verify against [the Stage 10 manifest](../dev/exchange/evidence/source.json). No save reset, data migration or original archive replacement is needed.

## Renderer profiling

**Stage 12 · PARTIAL.** All three current Chapter I Native runs met the percentile limits. Two unexplained gameplay intervals exceeded 50 ms in the first run. Keep the 60 fps milestone open.

[Offline frame viewer](../dev/profile/evidence/inspector.html) · [Per-run tables](renderer-tables.md) · [Machine, methods, fingerprints and experiments](renderer-method.md) · [Raw traces](../dev/profile/evidence/raw-traces.zip) · [Verification](../dev/profile/evidence/verification.json)

### Hardware and findings

On this i5-13450HX laptop the active renderer reported NVIDIA GeForce RTX 3050 A Laptop GPU, 4,094 MiB, driver 617.71, ANGLE D3D11, Chromium 158 and Windows 11. The power plan was Balanced on AC. WebGL 2 elapsed queries measured whole draws. Headless 1920 × 1080 output does not establish physical display pacing on either the 144 Hz or the 59 Hz monitor. GPU time per pass, physical input latency and process VRAM remain unknown.

The current build is `c884d196d6942dd768de8c4fe77cac4b8043ffdb3df54d959b158d597c6d5545`. Select **Chapter I · Native · primed** in the viewer. The table includes retries, with ms for all timing columns. The separate cold entry took 6,905.4 ms to first submission followed by a nine-second warm-up. Cold launch varied considerably across processes.

| Native 1920 × 1080 | Frames | p50 | p95 | p99 | >33.3 | >50 | Longest | GPU p50 | Entry |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Warm 1 | 5,391 | 16.6 | 17.9 | 18.4 | 6 | 3 | 167.7 | 8.017 | 107.6 |
| Warm 2 | 5,400 | 16.6 | 17.9 | 18.4 | 1 | 1 | 133.9 | 8.248 | 101.0 |
| Warm 3 | 5,400 | 16.6 | 17.9 | 18.3 | 2 | 1 | 149.9 | 8.141 | 86.7 |

The longest intervals cross the deliberate restart. In run 1, ticks 2734 and 3972 took 66.1 and 60.3 ms. Tick CPU times were 10.6 and 5.7 ms, draw GPU times 13.91 and 11.24 ms and neither frame linked a program. The missing time is unexplained. Runs 2 and 3 had zero non-entry, non-retry hitches above 50 ms. The final third run has three frames without a usable GPU duration. They retain their CPU and frame-interval measurements.

**PASS for replay and instrumentation.** Six series each have a new-process cold launch, three 5,400-step replays and a separate resource stress run. All 18 warm traces exercised the actual offline app. The app retained its own frame scheduler. All-pass calls and triangles balanced for every submitted frame. The current cold entry counted 237 main, 175 shadow and 8 local reflection calls. The 24 combinations in the viewer were checked offline.

* The [Chapter I inputs](../dev/profile/inputs.json) use Standard and seed 90741. The bell sounded at tick 2187. Both waves started at 2733 and 3280. The archer released at 3683. The sleeve was pinned by 4010 with five kills and 79 HP. Knocks occurred at 4031 and 4060, the scrape at 4239, the orbit at 4550 and restart at 4900. No actor state or damage edits were used.
* In the Stage 11 control the wave-entry simulation frames took 135.3–173.6 ms. The current Native series measured 1.6–4.0 ms for the same two steps. The first archer release in the earlier Native run coincided with a 523.8 ms interval and a new shader program. Preparing the real shaft on the first load removed that link in all three current replays. The same intervals were 15.3, 17.7 and 16.0 ms. Process and driver caches varied, so the full timing difference cannot be attributed solely to preparation.
* The busiest later scene by sampled draw submissions was Burning Pier. Stage 11 High at 1580 × 889 had p95 of 21.5, 21.3 and 21.5 ms with the mirror every third frame. Performance at 1152 × 648 recorded 18.0, 18.0 and 18.2 ms, with no gameplay hitches over 50 ms outside entry and retry. That lower preset missed one p95 check. Earlier Chapter I Performance p95 was 18.2, 18.2 and 18.0 ms. Both lower-preset series predate context recovery cleanup and Chapter I arrow preparation. Balanced was functionally checked. Only the current Chapter I Native result applies to the latest complete fingerprint.

**PASS for recovery and bounded renderer counts.** [Live checks](../dev/profile/evidence/restore.json) exercised the saved High alias with reflections disabled, all three presets, a 70% override, 720p, ultrawide, an emulated DPR change from 1 to 1.5 and back, forced WebGL loss, pause, restoration, manual resume, right-drag, restart and a preset switch. The pause control retained its CSS size across 1080p scale changes. No final browser or GL errors were recorded. A physical monitor move remains untested. Ten matched retries in the current Native build held 24 textures, 137 geometries and 35 programs. All six series had flat renderer counts at the matched retry samples.

**PASS for regression checks.** [Test log](../dev/profile/evidence/regression.json) includes syntax checks, scale and geometry lifetime, 9 action checks, 20 gate combat cases, the resident Story and Standard routes including wave-two death and 78 combat checks. [Capture metadata](../dev/profile/evidence/views.json) records six matching camera, position and health samples for each of four configurations. Compare [control](../tmp/profile/views-xn1blq7j/control-1140.png), [Native](../tmp/profile/views-xn1blq7j/native-1140.png), [Balanced](../tmp/profile/views-xn1blq7j/balanced-1140.png) and [Performance](../tmp/profile/views-xn1blq7j/performance-1140.png). The lower preset visibly softens fine rope and roof edges. The [seven-second input replay](../tmp/profile/views-xn1blq7j/jetty.mp4) is silent, 210 frames at 30 fps and 1080p output with a fixed capture schedule. These images and clip use the earlier timed build. They are visual evidence only.

### Implementation and reproduction

* `engine/app.js`, `engine/arena.js` and `engine/world.js` implement preset and scale selection, effective display pixels, aspect, GL limits, shadow budgets, settings compatibility, pause and recovery. Auto chooses Balanced on hardware and Performance on detected software. The scale stays fixed until the user or viewport changes it. The existing save keys and input coordinates remain intact.
* `engine/shore.js` switches between disabled, localized skiffs and detailed skiff reflections. The original full planar mirror remains available in later areas. `engine/actors.js` caches fitted geometry by character for one area and retains independent bones, animation and equipment. `engine/arena.js` prepares the roster's geometry at load and submits the first shaft beyond the far plane on resident Chapter I entry. No changes to the story, engine revision, art, sound files, original ZIP or prior saves.
* `README.md` documents the options. `dev/profile/` contains the driver, input tape, census, instrumented page, isolated graphics and shaft experiments, checks, evidence, rollback snapshots and offline viewer generator. The detailed tables and protocol are in `docs/renderer-tables.md` and `docs/renderer-method.md`. No test script, report, archive or capture is loaded by index.html.

Run from a development copy on the named Windows laptop with Node, Python, Playwright Chromium, Pillow, FFmpeg and FFprobe available. Close other GPU loads. The complete command runs the constituent tests serially and regenerates evidence. The recorded session ran those legs individually while investigating failures. The full 18 warm replays alone require at least 27 minutes.

```powershell
python -Bu dev/profile/reproduce.py
```

For a short regression run use `python -Bu dev/profile/regress.py`. For the current Native series use `python -Bu dev/profile/bench.py primed arrival native full`. Rebuild the current report with `python -Bu dev/profile/report.py`, `python -Bu dev/profile/verify.py` and `python -Bu dev/profile/inspector.py`. Those reporting commands read the recorded folders in tmp/profile. Large captures and disposable copies stay there. The [verified raw archive](../dev/profile/evidence/raw-traces.zip) contains 83 entries, SHA-256 `9c0b2efee2fec8a25096a571710f7dd0f14047fd3a70972a69346ed1844a1a78`.

### Failed checks, remaining work and rollback

The first harness launch had an invalid strict directive. A stop-condition bug let the first retry loop run 71 times. Keep that full log and use the first ten matched retries. A local Python report import collision initially interrupted the graphics study. The first recovery test returned GL error 1282 from deleting old shadow handles in the restored context. Correcting the cleanup order resolved it, including a subsequent restart. Local file Resource Timing was unavailable. A separate tag load probe recorded 45 events. All corrected checks were rerun.

1. Trace browser scheduling, compositing and uploads around ticks 2734 and 3972. Require a fresh three-run hardware trace with no unexplained gameplay stalls. Check actual presentation on the laptop display separately.
2. Profile the 134–168 ms checkpoint restart path and variable multi-second cold entry. General shader compilation had inconsistent results. Keep only the targeted arrow preparation pending stronger evidence.
3. Repeat the lower presets on the current fingerprint, including Balanced, and test a physical monitor transfer and loss during combat. No claim of release readiness or lock at 60 fps.

For safe rollback, keep newer work in place. Reconstruct the Stage 11 control in a separate directory using `python -B -c "from dev.profile.bench import control; print(control()[0])"`. The helper uses [the saved files](../dev/profile/pre-profile.zip) and checks the Stage 11 hashes during reconstruction. Verify all 129 files against [the original manifest](../dev/presentation/evidence/source.json) before using the copy. The [earlier timing files](../dev/profile/timed.zip) and [preparation comparison](../dev/profile/before-shot.zip) allow the study and timing fixtures to be reconstructed without modifying the game. All four distinct recorded tree IDs were reproduced. No reset, save deletion or archive replacement is necessary.

## Stage 13 · The Empty Pier review

**PARTIAL · REVISE before expanding.** Keep Three.js r128. The misleading death diagnosis and two conflicting checkpoint objectives were game logic defects. The measurements do not isolate an engine limitation. There is no case for a port or a second engine trial yet.

[Open the review with bookmarks](../tmp/slice/pc-s8s2qu_h/Review.html) · [Uncut take](../tmp/slice/pc-s8s2qu_h/take-cd4hyw0w/Hurry.mp4) · [Extracted game](../tmp/slice/pc-s8s2qu_h/ASTRA/index.html) · [Offline ZIP](../Astra-PC-Stage-13.zip) · [Five-player protocol](../dev/slice/playtest/README.md)

### Fix and retest

I ranked a false lesson on defeat first. It was reproducible through ordinary controls and could direct the next attempt at the wrong enemy. The two related Continue prompts also gave wrong instructions. I found no hard progression stop on the tested inputs.

* **Before.** From Hurry on Standard, replay the arrival inputs through tick 2733. Stay still, then hold Q from 3840. The runner hit at 3785 left 2 HP. A guarded shade swing from ahead at 3899 removed the last health. At 3948 the menu still blamed the runner. Late saves also lost the argument flag, reset the completed wave at the post and asked for an evacuation or scrape already completed. Five of eight assertions failed in [the original run](../dev/slice/checkpoint-review/before.json).
* **After.** `engine/arena.js` remembers the attack and direction for every damaging Chapter I contact, including damage through a held guard. A deflection preserves the previous cause. `engine/app.js` presents the cause even with advice off. Only the response tip is optional. `engine/port.js` restores late progression and derives the current objective from the encounter, rescue and scrape flags. No timing, damage, controls, story nodes or save keys changed.
* **PASS for those defects.** [All eight checks](../dev/slice/checkpoint-review/after.json) and [parry, guarded rush, arrow and late signal cases](../dev/slice/checkpoint-review/cases.json) passed. [Matched offline UI retest](../tmp/slice/pc-s8s2qu_h/retest-lz241oux/ui.json) on the actual archive showed the shade and reduced damage at the same tick, camera and HP. Retry restored wave one at 100 HP. After Continue the two prompts read “Hold the red gate.” and “Listen to Mira.” All saved fields round-tripped on those checkpoints. The illustrated fallback opened Two knocks, even with development controls disabled. [Regression log](../tmp/slice/checks-ypwzwjgx/checks.json) includes both difficulty routes, 10 checkpoint restores and skips, 20 exchange cases, 9 input checks and 78 combat checks.

### What the uncut take establishes

[Route events](../tmp/slice/pc-s8s2qu_h/take-cd4hyw0w/record.json) · [Input tape](../tmp/slice/pc-s8s2qu_h/tape.json) · [First take playback report](../tmp/slice/pc-s8s2qu_h/take-u4zfc2bn/review-rqdx1zso/movie.json)

The archive ran offline in an empty Chromium profile at 1920 × 1080 Native, Standard, contextual guidance, captions and normal camera, with sound switched off at the title. Real menu clicks and Enter advanced all prologue lines. The test harness delivered prerecorded key edges and pointer deltas to Arena.input and Arena.pointer on simulation ticks. The game owned time, drawing, saves and transitions. No seeded save, debug access, scene skip, position writes or damage edits in this take. It tests action handling downstream of device mapping. It cannot measure a person's discovery or response time.

There is no separate playable boarding interaction. The story puts Arun aboard Hurry after the seven-year jump. The recording starts before Play, includes the mooring cut and jump, and ends at `debt`. At tick 3431 of Chapter I the guarded backward walk begins, covering 1.82 m by tick 3487 while facing forward. C swaps shoulders and the view orbits about 50 degrees and returns. At 4370 a shade hits from the right after an archer hit. The menu identifies the shade. The actual Retry button restores wave two at tick 4419 with 100 HP, three kills, both children safe, a lit lamp and one prior shadow loss. No repeat of that loss.

The register wall blocks the first arrow at x −2.495, y 3.037, z −7.238. At tick 5403 the next strikes low at y 2.11 during opening two. The sleeve closes. The retry pins at y 3.601 on opening three, tick 5745. The knocks occur at 5767 and 5796, then E answers at 6058. The channel look and final E take the same run to Chapter II. Five kills, one retry, no browser errors, failed requests, external traffic or divergence at the checked marks. The technical traversal from Hurry to the scrape took 105.6 seconds including the defeat. No padding was added.

The [main MP4](../tmp/slice/pc-s8s2qu_h/take-cd4hyw0w/Hurry.mp4) is a second unbroken run of the same tape, 171.90 s, 1920 × 1080 at 30 fps. [Capture details](../tmp/slice/pc-s8s2qu_h/take-cd4hyw0w/verified.json) and [compositor timing](../tmp/slice/pc-s8s2qu_h/take-cd4hyw0w/compositor.json) cover 9,335 browser samples. The live encoder samples compositor time at 30 Hz and holds static frames until a new image arrives. No cuts, speed changes, inserted shots or overlays. Approximate video landmarks are 0:51 aboard Hurry, 1:27 bell, 1:48 backpedal, 2:04 defeat, 2:09 restore, 2:21 wall, 2:25 miss, 2:31 pin and 2:36 scrape. The two cold transitions paused updates for about 4.2 s each on this take.

I ran the [first WebM](../tmp/slice/pc-s8s2qu_h/take-u4zfc2bn/Hurry.webm) end to end muted at 1×. Chromium reports 196.16 s of media, 196.54 s elapsed, four dropped frames of 4,904, no seeks or rate changes. I inspected time-ordered samples from real-time decoding and the game events. The recorder held a defeat frame across the menu. I recorded again from Play using the compositor and rechecked the final 48-second segment from 1:56 at normal speed, including the now visible menu, restore and answer. Both side-by-side clips also ran through muted real-time decoding. This is a technical review using sampled images and timing logs. Human perception is untested.

### In motion, with sound off

[Same shoulder and lens](../tmp/slice-comparison/review-i5vtl4fx/pair-match.mp4) · [Actual cameras](../tmp/slice-comparison/review-i5vtl4fx/pair-current.mp4) · [Exact world camera at lamp](../tmp/slice-comparison/review-i5vtl4fx/pair-world-lamp.png) · [At the fight](../tmp/slice-comparison/review-i5vtl4fx/pair-world-gateFight.png) · [Method](../dev/slice/comparison/README.md)

Stage 01 is on the left. Both halves output 1920 × 1080 with their HUDs. The sealed 99-file control keeps its High internal limit of 1580 × 889. The new build uses Native. Still comparisons reproduce the archived lens, orientation, eye and target at tick 90. The old eye misses Arun on the rebuilt route. A separate shoulder match translates the eye and target together by the change in player position. A third set leaves the follow cameras alone. Both five-second clips use 300 identical input ticks and 150 frames each, including the turn, guard and six strike attempts. Each side ends with one kill. These are scheduled diagnostics, separate from the live take. Stage 01 has no equivalent continuous resident route.

* The hoist and rope rack give the approach scale. The piling conceals the red gate before it reappears above the steps. The rectangular jetty, repeated figures and stiff arms still read as temporary art. The queued interaction confirms intent, but Arun's back hides the wick from this approach.
* Nao reaches toward the wall as his shadow climbs. The wider loss and change in light read together. The caption supplies the number 43. The children's contrasting coats make their retreat easier to track than the nearby attacker.
* At 2.83 seconds in the camera comparison, the nearer shade's blade crosses Arun and Nao. HP goes from 100 to 87. The runner remains visible to the right. The text explains the committed attack, but the overlapping poses do little to teach a defense. Tomoe also occupies the foreground on the lethal approach during the live take. Orbiting near the post brings the shoulder very close. Comfort remains unmeasured.
* The cuff folds and reopens, the two knocks and scrape are captioned, and Mira's sleeve joke pays off the prologue. At this angle Nao stands close to the line of the blocked shot. The impact coordinates are clearer than the small visual effect.

Next, separate the attacking lane from Nao and Tomoe and retest silhouettes with advice hidden. Then expose the wick and wall impacts from both shoulders. Investigate the cold dark holds and menu restart before extending the route. The recorded tab had scheduling gaps of 13.18 s entering the prologue and 15.42 s entering Chapter I in the first capture. Capture overhead and cold preparation both matter. Do not add walking time to meet a stopwatch.

Final original art remains open for Arun, the shell and principal performances. The public-facing settings use the procedural figures and Chapter I keyframe studies. The editable Strait proxies and the 32 blocking clips are not final artist or animator approval. The missing deliverables remain in [Motion brief B](motion-brief-B.md) and the earlier character record, including the final Drowned Armor rig, skin, grip, authored attacks and source. Original recorded dialogue and foley remain outstanding.

### Native hardware check · PARTIAL, threshold missed

[Measurements](../tmp/slice/pc-s8s2qu_h/hardware-hlga296m/measurements.json) · [Cold](../tmp/slice/pc-s8s2qu_h/hardware-hlga296m/cold.json.gz) · [Warm 1](../tmp/slice/pc-s8s2qu_h/hardware-hlga296m/warm1.json.gz) · [Warm 2](../tmp/slice/pc-s8s2qu_h/hardware-hlga296m/warm2.json.gz) · [Warm 3](../tmp/slice/pc-s8s2qu_h/hardware-hlga296m/warm3.json.gz)

A separate Chromium 158.0.8127.18 headless session used WebGL 2, ANGLE D3D11, RTX 3050 A Laptop GPU, 4094 MiB, driver 617.71, Windows 11 build 26300, AC Balanced. Prior [machine inventory](../dev/profile/evidence/machine.json) identifies the i5-13450HX. Internal and output were 1920 × 1080, DPR 1. The Stage 12 arrival tape starts from an isolated Continue and exercises the jetty, bell, waves, channel, quick orbit and menu restart. It differs from the recorded death route. Sound on, warm runs of 5400 ticks each, separate cold 540 ticks. Frame intervals use adjacent main draws including restart, with GPU samples from valid disjoint timer queries. Physical presentation, input latency and scanout are unknown.

| Run | Frames | p50 ms | p95 ms | p99 ms | >33.3 | >50 | Max ms | Entry ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Cold | 535 | 16.6 | 17.7 | 18.1 | 1 | 1 | 68.2 | 13945.2 |
| Warm 1 | 5396 | 16.6 | 17.9 | 18.4 | 5 | 1 | 116.9 | 115.0 |
| Warm 2 | 5398 | 16.6 | 18.0 | 18.6 | 1 | 1 | 301.4 | 123.1 |
| Warm 3 | 5391 | 16.6 | 18.1 | 19.0 | 5 | 2 | 252.5 | 136.4 |

All three maxima were menu restart intervals at tick 4899. Run 3 also had a 100.2 ms interval at arrival tick 1, with 8.9 ms of recorded CPU work and 31.84 ms GPU time. The rest remains unexplained. Its p95 exceeds 18 ms. This build does not establish steady 60 fps. Five warm GPU samples were unavailable. The first cold launch may have overlapped the end of comparison encoding, so avoid treating cold time as a device constant. The video recorder was off during the traces.

### First-time play · BLOCKED on observation

No participants were supplied, contacted or simulated. Five anonymous slots remain blank. [Participant card](../dev/slice/playtest/player.html) and [observer sheet](../dev/slice/playtest/observer.html) stay separate. Use each fresh profile from Play, default Story and Native. Intervene only for comfort or to stop. First action, shrine finding, account of Nao, two recognized attacks, deliberate defense, pin, answer, retries, confusion, death explanations, nausea, camera issues, voluntary replay, recall and requested changes are all unobserved. The 5–10 minute guide and 4/5 unaided threshold are untested. Correct event attribution cannot establish comprehension.

### Test limitations and corrections

The initial form check needed the installed Chromium cache path. The comparison checker initially rejected empty FFprobe side data and now checks the requested fields directly. The first UI assertion read the dialog's kicker instead of its body. Retesting the content against both builds passed. The initial browser canvas sampler returned only its first timestamp. A separate real-time FFmpeg decode produced 392 route samples and the playback completion data above comes from the video element. The review utility now uses FFmpeg for those samples. An import initially selected the Stage 12 review helper. Loading the local helper first fixed that check. The host's stop timestamp trailed the last compositor sample by 330 ms. The output ended on the last sample, and the checker now compares the actual stream duration to that sample. The encoder also clamps the stop counter for future runs. All three video elements loaded offline, a bookmark played across the retry, and the screening layout fit both 375 and 1280 px checks. No capture or test script ships with the game.

### Reproduce and roll back

Only `engine/arena.js`, `engine/app.js` and `engine/port.js` changed in the 129-file game tree. Development additions live under `dev/slice/`. This record and the separate player archive complete the change. [Stage 12 fingerprint](../dev/slice/stage12.json) starts `c884d196`, [candidate](../tmp/slice/pc-s8s2qu_h/source.json) starts `508a1970`. The [package manifest](../tmp/slice/pc-s8s2qu_h/package.json) covers 107 files and the ZIP SHA-256 `373350731360eeef0ea5f2d537e7a9c52c5f44a9a824b4c8b92327d0c622c5b4`. Verified CRC and extracted hashes. The packer turns off the development URL switch in the staged app. It includes the linked comic, runtime art, audio, licensing and local instructions. Test rigs, source scenes, captures, test code and diagnostics are excluded. Normal visual settings and controls are unchanged.

Run these from the game root with Node, Python, Pillow, Playwright Chromium, FFmpeg and FFprobe installed. Each capture gets a new folder. Assign each printed directory to the variable shown before the next dependent command. Keep GPU runs sequential.

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH="$HOME/AppData/Local/ms-playwright"
python -B dev/slice/check.py
python -B dev/slice/playtest/check.py
python -B dev/slice/candidate.py
$build = 'tmp/slice/pc-s8s2qu_h'  # replace with the new package folder
python -B dev/slice/candidate.py $build
node dev/slice/tape.cjs $build
python -B dev/slice/record.py $build --stream
python -B dev/slice/retest.py $build
python -B dev/slice/comparison/compare.py
$take = "$build/take-cd4hyw0w"
$pairs = 'tmp/slice-comparison/review-i5vtl4fx'
$ui = "$build/retest-lz241oux"
$hardware = "$build/hardware-hlga296m"
python -B dev/slice/review.py $take  # full playback, optional repeat
python -B dev/slice/review.py $pairs
python -B dev/slice/verify.py $take
python -B dev/slice/screening.py $take $pairs $ui $hardware
python -B dev/slice/verify.py $build
```

For rollback, `python -B dev/slice/control.py` builds a separate verified Stage 12 tree using [the saved files](../dev/slice/pre-slice.zip) and untouched assets. It also restores a copy of the previous production record there. Tested at `tmp/slice/stage12-6eqpgi83/game`. No save removal or overwrite of working files is needed.

## Stage 14 · Campaign saves and Chronicle

**PASS for the save and replay checks in the tested offline client.** This assessment covers persistence. The Stage 13 decision on art, first-time players and target hardware remains in force. The playable root is [index.html](../index.html). No migration was run against the player's browser profile.

### Ownership and recovery

- [engine/save.js](../engine/save.js) loads after controls and before the app. The version 2 record in `astra-profile-02` holds one campaign, lifetime unlocks and preferences. The service validates known story IDs, branch prerequisites, nested fields, statistics, room state, settings ranges and device maps. Legacy booleans accept true/false, 1/0 and their string forms. Unknown difficulties fall back to Story. Old High and Low graphics choices become Native and Performance. Current saves and imports must pass the complete schema.
- Stage 09 treated `astra-story-01` as authoritative. That key and `astra-settings-01` are now migration inputs. Both stay untouched. Their exact strings go into `astra-legacy-backup-01` before migration writes. The first verified primary is mirrored to `astra-profile-02-good`. Later distinct writes keep the previous valid profile there. Failed publication attempts reverse a backup rotation when the primary is still intact. Recovery checks the primary, last good record and original backup in order. Only the primary publishes the new profile. Storage has no transaction spanning multiple keys.
- [engine/app.js](../engine/app.js), [index.html](../index.html) and [style.css](../style.css) separate the session from the verified checkpoint, show persistent storage errors in game and dialogs, and expose JSON export, validated import, recovery and retry in **Saves**. Import or restore needs explicit replacement. Settings and bindings are opt-in. Existing endings and unlocked chapters survive. New Story requires confirmation and clears only the active run. Continue, replay, Retry and View ending have different paths. A stale window refuses to publish over a newer checkpoint detected at write time. Use one tab.
- [engine/story.js](../engine/story.js) derives party evidence and equipment from the boundary and branch. [engine/arena.js](../engine/arena.js) uses the same loadout and stops simulation after input exits a scene. Entry flags are empty through II, crews only in III–IV, then crews and testimony in V–VI. Explicit false differs from unanswered. Chronicle starts a temporary run from those entries. It can unlock an ending without replacing Continue, choices, kills, parries or retries.
- [engine/port.js](../engine/port.js) restores the queued wick, argument, first stroke and skip, evacuation, wave, sleeve window, individual knocks, scrape, water prompt and look. Evacuation retains the wave-entry tally to avoid counting defeated foes twice. The sleeve has a checkpoint before the shot. The final interaction moves the encounter tally into the campaign once. The app delays publishing a run until entry succeeds and rejects superseded callbacks.
- [README.md](../README.md) describes offline storage, moving folders, browser profiles, server origins, private windows and transfer. The browser holds the saves. A copied game directory or ZIP excludes them. Export before changing location or clearing data.

### Verification

Run from the development root with Node 24, Python 3.12 and Python Playwright with Chromium installed. The comparison also uses Playwright's local video recorder. Each command allocates new directories under `tmp`. The control restoration and all fixtures are local.

```powershell
python -Bu dev/saves/check.py
python -Bu dev/saves/compare.py
```

[Results and runtime hashes](../dev/saves/evidence.json) cover the following checks. All four subprocesses exited 0. [Raw logs](../tmp/saves/checks-en031izt) and [browser observations](../tmp/saves/browser-4x68qhsn/browser.json) remain outside the runtime.

| Check | Result |
| --- | --- |
| [Storage fixtures](../dev/saves/storage.cjs) | 20/20. Includes legacy migration, denied access, malformed and truncated data, invalid nodes, wrong types, failed and silently dropped writes, stale windows, backup recovery and rejected imports. |
| [Story fixtures](../dev/saves/routes.cjs) | 4/4. All 50 nodes reached. 117 graph boundary commits, reloads and imports. Verified both heroes, all 15 playable loadouts, bow input, evidence and removal of future flags. |
| [Continuous Chapter I](../dev/saves/port.cjs) | 3/3. Standard input tape at 60 Hz from Hurry to debt. All 15 snapshots re-entered. One lamp, one bell, two knocks and one scrape. Skip on each side of the stroke, reload with one knock left, assisted pin from the sleeve checkpoint, evacuation and wave-two Retry passed. Fatal hit at tick 1080, defeat finished at 1129. E and N during defeat left the checkpoint intact. |
| [Browser workflows](../dev/saves/browser.py) | 13/13. Offline Chromium 158.0.8127.18 at 1280 × 720. Includes denied storage, failed and recovered writes, export, invalid or cancelled import, failed replacement, opt-in preferences, restore, four final-choice combinations, New Story, replay and return, stale callbacks, wave-two death and Retry, then E at the rail. Zero captured page or console errors. |
| [Existing regressions](../tmp/slice/checks-33re5f_n/checks.json) | All 10 commands exited 0. Includes 78/78 combat cases, 20 exchange checks, nine input checks, Standard and Story resident routes and the earlier death and checkpoint review. |

| Crews | Public testimony | Permitted endings | Shared blocked |
| --- | --- | --- | --- |
| false | false | Keeper, Silence | Yes |
| false | true | Keeper, Silence | Yes |
| true | false | Keeper, Silence | Yes |
| true | true | Keeper, Silence, Shared | No |

The nine legal paths and three blocked Shared branches are graph results. The browser separately checked button availability for all four combinations. Selected lifecycle fixtures injected completion and delayed callbacks to test ownership, including a Chronicle-only Shared unlock while the campaign retained the tower choice. They do not establish full campaign wins. For the browser death fixture enemies defeated the idle player in accelerated simulation. Retry restored the lit lamp, safe children and three prior kills and added exactly one retry through reload.

**Verified defect.** Both builds started from the same synthetic Chapter II save. Continue, skip to the market with writes denied, Escape, Main menu and reload produced different title captions. [Stage 13](../tmp/saves/comparison-cn0mskqr/before.png) advertised Chapter III and reopened Chapter II. [Stage 14](../tmp/saves/comparison-cn0mskqr/after.png) retained Chapter II, warned about the failure and reopened Chapter II. A separate test exported the pending Chapter III run and persisted it after writes resumed. Continuous muted recordings show [before](../tmp/saves/comparison-cn0mskqr/before.webm) and [after](../tmp/saves/comparison-cn0mskqr/after.webm).

### Failed checks, limitations and rollback

Initial fault tests exposed a missing first-save mirror and loss of the preceding recovery record after a failed later write. Both were fixed and retested. Earlier regression assertions expected two late boundaries, three figures before pinning, an unlit lamp even with a queued action, and the prior script list. Updated [checkpoint review](../dev/slice/checkpoint-review/check.cjs), [resident checks](../dev/resident/route.cjs) and [startup assertion](../dev/combat/run.cjs) now check the added sleeve boundary and suit, lamp intent and exact new script order. The original checks are in [pre-checks.zip](../dev/saves/pre-checks.zip). The first browser harness compared CSS-transformed button text and its console could not print a glyph. It now reads DOM text and escapes diagnostics. The defeat fixture also waits for the full pose.

These are boundary saves. Mid-wave foes, projectiles, exact dialogue time and partially completed motions restart. Chronicle sessions are temporary. Data already overwritten by an older replay cannot be inferred. Legacy recovery preserves what was available. Other browsers, simultaneous writes at exactly the same instant, physical power interruption and browser data eviction remain unverified. No performance or human usability conclusion follows from these checks.

For profile rollback the storage and browser fixtures each damaged both version 2 records and removed both old keys **only in disposable storage**. The original raw backup reconstructed the exact migrated profile. The browser verified it again after Retry saving and reload. For normal recovery export the current session first, then review **Saves → Restore backup** or import a previously exported file.

For code rollback run `python -B dev/saves/control.py`. It combines [the saved source and manifest](../dev/saves/pre-saves.zip) with unchanged assets in a fresh directory. Verified all 129 Stage 13 runtime files against build `508a197021525ce320fc6b6bf84f0e8eaec1edf3f085939aa16aaf29933e2630` at `tmp/saves/stage13-owxl7qj_/game`. The previous production log is beside that directory. The control understands the original keys only. Use a separate browser profile for comparisons. No working file or player save needs deletion.

## Stage 15 · Prologue and Chapter II approval check

**BLOCKED pending approval of Chapter I's core interaction and visual standard.** The expansion brief makes this a prerequisite. Stage 13 recorded **REVISE before expanding**. The attacking lane overlaps Nao and Tomoe, and Arun can hide the wick. Stage 14 verified persistence only. The [bookmarked review](../tmp/slice/pc-s8s2qu_h/Review.html) and [uncut Chapter I take](../tmp/slice/pc-s8s2qu_h/take-cd4hyw0w/Hurry.mp4) are available for the decision. Story approval alone does not establish playable approval.

Reviewed treatment pages 6–7, comic pages 3–4 and 9–12, and the existing story and encounter logic. The comic adds Nao's boarding action to the treatment's opening. Keep Mira on the pier after helping him, the blade scrape after the knocks, and seven years before `arrival`. The current blade sweep checks a marker around the mooring. The current crew objectives use generic interactions. Both branches keep both crews alive. Only rescue brings them to the oath by dawn. The current `dawn` opening has no branch-specific staging.

The runtime and prior combat report hashes matched the files in the workspace. To repeat the runtime comparison from the game root, run

```powershell
python -Bc "import hashlib,json,pathlib; p=pathlib.Path; a=json.loads(p('dev/saves/evidence.json').read_bytes())['runtime']; b=json.loads(p('tmp/combat-runs/run-5ZvG4g/report.json').read_bytes())['hashes']; print([k for d in (a,b) for k,v in d.items() if hashlib.sha256(p(k).read_bytes()).hexdigest()!=v])"
```

Result `[]`. The [prior combat tests](../tmp/combat-runs/run-5ZvG4g/report.json) cover the existing encounters including tower taps and fire. No new playable routes or acceptance runs were attempted. On approval, implement and independently test the prologue through `arrival` first. Then test the Chapter II chase, jump recovery, turn, rescue order, tank sightlines, both saves, market handoffs and dawn consequences separately. Only this log changed in the project sources. Page previews are under `tmp/pdfs/check-a2373712`. No runtime or save rollback is needed.

## Stage 16 · Chapter III · The flooded kitchen

**PARTIAL** · The playable and automated checks below passed. No first-time player has provided an independent account of the two records. The stylized runtime rig, environment and supporting figures are original procedural work pending art review. No hardware performance claim.

The owner delegated the scope decision after the earlier Chapter I review. This is a standalone Chapter III implementation. The Chapter I decision remains REVISE. Stage 15's prologue and Chapter II expansion remain pending. The original offline Three.js runtime, earlier ZIPs, other chapters and ending requirements remain in place.

### Play and continuity

Use [the full offline ZIP](../Astra-PC-Stage-16.zip), extract ASTRA and open index.html. Play on a clean profile starts at the prologue. For Chapter III alone, use the [isolated first visit](../tmp/market/first-visit-k8wh23tz/game/index.html) or run the trial command below. It starts on Story with the crew rescue branch in session storage, apart from campaign Continue. Use E to interact or review notes away from a station. The clue text can be revisited. The book permits corrections and three levels of hints. No audio is needed.

- Read treatment p. 8, comic pp. 13–16, the Mira portrait, d1 and b8, and `market` through `seal`. Mira has her own articulated market rig, a blue wave-trimmed drape, a trailing flower braid, faster lateral movement, a hand-mounted brass ring and a smoke silhouette with a landing mark. The cameo in Chapter I stays separate.
- The flooded alley and kitchen form a loop. Shelving, counter, safe, shutters, canal and walls share collision queries. Tide marks, damp surfaces and movement sounds distinguish the waterline. The fishmonger's four offers are optional. Two guards can be scattered into paper orders or bypassed. This replaces the old mandatory five-guard clear on this route.
- Hear the mango, jar and window accounts in any order. Find the safe, follow the knocking exchange and use the kitchen book and ledger. Cricket maps to Kavi 07, Auntie Pickle to Fumi 19 and the shell clip to Emi 36. Wrong placements and names leave progress intact. Arun and Nao's help at the safe uses the illustrated hatch interlude with sound and captions. The opened safe persists. No separate controllable Arun sequence.
- Continuity decision for the treatment and older story wording — 43 meals are accounted for, 42 names restored, one token already worn. The kitchen bill and the empty-pier certification two hours later carry the same seal impression. The records are presented together. Mira covers the blank token before the closing panels. Neither a name on that token nor possession of Tomoe's seal is awarded here.
- The v2 profile carries optional `campaign.market` state for position, heading, passage, safe, offers, evidence, placements, matches and hints. All eight original IDs remain valid, including `cricketToken`, `fumiToken` and `emiToken`. Old linear checkpoints retain their completed prefix. New progress supports arbitrary order. Leaving for `reckoning` clears chapter-local state. Existing fallback presentation remains available.

### Files and reproduction

Changed `index.html`, `style.css`, `README.md` and engine scripts `app.js`, `arena.js`, `actors.js`, `world.js`, `presentation.js`, `story.js` and `save.js`. New `engine/kitchen.js` and `engine/market.js` provide the room, interaction, evidence, safe, smoke and ring logic. Updated `dev/combat/run.cjs` for script order and `dev/saves/control.py` for the archived control sources. Added the tests, recorder, player trial, build, rollback inputs and [measured results](../dev/market/evidence.json) in `dev/market`. This log records the handoff.

Run from the project root. Tested with Node 24.11.1, Python 3.12.10 and local Playwright Chromium. The browser commands use disposable offline contexts. Each capture and build gets its own folder under `tmp/market`.

```powershell
node --test dev/market/data.cjs dev/market/kitchen.cjs dev/market/mira.cjs dev/market/ring.cjs
node dev/market/route.cjs
python -Bu dev/market/browser.py
python -Bu dev/market/live.py
python -Bu dev/market/trial.py
python -Bu dev/market/build.py
python -Bu dev/saves/check.py
```

### Acceptance evidence

| Check | Result and limits |
| --- | --- |
| Data, geometry, rig and ring | PASS · 16/16. Legacy and current saves at eight boundaries for either crew choice, invalid field rejection, reload and export during matching. The graph walk retains 50 nodes and nine legal routes. It is separate from gameplay. |
| All six evidence orders | PASS · [Input tapes](../tmp/market/package-e_9eo8au/input.json) use 0 for Cricket, 1 for Pickle and 2 for the shell clip. Standard runs 012, 021, 102, 120, 201 and 210 took 1427, 1620, 1392, 1618, 1637 and 1622 simulation ticks. Each verified 18 checkpoint writes by reloading, rejected wrong token and name choices and recovered. A seventh run took 947 ticks with zero kills and skipped both performances. Arena.input at 60 Hz, no position edits. The CPU test invokes book actions and the illustrated handoff directly. Times exclude reading and menus. |
| Shutter and ring | PASS · Backward S + Shift leaves it closed. W + Shift through the opening passes and the visible landing marker is within 2 cm of the stored point. Both shutter and safe blocked throws. Returns took 53 and 24 sampled ticks. Moving behind the jamb blocked the direct line for 22 ticks. The ring reached the hand after 78 with no sampled solid crossing. Seven station approaches and both directions around the room passed. |
| Muted play, recovery and transition | PASS · [Browser run](../tmp/market/browser-dradz15s/result.json) used a seeded isolated profile, manually stepped Arena input and actual DOM buttons. Skipped the opening and hatch, tried 36 for Pickle, used all three hints, placed 19, consulted the ledger, tried Kavi, reloaded at `fumiToken` and matched Fumi, Emi and Kavi. Viewed both records, returned to Arun, covered the token, skipped the closing interlude and reached `reckoning` with the crew choice preserved, kills 7 → 9 and no stale chapter progress or browser errors. |
| Offline player build | PASS · [Extraction manifest](../tmp/market/package-e_9eo8au/package.json) verifies 110 entries, 23,764,900 bytes. Clean Play reached `opening`. A separate muted run through the extracted chapter reached `reckoning` with no captured errors. Development switch disabled. No development fixtures, profiles or captures in the ZIP. SHA-256 `15e0882daa5558a2008389e21be70434dfc1be5201ed9dba3a96c97eb8d651cd`. |
| First-time understanding | UNOBSERVED · [Volunteer protocol](../dev/market/observe.md) and optional blank response form prepared. Tested session-only Play and reload with local storage denied. A separate fixture tested opening, empty download lockout and dismissal of the form. No participant, quotation, upload or simulated answer. Obtain a consenting first-time player's unaided account of the discrepancy before scoring this check. |

[Final regression suite](../tmp/saves/checks-je4zvkuv/results.json) · PASS. The archived Stage 13 reconstruction verified, 27 save tests and 13 offline browser cases passed, and all [ten earlier regression commands](../tmp/slice/checks-o23g1upi/checks.json) exited successfully, including [78 combat checks](../tmp/combat-runs/run-pAbs4i/report.json). The suite's recorded runtime fingerprints match this workspace.

### Picture and input review

[Before](../tmp/market/browser-dradz15s/before.jpg) and [after](../tmp/market/browser-dradz15s/arrival.jpg) use the same Standard arrival, muted, Balanced, 1280 × 720 after eight ticks with the live HUD. Control camera position in metres was (1, 2.6036, 13.1672). Additional extracted-build samples show [smoke](../tmp/market/package-e_9eo8au/smoke.jpg), [feet down](../tmp/market/package-e_9eo8au/land.jpg), [ring](../tmp/market/package-e_9eo8au/ring.jpg), [paper](../tmp/market/package-e_9eo8au/paper.jpg), [safe](../tmp/market/package-e_9eo8au/hatch.jpg), [book](../tmp/market/package-e_9eo8au/book.jpg), [correction](../tmp/market/package-e_9eo8au/mismatch.jpg), [ledger](../tmp/market/package-e_9eo8au/ledger.jpg), [two records](../tmp/market/package-e_9eo8au/records.jpg) and [concealed token](../tmp/market/package-e_9eo8au/conceal.jpg).

The separate [continuous clip](../tmp/market/live-0gw3jjbg/crossing.webm) covers the approach, fishmonger, shutter and two paper guards. Unedited keyboard run with the normal game clock, muted offline Chromium, 12.72 seconds of VP9 at 1280 × 720, 25 Hz capture. [Input log](../tmp/market/live-0gw3jjbg/events.json) uses elapsed seconds from the automation clock, distinct from video timestamps. A, E at 6.047, Escape, D, W, then Shift with W at 9.938. Mira crossed from z 1.736 to −2.285 m. J at 10.672 and 11.297 dispersed two guards. Ring back in hand, 100 HP and no captured errors by 12.922. The full chapter was checked separately using stepped playback. Capture cadence provides no GPU measurement.

CPU inventory counted 91 room meshes, 167,646 triangles before Mira and 25 collision boxes. Mira's body has 24,969 vertices, 37,008 triangles, three material groups and 1,919,940 indexed buffer bytes. Braid response began at ticks 4 and 37 for the first and last links. Wrist clearance was sampled in discrete poses. No continuous cloth collision or final art claim.

### Failures fixed and remaining work

The first alley route snagged on a steamer by 17 cm. Moving it 29 cm cleared the route. Reverse camera travel clipped the shutter until the camera sweep included the closed panel. The pendant sat behind the silk and a shelf obscured the closing gesture. Adjusted its placement and the closing camera, retaining the reduced-motion path. Early tests used stale world matrices, sampled the held parent instead of the ring mesh and initially left the return line clear. Corrected the measurements and extended movement behind cover. Those failed attempts are excluded from the passing results.

Keep this stage open for the unaided comprehension check and visual review. Retain the illustrated safe interlude as a disclosed staging limitation. No other expansion is signed off here.

### Safe rollback

Run `python -Bu dev/market/build.py --rollback`. This reconstructs an independent pre-market game in a fresh folder using `dev/market/pre-market.zip` plus verified unchanged local assets. The [tested rollback](../tmp/market/pre-market-lx1fjcft/game/index.html) matched all 130 source fingerprints. Previous production notes and the two changed test helpers are under `previous` beside that game. Use a disposable profile for comparison. Preserve current saves through export and keep the new profile separate from older builds. No reset, overwrite of the workspace or deletion of player storage is required.

## Stage 17 · Chapter IV · The captain’s ink

**PASS for the requested gameplay checks.** Two input strategies disarmed a living Tomoe, the original stationary bow trace lost, both desk routes worked and the escorted and peaceful paths reached `lowTide` with distinct records. These are automated results. Final art approval, first-time difficulty and target GPU performance remain unmeasured.

### Play and scope

[Chapter IV only](../tmp/hall/package-ogguw_dl/chapter/index.html) starts at `reckoning` with the crews rescued, using per-tab storage. It was also tested with local storage unavailable. The [full player ZIP](../Astra-PC-Stage-17.zip) starts a clean profile at the prologue. Extract the whole ASTRA folder, open index.html and choose Play. Keep the trial and the campaign separate.

Reviewed treatment page 9, comic pages 17–20, the Tomoe portrait and e1, and `reckoning` through `signed` and `escortDone`. Kept the seven-year memory, the key in her pocket, both choices, the roll and the existing low-tide handoff. The comic and treatment put the public seal transfer before the fight. The existing story and save contract grant the polearm for the escort and record the seal and key when Tomoe returns the ledger on the landing. Kept that boundary and made its timing explicit in the dialogue. The signed route grants the gate order and written admission without a fight. Only public testimony can lift the ban at dawn. Shared still needs the crews as well. Earlier chapter review decisions stand.

The room has two routes around a solid desk, a brazier, wet ledger with a grease mark, sealed dispatches and eight rises to the landing. Tomoe carries the key in her marked hand at surrender and the ledger on the stairs. The confession and document handover use the existing illustrated scenes. The hall, witnesses and actors are original procedural interpretations pending art review.

### Combat and movement

Three ties replace HP as the duel objective. Each successful defense permits one physical cut. The sword sweep must intersect the area around the currently exposed lace. Arrows neither consume openings nor drain commander HP. A well-timed shot can break a drawn thrust. Guard, armor, interruption and early-draw messages explain the outcome with sound muted.

| Attack | Standard wind and active time | Options |
| --- | --- | --- |
| Wide sweep | 0.90 s and 0.41 s | Step inside the cutting edge or parry |
| Straight thrust | 0.81 s and 0.36 s | Leave the committed line or parry |
| Butt strike after a repeated attack | 0.59 s and 0.32 s | Step back or parry |

Tracking ends at 51%, 43% and 32% of the respective winds. Facing stays fixed during contact. Story multiplies wind time by 1.36 and widens parry time from 235 to 360 ms and the open interval from 1.42 to 2.12 s. Two-hand grips drive the same naginata for both actors. The sampled steel spans 1.76–2.43 m forward at mid-sweep and reaches 2.90 m in the measured thrust pose. A close shaft hit during the escort applies 42% of edge damage. The captain waits for space when guards crowd her and changes lanes if Arun blocks the stairs. She is a protected witness outside the combat target pool. Her progress and arrival determine the objective.

### Reproduce

From the game root with Node 24, Python 3.12 and local Playwright Chromium, run the commands below. The build command prints a fresh directory in `tmp/hall`. For a new recording substitute that directory for the tested one on the live command. These checks use disposable browser contexts and in-memory save fixtures.

```powershell
node --test dev/hall/room.cjs dev/hall/teacher.cjs dev/hall/fight.cjs dev/hall/branches.cjs
node dev/hall/route.cjs
python -Bu dev/hall/build.py
python -Bu dev/hall/live.py tmp/hall/package-ogguw_dl --public
python -Bu dev/saves/check.py
```

[Evidence including file fingerprints](../dev/hall/evidence.json) · 24/24 focused tests passed. The two-hand check sampled 1,358 poses with under 1 mm grip-center error. It measures socket alignment, not finger deformation. CPU counts before fighters were 51 meshes, 37,150 triangles, 11 colliders and 15 navigation points. Tomoe's indexed body used 24,457 vertices, 36,526 triangles, four material groups and 1,882,232 buffer bytes. No frame-rate or VRAM inference.

| Input route | Standard ticks / HP | Story ticks / HP | Outcome |
| --- | --- | --- | --- |
| [Parry](../tmp/hall/package-ogguw_dl/standard-parry.json) | 634 / 100 | 691 / 100 | Three deflections, three cuts, zero kills |
| [Footwork](../tmp/hall/package-ogguw_dl/standard-feet.json) | 653 / 100 | 710 / 100 | Zero deflections, three cuts, zero kills |
| [Public escort](../tmp/hall/package-ogguw_dl/standard-escort.json) | 476 / 96 | 487 / 100 | One wave, two wardens and one archer. Tomoe at y 1.44 m and z −21.88 m |

All six wins matched on replay using Arena input at 60 Hz with no position, HP or damage edits. Tick counts exclude reading. On Standard, Q started at ticks 159, 298 and 434. W closed distance and J at 187, 316 and 461 cut the cords at 197, 326 and 474. Footwork used W at 135, D at 275, W at 319 and 430, and J at 184, 335 and 479. During the escort W advanced for 17 ticks, then K, J, K, J began at 17, 66, 95 and 147 with pointer turns in the tape. Repeating a slash into the checked follow-up cost 15 HP. Both parrying and stepping back avoided it. The desk stopped Arun at z −14.47 m from behind on each side. Tomoe had to come around it to land her next blow. Abandoning the stairs left her short of safety. A fresh Retry restored exactly one deployment.

The [original short-L replays](../tmp/combat-runs/run-GtEsxz/report.json) held for five ticks of every 30 and lost all five encounters with zero shots. Duel ended at tick 689 and escort at 1111. Repeated fully drawn arrows also failed to cut a cord. The [wider suite](../tmp/saves/checks-m415hgj6/results.json) passed 27 save tests, 13 browser cases and all [ten regression commands](../tmp/slice/checks-1ycebu3v/checks.json), including 78 combat cases. The graph checks remain separate from playable wins.

### Offline and visual review

The [package report](../tmp/hall/package-ogguw_dl/package.json) verifies 111 files, 23,781,946 bytes and SHA-256 `dce2302d9c908b9e494c65429fd2d0c76c36f4abf16e2ada0bd71a9473738861`. The development switch is disabled. No captures, tools, trial profiles or authoring files ship. Clean Play reached `opening`. Muted Chromium 158.0.8127.18 played both routes from a Chapter IV fixture with the recorded inputs, real choice UI and stepped renders. Reloaded at the public escort, each branch result and `lowTide`. Both arrived with the naginata, key, seal, kitchen ledger and corrected roll. Only the private branch included the written confession and gate order. Public gave testimony true and three guard kills, signed gave false and zero new kills. Neither killed Tomoe. No browser errors. Save fixtures also exercised both crews values and legacy IDs.

- [Before](../tmp/hall/package-ogguw_dl/before.jpg) and [after](../tmp/hall/package-ogguw_dl/after.jpg) use the same relative starting camera, 38 ticks, Standard, Balanced, 1280 × 720 and live HUD. The compact hall moved spawn from z 9.3 to −4.5, so the world camera moved by the same distance.
- [Sweep tell](../tmp/hall/package-ogguw_dl/sweep.jpg), [contact](../tmp/hall/package-ogguw_dl/contact.jpg), [inside the blade](../tmp/hall/package-ogguw_dl/inside.jpg), [thrust](../tmp/hall/package-ogguw_dl/thrust.jpg), [sidestep](../tmp/hall/package-ogguw_dl/sidestep.jpg), [recovery](../tmp/hall/package-ogguw_dl/reset.jpg), [marked palm](../tmp/hall/package-ogguw_dl/palm.jpg), [stair defense](../tmp/hall/package-ogguw_dl/hold.jpg) and [arrival](../tmp/hall/package-ogguw_dl/landing.jpg).
- [Continuous public route](../tmp/hall/live-7khnjtwm/captain.webm) and [key log](../tmp/hall/live-7khnjtwm/events.json) · 34.00 s VP9, 1280 × 720 at 25 Hz capture. Offline, muted, real render clock. Automated keyboard controls and ordinary UI choices from a disposable `reckoning` checkpoint. The player-facing Skip button advances the illustrated scenes. No edits or position writes. Three parries, no retries, three guard kills and a public `lowTide` save. [Duel alone](../tmp/hall/live-97jjjl7h/captain.webm) is 15.28 s. Startup is included. Log seconds, simulation time and container time differ. Capture cadence is not a hardware benchmark.

### Corrections, files and rollback

Early checks failed while the rig helper was incomplete and the escort had no witness. The first drop left the blade upright. Rolling the staff onto the guard put the sampled tip at 0.081 m. Initial close camera views obscured the captain and key behind Arun. The adjusted shoulder and lowered sword at surrender fixed the sampled views. The first escort test spent several seconds swinging past a warden inside the blade span. The shaft now makes its own lower-force contact. Stage 13 reconstruction initially failed on `places.js`. Restoring the original bytes from the pre-hall snapshot restored verification without changing expected hashes.

Changed `README.md`, `index.html` and `engine/{actors,app,arena,places,presentation,story,world}.js`. Added `engine/hall.js`. Updated `dev/combat/{run,play}.cjs` to test the new script order and legal duel and escort strategies. Updated `dev/saves/control.py` and `dev/market/{browser,build}.py` for reconstruction. `dev/hall` contains the checks, input driver, browser review, recorder, build, evidence and source snapshot. The v2 save schema and original IDs remain intact.

For safe rollback run `python -Bu dev/hall/build.py --rollback`. [Verified previous build](../tmp/hall/package-xe6k_rrc/before/index.html) matched all 132 pre-stage fingerprints using `dev/hall/pre-hall.zip` and unchanged local assets. The earlier helpers and log are in `previous` alongside `before`. Stage 13 and pre-market restoration were separately rechecked. Open comparison builds in disposable profiles, preserve exports and keep existing files in place. Remaining review covers authored character polish, close camera behavior in unusual wall positions and human readability. No later chapter work or final art sign-off.

## Stage 18 · The last crossing

**PARTIAL overall.** Gameplay, checkpoint and eligibility checks below passed. Character and sound production remain provisional. There is no new human readability study, final art approval or measurement on the target RTX 3050 laptop. This stage does not change any earlier production hold.

The development root is the folder containing `index.html`. The [offline review](../tmp/tide/package-3d5p0j24/review.html) keeps the three passes separate. The [Chapter V trial](../tmp/tide/package-3d5p0j24/chapter/index.html) uses isolated tab storage with both earlier decisions true for access to every ending. The [player build](../Astra-PC-Stage-18.zip) begins at the normal title. Extract the whole folder and open `ASTRA/index.html`. Export saves before changing folder or browser. The browser may treat different local file locations as separate storage. This release includes no review captures, test profiles, authoring files or development controls.

The treatment on pages 10–14 and comic on pages 21–34 set the sequence. The portrait, g3 and the playable camera informed the ferryman’s silhouette. The current scripts and the existing profile boundaries determine persistence. All 50 story IDs and the prior gate on Shared remain in place. No outside models, audio, characters or services were added.

### 18 A · Chapter V · PASS for playable order and traversal

- `engine/tide.js` owns the drained channel, real treads, interaction positions, wax, roll and striker. The route uses `lowTide → tidalSteps → exchange → astra → oneMinute`. The water drains as the steps open. Arun sets down the lamp, discovers the empty line, offers himself and hears Mira’s refusal. She gives the knock and explicitly consents before her name is written. The second interaction opens Nao’s striker and reveals one arrow. Returning to the exposed landing keeps the water low.
- Seven checks cover both difficulty profiles, all 17 tread surfaces, hand and striker alignment, incorrect side access to the table, the stair-side approach, pause, skip, the double knock and re-entry. On Standard the movement and interaction tapes took 338 and 277 fixed ticks. These times exclude reading. No combat, damage or stat credit occurred here.
- [Continuous Chapter V capture](../tmp/tide/tide-h78zjlsx/tide.webm) starts at the title with an isolated lowTide save, proceeds through the offer and the two interactions and stops at oneMinute. This 50.60 s recording came from the immediately preceding candidate `package-xb48s54s`. Final framing and anchor changes were confined to the summit. The final archive was separately replayed from lowTide to lastChoice.

### 18 B · Chapter VI · PASS for the defense, lines and lamp

- `engine/summit.js` owns the physically stepped defense, attached roll, ferry, ropes, irons, lantern, three calls, gusts, and performances for dawn, ironTalk, names and lowerBow. Nao follows the path cleared by Arun and holds back when threatened. Both waves and his arrival are required. Standard recorded six defeated guards in 976 ticks, 69 HP left. Story recorded six in 860 ticks, 100 HP left. Input tapes include pointer turns, W, J and K.
- **Contradiction resolved.** The old R prompt called a repeatable damage pulse the Astra. R, D-pad up and the touch action still use the saved binding ID `astra`. The player-facing name is **Bell Resonance**, shortened to **Resonate** on touch. Full Focus pays for temporary protection lasting 1.05 s on Standard or 1.55 s on Story. Focus refills over time and through fighting. The shield neither fires nor damages. Resonating in the third surge kept Arun at 56 HP with no shot, kill or line credit in the isolated test. The old inventory milestone stays compatible. The derived oathArrow state is reserved until the ending resolves.
- Kurogane’s raised club drives a wave from its ground contact. Three successive irons change the angle, speed and final echo. Standard wave speeds are 11, 14 and 12 m/s with the last echo about 1.03 s later. Story slows them and increases the exposure from 2.25 to 2.8 s. Body hits are intercepted without HP loss. Impact must reach the active iron through cover checks within the very same unused opening. Finishing the last line disarms the remaining wave. His HUD meter counts bound lines.
- Standard and Story both took three slams and three shots, zero kills and 100 HP remaining. A deliberate assisted Story miss required four slams and four shots. The duplicate, out-of-order, covered, pre-fired and expired contact tests also pass. Five-tick L holds every 30 ticks at the stairs and against the ferryman both ended in defeat. Holds of 22 ticks also failed. In the latter boss test 19 shots and five slams released zero irons.
- Mira approaches the three distinct child positions. Use calls each one and Guard shelters the flame at gust impact. A failed gust permits another call at the same station. The direction and words appear when muted. Emi’s aunt has a separate plum shawl and shell. Two knocks precede the scrape, Arun lowers the bow and Kurogane grants the minute.
- [Continuous summit capture](../tmp/tide/summit-z82r_cyh/summit.webm) and [input record](../tmp/tide/summit-z82r_cyh/events.json) start at an isolated oniFight save. After moving left and aiming by right drag, Space at 4.25 and 8.14 s avoided the first two waves. R at 12.36 s covered the third. L was held from 4.88–5.19, 8.77–9.09 and 12.36–12.66 s. The lines released at 5.66, 9.75 and 13.22 s. E then Q protected each call. The clip reaches lastChoice. The stairs were separately played in the input tapes and in the browser route.
- [Before](../tmp/tide/package-3d5p0j24/before.jpg) and [after](../tmp/tide/package-3d5p0j24/after.jpg) use the same camera position, quaternion, 54° lens and HUD at tick 98. Balanced, 1280 × 720 output and 1024 × 576 internal pixels. [Browser details and file hashes](../tmp/tide/package-3d5p0j24/package.json) contain the measured values. These are composition checks.

### 18 C · Endings · PASS for choices, consequences and saves

- `engine/oath.js` stages Shared with both crews answering, Keeper with a bronze tether, and Silence with a joint club strike. Mira chooses to board in each. The later visits, Arun’s eventual crossing, and the gate opening both ways are distinct aftermaths. The signed or public account is acknowledged at credits. The one arrow is spent in Shared and Keeper and left unused in Silence.
- [The earlier decisions](../tmp/tide/package-3d5p0j24/decisions.json) were checked individually in six browser cases. Both harbor choices and both testimony choices under each crew history survived reloads on either side. All nine legal finales were then run in separate offline profiles with reloads at lastChoice, at the selected scene and after the end save. The three histories missing at least one requirement disabled Shared. Keeper and Silence were always enabled. The three fully eligible scenes were advanced through their lines and the other six used Skip. All reached their own credits and retained the expected unlock and inventory.
- [Shared through credits](../tmp/tide/ending-uvyx85x3/ending.webm), [Keeper binding](../tmp/tide/package-3d5p0j24/keeper-1.jpg), [Silence strike](../tmp/tide/package-3d5p0j24/silence-2.jpg). The three continuous videos are independent checkpoint starts, muted 1280 × 720 VP9 recordings using keyboard and mouse under the normal browser clock. They are not one uninterrupted campaign. A separate stepped run played the five encounters and their handoffs from lowTide to lastChoice. The 117 save boundaries walked in the 50-node graph test measure persistence only.

### Integration, reproduction and results

Shared source edits are `README.md`, `index.html`, `style.css` and `engine/{app,actors,arena,audio,controls,presentation,save,story,world}.js`. The three new directors are named above. The scene player keeps Show illustration and Show performance available, supports an illustrated default and falls back to panels on a failed performance. The control remains offline Three.js r128.

Development files are `dev/tide/{build.py,review.py,decisions.py,live.py,view.py,drive.cjs,route.cjs,steps.cjs,cast.cjs,summit.cjs,oath.cjs,pre-tide.zip}`, `dev/combat/{mechanics,play,run}.cjs`, `dev/presentation/actions.cjs`, `dev/saves/control.py`, `dev/market/{browser,build}.py` and this log. The market restoration helpers now recover the old audio script as well as places from the hall snapshot. The original baseline fixture is unchanged.

Run from the game root with Node, Python, Playwright and Chromium available locally. The four named test files are the Node suite. Route, driver and browser helpers have their own entry points. Use the new package directory printed by build.py in place of the recorded directory below. The last command uses the three directories printed by live.py in pass order.

```powershell
node --test dev/tide/steps.cjs dev/tide/cast.cjs dev/tide/summit.cjs dev/tide/oath.cjs
python -Bu dev/saves/check.py
python -Bu dev/tide/build.py
$review = "tmp/tide/package-3d5p0j24"
python -Bu dev/tide/decisions.py $review
python -Bu dev/tide/live.py $review tide
python -Bu dev/tide/live.py $review summit
python -Bu dev/tide/live.py $review ending
python -Bu dev/tide/view.py $review tmp/tide/tide-h78zjlsx tmp/tide/summit-z82r_cyh tmp/tide/ending-uvyx85x3
```

- 24 of 24 focused checks passed. The broader [save report](../tmp/saves/checks-_lo5ur63/results.json) passed 27 Node checks, 13 offline browser cases and 10 regression commands including 78 combat checks. The broad suite ran before the last child framing and stair iron dressing adjustments. The final build passed the focused suite, [input tapes](../tmp/tide/package-3d5p0j24/route.json), decision reloads and extracted-browser review in Chromium 158.0.8127.18 with no recorded page errors or unexpected switch to illustrated panels. The local review page loaded 21 images and all three recordings offline.
- [Astra-PC-Stage-18.zip](../Astra-PC-Stage-18.zip) contains 114 entries and 23,822,364 bytes. SHA-256 `1816e97606da8245120f88abae4b0ab4c0fa0c14f102bd2bab2a928829b67bfe`. CRC and extracted bytes were checked. Source comparison allows the release-only development switch and the generated start instructions.
- Initial failures included a manual shot aimed for the old flat ground, an obsolete touch prompt expectation, a missing armor performance method at dawn, and a trailing surge after release. Changed the manual elevation for a real 1.44 m height difference, retained the greater-than-24 m unassisted requirement, updated the touch assertion, used the armor’s own pose and canceled remaining damage at the final impact. A strict floating-point speed equality was corrected to five decimal places. An early run before review.py existed and a wildcard test invocation that ran a package-only helper also failed. The specific commands above pass.
- **Remaining work.** Principal figures are original procedural, rigged stand-ins. The ledger uses symbolic markings, the 43 returning shadows use lights, and the three spatial voices are synthesized cues with text. No recorded dialogue or approved facial or cloth animation is present. Review anatomy, grip and prop contact in motion, replace provisional character and voice work, test readability with players and measure on target hardware. No frame-rate or final quality certification is implied.
- **Safe rollback.** Run `python -Bu dev/tide/build.py --rollback`. The fresh `before` folder reconstructs all 133 previous file fingerprints using `dev/tide/pre-tide.zip` and unchanged local assets. The `previous` folder contains the archived development files and production log. Verify in a separate browser profile and keep current saves and source in place. Rollback was checked at `tmp/tide/package-cwc11hb_`. Standalone `python -Bu dev/hall/build.py --rollback` and `python -Bu dev/market/build.py --rollback` restored 132 and 130 earlier files respectively.


<a id="release-qa"></a>

## 19 · Release QA

**PARTIAL. Production BLOCKED.** Tested the [QA candidate](../tmp/release/patch3/install.json) in a disposable offline copy. Stage 18 remains the unchanged control. No release ZIP was promoted. Nothing from the QA harness is included in the 114-file play package. No personal player storage was opened, no people were contacted and no telemetry was sent.

[Filterable coverage](release/index.html) · [Matrix CSV](release/matrix.csv) · [Additional probes](release/fixtures.csv) · [Defects and retests](release-bugs.md) · [Performance and endurance](release-timing.md) · [Run instructions](release-reproduce.md) · [Recorded status](release/status.json)

### Evidence and acceptance

| Work | Result | Evidence |
|---|---|---|
| Save graph | PASS | [117 save boundaries](../tmp/saves/checks-gx4rpvyl/node.txt) across 50 nodes. Nine legal routes. Shared was blocked for tower + signed, tower + public and crews + signed. Keeper and Silence stayed available. Graph checks are separate from played runs. |
| Scripted browser campaign | PASS | [18 fresh runs](release-campaigns.md) reached credits, nine on each difficulty, with 12 disabled Shared checks. The runs covered all 50 IDs and followed the expected sequence on each route. Both rescues, both Tomoe outcomes, all endings and credit reloads passed. No retries or sequence breaks. Nine runs advanced every line. Nine skipped 18 earlier scenes each. 12 were muted. Four additional Shared repeats closed all eight difficulty/preset pairs overall. Inputs were trusted browser events with stepped simulation and selected draws. Playable sections totaled 185.383–199.433 simulation seconds per primary run, excluding reading and menus. |
| Before and after upgrade | PASS | [Nine earned Stage 17 checkpoints](../tmp/release/continuity/continuity.json) continued at debt on QA, reaching the same profile and ending as the fresh comparison. Prologue and I were on the old code in these runs. [Nine prepared decisions](../tmp/release/upgrade-finals/endings.json) verified the separate late upgrade and skip cases. [32 focused tests](../tmp/release/patch3/focused.tap) and [broader 27 Node, 13 browser and ten regression checks](../tmp/saves/checks-gx4rpvyl/results.json) passed, including corrupt data, denied storage, failed writes, import, replay and backup. |
| Device and access | PARTIAL | [54 browser assertions and four binding checks](release-devices.md) covered conflict handling, remapping, French letter events, one action across devices, pause in hit stop, reduced motion, large captions with sound off, tab blur and focus, virtual pad disconnect and neutral reconnect, and touch R. Real OS Alt+Tab, a physical AZERTY keyboard, controller, touchscreen and listening tests remain unobserved. |
| Fault recovery | PASS on tested paths | [One update plus nine missing files](../tmp/release/faults3/faults.json) recovered checkpoint state, including the wave-two resident snapshot. [Loss of context](../tmp/release/recovery3/recovery.json) blocked Resume until restoration. Three scenes resized correctly, then passed ten restarts each without a detected GL error. [Real-time defeat tests](../tmp/release/death/death.json) tracked lethal contacts, audio suspension and first resumed draw. |
| Endurance | PASS for two 1,800 s sessions | [Control](../tmp/release/soak-bell/result.json) and [QA](../tmp/release/soak-fixed/result.json) each recovered from 88 actual deaths at oniFight with no recorded browser errors, unexpected context loss or looping buffers. QA retained 11 textures and 34–36 geometries. Real death Retry clicks to first live draw took 14.2 ms at the gate, 101.4 ms in fire and 74.8 ms at the bell, one observation each. First and last minute JS heap minima were 9.50 and 9.70 MiB. There were nine QA intervals above 50 ms, worst 97.4 ms. This sample cannot rule out smaller leaks or regressions elsewhere. |
| Pacing | PARTIAL | [Raw aggregates](release/timing.csv) cover gate, fire and bell on the RTX 3050 A Laptop GPU using Performance at 1920 × 1080 output and 1152 × 648 internal. Three warm runs per scene overlapped endurance work. One separate repeat per scene followed. The gate repeat missed p95 at 18.3 ms with long stalls including 231.8 ms near the lamp. On the same separate pass the fire and bell p95 intervals were 18.0 and 17.9 ms. Both showed pauses at every restart. No 60 fps certification. |
| Production content | BLOCKED | [Origin, permission, dimensions and clip checks](release-assets.md) found no new third-party assets. The [production gate](../tmp/release/patch3/assets.json) returned 1 for the provisional cast, motion study bank, voice substitutes and review label. The [negative control](../tmp/release/negative/negative.json) also detected deliberately added debug material, a development switch and a placeholder. |
| Unassisted human play | UNOBSERVED | Zero of three endings witnessed. Player lengths, confusion, retry behavior, readable hits, motion comfort and listening quality are unknown. [Empty observation form](../dev/release/campaign-observer.html) and [protocol](release-campaigns.md) are ready. No automation was counted as a human finish. |

The full matrix describes 4,536 possible chapter, legal history, difficulty, input class, preset and save combinations. Automated inputs completed 199 chapter rows on the QA build. Another 4,337 combinations remain untested as complete chapters. The 28 narrower probes are separate. Counts overlap across dimensions and do not imply 199 campaigns.

### Fixes, contradictions and failures

- Stage 17 and Stage 18 both call the profile v2. Stage 18 added a required preference without accepting its absence in earlier valid v2 files. The [control failed four migration tests](../tmp/release/control/upgrade.tap). `engine/save.js` defaults the missing cast setting only on a parsed copy. Other malformed values still fail. A save already overwritten before this patch may require a surviving backup.
- The [control failed five browser cases](../tmp/release/before/faults.json). An old save rolled back to its raw backup. Missing port or shore scripts discarded a precise checkpoint. Missing surface scripts made the WebGL error screen appear on a working GPU. `engine/app.js` retains same-ID port saves, masks imported development options at runtime and explains reduced materials. `engine/surfaces.js`, `engine/world.js` and `engine/shore.js` allow untextured fallback. Actual advance to another ID still clears stale state.
- `engine/arena.js` and `engine/world.js` now clear dormant effect buffers and instancing state on context loss. [The old GL failure](../tmp/release/gl18/recovery.json) surfaced on restart two after the flare left the active scene. `engine/controls.js` fixes [two input guidance errors](../tmp/release/devices-_938e3ch/devices.json). Confirmed repro steps, expected versus observed outcomes and retest proof are in [the register](release-bugs.md).
- Harness findings included the wrong death-dialog attribute in an early soak, an initial page with no storage origin, event timing within a half tick, an unavailable default browser location and the old Main menu selector after Chronicle changed to Leave replay. Only full reruns count. An initial audio probe combined two different wash emitters. [The corrected gate check](../tmp/release/death-gate/death.json) distinguished Nao from the landing effect and passed. A first gate series stopped before warm run two. Its log is preserved. The selector adapter lives under `dev/release`, with the original instrumentation and game unchanged. Some shell wrappers lingered after result files were written. Evidence was checked from the completed traces.
- QA-only tools and fixtures are in [dev/release](../dev/release). They include the offline installer, pre-change snapshot, regression cases, campaign driver, observer form, content audit, timing tapes adapter, report generation and [evidence paths](../dev/release/evidence.json). Reports live under `docs/release*`. Large captures and copied game trees remain in `tmp/release`. The runtime changes are confined to the seven scripts listed above. No new story content or external assets shipped.

### Recheck and rollback

From the development root run `python -Bu dev/release/verify.py` to verify the evidence and rebuild the reports. To independently recheck the production gate use `python -Bu dev/release/assets.py tmp/release/patch3/game`. It must return nonzero for this package. See [full commands](release-reproduce.md) for fresh runs.

For a safe rollback run `python -Bu dev/release/rollback.py`. It verifies Stage 18 and reconstructs both its review copy and a runnable pre-QA development tree under a new directory without replacing any current files. [The verification](../tmp/release/rollback-35obusra/before.json) covered 116 files, including the 29 archived originals. Open it only with an isolated test profile. Preserve existing saves and exports. The older parser has the documented migration fault.

**Decision — hold.** No reproduced critical issue in the register remains open on QA. Next address the load and frame stalls and generic fire and wave death feedback, replace or formally resolve provisional content, then verify physical devices and collect unassisted runs to all three endings across both difficulties. This stage confers no art, performance or player approval.


## Stage 19A • Performance and private web beta

**PARTIAL.** Static web export and functional regression pass. A limited private PC beta is appropriate. Public production remains on hold. No posting, paid assets, store upload or test recruitment. See [measured results](performance-optimization-report.md), [deployment steps](web-deployment-guide.md) and [coverage and limitations](beta-readiness.md). The release SHA-256 is `d9162a4dca5f76036a69be119e118ccf53a011e5d1d0632f19147177c145dfdd`. Output is [the static folder](../dist/astra-web/) and [the root-index ZIP](../dist/Astra-Web-Beta.zip).

### Scope and recovery

The root is the directory containing the original `index.html`. No Git metadata was available. The pre-change [backup](../dev/beta/pre-19a.zip) contains 187 original files, including the development runtime, documentation and retained release helpers, with `before.json` inside. SHA-256 of the backup is `1c32f226cd6710654a1d99752b233ba5bca9db429abf60065b1c226eaca475bd`. The [integrity check](beta/integrity.json) read each saved byte and checked both the old QA extraction and the Stage 18 archive. The latter is still `1816e97606da8245120f88abae4b0ab4c0fa0c14f102bd2bab2a928829b67bfe`. No story, combat timing, checkpoint IDs, decision eligibility, actor art or sound assets were replaced.

| Changed paths | Purpose |
|---|---|
| `index.html`, `style.css`, `engine/app.js` | Real preset controls, scale summary, loading and failed startup messages, fullscreen acknowledgement, title and cast frame limiter, shorter loading handoff |
| `engine/display.js`, `engine/surfaces.js`, `engine/world.js` | Pinned r128 rendering options, optional single composite with hardware or edge smoothing, screen-space occlusion and detail enhancement, late map handling, shake strength, material retirement and GL cleanup |
| `engine/arena.js`, `engine/places.js` | Presentation cap independent of 60 Hz simulation, bounded particle reuse, foliage index selection and targeted canopy / arrow warmup |
| `engine/presentation.js`, `style.css` | Fewer repeated DOM writes, simpler raster effects on labels, reticle and HUD. Same guidance, positions and hit information |
| `engine/save.js` | Sparse v2 settings extension with bounds and enum checks. Old values retain their meaning. Invalid current imports remain atomic failures. |
| `dev/beta/` | Explicit runtime list, exporter, forensic trace, draw probe, timer analysis, graphics tests, HTTP server, campaign transport, recovery tests, recording and evidence checks. No edits to Stage 19 drivers |
| `docs/beta/`, the three reports and this log | Hash receipt, regression summary, per-route and per-chapter CSVs, HTTP cases, timing tables and links to local evidence |

**Compatibility.** The web package excludes conditional rig test code, development shortcut handlers, study models, loaders, debug menus, QA artifacts and authoring material. The preserved procedural game actors and the active study animation bank are required by the existing runtime. Their provisional status is unchanged. The packaged Three.js license and illustrated chronicle remain. The old QA source-verification script expects the old hashes by design. Its report still refers to the preserved control. Run it in an isolated matching snapshot if needed. The current export has its own verifiers.

### Repeatable local checks

Use PowerShell from the project root with Python 3, Pillow, Playwright with local Chromium, installed Chrome and Edge, plus Node. The project stores all test evidence locally. Start with unused output names. The inspection scripts rely on the retained `tmp/release/patch3`, `tmp/release/solo` and `tmp/release/stage17` controls. No test connects to a personal browser profile.

```powershell
python -Bu dev/beta/build.py tmp/beta/rebuild
Get-FileHash -Algorithm SHA256 -LiteralPath dist/Astra-Web-Beta.zip, tmp/beta/rebuild/Astra-Web-Beta.zip
python -Bu dev/beta/verify.py
node --test --test-reporter=tap dev/beta/display.test.cjs
python -Bu dev/beta/check.py tmp/beta/recheck
python -Bu dev/beta/web.py dist/astra-web tmp/beta/edge-repeat tmp/beta/revision/install.json msedge
python -Bu dev/beta/routes.py dist/astra-web tmp/beta/campaign-repeat tmp/beta/revision/install.json
python -Bu dev/beta/ultra.py dist/astra-web tmp/beta/ultra-repeat --trace-gl
python -Bu dev/beta/record.py dist/astra-web tmp/beta/record-repeat
python -Bu dev/beta/evidence.py
```

The campaign wrapper uses the original browser input driver and independent 50-node sequence oracle. It allows same-origin HTTP and records transport failures. Its last argument can be `0` to repeat just upgrades from a verified fresh run, with an unused `upgraded` subfolder. HTTP and offline contexts are isolated. The delivery matches `tmp/beta/revision/game` byte for byte. An earlier internal candidate called `tmp/beta/final` predates the two late shader preparations. Its measurements are retained as a diagnostic, excluded from final figures. `tmp/beta/preflight` preserves the corresponding earlier ZIP. Exporting to a new directory is safe. Rebuilding directly into an existing dist is refused.

For profiling, finish other GPU work first. The following commands write separate scratch results. The last two scripts regenerate reports from the recorded `tmp/beta/actual` series, retaining the comparison against `tmp/release/solo`. The CSS-only diagnostic used a dedicated duplicate under `tmp/beta/raster`.

```powershell
python -Bu dev/beta/investigate.py tmp/release/patch3/game tmp/beta/trace-repeat
python -Bu dev/beta/analyse.py tmp/beta/trace-repeat
python -Bu dev/beta/ab.py tmp/beta/raster-repeat
python -Bu dev/beta/materials.py tmp/beta/revision/game tmp/beta/links-repeat
python -Bu dev/beta/passes.py dist/astra-web tmp/beta/passes-repeat
python -Bu dev/release/pacing.py tmp/beta/revision/game tmp/beta/timing-repeat 1 performance
python -Bu dev/beta/measure.py tmp/beta/timing-repeat tmp/beta/repeat-csv
python -Bu dev/beta/measure.py
python -Bu dev/beta/performance.py
```

### Results, failed checks and remaining work

[Regression ledger](beta/regressions.json) verified 18 fresh finishes, nine in-place upgrades, all nine independent ending checkpoints, six device scenarios, thirteen save scenarios, ten fault cases, 59 retained Node checks and three new settings tests. The release extraction passed 30 graphics restarts plus ten on Ultra. Chrome and Edge each passed six scenarios. A failed first server, sandboxed Edge launch, duplicate HTTP failure observations, relative-path test startup error and incorrect initial strict-import expectation are recorded with retests in [beta readiness](beta-readiness.md). Firefox was unavailable. Browser-injected, nonlocal protection requests were logged separately from game resources and blocked by the local-only test harness. No system protection preferences changed.

On the i5-13450HX and RTX 3050 A Laptop GPU, headless Chromium delivered warm p50 of 16.7 ms in all scenes. The 1920 × 1080 output and 1152 × 648 Low internal buffer match Stage 19. Warm intervals over 50 ms dropped from 22 to zero across the three 90-second replays. The gate reached 18.0 ms p95, missing the strict threshold. Pier and bell passed at 17.8 and 17.9 ms. Worst cold frames were 149.8, 120.5 and 160.5 ms respectively. Load and first-frame delays remain open. The original 231.8 ms event lacked browser tracing. Reproduction and the CSS-only comparison implicated HUD raster work. A separate shader lifetime regression was confirmed on restart. All 50 warm links were eliminated. Preserve the scene quality while tracing remaining cold driver waits and checking true display presentation. The final package reproduced byte for byte in `tmp/beta/reproduced`.

[Matching control view](../tmp/beta/checks/before/low.png) · [Revised view](../tmp/beta/checksB/after/low.png) · [Settings](../tmp/beta/checksB/after/settings.png) · [Uncut automated game capture](../tmp/beta/take/page@e223a3d91fefad56b0ba945e07df280e.webm) · [Combat inputs and observed state](../tmp/beta/take/inputs.json). No simulated player opinions. No unassisted playthrough, final art sign-off, Firefox coverage, actual hosted upload or new endurance run is claimed.

**Rollback.** Keep browser exports and the current site intact. Extract `dev/beta/pre-19a.zip` into a fresh directory with `Expand-Archive -LiteralPath dev/beta/pre-19a.zip -DestinationPath tmp/beta/pre19a-restore` and compare to `before.json`. Open that copy or the unchanged `tmp/release/patch3/game` in an isolated profile. To roll back source selectively, diff the nine edited runtime files above against that copy and preserve intervening work. The old entry does not load the new display module. Do not apply an older strict reader to the only copy of a beta profile. Earlier readers may reject new Custom or Ultra settings. Preserve the prior save and keep beta exports for a compatible reader. Leave Stage 18 untouched.
