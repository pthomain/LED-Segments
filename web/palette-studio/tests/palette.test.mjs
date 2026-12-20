// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pierre Thomain
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cosinePaletteEntries, defaultCosineCoeffs } from '../palette.js';
import { PRESETS, PRESET_GROUPS, SCANDI_VIBRANT_PRESET_IDS, TRADITIONAL_PRESET_IDS,
    APP_PRESETS, APP_PRESET_IDS, APP_PALETTE_TOTAL_WEIGHT, RAINBOW_PRESET, createPresetDocument,
    createFixedPaletteDocument, createStoredPaletteDocument, getDocumentExport,
    DEFAULT_NAME, COEFFICIENTS, validateCoeffs, createPaletteDocument, createSavedPaletteDocument,
    parsePaletteDocument, restoreSavedPalette, formatCppPalette, getExport, samplePalette } from '../model.js';

// Captured before removing Muted or adding Traditional Christmas presets.
const RETAINED_RGB_HASHES = {
    "classic": "530e0ba4a1c4a7e154cf72c90f7c9a155f47daf3ccc2f968b00436321ff5aefe",
    "ocean": "64408317a91e73d9241e7dba89012c7e55de75e6b55177826f96d8277e39efe3",
    "candlelight": "5a09ac75cb25a6b71bf331947399215ce3d0264cdd831983f5d3c6a1d87fdce6",
    "frosted-night": "9ba43e2bdda55f4e9fa01492aef9ba2168a437e690f358aec66fe1afe6c197b4",
    "mulled-wine": "d32aadb3b78ff08db4716b4a1f12676cd69b31c90592305bb117f94d9913c053",
    "fir-and-brass-vibrant": "e6197311485b59c29fa035d2b9d700dd5c7a2f45f069c2eb5ceb7eb579d1ac27",
    "winter-dusk-vibrant": "9171e7e53cdcf2bf42d5153ae3864b1865caed3edd4a756cfb121836aa35468b",
    "juniper-mist-vibrant": "cc1ebe4b6ff7a40ba30e7e6db6401cf0e8976bb7053b05e231f3603cca936d78"
};

// Approved preview fixtures: coefficients and all 288 Traditional RGB bytes.
const APPROVED_TRADITIONAL = [
    {"id":"holly-and-gold","name":"Holly & Gold","coeffs":{"a":[0.47169221,0.314080769,0.202153804],"b":[0.351837202,0.247340408,0.037741571],"c":[1,1,1],"d":[0.810887887,0.587008206,0.675012477]},"entries":[[154,26,47],[183,43,51],[203,65,55],[210,90,58],[204,113,60],[184,131,61],[155,141,61],[121,142,59],[87,134,56],[57,117,52],[38,95,49],[31,70,45],[37,47,43],[56,29,42],[85,19,42],[119,18,44]]},
    {"id":"velvet-ribbon","name":"Velvet Ribbon","coeffs":{"a":[0.739215686,0.362745098,0.243137255],"b":[0.049019608,0.245098039,0.031372549],"c":[1,1,1],"d":[0.5,0.5,0.5]},"entries":[[176,30,54],[177,35,55],[180,48,56],[184,69,59],[188,92,62],[193,116,65],[197,137,68],[200,150,69],[201,155,70],[200,150,69],[197,137,68],[193,116,65],[188,92,62],[184,69,59],[180,48,56],[177,35,55]]},
    {"id":"lantern-pine","name":"Lantern Pine","coeffs":{"a":[0.464705882,0.480392157,0.241176471],"b":[0.323529412,0.12745098,0.033333333],"c":[1,1,1],"d":[0.5,0.5,0.5]},"entries":[[36,90,53],[42,92,54],[60,100,55],[87,110,58],[118,123,62],[150,135,65],[177,145,68],[195,153,69],[201,155,70],[195,153,69],[177,145,68],[150,135,65],[118,123,62],[87,110,58],[60,100,55],[42,92,54]]},
    {"id":"midnight-bells","name":"Midnight Bells","coeffs":{"a":[0.443137255,0.394117647,0.311764706],"b":[0.345098039,0.21372549,0.037254902],"c":[1,1,1],"d":[0.5,0.5,0]},"entries":[[25,46,89],[32,50,88],[51,62,86],[79,80,83],[113,100,80],[147,121,76],[175,139,73],[194,151,71],[201,155,70],[194,151,71],[175,139,73],[147,121,76],[113,100,80],[79,80,83],[51,62,86],[32,50,88]]},
    {"id":"winter-berries","name":"Winter Berries","coeffs":{"a":[0.394117647,0.149019608,0.280392157],"b":[0.296078431,0.031372549,0.068627451],"c":[1,1,1],"d":[0,0.5,0.5]},"entries":[[176,30,54],[170,31,55],[154,32,59],[129,35,65],[100,38,72],[72,41,78],[47,44,84],[31,45,88],[25,46,89],[31,45,88],[47,44,84],[72,41,78],[100,38,72],[129,35,65],[154,32,59],[170,31,55]]},
    {"id":"christmas-eve","name":"Christmas Eve","coeffs":{"a":[0.34248366,0.380392157,0.277124183],"b":[0.446446854,0.248310967,0.081550191],"c":[1,1,1],"d":[0.324450168,0.267630746,0.588436481]},"entries":[[36,90,53],[1,66,59],[0,48,66],[0,36,74],[0,34,82],[13,42,88],[52,57,91],[96,79,91],[139,104,88],[174,128,83],[195,146,75],[201,158,67],[189,160,60],[162,152,54],[123,137,50],[79,115,50]]},
];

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

