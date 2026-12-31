import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
Object.assign(globalThis.THREE, { GLTFLoader, SkeletonUtils: { ...SkeletonUtils } });
