import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import MONSTERS from '../src/data/monsters.json';
import {
    CORPSE_TYPES,
    resolveCorpseType,
    getCorpseConfig,
    applyCorpseMaterialStyle,
    buildCorpseAccents,
} from '../src/corpse-types.js';

describe('corpse-types', () => {
    it('maps every monster in monsters.json to a valid corpse type', () => {
        for (const [id, def] of Object.entries(MONSTERS)) {
            const type = resolveCorpseType(def);
            expect(CORPSE_TYPES[type], `Invalid corpseType "${type}" for monster "${id}"`).toBeDefined();
        }
    });

    it('maps specific monster categories to their expected corpse types', () => {
        expect(resolveCorpseType(MONSTERS.skeletonWarrior)).toBe('bone');
        expect(resolveCorpseType(MONSTERS.mummy)).toBe('bone');
        expect(resolveCorpseType(MONSTERS.zombie)).toBe('bone');

        expect(resolveCorpseType(MONSTERS.goblin)).toBe('greenskin');
        expect(resolveCorpseType(MONSTERS.orc_warrior)).toBe('greenskin');
        expect(resolveCorpseType(MONSTERS.night_goblin)).toBe('greenskin');

        expect(resolveCorpseType(MONSTERS.swamp_monster)).toBe('slime');

        expect(resolveCorpseType(MONSTERS.demon)).toBe('demon');
        expect(resolveCorpseType(MONSTERS.demon_spawn)).toBe('demon');
        expect(resolveCorpseType(MONSTERS.demon_ogre)).toBe('demon');

        expect(resolveCorpseType(MONSTERS.iceman)).toBe('ice');
        expect(resolveCorpseType(MONSTERS.flame_spawn)).toBe('fire');
        expect(resolveCorpseType(MONSTERS.inferno_warlord)).toBe('fire');
        expect(resolveCorpseType(MONSTERS.iron_warden)).toBe('iron');

        expect(resolveCorpseType(MONSTERS.ogre)).toBe('giant');
        expect(resolveCorpseType(MONSTERS.minotaur)).toBe('giant');
        expect(resolveCorpseType(MONSTERS.giant)).toBe('giant');

        expect(resolveCorpseType(MONSTERS.crocodile_warrior)).toBe('aquatic');
        expect(resolveCorpseType(MONSTERS.aqua_man)).toBe('aquatic');
        expect(resolveCorpseType(MONSTERS.lizardMan)).toBe('aquatic');

        expect(resolveCorpseType(MONSTERS.treekin)).toBe('ancient');
        expect(resolveCorpseType(MONSTERS.treeman)).toBe('ancient');

        expect(resolveCorpseType(MONSTERS.mushroom)).toBe('fungal');
        expect(resolveCorpseType(MONSTERS.ice_mushroom)).toBe('ice_fungal');

        expect(resolveCorpseType(MONSTERS.crow_wizard)).toBe('avian');
        expect(resolveCorpseType(MONSTERS.summoned_crow)).toBe('avian');
    });

    it('falls back to bone for unknown or missing monsters', () => {
        expect(resolveCorpseType(null)).toBe('bone');
        expect(resolveCorpseType({})).toBe('bone');
        expect(resolveCorpseType({ family: 'unknown_family', name: 'Mystery' })).toBe('bone');
    });

    it('references existing GLB assets in public/ for every corpse type', () => {
        const publicDir = path.resolve(process.cwd(), 'public');
        for (const [id, cfg] of Object.entries(CORPSE_TYPES)) {
            const relPath = cfg.modelPath.replace(/^\//, '');
            const fullPath = path.join(publicDir, relPath);
            expect(fs.existsSync(fullPath), `Missing model for "${id}": ${fullPath}`).toBe(true);
        }
    });

    it('builds valid procedural accent groups for all non-default corpse types', () => {
        for (const [id, cfg] of Object.entries(CORPSE_TYPES)) {
            const accents = buildCorpseAccents(id, THREE);
            if (cfg.accentBuilder) {
                expect(accents).toBeInstanceOf(THREE.Group);
                let meshCount = 0;
                accents.traverse((child) => {
                    if (child.isMesh) meshCount++;
                });
                expect(meshCount, `Expected procedural meshes for "${id}"`).toBeGreaterThan(0);
            } else {
                expect(accents).toBeNull();
            }
        }
    });

    it('clones materials when applying tint/emissive without mutating the original', () => {
        const origMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), origMat);
        const group = new THREE.Group();
        group.add(mesh);

        const cfg = getCorpseConfig('demon');
        applyCorpseMaterialStyle(group, cfg, THREE);

        expect(mesh.material).not.toBe(origMat);
        expect(origMat.color.getHex()).toBe(0xffffff);
        expect(mesh.material.color.getHex()).toBe(cfg.tint);
        expect(mesh.material.emissive.getHex()).toBe(cfg.emissive);
    });
});
