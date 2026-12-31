# Bundled Three.js

The first two files are built from the unmodified [three 0.188.0 npm package](https://www.npmjs.com/package/three/v/0.188.0) under the [MIT license](THREE-LICENSE.txt). They are ordinary scripts, so the game runs from a double-click with no server and no internet.

| Local file | Contains | SHA-256 |
| --- | --- | --- |
| three.min.js | the whole library plus HDRLoader, as `window.THREE` | `81bcab1119e9fe205a6afabf456198102d16eba16271cc967c4b378a97d7cfaa` |
| three-actors.min.js | GLTFLoader, DRACOLoader and SkeletonUtils, added to `THREE` on demand | `8c77c7950dbab0700f9ddf28c7191b4215060016dc547c07c135d53701e7b2fa` |
| draco-decoder.js | Google's Draco decoder (Apache-2.0) from the same package, read only when a dropped-in model is compressed | `b38903f9ee7c228ab580424f1afad46411c4e48fda89315c0d4ee7d0f32f1de0` |

Rebuild: `node dev/vendor/build.cjs <folder where "npm i three@0.188.0 esbuild" was run>`. Check the hashes offline with `node dev/rig/validate.cjs`.

GLTFLoader-r128.js and SkeletonUtils-r128.js belong to the previous library version. Nothing loads them now.
