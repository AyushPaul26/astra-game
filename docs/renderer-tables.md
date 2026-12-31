# Renderer traces

Intervals in ms, nearest rank. The full route includes entry and retry stalls. Each cold sample begins after the first submission. The first load is reported separately. GPU values use only completed elapsed queries.

## Full replay

| Scene and build | Run | Frames | p50 | p95 | p99 | >33.3 | >50 | Max | GPU p50 / p95 | Load ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| [Chapter I · Stage 11 High](../dev/profile/evidence/control-arrival-high-3oceup1j.json) | cold | 531 | 16.6 | 18.2 | 19.2 | 2 | 1 | 241.1 | 6.89 / 9.843 | 15923.5 |
| [Chapter I · Stage 11 High](../dev/profile/evidence/control-arrival-high-3oceup1j.json) | warm1 | 5343 | 16.6 | 18.1 | 19.1 | 12 | 12 | 529.9 | 7.455 / 10.194 | 396.1 |
| [Chapter I · Stage 11 High](../dev/profile/evidence/control-arrival-high-3oceup1j.json) | warm2 | 5375 | 16.6 | 18.3 | 19.1 | 5 | 5 | 417.8 | 8.026 / 10.216 | 290.4 |
| [Chapter I · Stage 11 High](../dev/profile/evidence/control-arrival-high-3oceup1j.json) | warm3 | 5380 | 16.6 | 18.3 | 19.1 | 5 | 5 | 457.1 | 7.788 / 10.024 | 376.8 |
| [Chapter I · Performance](../dev/profile/evidence/tuned-arrival-performance-szbaxy01.json) | cold | 532 | 16.6 | 18.3 | 18.8 | 2 | 1 | 227.9 | 4.036 / 9.189 | 16064.3 |
| [Chapter I · Performance](../dev/profile/evidence/tuned-arrival-performance-szbaxy01.json) | warm1 | 5356 | 16.6 | 18.2 | 19.2 | 11 | 10 | 507.4 | 4.407 / 9.227 | 156 |
| [Chapter I · Performance](../dev/profile/evidence/tuned-arrival-performance-szbaxy01.json) | warm2 | 5396 | 16.6 | 18.2 | 19.0 | 2 | 2 | 232.6 | 4.486 / 8.644 | 148.2 |
| [Chapter I · Performance](../dev/profile/evidence/tuned-arrival-performance-szbaxy01.json) | warm3 | 5399 | 16.6 | 18.0 | 18.7 | 2 | 1 | 284.2 | 4.512 / 8.942 | 90.3 |
| [Burning Pier · Stage 11 High](../dev/profile/evidence/control-burningPier-high-n01l11e_.json) | cold | 496 | 16.6 | 25.1 | 98.9 | 8 | 8 | 657.4 | 8.089 / 19.087 | 14769.9 |
| [Burning Pier · Stage 11 High](../dev/profile/evidence/control-burningPier-high-n01l11e_.json) | warm1 | 5249 | 16.6 | 21.5 | 27.2 | 47 | 39 | 316.8 | 6.998 / 15.519 | 183.8 |
| [Burning Pier · Stage 11 High](../dev/profile/evidence/control-burningPier-high-n01l11e_.json) | warm2 | 5260 | 16.6 | 21.3 | 26.5 | 48 | 40 | 284.2 | 6.883 / 15.855 | 162 |
| [Burning Pier · Stage 11 High](../dev/profile/evidence/control-burningPier-high-n01l11e_.json) | warm3 | 5248 | 16.6 | 21.5 | 27.4 | 47 | 44 | 350.3 | 6.818 / 15.263 | 177.8 |
| [Burning Pier · Performance](../dev/profile/evidence/tuned-burningPier-performance-no9m66u5.json) | cold | 515 | 16.7 | 18 | 38.0 | 6 | 4 | 356.9 | 3.813 / 10.339 | 9201.5 |
| [Burning Pier · Performance](../dev/profile/evidence/tuned-burningPier-performance-no9m66u5.json) | warm1 | 5372 | 16.7 | 18.0 | 18.7 | 12 | 12 | 260.3 | 4.08 / 7.471 | 115 |
| [Burning Pier · Performance](../dev/profile/evidence/tuned-burningPier-performance-no9m66u5.json) | warm2 | 5371 | 16.7 | 18.0 | 18.7 | 13 | 13 | 248.9 | 4.051 / 7.699 | 188.1 |
| [Burning Pier · Performance](../dev/profile/evidence/tuned-burningPier-performance-no9m66u5.json) | warm3 | 5372 | 16.7 | 18.2 | 19.2 | 13 | 12 | 271.1 | 4.093 / 7.607 | 95.2 |
| [Chapter I · Native](../dev/profile/evidence/tuned-arrival-native-7lfh6uby.json) | cold | 528 | 16.6 | 18.2 | 19.8 | 2 | 2 | 423.0 | 8.241 / 9.995 | 17129.7 |
| [Chapter I · Native](../dev/profile/evidence/tuned-arrival-native-7lfh6uby.json) | warm1 | 5360 | 16.7 | 18.2 | 19.2 | 10 | 8 | 523.8 | 8.858 / 9.971 | 159.6 |
| [Chapter I · Native](../dev/profile/evidence/tuned-arrival-native-7lfh6uby.json) | warm2 | 5393 | 16.6 | 18.2 | 18.8 | 2 | 2 | 266.8 | 8.975 / 9.853 | 159.7 |
| [Chapter I · Native](../dev/profile/evidence/tuned-arrival-native-7lfh6uby.json) | warm3 | 5395 | 16.6 | 18.2 | 19.1 | 2 | 2 | 268.7 | 8.929 / 9.988 | 164.3 |
| [Chapter I · Native · primed](../dev/profile/evidence/primed-arrival-native-9jds681m.json) | cold | 536 | 16.6 | 17.8 | 18.3 | 1 | 1 | 74.1 | 4.897 / 9.739 | 6905.4 |
| [Chapter I · Native · primed](../dev/profile/evidence/primed-arrival-native-9jds681m.json) | warm1 | 5391 | 16.6 | 17.9 | 18.4 | 6 | 3 | 167.7 | 8.017 / 9.971 | 107.6 |
| [Chapter I · Native · primed](../dev/profile/evidence/primed-arrival-native-9jds681m.json) | warm2 | 5400 | 16.6 | 17.9 | 18.4 | 1 | 1 | 133.9 | 8.248 / 9.983 | 101 |
| [Chapter I · Native · primed](../dev/profile/evidence/primed-arrival-native-9jds681m.json) | warm3 | 5400 | 16.6 | 17.9 | 18.3 | 2 | 1 | 149.9 | 8.141 / 9.994 | 86.7 |

