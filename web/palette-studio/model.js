// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pierre Thomain

import { cosinePaletteEntries, defaultCosineCoeffs, paletteSlug } from './palette.js';

export const DEFAULT_NAME = 'Untitled palette';

export const COEFFICIENTS = [
    { key: 'a', title: 'Base', description: 'Base brightness of each color channel.', min: 0, max: 1, step: 0.01 },
    { key: 'b', title: 'Amplitude', description: 'How far each channel swings from its base.', min: 0, max: 1, step: 0.01 },
    { key: 'c', title: 'Cycles', description: 'Color cycles across the palette.', min: 0, max: 4, step: 0.01 },
    { key: 'd', title: 'Phase', description: 'Starting position of each channel in its cycle.', min: 0, max: 1, step: 0.01 },
];

export const SCANDI_MUTED_PRESET_IDS = [
    'fir-and-brass', 'winter-dusk', 'juniper-mist',
    'nordic-linen', 'birch-and-stone', 'rosewood',
];
export const SCANDI_VIBRANT_PRESET_IDS = SCANDI_MUTED_PRESET_IDS.map(id => id + '-vibrant');
export const PRESET_GROUPS = [
    { id: 'muted', name: 'Scandi · Muted' },
    { id: 'vibrant', name: 'Scandi · Vibrant' },
    { id: 'other', name: 'Other' },
];

export const PRESETS = [
    { id: 'classic', name: 'Classic', coeffs: defaultCosineCoeffs() },
    { id: 'ocean', name: 'Ocean', coeffs: {
        a: [0.2, 0.5, 0.6], b: [0.2, 0.4, 0.3], c: [1, 1, 1], d: [0.2, 0.1, 0],
    } },
    { id: 'candlelight', name: 'Candlelight', coeffs: {
        a: [1, 0.65, 0.4], b: [0, 0.32, 0.38], c: [1, 1, 1], d: [0, 0, 0],
    } },
    { id: 'frosted-night', name: 'Frosted Night', coeffs: {
        a: [0.48, 0.52, 0.6], b: [0.52, 0.48, 0.4], c: [1, 1, 1], d: [0, 0, 0],
    } },
    { id: 'mulled-wine', name: 'Mulled Wine', coeffs: {
        a: [0.65, 0.43, 0.38], b: [0.35, 0.43, 0.25], c: [1, 1, 1], d: [0, 0, 0.1],
    } },
    { id: 'fir-and-brass', name: 'Fir & Brass', set: 'muted', coeffs: {
        a: [0.34, 0.40, 0.20], b: [0.26, 0.13, 0.07], c: [1, 1, 1], d: [0.5, 0.5, 0.5],
    } },
    { id: 'winter-dusk', name: 'Winter Dusk', set: 'muted', coeffs: {
        a: [0.255, 0.33, 0.375], b: [0.155, 0.165, 0.145], c: [1, 1, 1], d: [0.5, 0.5, 0.5],
    } },
    { id: 'juniper-mist', name: 'Juniper Mist', set: 'muted', coeffs: {
        a: [0.27, 0.35, 0.29], b: [0.09, 0.10, 0.075], c: [1, 1, 1], d: [0.5, 0.5, 0.5],
    } },
    { id: 'nordic-linen', name: 'Nordic Linen', set: 'muted', coeffs: {
        a: [0.52, 0.43, 0.29], b: [0.13, 0.13, 0.10], c: [1, 1, 1], d: [0.5, 0.5, 0.5],
    } },
    { id: 'birch-and-stone', name: 'Birch & Stone', set: 'muted', coeffs: {
        a: [0.40, 0.38, 0.32], b: [0.12, 0.11, 0.08], c: [1, 1, 1], d: [0.5, 0.5, 0.5],
    } },
    { id: 'rosewood', name: 'Rosewood', set: 'muted', coeffs: {
        a: [0.43, 0.30, 0.29], b: [0.12, 0.10, 0.075], c: [1, 1, 1], d: [0.5, 0.5, 0.5],
    } },
];

// Mix coefficient chroma only when every channel shares the same wave.
export function deriveVibrantScandiCoeffs(input) {
    const source = validateCoeffs(input);
    if (!source.c.every(value => value === source.c[0]) || !source.d.every(value => value === source.d[0])) {
        throw new RangeError('Vibrant derivation requires shared RGB cycles and phases.');
    }
    const weights = [0.2126, 0.7152, 0.0722];
    const luma = values => values.reduce((sum, value, channel) => sum + value * weights[channel], 0);
    const ya = luma(source.a), yb = luma(source.b);
    const round6 = value => Math.round(value * 1e6) / 1e6;
    return validateCoeffs({
        a: source.a.map(value => round6(ya + 1.6 * (value - ya))),
        b: source.b.map(value => round6(1.5 * (yb + 1.6 * (value - yb)))),
        c: source.c.slice(), d: source.d.slice(),
    });
}

// Derive once from canonical Muted recipes; firmware consumes only baked RGB entries.
for (const id of SCANDI_MUTED_PRESET_IDS) {
    const muted = PRESETS.find(preset => preset.id === id);
    if (!muted || muted.set !== 'muted') throw new Error('Missing Muted Scandinavian preset: ' + id);
    PRESETS.push({ id: id + '-vibrant', name: muted.name + ' (Vibrant)', set: 'vibrant',
        coeffs: deriveVibrantScandiCoeffs(muted.coeffs) });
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

export function createPaletteDocument(name, coeffs) {
    const normalized = validateCoeffs(coeffs);
    return { type: 'cosine', name: normalizedName(name), coeffs: normalized, entries: cosinePaletteEntries(normalized) };
}

// Storage provenance prevents deliberate imports from being treated as old preset selections.
export function createSavedPaletteDocument(name, coeffs) {
    return { ...createPaletteDocument(name, coeffs), paletteStudioStorageVersion: 2 };
}

export function parsePaletteDocument(jsonString) {
    if (typeof jsonString !== 'string') throw new TypeError('Import a JSON palette document.');
    let data;
    try { data = JSON.parse(jsonString); }
    catch (error) { throw new Error(`Invalid palette JSON: ${error.message}`); }
    if (!data || typeof data !== 'object' || Array.isArray(data) || data.type !== 'cosine') {
        throw new TypeError('Only cosine palette documents are supported.');
    }
    if (typeof data.name !== 'string' || !data.name.trim()) throw new TypeError('Palette name is required.');
    // Coefficients are authoritative: stale or untrusted baked entries are never used.
    return createPaletteDocument(data.name, data.coeffs);
}

// Only browser-storage restoration migrates retired presets; JSON imports stay unchanged.
export function restoreSavedPalette(jsonString) {
    const document = parsePaletteDocument(jsonString);
    if (JSON.parse(jsonString).paletteStudioStorageVersion === 2) return document;
    const retired = RETIRED_PRESET_COEFFICIENTS.some(preset => preset.name === document.name
        && ['a', 'b', 'c', 'd'].every(key => document.coeffs[key].every((value, channel) => value === preset.coeffs[key][channel])));
    if (!retired) return document;
    const replacement = PRESETS.find(preset => preset.id === 'fir-and-brass');
    return createPaletteDocument(replacement.name, replacement.coeffs);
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
    const document = createPaletteDocument(name, coeffs);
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
