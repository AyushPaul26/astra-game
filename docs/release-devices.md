# Offline input and accessibility checks

**PASS for six automated scenarios on QA patch 3. PARTIAL for device sign-off.** This set covers 54 assertions in offline Chromium 158.0.8127.18 and four isolated input logic tests. No human sessions, physical controllers, touchscreens, French keyboards, OS Alt+Tab combinations or listening tests were available. There were no console or page errors, external requests or failed loads in the six candidate sessions. All evidence is local.

| Build | SHA-256 | Evidence |
| --- | --- | --- |
| Stage 18 control | `1816e97606da8245120f88abae4b0ab4c0fa0c14f102bd2bab2a928829b67bfe` | [Two failing regressions](../tmp/release/devices-_938e3ch/devices.json) |
| Candidate 1 | `0021483a5e501dca41c3d868be88c8a01d16e42679c113e7587528b0602979ac` | [First retest](../tmp/release/devices-ej8nb812/devices.json) |
| Candidate 2 | `df1b31e4cf210594fac7e97c8dda35abb99ac3ff3e41ed43c689c15ad1af6588` | [Detailed input and state checks](../tmp/release/devices-c1p7yble/devices.json) |
| QA patch 3 | `3cfb84e1c5b77545094cc1dc442a3be234337b7bca9bd4ccdbb6066d7f3b26d1` | [54 browser assertions](../tmp/release/devices-jqf9wqki/devices.json) · [Bindings](../tmp/release/patch3/bindings.tap) |

## Scope and results

The runner verifies the extracted file fingerprints against the installation record before launch. It starts a disposable context for each scenario. The first begins without a profile. The remaining cases import a fixture in the version 1 format through the actual migration path. Chapter VI fixtures use crews and testimony both true. Game state comes from the application after startup. The developer harness controls the clock at 60 simulation ticks per second and renders selected frames. Ticks measure test scope. They do not establish frame pacing or a player's completion time.

| Chapter and action | Difficulty and preset | Profile | Inputs and observed result |
| --- | --- | --- | --- |
| Prologue through moor | Story, Auto | Fresh → 02, reload after remap | Keyboard Tab and Enter opened bindings. J produced the expected conflict, H replaced Q and persisted. French Z moved forward. One overlapping keyboard J and mouse press gave one action down and one up. Skipped opening once, 205 ticks, no retry. [Bindings](../tmp/release/devices-jqf9wqki/remap-bindings.jpg) |
| Prologue, focus loss during draw | Same session | 02 | Held L until ready. Changing browser tabs produced a trusted blur and focus pair. The clock stayed at 2.95 s, the audio context suspended, and the key queue and draw cleared. Resume restored audio. The next deliberate release generated one bow cue. [Paused](../tmp/release/devices-jqf9wqki/remap-blur.jpg) |
| I gateFight → debt | Story, Auto | 01 → 02 | Simulated standard Gamepad API through title, menus and combat. Disconnect during LT canceled the draw. Held A on reconnect did nothing until neutral. No stray shot. Five enemies defeated, 1,623 scripted controller frames, zero retries. [Unplug](../tmp/release/devices-jqf9wqki/controller-unplug.jpg) · [Pad trace](../tmp/release/devices-jqf9wqki/pad-inputs.json) |
| VI stairs, two matched runs | Standard, Balanced | 01 → 02 | Pressed K after 110 ticks. At tick 133, one defeat and 44 ms of hit stop. Escape froze time, camera, enemies and attack across 60 update requests. Resume applied no extra hit. At contact, camera kick magnitude fell from 0.03024 m to zero with reduced motion. Both runs ended at tick 143. [Normal](../tmp/release/devices-jqf9wqki/hit-hit.jpg) · [Reduced](../tmp/release/devices-jqf9wqki/reduced-hit.jpg) |
| VI oniFight | Standard, Performance | 01 → 02 | Touch emulation tapped Resonate at ticks 2 and 613. The first attempt retained its charge. The second spent full Focus on the third slam and protected 56 HP. Kurogane stayed at 170 HP. No line released. One down and up per tap. Stopped after 671 ticks. [Shield](../tmp/release/devices-jqf9wqki/resonance-shield.jpg) |
| VI flame | Story, Native | 01 → 02 | Sound and captions settings off, 160% text, high contrast and reduced motion. Kavi's words and direction remained visible without an AudioContext. Caption bounds fit [1280 × 720](../tmp/release/devices-jqf9wqki/captions-1280.jpg), [1920 × 1080](../tmp/release/devices-jqf9wqki/captions-1920.jpg) and [2560 × 1080](../tmp/release/devices-jqf9wqki/captions-2560.jpg). Stopped after 14 ticks. |

## Faults and retest

No crash, data loss or progression blocker was reproduced in this subset. The following guidance defects were observed directly in the control. The checks establish displayed text and behavior. Player confusion was not measured.

### INPUT-01 · Incorrect key label on French AZERTY · fixed

1. Start the control in a fresh fr-FR browser. Open the prologue, skip to moor, then deliver Z on physical KeyW and W on physical KeyZ. The automated reproduction uses the Chromium input protocol.
2. Open Pause → Controls. The forward key should follow the observed Z while the stored binding remains KeyW.
3. The [control](../tmp/release/devices-_938e3ch/remap-azerty.jpg) displayed W even though Z moved forward. The [retest](../tmp/release/devices-jqf9wqki/remap-azerty.jpg) displays Z and the saved forward binding stays KeyW.

The fix in `engine/controls.js` maps physical letter codes to their current trusted key labels for this tab. It leaves movement codes, controller prompts, punctuation and stored bindings unchanged. Until the game observes a letter, the label uses the default physical name. Layout changes update each letter on its next use. The game retains no sequence of typed keys. The isolated runner stores its synthetic test inputs only in the test output directory.

### INPUT-02 · Duplicate touch instructions · fixed

1. Enable touch controls at oniFight. Wait on Standard until the third slam fills Focus. Inspect the hint during the opening.
2. The hint should show the Bow and Resonate button names once each.
3. The [control](../tmp/release/devices-_938e3ch/resonance-charged.jpg) repeated “Draw” and “Bell Resonance”. The [retest](../tmp/release/devices-jqf9wqki/resonance-charged.jpg) reads “Bow · Draw and release” and “Resonate · Shield”. The input logic also checks toggle bow. Touch hardware response remains unmeasured.

## Reproduce

Use the existing Python Playwright environment with full Chromium and Node. From the game root, use the installation directory that contains `game` and `install.json`. The first command intentionally fails both label checks on the preserved control.

```powershell
python -Bu dev/release/devices.py tmp/release/control/game remap resonance
python -Bu dev/release/devices.py tmp/release/patch3/game
node dev/release/devices-bindings.cjs tmp/release/patch3/game
node dev/presentation/actions.cjs
```

The runner prints a new evidence directory for every invocation. An initial harness run passed a timestamp only 1 ms beyond the event, before the simulation's half-frame cutoff. That made H and K timing inconsistent. Giving queued events a full tick removed the test artifact before both-build comparisons. Full Chromium gave a real browser tab blur where the smaller headless shell needed a synthetic blur. The final comparisons use full Chromium.
