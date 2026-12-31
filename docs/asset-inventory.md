# ASTRA asset inventory

[Baseline record](production.md) · [Asset list with dimensions, bytes and SHA-256](../dev/evidence/assets.csv) · [All 99 source files](../dev/baseline/control.json)

The development scan found **112 media entries** in the control. It decoded 109 raster images, including the previous gameplay PNG. The two story documents and previous video were fingerprinted as files. The 28 data URLs count as media entries inside two JavaScript files. Their CSV hashes cover the decoded WebP bytes. Embedded illustrations inside PDFs are covered by the document hashes.

## Images used by the game

| Location | Items | Contents | Bytes |
| --- | ---: | --- | ---: |
| [Panels](../assets/panels/) | 55 | Chapter cards, scenes and dialogue art referenced by the story | 5,085,182 |
| Same directory | 4 | Arun, Mira, Tomoe and Kurogane portraits | 617,602 |
| Same directory | 13 | Other panels packaged with the control | 1,527,396 |
| [Scenes](../assets/scenes/) | 7 | Chapter backdrops for storm, gate, fire, market, hall, river and bell | 2,356,328 |
| Same directory | 1 | Moon title image | 319,896 |
| [vistas.js](../engine/vistas.js) | 4 | Distant skies, 830 × 464 or 830 × 465 | 207,960 |
| [surface-data.js](../engine/surface-data.js) | 24 | Eight sets of base color, normal and roughness images | 1,197,676 |

The 79 standalone WebPs total 9,906,404 bytes. The 28 embedded WebPs total 1,405,636 bytes before base64 encoding. No referenced story panel was missing. “Packaged spare” means the story scan found no chapter, scene, line or portrait reference. It gives no authorization to delete content. The spare stems are `b2`, `bell`, `c4`, `c5`, `cover`, `d3`, `d4`, `e8`, `gate`, `h2`, `h3`, `h6` and `river`.

[World](../engine/world.js) uses gold for the day gate, storm for the dock and night gate, jade for market and river, and eclipse for fire and bell. The hall has no assigned vista. [surfaces.js](../engine/surfaces.js) loads wood, stone, lamellar, silk, shutters, niche, tile and banner maps. Lamellar is 512 × 128. The other sets are 512 × 512. Material bindings vary by mesh, so an available roughness map does not imply it is used everywhere.

## Generated during play

- [actors.js](../engine/actors.js) constructs rigged fighters, armor, garments, weapons and poses in code. Palettes cover Arun, Mira, shade, archer, ward, runner, paper, Tomoe and the oni. Gear includes sword, bow, naginata, Mira’s ring and Kurogane’s club. [arena.js](../engine/arena.js) handles launched arrows, returning rings, markers and combat effects.
- [world.js](../engine/world.js) and [places.js](../engine/places.js) build the stages, structures, surfaces, vessels, vegetation, lanterns, movable props, obstacles, light and weather. The source manifest fingerprints the generators. No standalone model or animation files ship in this control.
- [GameAudio.fx](../engine/app.js) synthesizes 17 cue types with Web Audio oscillators, envelopes, optional panning, filtered noise and metallic partials. They are `stepWood`, `stepStone`, `land`, `wood`, `ready`, `jump`, `swing`, `bow`, `hit`, `heavy`, `guard`, `parry`, `hurt`, `dodge`, `collect`, `slam` and `bell`. The game loads no music, voice or sound files. Cue logs establish calls to the audio system. Listening quality was outside this check.

## Sources and scope

The [project README](../README.md) credits the title, dialogue illustrations and base-color artwork as original ImageGen assets. This inventory records the supplied files and that attribution. No external assets were added or independently licensed here. [Three.js r128](../engine/vendor/three.min.js) ships with its [MIT license](../engine/vendor/THREE-LICENSE.txt). The [reference notes](../REFERENCE-NOTES.md) describe visual studies. No reference clip is a runtime dependency.

The [34-page comic](../output/pdf/Astra-The-Bell-of-Two-Shores-Comic.pdf) guides character identity and the [14-page treatment](../output/pdf/Astra-The-Bell-of-Two-Shores.pdf) describes intent. The two PDFs total 20,071,308 bytes. The pre-existing [PNG](../output/Astra-Third-Person.png) and [MP4](../output/Astra-Gate-Combat.mp4) total 11,798,230 bytes. These four files already belonged to the control archive. All new baseline media stay under [development evidence](../dev/evidence/browser/).
