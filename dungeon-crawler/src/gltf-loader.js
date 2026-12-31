import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { asset } from './assets.js';

const _draco = new DRACOLoader();
_draco.setDecoderPath(asset('/draco/'));

const _rawLoader = new GLTFLoader();
_rawLoader.setCrossOrigin('anonymous');
_rawLoader.setDRACOLoader(_draco);

// In-memory caches keyed by resolved URL.
// _sceneCache stores pristine parsed GLTFs (never handed out directly — always cloned).
// _clipCache stores only AnimationClip[] for animation-only GLBs whose meshes are discarded.
const _sceneCache = new Map();
const _clipCache = new Map();

// Tracks all in-flight loads (both network/Draco parses and cached microtask deliveries)
// so level-load overlays know when every requested mesh has finished mounting into the scene.
let _pendingLoads = 0;
const _idleListeners = new Set();

function _beginLoad() {
  _pendingLoads++;
}

function _endLoad() {
  _pendingLoads = Math.max(0, _pendingLoads - 1);
  if (_pendingLoads === 0 && _idleListeners.size > 0) {
    const cbs = Array.from(_idleListeners);
    _idleListeners.clear();
    for (const cb of cbs) {
      try { cb(); } catch (e) { console.error('[gltf-loader] idle listener error:', e); }
    }
  }
}

export function getPendingGltfLoads() {
  return _pendingLoads;
}

export function onGltfLoadsIdle(cb) {
  if (_pendingLoads === 0) {
    cb();
    return () => {};
  }
  _idleListeners.add(cb);
  return () => _idleListeners.delete(cb);
}

/**
 * Safely disposes ONLY per-instance cloned material wrappers created by `_cloneGltf`.
 * Never touches shared geometries or GPU textures held in `_sceneCache`.
 */
export function disposeClonedMaterials(root) {
  if (!root) return;
  const disposed = new Set();
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat && mat.userData?._clonedInstanceMat && !disposed.has(mat)) {
        disposed.add(mat);
        mat.dispose();
      }
    }
  });
}

function _hasSkinnedMesh(root) {
  let found = false;
  if (root) {
    root.traverse((obj) => {
      if (obj.isSkinnedMesh) found = true;
    });
  }
  return found;
}

function _disposeSceneTree(root) {
  if (!root) return;
  const disposedGeos = new Set();
  const disposedMats = new Set();
  const disposedTexs = new Set();
  root.traverse((obj) => {
    if (obj.geometry && !disposedGeos.has(obj.geometry)) {
      disposedGeos.add(obj.geometry);
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat || disposedMats.has(mat)) continue;
        disposedMats.add(mat);
        for (const val of Object.values(mat)) {
          if (val && val.isTexture && !disposedTexs.has(val)) {
            disposedTexs.add(val);
            val.dispose();
          }
        }
        mat.dispose();
      }
    }
  });
}

function _cloneGltf(gltf) {
  const scene = gltf._hasSkinnedMesh
    ? SkeletonUtils.clone(gltf.scene)
    : gltf.scene.clone(true);

  // Clone material wrappers per instance so per-instance tweaks (emissive, tint,
  // opacity, spider shader onBeforeCompile, etc.) never leak across cached instances.
  // Underlying geometries and GPU textures remain shared.
  scene.traverse((child) => {
    if (child.isMesh && child.material) {
      const cloneMat = (m) => {
        const c = m.clone();
        c.userData = { ...(c.userData || {}), _clonedInstanceMat: true };
        return c;
      };
      child.material = Array.isArray(child.material)
        ? child.material.map(cloneMat)
        : cloneMat(child.material);
    }
  });

  return {
    ...gltf,
    scene,
    animations: gltf.animations,
  };
}

function _fetchScene(url, onProgress) {
  let promise = _sceneCache.get(url);
  if (!promise) {
    promise = new Promise((resolve, reject) => {
      _rawLoader.load(
        url,
        (gltf) => {
          gltf._hasSkinnedMesh = _hasSkinnedMesh(gltf.scene);
          resolve(gltf);
        },
        onProgress,
        (err) => {
          _sceneCache.delete(url);
          reject(err);
        }
      );
    });
    _sceneCache.set(url, promise);
  }
  return promise;
}

function _fetchAnimations(url, onProgress) {
  if (_sceneCache.has(url)) {
    return _sceneCache.get(url).then((gltf) => gltf.animations || []);
  }
  let promise = _clipCache.get(url);
  if (!promise) {
    promise = new Promise((resolve, reject) => {
      _rawLoader.load(
        url,
        (gltf) => {
          const animations = gltf.animations || [];
          // Discard & dispose the unused mesh/textures from animation-only GLBs
          _disposeSceneTree(gltf.scene);
          resolve(animations);
        },
        onProgress,
        (err) => {
          _clipCache.delete(url);
          reject(err);
        }
      );
    });
    _clipCache.set(url, promise);
  }
  return promise;
}

export const gltfLoader = {
  load(url, onLoad, onProgress, onError) {
    _beginLoad();
    _fetchScene(url, onProgress).then(
      (gltf) => {
        try {
          if (onLoad) onLoad(_cloneGltf(gltf));
        } finally {
          _endLoad();
        }
      },
      (err) => {
        try {
          if (onError) onError(err);
          else console.error(`[gltf-loader] Failed to load ${url}:`, err);
        } finally {
          _endLoad();
        }
      }
    );
  },

  /**
   * Loads only the AnimationClip[] from a GLB, discarding and disposing its
   * scene geometry/textures immediately. Delivers `{ animations }` to `onLoad`.
   */
  loadAnimations(url, onLoad, onProgress, onError) {
    _beginLoad();
    _fetchAnimations(url, onProgress).then(
      (animations) => {
        try {
          if (onLoad) onLoad({ animations });
        } finally {
          _endLoad();
        }
      },
      (err) => {
        try {
          if (onError) onError(err);
          else console.error(`[gltf-loader] Failed to load animations ${url}:`, err);
        } finally {
          _endLoad();
        }
      }
    );
  },

  setCrossOrigin(val) {
    _rawLoader.setCrossOrigin(val);
    return this;
  },

  setDRACOLoader(loader) {
    _rawLoader.setDRACOLoader(loader);
    return this;
  },
};
