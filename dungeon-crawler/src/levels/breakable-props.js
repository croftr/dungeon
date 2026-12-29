// ─────────────────────────────────────────────────────────────────────────────
//  BREAKABLE DUNGEON PROPS CATALOG
//  Reusable decorative dungeon props that can be clicked to inspect and
//  smashed with a normal weapon attack into a persistent altered state.
//  Usage in any level's objects.js:
//    import { addBreakablePropPreset } from '../breakable-props.js';
//    addBreakablePropPreset(ctx, 'barrels', col, row, rotY, { offsetX: 0.2 });
// ─────────────────────────────────────────────────────────────────────────────

export const BREAKABLE_PROPS = {
    barrels: {
        intactPath: '/items/props/dungeon-barrels.glb',
        smashedPath: '/items/props/dungeon-barrels-smashed.glb',
        scale: 0.72,
        smashedScale: 0.72,
        offsetY: 0.40,
        smashedOffsetY: 0.36,
        hitsToBreak: 2,
        hitSound: '/sounds/prop-hit-wood.mp3',
        inspectText: 'Empty wooden barrels.',
        smashedInspectText: 'Smashed-up barrels and splintered rubble.',
        smashMessage: 'You smash the barrels to splinters!',
        smashSound: '/sounds/barrel-smash.mp3',
    },
    headOnSpike: {
        intactPath: '/items/props/head-on-spike.glb',
        smashedPath: '/items/props/head-on-spike-smashed.glb',
        scale: 0.78,
        smashedScale: 0.56,
        offsetY: 0.74,
        smashedOffsetY: 0.53,
        hitsToBreak: 3,
        hitSound: '/sounds/prop-hit-metal.mp3',
        inspectText: 'A grotesque severed monster head impaled on a rusty iron spike.',
        smashedInspectText: 'A bent iron spike. The severed head lies in a dark puddle on the stones.',
        smashMessage: 'You knock the monster head clean off the spike!',
        smashSound: '/sounds/head-spike-hit.mp3',
    },
    slimeBlob: {
        intactPath: '/items/props/slime-blob.glb',
        smashedPath: '/items/props/slime-blob-popped.glb',
        scale: 0.62,
        smashedScale: 0.62,
        offsetY: 0.49,
        smashedOffsetY: 0.36,
        hitsToBreak: 1,
        inspectText: 'A bloated, quivering sac of toxic green slime with bones suspended inside.',
        smashedInspectText: 'A popped puddle of foul green ooze and ruptured membrane.',
        smashMessage: 'The slime sac bursts in a spray of foul ooze!',
        smashSound: '/sounds/slime-pop.mp3',
    },
    rustyCage: {
        intactPath: '/items/props/rusty-cage.glb',
        smashedPath: '/items/props/rusty-cage-smashed.glb',
        scale: 0.88,
        smashedScale: 0.65,
        offsetY: 0.84,
        smashedOffsetY: 0.48,
        hitsToBreak: 4,
        hitSound: '/sounds/prop-hit-metal.mp3',
        inspectText: 'A corroded iron cage holding the grim remains of a forgotten prisoner.',
        smashedInspectText: 'Collapsed rusty iron bars and scattered bones.',
        smashMessage: 'The rusty cage collapses in a clatter of iron and bone!',
        smashSound: '/sounds/cage-smash.mp3',
    },
    cratesAndUrns: {
        intactPath: '/items/props/dungeon-crates.glb',
        smashedPath: '/items/props/dungeon-crates-smashed.glb',
        scale: 0.68,
        smashedScale: 0.72,
        offsetY: 0.50,
        smashedOffsetY: 0.29,
        hitsToBreak: 2,
        hitSound: '/sounds/prop-hit-wood.mp3',
        inspectText: 'Old wooden supply crates and cracked clay urns. They appear empty.',
        smashedInspectText: 'Shattered crate planks and broken clay shards.',
        smashMessage: 'You smash the crates and urns into rubble!',
        smashSound: '/sounds/crate-urn-smash.mp3',
    },
    iceCrystal: {
        intactPath: '/items/props/ice-crystal.glb',
        smashedPath: '/items/props/ice-crystal-smashed.glb',
        scale: 0.68,
        smashedScale: 0.72,
        offsetY: 0.62,
        smashedOffsetY: 0.16,
        hitsToBreak: 2,
        hitSound: '/sounds/prop-hit-ice.mp3',
        inspectText: 'A jagged cluster of glowing frost crystals humming with bitter cold.',
        smashedInspectText: 'Glittering shards of shattered ice scattered across the stone.',
        smashMessage: 'The ice crystals shatter into glittering shards!',
        smashSound: '/sounds/ice-crystal-smash.mp3',
    },
    fungusPod: {
        intactPath: '/items/props/fungus-pod.glb',
        smashedPath: '/items/props/fungus-pod-smashed.glb',
        scale: 0.74,
        smashedScale: 0.68,
        offsetY: 0.44,
        smashedOffsetY: 0.38,
        hitsToBreak: 1,
        inspectText: 'A bulbous bioluminescent fungus pod pulsing softly in the damp.',
        smashedInspectText: 'A ruptured fungus pod leaking dim spores onto the moss.',
        smashMessage: 'The giant fungus pod bursts in a cloud of spores!',
        smashSound: '/sounds/fungus-pod-smash.mp3',
    },
    skullTotem: {
        intactPath: '/items/props/skull-totem.glb',
        smashedPath: '/items/props/skull-totem-smashed.glb',
        scale: 0.72,
        smashedScale: 0.72,
        offsetY: 0.60,
        smashedOffsetY: 0.32,
        hitsToBreak: 3,
        hitSound: '/sounds/prop-hit-bone.mp3',
        inspectText: 'A grim crypt totem of stacked skulls and bound bones.',
        smashedInspectText: 'A shattered heap of dry bones and cracked skulls.',
        smashMessage: 'The skull totem collapses in a clatter of dry bones!',
        smashSound: '/sounds/skull-totem-smash.mp3',
    },
    stoneUrn: {
        intactPath: '/items/props/stone-urn.glb',
        smashedPath: '/items/props/stone-urn-smashed.glb',
        scale: 0.74,
        smashedScale: 0.68,
        offsetY: 0.70,
        smashedOffsetY: 0.37,
        hitsToBreak: 2,
        hitSound: '/sounds/prop-hit-stone.mp3',
        inspectText: 'An ancient cracked stone funeral urn resting on a runed pedestal.',
        smashedInspectText: 'Crumbled stone urn fragments and grey funeral ash.',
        smashMessage: 'The stone funeral urn shatters into dusty rubble!',
        smashSound: '/sounds/stone-urn-smash.mp3',
    },
    bloodBrazier: {
        intactPath: '/items/props/blood-brazier.glb',
        smashedPath: '/items/props/blood-brazier-smashed.glb',
        scale: 0.72,
        smashedScale: 0.72,
        offsetY: 0.42,
        smashedOffsetY: 0.24,
        hitsToBreak: 3,
        hitSound: '/sounds/prop-hit-metal.mp3',
        inspectText: 'A blackened iron and obsidian brazier smouldering with crimson embers.',
        smashedInspectText: 'A toppled iron brazier, shattered obsidian, and dying embers.',
        smashMessage: 'The blood brazier crashes down in a shower of dark ash!',
        smashSound: '/sounds/blood-brazier-smash.mp3',
    },
    tortureRack: {
        intactPath: '/items/props/torture-rack.glb',
        smashedPath: '/items/props/torture-rack-smashed.glb',
        scale: 0.78,
        smashedScale: 0.68,
        offsetY: 0.74,
        smashedOffsetY: 0.47,
        hitsToBreak: 3,
        hitSound: '/sounds/prop-hit-wood.mp3',
        inspectText: 'A blood-stained timber and iron torture rack draped in heavy chains.',
        smashedInspectText: 'Splintered rack beams, snapped chains, and bent iron spikes.',
        smashMessage: 'The torture rack collapses into splintered wood and broken chains!',
        smashSound: '/sounds/torture-rack-smash.mp3',
    },
};

/**
 * Spawns a breakable prop from `BREAKABLE_PROPS` using a level's spawn context.
 */
export function addBreakablePropPreset(ctx, presetId, col, row, rotY = 0, overrides = {}) {
    const preset = BREAKABLE_PROPS[presetId];
    if (!preset) {
        console.warn(`[breakable-props] Unknown preset "${presetId}"`);
        return null;
    }
    const { intactPath, smashedPath, ...defaults } = preset;
    return ctx.addBreakableProp(
        ctx.group,
        ctx.loader,
        col,
        row,
        rotY,
        intactPath,
        smashedPath,
        { ...defaults, ...overrides }
    );
}
