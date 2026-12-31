# ASTRA · QA 19 defect register

**Disposition — HOLD.** Seven reproduced game issues have fixes in the QA tree. One feedback issue remains open. Each row below names the failing control and a repeatable verification. The art and performance gates remain open. There is no witnessed player review of combat readability or comfort.

| Identifier | Archive | SHA-256 |
|---|---|---|
| Previous | [Stage 17](../tmp/release/stage17/install.json) | `dce2302d9c908b9e494c65429fd2d0c76c36f4abf16e2ada0bd71a9473738861` |
| Control | [Stage 18](../tmp/release/control/install.json) | `1816e97606da8245120f88abae4b0ab4c0fa0c14f102bd2bab2a928829b67bfe` |
| QA | [Patch 3](../tmp/release/patch3/install.json) | `3cfb84e1c5b77545094cc1dc442a3be234337b7bca9bd4ccdbb6066d7f3b26d1` |

All repros use disposable profiles, isolated file copies and offline Chromium 158.0.8127.18. Never omit files from the player’s folder. See [the run instructions](production.md#release-qa). Missing-file tests only establish the listed recovery paths. A broken required runtime, every possible corrupt file and every browser are outside this result.

## Critical · data loss and progression

### QA-01 · A valid Stage 17 save rolls back on update · fixed

1. In Stage 17 open a legacy save at `lastChoice` with both flags true, sound off, larger text and reduced motion. Choose Share the vow. Observe the Stage 17 v2 save at `shared`.
2. Replace the application files with the control at the identical URL and use Continue. Also try loading its export or last good copy.
3. **Expected** — Continue at `shared` with the chosen settings. Accept the valid older v2 export and backup.
4. **Observed** — The parser required the new `castScenes` preference. All four [service tests failed](../tmp/release/control/upgrade.tap). The [title reported an unreadable save](../tmp/release/before/upgrade-title.jpg) and loaded the older raw backup at `lastChoice`. The new decision was no longer current. This demonstrates a rollback risk. Permanent erasure of every recoverable copy was not observed.
5. **Fix and retest PASS** — [save.js](../engine/save.js) supplies just the missing v2 preference on a decoded copy. Invalid types, negative statistics and unknown fields still fail. [Service retest](../tmp/release/patch3/focused.tap), [unchanged URL](../tmp/release/faults3/faults.json), [all nine final decisions](../tmp/release/upgrade-finals/endings.json) and [nine upgrades at Chapter II](../tmp/release/continuity/continuity.json) passed. The latter runs earned the gate checkpoint through Play on the previous build and finished on QA.

### QA-02 · The illustrated fallback erases the gate wave · fixed

1. Use the [wave-two fixture](../dev/release/faults.py) at `gateFight`. It has a lit lamp, three encounter kills, a parry and a saved player transform.
2. Make two separate control copies, omitting `engine/port.js` in one and `engine/shore.js` in the other. Continue, restore the file and reload at the same URL.
3. **Expected** — The saved resident state survives an illustrated fallback at the same story ID. After repair the second wave resumes once.
4. **Observed** — Both copies dropped the resident portion of the checkpoint and restarted at wave one. See [port and dressing](../tmp/release/before/faults.json).
5. **Fix and retest PASS** — [app.js](../engine/app.js) keeps the snapshot on same-ID fallback until a newer snapshot or a different ID replaces it. [Both repairs](../tmp/release/faults3/faults.json) restored the wave and statistics. [Ten restarts after context restoration](../tmp/release/recovery3/recovery.json) retained wave two. Playing the substitute encounter through a new checkpoint intentionally advances progress.

### QA-03 · Missing surface files prevent Continue · fixed

1. Use a control copy without `engine/surface-data.js` at `gateFight`. Separately omit `engine/surfaces.js` at `moor`. Click Continue with working WebGL.
2. **Expected** — Basic materials, a specific warning and an active encounter. Restoring the file should recover normal graphics on reload with the same checkpoint.
3. **Observed** — Undefined data or an absent material table stopped scene construction. The [gate](../tmp/release/before/material.jpg) and [moor](../tmp/release/before/textures.jpg) dialogs incorrectly blamed WebGL. [Errors and checkpoint snapshots](../tmp/release/before/faults.json) distinguish both cases.
4. **Fix and retest PASS** — [surfaces.js](../engine/surfaces.js), [world.js](../engine/world.js), [shore.js](../engine/shore.js) and [app.js](../engine/app.js) now permit absent maps, avoid missing sampler inputs and report the fallback. [Gate](../tmp/release/faults3/material.jpg) and [moor](../tmp/release/faults3/textures.jpg) were playable. [After repair](../tmp/release/faults3/faults.json) the original ID and totals persisted.

## High · rendering and hidden runtime options

### QA-04 · Old-context buffers reused after recovery · fixed

1. Start Standard `oniFight` on Performance. Resize to 1920 × 1080, 2560 × 1080 and 1280 × 720. Wait at least 0.91 simulation seconds and until the opening grains expire. Hold W and trigger `WEBGL_lose_context`.
2. Release W, try Resume while the context is gone, resize to 1366 × 768, restore, resume, right-drag and restart twice through Pause. The [reproduction](../dev/release/recovery.py) records the buffer generation when invoked with `oniFight --trace-gl`.
3. **Expected** — Frozen simulation until recovery, no stuck movement, a correct aspect ratio and no GL error on later retries.
4. **Observed** — Restart two raised 1282, INVALID_OPERATION. Three deletions targeted buffers from the previous context on the cached flare geometry. [Control operations and stacks](../tmp/release/gl18/recovery.json). Loss while those effects were still visible could miss this defect. No whole-browser crash was established.
5. **Fix and retest PASS** — [arena.js](../engine/arena.js) exposes dormant effect resources to [world.js](../engine/world.js) for invalidation. Instanced meshes release renderer bookkeeping. [Gate, fire and bell](../tmp/release/recovery3/recovery.json) passed the resize sequence and 30 total restarts, with frozen time on loss, successful resumed movement and zero detected GL errors.

### QA-05 · Development preferences leak into release gameplay · fixed

1. In an isolated legacy gate save set character study to medium, authored motion off, combat seed 31 and buffer 0. Turn on rig test, geometry and greybox. Open the control with `?dev=1` and Continue. Repeat with only reduced study enabled, then default options.
2. **Expected** — The package ignores study preferences while preserving the stored values for export. No unbundled models or hidden input overrides activate.
3. **Observed** — [Both study profiles](../dev/release/assets-stage18-browser.json) requested missing Arun and Drowned wrappers. Medium also changed combat timing and playback.
4. **Fix and retest PASS** — [app.js](../engine/app.js) separates stored values from release settings. [Patch 3 browser checks](../tmp/release/patch3/assets.json) show three clean starts, the default runtime cast and retained stored values. The independent art gate still fails.

### QA-09 · Gate pacing stalls outside restart · open

1. On QA, replay Standard arrival on Performance at 1920 × 1080, first cold and then warm. Reach the lamp, first stroke and waves. Inspect the interval starting at simulation step 2734, plus steps 1490–1500 and 3970–3974. Use [the input file](../dev/profile/inputs.json) and [the timing runner](../dev/release/pacing.py).
2. **Expected** — p95 at most 18 ms and no unexplained gameplay hitch over 50 ms in the warm route.
3. **Observed** — [Warm one under load](../tmp/release/pacing-gate/arrival/warm1.json.gz) recorded 153.6 ms at step 2734. The other two warm repetitions did not show this same long interval. The [separate warm repeat](../tmp/release/solo/arrival/warm1.json.gz) recorded 99.0 ms there, 231.8 ms near the lamp and 164.3 ms in wave two. Overall warm p95 was 18.3 ms in that repeat.
4. **Retest** — Reproduced outside the soaks. At the 99 ms interval, Arena.tick consumed 9.5 ms, the GPU timer reported 4.16 ms and the probe saw no shader compilation. Those numbers do not account for the full interval. Capture a browser main-thread, compositor and GPU scheduling trace around the same steps before attributing a cause. [Complete timing evidence](release-timing.md). No patch for timing is included.

## Medium · instructions and feedback

### QA-06 · AZERTY shows W when Z moved the hero · fixed

1. Open the prologue, skip to moor and deliver Z on KeyW, then W on KeyZ in a French locale. Open Pause → Controls.
2. **Expected** — Z appears on the forward key. Storage still binds the position KeyW.
3. **Observed** — The [control](../tmp/release/devices-_938e3ch/remap-azerty.jpg) displayed W. [controls.js](../engine/controls.js) now uses observed trusted letter labels for this tab. [QA retest PASS](../tmp/release/devices-jqf9wqki/remap-azerty.jpg). Unseen keys use physical names. This is a Chromium input protocol check. A French OS layout on a physical keyboard is unobserved.

### QA-07 · Duplicate touch actions obscure the boss hint · fixed

1. Enable touch on Standard `oniFight`, wait for the third slam and read the charged hint.
2. **Expected** — Each action appears once, using the touch label.
3. **Observed** — The [control](../tmp/release/devices-_938e3ch/resonance-charged.jpg) repeated Draw and Bell Resonance. [controls.js](../engine/controls.js) now maps the complete phrases. [QA retest PASS](../tmp/release/devices-jqf9wqki/resonance-charged.jpg). [Touch emulation](../tmp/release/devices-jqf9wqki/devices.json) also spent one full charge, shielded Arun and left all three clasps intact.

### QA-08 · Burn and wave deaths give the same generic retry advice · open

1. In QA on Standard, walk forward-left into the first fire patch at burningPier, release both inputs and let the remaining damage land. At oniFight, stay still until a wave defeats Arun.
2. **Expected for the readability review** — After the hit, identify its source and a possible response, as the [gate menu](../tmp/release/death-gate/gateFight-death.jpg) already does. This is a feedback recommendation. Human confusion has not been observed.
3. **Observed** — The [floor-fire death](../tmp/release/death/burningPier-death.jpg) and [travelling-wave death](../tmp/release/death/oniFight-death.jpg) both display only the retry instruction and a statement that choices persist. The [recorded contacts](../tmp/release/death/death.json) confirm two distinct causes. In both cases Retry succeeded without losing choices.
4. **Retest pending** — Preserve the last damaging event through the defeat animation, add accessible cause text and verify with sound off and remapped prompts. The tested build is unchanged for this noncritical issue.

## Open release findings

- **First use and restart** — In addition to QA-09, cold loads and retries stalled on this machine. See [measurements and retest](release-timing.md) for every scene. No timing evidence establishes a failed input, crash or lost save.
- **Provisional content** — Run [assets.py](../dev/release/assets.py) against the QA extraction. Expect an approved cast, performances, voice treatment and final package with no debug shortcuts. [Observed four blockers](../tmp/release/patch3/assets.json) across the cast, animation studies, synthesized voices and review label. [The asset review](release-assets.md) names the missing handoffs. Still fails after code fixes. Keep the label until genuine production review.
- **Human readability and motion** — Unobserved. No user confusion, hit explanation, motion tolerance or unassisted completion has been inferred from scripted play. [Human protocol](release-campaigns.md) records these separately.
