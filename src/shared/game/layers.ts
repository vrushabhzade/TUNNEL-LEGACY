import type { RockLayerId } from './types.ts';

export type LayerDefinition = {
  id: RockLayerId;
  name: string;
  minRow: number;
  description: string;
  gemMin: number;
  gemMax: number;
  weights: {
    empty: number;
    gems: number;
    relic: number;
    gas: number;
    cave_in: number;
  };
};

export const ROCK_LAYERS: readonly LayerDefinition[] = [
  {
    id: 0,
    name: 'Topsoil & Shale',
    minRow: 0,
    description: 'Soft timbered earth warmed by surface drafts.',
    gemMin: 1,
    gemMax: 3,
    weights: {
      empty: 42,
      gems: 32,
      relic: 4,
      gas: 12,
      cave_in: 10,
    },
  },
  {
    id: 1,
    name: 'Copper Vein',
    minRow: 20,
    description: 'Damp limestone veined with verdigris and pockets of firedamp.',
    gemMin: 2,
    gemMax: 4,
    weights: {
      empty: 36,
      gems: 34,
      relic: 6,
      gas: 14,
      cave_in: 10,
    },
  },
  {
    id: 2,
    name: 'Obsidian Seam',
    minRow: 40,
    description: 'Glassy volcanic slate hiding rich caches under unstable roofs.',
    gemMin: 3,
    gemMax: 5,
    weights: {
      empty: 32,
      gems: 34,
      relic: 8,
      gas: 14,
      cave_in: 12,
    },
  },
  {
    id: 3,
    name: 'Crystal Cavern',
    minRow: 60,
    description: 'Resonant geode chambers humming with deep earth heat.',
    gemMin: 4,
    gemMax: 7,
    weights: {
      empty: 28,
      gems: 36,
      relic: 10,
      gas: 13,
      cave_in: 13,
    },
  },
] as const;

export function getLayerForRow(row: number): LayerDefinition {
  if (row >= 60) return ROCK_LAYERS[3]!;
  if (row >= 40) return ROCK_LAYERS[2]!;
  if (row >= 20) return ROCK_LAYERS[1]!;
  return ROCK_LAYERS[0]!;
}

const RELIC_ADJECTIVES = [
  'Amber',
  'Ashen',
  'Brass',
  'Cinder',
  'Cobalt',
  'Copper',
  'Dusk',
  'Elder',
  'Flint',
  'Gilded',
  'Hollow',
  'Iron',
  'Mossy',
  'Ochre',
  'Rusty',
  'Sunken',
] as const;

const RELIC_MATERIALS = [
  'Basalt',
  'Bronze',
  'Coal',
  'Crystal',
  'Granite',
  'Quartz',
  'Shale',
  'Silver',
  'Slate',
  'Tin',
] as const;

const RELIC_NOUNS = [
  'Bell',
  'Canary',
  'Chisel',
  'Compass',
  'Crown',
  'Flask',
  'Goggles',
  'Key',
  'Lantern',
  'Locket',
  'Pick',
  'Whistle',
] as const;

export function buildRelicName(hashValue: number): string {
  const adj = RELIC_ADJECTIVES[hashValue % RELIC_ADJECTIVES.length]!;
  const mat =
    RELIC_MATERIALS[Math.floor(hashValue / 17) % RELIC_MATERIALS.length]!;
  const noun =
    RELIC_NOUNS[Math.floor(hashValue / 251) % RELIC_NOUNS.length]!;
  return `${adj} ${mat} ${noun}`;
}
