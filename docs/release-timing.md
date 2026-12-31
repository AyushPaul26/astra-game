# ASTRA · QA 19 timing and endurance

[Coverage](release/index.html) · [Per-run CSV](release/timing.csv) · [Every interval above 50 ms](release/hitches.csv) · [Minute windows](release/minutes.csv) · [Issues](release-bugs.md)

## Measurement conditions

- The [QA archive receipt](../tmp/release/patch3/install.json) and the [control receipt](../tmp/release/control/install.json) identify the exact files. Only the endurance test ran on both builds. Timing tapes measured QA. Sessions used offline file URLs and temporary browser profiles.
- [Windows inventory](../tmp/release/patch3/machine.json) recorded an i5-13450HX, 10 cores and 16 threads, Windows 11 build 26300, 24,866,680 KiB of visible memory, an Intel 1920 × 1080 display at 144 Hz and an NVIDIA 1366 × 768 display at 59 Hz. Chromium 158.0.8127.18 reported the NVIDIA GeForce RTX 3050 A Laptop GPU via ANGLE D3D11. Driver 617.71, 4,094 MiB of VRAM. Per-run power, P-state, device-wide GPU use and temperature are in the JSON. Physical scanout and speaker output were unobserved.
- Pacing uses Standard, Performance, 1920 × 1080 output, 1152 × 648 internal, DPR 1, 512² shadows, planar reflections off, normal HUD and sound. Pre/post system probes include AC status and the Windows power plan. The instrumentation counts all render calls, including shadow work nested inside render and the first draw of each entry. GPU statistics use valid results from `EXT_disjoint_timer_query_webgl2`. Invalid and pending samples are counted in the CSV. CPU and GPU times can overlap.
- [Input tapes](../dev/profile/inputs.json) use fixed simulation ticks with the production requestAnimationFrame clock and bounded catch-up. Inputs enter via Arena.input and Arena.pointer. Menus use programmatic clicks. Profile starts are fixtures. This measures frame delivery to the game loop, separate from the trusted keyboard campaign and unassisted human play.
- Each scene starts in a new browser. The cold sample begins with Play and 540 ticks. Driver and OS caches were uncontrolled. Each warm run covers 5,400 steps, approximately 90 seconds of simulation. The CSV separates the sum of tick intervals from elapsed wall time including entry, test overhead and sampling. Session totals use nearest-rank percentiles. No outlier was removed.
- Arrival follows the turn, lamp, first stroke, waves, pin, quick orbit and restart after step 4900. Fire and bell use recorded encounter inputs with an orbit and restart about every 578 and 711 ticks, respectively. They stress loading repeatedly. Actual retries after death are below. Neither loop tests an ending.
- The first [gate capture](../tmp/release/pacing/arrival/warm1.json.gz) reached both waves and twoKnocks, then its old benchmark menu selector failed before the next sample. Chronicle says Leave replay. [The local adapter](../dev/release/pacing.py) accepts either label and records its probe hash. The incomplete gate series is excluded. The original probe, game and recorded input file remain unchanged. See the [original log and fire/bell traces](../tmp/release/pacing/pacing.json), [replacement gate series](../tmp/release/pacing-gate/pacing.json) and [separate repeat](../tmp/release/solo/pacing.json).

## Pacing · PARTIAL

Concurrent runs overlapped one or two endurance sessions on the laptop. The separate series began after the endurance and death tests finished. Background OS activity remains uncontrolled. Compare the two series individually. One separate repeat per scene is insufficient for hardware certification.

All times are ms. The 33 and 50 columns count intervals strictly over 33.3 and 50 ms. Restart counts long intervals spanning the requested restart. Entry or after-restart intervals run through the first rendered frame of each cycle, including any intervening ticks without a draw. Other counts the remaining long intervals. The CSV lists all categories. The load column measures a menu click through Arena.enter and first draw submission. First second reports the worst interval in the first second of ticks. CPU p95 covers Arena.tick. GPU p95 covers the timed render. Neither is a physical display latency measurement.

