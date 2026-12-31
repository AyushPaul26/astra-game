# Chapter I • character handoff

**Development studies.** No separate artist brief A or artist-authored model accompanied this stage. This working brief records the supplied text, comic panels and actual game view. It does not confer final approval.

## Read the scene from the shoulder

- [Arun](../../../assets/panels/Arun.webp), [a1](../../../assets/panels/a1.webp), [a2](../../../assets/panels/a2.webp), [a3](../../../assets/panels/a3.webp) and [a4](../../../assets/panels/a4.webp) establish a ferryman in a storm. Retain the high tie and stray locks, ochre cord, dark hair, angular brow and jaw, gold-edged indigo plates, wrapped wrist and curved sword. A2 depicts Tomoe. Keep her pins and white mantle distinct.
- [b1](../../../assets/panels/b1.webp) and [b2](../../../assets/panels/b2.webp) put him seven years later on Hurry with Nao. The detachable coil, flask and hook should hang clear of the sword. [b3](../../../assets/panels/b3.webp) and [b4](../../../assets/panels/b4.webp) give the camera-facing knot, back and a quiet expression at the lamp. Keep the split fall of red cloth readable when the torso turns or the bow lifts.
- [b5](../../../assets/panels/b5.webp) is the cold first bell. [b6](../../../assets/panels/b6.webp) sets the hollow helmet, pale crest and pinpoints of light. The brief adds water, an open collar, a damaged side and a late swing to the cords. Resist filling the void with a face or human neck. [b7](../../../assets/panels/b7.webp) shows Arun drawing and [b8](../../../assets/panels/b8.webp) reveals Mira behind a suit. Leave room for the story beat.
- The studio viewer shows isolated poses. Sign off against the [game camera](../../../index.html) at the lamp and gate, with and without UI. Judge overlap at close range, visibility at 720p and identifiability in motion. A clean isolated silhouette alone cannot establish a pass.

## Current source contract

Open [Strait.blend](Strait.blend) in Blender 5.3. Each of the four tagged collections has a 19-joint armature, named skinned parts, packed salt and surface maps, two socket empties and seven saved rotation actions. The neutral rig faces +Y in Blender. The export converts positions to game X, Z, −Y in metres. Preserve the parallel bone rest axes, joint names and parents, feet origin, vertex groups, Tint point colours, active UV layer and part metadata when editing these studies. Body parts are batched by material at export. The named removable objects remain independent nodes.

The custom exporter handles this scene’s rotation tracks and material wiring only. Avoid editing the bind orientation, adding constraints or relying on unbaked modifiers. It samples the saved actions at 20 Hz including the final key. Arun uses the existing combat pose driver in play so the guard, bow, roll and combo still match the simulation. The shell uses the exported clips, timed against the existing attack windows. Do not replace an edited source with the generator. Test export into the scratch folder first.

## Missing for final review

Proposed handoff names identify missing work and can change with the artist’s pipeline.

- `art/source/strait/Arun-final.blend` and `art/source/strait/Drowned-final.blend` with sculpted faces or empty cavities, clean deformation topology, authored weighting, secondary cloth and cord motion, production UVs, texture sources, provenance and permission. Arun needs an expressive facial rig, controlled hair clumps and tested grips. The shell needs convincing retained water and aged damage at game distance.
- Approved medium and reduced exports corresponding to `assets/models/strait/{arun,drowned}-{0,1}.glb` with final materials, removable gear, approved actions, verified grip and replacement manifests. The files currently at those paths are proxies.
- Repeat the turntable, shoulder, edge-light, flexion, overhead, cast-shadow, clearance and fallback checks. Obtain independent player identification without UI at 720p, check moving silhouettes under overlap and obtain artist review before promotion. No production approval or hardware frame-rate certification is recorded.
