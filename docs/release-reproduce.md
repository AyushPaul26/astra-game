# ASTRA · Reproducing QA 19

Use the development root containing `index.html`. All player cases use offline Chromium contexts that are destroyed on exit. Tests may replace files inside newly created test trees only. No routine launches a personal browser profile or sends observations anywhere. Keep the whole `tmp/release` tree local and outside the package.

The recorded tools were Python 3.12.10 with Playwright and Pillow, Chromium 158.0.8127.18 including the full Chromium channel, Node v24.11.1 and PowerShell 7. The renderer evidence additionally uses Windows, ANGLE, a supported NVIDIA driver, nvidia-smi and a disjoint timer query. Use Python without optimization to keep assertions active.

## Read the evidence again

The single command below rechecks archive and source fingerprints, observed paths, device results, selected regression outputs, baseline and QA intervals, GPU trace coverage, retries, negative packaging checks and the offline matrix. It regenerates the [local index](release/index.html), CSV tables, [timing report](release-timing.md) and [status record](release/status.json). It requires the original [evidence directories](../dev/release/evidence.json) and the same game and browser installation. It does not re-run the lengthy play sessions or grant production approval.

```powershell
python -Bu dev/release/verify.py
```

## Build and run new observations

All references below assume the repository root. Use the existing receipts for `stage17` and `control` if already present. On a fresh development checkout restore those two archives once. The installer refuses to overwrite an extracted tree.

```powershell
python -Bu dev/release/install.py Astra-PC-Stage-17.zip tmp/release/stage17
python -Bu dev/release/install.py Astra-PC-Stage-18.zip tmp/release/control
```

Create a new working path. The candidate builder uses the control archive as an allowlist and keeps the existing review notice. It packages the current scripts with the development switch disabled. ZIP timestamps can change the archive hash between otherwise identical builds. Compare individual file hashes in `install.json`.

```powershell
$run = "tmp/release/run-" + [guid]::NewGuid().ToString("N")
$game = "$run/build/game"
python -Bu dev/release/candidate.py "$run/build"
python -Bu dev/release/assets.py $game --report "$run/build/assets.json"
```

The asset gate intentionally exits 1 on this build. Read all findings. Preserve the hold while running independent checks. For a negative control the next command makes a new intentionally invalid copy and verifies that the audit catches a real debug model, an enabled development switch, an accidental placeholder and file drift.

```powershell
python -Bu dev/release/negative.py $game "$run/negative"
node --test --test-reporter=tap dev/release/upgrade.cjs dev/release/devices-bindings.cjs dev/tide/steps.cjs dev/tide/cast.cjs dev/tide/summit.cjs dev/tide/oath.cjs | Tee-Object -FilePath "$run/build/focused.tap"
python -Bu dev/saves/check.py
python -Bu dev/release/faults.py $game "$run/faults"
python -Bu dev/release/endings.py $game "$run/endings"
python -Bu dev/release/devices.py $game
python -Bu dev/release/recovery.py $game "$run/recovery" oniFight burningPier gateFight --trace-gl
python -Bu dev/release/campaigns.py $game
```

Save the newly printed campaign directory as `$routes`. The example below shows the original measurement directory. For a new run use the directory from that run. The cross-check verifies source, archive and driver hashes before playing. The campaign observer check inspects the empty form only.

```powershell
$routes = "tmp/release/campaign-aqvn5gav"
python -Bu dev/release/campaign_report.py $routes
python -Bu dev/release/campaign_cross.py $game $routes
python -Bu dev/release/continuity.py $game $routes "$run/continuity"
python -Bu dev/release/campaign_form_check.py
```

### Reproduce failures on the untouched control

These targets intentionally report failures on the control. The old-save service tests construct their own temporary stores. The browser tests copy files under the new run. They never damage the archive or an installed game.

```powershell
$priorGame = $env:ASTRA_GAME
try {
  $env:ASTRA_GAME = "tmp/release/control/game"
  node --test dev/release/upgrade.cjs
} finally {
  $env:ASTRA_GAME = $priorGame
}
python -Bu dev/release/faults.py tmp/release/control/game "$run/control-faults"
python -Bu dev/release/devices.py tmp/release/control/game remap resonance
python -Bu dev/release/recovery.py tmp/release/control/game "$run/control-gl" oniFight --trace-gl
python -Bu dev/release/assets-browser.py tmp/release/control/game
```

### Endurance, timing and real deaths

Use separate terminals for overlapping stress work. The original QA soak began about 8½ minutes after the control, and the first timing series began about ten minutes into QA. The current harness supports a full gate retake in its own folder. The CSV verifier expects the gate and two later encounters in separate groups. The final separate comparison should start only after other QA workloads have stopped. For a cleaner hardware investigation run each series on its own, with stable conditions and more repeats. Each full soak lasts 30 actual minutes.

```powershell
python -Bu dev/release/soak.py tmp/release/control/game "$run/baseline" 1800
python -Bu dev/release/soak.py $game "$run/soak" 1800
python -Bu dev/release/pacing.py $game "$run/pacing" 3 performance burningPier oniFight
python -Bu dev/release/pacing.py $game "$run/gate" 3 performance arrival
python -Bu dev/release/death.py $game "$run/death"
python -Bu dev/release/pacing.py $game "$run/solo" 1 performance
```

In the recorded series the first gate audio probe combined two emitters and prompted a separate repeat. The corrected death runner checks all three sites. For a new passing full series omit the optional `deathGate` key, which is only for the archived failed-probe comparison.

Keep a copy of [evidence.json](../dev/release/evidence.json) for a new series. Set each path relative to `tmp/release`, except `saves` relative to `tmp/saves`. Use the newly printed unique folders for `campaign`, `cross`, `devices` and `saves`. Keep the new output directory separate from recorded results. The written timing narrative and equipment notes describe the recorded laptop. Review them against new traces before sharing a different series.

```powershell
python -Bu dev/release/verify.py --manifest "$run/evidence.json" --out "$run/docs/release"
```

The [campaign protocol](release-campaigns.md) describes the independent human checks. The [defect list](release-bugs.md) includes individual inputs and the required checkpoints.
