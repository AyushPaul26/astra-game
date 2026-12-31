# ASTRA • Release readiness

Checked on 31 December 2026 with desktop Chrome on Windows 11 and an RTX 3050 A Laptop GPU. This is a local build. Nothing has been uploaded.

## Result

| Check | Result |
|---|---|
| Whole stories, start to ending | 18 of 18: all nine legal paths on Story and on Standard, Classic keys |
| Mouse layout | One whole Standard story with a captured mouse |
| Errors, warnings, network requests in those stories | None |
| Playable parts, four laps on Medium and four on High | No crash, no lost graphics context, no texture or geometry growth |
| Scenes | 26 of 26 open without errors |
| Frame time, all 15 parts at 1080p, sound on | 7.0 ms average and 7.1 ms at the 95th percentile, on Medium and on High. Slowest single frame 21 ms |
| Node checks | 33 of 33, plus 4 save upgrade checks |
| Launch | Local web server and double-click both work offline |

How the stories were played: `dev/release/campaigns.py` starts from an empty browser profile and uses real browser key and mouse events. It advances the game in fixed 60 Hz steps and draws selected frames, so it proves the story, rules and saves, not the feel. Frame times were measured separately in real time with each part entered directly while walking and turning. The display refresh of 144 Hz caps these numbers at about 6.9 ms.

## What changed in the upgrade

1. **Stability.** One owner for scene cleanup, a graphics log and recovery after a lost graphics context.
2. **Picture.** Three.js 0.188, AgX colour, physical light, soft shadows, shared water and a rebuilt burning harbor.
3. **Characters.** New faces, cloth, finishing pass and optional character files.
4. **Combat and controls.** One combat controller in every chapter, warning glints, counters and distinct weapons. New players start with mouse look. Existing players keep their keys.
5. **Sound.** A live score with five moods, new effects, name whispers and the knock and scrape signal with captions.
6. **Release fixes.** Fire no longer staggers the player. The Phase 4 attacks have a wind-up, so fire could cancel every swing. In the harbor rescue on Standard, a test player who never blocks died in 3 of 6 runs and now dies in none. The web export rules match the new code, and the export refuses files that are not for players.

## Optional files you can add

Use only files you have the right to use. Put them in these folders of the main game, then run `node dev/pack-assets.cjs` from the game folder. Each folder has a README with the exact names.

| Type | Folder | Names |
|---|---|---|
| Skies, `.hdr` | `assets/hdri/` | `storm`, `gate`, `gateNight`, `fire`, `market`, `hall`, `river`, `bell` |
| Characters, `.glb` (Draco allowed) | `assets/models/characters/` | see the README in that folder |
| Music, `.ogg` or `.mp3` | `assets/audio/music/` | `explore`, `tension`, `combat`, `boss`, `reunion`, each alone or with `-drone`, `-melody`, `-pulse` |

The web build does not include these files by itself. Copy them to the same folders inside `dist/astra-web`, then run `node dev/pack-assets.cjs dist/astra-web`.

## Still needs a person

- **Ears.** Music and effects were measured, never heard by the tester. Check loudness in a fight, a quiet scene and an ending.
- **Feel.** Sword timing, mouse speed, bow aiming and the difficulty of Chapter II on Standard.
- **Controller.** A real pad, including rebinding and unplugging it in a fight.
- **Firefox and Safari.** Mouse capture, sound captions above dialogs and speed.
- **Phone or tablet.** Touch buttons, speed and heat.
- **Slower computers.** Only one graphics card was measured.
- **Real hosting.** Repeat launch, saves and one ending on the real address before sharing it.
