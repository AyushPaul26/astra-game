# Motion brief B · Arun at the first bell

**Status — blocking only.** The 32 local actions are test choreography for the Chapter I hero. No animator-approved performance, motion capture, final hand poses or costume pass was supplied. Do not use this study as art approval.

## Performance

Arun is a ferryman. On damp boards he carries weight low, feels the load through the balls of his feet and checks the red gate before committing. His free hand balances him on the turn. Let the head lead the shoulders by a few frames and let his tied hair and red cloth settle last. At the bell he narrows the stance, frees the sword and keeps Mira’s approach in view. Use the supplied Arun portrait, a1–a4 and b1–b8 for identity. Keep the face visible past the bow arm and the back silhouette readable under the shoulder camera.

Use a supported heel, compression through the knee, weight transfer and toe lift. No sliding through a brake or floating over a riser. Show two deliberate changes of direction in the light chain. A return cut gathers force from the preceding follow-through. Heavy should read overhead from behind. The deflect is short, with the force going sideways. A hit folds around the impact. Defeat loses the knees before the chest drops. Protect the neck and settle the scarf on the body.

## Handoff

Start from [Arun-keys.blend](../art/source/motion/Arun-keys.blend), an editable duplicate of the Stage 06 scene. Keep the provided source intact. The medium character is selected. In the Action Editor choose an `AN_Arun_` action. The scene opens on walk. Extend the playback range for longer actions. One metre per unit, 60 frames per second, frame 1 at time zero. Blender uses +Z up and +Y front. The game uses +Y up and −Z front. Preserve the bind axes and the two equipment sockets on the existing 19-bone skeleton. All root translation and facing belong to Arena. Keep the body keys in place, with hip drop as a local channel.

The Blender copy contains local joint keys, nearest-frame pose markers, grip and timing metadata. The game uses the [time-domain keys](../assets/animations/arun-study.js), its own cubic sampling, two-bone foot and wrist placement, terrain and secondary springs. Editing the Blender copy alone does not change the game. Compare contacts in the [motion lab](../dev/action/viewer.html) and verify them in the actual encounter.

Please deliver these **outstanding** files as original work with permission and creator information.

- `art/source/motion/Arun-performance.blend` with editable curves, pose markers and the complete take list below.
- `art/source/motion/Arun-performance.glb` containing baked, named, in-place actions on the same armature, without cameras, lights or duplicate equipment. Use local translation and quaternion rotation, no bone scaling. Include a reduced-rig compatibility check.
- `art/source/motion/Arun-performance.events.json` with action name, duration, loop and seam policy, stride in metres, per-foot contact and lift times, contact window, impact accent, release, buffer, cancel and recovery in seconds as applicable. Include cumulative lunge distance over time, never a second moving root.
- `art/source/motion/Arun-performance.review.mp4` with real-time front, side and shoulder views including a wall stop, the three 20 cm risers, the full chain and a bow interruption. Keep large review media out of release files.

## Take list

All names below exist **only as studies**. Prefix export actions with `AN_Arun_`. The current adapter plays the local study bank. A reviewed performance export will need a conversion and parity test before integration.

| Group | Actions | Review |
| --- | --- | --- |
| Waiting | idle, ready | Breath and balance, clean loop seam |
| Forward | start, walk, run, stopL, stopR | Match strides of 1.56 and 3.16 m. Both braking feet must carry weight. |
| Turns | pivot90L, pivot90R, pivot180L, pivot180R | Body counter-rotation over the player’s live heading. No extra root yaw. |
| Lock | strafeL, strafeR, backpedal | Lateral strides of 2.63 m and reverse stride of 2.34 m. Check diagonals and stance width. |
| Vertical and evade | jump, land, dodge | Simulation decides lift and touchdown. No airborne plant. Dodge ends at 0.32 s. |
| Sword | light1, light2, light3, heavy | Keep the hand on the hilt through wind-up, contact, follow-through and queue transitions. |
| Defense | guard, deflect | Guard faces the source. First 0.29 s are eligible for the existing melee parry. Deflect study lasts 0.247 s. |
| Bow | draw, hold, release | Right hand on bow, left fingers on string. Nock at 0.087 s and ready at 0.22 s. Hold loops. Loose at the release edge. Close at 0.07 s and recover at 0.38 s. |
| Reactions | hitFront, hitBack, hitL, hitR, stagger, defeat | Match source direction. A hit during heavy wind-up uses the 0.375 s stagger study fitted to the existing stun. Check interrupted draws. Defeat contacts ground at 0.635 s and gives control to the existing death menu at 0.78 s. |

### Sword timing in seconds

| Action | Buffer | Contact opens | Impact accent | Contact closes | Chain cancel and recovery | Requested advance |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| light1 | 0.055 | 0.140 | 0.223 | 0.310 | 0.420 | 0.430 m |
| light2 | 0.055 | 0.140 | 0.222 | 0.310 | 0.420 | 0.430 m |
| light3 | 0.055 | 0.140 | 0.230 | 0.353 | 0.463 | 0.522 m |
| heavy | 0.055 | 0.265 | 0.389 | 0.500 | 0.730 | 0.756 m |

The accent marks the intended fastest part of the cut. Actual impact depends on the simulated blade sweep, target, cover and spacing. Keep buffer entry distinct from when the next attack may start. Root travel can shorten at a wall or against an opponent. Hit stop slows the action clock. Scrubbing and fractional display frames must be harmless.

## Approval gate

Run the [Stage 07 checks](production.md#chapter-i-motion) on the original and both imported rigs. Verify less than 3 cm planted drift on flat wood, unlocking on lift, no airborne lock, plausible soles and pelvis on the gangway and court, and no damage replay under interpolation. Review toes, fingers, sword clearance, bowstring through draw and release, armor, scarf and hair from both shoulders at normal speed and at quarter speed. Inspect the mirrored turns, moving aim, heavy contact against a live target, rear hit and stagger in the input tapes. Get character and animation review before promoting any take.