## First 90 wall seconds

| Scene and build | Run | Frames | p50 | p95 | p99 | >33.3 | >50 | Max | GPU p50 / p95 | Load ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| [Chapter I · Stage 11 High](../dev/profile/evidence/control-arrival-high-3oceup1j.json) | warm1 | 5274 | 16.6 | 18.1 | 19.1 | 12 | 12 | 529.9 | 7.436 / 10.194 | 396.1 |
| [Chapter I · Stage 11 High](../dev/profile/evidence/control-arrival-high-3oceup1j.json) | warm2 | 5338 | 16.6 | 18.3 | 19.1 | 5 | 5 | 417.8 | 8.017 / 10.233 | 290.4 |
| [Chapter I · Stage 11 High](../dev/profile/evidence/control-arrival-high-3oceup1j.json) | warm3 | 5341 | 16.6 | 18.3 | 19.1 | 5 | 5 | 457.1 | 7.798 / 10.024 | 376.8 |
| [Chapter I · Performance](../dev/profile/evidence/tuned-arrival-performance-szbaxy01.json) | warm1 | 5305 | 16.6 | 18.2 | 19.2 | 11 | 10 | 507.4 | 4.412 / 9.24 | 156 |
| [Chapter I · Performance](../dev/profile/evidence/tuned-arrival-performance-szbaxy01.json) | warm2 | 5381 | 16.6 | 18.2 | 19.0 | 2 | 2 | 232.6 | 4.486 / 8.644 | 148.2 |
| [Chapter I · Performance](../dev/profile/evidence/tuned-arrival-performance-szbaxy01.json) | warm3 | 5384 | 16.6 | 18.0 | 18.7 | 2 | 1 | 284.2 | 4.513 / 8.942 | 90.3 |
| [Burning Pier · Stage 11 High](../dev/profile/evidence/control-burningPier-high-n01l11e_.json) | warm1 | 5089 | 16.6 | 21.5 | 29.7 | 47 | 39 | 316.8 | 7.007 / 15.587 | 183.8 |
| [Burning Pier · Stage 11 High](../dev/profile/evidence/control-burningPier-high-n01l11e_.json) | warm2 | 5136 | 16.6 | 21.3 | 26.7 | 48 | 40 | 284.2 | 6.894 / 15.912 | 162 |
| [Burning Pier · Stage 11 High](../dev/profile/evidence/control-burningPier-high-n01l11e_.json) | warm3 | 5099 | 16.6 | 21.4 | 27.5 | 46 | 44 | 350.3 | 6.816 / 15.263 | 177.8 |
| [Burning Pier · Performance](../dev/profile/evidence/tuned-burningPier-performance-no9m66u5.json) | warm1 | 5311 | 16.7 | 18.0 | 18.7 | 12 | 12 | 260.3 | 4.086 / 7.476 | 115 |
| [Burning Pier · Performance](../dev/profile/evidence/tuned-burningPier-performance-no9m66u5.json) | warm2 | 5286 | 16.7 | 18.0 | 18.7 | 13 | 13 | 248.9 | 4.038 / 7.7 | 188.1 |
| [Burning Pier · Performance](../dev/profile/evidence/tuned-burningPier-performance-no9m66u5.json) | warm3 | 5292 | 16.7 | 18.2 | 19.3 | 13 | 12 | 271.1 | 4.091 / 7.619 | 95.2 |
| [Chapter I · Native](../dev/profile/evidence/tuned-arrival-native-7lfh6uby.json) | warm1 | 5311 | 16.7 | 18.2 | 19.2 | 10 | 8 | 523.8 | 8.858 / 9.981 | 159.6 |
| [Chapter I · Native](../dev/profile/evidence/tuned-arrival-native-7lfh6uby.json) | warm2 | 5380 | 16.6 | 18.2 | 18.8 | 2 | 2 | 266.8 | 8.974 / 9.859 | 159.7 |
| [Chapter I · Native](../dev/profile/evidence/tuned-arrival-native-7lfh6uby.json) | warm3 | 5376 | 16.6 | 18.2 | 19.1 | 2 | 2 | 268.7 | 8.931 / 9.988 | 164.3 |
| [Chapter I · Native · primed](../dev/profile/evidence/primed-arrival-native-9jds681m.json) | warm1 | 5383 | 16.6 | 17.9 | 18.4 | 6 | 3 | 167.7 | 8.015 / 9.971 | 107.6 |
| [Chapter I · Native · primed](../dev/profile/evidence/primed-arrival-native-9jds681m.json) | warm2 | 5394 | 16.6 | 17.9 | 18.4 | 1 | 1 | 133.9 | 8.247 / 9.983 | 101 |
| [Chapter I · Native · primed](../dev/profile/evidence/primed-arrival-native-9jds681m.json) | warm3 | 5393 | 16.6 | 17.9 | 18.3 | 2 | 1 | 149.9 | 8.14 / 9.994 | 86.7 |

