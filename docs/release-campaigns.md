# ASTRA · campaign QA

## Scope and reproducibility

This is the clean-install keyboard and mouse campaign test. The browser process uses a new, offline, nonpersistent context per route. The manifest is verified before play. All runs enter through the title on a blank profile, set difficulty, graphics and sound through the settings menu, then press Play. The runner never seeds a checkpoint, edits actor positions or HP, injects an objective result or invokes story advancement directly. A fresh context means a fresh save. The same browser process can keep shader and disk caches warm.

`campaign.js` in the development folder reads actor positions, attack timing and objective state to choose moves. Playwright sends keyboard, right-drag mouse and menu events through the browser. The script holds the normal arena clock between actions and calls the original Arena tick at 1/60 s under test control. It requests selected WebGL renders. Animated story scenes still use the browser frame loop. This is **scripted browser automation**. The trace records requested keys and right drags by simulation tick, menu selections and checkpoint changes. Timing and human difficulty need separate tests.

The separate verifier compares all observed save IDs with a hand-listed sequence independent of the story graph, including the five in-world Chapter I checkpoints and three meal matches in the kitchen. It also checks story flags, legal choices, restored inventory, event counts, combat totals, credits and a final page reload. The save after credits must match the complete record loaded at the title. The separate graph, version upgrade, real-time soak and device results belong to the release report.

From the repository root, with Python Playwright and a local Chromium installation, run

```powershell
python -Bu dev/release/campaigns.py tmp/release/patch3/game
python -Bu dev/release/campaign_report.py tmp/release/campaign-aqvn5gav
python -Bu dev/release/campaign_cross.py tmp/release/patch3/game tmp/release/campaign-aqvn5gav
python -Bu dev/release/campaign_form_check.py
```

For a rerun, use the fresh folder printed by the first command in the second and third commands. The game argument must point at the installation beside its `install.json`. To rebuild the test candidate locally, follow the release log and give the candidate script a new folder. The helpers write only local evidence under `tmp/release`. These scripts do not package the driver, traces or captures with the game.

## Observed fresh profiles · PASS for scripted routes

Build `Astra-QA-19.zip`, SHA-256 `3cfb84e1c5b77545094cc1dc442a3be234337b7bca9bd4ccdbb6066d7f3b26d1`. Headless Chromium 158.0.8127.18, 1280 × 720 output, no network. The selected graphics preset is recorded. The device is the automated desktop keyboard and mouse in all cases. This table does not measure hardware performance. Other device and upgrade checks have separate reports.

- [Verified totals](../tmp/release/campaign-aqvn5gav/verification.json), [all 18 runs](../tmp/release/campaign-aqvn5gav/routes.csv), [126 chapter rows](../tmp/release/campaign-aqvn5gav/chapters.csv) and [raw index](../tmp/release/campaign-aqvn5gav/results.json). Each run name below also identifies its JSON input and result trace and JPG credits capture in the same directory.
- Every legal route reached credits on both Story and Standard. All 50 original IDs occurred in the required order across routes. 2 Shared, 8 Keeper and 8 Silence runs survived a full post-credits page reload. Shared was unavailable in all 12 runs missing either prerequisite and available in all 6 runs with both. No unexpected sequence break, death, retry, page error, warning or HTTP(S) request was logged. The verifier checked final inventory, retained choices and exact combat totals.
- The first nine runs advanced each scene line with Continue. The other nine used the visible Skip scene button on earlier scenes. All ending lines were advanced individually. Total scene skips 162. There were 3051 key-down events and 5166 pointer moves. The browser marked the observed events trusted. The operator was software. 12 muted runs and 6 with sound enabled finished. No listening claim is implied by the audio setting.
- In each run the route included both waves at the red post and an answered scrape. Story used the assisted sleeve shot. Standard used right-drag aiming and L with the default aim support. The driver used the same witness order, the parry-focused Tomoe win, three separate slam windows and lamp guard in each run. No claim is made about alternate tactics or the comprehensibility of these encounters. The branches tested the existing Chapter II dock encounters. Mounted skiff chase work remained absent from this build.
- Simulation seconds are the sum of playable encounter ticks divided by 60. They exclude dialogue menus and do not subtract brief hit stop. Automation seconds are host time from loading the page to the credits check, including menu time. Fast-forwarded scene reading and selected drawing mean neither timing estimates a person's play length. Run names specify difficulty, rescue and testimony bits in that order, then the ending. A 1 means crews or public testimony.

| Run | Preset | Sound | Simulation s | Automation s | Skips | Retries | Shared |
|---|---|---|---:|---:|---:|---:|---|
| standard-11-shared | balanced | Off | 199.05 | 30.063 | 0 | 0 | Available |
| story-00-silence | performance | On | 185.383 | 15.594 | 0 | 0 | Locked |
| standard-01-keeper | native | Off | 193.45 | 19.937 | 0 | 0 | Locked |
| story-10-silence | auto | Off | 191.317 | 13.797 | 0 | 0 | Locked |
| standard-11-keeper | balanced | On | 199.05 | 14.828 | 0 | 0 | Available |
| story-00-keeper | performance | Off | 185.383 | 15.281 | 0 | 0 | Locked |
| standard-01-silence | native | Off | 193.45 | 16.391 | 0 | 0 | Locked |
| story-10-keeper | auto | On | 191.317 | 15.047 | 0 | 0 | Locked |
| standard-11-silence | balanced | Off | 199.05 | 16.468 | 0 | 0 | Available |
| story-11-shared | performance | Off | 199.433 | 13.671 | 18 | 0 | Available |
| standard-00-silence | native | On | 185.517 | 13.781 | 18 | 0 | Locked |
| story-01-keeper | auto | Off | 193.5 | 14.469 | 18 | 0 | Locked |
| standard-10-silence | balanced | Off | 191.117 | 14.437 | 18 | 0 | Locked |
| story-11-keeper | performance | On | 199.433 | 13.266 | 18 | 0 | Available |
| standard-00-keeper | native | Off | 185.517 | 14.109 | 18 | 0 | Locked |
| story-01-silence | auto | Off | 193.5 | 15.219 | 18 | 0 | Locked |
| standard-10-keeper | balanced | On | 191.117 | 12.844 | 18 | 0 | Locked |
| story-11-silence | performance | Off | 199.433 | 13.437 | 18 | 0 | Available |

