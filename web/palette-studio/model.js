// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pierre Thomain

import { cosinePaletteEntries, defaultCosineCoeffs, paletteSlug, scalePaletteSaturation } from './palette.js';

export const DEFAULT_NAME = 'Untitled palette';
const APP_SATURATION_SCALE = 0.6;
export const APP_SATURATION_PERCENT = Math.round(APP_SATURATION_SCALE * 100);
const APP_SATURATION_SUFFIX = ` (${APP_SATURATION_PERCENT}% saturation)`;

export const COEFFICIENTS = [
    { key: 'a', title: 'Base', description: 'Base brightness of each color channel.', min: 0, max: 1, step: 0.01 },
    { key: 'b', title: 'Amplitude', description: 'How far each channel swings from its base.', min: 0, max: 1, step: 0.01 },
    { key: 'c', title: 'Cycles', description: 'Color cycles across the palette.', min: 0, max: 4, step: 0.01 },
    { key: 'd', title: 'Phase', description: 'Starting position of each channel in its cycle.', min: 0, max: 1, step: 0.01 },
];

export const SCANDI_VIBRANT_PRESET_IDS = [
    "fir-and-brass-vibrant",
    "winter-dusk-vibrant",
    "juniper-mist-vibrant",
];
export const TRADITIONAL_PRESET_IDS = [
    "holly-and-gold",
    "velvet-ribbon",
    "lantern-pine",
    "midnight-bells",
    "winter-berries",
    "christmas-eve",
];
export const PRESET_GROUPS = [
    { id: 'traditional', name: 'Traditional Christmas' },
    { id: 'vibrant', name: 'Scandi · Vibrant' },
    { id: 'other', name: 'Other' },
];

// Canonical recipes: the three Vibrant palettes retain their original rounded coefficients.
export const PRESETS = [
    { id: 'classic', name: 'Classic', coeffs: defaultCosineCoeffs() },
    { id: "ocean", name: "Ocean", coeffs: {
        a: [0.2,0.5,0.6], b: [0.2,0.4,0.3], c: [1,1,1], d: [0.2,0.1,0],
    } },
    { id: "candlelight", name: "Candlelight", coeffs: {
        a: [1,0.65,0.4], b: [0,0.32,0.38], c: [1,1,1], d: [0,0,0],
    } },
    { id: "frosted-night", name: "Frosted Night", coeffs: {
        a: [0.48,0.52,0.6], b: [0.52,0.48,0.4], c: [1,1,1], d: [0,0,0],
    } },
    { id: "mulled-wine", name: "Mulled Wine", coeffs: {
        a: [0.65,0.43,0.38], b: [0.35,0.43,0.25], c: [1,1,1], d: [0,0,0.1],
    } },
    { id: "fir-and-brass-vibrant", name: "Fir & Brass (Vibrant)", set: "vibrant", coeffs: {
        a: [0.320318,0.416318,0.096318], b: [0.486025,0.174025,0.030025], c: [1,1,1], d: [0.5,0.5,0.5],
    } },
    { id: "winter-dusk-vibrant", name: "Winter Dusk (Vibrant)", set: "vibrant", coeffs: {
        a: [0.217618,0.337618,0.409618], b: [0.226713,0.250713,0.202713], c: [1,1,1], d: [0.5,0.5,0.5],
    } },
    { id: "juniper-mist-vibrant", name: "Juniper Mist (Vibrant)", set: "vibrant", coeffs: {
        a: [0.234804,0.362804,0.266804], b: [0.129538,0.153538,0.093538], c: [1,1,1], d: [0.5,0.5,0.5],
    } },
    { id: "holly-and-gold", name: "Holly & Gold", set: "traditional", coeffs: {
        a: [0.47169221,0.314080769,0.202153804], b: [0.351837202,0.247340408,0.037741571], c: [1,1,1], d: [0.810887887,0.587008206,0.675012477],
    } },
    { id: "velvet-ribbon", name: "Velvet Ribbon", set: "traditional", coeffs: {
        a: [0.739215686,0.362745098,0.243137255], b: [0.049019608,0.245098039,0.031372549], c: [1,1,1], d: [0.5,0.5,0.5],
    } },
    { id: "lantern-pine", name: "Lantern Pine", set: "traditional", coeffs: {
        a: [0.464705882,0.480392157,0.241176471], b: [0.323529412,0.12745098,0.033333333], c: [1,1,1], d: [0.5,0.5,0.5],
    } },
    { id: "midnight-bells", name: "Midnight Bells", set: "traditional", coeffs: {
        a: [0.443137255,0.394117647,0.311764706], b: [0.345098039,0.21372549,0.037254902], c: [1,1,1], d: [0.5,0.5,0],
    } },
    { id: "winter-berries", name: "Winter Berries", set: "traditional", coeffs: {
        a: [0.394117647,0.149019608,0.280392157], b: [0.296078431,0.031372549,0.068627451], c: [1,1,1], d: [0,0.5,0.5],
    } },
    { id: "christmas-eve", name: "Christmas Eve", set: "traditional", coeffs: {
        a: [0.34248366,0.380392157,0.277124183], b: [0.446446854,0.248310967,0.081550191], c: [1,1,1], d: [0.324450168,0.267630746,0.588436481],
    } },
];

