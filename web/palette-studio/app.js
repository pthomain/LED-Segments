// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pierre Thomain
import { defaultCosineCoeffs, paletteGradientCss } from './palette.js';
import {
    COEFFICIENTS, DEFAULT_NAME, APP_PRESETS, APP_PALETTE_TOTAL_WEIGHT, APP_SATURATION_PERCENT, PRESET_GROUPS,
    createPaletteDocument, createFixedPaletteDocument, createPresetDocument, createStoredPaletteDocument, getDocumentExport,
    parsePaletteDocument, restoreSavedPalette, samplePalette,
} from './model.js';

const $ = (id) => document.getElementById(id);
const STORAGE_KEY = 'led-segments.palette-studio.v1';
const CHANNELS = ['Red', 'Green', 'Blue'];
const CHANNEL_KEYS = ['r', 'g', 'b'];
const CHANNEL_COLOURS = ['#ff777c', '#9de3a7', '#83baff'];
let state = createPresetDocument(APP_PRESETS[0]);
let format = 'cpp';
let entries = [];
let controls = [];
let linked = {};
let playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let animationTime = 0;
let animationFrame = 0;
let lastFrameAt = 0;

function announce(message, error = false) {
    $('status-message').textContent = message;
    $('status-message').dataset.state = error ? 'error' : 'success';
}

try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
        const document = restoreSavedPalette(stored);
        state = document;
    }
} catch { /* A blocked or obsolete local store does not prevent editing. */ }

function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(createStoredPaletteDocument(currentDocument()))); }
    catch { /* Downloads remain available when browser storage is disabled. */ }
}

function inferLinks() {
    for (const { key } of COEFFICIENTS) {
        linked[key] = state.type === 'cosine' && state.coeffs[key].every((value) => value === state.coeffs[key][0]);
    }
}

function makeControls() {
    for (const meta of COEFFICIENTS) {
        const group = document.createElement('section');
        group.className = 'coefficient-group';
        const heading = document.createElement('div');
        heading.className = 'coefficient-heading';
        const title = document.createElement('h3');
        title.textContent = `${meta.title} · ${meta.key}`;
        const link = document.createElement('button');
        link.type = 'button';
        link.className = 'link-toggle';
        link.textContent = 'Link RGB';
        link.setAttribute('aria-label', `Link ${meta.title.toLowerCase()} RGB channels`);
        link.addEventListener('click', () => {
            if (state.type !== 'cosine') return;
            linked[meta.key] = !linked[meta.key];
            if (linked[meta.key]) state.coeffs[meta.key].fill(state.coeffs[meta.key][0]);
            refresh();
        });
        heading.append(title, link);
        const description = document.createElement('p');
        description.className = 'coefficient-description';
        description.textContent = meta.description;
        group.append(heading, description);
        for (let channel = 0; channel < 3; channel++) {
            const row = document.createElement('div');
            row.className = 'channel-control';
            const label = document.createElement('label');
            const id = `coefficient-${meta.key}-${CHANNEL_KEYS[channel]}`;
            label.htmlFor = id;
            label.className = 'channel-dot';
            label.dataset.channel = CHANNEL_KEYS[channel];
            label.textContent = CHANNEL_KEYS[channel].toUpperCase();
            const slider = document.createElement('input');
            const number = document.createElement('input');
            slider.type = 'range';
            slider.id = id;
            slider.className = 'coefficient-slider';
            slider.setAttribute('aria-label', `${meta.title} ${CHANNELS[channel].toLowerCase()}`);
            number.type = 'number';
            number.className = 'coefficient-number';
            number.id = `${id}-number`;
            number.setAttribute('aria-label', `${meta.title} ${CHANNELS[channel].toLowerCase()} value`);
            for (const input of [slider, number]) {
                input.min = meta.min;
                input.max = meta.max;
                input.step = meta.step;
            }
            const changeValue = (value) => {
                if (state.type !== 'cosine' || !Number.isFinite(value)) return;
                const bounded = Math.min(meta.max, Math.max(meta.min, value));
                if (linked[meta.key]) state.coeffs[meta.key].fill(bounded);
                else state.coeffs[meta.key][channel] = bounded;
                refresh();
            };
            slider.addEventListener('input', () => changeValue(slider.valueAsNumber));
            number.addEventListener('input', () => {
                const value = number.valueAsNumber;
                if (Number.isFinite(value) && value >= meta.min && value <= meta.max) changeValue(value);
            });
            number.addEventListener('change', () => {
                if (state.type !== 'cosine') return;
                changeValue(number.valueAsNumber);
                number.value = state.coeffs[meta.key][channel];
            });
            number.addEventListener('blur', () => { if (state.type === 'cosine') number.value = state.coeffs[meta.key][channel]; });
            row.append(label, slider, number);
            group.append(row);
            controls.push({ meta, channel, slider, number, link });
        }
        $('coefficient-controls').append(group);
    }
}

