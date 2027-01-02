// ─────────────────────────────────────────────────────────────────────────────
//  CORPSE TYPES REGISTRY
//  Maps monster types/families to dedicated floor corpse GLB models, material
//  treatments, and looting sound effects.
// ─────────────────────────────────────────────────────────────────────────────

const BONE_PILE_GLB = '/items/Meshy_AI_Bone_pile_0221211647_texture.glb';

// ── Corpse Type Definitions ──────────────────────────────────────────────────

export const CORPSE_TYPES = {
    bone: {
        id: 'bone',
        label: 'Bone Pile',
        modelPath: BONE_PILE_GLB,
        scale: 0.27,
        offsetY: 0.035,
        sound: 'bone',
    },
    greenskin: {
        id: 'greenskin',
        label: 'Greenskin Remains',
        modelPath: '/items/corpses/greenskin.glb',
        targetSize: 0.48,
        autoGround: true,
        offsetY: 0.01,
        sound: 'greenskin',
    },
    slime: {
        id: 'slime',
        label: 'Ooze Puddle',
        modelPath: '/items/props/slime-blob-popped.glb',
        scale: 0.32,
        offsetY: 0.18,
        emissive: 0x1b4d12,
        emissiveIntensity: 0.25,
        roughness: 0.2,
        sound: 'slime',
    },
    demon: {
        id: 'demon',
        label: 'Demon Ashes & Horns',
        modelPath: '/items/corpses/demon.glb',
        targetSize: 0.57,
        autoGround: true,
        offsetY: 0.01,
        sound: 'demon',
    },
    ice: {
        id: 'ice',
        label: 'Shattered Ice Shards',
        modelPath: '/items/props/ice-crystal-smashed.glb',
        scale: 0.38,
        offsetY: 0.0,
        tint: 0xc8f0ff,
        emissive: 0x1b5c80,
        emissiveIntensity: 0.35,
        roughness: 0.15,
        sound: 'ice',
    },
    fire: {
        id: 'fire',
        label: 'Smoldering Embers',
        modelPath: '/items/corpses/fire.glb',
        targetSize: 0.53,
        autoGround: true,
        offsetY: 0.01,
        sound: 'fire',
    },
    iron: {
        id: 'iron',
        label: 'Iron Scrap',
        modelPath: '/items/corpses/iron.glb',
        targetSize: 0.55,
        autoGround: true,
        offsetY: 0.01,
        sound: 'iron',
    },
    giant: {
        id: 'giant',
        label: 'Giant Bones',
        modelPath: '/items/corpses/giant.glb',
        targetSize: 0.70,
        autoGround: true,
        offsetY: 0.01,
        sound: 'giant',
    },
    aquatic: {
        id: 'aquatic',
        label: 'Scaled Remains',
        modelPath: '/items/corpses/aquatic.glb',
        targetSize: 0.55,
        autoGround: true,
        offsetY: 0.01,
        sound: 'aquatic',
    },
    ancient: {
        id: 'ancient',
        label: 'Splintered Wood & Roots',
        modelPath: '/items/corpses/ancient.glb',
        targetSize: 0.59,
        autoGround: true,
        offsetY: 0.01,
        sound: 'ancient',
    },
    fungal: {
        id: 'fungal',
        label: 'Collapsed Spores',
        modelPath: '/items/props/fungus-pod-smashed.glb',
        scale: 0.32,
        offsetY: 0.18,
        emissive: 0x224a2a,
        emissiveIntensity: 0.25,
        sound: 'fungal',
    },
    ice_fungal: {
        id: 'ice_fungal',
        label: 'Frozen Spores',
        modelPath: '/items/props/fungus-pod-smashed.glb',
        scale: 0.32,
        offsetY: 0.18,
        tint: 0x8be4ff,
        emissive: 0x1c6b8c,
        emissiveIntensity: 0.4,
        sound: 'ice',
    },
    avian: {
        id: 'avian',
        label: 'Feathered Remains',
        modelPath: '/items/corpses/avian.glb',
        targetSize: 0.45,
        autoGround: true,
        offsetY: 0.01,
        sound: 'avian',
    },
};

// Monster-name overrides for monsters that differ from their family default
// (e.g. ice vs fire vs iron elementals, swamp slime vs scaled aquatic).
const NAME_CORPSE_OVERRIDES = {
    'swamp monster': 'slime',
    'iceman': 'ice',
    'ice troll': 'ice',
    'flame spawn': 'fire',
    'inferno warlord': 'fire',
    'iron warden': 'iron',
    'ice mushroom': 'ice_fungal',
};

// Default corpse type per monster family
const FAMILY_CORPSE_MAP = {
    undead: 'bone',
    goblinoid: 'greenskin',
    demon: 'demon',
    elemental: 'fire',
    aquatic: 'aquatic',
    ancient: 'ancient',
    ogre: 'giant',
    giant: 'giant',
    fungal: 'fungal',
    avian: 'avian',
};

/**
 * Resolves a monster object (or definition) to a corpse type id in CORPSE_TYPES.
 */
export function resolveCorpseType(monster) {
    if (!monster) return 'bone';
    if (typeof monster === 'string') {
        if (CORPSE_TYPES[monster]) return monster;
        const lower = monster.toLowerCase();
        if (NAME_CORPSE_OVERRIDES[lower]) return NAME_CORPSE_OVERRIDES[lower];
        if (FAMILY_CORPSE_MAP[lower]) return FAMILY_CORPSE_MAP[lower];
        return 'bone';
    }
    if (monster.corpseType && CORPSE_TYPES[monster.corpseType]) {
        return monster.corpseType;
    }
    if (typeof monster.name === 'string') {
        const override = NAME_CORPSE_OVERRIDES[monster.name.toLowerCase()];
        if (override && CORPSE_TYPES[override]) return override;
    }
    if (typeof monster.family === 'string') {
        const famType = FAMILY_CORPSE_MAP[monster.family.toLowerCase()];
        if (famType && CORPSE_TYPES[famType]) return famType;
    }
    return 'bone';
}

/**
 * Returns the corpse configuration object for a given corpseType id (defaults to 'bone').
 */
export function getCorpseConfig(corpseType) {
    return CORPSE_TYPES[corpseType] || CORPSE_TYPES.bone;
}

/**
 * Clones materials on a loaded corpse GLB and applies tint / emissive /
 * roughness / metalness overrides plus high-quality texture filtering.
 */
export function applyCorpseMaterialStyle(model, config, THREE) {
    const needsClone = config.tint != null || config.emissive != null ||
        config.roughness != null || config.metalness != null;

    model.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const applyToMat = (orig) => {
            const mat = needsClone && typeof orig.clone === 'function' ? orig.clone() : orig;
            if (config.tint != null && mat.color) {
                mat.color.setHex(config.tint);
            }
            if (config.emissive != null && mat.emissive) {
                mat.emissive.setHex(config.emissive);
                if (config.emissiveIntensity != null) {
                    mat.emissiveIntensity = config.emissiveIntensity;
                }
            }
            if (config.roughness != null && 'roughness' in mat) {
                mat.roughness = config.roughness;
            }
            if (config.metalness != null && 'metalness' in mat) {
                mat.metalness = config.metalness;
            }
            ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach((mapName) => {
                if (mat[mapName]) {
                    mat[mapName].magFilter = THREE.LinearFilter;
                    mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                    mat[mapName].anisotropy = 16;
                }
            });
            return mat;
        };

        child.material = Array.isArray(child.material)
            ? child.material.map(applyToMat)
            : applyToMat(child.material);
    });
}
