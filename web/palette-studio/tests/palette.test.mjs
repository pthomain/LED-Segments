// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pierre Thomain
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cosinePaletteEntries, defaultCosineCoeffs } from '../palette.js';
import { PRESETS, PRESET_GROUPS, SCANDI_MUTED_PRESET_IDS, SCANDI_VIBRANT_PRESET_IDS, deriveVibrantScandiCoeffs,
    DEFAULT_NAME, COEFFICIENTS, validateCoeffs, createPaletteDocument, createSavedPaletteDocument,
    parsePaletteDocument, restoreSavedPalette, formatCppPalette, getExport, samplePalette } from '../model.js';

// RGB hashes captured before adding Vibrant variants.
const ORIGINAL_RGB_HASHES = {
    "classic": "530e0ba4a1c4a7e154cf72c90f7c9a155f47daf3ccc2f968b00436321ff5aefe",
    "ocean": "64408317a91e73d9241e7dba89012c7e55de75e6b55177826f96d8277e39efe3",
    "candlelight": "5a09ac75cb25a6b71bf331947399215ce3d0264cdd831983f5d3c6a1d87fdce6",
    "frosted-night": "9ba43e2bdda55f4e9fa01492aef9ba2168a437e690f358aec66fe1afe6c197b4",
    "mulled-wine": "d32aadb3b78ff08db4716b4a1f12676cd69b31c90592305bb117f94d9913c053",
    "fir-and-brass": "78e9cf64d9a04c78a9933ca0b9fc784d9b880ad22f3f9468607fd486f34039b0",
    "winter-dusk": "731f6d390540d5c07a904dc18ae979dfcdd3cbbdfe8b2ed2cdb6ad1cfa6a8c25",
    "juniper-mist": "434c8c1bdeb8e0ac3f3712117032cb87ee70b7339658edd4a9be154ffb87a86c",
    "nordic-linen": "aa2033826e3fbb6c2a5636ae331718e874ce49fbe98700bceb6373287b72039d",
    "birch-and-stone": "36510e9f0e0099b5cc4ae6e7540645af54f4d48d0dba1181250750882e847e41",
    "rosewood": "64cc76753db86ec18d1f29f9a7bd32b4948f74d666fb8d18501b334debafa7aa"
};

// Full 48-byte fixture from PolarShader's original default generator.
const CLASSIC = [
    [255,66,66],[245,28,114],[218,5,163],[176,1,207],
    [128,16,239],[79,48,254],[37,92,250],[10,141,227],
    [0,189,189],[10,227,141],[37,250,92],[79,254,48],
    [127,239,16],[176,207,1],[218,163,5],[245,114,28],
];

test('copied generator retains all 48 original default bytes', () => {
    assert.deepEqual(cosinePaletteEntries(defaultCosineCoeffs()), CLASSIC);
    assert.deepEqual(createPaletteDocument('Classic', defaultCosineCoeffs()).entries, CLASSIC);
    assert.deepEqual(PRESETS.find(p => p.id === 'classic').coeffs, defaultCosineCoeffs());
});

test('generator clips channels and retains fractional cycle frequencies', () => {
    const clipped = cosinePaletteEntries({ a:[1,0,0.5], b:[1,1,0], c:[1,1,0], d:[0,0.5,0] });
    assert.deepEqual(clipped[0], [255,0,128]);
    assert.deepEqual(clipped[8], [0,255,128]);
    const fractional = { a:[0.5,0.5,0.5], b:[0.5,0.5,0.5], c:[0.5,1.5,2.25], d:[0,0.25,0.75] };
    const entries = createPaletteDocument('Fractional', fractional).entries;
    assert.deepEqual(entries[4], [218,37,79]);
    assert.deepEqual(entries[8], [128,255,218]);
    assert.deepEqual(entries[15], [2,57,208]);
    assert.equal(validateCoeffs(fractional).c[2], 2.25);
});