function currentDocument() {
    return state.type === 'fixed'
        ? createFixedPaletteDocument(state.name, state.entries)
        : createPaletteDocument(state.name, state.coeffs, state.saturationScale);
}

function syncControls() {
    const fixed = state.type === 'fixed';
    $('coefficient-intro').hidden = fixed;
    $('coefficient-controls').hidden = fixed;
    $('fixed-palette-notice').hidden = !fixed;
    for (const { meta, channel, slider, number, link } of controls) {
        slider.disabled = number.disabled = link.disabled = fixed;
        if (fixed) continue;
        const value = state.coeffs[meta.key][channel];
        slider.value = value;
        if (document.activeElement !== number) number.value = value;
        link.setAttribute('aria-pressed', String(linked[meta.key]));
    }
    const matching = APP_PRESETS.find(preset => {
        const document = createPresetDocument(preset);
        return document.type === state.type
            && document.saturationScale === state.saturationScale
            && JSON.stringify(fixed ? document.entries : document.coeffs)
                === JSON.stringify(fixed ? state.entries : state.coeffs);
    });
    $('fixed-palette-title').textContent = matching?.id === 'rainbow' ? 'Fixed FastLED palette' : 'Fixed RGB palette';
    $('fixed-palette-description').textContent = (matching?.id === 'rainbow'
        ? `These 16 colours come from FastLED Rainbow with saturation scaled to ${APP_SATURATION_PERCENT}%.` : 'These 16 RGB colours are fixed.')
        + ' This palette has no cosine coefficients. Select another palette or find a new one to edit a wave.';
    $('preset-select').value = matching?.id ?? '';
    $('scene-probability').textContent = matching
        ? `Shared Ground/Sky/Stars scene chance: ${matching.weight * 100 / APP_PALETTE_TOTAL_WEIGHT}%`
        : fixed ? 'Custom fixed palette' : 'Custom cosine palette';
}

function updateExport() {
    $('export-code').value = getDocumentExport(currentDocument(), format).text;
    for (const button of document.querySelectorAll('[data-export]')) {
        button.setAttribute('aria-pressed', String(button.dataset.export === format));
    }
}

async function copyText(text, message) {
    try {
        await navigator.clipboard.writeText(text);
        announce(message);
    } catch {
        $('export-code').focus();
        $('export-code').select();
        announce('Clipboard unavailable. Select and copy the export, or download it.', true);
    }
}

