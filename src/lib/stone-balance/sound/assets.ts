// Rock Balancing sound (RB3) — the recordings and their licence records.
// All are Freesound CC0 1.0 (no attribution needed; usable on the web and in a paid app),
// each checked on its own Freesound page on 2026-12-08 and picked by ear on the candidate page.
// Cuts: single hits and bird phrases were cut from the Freesound previews (hits as WAV so the hit
// starts at once; phrases as AAC). baseGain evens out their levels (hits to about −12 dB peak).

import type { PairKind } from './mapping';

export interface AudioLicence {
  freesoundId: number;
  title: string;
  author: string;
  licence: 'CC0 1.0';
  page: string;
}

export interface AudioAsset {
  id: string;
  file: string;
  baseGain: number;
  source: AudioLicence;
}

const fs = (freesoundId: number, title: string, author: string): AudioLicence => ({
  freesoundId, title, author, licence: 'CC0 1.0', page: `https://freesound.org/people/${author}/sounds/${freesoundId}/`,
});

const STONE_HIT = fs(350750, 'stonehit1.wav', 'aerror');
const ROCK_ON_WOOD = fs(319228, 'Single Rock hitting wood 2.wav', 'worthahep88');
const LOG_KNOCK = fs(522111, 'log-wood-timber-knock-hit.wav', 'LeavidenceDesign');
const SCRAPE = fs(321488, 'Scraping Stone', 'dslrguide');
const WREN = fs(125423, '110714_wren.wav', 'Andy_Gardner');

export const AUDIO_BASE = '/audio/rock-balancing/';

/** River environment (RB4 will add others through the same profile shape). */
export const RIVER_PROFILE = {
  environmentId: 'river',
  water: { id: 'ambient_river_001', file: 'river.mp3', baseGain: 1, source: fs(446019, 'Gentle Stream Natural Stream Sound', 'BurghRecords') },
  wind: { id: 'ambient_wind_001', file: 'wind.mp3', baseGain: 0.22, source: fs(454360, 'wind light calm soft breeze deep big gusty.flac', 'kyles') },
  birds: [
    { id: 'ambient_bird_001', file: 'bird-1.m4a', baseGain: 0.92, source: WREN },
    { id: 'ambient_bird_002', file: 'bird-2.m4a', baseGain: 0.71, source: WREN },
    { id: 'ambient_bird_003', file: 'bird-3.m4a', baseGain: 0.85, source: WREN },
    { id: 'ambient_bird_004', file: 'bird-4.m4a', baseGain: 0.49, source: WREN },
  ],
  /** One bird phrase every 8–25 s. */
  birdGap: [8, 25] as const,
} satisfies { environmentId: string; water: AudioAsset; wind: AudioAsset; birds: AudioAsset[]; birdGap: readonly [number, number] };

export const IMPACTS: Record<PairKind, AudioAsset[]> = {
  'stone-stone': [
    { id: 'impact_stone_stone_001', file: 'stone-stone-1.wav', baseGain: 0.26, source: STONE_HIT },
    { id: 'impact_stone_stone_002', file: 'stone-stone-2.wav', baseGain: 0.44, source: STONE_HIT },
    { id: 'impact_stone_stone_003', file: 'stone-stone-3.wav', baseGain: 0.91, source: STONE_HIT },
  ],
  'stone-wood': [{ id: 'impact_stone_wood_001', file: 'stone-wood-1.wav', baseGain: 1.8, source: ROCK_ON_WOOD }],
  'wood-wood': [{ id: 'impact_wood_wood_001', file: 'wood-wood-1.wav', baseGain: 0.73, source: LOG_KNOCK }],
};

export const SLIDE: AudioAsset = { id: 'friction_stone_001', file: 'scrape-1.m4a', baseGain: 0.77, source: SCRAPE };

// ── Ambient profiles (RB4-S5): one sound set per environment ─────────────────────────────────────
// Owner picks on the listening page, 2026-12-10. Files, cuts, hashes and licence records:
// public/audio/rock-balancing/env/manifest.json. Every new source is CC0 1.0 (checked on its own page 2026-12-10).
//
// Levels: loadRecordingLoop evens every loop to the same RMS, which is not the same loudness for every sound
// (low wind and surf carry more RMS per LUFS). baseGain undoes that, measured on the cut files, so each file sits
// where the Owner heard it on the listening page (each file at −24 LUFS there), and the loudest new setting (ocean)
// sits about as loud as the river: baseGain = 10^((−11.8 − LUFS after RMS evening) / 20).
// gain is the Owner's slider value from that page. The visitor's water and wind sliders still scale main and aux.

export type AmbientProfileId = 'river' | 'ocean' | 'mountain' | 'rain' | 'moon';

export interface AmbientTrack {
  asset: AudioAsset;
  /** Owner-chosen level of this layer (listening page), on top of asset.baseGain. */
  gain: number;
}