test('metadata, removals and Scandinavian presets match the accepted recipes', () => {
    assert.deepEqual(COEFFICIENTS.map(({key,min,max,step}) => [key,min,max,step]),
        [['a',0,1,0.01],['b',0,1,0.01],['c',0,4,0.01],['d',0,1,0.01]]);
    assert.deepEqual(PRESETS.map(p => p.name), ['Classic','Ocean','Candlelight','Frosted Night','Mulled Wine',
        'Fir & Brass','Winter Dusk','Juniper Mist','Nordic Linen','Birch & Stone','Rosewood',
        'Fir & Brass (Vibrant)','Winter Dusk (Vibrant)','Juniper Mist (Vibrant)',
        'Nordic Linen (Vibrant)','Birch & Stone (Vibrant)','Rosewood (Vibrant)']);
    assert.equal(new Set(PRESETS.map(preset => preset.id)).size, 17);
    for (const id of ['deep-forest','ember','monochrome','candy-cane','holly-and-pine']) {
        assert(!PRESETS.some(preset => preset.id === id));
    }
    for (const preset of PRESETS) assert.deepEqual(validateCoeffs(preset.coeffs), preset.coeffs);
    assert.notDeepEqual(createPaletteDocument('Ocean', PRESETS[1].coeffs).entries, CLASSIC);
    const recipes = [
        { id:'fir-and-brass', a:[0.34,0.40,0.20], b:[0.26,0.13,0.07], low:[20,69,33], high:[153,135,69] },
        { id:'winter-dusk', a:[0.255,0.33,0.375], b:[0.155,0.165,0.145], low:[26,42,59], high:[105,126,133] },
        { id:'juniper-mist', a:[0.27,0.35,0.29], b:[0.09,0.10,0.075], low:[46,64,55], high:[92,115,93] },
        { id:'nordic-linen', a:[0.52,0.43,0.29], b:[0.13,0.13,0.10], low:[99,77,48], high:[166,143,99] },
        { id:'birch-and-stone', a:[0.40,0.38,0.32], b:[0.12,0.11,0.08], low:[71,69,61], high:[133,125,102] },
        { id:'rosewood', a:[0.43,0.30,0.29], b:[0.12,0.10,0.075], low:[79,51,55], high:[140,102,93] },
    ];
    for (const { id, a, b, low, high } of recipes) {
        const preset = PRESETS.find(item => item.id === id);
        assert.deepEqual(preset.coeffs, { a, b, c:[1,1,1], d:[0.5,0.5,0.5] });
        const entries = createPaletteDocument(preset.name, preset.coeffs).entries;
        assert.deepEqual(entries[0], low);
        assert.deepEqual(entries[8], high);
        assert(entries.every(rgb => rgb.every(value => value > 0 && value < 180)));
    }
});

test('all original Muted and Other palette RGB bytes remain exact', () => {
    for (const [id, expected] of Object.entries(ORIGINAL_RGB_HASHES)) {
        const preset = PRESETS.find(item => item.id === id);
        const entries = createPaletteDocument(preset.name, preset.coeffs).entries;
        const actual = createHash('sha256').update(Uint8Array.from(entries.flat())).digest('hex');
        assert.equal(actual, expected, 'Original RGB bytes changed: ' + id);
    }
});