| Load | Scene | Run | Intervals | p50 / p95 / p99 | >33 / >50 | Max | Restart >50 | Other >50 | Load | First second | CPU / GPU p95 |
|---|---|---|---:|---|---|---:|---:|---:|---:|---:|---|
| Concurrent | arrival | cold | 534 | 16.7 / 17.8 / 18.7 | 2 / 1 | 131.4 | 0 | 1 | 5133.3 | 131.4 | 10.4 / 10.31 |
| Concurrent | arrival | warm1 | 5392 | 16.7 / 18 / 18.4 | 6 / 4 | 153.6 | 1 | 3 | 127.9 | 17.6 | 9.6 / 8.37 |
| Concurrent | arrival | warm2 | 5404 | 16.6 / 18 / 18.3 | 1 / 1 | 101.8 | 1 | 0 | 101.5 | 19.3 | 10.8 / 9.87 |
| Concurrent | arrival | warm3 | 5391 | 16.6 / 18 / 19 | 3 / 3 | 330.5 | 1 | 1 | 92.8 | 18.7 | 12.3 / 10.4 |
| Concurrent | burningPier | cold | 528 | 16.6 / 18 / 18.7 | 4 / 3 | 144.9 | 0 | 3 | 2644.6 | 144.9 | 8.4 / 5.93 |
| Concurrent | burningPier | warm1 | 5409 | 16.6 / 18 / 18.4 | 12 / 10 | 149 | 9 | 0 | 74.5 | 65.1 | 8.9 / 4.47 |
| Concurrent | burningPier | warm2 | 5414 | 16.6 / 17.9 / 18.5 | 9 / 9 | 141 | 9 | 0 | 72.6 | 28.8 | 9.1 / 4.6 |
| Concurrent | burningPier | warm3 | 5411 | 16.6 / 18 / 18.4 | 11 / 10 | 138 | 9 | 0 | 74.7 | 29 | 8.7 / 3.53 |
| Concurrent | oniFight | cold | 521 | 16.6 / 18.1 / 24.7 | 5 / 4 | 378.8 | 0 | 3 | 1473.2 | 378.8 | 6.8 / 4.45 |
| Concurrent | oniFight | warm1 | 5410 | 16.6 / 17.9 / 18.5 | 8 / 7 | 123 | 7 | 0 | 66.6 | 18.1 | 6.3 / 4.87 |
| Concurrent | oniFight | warm2 | 5413 | 16.7 / 17.9 / 18.4 | 8 / 7 | 121.2 | 7 | 0 | 79.7 | 18.2 | 6.2 / 5.6 |
| Concurrent | oniFight | warm3 | 5413 | 16.7 / 17.9 / 18.3 | 8 / 7 | 154.7 | 7 | 0 | 60.5 | 18.1 | 6.3 / 5.22 |
| Separate | arrival | cold | 534 | 16.6 / 18.2 / 19.1 | 2 / 1 | 326.5 | 0 | 0 | 6612.5 | 326.5 | 12.5 / 7.85 |
| Separate | arrival | warm1 | 5378 | 16.6 / 18.3 / 19.3 | 8 / 6 | 273.2 | 1 | 4 | 101.2 | 75.3 | 12.7 / 9.35 |
| Separate | burningPier | cold | 532 | 16.6 / 18.1 / 18.8 | 3 / 2 | 102.2 | 0 | 2 | 3482.4 | 102.2 | 7.4 / 6.34 |
| Separate | burningPier | warm1 | 5416 | 16.6 / 18 / 18.4 | 10 / 9 | 122.8 | 9 | 0 | 75.6 | 20.5 | 6.5 / 7.45 |
| Separate | oniFight | cold | 526 | 16.7 / 17.9 / 18.5 | 5 / 4 | 285.7 | 0 | 3 | 1305.7 | 285.7 | 5.1 / 5.7 |
| Separate | oniFight | warm1 | 5411 | 16.7 / 17.9 / 18.4 | 8 / 7 | 132.9 | 7 | 0 | 93.5 | 18.3 | 5.6 / 6.57 |

The provisional 60 fps target requires p50 ≤ 16.7 ms, p95 ≤ 18 ms, p99 ≤ 25 ms and no unexplained warm gameplay hitch above 50 ms. Treat first-use stalls, repeat loading pauses and playable hitches as separate problems. An interval coincident with a shader link or a phase change alone cannot identify the root cause.

## Death, restart and audio

[Fire, bell and first gate trace](../tmp/release/death/death.json) · [Gate retest](../tmp/release/death-gate/death.json) · [Loss and restart trace](../tmp/release/recovery3/recovery.json)