function refresh() {
    entries = currentDocument().entries;
    syncControls();
    $('palette-name').value = state.name;
    $('palette-gradient').style.background = paletteGradientCss(entries);
    $('palette-gradient').setAttribute('aria-label', `Looping gradient of ${state.name || DEFAULT_NAME}`);
    const saturation = state.saturationScale === undefined ? '' : ` · ${Math.round(state.saturationScale * 100)}% saturation scale`;
    $('palette-summary').textContent = `${state.type === 'fixed' ? 'Fixed' : 'Cosine'} palette · 16 colours · 48 bytes${saturation}`;
    const swatches = entries.map((rgb, index) => {
        const hex = `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'swatch';
        button.style.backgroundColor = hex;
        button.title = `${index.toString().padStart(2, '0')} · ${hex.toUpperCase()}`;
        button.setAttribute('aria-label', `Colour ${index + 1}: ${hex}; copy hex`);
        button.addEventListener('click', () => copyText(hex, `Copied ${hex.toUpperCase()}.`));
        return button;
    });
    $('palette-swatches').replaceChildren(...swatches);
    updateExport();
    drawCurves();
    drawPreviews();
    save();
}

function setDocument(document) {
    state = parsePaletteDocument(JSON.stringify(document));
    inferLinks();
    refresh();
}

function setPalette(name, coeffs) {
    setDocument(createPaletteDocument(name, coeffs));
}

function drawCurves() {
    const canvas = $('channel-curves');
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#26323d';
    for (let row = 0; row <= 4; row++) {
        const y = 12 + row * (height - 28) / 4;
        ctx.beginPath(); ctx.moveTo(12, y); ctx.lineTo(width - 12, y); ctx.stroke();
    }
    for (let channel = 0; channel < 3; channel++) {
        ctx.strokeStyle = CHANNEL_COLOURS[channel];
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let point = 0; point <= 16; point++) {
            const x = 12 + point * (width - 24) / 16;
            const y = height - 16 - entries[point % 16][channel] * (height - 28) / 255;
            if (!point) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
    }
}

const rgbCss = (rgb) => `rgb(${rgb.join(',')})`;
function drawStrip() {
    const canvas = $('strip-preview');
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#080c10';
    ctx.fillRect(0, 0, width, height);
    const count = 35;
    const spacing = (width - 32) / count;
    for (let pixel = 0; pixel < count; pixel++) {
        const x = 16 + (pixel + .5) * spacing;
        const colour = rgbCss(samplePalette(entries, pixel * 256 / count + animationTime * 24));
        ctx.shadowBlur = 16;
        ctx.shadowColor = colour;
        ctx.fillStyle = colour;
        ctx.beginPath(); ctx.arc(x, height / 2, spacing * .29, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
    }
}

function hashNoise(x, y, z) {
    let value = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647)) | 0;
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}
const mix = (a, b, t) => a + (b - a) * t;
function noise3(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const smooth = (fraction) => fraction * fraction * (3 - 2 * fraction);
    const u = smooth(x - ix), v = smooth(y - iy), w = smooth(z - iz);
    const plane = (depth) => mix(
        mix(hashNoise(ix, iy, depth), hashNoise(ix + 1, iy, depth), u),
        mix(hashNoise(ix, iy + 1, depth), hashNoise(ix + 1, iy + 1, depth), u), v);
    return mix(plane(iz), plane(iz + 1), w);
}

function drawNoise() {
    const canvas = $('noise-preview');
    const ctx = canvas.getContext('2d');
    const columns = 48, rows = 22;
    const cellWidth = canvas.width / columns, cellHeight = canvas.height / rows;
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            const value = noise3(column * .18 + animationTime * .13, row * .18, animationTime * .16);
            ctx.fillStyle = rgbCss(samplePalette(entries, value * 255));
            ctx.fillRect(column * cellWidth, row * cellHeight, Math.ceil(cellWidth), Math.ceil(cellHeight));
        }
    }
}

function drawPreviews() { drawStrip(); drawNoise(); }
function frame(now) {
    if (!playing || document.hidden) return;
    if (now - lastFrameAt >= 33) {
        animationTime += Math.min(now - lastFrameAt, 100) / 1000;
        lastFrameAt = now;
        drawPreviews();
    }
    animationFrame = requestAnimationFrame(frame);
}
function syncPlayback() {
    cancelAnimationFrame(animationFrame);
    $('toggle-animation').textContent = playing ? 'Pause previews' : 'Play previews';
    $('toggle-animation').setAttribute('aria-pressed', String(playing));
    if (playing && !document.hidden) {
        lastFrameAt = performance.now();
        animationFrame = requestAnimationFrame(frame);
    }
}

makeControls();
const custom = document.createElement('option');
custom.value = ''; custom.textContent = 'Custom palette';
$('preset-select').append(custom);
for (const { id, name } of PRESET_GROUPS) {
    const group = document.createElement('optgroup');
    group.label = name;
    for (const preset of APP_PRESETS.filter(item => (item.set ?? 'other') === id)) {
        const option = document.createElement('option');
        option.value = preset.id; option.textContent = `${preset.displayName} · ${preset.weight * 100 / APP_PALETTE_TOTAL_WEIGHT}%`;
        group.append(option);
    }
    $('preset-select').append(group);
}
$('preset-select').addEventListener('change', (event) => {
    const preset = APP_PRESETS.find((item) => item.id === event.target.value);
    if (preset) { setDocument(createPresetDocument(preset)); announce(`Loaded ${preset.displayName}.`); }
});
$('palette-name').addEventListener('input', (event) => {
    state.name = event.target.value;
    $('palette-gradient').setAttribute('aria-label', `Looping gradient of ${state.name || DEFAULT_NAME}`);
    updateExport(); save();
});
$('randomize').addEventListener('click', () => {
    const random = (low, high) => Math.round((low + Math.random() * (high - low)) * 100) / 100;
    const coeffs = {
        a: Array.from({ length: 3 }, () => random(.3, .7)),
        b: Array.from({ length: 3 }, () => random(.2, .6)),
        c: Array.from({ length: 3 }, () => random(.5, 2)),
        d: Array.from({ length: 3 }, () => random(0, 1)),
    };
    setPalette(state.type === 'fixed' ? DEFAULT_NAME : state.name, coeffs); announce('Generated a new editable cosine palette.');
});
$('reset').addEventListener('click', () => {
    setPalette(DEFAULT_NAME, defaultCosineCoeffs()); announce('Opened the original cosine coefficients as a custom palette.');
});
$('toggle-animation').addEventListener('click', () => { playing = !playing; syncPlayback(); });
document.addEventListener('visibilitychange', syncPlayback);
for (const button of document.querySelectorAll('[data-export]')) {
    button.addEventListener('click', () => { format = button.dataset.export; updateExport(); });
}
$('copy-export').addEventListener('click', () => copyText($('export-code').value, `Copied ${format === 'cpp' ? 'C++' : 'JSON'} export.`));
$('download-export').addEventListener('click', () => {
    const exported = getDocumentExport(currentDocument(), format);
    const url = URL.createObjectURL(new Blob([exported.text], { type: exported.mime }));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = exported.filename;
    anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce(`Downloaded ${exported.filename}.`);
});
$('import-palette').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
        const imported = parsePaletteDocument(await file.text());
        setDocument(imported); announce(`Loaded ${imported.name}.`);
    } catch (error) { announce(error.message, true); }
    event.target.value = '';
});
inferLinks();
refresh();
syncPlayback();
