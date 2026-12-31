# ASTRA renderer measurement protocol

[Run tables](renderer-tables.md) · [Frame viewer](../dev/profile/evidence/inspector.html) · [Raw traces](../dev/profile/evidence/raw-traces.zip) · [Machine inventory](../dev/profile/evidence/machine.json) · [Production record](production.md#renderer-profiling)

## Configuration

The development copy uses the local WebGL 2 path in Three.js r128. The control for this comparison is the exact Stage 11 shipping tree. Its 129 SHA-256 fingerprints match [the prior manifest](../dev/presentation/evidence/source.json). The original Stage 01 archive remains untouched. It predates the continuous arrival, bell and sleeve route and cannot replay those inputs.

| Item | Observed |
|---|---|
| CPU | Intel Core i5-13450HX, 10 cores and 16 threads |
| OS and memory | Windows 11 Home Single Language, 10.0.26300 build 26300, 24,866,680 KiB visible, 5,977,080 KiB free at inventory |
| Active WebGL GPU | NVIDIA GeForce RTX 3050 A Laptop GPU, 0x28E3, 4,094 MiB. ANGLE Direct3D 11, vs_5_0 and ps_5_0. Driver 617.71, Windows 32.0.16.1771 |
| Other adapter | Intel UHD Graphics, Windows 32.0.101.7088 |
| Displays | Windows reports 1920 × 1080 at 144 Hz on Intel and 1366 × 768 at 59 Hz on NVIDIA. Physical presentation and scanout are unknown in the headless run |
| Power | AC and Windows Balanced at inventory. Each trace includes before and after system power, battery, GPU P-state, device-wide memory, power draw, temperature and utilization when available |
| Runtime | Playwright Chromium 158.0.8127.18, headless, offline file entry, fresh disposable browser context, ANGLE D3D11 with high-performance GPU requested. Verify the actual renderer string in each run |
| Output | 1920 × 1080 CSS and backing output, DPR 1. Antialiasing requested and reported on. Menus and captions use the output surface |
| Control | Stage 11 High at 1580 × 889, 1536² shadow map every frame, original reflection policy |
| Tuned Performance | 1152 × 648, 512² shadows every other frame, reflections off |
| Tuned Native | 1920 × 1080, 1536² shadows every frame. Original local skiff reflection in Chapter I and a planar mirror where enabled in later rooms |
| Balanced | 1536 × 864 at 1080p, 1024² shadows every frame and local skiffs. A functional preset. A reduced-scale Native probe does not measure this combination |

Stage 11 tree `db5909616880f68d8a7d40be925ce84e4829fe84516e5e750375e66fe9d4490f`  
Stage 12 timed tree and matched views `8c6c72c70819a9355b95731b4edf495cbfc6aca383719bb68d820c452f2b6c82`  
Stage 12 after the context-loss fix `697943c746f915af6a87c13305f7b38f5b53aee177a86e1b7195c61aabc73ec0`  
Stage 12 current build, shown as Native · primed, `c884d196d6942dd768de8c4fe77cac4b8043ffdb3df54d959b158d597c6d5545`  
Input file `7fe2d76ea61ab883af8996b4ea51a835b2011d7ea1363a40635cbb9d17c86f2a`

## Workloads

[Input tape](../dev/profile/inputs.json) · [Browser probe](../dev/profile/probe.js) · [Encounter census](../dev/profile/census.py)

Each series launches a new browser process. Driver and OS caches are uncontrolled. The cold sample includes the first Play click and entry, then 540 simulation ticks of warm-up. Load latency runs from the recorded button click to return from Arena.enter after the first draw submission. It does not guarantee completed pixels on the panel. Browser launch time is in runtime.json. Loads, the first 9 simulation seconds and the three warm runs are separate. All use the actual app loop, real requestAnimationFrame, normal HUD, sound enabled, Standard difficulty, default camera, no reduced motion, seed 90741. Audio output at the speakers is unknown. These are automated replays.

Each warm run covers 5,400 fixed steps at 60 Hz. The app's existing bounded catch-up, dropped time, pauses and hit stop remain active. Input edges go to Arena.input and Arena.pointer before the appropriate simulation step. No position, damage, animation speed or clock edits. Menus use the app buttons. A long interval can make elapsed time exceed 90 s. Tables report the complete path and the intervals starting within its first 90 wall seconds. Entry, retry and every other measured spike remain in the primary results. The sensitivity table omits only the first frame after entry and intervals crossing a retry. It cannot establish a pass.

* Chapter I uses the Standard resident replay, retaining the approach from Hurry, jetty turn, lamp, first stroke, two waves and the nonlethal pin. The final departure is withheld. An extra horizontal orbit starts at tick 4550 with +22 pointer units for 12 ticks and −22 for 12 ticks. The pause menu restarts the encounter after tick 4900. The recording stays in twoKnocks through the end.
* Later scenes use recorded Stage 02 Standard inputs. The selection pass replays each of the 12 later encounters and draws three adjacent frames every 60 ticks, including auxiliary draws. The ranking is the maximum three-frame mean of submitted calls. Burning Pier led at 404.7 calls, ahead of Rescue Crews at 393.0. The largest triangle mean was 611,236 in tidalSteps and astra. Unsampled moments, overdraw and shader costs could change a GPU-time ranking.
* Burning Pier uses the same 5,400-step budget, repeating the opening 578 ticks with the pause-menu restart before the exit interaction. Each lap includes a quick positive and negative orbit from tick 16. There are nine deliberate retries in the full run. This stresses the crowded dock and its recurring planar reflection.
* The separate retry stress test starts at the same checkpoint each time and samples resources after 42 ticks per entry, allowing a catch-up step at a frame boundary. Compare the same point before and after ten restarts. The first control script went on to 71 restarts because it queued another before testing its stop condition. Use the first ten and the next checkpoint for the matched comparison. The raw file retains all 71.

## Reading the numbers

Each .json.gz is a gzip-compressed JSON object. Resource, shader and UI events, individual rows, power snapshots and load draws are included. The analysis uses adjacent main-draw callback starts in performance.now milliseconds. It combines skipped callbacks and closes the last sample at the next animation-frame boundary. Raw callback times and rAF timestamp deltas are also available. The method includes main-thread scheduling and any browser or driver waits. It does not measure end-to-end input latency. Quantiles are nearest rank. Thresholds are strictly over 33.3 ms and 50 ms with a floating-point tolerance. In percentile arrays the order is p50, p95, p99, maximum.

| Field | Interpretation |
|---|---|
| sim, pose, ui, input, sound | CPU durations of the simulation and nested fighter, HUD, caption, input and sound callbacks. Values overlap. The baseline pose wrapper covers ordinary fighters. The authored controller replaces Arun's pose method and is included in simulation. The Native probe additionally measures the replacement as hero, plus attachments, transform blending and spawn |
| cpu, draw, main, shadow, reflect | CPU wall time of the game tick, World.draw and renderer submissions. Nested shadow work is subtracted from its parent pass. The draw interval can include driver waits. GPU completion is separate |
| passes and entryPasses | For each kind, pass count, total calls, total triangles and active CPU quantiles. The profiler disables automatic renderer.info reset, resets before the earliest pass and verifies the sum of calls and triangles against Three.js totals every draw. Points and lines are separate raw counters. Entry and retry submissions have their own pass totals |
| gpu | Whole-draw elapsed GPU time in ms using EXT_disjoint_timer_query_webgl2. Poll asynchronously, discard pending queries on disjoint and exclude invalid, missing or unresolved values from statistics. No blocking finish. Per-pass GPU time, exact presentation time and driver compilation time are unknown |
| shader, assets, upload | GL compile and link calls with CPU time, resource timing entries since navigation, texture upload calls. File URLs can report zero transfer size. Browser decoding, driver compilation and I/O are not individually resolved. A link during a slow frame is evidence of coincidence |
| byThird, byMirror, byShadow | For each bucket, count and quantiles for interval, CPU draw, GPU and calls. Buckets use reflectionFrame modulo 3 and actual pass presence. They omit restart and entry intervals. Correlation with a heavy view cannot isolate a cause |
| resources | Texture, geometry and program counts plus the browser's coarse heap estimate. JS heap can be quantized. GPU driver allocation, process-specific VRAM, transient buffers and thermal-frequency histories are unknown. Stable renderer counters cannot rule out every leak |
| stalls | Every interval above 50 ms with elapsed time, simulation step, beat, edge marker, CPU and GPU measurements, uploads and links. An empty edge field keeps the event in the gameplay check |

The scripts read wall time and wrap methods only in disposable local test pages. Query polling, hooks, bookkeeping and the automated runner have overhead. No measured overhead correction was applied. CPU and GPU overlap. Never add those columns together. The frame viewer summarizes one-second buckets and has no bearing on the measurement itself.

Chromium returned no Resource Timing entries for the offline pages in the timed series. Local load observations are in the separate graphics study. That driver records assignment and completion timestamps for dynamically requested images and scripts, plus decoded audio callbacks if exposed. Parser requests have an unknown start. The recorded window begins at page initialization. The long-series shader and texture-upload rows are independent of this study.

An explicit loss test found that the first restore attempted to delete old shadow handles in the new GL context. The recovery revision changes world.js and shore.js to retire resources while the old context is lost. It passed loss, resume, orbit, restart, shadow-budget and scale checks. The six camera matches, Performance results and first Native series use the earlier timed copy.

The final Chapter I Native series includes both the recovery revision and an arrow material preparation in arena.js. The existing first main pass submits one fully clipped arrow once per resident scene and then hides it. Its geometry stays scene-owned. The cold first submission counted 237 main, 175 shadow and 8 reflection calls, 420 in all. The earlier Native submission counted 236, 175 and 8 respectively. The added draw costs 144 triangles and one program in the initial inventory. No extra render pass or simulated projectile is involved.

## Isolated changes

[Study data](../dev/profile/evidence/lab.json) · [First arrow](../dev/profile/evidence/shaft.json) · [First launch](../dev/profile/evidence/startup.json)

The graphics study uses the recovery revision. Each test changes one factor relative to the native entry. The 180-tick arrival and 240-tick Burning Pier comparisons start at the same respective checkpoints. Skip the first 30 ticks only for the short steady-view columns below. The raw files retain entry and first-use costs. The pier and character studies are separate comparisons. Programs remain cached as cases change. Wind, boats and the browser's scheduling keep moving between samples. Even the unchanged arrival repeat varied from 413.7 to 422.3 calls and from 5.459 to 8.848 ms median GPU time. Small differences in these short observations cannot establish a win.

| Change in the arrival view | Mean draws | Frame p95 ms | Observation |
|---|---:|---:|---|
| Local skiff silhouettes | 413.7 | 18.3 | 2.7 mean reflection calls per frame |
| Reflections off | 410.8 | 18.3 | No reflection draw |
| Detailed skiffs | 420.3 | 18.4 | 11.3 reflection calls per frame and 6 more cached programs. Only the boat layer is mirrored |
| 512² shadow map | 415.0 | 18.1 | Keep the full refresh cadence in this probe |
| 1024² shadow map | 415.7 | 18.3 | Same cadence |
| Half-rate shadows | 328.2 | 18.1 | Retained 1536². Performance separately combines half rate with a 512² map |
| 80% render scale | 417.1 | 18.2 | 1536 × 864, other settings unchanged |
| 60% render scale | 417.7 | 18.0 | 1152 × 648, other settings unchanged |
| 15 scene textures at half width and height | 417.7 | 18.5 | Estimated 20 to 5 MiB for these RGBA8 mip chains. Actual residency unknown. Keep the original textures |
| Expand a 510-instance batch | 930.1 | 21.6 | Median CPU draw 15.8 ms versus 9.3 ms at the initial native entry. Retain instancing |
| Disable frustum culling on 132 regular meshes | 441.7 | 18.3 | 581,417 mean triangles versus 576,537. Retain culling |
| Force different program keys on 8 materials | 421.8 | 18.2 | 18 links versus 4 on repeat. Cached count rose from 40 to 54. Avoid synthetic variants |
| Repeat native | 422.3 | 18.2 | 54 cached programs after the variant trial |
| Medium actor study | 430.2 | 17.8 | 606,509 mean triangles. Stage 06 test rig |
| Reduced actor study | 429.7 | 18.3 | 561,341 mean triangles. Keep LOD selection out of normal play pending art and longer moving tests |

The original full planar mirror on Burning Pier averaged 383.2 draws, then 318.6 with the pass off, then 382.8 back on. Median GPU draw time was 6.061, 3.698 and 8.366 ms. Full replay control frames with the pass had 23.3, 23.1 and 23.1 ms p95. Other frames had 17.9, 17.9 and 18.0 ms p95. These are matched by actual pass presence with entry and retry intervals excluded. In Chapter I, local reflection and non-reflection p95 differed by at most 0.2 ms. The lower presets avoid the whole-scene mirror.

The CPU allocation trial alternated six builds of each kind for the first-wave roster. Regenerating the bind shapes took a median 122.25 ms and allocated 2,505,888 bytes of final geometry attributes and indices. Reuse took 1.60 ms and added zero bytes of those arrays after preparation. This excludes the cache fill, temporary JS allocations and per-actor skeleton, animation and weapon state. Renderer counters are checked separately.

The script and image probe observed 45 load events on the first Chapter I page, including 18 scripts and 25 images. From assignment to completion, port.js took 170 ms, shore.js 168 ms, arun-study.js 175 ms and motion.js 16 ms. These overlap. There were no audio decode samples. The separate shaft trial draws a short sequence around the first archer release after accelerated input playback. At tick 3684 the first ordinary submission with an arrow took 145.8 ms and linked one program. Preparing the same geometry and material reduced that particular CPU submission to 5.1 ms with no new program. That test isolates first use, with no claim about frame pacing.

An additional broad warm-up comparison launched each case in a separate process on the current build. Explicit renderer.compile consumed 4,733.3 ms of CPU wall time and the first submission returned after 6,197.8 ms with 36 programs. The ordinary path returned after 14,851.5 ms with 35 programs. The same ordinary path took 6,905.4 ms in the long Native series. The earlier same-browser ordering also confounded warm-up with process caches. With this variation and only one fresh pair, blanket compilation has no established advantage. It remains a test option only.
