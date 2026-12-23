/** 量測與比對本身的測試：用知道答案的聲音，確認量得準、該抓的抓得到。用法：node test_metrics.mjs */
import { measure, findClicks } from './metrics.mjs';
import { compare, CASES, nameOf } from './check.mjs';

const SR = 44100;
let bad = 0;
const ok = (name, cond, got) => { console.log(`${cond ? 'ok' : 'FAIL'} ${name}${cond ? '' : `（${got}）`}`); if (!cond) bad++; };
const sine = (secs, f, amp) => Float32Array.from({ length: SR * secs }, (_v, i) => amp * Math.sin(2 * Math.PI * f * i / SR));
/** 像鋼琴的和弦：每半秒一下快起音、慢慢變小，加一點雜訊 */
const notes = secs => {
    let s = 7;
    const rnd = () => (s = s * 16807 % 2147483647) / 2147483647 * 2 - 1;
    return Float32Array.from({ length: SR * secs }, (_v, i) => {
        const t = i / SR % .5, env = Math.min(1, t / .004) * Math.exp(-t * 5);
        return env * .12 * [220, 277, 330, 440, 880, 1760].reduce((a, f) => a + Math.sin(2 * Math.PI * f * t), 0) + 3e-4 * rnd();
    });
};
const copy = x => Float32Array.from(x);

// BS.1770：左右聲道同樣的 997 Hz、振幅 -20 dBFS 的正弦波是 -20 LUFS（單一聲道 -23）
const a = sine(10, 997, .1), m = measure([a, a]);
ok('997 Hz、-20 dBFS 的響度是 -20 LUFS', Math.abs(m.lufs + 20) < .15, m.lufs);
ok('峰值 -20 dBFS', Math.abs(m.peak + 20) < .1, m.peak);
ok('長度 10 秒、兩段', m.secs === 10 && m.parts.length === 2, JSON.stringify(m));
ok('正弦波沒有爆音、沒有削平', !m.clicks.length && !m.full, JSON.stringify(m));
ok('只有一邊有聲音時少 3 dB', Math.abs(measure([a, new Float32Array(a.length)]).lufs + 23) < .15);
ok('100 Hz 比 997 Hz 少算一點（低頻濾掉）', (d => d > .5 && d < 2)(m.lufs - measure([sine(10, 100, .1), sine(10, 100, .1)]).lufs));

const base = notes(10), mb = measure([base, base]);
ok('每半秒一次的快起音不算爆音', !mb.clicks.length, mb.clicks);
{
    const x = copy(base);   // 3 秒處斷掉 20 毫秒：進和出各跳一下
    x.fill(0, 3.2 * SR, 3.22 * SR);
    const t = findClicks([x, x]);
    ok('聲音斷掉一小段抓得到', t.some(v => Math.abs(v - 3.2) < .003), t);
}
{
    const x = copy(base);   // 跳一下：從 6.3 秒開始整個往上移 0.05，再慢慢回來
    for (let i = 0; i < SR * .2; i++) x[Math.round(6.3 * SR) + i] += .05 * Math.exp(-i / 2000);
    const t = findClicks([base, x]);
    ok('只有一邊跳一下也抓得到，而且只算一次', t.length === 1 && Math.abs(t[0] - 6.3) < .003, t);
}
{
    const x = base.map(v => Math.max(-1, Math.min(32767 / 32768, v * 3)));
    ok('削平數得出來', measure([x, x]).full > 1000);
}

// 比對
ok('一樣就沒有差別', !compare(mb, mb).length);
const g = db => { const k = 10 ** (db / 20), x = base.map(v => v * k); return measure([x, x]); };
ok('大聲 0.5 dB 放過', !compare(mb, g(.5)).length, compare(mb, g(.5)));
ok('小聲 3 dB 抓得到', compare(mb, g(-3)).some(s => s.startsWith('整段響度')));
{
    const x = copy(base);
    x.fill(0, 5 * SR);
    ok('後半沒聲音抓得到', compare(mb, measure([x, x])).some(s => s.startsWith('第 5～10 秒')));
    ok('整段無聲抓得到', compare(mb, measure([new Float32Array(x.length), new Float32Array(x.length)])).length > 0);
    ok('短一秒抓得到', compare(mb, measure([base.subarray(0, 9 * SR), base.subarray(0, 9 * SR)])).some(s => s.startsWith('長度')));
}
ok('多一處爆音抓得到', compare({ ...mb, clicks: [1] }, { ...mb, clicks: [1, 4.5] }).join().includes('4.5'));
ok('檢查的段落名稱不重複', new Set(CASES.map(nameOf)).size === CASES.length);

console.log(bad ? `\n${bad} 項不對` : '\n全部通過');
process.exit(bad ? 1 : 0);