test('metadata exposes Traditional Christmas, Vibrant and Other without Muted presets', () => {
    assert.deepEqual(COEFFICIENTS.map(({key,min,max,step}) => [key,min,max,step]),
        [['a',0,1,0.01],['b',0,1,0.01],['c',0,4,0.01],['d',0,1,0.01]]);
    assert.deepEqual(PRESET_GROUPS, [
        { id:'traditional', name:'Traditional Christmas' },
        { id:'vibrant', name:'Scandi · Vibrant' },
        { id:'other', name:'Other' },
    ]);
    assert.deepEqual(SCANDI_VIBRANT_PRESET_IDS, ['fir-and-brass-vibrant','winter-dusk-vibrant',
        'juniper-mist-vibrant']);
    assert.deepEqual(TRADITIONAL_PRESET_IDS, APPROVED_TRADITIONAL.map(preset => preset.id));
    assert.deepEqual(PRESETS.map(preset => preset.name), ['Classic','Ocean','Candlelight','Frosted Night','Mulled Wine',
        'Fir & Brass (Vibrant)','Winter Dusk (Vibrant)','Juniper Mist (Vibrant)',
        ...APPROVED_TRADITIONAL.map(preset => preset.name)]);
    assert.equal(new Set(PRESETS.map(preset => preset.id)).size, 14);
    assert.deepEqual(PRESET_GROUPS.map(group => PRESETS.filter(preset => (preset.set ?? 'other') === group.id).length), [6,3,5]);
    for (const id of ['deep-forest','ember','monochrome','candy-cane','holly-and-pine',
        'fir-and-brass','winter-dusk','juniper-mist','nordic-linen','birch-and-stone','rosewood','birch-and-stone-vibrant','nordic-linen-vibrant','rosewood-vibrant']) {
        assert(!PRESETS.some(preset => preset.id === id));
    }
    assert(!PRESETS.some(preset => preset.set === 'muted'));
    for (const preset of PRESETS) assert.deepEqual(validateCoeffs(preset.coeffs), preset.coeffs);
    for (const id of SCANDI_VIBRANT_PRESET_IDS) {
        const preset = PRESETS.find(item => item.id === id);
        assert.equal(preset.set, 'vibrant');
        assert(preset.name.endsWith(' (Vibrant)'));
        assert(createPaletteDocument(preset.name, preset.coeffs).entries.every(rgb =>
            !rgb.every(value => value === 0) && !rgb.every(value => value === 255)));
    }
});

