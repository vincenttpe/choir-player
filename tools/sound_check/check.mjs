/**
 * 自動試聽檢查：把固定的幾段算出來，量響度、峰值、削平與爆音，和 baseline.json 比。
 *
 * 用法（在 tools/sound_check/ 裡，先 npm ci）：
 *   node check.mjs                    和 baseline.json 比，有差就列出來並以 1 結束
 *   node check.mjs --update           聽過、確定新的聲音是要的之後，重寫 baseline.json
 *   node check.mjs --all strings      21 首都用這個音色從頭算到尾，只列數字、不比對（找問題用，要幾分鐘）
 *   node check.mjs --all strings 60   同上，每首只算前 60 秒
 *   加上 --wav <資料夾>                順便存成 WAV 來聽
 *
 * 它抓得到「變大聲、變小聲、斷掉、破音、多了雜音」，聽不出好不好聽：音色與詮釋的好壞還是要人聽。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { cpus } from 'node:os';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { measure } from './metrics.mjs';

export const CASES = [
    { song: 'm17', inst: 'piano_lite', from: 0, to: 40 },
    { song: 'm17', inst: 'choir', from: 0, to: 40 },
    { song: 'm17', inst: 'choir', from: 0, to: 20, mine: 'A' },
    { song: 'm17', inst: 'brass', from: 0, to: 30 },
    { song: 'm18', inst: 'choir', from: 0, to: 40 },
    { song: 'm20', inst: 'piano', from: 195, to: 240 },
    { song: 'm01', inst: 'organ', from: 0, to: 40 },
    { song: 'm04', inst: 'strings', from: 0, to: 40 },
    { song: 'm06', inst: 'flute', from: 0, to: 30 },
    { song: 'm17', inst: 'chip_duo', from: 0, to: 20 },
];
/** 容許的差：響度與峰值是 dB，長度是秒。整段抓平均變化，5 秒一段抓局部的變化 */
export const TOL = { lufs: 1, part: 2, peak: 1.5, secs: .05, full: 20 };
export const nameOf = c => `${c.song} ${c.inst} ${c.from}～${c.to === Infinity ? '結尾' : c.to}${c.mine ? ` 我的聲部 ${c.mine}` : ''}`;

/** 兩次量測的差別，寫成人看得懂的話；沒有差別回傳空陣列 */
export function compare(was, now) {
    const out = [], sign = x => (x > 0 ? '+' : '') + x.toFixed(1);
    if (Math.abs(now.secs - was.secs) > TOL.secs) out.push(`長度 ${was.secs} → ${now.secs} 秒`);
    if (!(Math.abs(now.lufs - was.lufs) <= TOL.lufs)) out.push(`整段響度 ${was.lufs} → ${now.lufs}（${sign(now.lufs - was.lufs)} dB）`);
    for (let i = 0; i < Math.min(was.parts.length, now.parts.length); i++) {
        const d = now.parts[i] - was.parts[i];
        if (Math.abs(d) > TOL.part && Math.max(now.parts[i], was.parts[i]) > -50) out.push(`第 ${i * 5}～${i * 5 + 5} 秒的響度 ${was.parts[i]} → ${now.parts[i]}（${sign(d)} dB）`);
    }
    if (Math.abs(now.peak - was.peak) > TOL.peak) out.push(`峰值 ${was.peak} → ${now.peak} dBFS`);
    if (now.full > was.full + TOL.full) out.push(`削平的樣本 ${was.full} → ${now.full} 個`);
    if (now.clicks.length > was.clicks.length) out.push(`爆音 ${was.clicks.length} → ${now.clicks.length} 處：${now.clicks.filter(t => !was.clicks.some(w => Math.abs(w - t) < .02)).slice(0, 8).join('、')} 秒`);
    return out;
}

const ME = fileURLToPath(import.meta.url);

