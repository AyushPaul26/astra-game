# Astra graphics reference notes

I reviewed sampled frames and visible on-screen labels from the 16 supplied reels. They illustrate workflows and effects to try. Their model comparisons, platform traffic, and performance claims come from the clips.

| Reel | What stood out | Application to Astra |
| --- | --- | --- |
| @b.w.pawan · DhcGbBnC9Xg | The snow rally gains depth as normal maps, HDRI lighting and subsurface scattering are layered in. Dust and motion communicate speed. | The stone and wood use **bump mapping**, directional lighting and a wet finish. Dodge particles and scarf movement give speed cues. |
| @b.w.pawan · DhSsttSIYAy | The paper-plane demo breaks motion into movement, lighting, camera and sound. It contrasts a straight path with a shaped flight path. | The shoulder camera uses exponential easing. Attacks have a windup, impact, and recovery, with distinct sound cues. |
| @somnath.design · DhZ-LFqBUfv | The skating demo uses low chase framing, color separation and reflective pavement. | Arun stays visible in the lower frame with enemies and landmarks ahead. Wet floors can reflect the arena in the High preset. |
| @b.w.pawan · DhKOD1chwxw | The koi motion feels convincing because its travel, lighting and camera change together. A clear light source makes the water readable. | Armor and stone receive a common directional key. Lantern pools and moving rain, petals, and sparks separate foreground from background. |
| @aipractically · DhYAcN0BPSK | Displacement, procedural textures, instancing, planar reflection and volumetric fog build out a lake scene. | Repeated architecture is **instanced**. Ground uses procedural textures and bump. High mode uses **planar reflections**. Depth fog and particles supply atmosphere. |
| @itsflxkzy · DhbkxNLgEUj | Erosion noise and cloud depth turn the jet demo’s valley into a space the plane can fly through. | Three mountain layers, changing sky light and fog create distance between the playable terrace and the skyline. |
| @pr0mptcat · DhQJ4IwK1oT | The side-by-side chase comparison makes surface detail, road reflections, debris and camera placement easy to evaluate. | Test the same arena from the same shoulder angle before deciding whether an effect improves readability. |
| @davidmedia.de · DhcaMqDBh1S | Displacement, slope masking and raymarched smoke make the train scene feel grounded. | Use surface relief and directional shadows on stone. Layer lightweight atmosphere and particles in the browser. Raymarched smoke is a term to explore for future effects. |
| @xv.council · DhcADdhgt-P | The space racer demonstrates PBR materials, shadow maps and selective bloom. | **PBR** means physically based rendering. Astra uses roughness and metalness on wood, stone and armor, with **shadow maps** and additive glow around selected lamps. |
| @varunmahaan · DhakwusIGEz | Procedural buildings, PBR textures, emissive detail and color grading make the hover-racer city read at speed. | Modular pagodas, temple towers, market stalls and docks establish each location. Warm lamps against cool shadows and filmic tone mapping keep the palette coherent. |
| @itsreggiejr · Dg5JuBfzXlg | Browser-rendered 3D examples show how a single landmark can sell scale. | The torii, harbor beacon and suspended bronze bell act as landmarks. Three.js renders the interactive scenes. |
| @ityash.sharma · DhaJ_dcvnyy | The coding view and game preview show the value of checking changes in a running build. | Use browser screenshots and play through each encounter. Capture windup, impact and recovery separately. |
| @ali.builds.things · DhcIL_nzf7C | Parallax occlusion, triplanar mapping, boids and fluid simulation add surface and crowd detail to a chase. | These are useful search terms for terrain, flocks, and smoke. Astra uses lighter bump, mesh, and particle effects in the playable build. |
| @sheesbuilds · DhaoJnopOAB | The reel lists browser game distribution platforms. | Astra ships as static files with an immediate Play button. The clip’s publisher suggestions are separate from the local build. |
| @sudipchaudharynp · DhcojoWhncV | PixRenderer is presented as a way to turn blocked-out motion into finished reference footage. | Generated renders can help with concept previews. The released game draws its own real-time interactive geometry. |
| @jagu.builds · Dhfw6gzsp9V | The tuk-tuk scene builds up from models to displacement, flocking, particles and bloom. | Focus first on silhouette, layout and materials, then add weather, lantern glow and impact effects. |

## Tools and terms

**Three.js** renders the playable 3D world. **ImageGen** created the concept and story illustrations. **FFmpeg** sampled the reference video frames. **Playwright** exercises the game in Chromium. **Blender** is a useful next tool for hand-built hero meshes, rigging, and exporting animations as **glTF**.

For more research, start with **planar reflections**, **instanced meshes**, **bump maps**, **physically based materials**, **atmospheric perspective**, **shadow maps**, **animation anticipation and follow-through**, **hit stop**, and **enemy attack telegraphs**.

## Changes in the playable revision

The train, jungle chase, and racing clips informed the layout as much as the rendering. The ferry, overhead rigging, near storefronts, and opposite quay now pass across the camera at different speeds as Arun moves. At the shrine, individual leaf clusters, open-sided paths, and a sequence of lit gates give the player landmarks at several distances.

Wood, paving, lacquered armor, woven fabric, glazed tile, and carved stone have UV-mapped surface artwork. The game uses normal maps derived from the artwork to light small features. Silhouettes such as the curved eaves, ferry hull, armor plates, and tree branches have modeled depth. The hardware High preset also draws a planar reflection pass.

The paper-plane clip’s coordination of motion, camera, and sound informed the combat changes. The blade trail uses the animated weapon tip, and the contact test samples its path between physics updates. Impact direction drives recoil, a brief camera response, and stereo placement of the hit sound. A single attacker commits while the others seek space around the player.