// Fixed 16 samples of CRGBPalette16(Rainbow_gp), generated with FastLED 3.10.3.
// This is the library RAINBOW_PALETTE, not the cosine Classic recipe.
export const RAINBOW_PRESET = {
    id: 'rainbow', name: 'Rainbow', type: 'fixed',
    entries: [[255,0,0],[213,42,0],[171,85,0],[171,85,0],[171,171,0],[171,171,0],[0,255,0],[0,255,0],[0,171,85],[0,171,85],[0,0,255],[0,0,255],[85,0,171],[85,0,171],[171,0,85],[171,0,85]],
};

// Mirrors LED-Segments-Specs/src/lightbox/config/LightboxPaletteConfig.h.
// Keep these visible IDs and weights aligned when the app's active pool changes.
// Canonical PRESETS and StudioPalettes.h also retain recipes used outside that pool.
export const APP_PRESET_IDS = [
    ...SCANDI_VIBRANT_PRESET_IDS, ...TRADITIONAL_PRESET_IDS, 'mulled-wine', 'rainbow',
];
export const APP_PRESETS = APP_PRESET_IDS.map(id => {
    const preset = id === 'rainbow' ? RAINBOW_PRESET : PRESETS.find(item => item.id === id);
    if (!preset) throw new Error('Missing active app palette: ' + id);
    return {
        ...preset,
        displayName: preset.name + APP_SATURATION_SUFFIX,
        type: preset.type ?? 'cosine',
        weight: id === 'rainbow' ? 10 : 4,
    };
});
export const APP_PALETTE_TOTAL_WEIGHT = APP_PRESETS.reduce((sum, preset) => sum + preset.weight, 0);

export function createPresetDocument(preset) {
    const active = APP_PRESET_IDS.includes(preset.id);
    const saturationScale = active ? APP_SATURATION_SCALE : 1;
    const name = active ? preset.name + APP_SATURATION_SUFFIX : preset.name;
    return preset.type === 'fixed'
        ? createFixedPaletteDocument(name, scalePaletteSaturation(preset.entries, saturationScale))
        : createPaletteDocument(name, preset.coeffs, saturationScale);
}

