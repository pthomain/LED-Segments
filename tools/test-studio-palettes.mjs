// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pierre Thomain

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm, stat, utimes } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRESETS, RAINBOW_PRESET, SCANDI_VIBRANT_PRESET_IDS, TRADITIONAL_PRESET_IDS, createPresetDocument } from '../web/palette-studio/model.js';
import { generateStudioPalettesHeader, STUDIO_HEADER_URL } from './generate-studio-palettes.mjs';

test('firmware catalog is fresh and matches all 624 canonical web RGB bytes', async () => {
    const ids = ['candlelight','frosted-night','mulled-wine', ...SCANDI_VIBRANT_PRESET_IDS, ...TRADITIONAL_PRESET_IDS];
    const documents = ids.map(id => {
        const preset = PRESETS.find(item => item.id === id);
        assert(preset, 'Missing canonical preset: ' + id);
        return createPresetDocument(preset);
    });
    const rainbow = createPresetDocument(RAINBOW_PRESET);
    assert.deepEqual(documents[3].entries[0], [25, 62, 35]);
    assert.deepEqual(documents[ids.indexOf('holly-and-gold')].entries[0], [154, 78, 90]);
    assert.deepEqual(documents[ids.indexOf('midnight-bells')].entries[0], [51, 64, 89]);
    assert.deepEqual(rainbow.entries[0], [255, 102, 102]);
    assert.equal(rainbow.name, 'Rainbow (60% saturation)');
    const header = await readFile(STUDIO_HEADER_URL, 'utf8');
    assert.equal(header, generateStudioPalettesHeader(), 'Run node tools/generate-studio-palettes.mjs after changing studio presets.');
    assert.match(header, /#pragma once/);
    assert.match(header, /inline const std::array<Palette, 12> STUDIO_PALETTES/);
    assert.deepEqual([...header.matchAll(/^    \/\/ ([a-z0-9-]+)$/gm)].map(match => match[1]), ids);
    assert.deepEqual([...header.matchAll(/^ {4,8}"([^"]+)"$/gm)].map(match => match[1]),
        [...documents, rainbow].map(document => document.name));
    const bytes = [...header.matchAll(/\b0x([0-9a-f]{6})\b/g)].flatMap(match =>
        [0, 2, 4].map(offset => parseInt(match[1].slice(offset, offset + 2), 16)));
    assert.match(header, /inline const Palette STUDIO_RAINBOW_PALETTE\(/);
    assert.equal(bytes.length, 624);
    assert.deepEqual(bytes, [...documents, rainbow].flatMap(document => document.entries.flat()));
    ids.forEach((id, index) => {
        const name = 'STUDIO_' + id.toUpperCase().replaceAll('-', '_') + '_PALETTE';
        assert(header.includes('inline const Palette &' + name + ' = STUDIO_PALETTES[' + index + '];'));
    });
    for (const [group, members] of [['SCANDI_VIBRANT', SCANDI_VIBRANT_PRESET_IDS], ['TRADITIONAL', TRADITIONAL_PRESET_IDS]]) {
        const declaration = 'inline const std::array<const Palette*, ' + members.length + '> STUDIO_' + group + '_PALETTES = {{';
        const start = header.indexOf(declaration);
        assert(start >= 0, 'Missing pointer group: ' + group);
        const end = header.indexOf('}};', start);
        const body = header.slice(start + declaration.length, end);
        const actual = [...body.matchAll(/&([A-Z0-9_]+),/g)].map(match => match[1]);
        const expected = members.map(id => 'STUDIO_' + id.toUpperCase().replaceAll('-', '_') + '_PALETTE');
        assert.deepEqual(actual, expected);
        assert(!body.includes('Palette('), 'Groups must not duplicate RGB storage');
    }
    assert(!header.includes('STUDIO_SCANDI_MUTED_PALETTES'));
    for (const id of ['deep-forest','ember','monochrome','candy-cane','holly-and-pine',
        'fir-and-brass','winter-dusk','juniper-mist','nordic-linen','birch-and-stone','rosewood','birch-and-stone-vibrant','nordic-linen-vibrant','rosewood-vibrant']) {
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
