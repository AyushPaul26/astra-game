# ASTRA audio and capture

The player uses the committed Ogg Opus assets and their script copies. Open
`index.html` directly or serve the folder. Neither requires credentials.
The Ambience & music slider controls both recorded music and the fallback
score. Voices and cues share the Dialogue & signals slider.

## Audio maintenance

Run commands from the repository root. `node dev/audio/lines.cjs` reads the
caption code without changing it. It removes bracketed directions, skips
empty lines and assigns IDs using the original scene indices. The production
manifest maps repeated performances to a single clip. The game only needs
the compact drop-in index and the audio.

ElevenLabs calls are confined to the development scripts. Generation uses
the environment variable `ELEVENLABS_API_KEY`. The two generation entry
points are `score.py` and `speech.py`. Obtain a current estimate, check plan
rights and get approval before running them. The former accepts a mood or
`remaining` after explore. The latter accepts `samples` or `remaining`.
Keep the local request cache in `tmp/audio-masters` to reuse existing
performances. A fresh clone lacks that cache and may be charged for new
requests. Never distribute the production cache.

After an approved recording session, master locally with
`python -B dev/audio/master.py music` or `python -B dev/audio/master.py voice`
using NumPy, SciPy, SoundFile and FFmpeg with libopus. Then update the
offline copies, refresh the release allowlist and run the audio checks.

```
node dev/pack-assets.cjs
node dev/audio/list-assets.cjs
node dev/audio/score.cjs
node dev/audio/voices.cjs
```

Review changes to runtime hashes before packaging. The Chrome integration
test accepts a scratch game directory as its argument, for example
`python -B dev/audio/browser.py tmp/voiced-01/game`.

## Game capture

The capture tools use Python with Playwright, desktop Chrome, Windows
Graphics Capture, FFmpeg with NVENC, NumPy, SciPy and OpenCV. Run
`python -B dev/audio/play.py gate-04` for a new gate take. Use a fresh
numeric suffix each time. The other route names are listed in `play.py`.
Each recording launches a separate temporary offline Chrome profile on the
built `dist/astra-web` game. The driver operates the ordinary Action keyboard
and mouse controls on Story difficulty with High graphics and captions.

The observer logs real-time events and taps the game's stereo output
after its limiter. Window-only capture omits the OS cursor and browser
frame. Each take has an MKV, raw 48 kHz stereo signed 16-bit PCM, source
frame times, input and sound event times, and a route log. Check those
files and the picture before choosing a take. A stationary dialogue card
can leave a long interval between Windows compositor updates.

`edit.py` lists the chosen takes and in/out times in seconds. It quantizes
cuts to 60 fps, checks line boundaries, aligns the raw mix, crossfades the
handles and measures loudness before AAC encoding. `verify.py` checks
frame timestamps and compares selected pictures and audio against the
recordings. It writes a meter report and ten-second contact sheets under
`output/Recordings/Voiced`. Use `--sample` with either command for the gate
preview. Both edits refuse to overwrite the delivered video.
