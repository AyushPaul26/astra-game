# ASTRA • Web beta handoff

This is a local, private test build. No one has uploaded or published it. The QA decision and exact build identity live in [Beta readiness](beta-readiness.md).

## Run the same files locally

From the project root in PowerShell, run `python -m http.server 8080 --bind 127.0.0.1 --directory dist/astra-web`. Open [the local game](http://127.0.0.1:8080/) in a desktop browser with graphics acceleration. Press Play. There is no account or install step. Stop the server with Ctrl+C.

For a path under an existing site, serve `dist` with the same command using `--directory dist` and open [the subdirectory](http://127.0.0.1:8080/astra-web/). This second command is for local diagnostics only. Keep the ZIP outside the hosted folder. The existing repository `index.html` remains available offline. The HTTP build is the reference for web storage and iframe behavior.

## Package and hosting

- [Site folder](../dist/astra-web/) contains `index.html` at its top level, case-sensitive paths and all player resources. Keep the folder structure. No bundler, Node server, remote font, analytics endpoint, API key or CDN is required at runtime.
- [Upload archive](../dist/Astra-Web-Beta.zip) contains the **contents** of the site folder. Do not wrap them in a second directory. The shipping list is [runtime.json](../dev/beta/runtime.json). Development models and their loaders, campaign fixtures, local saves, test interfaces, QA tools, source files for art and production reports stay out.
- Serve JavaScript as `text/javascript` or `application/javascript`, CSS as `text/css`, WebP as `image/webp` and the complete illustrated chronicle as `application/pdf`. Keep UTF-8 for text. Avoid SPA rewrites that return HTML for missing scripts. Allow same-origin classic scripts, embedded data images, inline style changes, the startup fallback and local Blob downloads. Use revalidation for unversioned files such as the engine scripts. Deploy each revision as a unit.
- For a future authorized Netlify manual deploy, choose the extracted **astra-web** folder. No build command is needed. For a linked project that already contains the prepared output, use `dist/astra-web` as the publish directory. [Netlify manual deployment instructions](https://docs.netlify.com/deploy/create-deploys/).
- For a future authorized itch.io draft, choose an HTML project and the single root-index ZIP, enable browser play and allow fullscreen. Start with a 1280 × 720 or responsive 16:9 embed. Keep access restricted for testing. The [itch.io HTML5 guide](https://itch.io/docs/creators/html5) sets limits of 1,000 extracted files, 500 MB total, 200 MB per file and 240 characters per path. The build script checks these limits with decimal byte thresholds, exact case, unique names, ASCII filenames valid in UTF-8 and CRC verification. See [the measured package](beta-readiness.md) for exact sizes.

Before sharing any hosted draft, repeat launch, subdirectory requests, fullscreen, import and all three endings in the real host. Check the browser console for MIME failures, sandbox policy and blocked third-party storage. Local iframe coverage cannot guarantee a remote platform's policies.

## Settings and saves

Settings opens from the title and the pause menu. Choose Low for the measured 60% resolution profile, Medium at 80%, High at 100% or Ultra at 100% with additional effects. Auto retains the existing device choice. Custom allows per-effect overrides. Preset changes restore that tier's scale and effects while preserving field of view, shake, frame cap and accessibility choices. The graphics summary shows the scale. The frame-rate limit affects presentation and cannot raise a browser's refresh rate. A frame cap below the simulation rate does not slow the game.

| 3D setting | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Pixels at 1080p, DPR 1 | 1152 × 648 | 1536 × 864 | 1920 × 1080 | 1920 × 1080 |
| Shadow map edge | 512, alternate frames | 1024 | 1536 | 2048 |
| Reflections | Off | Nearby skiffs | Scene default | Mirror |
| Surface maps | Full | Full | Full | Full, up to 8× anisotropy |
| Ambient occlusion and detail filter | Off | Off | Off | On when supported |

All four presets retain hardware antialiasing, full foliage and particle counts. Custom can select 50–100% render scale in 10-point steps, half-size surface maps, hardware or edge antialiasing or neither, independent occlusion and detail controls in a shared composite, reduced particles and sparse leaves. Hardware limits still apply. Occlusion uses a WebGL 2 depth texture. Local reflections depend on nearby visible boats. There is no extra reflection pass when the subject is out of view.

Set the frame cap to 30, 45, 60, 90, 120 or 144, or leave it uncapped. Field of view covers 45–75°. Reduced motion suppresses shake independently of the graphics preset. Changing texture or effect settings in the pause menu can trigger first-use preparation on resume.

The title fullscreen button and Settings use the browser fullscreen API. Use the same control again or the browser's Escape gesture to leave. An embedding page must permit fullscreen. If it refuses, open a standalone tab or use windowed play.

Continue is stored in browser storage under `astra-profile-02`. URL scheme, hostname, port, browser profile and possibly the top-level site partition that storage. A subdirectory on the same origin can share the save. A file URL, another browser, a different port or another host may see an empty profile. Keep test and player origins separate.

Before changing hosts, clearing data or ending a private session, open **Saves → Export save**. Keep the JSON locally. On the destination use **Saves → Import save**, inspect the proposed checkpoint, choose whether to restore preferences and confirm replacement. Invalid files leave the active record intact. If storage is denied or full, obey the persistent warning and export before closing. There is no cloud recovery.

## If the game cannot start

- A failed boot offers Reload. Check that the whole archive was extracted, paths preserve case and the server returned real JavaScript.
- WebGL startup failure offers the main menu. Enable hardware acceleration, reload and try a supported browser. After context loss, wait for restoration before resuming.
- A missing optional surface, motion, performance or sound resource can activate a fallback. Preserve the save and restore the matching package. Never diagnose a damaged installation by clearing browser storage.
- For a local rollback, serve a separately verified earlier extraction at the same origin after exporting the active save. Keep the original Stage 18 archive and the Stage 19 QA control unchanged.

## Reproduce the build

Use Python 3 and Node for the exporter. For the results behind the current build, read [Release readiness](release-readiness.md). `python -Bu dev/beta/build.py tmp/beta/rebuild` creates a fresh scratch archive and an extracted `game` folder with a receipt. Use an unused destination. The shipped build was independently reproduced at `tmp/beta/reproduced` with identical ZIP bytes. `python -Bu dev/beta/build.py dist` is the initial shipping command when both output paths and the final receipt are absent. The exporter refuses to overwrite an existing build. [Production notes](production.md) list the verification commands. No test tool is shipped.