test('Scandinavian sets have six clear pairs with stronger Vibrant saturation and contrast', () => {
    assert.deepEqual(PRESET_GROUPS, [
        { id:'muted', name:'Scandi · Muted' },
        { id:'vibrant', name:'Scandi · Vibrant' },
        { id:'other', name:'Other' },
    ]);
    assert.deepEqual(SCANDI_MUTED_PRESET_IDS, ['fir-and-brass','winter-dusk','juniper-mist',
        'nordic-linen','birch-and-stone','rosewood']);
    assert.deepEqual(SCANDI_VIBRANT_PRESET_IDS, SCANDI_MUTED_PRESET_IDS.map(id => id + '-vibrant'));
    assert.deepEqual(PRESET_GROUPS.map(group => PRESETS.filter(preset => (preset.set ?? 'other') === group.id).length), [6,6,5]);
    const weights = [0.2126,0.7152,0.0722];
    const luma = rgb => rgb.reduce((sum,value,channel) => sum + value * weights[channel], 0);
    const contrast = entries => {
        const values = entries.map(luma);
        return Math.max(...values) - Math.min(...values);
    };
    const meanSaturation = entries => entries.reduce((sum,rgb) => {
        const maximum = Math.max(...rgb), minimum = Math.min(...rgb);
        return sum + (maximum ? (maximum - minimum) / maximum : 0);
    }, 0) / entries.length;
    for (const id of SCANDI_MUTED_PRESET_IDS) {
        const muted = PRESETS.find(preset => preset.id === id);
        const vibrant = PRESETS.find(preset => preset.id === id + '-vibrant');
        assert.equal(muted.set, 'muted');
        assert.equal(vibrant.set, 'vibrant');
        assert.equal(vibrant.name, muted.name + ' (Vibrant)');
        assert.deepEqual(vibrant.coeffs, deriveVibrantScandiCoeffs(muted.coeffs));
        assert.deepEqual(vibrant.coeffs.c, muted.coeffs.c);
        assert.deepEqual(vibrant.coeffs.d, muted.coeffs.d);
        assert(Math.abs(luma(vibrant.coeffs.a) - luma(muted.coeffs.a)) < 1e-6);
        assert(Math.abs(luma(vibrant.coeffs.b) - 1.5 * luma(muted.coeffs.b)) < 1e-6);
        for (const value of [...vibrant.coeffs.a, ...vibrant.coeffs.b]) {
            assert.equal(value, Math.round(value * 1e6) / 1e6);
        }
        const mutedEntries = createPaletteDocument(muted.name, muted.coeffs).entries;
        const vibrantEntries = createPaletteDocument(vibrant.name, vibrant.coeffs).entries;
        assert(meanSaturation(vibrantEntries) > meanSaturation(mutedEntries), id + ' saturation');
        assert(contrast(vibrantEntries) > contrast(mutedEntries), id + ' contrast');
        assert(vibrantEntries.every(rgb => !rgb.every(value => value === 0) && !rgb.every(value => value === 255)));
    }
    assert.deepEqual(PRESETS.find(preset => preset.id === 'fir-and-brass-vibrant').coeffs, {
        a:[0.320318,0.416318,0.096318], b:[0.486025,0.174025,0.030025], c:[1,1,1], d:[0.5,0.5,0.5],
    });
});

test('Vibrant derivation rejects unsupported waves or out-of-range coefficients without clipping', () => {
    const preset = PRESETS.find(item => item.id === 'fir-and-brass');
    const original = structuredClone(preset.coeffs);
    assert.deepEqual(validateCoeffs(deriveVibrantScandiCoeffs(preset.coeffs)), deriveVibrantScandiCoeffs(preset.coeffs));
    assert.deepEqual(preset.coeffs, original);
    const cycles = structuredClone(original); cycles.c[1] = 1.1;
    assert.throws(() => deriveVibrantScandiCoeffs(cycles), /shared RGB cycles and phases/);
    const phases = structuredClone(original); phases.d[2] = 0.51;
    assert.throws(() => deriveVibrantScandiCoeffs(phases), /shared RGB cycles and phases/);
    const outside = structuredClone(original); outside.a = [0,1,0];
    assert.throws(() => deriveVibrantScandiCoeffs(outside), /Coefficient a must be between/);
});

