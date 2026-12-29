/**
 * 一打開就選聲部（2026-12-29，Vincent「照這個樣子做」）：詩歌列表最上面問「你唱哪一部？」，選好之後收成一行。
 *
 * - 用的是播放引擎原有的「我的聲部」（HymnalPlayer.mine）：自己的聲部大聲一點、其他變小聲，換歌也記得。這裡只管畫面。
 * - 問過一次（選了或按「先不選」）就不再問，記在這台裝置（localStorage choir-part-asked）；以前在播放器裡選過的人也不問。
 * - 團長可以傳某一部專用的網址：?part=S、A、T、B（後面可以接 #s-m17 直接開那一首）。
 * - 播放引擎每次重畫詩歌列表都會清掉 #main，所以用 MutationObserver 補回來。
 * 樣式在 index.html。測試：tools/test_my_part.mjs。
 */
const ASKED = 'choir-part-asked';
export const PARTS = [['S', '女高音'], ['A', '女低音'], ['T', '男高音'], ['B', '男低音']];

/** 網址裡指定的聲部；沒有或不認得就回傳空字串 */
export function partFromUrl(search) {
    const k = (new URLSearchParams(search).get('part') || '').trim().toUpperCase();
    return PARTS.some(([p]) => p === k) ? k : '';
}

export function setup(player, linked) {
    const main = document.getElementById('main');
    let asked = false, picking = false;
    try { asked = localStorage.getItem(ASKED) === '1'; } catch (_e) { /* 無痕模式：只這次有效 */ }
    const done = () => {
        asked = true;
        picking = false;
        try { localStorage.setItem(ASKED, '1'); } catch (_e) { /* 無痕模式 */ }
    };
    const el = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text) e.textContent = text;
        if (tag === 'button') e.type = 'button';
        return e;
    };
    const colour = (e, k) => e.style.setProperty('--c', `var(--voice-${PARTS.findIndex(([p]) => p === k)})`);

    function card(now) {
        const box = el('section', 'partask'), h = el('h2', '', '你唱哪一部？'), grid = el('div', 'partask-grid');
        h.id = 'partAskTitle';
        box.setAttribute('aria-labelledby', h.id);
        for (const [k, name] of PARTS) {
            const b = el('button', '', name);
            colour(b, k);
            b.setAttribute('aria-pressed', String(now === k));
            b.onclick = () => choose(k);
            grid.appendChild(b);
        }
        const skip = el('button', 'partask-skip', '先不選，聽全部');
        skip.onclick = () => choose('');
        box.append(h, el('p', '', '你的聲部會比較大聲，其他聲部變成小聲的伴奏。'), grid, skip);
        return box;
    }
    function line(now) {
        const box = el('div', 'partline'), name = (PARTS.find(([k]) => k === now) || [])[1];
        if (now) colour(box, now);
        const b = el('button', '', name ? '更換' : '選聲部');
        b.onclick = () => { picking = true; draw(); main.querySelector('.partask [aria-pressed="true"], .partask-grid button').focus(); };
        box.append(el('span', '', '我的聲部：'), el('b', '', name || '不指定'), b);
        return box;
    }
    function choose(k) {
        player.mine(k);
        done();
        draw();
        const b = main.querySelector('.partline button');
        if (b) b.focus();
    }
    /* 詩歌列表才有搜尋框 #q；其他頁不放 */
    function draw() {
        const search = main.querySelector('#q'), old = main.querySelector('.partask, .partline');
        if (!search) return;
        const now = player.mine(), ask = picking || (!asked && !now), state = `${ask}|${now}`;
        if (old && old.dataset.state === state) return;
        const box = ask ? card(now) : line(now);
        box.dataset.state = state;
        if (old) old.replaceWith(box);
        else search.closest('.search').before(box);
    }

    if (linked) { player.mine(linked); done(); }
    new MutationObserver(draw).observe(main, { childList: true });
    document.addEventListener('click', () => setTimeout(draw));   // 在播放器裡換了聲部或按「還原聲部」：這一行跟著換
    draw();
}