A pilot against Stage 18 incorrectly queried a disposed Chapter V controller after its valid handoff to exchange. The driver was corrected to accept the controller’s removal on completion. The earlier pilot and superseded patch runs are excluded from the verified table. No critical runtime failure was reproduced in these fresh runs.

## Additional graphics pairings · Shared only

[Additional results](../tmp/release/campaign-cross-o_k2kksb/results.json) and [28 separate chapter rows](../tmp/release/campaign-cross-o_k2kksb/chapters.csv) cover four more fresh runs. These are excluded from the table above. Each uses both positive decisions and a muted browser. Each is compared with the main Shared run at the same difficulty. Matching checks include the recorded cursor changes, encounter durations, final HP, combat statistics, campaign state, unlocked ending, inventory and post-credits reload. The presets are user selections. No frame-rate conclusion follows.

| Difficulty | Extra preset | Reference preset | Simulation s | Automation s | Skips | Retries |
|---|---|---|---:|---:|---:|---:|
| standard | performance | balanced | 199.050 | 31.266 | 0 | 0 |
| standard | auto | balanced | 199.050 | 16.594 | 0 | 0 |
| story | native | performance | 199.433 | 17.735 | 18 | 0 |
| story | balanced | performance | 199.433 | 13.688 | 18 | 0 |

The main and extra schedules together cover all eight difficulty and preset pairs. Coverage of every branch at every preset is still incomplete. The previous [patch2 results](../tmp/release/campaign-y1xw4jm4/verification.json) remain separate from these patch3 checks.


## In-place upgrades · PASS for nine scripted histories

[Run log and choices](../tmp/release/continuity/continuity.json) · [Driver](../dev/release/continuity.py) · [Prepared final-choice profiles](../tmp/release/upgrade-finals/endings.json)

Each of nine fresh isolated contexts played through the gate in Stage 17. After five earned kills, the test copied QA over that context’s game files at the Chapter II debt checkpoint, reloaded at the identical file URL and pressed Continue. All nine retained the exact pre-update profile until publication. The new game code brought each route from Chapter II to credits, matching the fresh run’s checkpoint statistics, settings, flags and final profile on reload. This includes both harbor and testimony outcomes. Five ran on Standard and four on Story. No skipped scenes, retries or warnings were logged. Automation took 17.828–32.094 seconds with stepped simulation and no reading delays. These nine runs contribute 45 QA chapter rows. The prologue and Chapter I ran on Stage 17.

The separate lastChoice matrix started from prepared legacy data loaded through Stage 17. It exercised all nine final outcomes with one skip each and saves before and after the decision. Six tests checked the disabled Shared option in the three ineligible histories. A tenth regression began with the Shared decision already made, beyond the stored legacy backup.

## Human play · UNOBSERVED

There are zero witnessed completions. Human run length, retry behavior, uncertainty about choices or hits, and motion discomfort remain unknown. No participants were contacted. The [observer form](../dev/release/campaign-observer.html) is an optional local aid. Only its blank state was checked in Chromium at 1280 × 720 and 375 × 812. There was no profile access, network traffic or download during those checks.

1. Use the verified unpacked build without special flags. Prepare a fresh browser profile with Play visible, close all scripts and testing tools and ask for consent. Keep the observer form out of view on a separate device or print it. Give only the neutral invitation printed at the top.
2. Observe a player’s free choices. Avoid mentioning expected actions, solutions, endings or the length of the game. Let the player stop at any point. Nobody has to perform a certain ending to finish a session. If the player needs advice, record any intervention and mark that run as assisted.
3. Start the clock on Play. Record the first action and each decision, chapter entry, death, retry, skip, pause, confusion, camera or control difficulty, sequence break and blocker. Include the last stable checkpoint, the visible symptom and how far progress recovered. Time to credits includes pauses. Record assist and difficulty changes. An unfinished observation is valid evidence of where play stopped.
4. At credits or the stopping point, finish the observation and ask what was unclear, memorable or worth changing. Use anonymous notes without names, account details or personal identifiers. The form keeps notes in the current tab and only writes an observation file through an explicit local download. Verify notes before closing the tab.
5. Review complete records manually. Count a completion only after direct observation of an unaided human run from a fresh Play to the recorded credits. Keep coached, restored, modified or partially observed runs separate. Report the actual game assists and accessibility options used. The target requires at least one such completion of each ending and both difficulty settings represented collectively. Do not count graph results, automated inputs, test fixtures or an unverified form towards the human target.