test('only exact retired saved selections migrate; custom palettes and imports remain intact', () => {
    const retired = [
        { name:'Deep Forest', coeffs:{ a:[0.24,0.37,0.08], b:[0.16,0.13,0.01], c:[1,1,1], d:[0.5,0,0.5] } },
        { name:'Ember', coeffs:{ a:[0.6,0.25,0.08], b:[0.4,0.25,0.08], c:[1,1,1], d:[0,0.1,0.2] } },
        { name:'Monochrome', coeffs:{ a:[0.5,0.5,0.5], b:[0.5,0.5,0.5], c:[1,1,1], d:[0,0,0] } },
        { name:'Candy Cane', coeffs:{ a:[1,0.5,0.5], b:[0,1,1], c:[2,2,2], d:[0,0,0] } },
        { name:'Holly & Pine', coeffs:{ a:[0,0,0], b:[1,0.6,0.04], c:[1,1,1], d:[0,0.5,0.5] } },
    ];
    const replacement = PRESETS.find(preset => preset.id === 'fir-and-brass');
    const expected = createPaletteDocument(replacement.name, replacement.coeffs);
    for (const preset of retired) {
        const original = createPaletteDocument(preset.name, preset.coeffs);
        const json = JSON.stringify(original);
        assert.deepEqual(restoreSavedPalette(json), expected);
        assert.deepEqual(parsePaletteDocument(json), original, 'Import should retain ' + preset.name);
        const savedImport = createSavedPaletteDocument(preset.name, preset.coeffs);
        assert.equal(savedImport.paletteStudioStorageVersion, 2);
        assert.deepEqual(restoreSavedPalette(JSON.stringify(savedImport)), original, 'Imported palette must survive a later reload');
        const coeffs = structuredClone(preset.coeffs);
        coeffs.a[0] += coeffs.a[0] === 1 ? -0.001 : 0.001;
        const custom = createPaletteDocument(preset.name, coeffs);
        assert.deepEqual(restoreSavedPalette(JSON.stringify(custom)), custom);
        const renamed = createPaletteDocument('My ' + preset.name, preset.coeffs);
        assert.deepEqual(restoreSavedPalette(JSON.stringify(renamed)), renamed);
    }
    for (const preset of PRESETS) {
        const original = createPaletteDocument(preset.name, preset.coeffs);
        assert.deepEqual(restoreSavedPalette(JSON.stringify(original)), original);
    }
    assert.throws(() => restoreSavedPalette('{'));
});

test('validation deep-copies without quantizing imported precision', () => {
    const input = defaultCosineCoeffs();
    input.a[0] = 0.123456;
    input.d[0] = -0;
    const copy = validateCoeffs(input);
    assert.equal(copy.a[0], 0.123456);
    assert.equal(Object.is(copy.d[0], -0), false);
    copy.a[0] = 1;
    assert.equal(input.a[0], 0.123456);
    const doc = createPaletteDocument('  Test  ', input);
    doc.coeffs.b[0] = 0;
    assert.equal(input.b[0], 0.5);
    assert.equal(doc.name, 'Test');
    assert.equal(createPaletteDocument(' ', input).name, DEFAULT_NAME);
});

test('validation rejects malformed, sparse, nonfinite and out-of-range coefficients', () => {
    for (const input of [null, [], 1, {}, {a:[0,0,0]}]) assert.throws(() => validateCoeffs(input));
    for (const value of [NaN, Infinity, -Infinity, '0.5', null, undefined, -0.01, 1.01]) {
        const input = defaultCosineCoeffs(); input.a[0] = value;
        assert.throws(() => validateCoeffs(input));
    }
    for (const bad of [[1,2], [1,2,3,4], new Array(3)]) {
        const input = defaultCosineCoeffs(); input.c = bad;
        assert.throws(() => validateCoeffs(input));
    }
    const input = defaultCosineCoeffs(); input.c[0] = 4.01;
    assert.throws(() => validateCoeffs(input));
    input.c[0] = 4;
    assert.equal(validateCoeffs(input).c[0], 4);
});