## Gameplay sensitivity check

| Scene and build | Run | Frames | p50 | p95 | p99 | >33.3 | >50 | Max | GPU p50 / p95 | Load ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| [Chapter I · Stage 11 High](../dev/profile/evidence/control-arrival-high-3oceup1j.json) | cold | 530 | 16.6 | 18.2 | 19.1 | 1 | 0 | 43.3 | 6.888 / 9.824 | 15923.5 |
| [Chapter I · Stage 11 High](../dev/profile/evidence/control-arrival-high-3oceup1j.json) | warm1 | 5340 | 16.6 | 18.1 | 19.0 | 9 | 9 | 529.9 | 7.454 / 10.193 | 396.1 |
| [Chapter I · Stage 11 High](../dev/profile/evidence/control-arrival-high-3oceup1j.json) | warm2 | 5372 | 16.6 | 18.3 | 19.0 | 2 | 2 | 160.3 | 8.024 / 10.215 | 290.4 |
| [Chapter I · Stage 11 High](../dev/profile/evidence/control-arrival-high-3oceup1j.json) | warm3 | 5377 | 16.6 | 18.3 | 19.0 | 2 | 2 | 183.0 | 7.788 / 10.024 | 376.8 |
| [Chapter I · Performance](../dev/profile/evidence/tuned-arrival-performance-szbaxy01.json) | cold | 531 | 16.6 | 18.3 | 18.7 | 1 | 0 | 34.4 | 4.036 / 9.145 | 16064.3 |
| [Chapter I · Performance](../dev/profile/evidence/tuned-arrival-performance-szbaxy01.json) | warm1 | 5353 | 16.6 | 18.2 | 19.2 | 8 | 7 | 507.4 | 4.407 / 9.219 | 156 |
| [Chapter I · Performance](../dev/profile/evidence/tuned-arrival-performance-szbaxy01.json) | warm2 | 5393 | 16.6 | 18.2 | 19.0 | 0 | 0 | 24.6 | 4.486 / 8.638 | 148.2 |
| [Chapter I · Performance](../dev/profile/evidence/tuned-arrival-performance-szbaxy01.json) | warm3 | 5396 | 16.6 | 18.0 | 18.7 | 0 | 0 | 26.0 | 4.512 / 8.935 | 90.3 |
| [Burning Pier · Stage 11 High](../dev/profile/evidence/control-burningPier-high-n01l11e_.json) | cold | 495 | 16.6 | 25 | 91.2 | 7 | 7 | 657.4 | 8.089 / 19.071 | 14769.9 |
| [Burning Pier · Stage 11 High](../dev/profile/evidence/control-burningPier-high-n01l11e_.json) | warm1 | 5230 | 16.6 | 21.4 | 25.7 | 31 | 25 | 300.3 | 6.997 / 15.49 | 183.8 |
| [Burning Pier · Stage 11 High](../dev/profile/evidence/control-burningPier-high-n01l11e_.json) | warm2 | 5241 | 16.6 | 21.2 | 24.4 | 32 | 24 | 155.6 | 6.88 / 15.819 | 162 |
| [Burning Pier · Stage 11 High](../dev/profile/evidence/control-burningPier-high-n01l11e_.json) | warm3 | 5229 | 16.6 | 21.3 | 25.2 | 31 | 28 | 188.2 | 6.818 / 15.244 | 177.8 |
| [Burning Pier · Performance](../dev/profile/evidence/tuned-burningPier-performance-no9m66u5.json) | cold | 514 | 16.7 | 18.0 | 29.5 | 5 | 4 | 356.9 | 3.801 / 10.158 | 9201.5 |
| [Burning Pier · Performance](../dev/profile/evidence/tuned-burningPier-performance-no9m66u5.json) | warm1 | 5353 | 16.6 | 17.9 | 18.6 | 0 | 0 | 24.0 | 4.079 / 7.455 | 115 |
| [Burning Pier · Performance](../dev/profile/evidence/tuned-burningPier-performance-no9m66u5.json) | warm2 | 5352 | 16.7 | 18.0 | 18.6 | 0 | 0 | 33.3 | 4.047 / 7.694 | 188.1 |
| [Burning Pier · Performance](../dev/profile/evidence/tuned-burningPier-performance-no9m66u5.json) | warm3 | 5353 | 16.7 | 18.2 | 19.1 | 1 | 0 | 33.7 | 4.092 / 7.604 | 95.2 |
| [Chapter I · Native](../dev/profile/evidence/tuned-arrival-native-7lfh6uby.json) | cold | 527 | 16.6 | 18.2 | 19.7 | 1 | 1 | 262.8 | 8.237 / 9.992 | 17129.7 |
| [Chapter I · Native](../dev/profile/evidence/tuned-arrival-native-7lfh6uby.json) | warm1 | 5357 | 16.7 | 18.2 | 19.2 | 7 | 6 | 523.8 | 8.858 / 9.97 | 159.6 |
| [Chapter I · Native](../dev/profile/evidence/tuned-arrival-native-7lfh6uby.json) | warm2 | 5390 | 16.6 | 18.2 | 18.8 | 0 | 0 | 26.3 | 8.975 / 9.853 | 159.7 |
| [Chapter I · Native](../dev/profile/evidence/tuned-arrival-native-7lfh6uby.json) | warm3 | 5392 | 16.6 | 18.2 | 19.1 | 1 | 1 | 170.3 | 8.929 / 9.984 | 164.3 |
| [Chapter I · Native · primed](../dev/profile/evidence/primed-arrival-native-9jds681m.json) | cold | 535 | 16.6 | 17.7 | 18.2 | 0 | 0 | 18.8 | 4.897 / 9.729 | 6905.4 |
| [Chapter I · Native · primed](../dev/profile/evidence/primed-arrival-native-9jds681m.json) | warm1 | 5388 | 16.6 | 17.9 | 18.4 | 5 | 2 | 66.1 | 8.017 / 9.97 | 107.6 |
| [Chapter I · Native · primed](../dev/profile/evidence/primed-arrival-native-9jds681m.json) | warm2 | 5397 | 16.6 | 17.9 | 18.4 | 0 | 0 | 19.5 | 8.248 / 9.983 | 101 |
| [Chapter I · Native · primed](../dev/profile/evidence/primed-arrival-native-9jds681m.json) | warm3 | 5397 | 16.6 | 17.9 | 18.3 | 1 | 0 | 39.0 | 8.14 / 9.991 | 86.7 |