/** 分給幾個行程同時算；回傳和 cases 同順序的量測 */
function run(cases, wavDir) {
    const out = Array(cases.length), jobs = cases.map((c, i) => ({ i, c: { ...c, to: c.to === Infinity ? null : c.to }, wavDir }));
    return new Promise((ok, no) => {
        let left = Math.min(cases.length, Math.max(1, cpus().length));
        for (let k = left; k > 0; k--) {
            const w = fork(ME, ['--worker']);
            const next = () => (jobs.length ? w.send(jobs.shift()) : w.disconnect());
            w.on('message', m => { if (m.i != null) out[m.i] = m.r; next(); });
            w.on('exit', code => { if (code) no(new Error('算聲音的行程停了，錯誤在上面')); else if (!--left) ok(out); });
        }
    });
}

async function worker() {
    const { openPlayer, renderCase } = await import('./render.mjs');
    const player = await openPlayer();
    process.on('message', async ({ i, c, wavDir }) => {
        try {
            const chs = await renderCase(player, { ...c, to: c.to ?? Infinity });
            if (player.errors.length) throw new Error('頁面有錯誤：' + player.errors.join('；'));
            if (wavDir) saveWav(`${wavDir}/${c.song}-${c.inst}.wav`, chs);
            process.send({ i, r: measure(chs) });
        } catch (e) { console.error(`✗ ${nameOf({ ...c, to: c.to ?? Infinity })}：${e.stack || e}`); process.exit(1); }
    });
    process.on('disconnect', () => process.exit(0));
    process.send({});
}

function saveWav(file, [L, R]) {
    const b = Buffer.alloc(44 + L.length * 4);
    b.write('RIFF', 0); b.writeUInt32LE(36 + L.length * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
    b.writeUInt32LE(44100, 24); b.writeUInt32LE(176400, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(L.length * 4, 40);
    for (let i = 0; i < L.length; i++) { b.writeInt16LE(Math.round(L[i] * 32767), 44 + i * 4); b.writeInt16LE(Math.round(R[i] * 32767), 46 + i * 4); }
    writeFileSync(file, b);
}

const line = r => `響度 ${r.lufs}、峰值 ${r.peak}、削平 ${r.full}、爆音 ${r.clicks.length}${r.clicks.length ? `（${r.clicks.slice(0, 6).join('、')}${r.clicks.length > 6 ? '…' : ''} 秒）` : ''}`;

async function main(argv) {
    const all = argv.indexOf('--all'), wavAt = argv.indexOf('--wav'), wavDir = wavAt < 0 ? null : argv[wavAt + 1];
    if (wavDir) mkdirSync(wavDir, { recursive: true });
    if (all >= 0) {
        const inst = argv[all + 1], to = Number(argv[all + 2]) || Infinity, cases = Array.from({ length: 21 }, (_v, i) => ({ song: `m${String(i + 1).padStart(2, '0')}`, inst, from: 0, to }));
        const rs = await run(cases, wavDir);
        rs.forEach((r, i) => console.log(`${cases[i].song} ${inst}：${line(r)}`));
        return 0;
    }
    const file = new URL('baseline.json', import.meta.url), rs = await run(CASES, wavDir);
    if (argv.includes('--update')) {
        writeFileSync(file, '{\n' + CASES.map((c, i) => `  ${JSON.stringify(nameOf(c))}: ${JSON.stringify(rs[i])}`).join(',\n') + '\n}\n');
        rs.forEach((r, i) => console.log(`${nameOf(CASES[i])}：${line(r)}`));
        console.log('已重寫 baseline.json');
        return 0;
    }
    const base = JSON.parse(readFileSync(file, 'utf8'));
    let bad = 0;
    CASES.forEach((c, i) => {
        const was = base[nameOf(c)], d = was ? compare(was, rs[i]) : ['baseline.json 沒有這一段（跑 --update）'];
        console.log(`${d.length ? '✗' : '✓'} ${nameOf(c)}：${line(rs[i])}`);
        for (const x of d) console.log(`    ${x}`);
        if (d.length) bad++;
    });
    console.log(bad ? `\n${bad} 段和之前不同。是想要的改變就聽過之後跑 node check.mjs --update，把新的 baseline.json 一起提交` : '\n聲音和之前一樣');
    return bad ? 1 : 0;
}

if (process.argv[1] === ME) {
    if (process.argv.includes('--worker')) worker();
    else main(process.argv.slice(2)).then(c => process.exit(c), e => { console.error(e); process.exit(1); });
}
