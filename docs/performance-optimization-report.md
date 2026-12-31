# ASTRA • Performance investigation and optimization

**Stage 19A · Hardware evidence, private beta.** Warm intervals over 50 ms fell from **22 to 0**. The slowest measured warm interval changed from 273.2 to 41.6 ms. These results cover 17 restarts per build. 2 of 3 final runs met all timing thresholds, including zero gaps over 50 ms (Pier, Bell).

Use the [timing ledger](beta/timing.csv), [long intervals](beta/hitches.csv), [load events](beta/loads.csv) and [component samples](beta/components.csv) to trace every result back to its source. All latency and percentile values below are milliseconds. The build in the 19A rows is `d9162a4dca5f76036a69be119e118ccf53a011e5d1d0632f19147177c145dfdd`.

## Warm comparison

| Scene | Build | p50 | p95 | p99 | >33.3 | >50 | Worst | Longest restart ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Gate | 19 | 16.6 | 18.3 | 19.3 | 8 | 6 | 273.2 | 249.5 |
| Gate | 19A | 16.7 | 18 | 18.3 | 2 | 0 | 41.6 | 29.2 |
| Pier | 19 | 16.6 | 18 | 18.4 | 10 | 9 | 122.8 | 114.8 |
| Pier | 19A | 16.7 | 17.8 | 18.3 | 7 | 0 | 34.2 | 18.5 |
| Bell | 19 | 16.7 | 17.9 | 18.4 | 8 | 7 | 132.9 | 128 |
| Bell | 19A | 16.7 | 17.9 | 18.4 | 3 | 0 | 34.7 | 21.1 |

The gate's 18.0 p95 missed the strict **below 18 ms** target. The pier and bell passed. All three met the median goal near 16.67 ms and p99 below 25 ms. All restarts remain in the interval counts. These samples cannot establish a sustained 60 fps guarantee.

## Where the stalls came from

**Lamp and attack feedback.** The original [Stage 19 sample](../tmp/release/solo/pacing.json) at step 1500 measured 231.8 between frames. Its game thread spent 8.5 inside the measured tick. The WebGL query reported 12.04. Neither shader compilation nor a program link occurred there. The old sample had no matching browser event trace, so the exact missing time cannot be assigned retrospectively.

I reproduced the problem on the untouched extraction before changing the runtime. [Chromium trace summary](../tmp/beta/trace0/warm-summary.json) and [compressed events](../tmp/beta/trace0/warm-trace.json.gz) correlate game marks and graphics work. Elapsed GPU-process task duration can include waits, scheduling and unrelated compositor work. It does not measure GPU execution time.

| Step | Interval | Game CPU / WebGL GPU | Concurrent browser work |
|---|---|---|---|
| 1495 | 66.2 | 7.0 / 4.3 | GPU scheduler task 46.6, raster flush about 18 |
| 2734 | 150.6 | 10.6 / 2.9 | GPU scheduler task 153.2 elapsed, 1.27 thread CPU |
| 3972 | 132.3 | 12.5 / 4.8 | Raster worker 107, raster flush 106, overlapping Dawn worker 97 |
| 4899 | 238.4 | 11.1 / 9.5 | Restart crossed a timer callback of 170 including shader and program status waits |

The strongest explanation for the stalls during uninterrupted play is first-use HUD raster work and GPU-process contention. The [CSS-only isolation run](../tmp/beta/raster/runs/pacing.json) changed the HUD gradient, shadows, reticle filter and dialog blur on a private duplicate of the original build. In the 5,400-step repeat, p95 was 17.9, p99 was 18.3, and the one gap above 50 occurred on Restart at 115.9. This isolates the group of paint effects. It does not identify a single browser driver operation as the cause of the historic 231.8. The test copy inherited the source receipt, so its identity includes [the explicit CSS patch](../dev/beta/ab.py).

**Restart.** Three.js r128 released the old actor materials before the equivalent replacements had drawn, dropping their cached programs. The prior gate restart linked three programs and compiled six shaders. CPU status waits in the trace included 62 in GetShaderiv and 29 in GetProgramiv. The previous transition also imposed a 35 ms timer. New code retains only the retiring dynamic materials through one replacement render, protects materials still in the scene and releases the rest. The loading veil gets a paint opportunity without the extra fixed delay. Compare the entry and restart rows in [loads.csv](beta/loads.csv).

**Pier and bell.** The [intermediate build](../tmp/beta/measured/pacing.json) still had 291.9 at the pier on cold step 26, one link with two shader compilations. Bell step 216 took 164.6 on a similar link. Seven more first-arrow links occurred during warm retries. The [draw-level probe](../dev/beta/materials.py) identified the [double-sided Lambert canopy](../tmp/beta/draws/burningPier.json) and [vertex-coloured arrow shaft](../tmp/beta/draws/oniFight.json). The load draw now submits one normally culled canopy, restores culling immediately and retains the invisible shaft variant for the bell, as the gate already did. The [pier](../tmp/beta/readyDraws/burningPier.json) and [bell](../tmp/beta/readyDraws/oniFight.json) 350-step retests registered no new links after load. Preparation moves work to entry, so entry latency must be judged separately.

