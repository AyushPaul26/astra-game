# Chapter I camera comparison

Run `python dev/slice/comparison/compare.py` at the game root. It needs the original ZIP, the Stage 01 evidence, Python Playwright with local Chromium, Pillow, FFmpeg and FFprobe. Each run creates a new `tmp/slice-comparison/review-*` folder. Keep it outside the player package. To re-encode existing frames, use `python dev/slice/comparison/compare.py --encode-existing review-i5vtl4fx`, substituting the folder name if needed.

## Read the comparison

Stage 01 is on the **left**. The current game is on the **right**. Both use offline file URLs and empty disposable browser contexts, Standard difficulty, normal camera width, reduced motion off, touch off and sound off. Each half is 1920 × 1080 with its actual HTML HUD, at DPR 1. Stage 01 High retains its 1580 × 889 internal cap. Current Native renders at 1920 × 1080. The player characters use the shipping settings, with development character studies off.

| File prefix | What is held constant |
| --- | --- |
| `pair-world` | Exact Stage 01 eye, target, orientation and lens in world space. The new route goes around the channel. Arun stands outside this old camera's frame. |
| `pair-match` | Exact Stage 01 lens and orientation with the eye and target translated together by the difference in Arun's world position each tick. This is a diagnostic camera only. |
| `pair-current` | Identical input edges, using each game's own shoulder camera. Compare the living combat framing here. |

Each pair has `-lamp.png` and `-gateFight.png` stills from the respective **Continue** checkpoints after 90 ticks without input. Every old camera, lens, target, yaw, pitch and player location is checked against the archived logs where available. The world and translated cameras are compared numerically against the fresh ZIP replay. The original 99-file manifest is checked before launch. No source or actor edits are made.

The two MP4s use one five-second input tape from the gate still. They are silent, with 150 frames at 30 fps, one capture per two 1/60 s simulation ticks. Two independent current runs check that translating the display camera preserves the actors, input angles, HP, kills and chapter phase through all 300 ticks. The game owns hit stop. DOM timers and CSS run in browser time, so use the separate real-time take to judge text duration or frame pacing. These clips do not measure hardware performance or show a human trial.

| Ticks from Continue | Input |
| --- | --- |
| 90–115 | W held |
| 104–115 and 144–155 | Pointer delta −5 then +5 horizontal pixels per tick |
| 124–173 | Q held |
| 174, 203, 232, 261, 310, 339 | J, J, J, K, J, K. Release each on the next tick. |

Each report records the complete tape, hardware renderer, actual pixels, tick-by-tick positions and camera values, game cues and browser errors. `verified.json` records output hashes and decoded frame counts.

## Recorded result

[Final capture](../../../tmp/slice-comparison/review-i5vtl4fx/) · [Checked outputs](../../../tmp/slice-comparison/review-i5vtl4fx/verified.json) · [Shoulder match](../../../tmp/slice-comparison/review-i5vtl4fx/pair-match.mp4) · [Gameplay cameras](../../../tmp/slice-comparison/review-i5vtl4fx/pair-current.mp4)

The sealed control started at `1f04c4f9…`. The current source manifest was `508a1970…`. Both ran on Chromium 158.0.8127.18, ANGLE D3D11, NVIDIA GeForce RTX 3050 A Laptop GPU. All six pages reported zero exceptions, console errors, warnings, failed loads or external requests. Both exports decoded as 3840 × 1080, 150 frames at 30 fps, five seconds without audio. The first media check rejected an extra empty FFprobe side-data field. Re-encoding the same captures passed after limiting the comparison to the required stream properties.

At tick 90 the old eye was (1, 2.6036, 13.1072), target (0.64, 1.54, 7.25), vertical FOV 54°, zoom 1, yaw 0 and input pitch 0.24 radians. The lamp translation was (−6.6, 0.45, 1.25) m and the gate translation was (1, 2.1, −14.95) m. The normal gameplay camera reached zoom 0.82006 during the exchange. Both current camera runs gave identical actor and combat states on all 300 compared ticks. The six JSON camera and state reports also matched the [pre-fix capture](../../../tmp/slice-comparison/review-iy10p7v0/) byte for byte. This short tape never reached a death screen.

The [world-space lamp pair](../../../tmp/slice-comparison/review-i5vtl4fx/pair-world-lamp.png) shows water, a passing hull and the far court filling the old plaza. In the [shoulder pair](../../../tmp/slice-comparison/review-i5vtl4fx/pair-match-lamp.png), the foreground post hides the red gate and the rope rack gives the next turn a landmark. The static view cannot establish whether a newcomer follows it.

The gate plays differently even with the same commands. In 01, guards are already in the lane and Q absorbs most of a blow at tick 169. The current enemies enter in stages. Q has ended by their first close exchange. Two cuts glance off the brace, then health falls from 100 to 87 at tick 260, about 2.83 seconds into the clip. The guidance explains the committed cut. The native camera keeps the runner in frame, but near the lamp the front attacker overlaps Arun and Nao, and Tomoe's roll fills the left foreground. The plain wall and repeated armor shapes still read as provisional. At tick 365 one kill restored four health. Final totals were one kill at 90.14 HP in 01 and one at 91 HP in the current build. No conclusion about balance follows from these two outcomes.