// Used only to migrate exact saved selections; these are not visible or firmware presets.
const RETIRED_PRESET_COEFFICIENTS = [
    { name: 'Deep Forest', coeffs: {
        a: [0.24, 0.37, 0.08], b: [0.16, 0.13, 0.01], c: [1, 1, 1], d: [0.5, 0, 0.5],
    } },
    { name: 'Ember', coeffs: {
        a: [0.6, 0.25, 0.08], b: [0.4, 0.25, 0.08], c: [1, 1, 1], d: [0, 0.1, 0.2],
    } },
    { name: 'Monochrome', coeffs: {
        a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1, 1, 1], d: [0, 0, 0],
    } },
    { name: 'Candy Cane', coeffs: {
        a: [1, 0.5, 0.5], b: [0, 1, 1], c: [2, 2, 2], d: [0, 0, 0],
    } },
    { name: 'Holly & Pine', coeffs: {
        a: [0, 0, 0], b: [1, 0.6, 0.04], c: [1, 1, 1], d: [0, 0.5, 0.5],
    } },
];

export function validateCoeffs(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new TypeError('Coefficients must be an object with a, b, c and d RGB triples.');
    }
    const normalized = {};
    for (const { key, min, max } of COEFFICIENTS) {
        const values = input[key];
        if (!Array.isArray(values) || values.length !== 3) {
            throw new TypeError(`Coefficient ${key} must contain exactly three numbers.`);
        }
        normalized[key] = Array.from(values, value => {
            if (!Number.isFinite(value)) throw new TypeError(`Coefficient ${key} must contain finite numbers.`);
            if (value < min || value > max) throw new RangeError(`Coefficient ${key} must be between ${min} and ${max}.`);
            return value === 0 ? 0 : value;
        });
    }
    return normalized;
}

function normalizedName(name) {
    if (name == null) return DEFAULT_NAME;
    if (typeof name !== 'string') throw new TypeError('Palette name must be text.');
    return name.trim() || DEFAULT_NAME;
}

export function createPaletteDocument(name, coeffs, saturationScale = 1) {
    if (!Number.isFinite(saturationScale) || saturationScale < 0 || saturationScale > 1) {
        throw new RangeError('Saturation scale must be a number between 0 and 1.');
    }
    const normalized = validateCoeffs(coeffs);
    const entries = cosinePaletteEntries(normalized);
    const document = { type: 'cosine', name: normalizedName(name), coeffs: normalized, entries };
    if (saturationScale !== 1) {
        document.saturationScale = saturationScale;
        document.entries = scalePaletteSaturation(entries, saturationScale);
    }
    return document;
}

export function createFixedPaletteDocument(name, entries) {
    validateEntries(entries);
    return { type: 'fixed', name: normalizedName(name), entries: entries.map(rgb => rgb.slice()) };
}

// Storage provenance prevents deliberate imports from being treated as old preset selections.
export function createStoredPaletteDocument(document) {
    return { ...parsePaletteDocument(JSON.stringify(document)), paletteStudioStorageVersion: 2 };
}

export function createSavedPaletteDocument(name, coeffs) {
    return createStoredPaletteDocument(createPaletteDocument(name, coeffs));
}

export function parsePaletteDocument(jsonString) {
    if (typeof jsonString !== 'string') throw new TypeError('Import a JSON palette document.');
    let data;
    try { data = JSON.parse(jsonString); }
    catch (error) { throw new Error(`Invalid palette JSON: ${error.message}`); }
    if (!data || typeof data !== 'object' || Array.isArray(data) || !['cosine', 'fixed'].includes(data.type)) {
        throw new TypeError('Only cosine or fixed palette documents are supported.');
    }
    if (typeof data.name !== 'string' || !data.name.trim()) throw new TypeError('Palette name is required.');
    if (data.type === 'fixed') return createFixedPaletteDocument(data.name, data.entries);
    // Cosine palettes are regenerated from the coefficients and optional scale.
    return createPaletteDocument(data.name, data.coeffs, data.saturationScale);
}

