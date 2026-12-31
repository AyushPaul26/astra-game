# Chapter I · East port

Start on Hurry with a warm sky above cold water. The deep red on Arun’s back should lead into the smaller accents on the laundry, then the red gate and the one bronze bell. At the turn, let the post interrupt that sightline. Reveal the bell above the steps. After the first bell, cool the stone but keep the wick and the warm metal edge. Leave room for the dark suits to move against the paving.

## Palette from the comic

These rounded sRGB references describe the finished paintings. Keep them separate from surface tints under lights.

| Panels | Colour reference | Use in motion |
| --- | --- | --- |
| [b1](../assets/panels/b1.webp) · [b2](../assets/panels/b2.webp) | Cloud #EAD1BD, distant slate #797F90, hemp #C18765, shade #412C2C | Separate the rope fibres against the tide. Lose small contrast across the channel. |
| [b3](../assets/panels/b3.webp) · [b4](../assets/panels/b4.webp) | Gate #963A2F, weathered red #53332D, plaster #DBCDC2, sunset #E8A971 | Reserve the largest warm shape for the gate. Break the wall in silhouette and expose clay at repairs. |
| [b5](../assets/panels/b5.webp) · [b6](../assets/panels/b6.webp) | Sky #778491, haze #A9B0AF, dark indigo #12202D, armour #2F2833, rim #B7A29F | A blue sky fill lifts the helmet and shoulders. Keep stone joints quiet under the feet. |
| [b7](../assets/panels/b7.webp) · [b8](../assets/panels/b8.webp) | Blue #344E68, dried leaf #552B2D, lamp #D5A87D, ink #121215 | Cluster leaves along curbs. Use small, warm local pools for the paper lantern and oil flame. |

## Neutral checks

The shipped r128 maps use sRGB colour and linear normal and roughness data. Use metres in the level. Read the green channel for roughness. The normal maps point away from rising luminance along image X and toward increasing image row on Y, consistent with the flipped texture coordinate. Keep positive tangent Y. The source means below are display bytes before tint and light.

| Surface | Repeat | Colour and relief | Response |
| --- | --- | --- | --- |
| Deck | 3.35 × 1.78 m | Mean RGB 70,49,37 × tint #FFEBD7 in linear space. Normal gain 0.52 | Dry roughness map mean 0.622 × 1.20, metalness 0.010 |
| Stone | 2.65 × 2.65 m | Mean RGB 104,97,76 × tint #CBD5EF in linear space. Normal gain 0.36 | Dry roughness map mean 0.667 × 1.12, metalness 0.015 |
| Gate and fittings | Physical edges | Lacquer #A73722, rubbed bronze #D7994C, older bell #90704B | Roughness / metalness 0.39 / 0.045, 0.34 / 0.76 and 0.47 / 0.66 respectively. Use broad lacquer highlights and narrow worn edges. |
| Cloth and hemp | Modelled hems and windings | Dyed linen #B73626, indigo #354E61, hemp #C0915A | Roughness 0.91–0.94. Irregular lower hems darken to half the diffuse intensity. |

Clamp dry ground roughness to 0.50–0.96. Two timber and six stone depressions are painted height cues. Reduce the normal variation and bring roughness to 0.18 inside them. Keep a separate salt band on the seawall. These hollows do not change collision. The sea alone has a moving reflection pass.

[Neutral rig](../dev/coast/neutral.js) uses a white directional key of 1.65 and an even 0.67 white sky. Use the same UVs at both sample sites. Read the central 64 × 64 pixels per patch as display luma on a 0–255 scale. Wet and dry wood measured 91.1 and 100.8. Wet and dry stone measured 109.0 and 133.4. These comparisons apply to the test view. A grazing highlight can reverse their order.

## Review order

At identical camera positions, check the geometry with the environment in clay, then add surface response, the sunset lights and finally atmosphere. Check the stairs during a turn, the gate with no floating locator, the far channel in silhouette and the grounded pose with reflections off. Review both the default cast and the optional character study. The tender and the cast study remain stylized proxies.