On the QA extraction, use Standard and Performance at 1080p. Start from isolated migrated checkpoints. At fire, run diagonally forward and left onto the first fire patch and release both keys. At the bell and on wave two, stand still. Wait for actual lethal contact, the death menu and a suspended AudioContext. Wait at least half a second, then click Retry encounter. Measure in-page time from the lethal hit to the menu and from the trusted click to the first resumed world draw returning. Verify full health, retained choices, one campaign retry, restored wave and resumed audio. The evidence contains every damage event and the text actually shown. This is a single observation per scene, separate from the ten restarts and the endurance loops.

| Scene | Lethal contact | Menu ms | Retry to draw ms | HP |
|---|---|---:|---:|---:|
| burningPier | hazard | 0.5 | 101.4 | 100 |
| oniFight | oni wave | 0.1 | 74.8 | 100 |
| gateFight | shade melee | 848.3 | 14.2 | 100 |

The original audio check flagged two wash cues inside one second at the gate. Inspection of port.js showed two distinct sources. The wave setup plays a centered one-shot and Nao emits spatial wash on a separate timer. The gate-only retest records source distance, requires both emitters, checks for repeated cues within a second from the same emitter across restarts and counts exactly one landing per wave entry. The gate row above uses that retest. No game code changed for this distinction.

The WebGL recovery cases performed ten pause-menu restarts at each of the three sites. Median automation request to active-state times were 141 ms at the gate, 125 ms at fire and 109 ms at the bell. AudioBufferSource and oscillator starts and endings were observed. No looping buffer was started. Some finite gate sounds were active when sampled. Audio suspension, resumed output scheduling and repeated surf/boat events are API observations. Audibility, spatial balance and subjective loop quality require listening.

## 30-minute sessions

[Control summary](../tmp/release/soak-bell/result.json) · [QA summary](../tmp/release/soak-fixed/result.json) · [QA samples](../tmp/release/soak-fixed/samples.ndjson) · [Control samples](../tmp/release/soak-bell/samples.ndjson)

Each session kept a single offline tab on oniFight for at least 1,800 wall seconds. Browser and scene launch precede the timer. Use Standard, Balanced, 1280 × 720 output and 1024 × 576 internal with sound enabled. Start from the 01 fixture. Cycle A, D, L, Q, J, K, R and Space on three-second slots with nominal 380 ms holds and 140 ms polling. Click Retry after actual deaths. Independent sessions overlapped. This is a stress comparison with variable contention.

Intervals are sampled at active Arena.tick starts. Some can span a death or menu. The retry figures include Playwright locator, click and readiness polling, excluding time waiting in the death menu. Use the separate death measurements for click-to-draw latency. Continuous raw intervals are in [control](../tmp/release/soak-bell/frames.ndjson.gz) and [QA](../tmp/release/soak-fixed/frames.ndjson.gz). Retry samples are in [control](../tmp/release/soak-bell/retry.ndjson) and [QA](../tmp/release/soak-fixed/retry.ndjson).

| Build | Wall s | Intervals | p50 / p95 / p99 ms | >33 / >50 | Max ms | Retries | Retry p50 / p95 / max ms |
|---|---:|---:|---|---|---:|---:|---|
| Control | 1800.0 | 107,050 | 16.60 / 17.90 / 18.40 | 14 / 8 | 131.80 | 88 | 125.0 / 156.0 / 296.0 |
| QA | 1800.1 | 106,940 | 16.70 / 17.90 / 18.40 | 20 / 9 | 97.40 | 88 | 125.0 / 157.0 / 187.0 |

Ten-second samples include the JS heap and backing storage from CDP, DOM counts, Three.js counters, maximum active effect voices, errors and visibility. The first and final full-minute minima reduce the influence of arbitrary collection timing. No forced collection. The measurements cannot rule out small leaks, driver allocations or long-term drift in other chapters.

| Build | JS heap MiB, first → last | Backing MiB, first → last | Geometry / texture / program ranges | DOM nodes / listeners | Peak voices |
|---|---|---|---|---|---:|
| Control | 15.48 → 10.93 | 9.70 → 5.86 | 34–36 / 11–11 / 12–13 | 388–619 / 149–174 | 3 |
| QA | 9.50 → 9.70 | 9.70 → 5.86 | 34–36 / 11–11 / 12–13 | 388–619 / 150–175 | 3 |