export interface AmbientProfile {
  id: AmbientProfileId;
  /** Main bed (the water slider) and optional second bed (the wind slider). Both loop. */
  main: AmbientTrack;
  aux: AmbientTrack | null;
  /** Bird phrases now and then (river only). */
  birds: AudioAsset[];
  birdGap: readonly [number, number];
  /** Slider names for the two beds. */
  labels: { main: { ko: string; en: string }; aux: { ko: string; en: string } | null };
  /** Crossfade from the previous set once this one has decoded. */
  transitionMs: number;
}

const envAsset = (id: string, file: string, baseGain: number, source: AudioLicence): AudioAsset => ({ id, file: `env/${file}`, baseGain, source });

const OCEAN_WAVES = fs(578524, 'Calm ocean waves', 'SamsterBirdies');
const OCEAN_WIND = fs(659004, 'Wind at Ocean shore.', 'Tom_Kaszuba');
const LAKE = fs(614299, 'Gentle waves on a lake', 'TheFlyFishingFilmmaker');
const RAIN = fs(865323, 'RAINVege_Forest.Drops On Grass,Bushes,Ferns And Leaves.Stable_EM', 'newlocknew');
const DRIPS = fs(249927, 'gully with water drips', 'launemax');
const CRICKETS = fs(245834, 'Crickets Night 2', 'PhilllChabbb');

const TRANSITION_MS = 1500;
const label = (ko: string, en: string) => ({ ko, en });

export const AMBIENT_PROFILES: Record<AmbientProfileId, AmbientProfile> = {
  river: {
    id: 'river',
    main: { asset: RIVER_PROFILE.water, gain: 1 },
    aux: { asset: RIVER_PROFILE.wind, gain: 1 },
    birds: RIVER_PROFILE.birds,
    birdGap: RIVER_PROFILE.birdGap,
    labels: { main: label('물소리', 'Water'), aux: label('바람', 'Wind') },
    transitionMs: TRANSITION_MS,
  },
  ocean: {
    id: 'ocean',
    main: { asset: envAsset('ambient_ocean_waves_001', 'ocean-waves.mp3', 1.58, OCEAN_WAVES), gain: 0.65 },
    aux: { asset: envAsset('ambient_ocean_wind_001', 'ocean-wind.mp3', 2.04, OCEAN_WIND), gain: 0.2 },
    birds: [], birdGap: [0, 0],
    labels: { main: label('파도', 'Waves'), aux: label('바닷바람', 'Sea wind') },
    transitionMs: TRANSITION_MS,
  },
  mountain: {
    id: 'mountain',
    main: { asset: envAsset('ambient_lake_001', 'mountain-lake.mp3', 2.02, LAKE), gain: 0.45 },
    // The river wind recording (#454360), cut shorter for this setting.
    aux: { asset: envAsset('ambient_mountain_wind_001', 'mountain-wind.mp3', 4.9, RIVER_PROFILE.wind.source), gain: 0.2 },
    birds: [], birdGap: [0, 0],
    labels: { main: label('호수 물결', 'Lake'), aux: label('산들바람', 'Breeze') },
    transitionMs: TRANSITION_MS,
  },
  rain: {
    id: 'rain',
    main: { asset: envAsset('ambient_rain_001', 'rain-leaves.mp3', 1.36, RAIN), gain: 0.6 },
    aux: { asset: envAsset('ambient_drips_001', 'rain-drips.mp3', 1.38, DRIPS), gain: 0.2 },
    birds: [], birdGap: [0, 0],
    labels: { main: label('빗소리', 'Rain'), aux: label('물방울', 'Drips') },
    transitionMs: TRANSITION_MS,
  },
  moon: {
    id: 'moon',
    main: { asset: envAsset('ambient_crickets_001', 'moon-crickets.mp3', 1.33, CRICKETS), gain: 0.3 },
    // No second bed: the night-lake recording (#442491) was dropped after the Owner's listening check (S5 approval,
    // it sounded like distant voices).
    aux: null,
    birds: [], birdGap: [0, 0],
    labels: { main: label('풀벌레', 'Crickets'), aux: null },
    transitionMs: TRANSITION_MS,
  },
};

/** The recordings a profile plays, for the on-screen credits. */
export function profileSources(id: AmbientProfileId | null): AudioLicence[] {
  if (!id) return [];
  const p = AMBIENT_PROFILES[id];
  const list = [p.main.asset.source, p.aux?.asset.source, ...p.birds.map((b) => b.source)].filter((s): s is AudioLicence => !!s);
  return list.filter((s, i) => list.findIndex((o) => o.freesoundId === s.freesoundId) === i);
}

/** Stone and wood sounds, heard in every setting. */
export const OBJECT_SOURCES: AudioLicence[] = [STONE_HIT, ROCK_ON_WOOD, LOG_KNOCK, SCRAPE];

/** Every recording the studio can play (licence check). */
export const ALL_SOURCES: AudioLicence[] = [
  RIVER_PROFILE.water.source, RIVER_PROFILE.wind.source, WREN, STONE_HIT, ROCK_ON_WOOD, LOG_KNOCK, SCRAPE,
  OCEAN_WAVES, OCEAN_WIND, LAKE, RAIN, DRIPS, CRICKETS,
];