## Cold starts and residual gaps

| Scene | Build | p50 | p95 | p99 | >33.3 | >50 | Worst | Entry ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Gate | 19 | 16.6 | 18.2 | 19.1 | 2 | 1 | 326.5 | 6612.5 |
| Gate | 19A | 16.7 | 18.1 | 18.5 | 1 | 1 | 149.8 | 4785.9 |
| Pier | 19 | 16.6 | 18.1 | 18.8 | 3 | 2 | 102.2 | 3482.4 |
| Pier | 19A | 16.7 | 18 | 18.3 | 1 | 1 | 120.5 | 2886.9 |
| Bell | 19 | 16.7 | 17.9 | 18.5 | 5 | 4 | 285.7 | 1305.7 |
| Bell | 19A | 16.6 | 17.9 | 18.6 | 2 | 1 | 160.5 | 1603.5 |

| Scene | Entry including load | Arena.enter | Load links | Subsequent links |
| --- | --- | --- | --- | --- |
| Gate | 4785.9 | 4509.4 | 34 | 0 |
| Pier | 2886.9 | 2593.8 | 19 | 0 |
| Bell | 1603.5 | 1333.5 | 13 | 0 |

Entry is the measured time from the harness start action through arena construction and the first submitted draw. It excludes browser startup, full page delivery and physical presentation. A cold run uses a new browser process and a fresh context. Driver and OS caches were left intact. The [instrumented control launch](../tmp/beta/trace0/cold-summary.json) recorded a 5,662 ms timer callback, 34 program links and about 4,965 ms cumulative GetProgramiv waits across 1,089 calls. Those waits include driver and queue activity. The measured scene construction peak was 189.9 ms. Compiling synchronously at startup is still a visible limitation of this build. A loading indicator explains that wait. Its animation may pause on a busy main thread.

Final intervals over 50 ms are shown without subtracting load, restart or first-use work. Timing categories locate the event relative to the first draw and a restart. They do not prove causation. A gap labelled “other” remains unresolved unless supported by an independent trace.

| Scene | Run | Step | Timing category | Gap | CPU | GPU | Links |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Gate | cold | 0 | entry | 149.8 | 43.2 | 26.98 | 0 |
| Pier | cold | 0 | entry | 120.5 | 17.2 | 5.28 | 0 |
| Bell | cold | 0 | entry | 160.5 | 18.2 | 2.56 | 0 |

All three remaining long intervals were at the first frame of a cold start. The worst cold interval at the pier increased from 102.2 to 120.5 ms and bell entry took about 298 ms longer. No new links appeared in these frames. Their full delay remains unresolved. Treat this as a startup issue in the next trace.

## CPU, GPU and auxiliary work

| Scene | Build | CPU p95 | Sim p95 | Submit p95 | GPU p95 | Main | Shadow | Reflection | Links |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Gate | 19 | 12.7 | 1.9 | 10.7 | 9.35 | 5376 | 2688 | 0 | 7 |
| Gate | 19A | 8.7 | 1.6 | 7.2 | 8.11 | 5401 | 2701 | 0 | 0 |
| Pier | 19 | 6.5 | 1.5 | 4.5 | 7.45 | 5408 | 2704 | 0 | 20 |
| Pier | 19A | 6.5 | 1.4 | 4.8 | 8.6 | 5410 | 2705 | 0 | 0 |
| Bell | 19 | 5.6 | 0.6 | 4.7 | 6.57 | 5407 | 2704 | 0 | 23 |
| Bell | 19A | 5 | 0.6 | 4.2 | 7.12 | 5408 | 2704 | 0 | 0 |

CPU covers the observed tick. Simulation and submission are nested measurements. GPU is the elapsed WebGL draw query. These numbers overlap. Pass counts include entry draws before the normal renderer statistics reset. Warm links dropped from 50 across the control runs to zero. GPU p95 improved at the gate and increased at the pier and bell. The Low profile keeps the pre-existing alternate-frame shadow schedule and disables water reflection by the explicitly selected preset. The interface remains native.

| Scene | Valid GPU queries | Invalid / pending | Median main calls | Median triangles | p95 by frame mod 3 | Dropped sim time (s) |
| --- | --- | --- | --- | --- | --- | --- |
| Gate | 5399 | 0 / 0 | 166 | 333461 | 18/18/17.9 | 0 |
| Pier | 5400 | 0 / 0 | 136.0 | 172634.0 | 18/17.7/17.8 | 0 |
| Bell | 5400 | 0 / 0 | 87.0 | 109142.0 | 17.9/18/17.9 | 0 |