test('all retained Vibrant and Other RGB bytes stay exact', () => {
    for (const [id, expected] of Object.entries(RETAINED_RGB_HASHES)) {
        const preset = PRESETS.find(item => item.id === id);
        const entries = createPaletteDocument(preset.name, preset.coeffs).entries;
        const actual = createHash('sha256').update(Uint8Array.from(entries.flat())).digest('hex');
        assert.equal(actual, expected, 'Retained RGB bytes changed: ' + id);
    }
    const bytes = SCANDI_VIBRANT_PRESET_IDS.flatMap(id => {
        const preset = PRESETS.find(item => item.id === id);
        return createPaletteDocument(preset.name, preset.coeffs).entries.flat();
    });
    assert.equal(bytes.length, 144);
    assert.equal(createHash('sha256').update(Uint8Array.from(bytes)).digest('hex'),
        '1fe7fa61d70995f736a0f17be5dbc78602ca482d70cb43ce499f8068758ad9cd');
});

test('Traditional Christmas recipes reproduce every approved preview RGB byte', () => {
    assert.equal(APPROVED_TRADITIONAL.flatMap(preset => preset.entries.flat()).length, 288);
    for (const approved of APPROVED_TRADITIONAL) {
        const preset = PRESETS.find(item => item.id === approved.id);
        assert.equal(preset.name, approved.name);
        assert.equal(preset.set, 'traditional');
        assert.deepEqual(preset.coeffs, approved.coeffs);
        assert.deepEqual(createPaletteDocument(preset.name, preset.coeffs).entries, approved.entries, approved.id);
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
    const replacement = PRESETS.find(preset => preset.id === 'fir-and-brass-vibrant');
    const expected = createPresetDocument(replacement);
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
    const oldMuted = { name:'Fir & Brass', coeffs:{
        a:[0.34,0.40,0.20], b:[0.26,0.13,0.07], c:[1,1,1], d:[0.5,0.5,0.5],
    } };
    const savedCustom = createSavedPaletteDocument(oldMuted.name, oldMuted.coeffs);
    assert.deepEqual(restoreSavedPalette(JSON.stringify(savedCustom)),
        createPaletteDocument(oldMuted.name, oldMuted.coeffs));
    assert.throws(() => restoreSavedPalette('{'));
});

test('removed presets retain saved or imported custom colours', () => {
    const removed = [
        { id:'birch-and-stone-vibrant', name:'Birch & Stone (Vibrant)', coeffs:{
            a:[0.412048,0.380048,0.284048], b:[0.189036,0.165036,0.093036], c:[1,1,1], d:[0.5,0.5,0.5],
        } },
        { id:'nordic-linen-vibrant', name:'Nordic Linen (Vibrant)', coeffs:{
            a:[0.568584,0.424584,0.200584], b:[0.196949,0.196949,0.124949], c:[1,1,1], d:[0.5,0.5,0.5],
        } },
        { id:'rosewood-vibrant', name:'Rosewood (Vibrant)', coeffs:{
            a:[0.49185,0.28385,0.26785], b:[0.195798,0.147798,0.087798], c:[1,1,1], d:[0.5,0.5,0.5],
        } },
    ];
    for (const { id, name, coeffs } of removed) {
        const expected = createPaletteDocument(name, coeffs);
        assert(!PRESETS.some(preset => preset.id === id));
        assert.deepEqual(parsePaletteDocument(JSON.stringify(expected)), expected);
        assert.deepEqual(restoreSavedPalette(JSON.stringify(expected)), expected);
        assert.deepEqual(restoreSavedPalette(JSON.stringify(createSavedPaletteDocument(name, coeffs))), expected);
    }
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

// Actual installed FastLED3.10.3 CRGBPalette16(Rainbow_gp) native fixture.
const FASTLED_RAINBOW = [[255,0,0],[213,42,0],[171,85,0],[171,85,0],[171,171,0],[171,171,0],[0,255,0],[0,255,0],[0,171,85],[0,171,85],[0,0,255],[0,0,255],[85,0,171],[85,0,171],[171,0,85],[171,0,85]];

test('visible app pool contains exactly11 active palettes with current scene weights', () => {
    assert.deepEqual(APP_PRESET_IDS, [...SCANDI_VIBRANT_PRESET_IDS, ...TRADITIONAL_PRESET_IDS, 'mulled-wine', 'rainbow']);
    assert.equal(APP_PRESETS.length, 11);
    assert.equal(new Set(APP_PRESETS.map(preset => preset.id)).size, 11);
    assert.equal(APP_PALETTE_TOTAL_WEIGHT, 50);
    assert.deepEqual(PRESET_GROUPS.map(group => APP_PRESETS.filter(preset => (preset.set ?? 'other') === group.id).length), [6,3,2]);
    for (const preset of APP_PRESETS) {
        assert.equal(preset.weight, preset.id === 'rainbow' ? 10 : 4);
        assert.equal(preset.weight * 100 / APP_PALETTE_TOTAL_WEIGHT, preset.id === 'rainbow' ? 20 : 8);
        const canonical = preset.id === 'rainbow' ? RAINBOW_PRESET : PRESETS.find(item => item.id === preset.id);
        assert.equal(preset.name, canonical.name);
        assert.equal(preset.displayName, `${canonical.name} (60% saturation)`);
        assert.equal(createPresetDocument(preset).name, preset.displayName);
        assert.deepEqual(createPresetDocument(preset), createPresetDocument(canonical));
        if (preset.id !== 'rainbow') assert.deepEqual(preset.coeffs, canonical.coeffs);
    }
    for (const id of ['classic','ocean','candlelight','frosted-night']) {
        assert(!APP_PRESETS.some(preset => preset.id === id));
        const canonical = PRESETS.find(preset => preset.id === id);
        assert(canonical, 'Hidden recipes must remain canonical: ' + id);
        const document = createPaletteDocument(canonical.name, canonical.coeffs);
        assert.deepEqual(createPresetDocument(canonical), document);
        assert.deepEqual(restoreSavedPalette(JSON.stringify(createStoredPaletteDocument(document))), document);
    }
});

test('fixed Rainbow uses the FastLED palette as its source', () => {
    assert.deepEqual(RAINBOW_PRESET.entries, FASTLED_RAINBOW);
    const document = createPresetDocument(APP_PRESETS.find(preset => preset.id === 'rainbow'));
    assert.deepEqual(Object.keys(document), ['type','name','entries']);
    assert.equal(document.type, 'fixed');
    assert.deepEqual(document.entries[0], [255,102,102]);
    assert.notDeepEqual(document.entries, CLASSIC);
    document.entries[0][0] = 0;
    assert.equal(RAINBOW_PRESET.entries[0][0], 255, 'Edits must not mutate canonical Rainbow samples');
    assert.equal(createFixedPaletteDocument(' ', FASTLED_RAINBOW).name, DEFAULT_NAME);
});

test('every Lightbox preset scales HSV saturation linearly and exports the same RGB bytes', () => {
    for (const preset of APP_PRESETS) {
        const document = createPresetDocument(preset);
        const original = preset.type === 'fixed' ? FASTLED_RAINBOW : cosinePaletteEntries(preset.coeffs);
        assert.notDeepEqual(document.entries, original, preset.id);
        for (const [index, rgb] of original.entries()) {
            const value = Math.max(...rgb);
            const adjusted = document.entries[index];
            assert.equal(Math.max(...adjusted), value, preset.id);
            for (const [channel, byte] of rgb.entries()) {
                assert.equal(value - adjusted[channel], Math.floor(3 * (value - byte) / 5), preset.id);
            }
        }
        const json = getDocumentExport(document, 'json');
        assert.deepEqual(parsePaletteDocument(json.text), document, preset.id);
        assert.deepEqual(restoreSavedPalette(JSON.stringify(createStoredPaletteDocument(document))), document, preset.id);
        assert.equal(getDocumentExport(document, 'cpp').text, formatCppPalette(preset.displayName, document.entries), preset.id);
    }
});

test('cosine scale survives coefficient edits and legacy imports retain their colours', () => {
    const preset = APP_PRESETS.find(item => item.id === 'fir-and-brass-vibrant');
    const original = createPaletteDocument(preset.name, preset.coeffs);
    const legacy = createStoredPaletteDocument(original);
    assert.deepEqual(restoreSavedPalette(JSON.stringify(legacy)), original);
    assert.deepEqual(parsePaletteDocument(JSON.stringify(original)), original);
    const previous = createPaletteDocument(preset.name, preset.coeffs, 0.75);
    assert.deepEqual(restoreSavedPalette(JSON.stringify(createStoredPaletteDocument(previous))), previous);
    assert.deepEqual(parsePaletteDocument(JSON.stringify(previous)), previous);

    const scaled = createPresetDocument(preset);
    scaled.coeffs.a[0] += 0.02;
    const edited = createPaletteDocument(scaled.name, scaled.coeffs, scaled.saturationScale);
    assert.equal(edited.saturationScale, 0.6);
    assert.notDeepEqual(edited.entries, scaled.entries);
    assert.deepEqual(parsePaletteDocument(JSON.stringify(scaled)), edited, 'Import should regenerate stale entries');
    for (const saturationScale of [-0.1, 1.01, '0.75', null]) {
        assert.throws(() => parsePaletteDocument(JSON.stringify({ ...original, saturationScale })), /Saturation scale/);
    }
});

test('fixed palettes round-trip JSON/C++ imports and browser storage byte-for-byte', () => {
    const document = createFixedPaletteDocument('Rainbow', FASTLED_RAINBOW);
    const exported = getDocumentExport(document, 'json');
    assert.deepEqual(parsePaletteDocument(exported.text), document);
    const saved = createStoredPaletteDocument(document);
    assert.equal(saved.paletteStudioStorageVersion, 2);
    assert.deepEqual(restoreSavedPalette(JSON.stringify(saved)), document);
    const cpp = getDocumentExport(document, 'cpp');
    const bytes = [...cpp.text.matchAll(/0x([0-9a-f]{6})/g)].flatMap(match => [0,2,4].map(offset => parseInt(match[1].slice(offset, offset+2),16)));
    assert.deepEqual(bytes, FASTLED_RAINBOW.flat());
    assert.equal(cpp.filename, 'rainbow.h');
    assert.equal(exported.filename, 'rainbow.json');
    const renamed = createFixedPaletteDocument('Deep Forest', FASTLED_RAINBOW);
    assert.deepEqual(restoreSavedPalette(JSON.stringify(renamed)), renamed, 'Fixed documents bypass cosine-only legacy migration');
    const withFakeCoefficients = {...document,coeffs:defaultCosineCoeffs()};
    assert.deepEqual(parsePaletteDocument(JSON.stringify(withFakeCoefficients)), document);
    assert.throws(() => getDocumentExport(document, 'glsl'));
});

test('fixed imports reject malformed entries instead of approximating or clipping them', () => {
    for (const entries of [null, [], new Array(16), FASTLED_RAINBOW.slice(1),
        [[256,0,0],...FASTLED_RAINBOW.slice(1)], [[-1,0,0],...FASTLED_RAINBOW.slice(1)],
        [[1.5,0,0],...FASTLED_RAINBOW.slice(1)], [[1,2],...FASTLED_RAINBOW.slice(1)],
        [[NaN,0,0],...FASTLED_RAINBOW.slice(1)]]) {
        assert.throws(() => createFixedPaletteDocument('Bad', entries));
        assert.throws(() => parsePaletteDocument(JSON.stringify({type:'fixed',name:'Bad',entries})));
    }
    assert.throws(() => parsePaletteDocument(JSON.stringify({type:'fixed',name:' ',entries:FASTLED_RAINBOW})));
});
