// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pierre Thomain

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm, stat, utimes } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRESETS, SCANDI_MUTED_PRESET_IDS, SCANDI_VIBRANT_PRESET_IDS, createPaletteDocument } from '../web/palette-studio/model.js';
import { generateStudioPalettesHeader, STUDIO_HEADER_URL } from './generate-studio-palettes.mjs';

test('firmware catalog is fresh and matches all 720 canonical web RGB bytes', async () => {
    const ids = ['candlelight','frosted-night','mulled-wine','fir-and-brass','winter-dusk',
        'juniper-mist','nordic-linen','birch-and-stone','rosewood', ...SCANDI_VIBRANT_PRESET_IDS];
    const documents = ids.map(id => {
        const preset = PRESETS.find(item => item.id === id);
        assert(preset, 'Missing canonical preset: ' + id);
        return createPaletteDocument(preset.name, preset.coeffs);
    });
    assert.deepEqual(documents[3].entries[0], [20, 69, 33]);
    assert.deepEqual(documents[3].entries[8], [153, 135, 69]);
    assert.deepEqual(documents[4].entries[0], [26, 42, 59]);
    assert.deepEqual(documents[4].entries[8], [105, 126, 133]);
    assert(documents.slice(3, 9).every(document => document.entries.every(rgb => rgb.every(value => value > 0 && value < 180))));
    const header = await readFile(STUDIO_HEADER_URL, 'utf8');
    assert.equal(header, generateStudioPalettesHeader(), 'Run node tools/generate-studio-palettes.mjs after changing studio presets.');
    assert.match(header, /#pragma once/);
    assert.match(header, /inline const std::array<Palette, 15> STUDIO_PALETTES/);
    assert.deepEqual([...header.matchAll(/^    \/\/ ([a-z0-9-]+)$/gm)].map(match => match[1]), ids);
    assert.deepEqual([...header.matchAll(/^        "([^"]+)"$/gm)].map(match => match[1]), documents.map(document => document.name));
    const bytes = [...header.matchAll(/\b0x([0-9a-f]{6})\b/g)].flatMap(match =>
        [0, 2, 4].map(offset => parseInt(match[1].slice(offset, offset + 2), 16)));
    assert.equal(bytes.length, 720);
    assert.deepEqual(bytes, documents.flatMap(document => document.entries.flat()));
    ids.forEach((id, index) => {
        const name = 'STUDIO_' + id.toUpperCase().replaceAll('-', '_') + '_PALETTE';
        assert(header.includes('inline const Palette &' + name + ' = STUDIO_PALETTES[' + index + '];'));
    });
    for (const [set, members] of [['MUTED', SCANDI_MUTED_PRESET_IDS], ['VIBRANT', SCANDI_VIBRANT_PRESET_IDS]]) {
        const declaration = 'inline const std::array<const Palette*, 6> STUDIO_SCANDI_' + set + '_PALETTES = {{';
        const start = header.indexOf(declaration);
        assert(start >= 0, 'Missing pointer group: ' + set);
        const end = header.indexOf('}};', start);
        const body = header.slice(start + declaration.length, end);
        const actual = [...body.matchAll(/&([A-Z0-9_]+),/g)].map(match => match[1]);
        const expected = members.map(id => 'STUDIO_' + id.toUpperCase().replaceAll('-', '_') + '_PALETTE');
        assert.deepEqual(actual, expected);
        assert(!body.includes('Palette('), 'Groups must not duplicate RGB storage');
    }
    for (const id of ['deep-forest','ember','monochrome','candy-cane','holly-and-pine']) {
        const name = 'STUDIO_' + id.toUpperCase().replaceAll('-', '_') + '_PALETTE';
        assert(!header.includes(name));
    }
});

test('generator syncs custom outputs, preserves fresh timestamps, and rejects stale copies without writing', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'studio-palettes-output-'));
    const output = join(directory, 'paired StudioPalettes.h');
    const script = fileURLToPath(new URL('./generate-studio-palettes.mjs', import.meta.url));
    const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
    try {
        const generated = run('--output', output);
        assert.equal(generated.status, 0, generated.stderr);
        assert.equal(await readFile(output, 'utf8'), generateStudioPalettesHeader());
        const oldTimestamp = new Date('2000-01-01T00:00:00Z');
        await utimes(output, oldTimestamp, oldTimestamp);
        const before = (await stat(output)).mtimeMs;
        const unchanged = run('--output', output);
        assert.equal(unchanged.status, 0, unchanged.stderr);
        assert.equal((await stat(output)).mtimeMs, before);
        const fresh = run('--check', '--output', output);
        assert.equal(fresh.status, 0, fresh.stderr);
        const stale = (await readFile(output, 'utf8')) + '// stale copy\n';
        await writeFile(output, stale);
        const rejected = run('--output', output, '--check');
        assert.equal(rejected.status, 1);
        assert.match(rejected.stderr, /missing or stale/);
        assert.equal(await readFile(output, 'utf8'), stale);
        await rm(output);
        const missing = run('--check', '--output', output);
        assert.equal(missing.status, 1);
        assert.match(missing.stderr, /missing or stale/);
        const invalid = run('--output');
        assert.equal(invalid.status, 1);
        assert.match(invalid.stderr, /Usage:/);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});
