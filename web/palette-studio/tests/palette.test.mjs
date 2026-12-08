// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pierre Thomain
import test from 'node:test';
import assert from 'node:assert/strict';
import { cosinePaletteEntries, defaultCosineCoeffs } from '../palette.js';
import { PRESETS, DEFAULT_NAME, COEFFICIENTS, validateCoeffs, createPaletteDocument, createSavedPaletteDocument,
    parsePaletteDocument, restoreSavedPalette, formatCppPalette, getExport, samplePalette } from '../model.js';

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
        'Fir & Brass','Winter Dusk','Juniper Mist','Nordic Linen','Birch & Stone','Rosewood']);
    assert.equal(new Set(PRESETS.map(preset => preset.id)).size, 11);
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