**Additional measurements.** These diagnostic runs have extra instrumentation and are excluded from the warm comparison.

- The [control cost ledger](../tmp/beta/trace0/warm-diag.json) accumulated cold and warm samples. Per call, enemy updates averaged 0.109 across 10,400 calls with a 12.1 maximum. Terrain movement averaged 0.017 across 16,803 calls and peaked at 1.0. Support peaked at 0.6 and swept movement at 0.5. Effects updates averaged 0.008 across 5,940 calls. HUD JavaScript averaged 0.135 and peaked at 2.1. The browser can still rasterize expensive layers after JavaScript returns.
- A separate [High preset diagnostic](../tmp/beta/passes/pass.json) used 1,920 × 1,080 internal pixels, 480 simulation steps and the same arrival input for each water setting. Off submitted zero reflection passes. Local submitted 160 passes, 8 calls and 1,968 triangles per pass. Mirror submitted 156 passes, 32 calls and 6,784 triangles per pass. CPU reflection submission p95 for active passes was 0.3 local and 2.8 mirrored. Actor controller and interpolation samples each reached about 0.2 p95. These short captures ran during functional testing. Counts describe actual work. Timings are diagnostic only.
- The 24 embedded surface images completed assignment-to-load in 59.5–63.4 on the original trace. A vista callback arrived at 5,632.1 while the main thread had been blocked. Explicit `decode()` completion across the three High probes ranged from about 105 to 388 for the surface set. The measurements include asynchronous scheduling. Decoder-only CPU and individual texture GPU times are unknown.
- The original traced warm run sampled about 45.8–77.9 MB of JavaScript heap at roughly 60-frame intervals. The tracing window recorded 48 minor and 10 major GC events, with maxima 12.9 and 50.7. The largest events do not account for the traced non-restart cluster. Lifetime instrumentation saw 2,008 disposal calls, 29.9 cumulative, 0.6 maximum. A bounded pool recycles up to 96 burst particles. Renderer counts were checked again on [retries](../tmp/beta/checksB/graphics/recovery.json) and [Ultra](../tmp/beta/ultra/ultra.json). Exact allocation rate and process-specific VRAM remain unknown.

## Method and decisions

[Windows inventory](../tmp/release/patch3/machine.json) records the i5-13450HX, 10 cores, 16 threads, 24,866,680 KiB visible memory, Windows 11 build 26300. The actual [before](../tmp/release/solo/pacing.json) and [after](../tmp/beta/actual/pacing.json) contexts reported NVIDIA GeForce RTX 3050 A Laptop GPU, ANGLE D3D11, driver 617.71 and 4,094 MiB VRAM. AC power, Balanced plan, device utilization, temperature and power-state snapshots are recorded per run. The Intel display was enumerated as 1080p at 144 Hz, the NVIDIA display as 1366 × 768 at 59 Hz. Headless Chromium 158 does not establish the physical scanout path, monitor cadence, input-to-photon time or speaker output.

Both measurements use 1,920 × 1,080 output, DPR 1, **1,152 × 648 internal**, native UI, 512 shadows, hardware antialiasing, full textures and foliage. Standard difficulty, sound enabled, unchanged 60 Hz simulation. The beta renames Performance to Low without changing the stored ID. No automatic resolution changes, hidden render cap, equipment cuts, new driver settings or downsampling of the reference were used. [Matched 720p control](../tmp/beta/checks/before/low.png) and [beta view](../tmp/beta/checksB/after/low.png) had a pixel difference confined to the health bar rectangle, x 35–233 and y 26–57. [Ultra](../tmp/beta/checksB/after/ultra.png) is a separate visual review.

The retained [Stage 19 harness](../dev/release/pacing.py) runs local extractions and prepared isolated checkpoints. Each scene has 540 cold steps then 5,400 warm steps. The gate visits both waves, the two knocks, orbit and one restart. The fire route retries nine times, the bell seven times. Input tapes feed the existing arena controls. The browser supplies real animation frames. Nearest-rank percentiles use measured intervals between consecutive tick entries. GPU samples require valid `EXT_disjoint_timer_query_webgl2` results. Missing measurements are never treated as zero. Main, shadow and reflection counts include the initial draw. Per-scene load and retry latencies are separate from normal tick durations. This method is independent of the stepped campaign tests.

The data favored retaining the existing geometry batches, culling, collision queries, local skiff reflections and bounded fixed-step loop. Resolution scaling is explicit. Low keeps the original fidelity. Compact textures, sparser foliage and fewer particles are opt-in. There is no evidence here to justify a new asset format, wholesale LOD changes, engine migration or automatic resolution pumping. Next investigate the first-load program waits on the target's visible desktop and repeat from a deployed origin before making a production claim.