// Only browser-storage restoration migrates retired presets; JSON imports stay unchanged.
export function restoreSavedPalette(jsonString) {
    const document = parsePaletteDocument(jsonString);
    if (document.type === 'fixed' || document.saturationScale !== undefined
        || JSON.parse(jsonString).paletteStudioStorageVersion === 2) return document;
    const retired = RETIRED_PRESET_COEFFICIENTS.some(preset => preset.name === document.name
        && ['a', 'b', 'c', 'd'].every(key => document.coeffs[key].every((value, channel) => value === preset.coeffs[key][channel])));
    if (!retired) return document;
    const replacement = PRESETS.find(preset => preset.id === 'fir-and-brass-vibrant');
    return createPresetDocument(replacement);
}

function validateEntries(entries) {
    if (!Array.isArray(entries) || entries.length !== 16) throw new TypeError('A palette must contain 16 RGB triples.');
    for (const entry of entries) {
        if (!Array.isArray(entry) || entry.length !== 3) throw new TypeError('Palette entries must contain three integer bytes.');
        for (const value of entry) {
            if (!Number.isInteger(value) || value < 0 || value > 255) throw new TypeError('Palette entries must contain three integer bytes.');
        }
    }
}

function cppIdentifier(name) {
    const stem = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
        .toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64).replace(/_+$/g, '');
    return `PALETTE_${stem || 'UNTITLED'}`;
}

function cppString(value) {
    let escaped = '';
    for (const char of value) {
        const code = char.codePointAt(0);
        if (char === '"') escaped += '\\"';
        else if (char === '\\') escaped += '\\\\';
        else if (char === '?') escaped += '\\?';
        else if (char === '\n') escaped += '\\n';
        else if (char === '\r') escaped += '\\r';
        else if (char === '\t') escaped += '\\t';
        else if (code < 32 || code === 127) escaped += `\\${code.toString(8).padStart(3, '0')}`;
        else if (code >= 0xd800 && code <= 0xdfff) escaped += '\\uFFFD';
        else escaped += char;
    }
    return `"${escaped}"`;
}

export function formatCppPalette(name, entries) {
    validateEntries(entries);
    const displayName = normalizedName(name);
    const colors = entries.map(rgb => `0x${rgb.map(value => value.toString(16).padStart(2, '0')).join('')}`);
    const lines = [];
    for (let index = 0; index < 16; index += 4) lines.push(`        ${colors.slice(index, index + 4).join(', ')}`);
    return '#pragma once\n\n#include "engine/palette/Palette.h"\n\n'
        + `inline const LEDSegments::Palette ${cppIdentifier(displayName)}(\n`
        + `    CRGBPalette16(\n${lines.join(',\n')}\n    ),\n`
        + `    ${cppString(displayName)}\n);\n`;
}

export function getExport(name, coeffs, format) {
    return getDocumentExport(createPaletteDocument(name, coeffs), format);
}

export function getDocumentExport(input, format) {
    const document = parsePaletteDocument(JSON.stringify(input));
    const filename = paletteSlug(document.name);
    if (format === 'json') return { text: `${JSON.stringify(document, null, 2)}\n`, filename, mime: 'application/json;charset=utf-8' };
    if (format === 'cpp') return { text: formatCppPalette(document.name, document.entries), filename: filename.replace(/\.json$/, '.h'), mime: 'text/plain;charset=utf-8' };
    throw new TypeError('Export format must be cpp or json.');
}

export function samplePalette(entries, index) {
    validateEntries(entries);
    if (!Number.isFinite(index)) throw new TypeError('Palette index must be finite.');
    const wrapped = ((Math.trunc(index) % 256) + 256) % 256;
    const slot = wrapped >> 4;
    const a = entries[slot], b = entries[(slot + 1) & 15];
    const low = wrapped & 15;
    if (low === 0) return a.slice();
    // FastLED 3.10 LINEARBLEND at brightness255, with SCALE8_FIXED enabled.
    const f2 = low * 16, f1 = 255 - f2;
    return a.map((value, channel) => Math.floor(value * (f1 + 1) / 256)
        + Math.floor(b[channel] * (f2 + 1) / 256));
}
