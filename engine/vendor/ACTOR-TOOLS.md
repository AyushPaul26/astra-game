# Bundled Three.js

Both files are built from the unmodified [three 0.188.0 npm package](https://www.npmjs.com/package/three/v/0.188.0) under the [MIT license](THREE-LICENSE.txt). They are ordinary scripts, so the game runs from a double-click with no server and no internet.

| Local file | Contains | SHA-256 |
| --- | --- | --- |
| three.min.js | the whole library plus HDRLoader, as `window.THREE` | `81bcab1119e9fe205a6afabf456198102d16eba16271cc967c4b378a97d7cfaa` |
| three-actors.min.js | GLTFLoader and SkeletonUtils, added to `THREE` on demand | `bb24c173f9bb7d236a40f2d13ce9b3f837114198fd5e34678e900a4c5a64796e` |

Rebuild: `node dev/vendor/build.cjs <folder where "npm i three@0.188.0 esbuild" was run>`. Check the hashes offline with `node dev/rig/validate.cjs`.

GLTFLoader-r128.js and SkeletonUtils-r128.js belong to the previous library version. Nothing loads them now.