## Submission totals and CPU timings

Each pass cell gives pass count, draw calls in total and p95 CPU submission time when active. Frame timing excludes the entry render, which is accounted for in its own column. Full details and all stalls above 50 ms are in the linked data.

| Scene and build | Run | Main | Shadow | Reflection | Entry draws | Simulation p95 | Pose p95 | UI p95 | Retry loads p50 / max |
|---|---|---|---|---|---:|---:|---:|---:|---|
| Chapter I · Stage 11 High | cold | 531 / 125100 / 9.6 | 531 / 92925 / 2.9 | 177 / 1416 / 0.5 | 419 | 1.2 | 0.2 | 0.3 | — |
| Chapter I · Stage 11 High | warm1 | 5343 / 951833 / 8.8 | 5343 / 1083079 / 3.5 | 600 / 3462 / 0.4 | 818 | 2 | 0.6 | 0.3 | 358.7 / 358.7 |
| Chapter I · Stage 11 High | warm2 | 5375 / 960145 / 8.9 | 5375 / 1089686 / 3.6 | 667 / 3549 / 0.4 | 824 | 1.9 | 0.6 | 0.3 | 378.9 / 378.9 |
| Chapter I · Stage 11 High | warm3 | 5380 / 951923 / 9.3 | 5380 / 1090681 / 3.6 | 440 / 2688 / 0.5 | 820 | 1.9 | 0.6 | 0.3 | 424.9 / 424.9 |
| Chapter I · Performance | cold | 532 / 125337 / 9.3 | 266 / 46550 / 2.8 | off | 411 | 1.3 | 0.3 | 0.3 | — |
| Chapter I · Performance | warm1 | 5356 / 954035 / 8.6 | 2678 / 542865 / 3.3 | off | 635 | 1.8 | 0.5 | 0.3 | 282 / 282 |
| Chapter I · Performance | warm2 | 5396 / 963764 / 8.4 | 2698 / 547097 / 3.3 | off | 641 | 1.7 | 0.5 | 0.3 | 214.4 / 214.4 |
| Chapter I · Performance | warm3 | 5399 / 955166 / 8.6 | 2699 / 547183 / 3.3 | off | 637 | 1.8 | 0.6 | 0.3 | 266.1 / 266.1 |
| Burning Pier · Stage 11 High | cold | 496 / 72958 / 9 | 496 / 51929 / 2.7 | 165 / 23187 / 10.4 | 434 | 3.5 | 0.6 | 0.4 | — |
| Burning Pier · Stage 11 High | warm1 | 5249 / 762501 / 7.7 | 5249 / 549845 / 2.3 | 1748 / 242248 / 8.9 | 3565 | 2.4 | 0.4 | 0.3 | 229.6 / 300.4 |
| Burning Pier · Stage 11 High | warm2 | 5260 / 763481 / 7.5 | 5260 / 550839 / 2.3 | 1753 / 242736 / 8.8 | 3410 | 2.4 | 0.4 | 0.3 | 173.4 / 255.6 |
| Burning Pier · Stage 11 High | warm3 | 5248 / 761312 / 7.7 | 5248 / 549646 / 2.3 | 1748 / 241863 / 8.9 | 3410 | 2.4 | 0.4 | 0.3 | 167.7 / 332.9 |
| Burning Pier · Performance | cold | 515 / 76180 / 7.9 | 257 / 27039 / 2.8 | off | 278 | 2.5 | 0.6 | 0.3 | — |
| Burning Pier · Performance | warm1 | 5372 / 777155 / 6.5 | 2686 / 281960 / 2.2 | off | 2250 | 2 | 0.4 | 0.3 | 99.8 / 190.4 |
| Burning Pier · Performance | warm2 | 5371 / 776490 / 6.7 | 2686 / 281849 / 2.3 | off | 2250 | 2.1 | 0.4 | 0.3 | 105.2 / 220.7 |
| Burning Pier · Performance | warm3 | 5372 / 777016 / 6.7 | 2688 / 282146 / 2.2 | off | 2038 | 2.1 | 0.4 | 0.3 | 106 / 201.4 |
| Chapter I · Native | cold | 528 / 124393 / 9.6 | 528 / 92400 / 3.1 | 176 / 1408 / 0.6 | 419 | 1.4 | 0.2 | 0.3 | — |
| Chapter I · Native | warm1 | 5360 / 954692 / 8.5 | 5360 / 1086716 / 3.2 | 603 / 3468 / 0.4 | 818 | 2 | 0.6 | 0.3 | 257.3 / 257.3 |
| Chapter I · Native | warm2 | 5393 / 963108 / 8.5 | 5393 / 1093520 / 3.2 | 670 / 3554 / 0.4 | 824 | 1.8 | 0.6 | 0.3 | 201.8 / 201.8 |
| Chapter I · Native | warm3 | 5395 / 954170 / 7.9 | 5395 / 1093950 / 2.9 | 439 / 2682 / 0.4 | 820 | 1.7 | 0.5 | 0.3 | 247.3 / 247.3 |
| Chapter I · Native · primed | cold | 536 / 126280 / 7.7 | 536 / 93800 / 2.6 | 178 / 1424 / 0.4 | 420 | 0.9 | 0.2 | 0.2 | — |
| Chapter I · Native · primed | warm1 | 5391 / 960718 / 7 | 5391 / 1093074 / 2.6 | 607 / 3496 / 0.4 | 818 | 1.5 | 0.5 | 0.3 | 140.7 / 140.7 |
| Chapter I · Native · primed | warm2 | 5400 / 964638 / 7.1 | 5400 / 1094865 / 2.7 | 670 / 3568 / 0.5 | 824 | 1.4 | 0.4 | 0.2 | 118.7 / 118.7 |
| Chapter I · Native · primed | warm3 | 5400 / 955256 / 6.9 | 5400 / 1094865 / 2.7 | 441 / 2696 / 0.4 | 820 | 1.4 | 0.4 | 0.2 | 132.6 / 132.6 |
