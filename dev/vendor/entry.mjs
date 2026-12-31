import * as M from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
// A plain, writable copy: the page and the Node checks both use THREE as an ordinary object.
const THREE = { ...M, HDRLoader };
if (typeof module === 'object' && module.exports) module.exports = THREE;
else globalThis.THREE = THREE;
