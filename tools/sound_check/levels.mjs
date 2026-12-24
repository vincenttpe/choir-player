/**
 * 量每個音的響度，寫進 site/catalog.js 的 HYMNAL_SAMPLES_LEVEL（換過音色之後跑）。
 *
 * 播放引擎校音量時要看整套每個音的響度，但播放時只下載這首用得到的幾個音（2026-12-24），所以先量好放在目錄裡。
 * 量法就是播放引擎自己的（site/js/sample-tune.js 的 measureSample）。只重量版本變了的音色；--all 全部重量。
 *
 * 用法（在 tools/sound_check/ 裡，先 npm ci）：node levels.mjs [--all]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { OfflineAudioContext } from 'node-web-audio-api';
import { measureSample } from '../../site/js/sample-tune.js';

const SITE = fileURLToPath(new URL('../../site/', import.meta.url)), FILE = SITE + 'catalog.js';
const js = readFileSync(FILE, 'utf8'), line = name => new RegExp(`^window\\.${name}=(.*);$`, 'm');
const get = name => { const m = line(name).exec(js); return m ? JSON.parse(m[1]) : null; };
const sets = get('HYMNAL_SAMPLES'), ver = get('HYMNAL_SAMPLES_VERSION'), was = process.argv.includes('--all') ? {} : get('HYMNAL_SAMPLES_LEVEL') || {};
const ctx = new OfflineAudioContext(2, 128, 44100), out = {};
/** 和播放引擎一樣把左右聲道平均成一軌再量 */
const mono = b => {
    const L = b.getChannelData(0);
    if (b.numberOfChannels < 2) return L;
    const R = b.getChannelData(1), m = new Float32Array(L.length);
    for (let i = 0; i < m.length; i++) m[i] = (L[i] + R[i]) / 2;
    return m;
};
let n = 0;
for (const inst of Object.keys(sets)) {
    const old = was[inst];
    if (old && old.v === ver[inst] && sets[inst].every(k => old.rms[k] != null)) { out[inst] = old; continue; }
    const rms = {};
    for (const k of sets[inst]) {
        const f = readFileSync(`${SITE}samples/${inst}/${k}.mp3`), b = await ctx.decodeAudioData(f.buffer.slice(f.byteOffset, f.byteOffset + f.length));
        rms[k] = +measureSample(mono(b), b.sampleRate).rms.toPrecision(6);
    }
    out[inst] = { v: ver[inst], rms };
    n++;
    console.log(`${inst}：${sets[inst].length} 個音`);
}
const text = `window.HYMNAL_SAMPLES_LEVEL=${JSON.stringify(out)};`;
writeFileSync(FILE, line('HYMNAL_SAMPLES_LEVEL').test(js) ? js.replace(line('HYMNAL_SAMPLES_LEVEL'), () => text) : js.trimEnd() + '\n' + text + '\n');
execFileSync('python3', [fileURLToPath(new URL('../stamp_version.py', import.meta.url))], { stdio: 'inherit' });
console.log(`ok：重量了 ${n} 套，共 ${Object.keys(out).length} 套`);
