# Release asset checks · Stage 19

**Production hold.** The package still contains the procedural cast, test choreography and temporary synthesized voice substitutes. The measured meshes, clip counts and input fallbacks establish technical behavior only. No artist approval, recorded dialogue, human success or device performance is inferred.

Use the unpacked folder that contains `index.html`. The check is local, launches three separate offline Chromium profiles and never uses the player’s storage. It requires Python with Pillow and Playwright, local Chromium and Node. Run from the development root.

```powershell
python -Bu dev/release/assets.py tmp/release/patch3/game --report tmp/release/patch3/assets-report.json
```

Choose a new report filename on each run. The expected production exit code is 1 while any entry in `issues` remains. Unlisted runtime files, missing or unrecognized works, damaged raster or sound data, unexpected release settings, common placeholder strings and failed probes also fail the check. An updated cast or clip bank needs its source, applicable permission, scale, timing and actual playback reviewed before replacing the reviewed hashes in [assets.py](../dev/release/assets.py). Merely removing the review label cannot clear the other issues. The scanner cannot certify every possible placeholder or detect visual intent from pixels.

## Final QA package

[Patch 3 audit](../tmp/release/patch3/assets.json) · [Installation receipt](../tmp/release/patch3/install.json) · [Negative control](../tmp/release/negative/negative.json)

The candidate SHA-256 is `3cfb84e1c5b77545094cc1dc442a3be234337b7bca9bd4ccdbb6066d7f3b26d1`. Seven engine scripts differ from Stage 18. The 114-file package adds no new external works. The final three browser profiles passed and the same four production holds remain. The separate [negative test](../dev/release/negative.py) deliberately adds the project's Reed proxy, sets the development constant and inserts a placeholder comment in a new copy. That modified tree must fail for those specific reasons even if the known release holds remain.

## Origin, permission and coverage

The [Stage 18 report](../dev/release/assets-audit-initial.json) and [first patch report](../dev/release/assets-patch1.json) inventory 114 files each. Only the application, controls and save scripts differ. Every archive file is fingerprinted. The probes also compare the extracted files with the installation receipt.

| Group | Provenance and allowed use | Findings |
| --- | --- | --- |
| 72 panels, 8 scenes, 4 embedded skies, 24 map layers, comic | Supplied ASTRA works authorized for this project. The [project credits](../README.md) identify ImageGen for the title, story illustrations and base color art. The supplied project is the provenance for other layers and the comic. | Compared with the [original fingerprints](../dev/evidence/assets.csv). 108 raster images decoded at recorded dimensions. Comic hash matches. All 60 unique story, chapter and portrait keys resolved. No independent third-party rights review. |
| Three.js, GLTFLoader, SkeletonUtils | [Local r128 package record](../engine/vendor/ACTOR-TOOLS.md) and [MIT notice](../engine/vendor/THREE-LICENSE.txt) | All four pinned files matched. The extra loader scripts are present. No model bundles or GLBs ship. |
| Five source GLBs | Project-created geometry. Each manifest expressly permits use, modification and distribution with ASTRA and declares a development proxy. [Reed](../assets/models/manifest.json) and [Strait handoff](../art/source/strait/ARTIST-HANDOFF.md) | Validated buffers, weights, bounds, sockets, textures, actions and generated bundle parity. Reed has 5 actions. Each Arun and Drowned level has 7. These development models provide no final character acceptance. |
| Playable cast, staging, movement | Original local programmatic characters and scene directors. The [motion handoff](motion-brief-B.md) describes the study bank and editable source. | 32 of 32 required study clips loaded. Keyframes, seams and event ranges checked. Direct scene probes exercised all ten Chapter V, VI and ending conversations. The report lists actual action calls. These are rig exercises with no player input or claim of completed routes. |
| Local sound | Original nonmusical effects from [strait-audio.py](../art/source/strait-audio.py) plus [local synthesis](../engine/audio.js). | All 14 mono 16 kHz PCM samples decoded and have nonzero peaks. Four aliases and 26 synth-only cues remain. The Kavi, Fumi and Emi cues are tones. Their words are captions. No recorded voice tracks are present. |

### Scale and incomplete art

The [geometry probe](../dev/release/assets-probe.cjs) sampled 13 fighter types over five world configurations using the extracted scripts and Three.js skinning. The neutral head pivots were 1.800 m for Arun and Tomoe, 1.710 m for Mira, 1.512 m for Nao and 3.125 m for Kurogane. Per-character base scale remained consistent. The meshes’ lowest vertices in the bind pose sat 1.25–3.40 cm above the root. These measurements exclude weapons, special child-size multipliers and movement. They do not verify grounded animation. The four optional Strait models agree within 0.5 mm in maximum height between detail levels for each character. Their whole-clothing bounds are 2.20 m for Arun and 2.23 m for the shell. Each declares metres, positive Y up, negative Z forward and unit scale.

Final geometry, weighting and materials for both detail levels remain outstanding. The expected sources include `art/source/strait/Arun-final.blend`, `art/source/strait/Drowned-final.blend` and `art/source/motion/Arun-performance` with `.blend`, `.glb` and `.events.json` extensions. The late-chapter cast uses temporary rigged performances. Review and replace the stand-ins and verify voice delivery or explicitly resolve their intended presentation before production.

### Regression · hidden study preferences in an upgraded save

**Build.** Stage 18 ZIP SHA-256 `1816e97606da8245120f88abae4b0ab4c0fa0c14f102bd2bab2a928829b67bfe`.

**Reproduce.** Run [the browser probe](../dev/release/assets-browser.py) with `python -Bu dev/release/assets-browser.py tmp/release/control/game`. Each case creates an isolated legacy gateFight save and opens the ordinary offline entry with `?dev=1`, then clicks Continue. The first case uses defaults. The next sets characterStudy to medium, authoredMotion false, combatSeed 31, combatBufferMs 0, and enables greybox, rigTest and showGeometry. The third sets only characterStudy to reduced.

**Expected.** Release play uses the default cast and authored motion. Development settings round-trip without affecting play. No requests for excluded model bundles, debug overlays or hidden combat overrides.

**Observed.** Both inherited model options requested the missing Arun and Drowned wrappers and displayed the cast fallback. Medium also disabled motion and applied the hidden seed and zero buffer. The checkpoint survived. The default control loaded normally. The [original probe output](../dev/release/assets-stage18-browser.json) includes actual settings, request failures, warnings and checkpoint state. These are checkpoint boot tests with seeded legacy data.

**Retest PASS.** Patch 1 ZIP SHA-256 `0021483a5e501dca41c3d868be88c8a01d16e42679c113e7587528b0602979ac`. The [retest](../dev/release/assets-patch1.json) verified all three isolated profiles under Chromium 158.0.8127.18. Authored motion and the resident coast were active. The options remained saved as off, medium and reduced respectively, while all three runtime values were off. Neither seed nor buffer was applied. Zero failed asset requests, external requests, optional GLB warnings or page errors. No debug timeline or collision overlay appeared. All three stayed at gateFight. This resolves the migration defect. The production gate still exits 1 for the provisional cast, study bank, voice substitutes and review-build label.