test('PolarShader cosine import recomputes stale entries and returns a clean document', () => {
    const imported = parsePaletteDocument(JSON.stringify({ type:'cosine', name:'Saved', coeffs:defaultCosineCoeffs(), entries:[[1,2,3]], extra:true }));
    assert.deepEqual(imported.entries, CLASSIC);
    assert.deepEqual(Object.keys(imported), ['type','name','coeffs','entries']);
    for (const text of ['{', 'null', '[]', '{}', '{"type":"raw"}', '{"type":"cosine","name":""}']) {
        assert.throws(() => parsePaletteDocument(text));
    }
    assert.throws(() => parsePaletteDocument({type:'cosine'}));
    assert.throws(() => parsePaletteDocument(JSON.stringify({type:'cosine',name:'Bad',coeffs:{}})));
});

test('JSON export round-trips exact bytes with safe filenames', () => {
    const result = getExport('../Ocean / blue?', PRESETS[1].coeffs, 'json');
    assert.equal(result.filename, 'ocean-blue.json');
    assert.match(result.mime, /^application\/json/);
    assert.deepEqual(parsePaletteDocument(result.text), createPaletteDocument('../Ocean / blue?', PRESETS[1].coeffs));
    assert.throws(() => getExport('Bad', defaultCosineCoeffs(), 'glsl'));
});

test('C++ export writes 16 RGB hex values and safe identifiers/display strings', () => {
    const name = '9 café "quote"\\path\nnext\t\u0001ABC';
    const cpp = formatCppPalette(name, CLASSIC);
    assert.match(cpp, /^#pragma once\n\n#include "engine\/palette\/Palette.h"\n/);
    assert.match(cpp, /inline const LEDSegments::Palette PALETTE_9_CAFE_QUOTE_PATH_NEXT_ABC\(/);
    assert.equal((cpp.match(/0x[0-9a-f]{6}/g) || []).length, 16);
    assert.match(cpp, /0xff4242, 0xf51c72/);
    assert(cpp.includes('\\"quote\\"\\\\path\\nnext\\t\\001ABC'));
    assert(formatCppPalette('q??/', CLASSIC).includes('q\\?\\?/'));
    for (const unusual of ['class', '__reserved__', '123', '雪', '💙']) {
        const text = formatCppPalette(unusual, CLASSIC);
        assert.match(text, /inline const LEDSegments::Palette PALETTE_[A-Z0-9_]+\(/);
        assert(!text.includes('PALETTE__'));
    }
    const result = getExport('Blue wave', defaultCosineCoeffs(), 'cpp');
    assert.equal(result.filename, 'blue-wave.h');
    assert.equal(result.text, formatCppPalette('Blue wave', CLASSIC));
});

test('cyclic preview sampling uses high/low nibble semantics and byte wrapping', () => {
    const entries = Array.from({length:16}, (_,i) => [i*16,255-i*16,i]);
    assert.deepEqual(samplePalette(entries, 0), entries[0]);
    assert.deepEqual(samplePalette(entries, 16), entries[1]);
    assert.deepEqual(samplePalette(entries, 8), [8,247,0]);
    assert.deepEqual(samplePalette(entries, 248), [120,135,7]);
    assert.deepEqual(samplePalette(CLASSIC, 255), [255,69,63]);
    assert.deepEqual(samplePalette(entries, 256), entries[0]);
    assert.deepEqual(samplePalette(entries, -1), samplePalette(entries, 255));
    assert.deepEqual(samplePalette(entries, 513), samplePalette(entries, 1));
    assert.deepEqual(samplePalette(entries, 8.9), samplePalette(entries, 8));
    assert.throws(() => samplePalette(entries, Infinity));
    assert.throws(() => samplePalette(entries, '8'));
    assert.throws(() => samplePalette(entries.slice(1), 0));
    assert.throws(() => samplePalette([new Array(3), ...entries.slice(1)], 0));
    assert.throws(() => formatCppPalette('Bad', entries.map(rgb => [rgb[0],rgb[1],256])));
});
