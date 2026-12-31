# Three.js actor dependencies

These classic scripts are unmodified files from the [three 0.128.0 npm package](https://registry.npmjs.org/three/-/three-0.128.0.tgz), distributed under the existing [MIT license](THREE-LICENSE.txt). The package build and license matched this project's copies byte for byte. No runtime upgrade was made.

| Local | Package path |
| --- | --- |
| three.min.js | package/build/three.min.js |
| GLTFLoader-r128.js | package/examples/js/loaders/GLTFLoader.js |
| SkeletonUtils-r128.js | package/examples/js/utils/SkeletonUtils.js |
| THREE-LICENSE.txt | package/LICENSE |

Tarball SHA-256 `df6a5d06dcd9a361831669f1b6dd081b2a43f9933d7b16de532417cc8d7c6153`. Run `node dev/rig/validate.cjs` from the development root to check individual file hashes offline. The two extra scripts are loaded only for the optional proxy or diagnostic viewer.
