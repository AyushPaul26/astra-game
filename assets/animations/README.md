# Actor clips

Reed’s idle, stride, wind, strike and hit tracks are embedded in `../models/reed-test.glb`. See the action IDs in `../models/manifest.json`. No loose animation files are needed at runtime. The two attack clips follow the encounter's normalized attack progress. Looping clips use each actor’s own animation clock.

Arun’s Chapter I study uses the local `arun-study.js` bank. Its 32 original actions were keyed for ASTRA in this project and use the existing Arun rig. Version 1 stores metres, local rotations in degrees and clip times in seconds. Run `node dev/action/check.cjs` from the game folder to validate the bank, contacts and input traces. The matching editable body keys live in `art/source/motion`. These are development studies awaiting animator review.

Keep source animation files in `art/source`. This directory is reserved for validated runtime exports only.
