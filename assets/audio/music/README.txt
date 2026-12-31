ASTRA MUSIC (.ogg or .mp3)

The five included stereo Ogg Opus loops were generated with Eleven Music
v2.5 and edited locally. Each has a circular crossfade and a loudness target
of -18.5 LUFS. The game applies the Ambience & music slider and ducks the
score for signals. Removing a recording restores that mood's live arrangement.

The game already plays its own live score. To use recorded music for a mood,
put loops here with these names. Each mood has three layers that the game
mixes while you play:

  explore-drone    explore-melody    explore-pulse     walking and quiet scenes
  tension-drone    tension-melody    tension-pulse     stealth and danger nearby
  combat-drone     combat-melody     combat-pulse      fights
  boss-drone       boss-melody       boss-pulse        Tomoe and Kurogane
  reunion-drone    reunion-melody    reunion-pulse     emotional scenes and endings

Example: assets/audio/music/combat-pulse.ogg

One complete track also works: explore.ogg, tension.ogg, combat.ogg, boss.ogg
or reunion.ogg. A mood with any file here plays only your files. Moods without
files keep the built-in score.

Make the three layers of a mood exactly the same length so they stay together.
Use .ogg when you can: .mp3 can leave a small gap at the loop point.
30 to 90 seconds each is plenty.

Then run this once from the game folder:

  node dev/pack-assets.cjs

It lists the files in assets/drop-in.js and writes a script copy beside each,
so they also work when index.html is opened by double-click. To go back,
delete the files and run it again. Use only music you have the right to use.
