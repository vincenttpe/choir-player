/* 詩歌本主程式：自原單檔 hymnal.html 拆出（docs/HYMNAL_INTEGRATION_BLUEPRINT.md 步驟 3）。
   由 boot.js 取得目錄（window.HYMNAL_CATALOG／HYMNAL_SAMPLES）與 HymnalAPI 之後才載入。 */
(()=>{
'use strict';
document.documentElement.lang=document.documentElement.lang||'zh-Hant';
const $=(s,r=document)=>r.querySelector(s);
const HX=window.HymnalExpression;if(!HX)throw new Error('expression.js 沒有載入（boot.js 應該先載入它）');
/* 表情與時間軸在 expression.js（2026-12-19 拆出，backlog #43）；名稱照舊，flatten 帶上這裡的 backingUnder */
const {INSTR_PART,PHRASE_GAP,tempoList,makeTime,EXPR,exprKnee,PHRASE,velGain,exprTempo,PLAIN,plainDyn,exprShape,beatLevels,countBeats,pitchNotes,exprBeats,SWELL,ccSwell,phraseNums,SUBJECT,subjectLift,LEAN,harmonyLean,ARCH,lineCuts,archLines,LINE,lineBreaths,phraseArch,ACCENT,hymnAccents}=HX,flatten=(m,expr)=>HX.flatten(m,expr,backingUnder);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const IC={
 stop:'<svg class="i i--solid" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>',
 play:'<svg class="i i--solid" viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>',
 pause:'<svg class="i i--solid" viewBox="0 0 24 24"><rect x="6" y="4.5" width="4" height="15" rx="1"/><rect x="14" y="4.5" width="4" height="15" rx="1"/></svg>',
 prev:'<svg class="i" viewBox="0 0 24 24"><path d="M6 5v14M19 5l-10 7 10 7z"/></svg>',
 next:'<svg class="i" viewBox="0 0 24 24"><path d="M18 5v14M5 5l10 7-10 7z"/></svg>',
 repeat:'<svg class="i" viewBox="0 0 24 24"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>',
 tune:'<svg class="i" viewBox="0 0 24 24"><path d="M4 12h16M12 4v3M12 17v3"/><path d="M4 16c3 0 3-7 6-7s3 6 6 6 2-3 4-3"/></svg>',
 mic:'<svg class="i" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
 plus:'<svg class="i" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
 search:'<svg class="i" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
 share:'<svg class="i" viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
 edit:'<svg class="i" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
 trash:'<svg class="i" viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
 up:'<svg class="i" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
 down:'<svg class="i" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
 x:'<svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
 list:'<svg class="i" viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
 chevron:'<svg class="i" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
 copy:'<svg class="i" viewBox="0 0 24 24"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
 slides:'<svg class="i" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M12 16v4M8 20h8"/></svg>',
 ext:'<svg class="i" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>'
};
const LANGS=[['cht','繁'],['chs','简'],['yue','粵'],['eng','EN'],['tw','台']];
const LANG_NAME={cht:'繁體中文',chs:'简体中文',yue:'粵語',eng:'English',tw:'台語'};

/* ---------- note-string parser for built-in songs ---------- */
const LET={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function parsePart(name,str){
  const notes=[],bars=[];let t=0;
  for(const tok of str.trim().split(/\s+/)){
    if(tok==='|'){bars.push(t);continue}
    const m=tok.match(/^([A-G])(#|b)?(\d)(?:\/([\d.]+))?(~)?$/);
    if(!m){const r=tok.match(/^r(?:\/([\d.]+))?$/);if(r){t+=r[1]?+r[1]:1;continue}throw new Error('bad token '+tok)}
    const d=m[4]?+m[4]:1;
    notes.push({t,d,p:12*(+m[3]+1)+LET[m[1]]+(m[2]==='#'?1:m[2]==='b'?-1:0),tie:!!m[5]});
    t+=d;
  }
  return {name,notes,bars};
}
function satb(parts,meta){
  const names=['女高音 S','女低音 A','男高音 T','男低音 B'];
  const ps=parts.map((s,i)=>parsePart(names[i],s));
  return {...meta,parts:ps.map(p=>({name:p.name,notes:p.notes})),bars:ps[0].bars};
}

/* ---------- built-in public-domain hymns ---------- */
const BUILTIN=[
{id:'b001',no:'001',builtin:true,
 title:{cht:'讚美三一頌',chs:'赞美三一颂',eng:'Doxology'},
 words:'Thomas Ken（1674）',music:'Louis Bourgeois《日內瓦詩篇》（1551）',tune:'OLD HUNDREDTH',key:'G 大調',meter:'L.M.（8.8.8.8）',
 scripture:{ref:'詩篇 150:6（和合本）',text:'凡有氣息的都要讚美耶和華！你們要讚美耶和華！'},
 lyrics:{
  cht:'讚美真神萬福之根，\n世上萬民讚美主恩，\n天使天軍讚美主名，\n讚美聖父、聖子、聖靈。\n阿們。',
  chs:'赞美真神万福之根，\n世上万民赞美主恩，\n天使天军赞美主名，\n赞美圣父、圣子、圣灵。\n阿们。',
  eng:'Praise God, from whom all blessings flow;\nPraise Him, all creatures here below;\nPraise Him above, ye heavenly host;\nPraise Father, Son, and Holy Ghost.\nAmen.'},
 video:'',
 score:satb([
  'G4/2 G4 F#4 E4 D4 G4 A4 B4/2 | B4/2 B4 B4 A4 G4 C5 B4 A4/2 | G4/2 A4 B4 A4 G4 E4 F#4 G4/2 | D5/2 B4 G4 A4 C5 B4 A4 G4/2 | G4/2 G4/2',
  'D4/2 E4 D4 E4 B3 E4 F#4 G4/2 | G4/2 G4 G4 F#4 E4 E4 D4 D4/2 | D4/2 D4 D4 D4 B3 C4 D4 D4/2 | G4/2 G4 C4 D4 E4 G4 F#4 D4/2 | E4/2 D4/2',
  'B3/2 B3 F#3 G3 G3 B3 A3 D4/2 | D4/2 B3 D4 D4 B3 G3 G3 F#3/2 | B3/2 F#3 G3 F#3 G3 A3 F#3 G3/2 | B3/2 B3 G3 A3 A3 D4 D4 B3/2 | C4/2 B3/2',
  'G3/2 E3 D3 C3 B2 E3 D3 G2/2 | G3/2 E3 B2 D3 E3 C3 G3 D3/2 | G3/2 D3 G3 D3 E3 A2 D3 G2/2 | B2/2 E3 E3 D3 A2 B2 D3 G3/2 | C3/2 G2/2'
 ],{bpm:88,beats:0,ks:1})},
{id:'b002',no:'002',builtin:true,
 title:{cht:'奇異恩典',chs:'奇异恩典',eng:'Amazing Grace'},
 words:'John Newton（1779）',music:'美國傳統旋律（1829）',tune:'NEW BRITAIN',key:'G 大調',meter:'C.M.（8.6.8.6）・3/4 拍',
 scripture:{ref:'以弗所書 2:8（和合本）',text:'你們得救是本乎恩，也因著信；這並不是出於自己，乃是神所賜的。'},
 lyrics:{eng:"Amazing grace! how sweet the sound,\nThat saved a wretch like me!\nI once was lost, but now am found;\nWas blind, but now I see.\n\n'Twas grace that taught my heart to fear,\nAnd grace my fears relieved;\nHow precious did that grace appear\nThe hour I first believed!\n\nThrough many dangers, toils and snares,\nI have already come;\n'Tis grace hath brought me safe thus far,\nAnd grace will lead me home."},
 video:'',
 score:satb([
  'D4 | G4/2 B4/0.5 G4/0.5 | B4/2 A4 | G4/2 E4 | D4/2 D4 | G4/2 B4/0.5 G4/0.5 | B4/2 A4 | D5/3~ | D5/2 B4 | D5/2 B4/0.5 G4/0.5 | B4/2 A4 | G4/2 E4 | D4/2 D4 | G4/2 B4/0.5 G4/0.5 | B4/2 A4 | G4/3',
  'B3 | D4/3 | D4/2 F#4 | E4/3 | D4/3 | D4/3 | E4/2 D4 | F#4/3~ | F#4/2 G4 | G4/3 | G4/2 F#4 | E4/3 | D4/3 | E4/3 | D4/2 C4 | B3/3',
  'G3 | B3/3 | G3/2 A3 | C4/3 | B3/3 | B3/3 | B3/2 A3 | A3/3~ | A3/2 B3 | B3/3 | D4/2 D4 | C4/3 | B3/3 | B3/3 | B3/2 A3 | G3/3',
  'G2 | G2/3 | B2/2 D3 | E3/3 | G2/3 | G2/3 | E3/2 F#3 | D3/3~ | D3/2 G2 | G2/3 | G2/2 D3 | E3/3 | G2/3 | E3/3 | D3/2 D3 | G2/3'
 ],{bpm:84,beats:3,beatUnit:4,ks:1})}
];

/* ---------- song catalog (optional data file) ---------- */
const tidyCredit=w=>String(w||'').replace(/[\s\u3000]{2,}/g,'；').replace(/\s*；\s*/g,'；').trim();
const CATALOG=Array.isArray(window.HYMNAL_CATALOG)&&window.HYMNAL_CATALOG.length?window.HYMNAL_CATALOG.map(c=>({...c,credit:tidyCredit(c.words),words:'',music:'',builtin:true,catalog:true})):null;
const BASE=CATALOG||BUILTIN;
const INSTS=[['choir','詩班（啊）'],['oo','詩班（嗚）'],['piano','鋼琴'],['piano_lite','鋼琴（輕量版）'],['epiano','電鋼琴'],['organ','風琴'],['organ_soft','柔和風琴'],['strings','弦樂'],['violin','小提琴'],['viola','中提琴'],['cello','大提琴'],['flute','長笛'],['oboe','雙簧管'],['clarinet','單簧管'],['bassoon','低音管'],['sax','薩克斯風'],['brass','銅管'],['trumpet','小號'],['horn','法國號'],['trombone','長號'],['tuba','低音號'],['guitar','木吉他'],['harp','豎琴'],['vibes','顫音琴'],['glock','鐘琴'],['chip_lead','復古電玩（主旋律）'],['chip_harm','復古電玩（和聲）'],['chip_mid','復古電玩（中音）'],['chip_bass','復古電玩（低音）'],['chip_duo','復古電玩（雙聲道）'],['musicbox','八音盒']].filter(x=>!window.HYMNAL_INSTS||window.HYMNAL_INSTS.includes(x[0]));
/* 復古電玩（2026-12-23）：早年家用遊戲機的脈衝波與三角波，用音量巨集修飾，即時合成（chip.js，boot.js 載入）。
   對年長使用者有特殊意義，保留原味。chip.js 載不到時 RETRO 是空的，這幾種照下面 voice() 的合成預設音播 */
const HC=window.HymnalChip||null,RETRO=HC?HC.RETRO:{};
/* 背景播放與做成音檔（audio-file.js，2026-12-23，backlog #46 第二輪）：先把音樂算成檔案。載不到時這兩項不出現，其他照舊。
   AF 在播放器定義完之後接上（見 attach）*/
const HA=window.HymnalAudioFile||null;let AF=null;
/* 錄下自己（record.js，2026-12-24，backlog #46）：載不到時按鈕不出現。錄音與重聽時 P.take 是它的，見 P.take */
const HR=window.HymnalRecorder||null;let REC=null;
/* 看音準（pitch.js，2026-12-24，backlog #46）：唱的時候看偏高或偏低，麥克風用 record.js 的；載不到時按鈕不出現 */
const HTN=window.HymnalPitch||null;let TUNE=null;
/* ensembles (2026-11-21): one tap gives each part an instrument, top voice to bottom by average pitch, as a church brass
   or wind quartet would play a hymn. The alto in brass is the horn (2026-12-05): VSCO's horn has no recording between
   MIDI 60 and 74, right where an alto sings, so `brass` switched to the trumpet there; `horn` fills 61-77 with the Iowa MIS
   horn (tuned note by note). Fewer parts spread over the top and the bottom.
   The strings are VSCO-2 CE section recordings (no solo viola or cello), so the quartet is a string section split in four.
   An ensemble is a value of the all-parts instrument setting (`ens:<key>`), so it follows every song; see P.partInst */
const ENS='ens:',ensOf=v=>typeof v==='string'&&v.startsWith(ENS)?ENSEMBLES[v.slice(ENS.length)]||null:null,
 /* every instrument menu has the same layers (2026-11-21 critique: four places to pick a sound, 24 sounds on one level):
    the four a church uses most, then the ensembles (all-parts menus only), then the rest in menu order; all 24 stay */
 INST_COMMON=['piano_lite','piano','choir','organ','strings','brass'].filter(k=>INSTS.some(x=>x[0]===k)),
 instOpt=(k,n,sel)=>`<option value="${k}" ${sel===k?'selected':''}>${n}</option>`,
 instGroup=(label,keys,sel)=>`<optgroup label="${label}">${keys.map(k=>instOpt(k,(INSTS.find(x=>x[0]===k)||[k,k])[1],sel)).join('')}</optgroup>`,
 instGroups=(sel,ens='')=>instGroup('常用',INST_COMMON,sel)+ens+instGroup('更多樂器',INSTS.map(x=>x[0]).filter(k=>!INST_COMMON.includes(k)),sel),
 instOptions=(sel0,s)=>{const sel=gmUses(s)?'gm':sel0;return gmOpt(s)+instGroups(sel,`<optgroup label="合奏組合">${Object.entries(ENSEMBLES).map(([k,e])=>instOpt(ENS+k,e.label,sel)).join('')}</optgroup>`)},
 instLabel=v=>{const e=ensOf(v);return e?e.label:GM_LABEL[v]||(INSTS.find(x=>x[0]===v)||INSTS.find(x=>x[0]==='piano_lite'))[1]};
/* 本機 MIDI 的樂器（2026-12-17，Vincent「請協助製作」）：開本機 MIDI 檔時照每個聲道的 program change（GM 編號 0–127）
   選音色：有這個樂器的取樣就用它，沒有就用同一家族（GM 每 8 號一族）有的，再沒有就鋼琴。鋼琴用完整的鋼琴（piano），不用輕量版（2026-12-17，Vincent：「鋼琴音色直接用鋼琴 不要用輕量版」）。人聲（52–54）照「音色」選單，
   和以前一樣。撥弦（45 撥奏、46 豎琴）不拿拉奏的弦樂代替，用鋼琴。第 10 聲道是打擊樂：照音高打鼓組的取樣（DRUM_KIT，
   GM 打擊樂的音高；35 大鼓 2、40 小鼓 2、57 銅鈸 2 借相近的那一個），沒有取樣的音高不出聲 */
const GM_LABEL={contrabass:'低音提琴',timpani:'定音鼓',drums:'鼓組'},
 GM_EXACT={19:'organ',20:'organ_soft',40:'violin',41:'viola',42:'cello',43:'contrabass',47:'timpani',56:'trumpet',57:'trombone',58:'tuba',59:'trumpet',60:'horn',68:'oboe',69:'oboe',70:'bassoon',71:'clarinet',73:'flute'},
 GM_FAMILY=['piano','','organ','','','strings','strings','brass','clarinet','flute'],GM_PLUCK=new Set([45,46]),GM_VOICE=new Set([52,53,54]),
 gmHas=k=>!!(SAMPLE_SETS[baseOf(k)]||[]).length,
 gmInst=pg=>{if(pg==null||GM_VOICE.has(pg))return'';for(const k of [GM_EXACT[pg],GM_PLUCK.has(pg)?'':GM_FAMILY[pg>>3]])if(k&&gmHas(k))return k;return'piano'},
 /* 檔案裡有打擊樂，或有鋼琴（0）以外、不是人聲的樂器，才照檔案的樂器；全部是鋼琴或沒寫的檔案照「音色」選單，和以前一樣 */
 gmFile=s=>{const sc=s&&s.gm&&getScore(s);if(!sc)return false;if(sc.gmAny==null)sc.gmAny=sc.parts.some(p=>p.drum||p.gm>0&&!!gmInst(p.gm));return sc.gmAny},
 /* 「音色」選單選了別的樂器，這首就改照選單（s.gmUse=false）；選回「照檔案裡的樂器」再照檔案。打擊樂一直是鼓組 */
 gmUses=s=>gmFile(s)&&s.gmUse!==false,
 gmOpt=s=>gmFile(s)?`<optgroup label="這個 MIDI 檔"><option value="gm" ${gmUses(s)?'selected':''}>照檔案裡的樂器</option></optgroup>`:'',
 DRUM_KIT={35:36,36:36,38:38,40:38,49:49,57:49,54:54,80:80,81:81},
 /* 軌名寫人聲的軌（2026-12-17，Vincent「開這個 PR」）：照檔案裡的樂器時，軌名有 Soprano、Alto、Tenor、Bass（也認 Mezzo、
    Contralto、Countertenor、Baritone，中文的女高、女中、女低、男高、男中、男低，或整個軌名只是 S、A、T、B 加編號）的軌
    用詩班唱，不管它的樂器編號：MuseScore 等軟體匯出時常把聲部配成長笛、雙簧管等樂器。「音色」選單是詩班就用那一組，
    不是就用「詩班（啊）」；女高、女低、男高、男低照軌名分（choirSec）。寧可少認也不要誤認：名稱後面直接接樂器的
    （Alto Sax、Bass Guitar、Tenor Drum、Bass Clarinet…）、Double、Electric 等開頭的 Bass、打擊樂、貝斯（GM 32–39）
    與低音提琴（43）的軌都照樂器編號。自己在混音裡替一部選的音色照舊優先 */
 GM_SING=[[/\b(mezzo|contralto|countertenor)\b/i,'a'],[/\bsoprano\b/i,'s'],[/\balto\b/i,'a'],[/\btenor\b/i,'t'],[/\b(bass|baritone)\b/i,'b'],
  [/女高/,'s'],[/女中|女低/,'a'],[/男高/,'t'],[/男中|男低/,'b']],
 GM_NOT_SING=/\b(soprano|alto|tenor|bass|baritone)\s*(sax|flute|fl\b|clar|cl\b|trom|tbn|guit|gtr|drum|recorder|horn|oboe|tuba|viol|cornet|bugle|banjo|uke|synth|pad)|\b(double|string|electric|acoustic|fretless|synth|slap|upright|finger\w*|pick\w*)\s*bass\b/i,
 gmSing=pt=>{if(!pt||pt.drum||pt.gm>=32&&pt.gm<40||pt.gm===43)return'';const nm=String(pt.name||'').trim();if(!nm||GM_NOT_SING.test(nm))return'';
  const m=/^(\d+[\s.:_-]*)?([SATB])\d?\.?$/.exec(nm);if(m)return m[2].toLowerCase();for(const[re,r]of GM_SING)if(re.test(nm))return r;return''},
 gmChoir=()=>{const k=instKey(S.settings.inst);return isChoir(k)?k:['choir','oo'].find(isChoir)||''};
const ENSEMBLES={strings4:{label:'弦樂四重奏',insts:['violin','violin','viola','cello']},brass4:{label:'銅管四重奏',insts:['trumpet','horn','trombone','tuba']},winds4:{label:'木管四重奏',insts:['flute','oboe','clarinet','bassoon']},retro4:{label:'復古電玩四重奏',insts:['chip_lead','chip_harm','chip_mid','chip_bass']}},
 ensembleInsts=(parts,insts)=>{const avg=pt=>pt.notes.length?pt.notes.reduce((a,n)=>a+n.p,0)/pt.notes.length:-Infinity,
  order=parts.map((_,i)=>i).filter(i=>!parts[i].drum).sort((a,b)=>avg(parts[b])-avg(parts[a])),n=order.length,out=Array(parts.length).fill('');
  order.forEach((pi,r)=>{out[pi]=insts[n<2?0:Math.round(r*(insts.length-1)/(n-1))]});return out};
const b64buf=b=>{const s=atob(b),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u.buffer};
/* sampled instruments (FluidR3_GM, one set per INSTS key; see data/songs/README.md). The catalog lists
   {inst:[midi keys]}; an instrument without a set, or whose set is still loading, plays the synth voice. */
const SAMPLE_SETS=(()=>{const s=window.HYMNAL_SAMPLES;return s&&typeof s==='object'&&!Array.isArray(s)?s:{}})();
/* choir (2026-12-15): epic-choir (real singers of VocalSet, 3-10 summed per note, CC BY 4.0) recorded each section on
   its own, so `choir` (ah) and `oo` are four sets, one per section, and each part sings with its own section: a part
   named S/A/T/B (or 上聲部/下聲部) takes that section, any other by its place from the top (as the ensembles do). A
   note far outside its section (a tenor line written down in the bass) borrows the next section. When a site has no
   section sets (an older sample bundle with one `choir` set), `choir` and `oo` play as before */
const CHOIR={choir:{s:'choir_s',a:'choir_a',t:'choir_t',b:'choir_b'},oo:{s:'oo_s',a:'oo_a',t:'oo_t',b:'oo_b'}},CHOIR_ORDER=['s','a','t','b'],
 isChoir=k=>!!CHOIR[k]&&CHOIR_ORDER.every(s=>SAMPLE_SETS[CHOIR[k][s]]),
 /* sung vowels (2026-12-15, Vincent: the choir sang every word on "ah"): a song whose MIDI carries lyric events
    ("syllable|vowel", written by tools/add_lyric_vowels.py in vincenttpe/choir-player) gives each note the vowel of its syllable, and `choir` sings it on
    that vowel's recording of the same section: ee_s, eh_s, oh_s, oo_s (ah stays choir_s). The notes of a melisma keep
    the vowel of their syllable. A vowel set that is missing or not loaded yet falls back to ah */
 CHOIR_VOWELS=['ee','eh','oh','oo'],vowelSet=(sec,vw)=>vw&&vw!=='ah'&&CHOIR_VOWELS.includes(vw)?vw+'_'+sec.slice(-1):sec,
 /* the keys of a vowel set that cover the pitches [lo,hi]: one recorded key at or below lo up to one at or above hi */
 vowelKeys=(set,r)=>{const ks=(SAMPLE_SETS[set]||[]).map(Number).sort((a,b)=>a-b);if(!r||!ks.length)return ks;
  let i=0,j=ks.length-1;while(i<j&&ks[i+1]<=r[0])i++;while(j>i&&ks[j-1]>=r[1])j--;return ks.slice(i,j+1)},
 CHOIR_SEC=new Set([...Object.values(CHOIR).flatMap(c=>Object.values(c)),...CHOIR_VOWELS.flatMap(v=>CHOIR_ORDER.map(s=>v+'_'+s))]),
 choirSpan=set=>{const ks=(SAMPLE_SETS[set]||[]).map(Number);return ks.length?[Math.min(...ks),Math.max(...ks)]:null},
 voiceBacking=()=>SAMPLE_SETS.strings?'strings':'piano_lite',
 /* a written piano accompaniment (2026-12-24, Vincent「到那天鋼琴伴奏與四部分開」): a part named Piano/鋼琴 is not one of the
    voices. It stays a piano whatever the all-parts instrument is (before, the choir setting turned it into strings), takes
    no chair in an ensemble or on the choir's stage, and is left out of the auto-drawn score, whose two staves are the
    choir's. A file whose parts are all called Piano has no accompaniment: those are the voices. A part named Guitar/吉他
   or Flute/長笛 is an accompaniment the same way and always sounds as that instrument (2026-12-25, Vincent「708 能用吉他
   伴奏？」「705有些裝飾音，和過門可以加上長笛？」); 電鋼琴 likewise, and it must be tried before the catch-all 鋼琴 (535) */
 PIANO_PART=/piano|鋼琴|guitar|吉他|flute|長笛|french horn|法國號|\bharp\b|豎琴|strings|弦樂|timpani|定音鼓|brass|銅管|爵士鼓|organ|管風琴|saxophone|薩克斯風/i,BACKING=[[/爵士鼓/,'jazzkit','爵士鼓'],[/saxophone|薩克斯風/i,'sax','薩克斯風'],[/organ|管風琴/i,'organ_soft','管風琴'],[/brass|銅管/i,'brass','銅管'],[/strings|弦樂/i,'strings','弦樂'],[/timpani|定音鼓/i,'timpani','定音鼓'],[/guitar|吉他/i,'guitar','吉他'],[/flute|長笛/i,'flute','長笛'],[/french horn|法國號/i,'horn','法國號'],[/\bharp\b|豎琴/i,'harp','豎琴'],[/電鋼琴|electric piano/i,'epiano','電鋼琴'],[/./,'','鋼琴']],backingOf=p=>BACKING.find(b=>b[0].test(p&&p.name||'-')&&(!b[1]||gmHas(b[1]))),isPianoPart=(parts,i)=>{const at=p=>PIANO_PART.test(p&&p.name||'');return at(parts[i])&&!parts.every(at)&&(parts.every(p=>p.gm==null)||parts.some(p=>gmSing(p)||GM_VOICE.has(p.gm)))},
 /* a part's section: by its name, else by its place from the top (average pitch).
    A part that is not named S, A, T or B and sits low for its section moves down one (2026-12-16, Vincent:「520 開頭音色失真」
    「524的女聲開始幾個小節音色容易失真」): 520's women's line (A3-A4, average E4) and the one-line melodies of 524, 533 and 701
    went to the sopranos, whose recordings are thinnest at the bottom of their range, and 520's men's line (A2-E3) to the
    tenors. In the hymns' four-part songs the soprano part averages about G4 (MIDI 67, median), the alto 63, the
    tenor 57 and the bass 49; such a part now sings with the section whose middle it is nearer: average under `s` → altos,
    under `t` → basses (10 parts in 8 hymns). Women stay women and men stay men.
    An accompaniment takes no place: 705's flute sat above the tune and pushed it down to the tenors (2026-12-25) */
 CHOIR_LOW={s:65,t:53},
 choirRanks=parts=>{const avg=pt=>pt.notes.length?pt.notes.reduce((a,n)=>a+n.p,0)/pt.notes.length:-Infinity,
  sung=parts.filter((_,i)=>!isPianoPart(parts,i)),byPlace=(x=>parts.map(p=>x[sung.indexOf(p)]||'s'))(ensembleInsts(sung,CHOIR_ORDER)),low=(r,pt)=>r==='s'&&avg(pt)<CHOIR_LOW.s?'a':r==='t'&&avg(pt)<CHOIR_LOW.t?'b':r;
  return parts.map((pt,i)=>{const nm=pt.name||'';if(/^上聲部/.test(nm))return low('s',pt);if(/^下聲部/.test(nm))return low('t',pt);
   const m=/([SATB])\d?$/.exec(nm);return m?m[1].toLowerCase():low(byPlace[i],pt)})},
 /* how far (semitones) past its section's lowest or highest recording a note may go before it borrows the next section */
 CHOIR_REACH=2,
 /* soft singing: p against mf in these recordings is the same below 1 kHz and 3-4 dB less from 2 to 8 kHz (measured
    2026-12-15, median over every key), so a soft note goes through a high shelf instead of loading a third layer */
 CHOIR_SOFT={below:.8,span:.08,f:2000,db:-4};
/* the sung vowels next to ah (review 2026-12-15, Vincent: rule out timbre problems in the voice changes).
   Level: the same 0.6 s K-weighted note through this engine (ten keys a section, mf) put some vowel sets 1.5-3 dB off
   the ah they alternate with (soprano ee -2, bass oh +2.7, bass oo -2.8, alto oo +2.3), so a word could jump out or
   drop away on its vowel; VOWEL_LEVEL (dB) evens them (gaps under 1 dB left alone).
   Forte: ah fades into its f recording from velocity gain .84 to .97 and the other vowels have no f layer, so in a loud
   chorus every ee/eh/oh/oo note went duller than the ah beside it (about half the forte singing in these songs is on
   other vowels). Loading f recordings of four more vowels would double the choir's memory, so a vowel note gets what its
   own f recording changes instead: epic-choir's f against mf of the same vowel and key puts 1.5-9 dB more of the sound
   above 2 kHz (ah 2.5-6), so a high shelf from 2 kHz sized to give that same rise through this engine (dB, at most 6, so
   oo and oh keep their colour), then a level change that keeps a forte vowel as loud next to forte ah as it is at mf.
   The cross-fade weight of ah scales both; in a melisma the second singer, who sings the other ah layer, gets the other
   weight. VOWEL_F: [shelf dB, level dB]
   VOWEL_ALIGN.trim (dB): with alignVowels on (hymns), the bass sets measured again on hymns 382, 343 and 326 against
   the same notes sung on ah want eh_b and oh_b .7 dB up and oo_b 1.5 dB down from VOWEL_LEVEL (2026-12-16). */
const VOWEL_LEVEL={ee_s:2,eh_s:1,oh_s:1,oo_s:-1.5,oo_a:-2.5,oo_t:-1.5,eh_b:-1.5,oh_b:-2.5,oo_b:3},VOWEL_ALIGN={on:true,max:6,lead:.45,trim:{eh_b:.7,oh_b:.7,oo_b:-1.5}},
 VOWEL_F={ee_s:[4,-.5],eh_s:[2.9,-.6],oh_s:[6,-.6],oo_s:[6,-.4],ee_a:[3.8,.1],eh_a:[5.6,-.2],oh_a:[6,.2],oo_a:[6,.6],
  ee_t:[4.2,-1.1],eh_t:[4.6,-1],oh_t:[4,-.3],oo_t:[6,-.1],ee_b:[3.2,-1.6],eh_b:[2.5,-1.1],oh_b:[4.6,-.8],oo_b:[5.3,-.9]},
 VOWEL_FQ={shelf:2000},
 /* the node a sung-vowel note feeds (w = forte weight 0-1): level, then the forte shelf; `to` when nothing to do */
 vowelTone=(c,set,w,to)=>{const q=VOWEL_F[set];if(!q)return to;const db=(VOWEL_LEVEL[set]||0)+(w>0?q[1]*w:0);let head=to;
  if(db){const k=c.createGain();k.gain.value=Math.pow(10,db/20);k.connect(head);head=k}
  if(w>0&&q[0]){const b=c.createBiquadFilter();b.type='highshelf';b.frequency.value=VOWEL_FQ.shelf;b.gain.value=q[0]*w;b.connect(head);head=b}
  return head};
/* fast notes (2026-12-15, Vincent: "at a quicker tempo the voices need a different ADSR, or it turns to mush"): each
   singer's own breath onset in these recordings takes 0.15-0.6 s to reach full voice (median 0.4 s to -3 dB, measured
   over every key), and the 0.18 s release and 0.08 s legato overlap stack on top, so a run of eighth notes never
   reached full voice before the next note came in over its tail. A choir section note shorter than `long` s now starts
   further into its recording (up to the key's own `body`, where the voice is full), fades in in `atk` s, overlaps the
   next note by at most `lap` of its length and lets go with a release of `rel` of its length (never under relMin);
   notes of `short` s or less get all of it, longer ones less and less. Long notes keep the natural swell */
/* melisma (2026-12-15): epic-choir has only long notes, and a fast run sung by re-starting a long note on every
   sixteenth sounded like a synthesizer (Vincent). Singers carry a run on one breath and one vowel and move the pitch.
   So three or more connected short notes (each at most `max` s) in one choir part are sung by one recording whose
   pitch glides to each note (time constant glide/4, centred on the note's start), with a small dip in level (dip dB
   over dipT s) marking each note. A run that moves more than `span` semitones, or lasts longer than `len` s, passes to
   the next nearest recording with an xf s crossfade, starting in its sustained part. The note that ends the run is
   held by the same recording. on:false reverts to one sample per note.
   2026-12-15 (Vincent: legato unnatural, level pumping): the dip was -8 dB, a "ya-ya-ya" on every note, now -2.5 dB;
   at a crossfade both recordings sing the same pitch curve (the outgoing one glides to the next note, the incoming one
   starts from the previous note and glides in), so the hand-over is not heard as a jump.
   2026-12-16: a run is one syllable. With lyrics, a note that starts a new syllable (it has a lyric mark, n.lb) ends
   the run even when its vowel is the same, so fast repeated syllables ("Hal-le-lu-jah" on quick notes) are each
   started again instead of being slurred into one breath.
   2026-12-17 (Vincent: the runs in No. 2 "And He shall purify" sound unnatural): the recordings are two semitones
   apart and a run moving by steps passed to another recording on nearly every note (14 hand-overs in a run of 17),
   and each hand-over was a hole of about 5 dB (the incoming recording faded in linearly while the outgoing one was
   already falling fast), a pulse on every sixteenth. Now a recording keeps the run as long as every note is within
   `reach` semitones of it (the most any note is shifted, as before), and the hand-over is an equal-power crossfade of
   at most xf s (shorter between fast notes) with the same small dip as the notes inside a recording.
   Then (Vincent: "換錄音感覺像是換氣": a run is sung on one breath, or at least two bars): every recording a run needs
   starts with the run and keeps sounding through it, looped, all on the same pitch curve, and only their weights
   pass from one to the next. No recording starts again inside a run, so the run no longer has a breath per hand-over
   and is no longer cut every 3 s (the old `len`) */
/* 2026-12-22 (Vincent, No. 2 of Messiah: a change of note "像合成器 ADSR", soprano and tenor): one recording is several singers,
   and gliding it moved them all together, with the same slide and the same dip every time: a synthesizer's portamento. In
   a choir each singer changes on their own. So nothing glides any more: every note of the run is sung by the nearest
   recording, already in full voice, and the old note is still fading while the new one comes in.
   groups: three groups of singers, each later and softer than the one before (Vincent「三組音量隨時間先後越來越小聲」).
   jit: scatter of each change (s). xf: how long the new note takes to come in, drawn for each change; the old one takes
   `tail` times as long and has eased by `taper` dB before it. lean: a new note starts this share of the interval short of its pitch.
   even: how far each note's loudness is drawn to the run's own mean (Vincent「每個音之間音量差距減少」); lv: scatter, dB.
   rel: least release (s) of the run's last note. rev: the part's reverb while it runs (runs of `long` notes or more), so
   one note does not sound into the next.
   Tried and measured worse or no better: fewer recordings per run (reach 2-3), levelling each note by the recording */
const MELISMA={on:true,max:.45,min:3,long:6,jit:.014,xf:[.05,.09],tail:1.7,taper:1,lean:.25,even:.6,lv:.45,rel:.14,rev:.55,
 groups:[{w:.8},{w:.48,cents:[4,9],lag:[.01,.022]},{w:.34,alt:true,cents:[6,12],lag:[.022,.042]}]},
 melNext=(ns,n)=>{const t=n.e;let lo=0,hi=ns.length;while(lo<hi){const m=(lo+hi)>>1;if(ns[m].s<t-LEGATO.gap)lo=m+1;else hi=m}
  let r=null;for(let i=lo;i<ns.length&&ns[i].s<=t+LEGATO.gap;i++){const x=ns[i];if(x===n||x.part!==n.part)continue;if(r)return null;r=x}return r};
/* the next note x ends a melisma run that started at n: it starts a new syllable (a lyric mark, or a hymn syllable from
   applySung, n.sy), or sings another vowel */
const melStop=(x,n)=>x.lb!=null||!!x.sy||(x.vw||'ah')!==(n.vw||'ah');
/* how a syllable turns to its second vowel (n.v2, see SUNG_GLIDE): over the last `len` s of the note (at most `part` of
   it; a note under `min` s stays on one vowel: at .46 s the turn was heard as "wah" in 704, 2026-12-22), each vowel cross-fades into the next with equal power over `xf` of its
   share. The next vowel is the same section, on the same pitch, with the same singers' lean, already in full voice.
   2026-12-25 (Vincent「做複韻母漸變」, picked by ear): each turn dipped, about 2-2.8 dB on ah → eh → ee: the next vowel came in
   on a straight line against an equal-power fade out, was levelled and joined as a short note (choirPace) and started
   before its voice was open. Now both halves of the fade match, it goes by the whole note's length (mo.nd) and starts open
   (`on`), and the turn is slower (.32 → .5 s) with no rest between vowels (xf 1) */
const GLIDE={on:true,min:.6,len:.5,part:.45,xf:1};
/* a run passes from one recording to the next several times a second, and neighbouring recordings differ by 2-3 dB in how
   they resonate, so the tone flickered. In runs each recording goes through these five peaking filters (dB at f), which
   bring it to the trend of its own section (steps between neighbours 1.8-3.1 dB → 1.1-2.2). Measured from the files by
   scripts/bin/hymnal_run_eq.py: run it again when a recording changes */
/* the soprano around D4 (2026-12-22, Vincent: 383 開始時女生 Re 音色優化): 「似乎你已禱」 is five syllables on one D4, each from
   another vowel's recording. ee and oo hold nearly all their energy in the fundamental there (loud and dull), eh and ah in
   1-2.2 kHz (soft and bright), so one repeated note jumped 4.8 dB and from dull to bright on each syllable. These bands
   bring the vowels toward each other (1.5 dB apart after, measured on the page), in full up to `p` 62, half at 63-64, a
   quarter at 65. `db` makes up part of the level. Plain notes only: runs have RUN_EQ */
const VOICE_LOW={p:[[62,1],[64,.5],[65,.25]],sets:{ee_s:{eq:[[300,-5,1],[2700,3,.9]],db:.5},oo_s:{eq:[[300,-4,1],[800,3,.9]],db:.5},
 oh_s:{eq:[[300,-2,1]],db:.3},choir_s:{eq:[[1500,-2.5,1]],db:1.2},eh_s:{eq:[[1500,-2,1]],db:1.5}}};
const RUN_EQ={f:[500,900,1500,2400,3700],q:1.1,sets:{choir_s:{58:[-0.4,0.3,-0.2,0.5,-0.4],60:[1.2,-0.6,-0.7,1.7,-1.7],62:[0.9,-0.4,2.6,-5.5,2.6],64:[-3.1,0.4,0,2.1,0.6],66:[0.7,-0.9,1.2,-0.3,-1],68:[-0.1,-0.9,-0.9,2.6,-0.4],70:[2.6,0.6,-0.3,-1.6,-2],72:[-1.3,0.6,2,0.7,-3],74:[0.9,-0.3,-1.9,0.8,1.3],76:[-2.4,-1.1,2.3,-0.1,1.2],78:[-0.8,-0.2,-1.7,1.6,1.7],80:[1.1,1.5,-2,-0.3,-0.2],82:[1.9,2.4,-1.9,-3.9,2.2]},
  choir_a:{54:[-1,1.5,2.1,-4.5,1.7],56:[1.7,-0.7,2.2,-3,-0.7],58:[-0.6,-2,1.6,1.2,-0.3],60:[0.3,0.7,-2.9,3.9,-1.8],62:[-0.4,0.6,-0.6,-0.7,1.3],64:[-1.9,0.7,0.8,-0.4,0.6],66:[-0.5,-2.5,2.3,0.3,0.4],68:[1.1,-1.3,-1,1.7,-0.3],70:[3.1,3.3,-2.1,-2.9,-1.9],72:[-0.6,-0.2,0.8,0.7,-1],74:[0,-1.2,-0.3,2,-0.2],76:[-1.9,0.4,0.7,-0.9,2],78:[-0,1.9,-3.1,-0.1,2.1]},
  choir_t:{46:[1.1,1,0.2,-2.8,0.5],48:[-0.8,-0.8,1.1,2.1,-2.3],50:[0.1,-1.8,1.2,0.2,0.5],52:[-0.3,2.1,-1,-0.2,-0.8],54:[-2.2,0.8,0.9,0.4,-0.1],56:[2.4,-2.1,-1.8,1,1.1],58:[-0.3,2.1,-0.2,-3.6,2.6],60:[-2.1,-0.2,2.1,-0.5,0.7],62:[1.4,-2.3,0.3,2.1,-1.8],64:[-1.7,0.7,2.2,-3.4,2.3],66:[0.4,-1.1,-0.5,2,-0.8],68:[1.7,1.6,-2.8,1.3,-2.1],70:[2,0.6,-3.4,2.1,-1]},
  choir_b:{34:[2.3,-1.1,-1.5,1.1,-0.4],36:[1,0.4,-2.5,3.8,-3.3],38:[-1.7,2.8,-2.1,0.1,1],40:[0.8,0.8,-0.8,0.7,-1.9],42:[-2.7,1.6,-0,-2.8,5.1],44:[-0.7,0.7,2.5,-3.9,1.3],46:[-1.6,-0.2,3.4,-2.3,0.4],48:[1.1,-4.1,1.5,3.3,-2.2],50:[1.2,-2.7,-0.2,3.1,-1.6],52:[2,2.1,-3.2,-1.7,1.4],54:[-2.7,0.6,2.8,-0.1,-1.4],56:[2.1,-0.3,-2,1.4,-1],58:[-0.1,0.4,0,-1.9,2.1],60:[0.8,-0.9,2.2,-0.7,-2],62:[-1,-1.1,-1.9,2.6,1.9],64:[0.1,1.4,-0,-1.3,-0.2]},
  choir_s_f:{58:[1.8,-1.4,2,-2.3,-0.4],60:[0.6,-0.2,-0.6,1.5,-1.3],62:[-1.4,1.1,-1.9,1.5,1.2],64:[-1.1,-0,1.3,-0.2,-0.4],66:[-0.1,-0,1.7,-1.9,0.1],68:[-0,-1,0.2,1.1,-0.3],70:[2.6,-0.3,-1.3,0.6,-1.9],72:[-0.2,-0.1,1,0,-1.1],74:[1.4,-1.1,-0.3,0.8,-0.8],76:[-2.7,-0.1,1.7,-1.4,2.8],78:[-2.2,0.2,-0.3,0.4,2.5],80:[1.2,1.7,-2.3,0.4,-1.1],82:[1.7,1.9,-2.2,-1.6,0.8]},
  choir_a_f:{54:[-1.5,1.7,1.5,-4.8,3.4],56:[0.7,-0.3,2,-4.2,1.8],58:[-0.3,-1.7,2.5,-1.3,0.7],60:[2.7,-0.9,-2.9,4.2,-3],62:[-2,1.3,-1.8,3.3,-0.8],64:[-1.8,0.2,1.8,0.1,-0.9],66:[-0,0.1,1,-0.5,-0.7],68:[1,-1.2,-0.8,1.8,-0.7],70:[-0.9,1.8,-0.1,-1.8,1],72:[4.3,-2.6,-0.4,1.3,-2.9],74:[-0.2,-0.9,-1.1,2.1,0.7],76:[-1.9,2.5,1.2,-3.8,2],78:[-1.5,1.8,-2.5,-0.4,3.5]},
  choir_t_f:{46:[1.4,1.4,-1.1,-3,1.7],48:[-0.6,0.2,0.3,0.9,-1.2],50:[0.3,-1.8,1.1,1.1,-0.8],52:[-0.6,0.7,-0.5,-0.2,0.9],54:[-1,1.4,-0.5,0.3,-0.3],56:[0.9,-1,1.8,-1,-1.2],58:[-0.6,0.3,1.4,-2.6,2],60:[-0.5,-0.6,0.1,0.9,0.1],62:[1,-0.7,-1.4,2.3,-1.4],64:[-3.6,1.8,1.7,-2.8,3.2],66:[0.3,-1,0.8,0.2,-0.5],68:[2.6,-1.2,-1.6,1.6,-1.6],70:[2.5,0.9,-4.7,3,-1.3]},
  choir_b_f:{34:[1.5,-2.3,-0.6,1.7,0.2],36:[3,-0.7,-2.1,2.7,-3.4],38:[-2.3,2.8,-2.7,1,1.7],40:[1.6,0.3,-0.6,0.4,-2],42:[-2.4,1.9,0.2,-2.1,2.9],44:[-2.1,1.7,1.3,-2.9,2.1],46:[-1.7,0.3,1.8,-2.3,1.8],48:[1.4,-2,0,1.6,-1.3],50:[1.7,-3.3,0.4,2.6,-1.5],52:[0.7,-0.2,0.3,-0.9,0.3],54:[-0.9,1.5,1.7,-0.5,-2.9],56:[0.2,-0.6,0,0,0.4],58:[-2.2,1.1,0.9,-2.9,3.8],60:[1.9,-1.1,0.1,0.6,-1.7],62:[2.6,-2.1,-1.6,3.5,-2.9],64:[-2.1,2.2,-1.4,-0.2,2.2]},
  ee_s:{58:[2.9,0.7,-2.7,-0.6,0],60:[-0,1.9,-0.2,-0.2,-2.2],62:[-3.2,-0.4,4.6,-0.8,-1],64:[1.2,3.5,-2.4,-1,-1.7],66:[0.9,-2.2,2,-0.9,0.3],68:[-1.2,-0.8,-0.8,2,1.5],70:[0.5,0.7,1.1,-0.5,-2.5],72:[-1.5,2.5,-1.5,0.6,-0.3],74:[-3.3,1,1.9,0,-0.1],76:[0.5,-1.8,-2.8,0.4,5.4],78:[1.4,-1.4,-0.5,-1.4,2.8],80:[2.5,-1.9,1.2,-0.1,-2.1],82:[2.2,-3,-1,3.5,-1.8]},
  ee_a:{56:[2.3,1.9,-4.6,0.5,0.4],58:[2.3,0.6,-1.9,-0.7,-0.5],60:[-2.2,-0,2.4,-0.5,0],62:[-2.4,0.7,2.7,1.5,-3.4],64:[1.8,1.1,-1,-2,0.1],66:[-1.7,-0.2,2.5,-1.8,1.2],68:[1,-0.7,1.5,-0.8,-1.2],70:[0.1,1.6,-1.5,0.8,-1.4],72:[-1.7,1.2,-1.1,0.9,0.8],74:[-1,-1.6,1.2,1.1,0.2],76:[1.2,-2.3,-2.9,1.5,3.8],78:[3.4,-3.6,-0.4,0,1.5]},
  ee_t:{46:[5,-0,-3.1,-1.8,0.6],48:[-1.7,1.5,1.1,0,-1.6],50:[-2.4,-1,2.2,1.4,-0.5],52:[-0.5,-1,1.3,-0.8,1.1],54:[0.2,3.1,-2.9,-0.3,0.2],56:[-2.6,1.7,1.4,0.5,-1.8],58:[2.6,-0.9,-2.5,0.1,1.3],60:[1.9,1,-0.1,-1.5,-1.8],62:[-0,-0.5,1.4,-0.6,-0.4],64:[-0.4,-1.1,-3.6,1.3,5.4],66:[-2.1,-0.9,2.3,0.6,-0],68:[0.5,-1.4,1.5,0.2,-1.1],70:[1.8,-1.6,1.2,1,-3.2]},
  ee_b:{34:[1.8,-5.7,1.5,2.7,-0.1],36:[1.6,-2.7,2.2,2,-4],38:[2.6,-1.9,-3.7,2.6,1.3],40:[1.9,-0.1,0.8,-0.7,-2.7],42:[1.3,1.3,-3.8,-0.7,3.1],44:[-0.5,3.1,-2.8,-2,3.2],46:[-1.9,2.8,-0.8,-2.2,2.4],48:[-3.6,0.8,3.4,0.5,-2.1],50:[-3.1,-1.1,3.9,1.5,-2.2],52:[1.3,-0.4,0.8,-1.3,-0.6],54:[1.5,0,-0.9,-0.8,0.4],56:[-3.9,3.2,2.8,-1.4,-2],58:[2.4,-0.1,-2.7,-0.3,1.6],60:[1.3,-0.8,-0.4,0.7,-0.9],62:[-2.6,-1.9,3.4,1.1,-0.4],64:[1.9,-1.5,-3.8,1.4,3.4]},
  eh_s:{58:[-0,2.6,-1,0.3,-2.5],60:[-1.1,1.8,-1.2,-0.6,1.4],62:[2.2,-2.5,-1.5,0.2,2.7],64:[-2.1,1.5,2.5,-0.6,-2.2],66:[0.4,-0.2,0.2,-0.3,0.1],68:[2.6,-3.5,2.1,0.8,-2.6],70:[0.1,0.4,1,-0.9,-1.2],72:[-1.1,3.5,-2.9,1.9,-1.7],74:[-0.9,1.4,-2,-1.8,4.3],76:[-3.2,-0.2,0.9,-0.4,3.7],78:[-1.2,-2.4,0.2,1.4,2.7],80:[2.5,-1,1.1,-0.3,-3],82:[3.6,-0.8,0.2,0.9,-4.9]},
  eh_a:{54:[0.3,0.5,-2.8,1,2],56:[1.4,0.4,-1.9,-0.7,1.2],58:[-4.1,1.3,1.3,0.2,1.3],60:[1.3,0.1,-0.7,-0.3,-0.4],62:[0.5,0.1,0.3,-0.5,-0.8],64:[-1.1,-0,3,-0.6,-2.1],66:[0.6,-1.1,-0.8,0.4,1.5],68:[2.1,-2.2,1.1,1.5,-3],70:[-0.2,1.8,-0.4,-1.1,-0.4],72:[-0.9,1.8,-1.4,0.3,0.3],74:[1.8,1.6,-0.7,-1.5,-1.5],76:[-1.9,-2.3,0.6,1.3,3],78:[-0.1,-3.3,1.3,1,1.6]},
  eh_t:{46:[3.6,0.7,-2.4,-1.9,0.5],48:[-2.7,2.8,1.4,-0.7,-1.7],50:[0.6,-1.3,0.8,0.7,-1.1],52:[-1.9,0.6,-0.1,-0.3,1.9],54:[-0.4,1.4,-1.1,1.6,-1.9],56:[0.4,-0.2,0.1,-1.5,1.7],58:[0.3,0.9,-1.1,-0.6,0.9],60:[-0.9,-2.7,0.3,2.7,1],62:[0.3,-0.3,-0.5,1.7,-1.6],64:[-1.8,2.1,-0.1,-3.3,3.8],66:[0.3,-1.3,2.1,-0.7,-0.6],68:[3.1,-1.6,0.7,-0,-2.8],70:[1.7,-1.5,-0.5,2.2,-1.9]},
  eh_b:{34:[0.5,-4.3,2.7,1.7,-1],36:[2.1,-2.5,1.2,1.5,-2.9],38:[3.3,-3.2,-1.7,2,0.4],40:[1.9,-0.7,0.4,-0.5,-1.2],42:[-0.4,2.2,-3.1,-0.4,2.7],44:[0,2.5,-2.7,-1.4,2.2],46:[-3.2,3.5,-1.3,-0.9,2.3],48:[-0.5,1.8,3.2,-2.1,-4.2],50:[-2.5,-0.9,2.9,0.9,-1.2],52:[-3.2,1,-0.1,0.4,2.1],54:[0.8,0.2,-1.6,-0.1,1.2],56:[0.1,-0.8,1.7,-0.9,-0.4],58:[1.9,-0,-1.2,-0.4,0],60:[1.3,0.4,-0.8,1.4,-2.9],62:[-0.2,-3,1.2,2.3,-0.4],64:[-1.2,0.2,1,-2.5,3.1]},
  oh_s:{58:[-0.2,1.2,1.7,-1.6,-1.8],60:[-5.6,1.4,0.7,2,1.6],62:[3.1,-0.5,1.1,-4.7,1.1],64:[-0.3,-0.6,-0.4,1.6,-0.4],66:[1.1,-0.2,0.2,0.2,-1.5],68:[0.2,-0.2,-0.9,3.4,-2.9],70:[0.2,0.7,3.4,-3.6,-1.7],72:[-0.4,-1.8,1.2,2,-1.1],74:[-1.4,-0.8,0.3,2.1,-0.3],76:[-0.9,-0.4,-0.8,-0.9,4],78:[-0.4,-0.2,-3,0.7,4.2],80:[2,1.3,-2.6,-0.4,-0.2],82:[3.4,2.4,-1.7,-3,-1.1]},
  oh_a:{56:[-1.1,3,1.2,-4.3,0.9],58:[-0.9,0.5,1.8,-1.6,-0.4],60:[-3,-1.6,1.3,1.6,2],62:[0.9,0.1,-2.8,4.7,-3],64:[1.2,0.2,1.7,-2.6,-1.1],66:[1.4,-1.6,-1.1,0.1,1.9],68:[-0.8,-0.2,1,1.7,-2.3],70:[-0.9,1.8,2.2,-1.5,-2.7],72:[0.6,-2.3,2.7,-0.9,-0.2],74:[0.9,-0.7,-1.9,1.5,0.6],76:[-0.5,0.9,-3,-0.4,4.2],78:[1.9,2.1,-5.1,-0.7,2.9]},
  oh_t:{46:[-0.3,4.2,-1.5,-3.6,1.3],48:[-2.2,1.3,2.5,-0.9,-1.5],50:[1.6,-2,0,1.3,-0.9],52:[-0.8,0,-0.5,-0.1,1.6],54:[-1.5,1.1,-0.7,0.5,0.8],56:[-0.4,-0.1,1.9,-1,-0.7],58:[0.1,-0.7,2.3,-1.1,-1.1],60:[-0.7,-1.3,-0.8,3.2,-0.3],62:[2.2,-2,-2.3,2.2,0.3],64:[-1.4,1.6,1.1,-4.5,3.8],66:[-0,-0.2,0.7,-0.2,-0.5],68:[2.6,-0.4,-1.4,0.5,-1.5],70:[1.7,0.6,-3.2,3.6,-2.8]},
  oh_b:{34:[3.8,-3.3,0,0.1,0.2],36:[2.6,-2.5,-0.2,3.3,-3.7],38:[0.2,2.5,-4.2,1.5,0.2],40:[0,0.8,-1,1.9,-2.3],42:[-1.5,2.8,-2.8,-1.7,4.2],44:[-0.7,3,-0.4,-3.7,2],46:[-1.4,1.3,1.6,-3.2,1.9],48:[-0.2,-1.9,4.4,-0.1,-3.3],50:[-3.6,-1.3,1.9,2.6,0.2],52:[1.8,-1.5,0.9,-1.8,0.9],54:[-0.5,0.3,-0.3,0.4,0.1],56:[-1.1,0,3.3,-0.9,-2.2],58:[1.2,0,-0.6,-1.1,0.7],60:[0.1,-2.6,-0.6,4.3,-1.2],62:[1.5,-0.6,-2.7,3,-1.3],64:[1.1,1.2,-1.3,-4.1,4.1]},
  oo_s:{58:[-0.1,1.8,-0.1,-1,-0.8],60:[1.9,0.1,1.4,-2.8,-1],62:[2.1,0.2,-0.9,-2.3,1.3],64:[-3.4,-0.4,1.6,2.4,-0.5],66:[-2.4,1.7,-0.3,-1.6,3.5],68:[0.5,-2.3,1.5,3.7,-4.2],70:[-0.2,2.2,-0.6,-0.1,-2.1],72:[-1.8,-0.3,3,0.7,-2.5],74:[0.2,-0.9,-0,-0,1.1],76:[0.7,-2.5,-0.5,1.3,1.7],78:[-0,-0.7,-2.8,0.3,4.6],80:[1.8,0.8,-1.6,-0.2,-0.8],82:[3.4,2.3,-2.1,-2.8,-0.7]},
  oo_a:{56:[-0.1,3.2,0.8,-2.5,-2.4],58:[0.7,-1.9,0,-1.1,2.9],60:[-2.8,-0.3,1.6,0.7,0.8],62:[2.2,-1.7,-2,3.3,-1.2],64:[-0.1,2.2,1.1,-2.3,-1.5],66:[-2.8,-0.3,1,0.2,2.1],68:[0.8,0.3,-1.3,1.9,-1.9],70:[-0.1,1.6,2,-2.9,-1.4],72:[-0.8,-1.3,2.7,-0.7,-0],74:[0.9,-1.4,-1,3.9,-2.5],76:[1,0.1,-2,-1.7,3.5],78:[2.4,0.4,-5.1,0.1,3.5]},
  oo_t:{46:[4.1,1,-1.9,-2.5,-0.8],48:[-2.6,0.9,0.4,-0.1,1.8],50:[0.1,-0.1,0.8,0.3,-1.5],52:[-0.6,-1.9,0.5,1,1.4],54:[-0.5,1,-1.4,1.2,0.2],56:[-2.3,1.5,2.1,0.1,-2.3],58:[1.5,1,-1.4,-2.7,2.1],60:[0.6,-0.3,0.6,-0.6,-0.7],62:[-1,0.3,-0.4,0.6,0.4],64:[0.1,-0.6,1.1,-2.8,2.9],66:[-0.5,-1.8,2.6,0.6,-1.3],68:[2.2,-0.9,-1,1.5,-2.2],70:[1.1,0.4,-4.9,5,-1.3]},
  oo_b:{34:[2.9,-3.9,2.4,-0.5,-0.6],36:[2.8,-1.2,0.4,0.8,-3.3],38:[-1,2,-3.2,3.2,-1],40:[0.8,1.4,-0.6,0.7,-3.4],42:[-2.9,2,-3.5,1.3,4.3],44:[1.2,1.1,-1.5,-2.2,1.7],46:[-2.4,1.8,0.5,-2.5,3.3],48:[-0.2,-3.3,4.2,-0.8,-0.2],50:[-1.5,-1.2,2.6,1.8,-2.7],52:[2.3,-0.5,-1,-1.6,1.4],54:[-0.4,0.8,-0.2,0.1,-0],56:[-1.5,0.5,2.2,-1.1,-0.3],58:[0,-0.1,-2,0.3,2.5],60:[0.9,-0.1,1,0.3,-2.9],62:[0.9,-1,0,1.7,-2.3],64:[0.4,-0.6,-0.9,-0.7,2.7]}}};
/* repeated notes (2026-12-24, Vincent「同音重複：詩班連唱同一個音時聽起來有點機械」). There is one recording per key and vowel, so a
   part singing the same note again replayed the same second of audio. The second and third time now start further into that
   same recording (another moment of the vibrato and of the singers against each other), the next one from the front again.
   `at`: per set and key, one or two starts of [seconds after the voice is open, index into `f`, high shelf dB, level dB]: a
   recording opens darker than it goes on, so the shelf holds the highs back at the attack and is gone after `open` s. Keys
   with no start close enough in tone are not listed and play as before (scripts/bin/hymnal_repeat_starts.py measures them).
   gap: a longer silence than this (score s) is a new entry; wob: spread of the start, s; atk: longest attack, s; len: extra
   seconds of recording to keep for these notes */
const REPEAT={on:true,gap:.6,wob:.1,len:1.85,f:[700,1000,1400,2000,2800],open:.35,atk:.12,at:{choir_a:{54:[.9,0,-10,-.1,1.7,0,-13,.4],56:[.5,0,-9,1.2,1.1,0,-10,1.7],58:[1.1,1,-9,.9,1.6,0,-6,.1],60:[.4,1,-8,.8,1.6,0,-7,.2],62:[.4,0,-4,1.2,.9,0,-9,2.5],64:[.8,0,0,.4,1.7,0,0,-.3],66:[.8,0,0,-.2,1.5,0,0,-1.7],68:[.7,4,-1,.3,1.3,0,0,.2],70:[.4,1,-3,0,1.5,4,-1,-.2],72:[.4,2,-14,0,.9,2,-14,-.3],74:[1.5,2,-14,-.3],76:[.9,0,0,-1.7,1.6,0,0,.1],78:[1.2,2,-1,.1,1.7,0,0,-.5]},
  choir_a_f:{54:[.5,0,-7,.8,1.6,0,-4,1.2],56:[.8,0,-7,-.8,1.3,1,-3,-.6],58:[.7,1,-7,0,1.2,1,-6,.1],60:[.7,2,-4,.1,1.6,0,-5,.8],62:[1,3,-3,.3,1.7,3,-4,.8],64:[1.1,0,0,.1,1.7,0,-2,.3],66:[.6,0,0,-.1,1.3,0,0,.6],70:[.7,0,0,-.1,1.2,0,0,.2],72:[.4,0,-5,1.7,1.7,0,-9,3.1],74:[1.5,3,-14,1],76:[.8,3,-14,0,1.5,3,-14,.2],78:[1,3,-1,.6,1.5,0,0,0]},
  choir_b:{34:[1,1,-13,1.7,1.5,1,-7,0],36:[.9,0,-8,.7,1.4,0,-12,1.6],38:[.7,2,-8,-2,1.4,2,-6,-1.3],40:[.9,0,-3,-1.9,1.7,0,-8,-.3],42:[.8,0,-3,-.7,1.4,3,-3,-.8],44:[.7,2,-14,-.2,1.2,2,-14,.1],46:[1.1,3,-13,-.5,1.7,3,-12,-.3],48:[.4,0,-10,.4,1.7,2,-11,-.3],50:[.7,4,-2,-.2,1.3,4,-4,.1],52:[1,0,-1,-.5,1.7,0,-3,-.1],54:[.8,1,-1,-.4,1.4,0,-4,.7],56:[.7,3,-1,.1,1.3,3,-2,.2],58:[.6,0,-2,-.6,1.2,1,-1,1],60:[.6,1,-6,.2,1.1,1,-8,.5],62:[.4,0,0,0,.9,0,0,.3]},
  choir_b_f:{34:[.5,0,0,-.4,1,0,0,.4],36:[.4,0,-2,.1,.9,0,-4,.7],38:[.9,0,0,1.2,1.4,0,0,.6],40:[.7,1,-4,-.2,1.7,1,-3,-.6],42:[.7,0,0,.1,1.4,0,0,.7],44:[.8,0,0,-.3,1.4,0,0,.6],48:[.6,2,-1,0,1.7,2,-2,.8],50:[.5,0,0,.7,1,0,-1,1.1],52:[.7,1,-1,.2,1.3,0,-1,.3],54:[.5,0,0,-.2,1.4,0,0,.3],56:[1,0,0,.3,1.6,2,-1,1.2],58:[1,3,-3,.1,1.6,2,-2,.7],60:[.8,1,-7,-.1,1.4,2,-8,-.4],64:[.4,0,0,-.2,.9,0,0,.1]},
  choir_s:{58:[.6,0,0,.8,1.7,3,-1,1.6],60:[.4,0,-3,1.3,1.5,3,-2,-2],62:[.5,4,-1,1.7,1.2,0,0,-.8],64:[.4,4,-1,.5,1.5,0,-4,-.3],66:[.4,0,0,.6,.9,0,0,-.1],68:[.8,2,-1,.6,1.5,2,-3,.3],70:[.4,0,0,.7,1.1,0,0,.2],76:[.4,3,-1,-1.1,1.4,2,-6,.5],78:[1.1,1,-9,.2,1.7,2,-4,-.1],80:[.8,1,-10,2.4,1.6,4,-3,-.2],82:[1,2,-7,-.5,1.7,2,-3,-.4]},
  choir_s_f:{58:[.7,1,-3,-.3,1.7,3,-3,.2],60:[.6,1,-11,1.4,1.4,1,-10,.4],62:[1.1,3,-9,.1,1.7,3,-8,-.8],64:[.4,2,-2,-.3,1.1,1,-6,.3],66:[.4,0,0,1.2,1.6,4,-2,1.8],68:[.9,0,0,-.6,1.4,1,-5,.8],70:[.4,0,-1,1.5,1.5,1,-7,2.7],72:[1.2,0,-14,3.9,1.7,0,-2,1.3],74:[.4,4,-13,2.3,1.2,4,-12,3.5],76:[1.1,4,-10,1.6,1.6,4,-9,1.9],78:[.5,4,-8,.2,1.6,3,-6,.3],80:[.5,4,-9,.2,1.6,4,-5,0],82:[1,4,-9,.4,1.6,4,-8,.1]},
  choir_t:{46:[.6,0,0,-1.4,1.5,0,0,-.2],48:[.4,0,-3,-.2,1.5,0,0,-1.4],52:[.9,0,0,0,1.7,0,0,.4],54:[.5,1,-2,0,1.7,0,-1,-.7],56:[1,0,0,-.1,1.6,0,0,.3],58:[.6,2,-8,1.1,1.2,1,-7,1.3],60:[1,2,-4,-.3,1.7,1,-8,1],62:[.7,0,0,1,1.2,0,0,-.5]},
  choir_t_f:{46:[.7,2,-3,.4,1.7,2,-2,0],48:[.9,0,0,.2,1.7,0,0,.2],50:[.7,3,-2,1.8,1.7,0,0,.9],52:[.4,2,-1,1,1.3,4,-1,.6],54:[.4,3,-5,.2,1,2,-3,-.2],56:[.8,0,0,1.4,1.3,0,0,.8],58:[.7,0,0,.9,1.7,0,0,.8],60:[.6,2,-8,1.1,1.6,2,-5,.7],62:[.4,2,-5,.2,1.3,2,-8,.9],64:[1,0,0,.2,1.7,0,0,-.6],66:[.5,1,-5,2,1,0,0,-.3],68:[.5,1,-2,.9,1.4,0,0,-.1],70:[.5,0,0,.1,1.2,0,0,.2]},
  ee_a:{56:[.4,0,0,-1.3,1,0,0,-.6],58:[.4,0,0,.3,1.5,0,0,.4],60:[.4,0,0,-.3,1.3,0,0,.6],62:[.4,0,0,.5,1.4,2,-1,1],64:[.4,0,-3,-.7,.9,4,-1,-.3],66:[.6,4,-4,3.7,1.2,0,0,2.5],68:[.5,0,0,1,1.2,0,-3,1.4],70:[1.1,0,-3,0,1.6,1,-2,-.4],72:[.6,4,-1,-.9,1.7,4,-1,-.1],74:[.7,0,0,.4,1.7,0,0,-.7],76:[1.2,0,-10,.8,1.7,0,-3,-1.5],78:[.5,1,-10,1.6,1.7,1,-8,1.1]},
  ee_b:{34:[.7,0,0,.2,1.2,0,0,2.2],36:[.8,0,-2,1.6,1.4,0,0,1.1],38:[.7,3,-5,1.3,1.6,2,-6,2.7],40:[.6,2,-4,-.1,1.3,2,-4,.6],42:[.4,3,-11,3.2,1.3,4,-5,1.2],52:[.9,0,-2,-.2,1.5,0,-6,-.1],54:[.5,0,0,.3,1,0,-3,.9],56:[.4,0,-3,-.1,1,0,-1,-1.4],58:[.5,0,0,1.5,1.6,0,0,1],60:[.7,0,-2,-2.1,1.5,0,0,-3.7],62:[.4,2,-7,.3,.9,2,-5,1.2],64:[.8,3,-5,.2,1.5,2,-6,0]},
  ee_s:{58:[.4,0,0,1.8,1.4,0,0,.1],60:[.4,0,0,.7,.9,0,0,-.3],62:[.5,0,0,-.7,1.5,0,0,.6],64:[.4,0,0,1.1,1.7,2,-3,.4],66:[.4,2,-11,.6,1.5,3,-3,-.8],68:[.5,3,-4,1.3,1,4,-1,.7],70:[.5,3,-5,.6,1.3,3,-2,.4],72:[.8,4,-1,-.3,1.5,1,-6,.5],74:[.4,4,-5,-.1,1,2,-6,.1],76:[.5,0,-5,1.5,1.3,1,-1,.6],78:[.4,1,-2,0,1,1,-3,.9],80:[.4,0,0,-1.2,1,1,-1,.7],82:[.4,0,0,-1.5,1,0,0,-.3]},
  ee_t:{46:[.7,0,0,-1.8,1.7,0,0,-1],48:[.4,0,0,-.6,1.7,0,0,-.3],52:[.5,0,0,0,1.4,0,0,0],54:[.5,0,0,-.2,1.4,1,-1,-.1],56:[.4,0,-1,0,1.4,1,-1,.6],58:[.5,1,-1,.2,1.2,1,-4,.8],60:[.5,0,-14,-.4,1.2,0,-13,-2],62:[.4,3,-5,.2,1.5,3,-6,-1.7],64:[.4,3,-13,.1,1.3,2,-6,-1.1],66:[.4,3,-6,2.1,1.6,3,-6,.6],68:[.4,3,-9,3.6,1.6,3,-6,.8],70:[.4,4,-6,2.1,1.6,4,-6,.6]},
  eh_a:{54:[.5,0,0,-1.1,1.5,0,-7,1.2],56:[.5,0,-4,-.5,1.3,0,-8,1.1],58:[.4,0,-2,.5,1.7,0,-2,-.6],60:[1,0,0,-1.9,1.7,0,-6,.5],62:[.4,0,-5,.4,1,1,-3,.4],64:[1,2,-8,0,1.5,2,-2,.4],66:[.4,0,-2,-.6,1.2,0,-5,.7],68:[.6,4,-2,.2,1.5,3,-3,1.2],70:[.5,0,0,2.4,1.2,0,0,1.1],72:[.4,0,-5,-.3,1.3,1,-11,-.3],74:[.6,0,0,-.1,1.3,0,0,-.5],76:[.5,1,-4,.6,1.5,1,-7,1.5],78:[.5,3,-3,-.6,1,1,-12,2.9]},
  eh_b:{34:[.7,0,-7,0,1.5,0,-7,-1.2],36:[.4,0,-8,.3,1.1,0,-8,.3],38:[1.1,0,-4,-2.4,1.7,0,-4,-1.5],40:[.6,0,-11,-1.4,1.4,0,-9,-1.6],42:[.7,0,-9,-.3,1.6,0,-8,-1.6],44:[.7,0,-10,-.3,1.6,0,-13,-.9],46:[.7,0,-9,-.7,1.7,0,-13,-.6],48:[.7,0,-13,-.1,1.4,0,-12,-.2],52:[.5,0,0,-.6,1.6,0,0,-.6],54:[.4,0,-1,-.6,1.3,0,-2,-.1],56:[.9,0,0,-.3,1.5,3,-1,.6],58:[.8,0,-4,.2,1.7,0,-5,1.9],60:[.7,1,-13,1.1,1.4,1,-9,-.2],62:[.4,0,0,.4,1,0,0,-.1]},
  eh_s:{60:[1,0,0,-1.9,1.7,0,-6,.5],62:[.6,0,0,1.4,1.3,0,0,2],64:[1,4,-1,-1.1,1.6,0,-7,.3],66:[.6,0,0,.8,1.3,0,0,.7],68:[.4,0,0,.3,1.7,0,0,.6],70:[1,3,-1,-.3,1.6,3,-5,1.1],72:[1.3,1,-1,-1.1],74:[.4,1,-5,.7,1.2,0,-9,1.5],76:[.4,0,0,0,1.3,0,0,-.3],78:[1,1,-6,.9,1.5,1,-5,.1],80:[1,2,-3,.4,1.5,1,-1,-.9],82:[.6,1,-7,-.1,1.5,1,-2,-.3]},
  eh_t:{46:[.4,0,0,-.2,.9,0,-2,1],48:[.5,0,0,-1.5,1.2,1,-2,-.3],50:[.8,4,-1,.4,1.5,0,0,.3],52:[.4,0,0,.9,1.6,0,0,.5],54:[.5,0,0,.4,1.3,0,0,.3],56:[1,0,0,.4,1.5,0,0,-.1],58:[1.1,1,-5,1.9,1.7,0,-6,1.8],60:[.9,0,-13,-.1,1.7,2,-10,-1.4],62:[1.2,1,-1,1.3,1.7,0,0,1],64:[.4,1,-6,.5,1.7,1,-10,1.2],68:[.5,0,0,-.6,1.1,0,0,-.6]},
  oh_a:{64:[1.1,0,0,-.7,1.6,1,-1,1.6],66:[.5,2,-9,.7,1.2,2,-3,.9],68:[.9,0,0,0,1.5,0,0,.4],70:[.4,1,-5,2.1,1.2,0,0,.7],72:[.7,2,-12,.9,1.7,1,-11,1.3],74:[.4,3,-13,0,1.7,2,-14,.3],76:[.7,0,-2,.2,1.5,1,-7,-.1],78:[.7,0,0,-2.3,1.4,4,-3,-1.2]},
  oh_b:{52:[.9,0,-2,.3,1.7,0,-2,-.5],54:[.4,4,-1,.6,1.4,0,0,-.4],56:[.6,0,0,-.8,1.1,0,0,-1.3],58:[.4,0,0,.8,1.4,0,0,1.1],60:[1.1,0,0,-1,1.6,0,0,.7],62:[.4,1,-4,1,1.6,1,-5,.6]},
  oh_s:{62:[.7,0,0,.6,1.4,0,0,.3],64:[.7,0,0,-.8,1.3,1,-5,1.3],66:[.6,0,0,-.3,1.1,0,0,-.1],68:[1.2,1,-8,.2,1.7,2,-4,-1.2],70:[.7,0,0,-1.2,1.3,3,-1,0],72:[.5,0,-3,-.2,1.6,0,-7,1.4],74:[1,3,-9,-.7,1.7,3,-7,.2],76:[.4,0,0,-.3,1.2,0,0,-.6],78:[.6,3,-5,-1.1,1.5,3,-1,.7],80:[.4,0,0,-2.6,1.2,0,0,.6],82:[.4,4,-6,.8,1,4,-3,-1.2]},
  oh_t:{48:[.4,2,-6,-1.1,1.4,1,-8,.1],52:[.8,0,-5,.6,1.5,0,0,-.4],54:[.4,0,0,-.6,.9,1,-2,-.4],56:[.6,0,-2,.1,1.4,0,0,0],60:[.5,0,0,1.9,1.7,0,0,0],62:[.4,0,0,.1,.9,0,0,-.4],64:[.7,2,-14,0],70:[.5,2,-7,-.8,1.1,1,-8,1]},
  oo_a:{56:[.6,0,0,-5,1.3,0,0,-2.2],64:[.5,1,-4,.8,1.4,2,-4,-.4],66:[.7,0,0,.5,1.4,0,0,1.6],68:[.8,1,-3,2.5,1.4,0,0,1.7],70:[1,0,0,.7,1.6,0,0,.1],72:[.7,0,-10,.3,1.3,0,-6,1.4],74:[.4,3,-14,1.4,1.3,3,-12,1.1],76:[1.2,4,-1,0,1.7,2,-5,-.2],78:[1.2,1,-2,-.4,1.7,2,-4,-.8]},
  oo_b:{38:[.6,1,-2,.2,1.3,0,-2,-.2],50:[.6,1,-9,.7],52:[.9,0,0,-.6,1.7,0,0,0],54:[.6,0,0,1.1,1.2,0,0,.1],56:[.6,2,-3,-.2,1.5,4,-2,.1],58:[.5,0,-8,-.3,1.2,0,-5,-.3],60:[1.2,2,-5,-1,1.7,2,-4,.3],62:[.4,0,0,0,1,0,0,.5],64:[.8,0,0,-1.2,1.7,0,-3,.8]},
  oo_s:{58:[.4,0,0,.8,1.5,0,0,1.3],60:[.4,2,-4,1,1.4,2,-6,1.9],62:[.5,0,-3,-.1,1.3,0,0,-.3],64:[.7,0,0,-.9,1.3,4,-2,.2],66:[.5,1,-3,-.4,1.2,0,0,-.2],68:[.4,4,-1,1,1.1,0,-3,.4],70:[.7,0,-2,-.3,1.7,0,0,.2],72:[1.1,2,-14,1.3,1.6,2,-14,-.9],74:[.5,2,-12,.3,1.1,1,-14,.4],76:[.5,0,-7,1,1.3,2,-2,-1.5],78:[.6,3,-2,1.5,1.3,3,-5,.9],80:[.6,0,0,1.2,1.7,0,0,-.5],82:[.7,0,0,-.5,1.5,1,-1,-.8]},
  oo_t:{50:[1.2,0,-2,2.2,1.7,0,0,2.1],52:[.6,0,-4,-.2,1.1,0,-4,-1],54:[.5,0,0,.5,1.3,0,0,.1],56:[.6,0,0,.2,1.5,1,-1,-.2],58:[.6,2,-2,-1.4,1.5,2,-7,.6],60:[.6,0,-4,-.6,1.2,2,-5,-1.2],62:[.7,0,0,-.2,1.7,0,-4,-.1],64:[.5,0,0,.2,1.5,0,-4,.9],66:[.6,0,0,-.2,1.2,0,0,-.8],68:[1.1,1,-1,.9],70:[1.1,1,-6,3.6,1.7,0,-9,2]}}};
/* sung or declaimed (2026-12-22, Vincent「尾音還是會像是短促音」, then of Hallelujah「容易感覺較弱，是不是也要將真正速度考慮進去」). The oratorio's MIDI
   holds a syllable for 90% of its time; every syllable then started from the breath again (a 4 dB hole), and the last note
   before a rest stood at full voice and stopped. On a long line the vowel now fills the gap (`join`, plus `lap` s), the
   next syllable goes on from a voice already open (attack `atk`), and the last note eases by `db` from `from` of its length
   and rings on (`hold`, release `rel`). A short cry between rests keeps its syllables apart. Which of the two is decided
   by how long the breath lasts as heard, at the speed being played: apart up to `lo` s, joined from `hi` s; the end of a
   short one still gets `end` of the easing. gap/part: the longest silence (score s, share of the note) that is only articulation */
const SUNG_LINE={on:true,lo:2.6,hi:5,end:.15,gap:.13,part:.16,lap:.06,atk:.055,db:-3,from:.45,hold:.05,rel:.26},
 /* marks every note once: ln = how long its breath lasts, jg = the articulation gap after it, on = it goes on from the note
    before, fin = nothing follows it (all score seconds) */
 markRepeats=ns=>{const last={};for(const n of ns){const k=n.part+'|'+n.p+'|'+(n.vw||''),l=last[k];n.rep=l&&n.s>l.s&&n.s-l.e<REPEAT.gap?l.rep+1:0;last[k]=n}},
 markLines=ns=>{markRepeats(ns);const cur={},close=g=>{const d=g[g.length-1].e-g[0].s;for(const x of g)x.ln=d;g[g.length-1].fin=true};
  for(const x of ns){const g=cur[x.part],a=g&&g.filter(q=>q.s<x.s-1e-3).pop();x.ln=0;x.jg=0;x.on=x.fin=false;
   if(!g){cur[x.part]=[x];continue}if(!a){g.push(x);continue}
   const d=x.s-a.e,art=d>LEGATO.gap&&d<=SUNG_LINE.gap&&d<=SUNG_LINE.part*(x.s-a.s);
   if(d<=LEGATO.gap||art){x.on=true;if(art)a.jg=d;g.push(x)}else{close(g);cur[x.part]=[x]}}
  for(const k in cur)close(cur[k])},
 /* 0 = apart, 1 = joined, for a note played at speed tp */
 lineOf=(n,tp)=>{if(!SUNG_LINE.on)return 0;const x=Math.max(0,Math.min(1,((n.ln||0)/tp-SUNG_LINE.lo)/(SUNG_LINE.hi-SUNG_LINE.lo)));return x*x*(3-2*x)},
 /* how much longer (real s) a note is held towards the next syllable */
 lineTail=(n,tp)=>n.jg?lineOf(n,tp)*(n.jg/tp+SUNG_LINE.lap):0;
const CHOIR_PACE={short:.25,long:.9,depth:.6,rel:.45,relMin:.08,lap:.2,db:-1.5},
 choirPace=(dur,body,env)=>{const f=Math.max(0,Math.min(1,(CHOIR_PACE.long-dur)/(CHOIR_PACE.long-CHOIR_PACE.short)));if(!f)return null;
  return{skip:f*CHOIR_PACE.depth*(body||0),atk:env.atk,rel:Math.min(env.rel,Math.max(CHOIR_PACE.relMin,env.rel+(dur*CHOIR_PACE.rel-env.rel)*f)),gain:Math.pow(10,f*CHOIR_PACE.db/20)}};
/* held instruments: the 3.13-second recordings end abruptly, so they loop their steady part */
const SUSTAIN=new Set([...CHOIR_SEC,'choir','oo','organ','organ_soft','organ_ped','contrabass','strings','violin','viola','cello','flute','oboe','clarinet','bassoon','sax','brass','horn','trumpet','trombone','tuba']);
/* sampled notes: attack = linear fade-in (s), so a borrowed or pitch-shifted key never clicks; rel = time constant
   of the fade after the note is let go. No decay or sustain shaping: the recordings decay by themselves. Legato voices
   swell in; struck and plucked ones stay sharp; harp, vibes, glock and music box are undamped, so they ring on. */
const SAMPLE_ENV={timpani:{atk:.003,rel:.5,ring:2},choir:{atk:.03,rel:.2},oo:{atk:.03,rel:.18},organ:{atk:.025,rel:.04},organ_soft:{atk:.025,rel:.05},organ_ped:{atk:.04,rel:.06},contrabass:{atk:.04,rel:.18,sus:-7,dec:.4},strings:{atk:.035,rel:.18,sus:-7,dec:.4},violin:{atk:.035,rel:.18,sus:-7,dec:.4},viola:{atk:.035,rel:.18,sus:-7,dec:.4},cello:{atk:.035,rel:.18,sus:-7,dec:.4},flute:{atk:.012,rel:.1},clarinet:{atk:.01,rel:.08},sax:{atk:.01,rel:.09},brass:{atk:.012,rel:.1},horn:{atk:.012,rel:.1},trumpet:{atk:.012,rel:.1},trombone:{atk:.015,rel:.1},tuba:{atk:.02,rel:.12},oboe:{atk:.012,rel:.08},bassoon:{atk:.012,rel:.09},piano:{atk:.004,rel:.1,hold:6,pedal:1,human:1},epiano:{atk:.004,rel:.11},guitar:{atk:.004,rel:.12,bright:1},harp:{atk:.004,rel:.45,bright:1},vibes:{atk:.004,rel:.5},timpani:{atk:.004,rel:.5,ring:2},glock:{atk:.004,rel:.4},musicbox:{atk:.004,rel:.35}};
/* each sampled instrument's level next to the piano (dB). sample-tune.js already evens every set's first 0.3 s RMS,
   but RMS is not loudness: switching piano → organ still jumped about +3 dB and → Oo dropped about -2 dB.
   Measured 2026-11-21 on the shipped sets, keys 48-79: K-weighted (BS.1770) loudness of a 0.6 s note (one beat at
   about 100 bpm) after the set and key gains, with the piano's hold and the bright instruments' low-pass. The median
   of each set was matched to the piano's (which stays at 0), rounded to 0.5 dB. Long notes stay louder on held
   instruments (they do not die away); that is the instrument, not a level error. Strings (VSCO-2 CE since 2026-11-21,
   the slow bow onset trimmed in the files) are -2.7 dB at 0.6 s but +1.2 dB at 1.2 s next to the piano: the middle, +1 dB;
   the sustain dip (SAMPLE_ENV sus, 2026-11-21) takes 2.8 / 4.8 dB more off those, so the string family gets +4 dB more.
   Re-measured 2026-11-21 when flute, clarinet, brass, sax, harp and vibes moved to VSCO-2 CE / VCSL recordings.
   2026-12-05 the guitar (FreePats classical guitar) and the electric piano (jRhodes3d) moved off FluidR3: the same
   0.6 s measure against the FluidR3 sets they replaced (guitar 0.3 dB, electric piano 0.4 dB quieter), each trim moved by that.
   Trumpet, oboe and trombone (tenor) matched over MIDI 48-79, tuba and bassoon (bass) over 34-60, where they play. */
const INST_TRIM_DB={epiano:-3,organ:-2.5,organ_soft:-1,harp:-2.5,choir:-2,strings:5,clarinet:.5,sax:.5,brass:1.5,horn:1.5,musicbox:.5,guitar:1.5,vibes:2,timpani:4,oo:2,flute:3.5,trumpet:-2.5,oboe:-2,trombone:-3.5,tuba:1,bassoon:1,violin:5.5,viola:5,cello:2.5},
 instTrim=k=>Math.pow(10,(INST_TRIM_DB[k]||0)/20);
/* choir sections (2026-12-15): the recordings carry each singer's own breath onset, so the fade-in only covers the
   trimmed start; the release is a section letting go together. Levels by the same 0.6 s K-weighted measure against the
   piano (keys in each section's own range): ah S +4.2, A +5.5, T +4.8, B +5.6 dB; oo S +1.6, A +2.1, T +1.9, B +3.8.
   2026-12-15: the recordings were levelled (full voice within 0.12 s, no slow swells), so the 0.3 s level the sample
   tuner normalises on rose and every section came out 2-4 dB quieter (rendered per part: S -2.3, A -3.4, T -2.7,
   B -3.9); the trims give it back. oo is estimated from the same change in its files */
for(const s of CHOIR_SEC)SAMPLE_ENV[s]={atk:.03,rel:.18};
Object.assign(INST_TRIM_DB,{choir_s:-1.5,choir_a:-2,choir_t:-2.5,choir_b:-1.5,oo_s:1,oo_a:1,oo_t:0,oo_b:-2.5});
/* the vowel sets start from their section's ah trim (each set is already levelled by sample-tune) */
for(const v of ['ee','eh','oh'])for(const x of CHOIR_ORDER)if(INST_TRIM_DB[v+'_'+x]==null)INST_TRIM_DB[v+'_'+x]=INST_TRIM_DB['choir_'+x];
/* hold (piano only): dB per second the level is lifted while a key is held, up to HOLD_MAX_DB. Piano recordings
   die away fast (middle C about 12-15 dB/s), so a hymn's half or whole note went quiet before the singers let go. */
const HOLD_MAX_DB=9;
/* real recordings cover only the instrument's own range (a flute from middle C up, the organ's pedal pipes 24-54).
   A note more than slack semitones outside the recorded keys moves by octaves into them: a bass line played on the
   flute sounds an octave or two up, still the same harmony, instead of a recording slowed to a crawl */
/* recordings no other note borrows (2026-12-26, Vincent on C01's last flute notes: a pop, and cut off from the notes
   before). Flute A6 (93) flutters: its fundamental swings by up to 19 dB ten times a second and it is nearly a pure tone, so a G6
   taken from it broke up next to the F#6 taken from E6 (88). G6 and G#6 now take E6 too. A6 itself still plays it */
const RANGE={slack:5},foldInto=(p,ks)=>{if(!ks||!ks.length)return p;while(p<ks[0]-RANGE.slack)p+=12;while(p>ks[ks.length-1]+RANGE.slack)p-=12;return p},NO_LEND={flute:[93]},nearKey=(set,ks,w)=>{const no=NO_LEND[set],q=no?ks.filter(x=>x===w||!no.includes(+x)):ks;return(q.length?q:ks).reduce((a,x)=>Math.abs(x-w)<Math.abs(a-w)?x:a)};
/* bright: these sets were recorded at one velocity, so a soft note was only quieter, never darker. Below full
   velocity the note goes through a low-pass whose cutoff falls with velocity (lo..hi, log scale), never below
   `keys` times the note's own pitch; at full velocity the recording plays untouched */
/* soft layer stand-in (2026-11-23): the light piano loads no `piano_p`, so a soft note played the brighter medium
   recording. Measured piano_p against piano over the first 0.5 s of every key (each normalised to its own level): the same
   below 1 kHz, 6-9 dB less from 2 to 9 kHz. A note that wants the soft layer and does not have it (the light piano, or the
   full piano while that layer is still loading) goes through a high shelf of that size instead */
/* bowed strings, tone (2026-11-23): the VSCO-2 CE section recordings carry far more bow and rosin noise than the brass
   (median share of the steady part: 3-6 kHz -15 to -28 dB against -36 to -54 dB for brass; 10-20 kHz about 13 dB more
   hiss), and a quartet stacks four sections of it: heard as "noisy". A high shelf takes the top down, as the back of a
   church does (-6 dB picked by ear from -6 and -10, 2026-11-23); the double bass under the cellos was not heard as a problem and stays untouched */
const BRIGHT={lo:2000,hi:16000,keys:6},brightCut=(vel,f)=>Math.max(f*BRIGHT.keys,BRIGHT.lo*Math.pow(BRIGHT.hi/BRIGHT.lo,Math.max(0,Math.min(1,(vel-.55)/.45)))),STRING_TONE={sets:new Set(['strings','violin','viola','cello']),f:2500,db:-12,lp:6000},SOFT_STANDIN={piano:{f:2000,db:-6.5}};
/* parts sit gently left to right in score order (single part: centre), so voices are easier to tell apart */
/* velocity layers: the piano (Salamander Grand V3) has a soft, a medium and a loud recording of each key, each its own
   set; a note takes the first layer whose upper velocity bound it is under. `piano` is the medium layer, used whenever
   the note's own layer is not loaded. Loudness still follows velocity: the layer only changes the tone. The loud layer
   starts at 1.1, so expression's strong-beat accents stay in the medium layer and only real accents change tone.
   Strings, brass, clarinet and sax (2026-11-21) and the electric piano (jRhodes3d layers 2 and 4, 2026-12-05) have a
   softer recording and a louder one (VSCO-2 CE / VCSL / jRhodes3d); from 1.05
   the louder one, so a chorus or a strong accent gets the fuller, brighter bow or breath */
/* round robin: a layer with an alternate recording (the next softer Salamander velocity, so never brighter) takes turns
   with it on each strike of the same key, so a repeated note is not the identical recording every time (2026-11-21) */
/* loading order: `piano` (the medium layer) is enough to play, so it alone holds up playback; the other layers and the
   alternates arrive one after another in the background, and notes start using each one as it lands (2026-11-21:
   6.7 MB before the first note on an iPhone over mobile data) */
/* the light piano (2026-11-23): the full piano decodes to about 320 MB (three velocity layers, two alternates, key-up
   noise; 48 kHz stereo), enough for a phone to reload the tab. `piano_lite` loads only the medium and loud layers and
   the key-up noise (about 131 MB) and otherwise plays as the piano: a soft note finds no `piano_p` and takes the medium
   layer, a repeated key finds no alternate and strikes the same recording. It is the default; `piano` stays for
   phones and computers with memory to spare */
/* a velocity layer of a held instrument (strings_f, flute_f…) loops like its instrument: before 2026-12-05 only the
   named sets looped, so a loud note outlasting its recording (Iowa flute ff: 2.2 s) just stopped */
const heldSet=set=>SUSTAIN.has(set)||Object.entries(LAYERS).some(([b,ls])=>SUSTAIN.has(b)&&ls.some(([n])=>n===set));
const LAYERS={piano:[['piano_p',.8],['piano',1.1],['piano_f',Infinity]],strings:[['strings',1.05],['strings_f',Infinity]],brass:[['brass',1.05],['brass_f',Infinity]],horn:[['horn',1.05],['horn_f',Infinity]],flute:[['flute',1.05],['flute_f',Infinity]],clarinet:[['clarinet',1.05],['clarinet_f',Infinity]],sax:[['sax',1.05],['sax_f',Infinity]],epiano:[['epiano',1.05],['epiano_f',Infinity]]},ALT={piano_p:'piano_p2',piano:'piano2'},EXTRA={piano:['piano_rel'],organ:['organ_ped'],strings:['contrabass'],cello:['contrabass']},LITE={piano_lite:'piano'},baseOf=k=>LITE[k]||k,LITE_SETS={piano_lite:['piano','piano_f','piano_rel']},setsFor=k=>isChoir(k)?CHOIR_ORDER.flatMap(s=>setsFor(CHOIR[k][s])):LITE_SETS[k]||(LAYERS[k]?[...LAYERS[k].map(([n])=>n),...LAYERS[k].map(([n])=>ALT[n]).filter(Boolean),...(EXTRA[k]||[])]:[k,...(EXTRA[k]||[])]),laterSet=k=>!LAYERS[k]&&(Object.values(LAYERS).some(L=>L.some(([n])=>n===k))||Object.values(ALT).includes(k)),layerOf=(inst,vel,has)=>{const L=LAYERS[inst];if(!L)return inst;const n=L.find(([,top])=>vel<top)[0];return has(n)?n:inst};
/* velocity cross-fade (2026-11-21): switching strings straight to the loud recording at a strong beat jumped in tone
   from one note to the next. Instruments listed here play both recordings together instead, the loud one fading in
   from lo to hi (equal power), so an accent only brings in some of the brighter bow or breath. Strings start later and
   fade in more slowly (listened 2026-11-21: 1-1.25 still stood out on strong beats); the electric piano's loud layer
   barks, so it fades in as late (2026-12-05) */
/* choir sections: an mf and an f recording; from a forte (velocity gain .84) the f layer fades in, so a loud chorus
   gets the brighter singer's formant without a jump between notes */
/* 2026-12-20 removed (pitch of the f recordings unsteady, backlog #50); 2026-12-21 back, with the f recordings re-made
   with whole-note pitch flattening (Vincent listened:「處理後比較好」「改回用強音層」) */
for(const[c,secs]of Object.entries(CHOIR))for(const s of Object.values(secs))if(c==='choir')LAYERS[s]=[[s,.84],[s+'_f',Infinity]];
const XFADE={strings:[1.1,1.4],epiano:[1.1,1.4],brass:[1,1.25],horn:[1,1.25],flute:[1,1.25],clarinet:[1,1.25],sax:[1,1.25]},xfadeOf=(inst,vel)=>{const r=XFADE[inst];return r?Math.max(0,Math.min(1,(vel-r[0])/(r[1]-r[0]))):0};
/* pedal (piano): hymn accompaniment is played with the sustain pedal, and a piano whose every note is damped the
   moment its key is let go sounds like a machine (2026-11-20 listening test). A released note keeps sounding until
   the next note anywhere strikes (the pedal change), plus `lap` so the two overlap; a rest longer than `gap`
   (a breath, the end of a phrase) and the last chord release normally; never held more than `max` past the key.
   Times are score seconds; ns is sorted by start */
for(const s of CHOIR_SEC)if(LAYERS[s])XFADE[s]=[.84,.97];
/* the forte weight of a sung vowel: its section's ah cross-fade at the same velocity gain */
const vowelW=(set,v0)=>xfadeOf('choir_'+set.slice(-1),v0);
const PEDAL={gap:.6,lap:.03,max:4},pedalUntil=(ns,n)=>{const t=Math.max(n.e-1e-3,n.s+1e-6);let lo=0,hi=ns.length;while(lo<hi){const m=(lo+hi)>>1;if(ns[m].s<t)lo=m+1;else hi=m}const nx=lo<ns.length?ns[lo].s:Infinity;return nx-n.e<=PEDAL.gap?Math.min(nx+PEDAL.lap,n.e+PEDAL.max):n.e};
/* sympathetic resonance: with the pedal down every string is free, so the held notes ring on in the others. Notes the
   pedal holds past their key-up also feed a short, dark diffuse tail (amt of the part's level), mixed in dry */
const PEDAL_RES={sec:1.4,decay:3.5,lpf:2500,amt:.18};
/* legato for held instruments (strings, organ, winds, voices): when the same part's next note starts right where this
   one ends (within gap, score seconds) on another pitch, this note is held lap seconds longer, so the next one swells in
   over it instead of after a hole. A breath (expression shortens the note) or a repeated pitch keeps its break */
const UNISON={gap:.03};
const LEGATO={gap:.03,lap:.08},legatoNext=(ns,n)=>{const t=n.e;let lo=0,hi=ns.length;while(lo<hi){const m=(lo+hi)>>1;if(ns[m].s<t-LEGATO.gap)lo=m+1;else hi=m}
 for(let i=lo;i<ns.length&&ns[i].s<=t+LEGATO.gap;i++){const x=ns[i];if(x!==n&&x.part===n.part&&x.p!==n.p)return true}return false};
/* key-up noise (piano): the damper falling back on the strings when the key and the pedal let go. Played as Salamander
   plays it: 37 dB under the recordings, 82% velocity tracking, 2 dB quieter per second the note was held. Our sets are
   each levelled to the same reference; the raw release recordings are 3.3 dB louder than the raw mf notes, so after
   levelling the release sits at -37 + 3.3 dB next to the note (measured 2026-11-21 on the shipped sets) */
const REL={db:-33.7,track:.82,decay:2},releaseGain=(vel,held)=>Math.pow(10,(REL.db-REL.decay*Math.max(0,held))/20)*((1-REL.track)+REL.track*Math.max(0,Math.min(1.2,vel)));
/* humanize (piano): a few milliseconds of timing scatter, a few percent of velocity scatter, and bass notes a hair
   late (a hand rolls slightly). Bell-shaped from two uniforms; rnd = Math.random (tests pass their own) */
/* the velocity scatter changes loudness only: the layer is picked from the velocity before humanize (voice passes v0),
   or a strong beat at 1.0 drifts over the 1.1 threshold into the bright layer at random (2026-11-21) */
/* bowed strings (2026-11-23): four parts entered, changed bow and stopped on exactly the same sample, which a string
   quartet never does: players sit a few metres apart and follow each other by ear. Each bowed note (the strings set,
   violin, viola, cello) gets its own small onset scatter (triangular, at most `jitter` s either way) and level scatter;
   no bass lag (that is the pianist's left hand). 12 ms picked by ear over 0 and 22 ms (2026-11-23) */
const HUMAN={jitter:.018,bassLag:.012,bassBelow:55,vel:.12},humanize=(p,rnd)=>({dt:(rnd()+rnd()-1)*HUMAN.jitter+(p<HUMAN.bassBelow?HUMAN.bassLag:0),vg:1+(rnd()+rnd()-1)*HUMAN.vel}),BOWED_HUMAN={jitter:.012,vel:.06},bowedHumanize=rnd=>({dt:(rnd()+rnd()-1)*BOWED_HUMAN.jitter,vg:1+(rnd()+rnd()-1)*BOWED_HUMAN.vel});
/* string ensemble (2026-12-15): every bowed note was one recording, so a long chord sounded like the same few players
   frozen in place. A second desk now plays with it: the recording on the other side of the pitch (a different take,
   with its own vibrato and bow), shifted to the note, a few cents sharp or flat at random, starting up to `lag` s later.
   The two are mixed at main/side so the sum keeps the old loudness (.85²+.53² ≈ 1). Not checked by ear yet; DESK.on=false
   brings back the single desk. A per-note drift of up to `drift` cents goes on both, so a held chord is never exactly
   in tune with itself, as a section never is */
/* a choir section (2026-12-15, Vincent: keep improving the voices): each section was one recording, and the four
   parts started on exactly the same sample, so a chord came in like one instrument. Real singers breathe in and come
   in a few hundredths of a second apart and are never exactly in tune with each other. So each sung note (not a
   melisma, which already has two singers) gets a small onset scatter (triangular, at most `jitter` s either way) and
   level scatter (`vel`), a pitch drift of up to `drift` cents, and a second group of singers like the strings' second
   desk: the neighbouring recording of the same section and vowel (keys are 2 semitones apart, so it is shifted at most
   2), a few cents sharp or flat, coming in lag[0]-lag[1] s later, mixed main/side so the sum keeps the loudness. Where
   the section has no neighbour loaded on the other side, the note stays one group (the same recording twice would
   only comb-filter). CHOIR_ENS.on=false brings back the single group */
const CHOIR_ENS={on:true,main:.85,side:.53,cents:[4,10],lag:[.008,.03],drift:4,jitter:.015,vel:.05,distinct:true},
 choirHumanize=rnd=>({dt:(rnd()+rnd()-1)*CHOIR_ENS.jitter,vg:1+(rnd()+rnd()-1)*CHOIR_ENS.vel});
/* the same singers through a phrase (2026-12-16, Vincent: make the voices sound more like a group of people): the
   scatter above was drawn again for every note, so within one phrase a section was early, then late, then sharp, then
   flat, which no singer does: each one comes in a little early or late, a little sharp or flat, brighter or darker, and
   keeps it until the next breath. Now each part's two groups of singers get their character from a seed (the song,
   the part and the phrase; a phrase ends at a rest of at least `gap` s or a breath mark, see n.ph in flatten) and keep
   it for the whole phrase: the main group comes in up to `lead` s early or late, sings up to `cents` sharp or flat and
   up to `vel` louder or softer; the second group comes in `lag` later and is `side` cents off, both drawn once per
   phrase inside CHOIR_ENS's ranges; which way its pitch leans and how bright it sounds (a high shelf of up to `bright`
   dB at `f` Hz) belong to the part, so the same people stand there all song. On top, each note keeps a little scatter
   of its own (`note` s, `wob` cents, `velNote`, `lagNote` s) so repeated notes are not identical copies. Same song,
   same character every time it plays. CHOIR_CAST.on=false brings back the per-note scatter */
const CHOIR_CAST={on:true,gap:PHRASE_GAP,lead:.012,cents:3,vel:.04,bright:2,f:2500,note:.005,wob:1.5,velNote:.02,lagNote:.004},
 castRng=key=>{let h=2166136261;for(let i=0;i<key.length;i++){h^=key.charCodeAt(i);h=Math.imul(h,16777619)}
  return()=>{h=(h+0x6D2B79F5)|0;let t=Math.imul(h^(h>>>15),1|h);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}},
 /* one part's singers for one phrase: dt, cents and vg of the main group, lag, cents and brightness (dB) of the second */
 choirCast=(song,part,ph)=>{const C=CHOIR_CAST,E=CHOIR_ENS,r=castRng(song+'|'+part+'|'+ph),q=castRng(song+'|'+part),tri=()=>r()+r()-1,
  lean=q()<.5?-1:1,bright=(q()*2-1)*C.bright;
  return{dt:tri()*C.lead,cents:tri()*C.cents,vg:1+tri()*C.vel,lag:E.lag[0]+r()*(E.lag[1]-E.lag[0]),side:lean*(E.cents[0]+r()*(E.cents[1]-E.cents[0])),bright}},
 castHumanize=(cast,rnd)=>({dt:cast.dt+(rnd()+rnd()-1)*CHOIR_CAST.note,vg:cast.vg*(1+(rnd()+rnd()-1)*CHOIR_CAST.velNote)});
/* consonants (2026-12-16, same ask): every syllable was joined to the next by the same 80 ms cross-fade, so "Hal-le-lu-
   jah" and "King of Kings" were both smeared vowel to vowel. Singers stop the vowel for a closed consonant (p t k b d g,
   ch j) and start the next syllable together and clearly; they hiss through s f sh th h without a hole; and they carry
   the sound through l r m n w y and into a vowel. The lyric events give each syllable's first letters (n.cs from
   withVowels: 'p' stop, 'f' fricative, 'l' liquid, nasal or glide, 'v' vowel). Before a stop the sung vowel ends `cut`
   s early (never more than `max` of the note) and dies in `rel`; the stop's own note comes in with attack `atk`;
   before a fricative the cut is shorter and there is no overlap; before a liquid or a vowel the legato overlap stays
   and the new syllable swells in over `atk`. Songs without lyric events, and notes inside a melisma, are unchanged */
const DICTION={on:true,p:{cut:.04,rel:.04,atk:.012},hp:{atk:.012},hf:{atk:.025},f:{cut:.015,rel:.08,atk:.025},l:{atk:.05},v:{atk:.055},max:.2},
 onsetOf=sy=>{const w=String(sy||'').toLowerCase().replace(/[^a-z]/g,'');if(!w)return null;
  if(/^(hour|hon|heir)/.test(w))return'v';if(/^(kn|gn|wr|wh(?!o))/.test(w))return'l';if(/^(sh|th|ph|who|[sfvzh]|c[eiy])/.test(w))return'f';
  if(/^(ch|j|q|x|[ptkbdgc])/.test(w))return'p';if(/^[lrmnwy]/.test(w))return'l';return'v'},
 /* the same part's next note starting where n ends (score seconds), any pitch */
 nextSung=(ns,n)=>{const t=n.e;let lo=0,hi=ns.length;while(lo<hi){const m=(lo+hi)>>1;if(ns[m].s<t-LEGATO.gap)lo=m+1;else hi=m}
  for(let i=lo;i<ns.length&&ns[i].s<=t+LEGATO.gap;i++){const x=ns[i];if(x!==n&&x.part===n.part)return x}return null},
 /* how a sung note n starts (its own consonant) and how the note `last` (n itself, or the end of n's melisma, lasting
    dur s) ends before the next syllable: {atk}, {cut, rel}, both or null */
 dictionOf=(ns,n,last,dur)=>{if(!DICTION.on)return null;const D=DICTION,x=nextSung(ns,last),o={};if(n.cs&&D[n.cs])o.atk=D[n.cs].atk;
  if(x&&x.cs&&D[x.cs]&&D[x.cs].cut!=null){o.cut=Math.min(D[x.cs].cut,dur*D.max);o.rel=D[x.cs].rel}return o.atk==null&&o.cut==null?null:o};
/* long sung notes (2026-12-15): the recordings hold a steady level once the voice is full, so a held note of two or
   three beats stayed flat, where singers let a long note grow a little and ease off towards its end (messa di voce).
   A choir section note of at least `min` s, when expression is on and the note carries no CC11 swell of its own, starts
   `start` dB, grows to `up` dB at `peak` of its length and eases to `end` dB at its end, all scaled by how long it is
   (full at `full` s). Small on purpose: the song's own dynamics stay in charge */
const CHOIR_SWELL={on:true,min:1.2,full:3,start:-1,up:1.5,peak:.45,end:-1.5};
const DESK={on:true,sets:new Set(['strings','violin','viola','cello']),main:.85,side:.53,cents:[4,9],lag:.025,drift:3},deskKey=(ks,want,k0)=>{const o=ks.filter(x=>x!==k0&&(want===k0?true:Math.sign(x-want)!==Math.sign(k0-want)));return o.length?o.reduce((a,x)=>Math.abs(x-want)<Math.abs(a-want)?x:a,o[0]):k0};
/* output limiter after the compressor: the compressor (threshold -16, ratio 4) only compresses, and loud accented
   piano chords still reached 1.34 after it (2026-11-21, iPhone and headphones: harsh highs on accents = clipping;
   WebKit and Chromium render the same). Near-brickwall here keeps the output under full scale */
/* 2026-11-21 (iPhone, headphones again: "high overtones suddenly too strong", several songs): rendered offline, the
   compressor's own make-up gain pushed 37-49% of 50 ms blocks over the limiter threshold, so the hard limiter was
   squashing nearly every accent and its fast gain changes added the highs. headroom (dB) lowers the level between the
   compressor and the limiter so the limiter only catches rare peaks; it is also softer (knee, slower attack/release) */
const LIMIT={threshold:-3,knee:3,ratio:20,attack:.003,release:.2,headroom:-3};
/* dense songs (review 2026-12-15): with the choir, Messiah's Hallelujah and chorus 10 (six parts at forte, the strings
   doubling) kept the limiter working on a quarter of all 50 ms blocks and still reached full scale (500-700 clipped
   samples in their loudest 40 s, rendered offline), the harsh-highs problem of 2026-11-21 again. How loud a song gets
   follows how many notes sound at once and how strongly: the mean of velocity gain squared over the busiest `win`
   seconds (score time), in dB, tracked the rendered loudness of all 21 Messiah choruses (r = .96). A song above `cap`
   has the level before the limiter lowered by the excess, at most `max` dB, for the whole song, so its loud passages
   no longer hit the limiter while every lighter song plays as before */
const DENSE={win:40,bin:.5,cap:6.5,max:3},denseTrim=fl=>{if(fl.dense!=null)return fl.dense;const ns=fl.notes||[],nb=Math.ceil((fl.dur||0)/DENSE.bin)+1,B=new Float64Array(nb+1);
  for(const n of ns){const v=n.g??velGain(n.v??.8),e=v*v;for(let t=n.s;t<n.e;){const k=Math.floor(t/DENSE.bin),u=Math.min(n.e,(k+1)*DENSE.bin);if(k<nb)B[k]+=e*(u-t);t=u}}
  const w=Math.round(DENSE.win/DENSE.bin);let run=0,best=0;for(let k=0;k<nb;k++){run+=B[k];if(k>=w)run-=B[k-w];best=Math.max(best,run)}
  const d=10*Math.log10(best/Math.min(DENSE.win,Math.max(fl.dur||0,1))+1e-9);return fl.dense=Math.max(0,Math.min(DENSE.max,d-DENSE.cap))};
/* loud instruments (2026-12-24, Vincent「先修破音」): INST_TRIM_DB matches single 0.6 s notes, but held chords add up.
   In the busiest 40 s of the 21 Messiah choruses the piano, organ and strings came out at a median of -12.8 to -13 LUFS,
   but brass at -9.5, the trumpet -10, the horn -10.6 and the tuba -8.6, and nearly all of those songs reached full scale.
   HOT_DB lowers the level before the limiter by the difference, for the share of the song (note energy) that these
   instruments play, so the balance between the parts and their tone stay as they were */
const HOT_DB={brass:3,trumpet:3,horn:2,tuba:4},hotTrim=(fl,inst)=>{const k=[];let e=0,h=0;for(const n of fl.notes||[]){const g=n.g??velGain(n.v??.8),x=g*g*(n.e-n.s);
   e+=x;h+=x*(k[n.part]??=Math.pow(10,(HOT_DB[inst(n.part)]||0)/10))}return e?10*Math.log10(h/e):0};
/* the last stage (2026-12-24): the limiter reacts in 3 ms and adds its own make-up gain, so a sharp peak left it
   as high as it came in, or higher, and the converter cut it flat: the harsh crackle of clipping. Up to `from` the
   wave passes untouched; above it bends smoothly towards `top`, which it never passes. `max`: the largest input drawn */
const ROUND={from:.88,top:.99,max:4,n:8193},roundCurve=()=>Float32Array.from({length:ROUND.n},(_,i)=>{const x=(2*i/(ROUND.n-1)-1)*ROUND.max,a=Math.abs(x),w=ROUND.top-ROUND.from;
  return a<=ROUND.from?x:Math.sign(x)*(ROUND.from+w*Math.tanh((a-ROUND.from)/w))});
/* the compressor before it (2026-11-21): -16 dB / 4:1 left accents 8-10 dB over the average, so the headroom that kept
   the limiter quiet cost 6.5 dB of loudness. A lower threshold with a soft knee and a slightly slower attack evens the
   accents out (rendered: peaks 3-4 dB lower, same average), which let the headroom shrink from -6 to -3 dB.
   2026-12-15 (Vincent: "強弱維度差異不足"): -24 dB / 3:1 also took two thirds off the difference between a p and an f
   passage. -20 dB / 2:1 with velPow 3.5 (below) widens the loudness range of 〈因有一嬰孩〉, 〈祂誠然擔當〉 and
   〈哈利路亞〉 by 40-60% (LRA 5.7→9.1, 3.1→4.7, 4.0→5.8 LU) at the same integrated loudness (±1 dB) and peak */
const COMP={threshold:-20,ratio:2,knee:12,attack:.005,release:.25};
const PAN_WIDTH=.25,partPan=(i,n)=>n>1?-PAN_WIDTH+2*PAN_WIDTH*i/(n-1):0;
/* where the choir's sections stand (2026-12-22, Vincent「以音樂專業人士眼光，將人聲音色處理優化」): each section's recording is
   almost two unrelated channels (side 1-3 dB under mid, median over every set), so every section filled the whole
   stage by itself: the pan above hardly placed it, the four sections lay on top of each other, and on one phone
   speaker the choir lost about 2 dB more than a normal stereo mix does. As a choir is mixed, each section is first narrowed
   (`width` of its side signal kept) and then placed, S to B from left to right, further out (`pan`). A section heard
   alone (or over the others turned low) stands in the centre. stageGain keeps each section as loud as it was before (power of the old and the new
   placing; `sm` = side/mid power of the recordings), so the balance between sections does not move. on:false reverts */
const STAGE={on:true,width:.45,pan:.4,sm:.68},
 stagePower=(x,w)=>{const e=w*w*STAGE.sm;return 1+e+Math.sin(Math.abs(x)*Math.PI/2)*(1-e)},
 stageGain=(was,x)=>Math.sqrt(stagePower(was,1)/stagePower(x,STAGE.width));
/* piano: placed by pitch, as heard from the bench (low notes left, high notes right), instead of by voice; a piano
   voice's own part sits in the centre. The Salamander files are left/right balanced for this (salamander_to_samples.py) */
const PITCH_PAN={width:.3,lo:36,hi:96},pitchPan=p=>PITCH_PAN.width*Math.max(-1,Math.min(1,(2*p-PITCH_PAN.lo-PITCH_PAN.hi)/(PITCH_PAN.hi-PITCH_PAN.lo)));
/* my part (2026-12-10): a singer picks S, A, T or B once; on every song that voice stands out and the others drop to an
   accompaniment. Voices match by the letter the app names them with (女高音 S1 is an S); the two-voice songs' 上聲部（女聲）
   is S and A, 下聲部（男聲） T and B. null (normal balance) when the song lacks the voice, or when only that voice or only
   the others are on: a solo keeps its full level */
const MINE={S:'女高音',A:'女低音',T:'男高音',B:'男低音'},MINE_DB={mine:2,rest:-9},
 isMine=(name,v)=>{const m=/([SATB])\d?$/.exec(name||'');return m?m[1]===v:/^上聲部/.test(name)?v==='S'||v==='A':/^下聲部/.test(name)?v==='T'||v==='B':false},
 mineWeights=(names,on,v)=>{if(!MINE[v])return null;const my=names.map(n=>isMine(n,v));
  return my.some((x,i)=>x&&on[i])&&my.some((x,i)=>!x&&on[i])?my.map(x=>Math.pow(10,(x?MINE_DB.mine:MINE_DB.rest)/20)):null};
/* 伴奏一鍵切換（2026-12-25，Vincent「做三段切換」）：人聲＋伴奏／只有人聲／只有伴奏。照音軌名稱分兩邊（isPianoPart），
   所以新加伴奏的歌不用改這裡；沒有伴奏的歌 backSplit 是 null，不出現切換。backIs：現在的開關等於哪一個選項，都不是就空字串 */
const BACK_MODES=[['all','人聲＋伴奏'],['voices','只有人聲'],['band','只有伴奏']],backSplit=parts=>{const b=parts.map((_,i)=>isPianoPart(parts,i));return b.includes(true)&&b.includes(false)?b:null},
 backOn=(b,k)=>b.map(x=>k==='voices'?!x:k==='band'?x:true),
 backIs=(b,on)=>(BACK_MODES.find(([k])=>backOn(b,k).every((x,i)=>x===!!on[i]))||[''])[0];
/* melody: the highest voice (by average pitch) a little louder than the others, as a pianist leading a hymn plays it.
   An accompaniment is never the melody, however high it plays (705's flute) */
const MELODY_DB=2,melodyOf=parts=>{if(!parts||parts.length<2)return -1;const avg=pt=>!pt.drum&&pt.notes.length?pt.notes.reduce((a,n)=>a+n.p,0)/pt.notes.length:-Infinity,v=parts.map((_,i)=>i).filter(i=>!isPianoPart(parts,i));return v.reduce((b,i)=>avg(parts[i])>avg(parts[b])?i:b,v[0])};
/* the bass an octave down: when the organ plays the bass part, each bass note also sounds an octave lower on the pedal
   pipes (VCSL "Loud Pedal"), as an organist does in a hymn; strings add the double bass (VSCO-2 CE solo contrabass,
   2026-11-21) under the cellos the same way. db = level next to the part's own note */
/* the piano does it too (2026-11-23): a church pianist plays the bass of a hymn in octaves with the left hand, so
   the congregation has something under it; as written, four parts on the piano sounded thin. 9 dB under the part (picked by ear over -4, 2026-11-23). Not below lo (MIDI 28,
   E1): lower octaves only blur the chord */
/* with the choir picked, an oratorio's instrumental bass line (Bassi) plays on strings as continuo under the singers;
   at the strings' own level it came out louder than Violino I and within 0-3 dB of the whole choir, so it sits 3 dB
   lower (the contrabass double rides the same part gain); a part the user gave its own instrument is left alone */
const BACKING_BASS_DB=-3;
/* that bass also keeps the MIDI's own dynamics, and the expression curve can lift a passage 7 dB over its average while
   only one voice sings (No. 6 opens with the sopranos alone and the bass 7-12 dB over them). So while the choir sings,
   each bass note sits at least BASS_UNDER.db under the choir sounding around it (+-win s): the strings come out about
   `inst` dB louder than a choir voice at the same gain (measured with the contrabass double), a cut stops at floor,
   and with the choir silent (ritornellos) the bass plays as written. Applied only where backBass() holds. */
const BASS_UNDER={db:-6,inst:2.6,win:1.5,floor:-12},instrBassOf=parts=>{const ix=(parts||[]).map((pt,i)=>INSTR_PART.test(pt.name||'')?i:-1).filter(i=>i>=0);
 if(ix.length<2)return -1;const avg=i=>{const ns=parts[i].notes;return ns.length?ns.reduce((a,n)=>a+n.p,0)/ns.length:Infinity};return ix.reduce((b,i)=>avg(i)<avg(b)?i:b)};
function bassUnder(notes,parts){const ib=instrBassOf(parts),voc=parts.map(pt=>!INSTR_PART.test(pt.name||''));if(ib<0||!voc.some(Boolean))return;
 const mel=melodyOf(parts),w=BASS_UNDER.win,lim=Math.pow(10,(BASS_UNDER.db-BASS_UNDER.inst-BACKING_BASS_DB)/10),fl=Math.pow(10,BASS_UNDER.floor/20),
  sum=(sel,a,b)=>{let e=0;for(const x of notes){if(!sel(x)||x.e<=a||x.s>=b)continue;const g=(x.g??velGain(x.v))*(x.part===mel?Math.pow(10,MELODY_DB/20):1);e+=g*g*(Math.min(b,x.e)-Math.max(a,x.s))}return e};
 for(const n of notes){if(n.part!==ib)continue;const m=(n.s+n.e)/2;let a=Infinity,b=-Infinity;
  for(const x of notes){if(!voc[x.part]||x.e<=m-w||x.s>=m+w)continue;a=Math.min(a,x.s);b=Math.max(b,x.e)}
  if(b<=a)continue;a=Math.max(a,m-w);b=Math.min(b,m+w);const ec=sum(x=>voc[x.part],a,b),eb=sum(x=>x.part===ib,a,b);if(ec&&eb>ec*lim)n.bu=Math.max(fl,Math.sqrt(ec*lim/eb))}}
/* a piano accompaniment (isPianoPart) stays under the voices the same way (2026-12-24): eight or more written notes at a time
   came out within 1-2 dB of the whole choir, and 4-6 dB over it where only a few soft voices sing. So around each piano
   note (+-win s, only while somebody sings) the piano's level sits at least -db under the voices'; a cut stops at floor,
   and where the choir rests it plays as written. Counted in bins, one pass over the notes. A guitar's recordings sound
   some 5 dB softer than the piano's at the same written level, so its limit is that much higher (lift, dB; 2026-12-25) */
/* what a song sounds like until the singer picks something (2026-12-26, Vincent「人聲Default改為嗚」「鋼琴用標準」): C01's voices
   sing on oo and its written piano plays the full piano; C03 the same (Vincent「人聲Default 嗚」). In such a song the all-parts menu is kept with that song
   (settings.songInst) and leaves the setting of the other songs alone */
const SONG_INST={k535:{voice:'oo',piano:'piano'},kC01:{voice:'oo',piano:'piano'},kC03:{voice:'oo',piano:'piano'},kC08:{voice:'oo',piano:'piano'},kC09:{voice:'oo',piano:'piano'},k701:{voice:'oo',piano:'piano'},k702:{voice:'oo',piano:'piano'},k703:{voice:'oo',piano:'piano'},k704:{voice:'oo',piano:'piano'},k705:{voice:'oo',piano:'piano'},k706:{voice:'oo',piano:'piano'},k707:{voice:'oo',piano:'piano'},k708:{voice:'oo',piano:'piano'},k709:{voice:'oo',piano:'piano'}},allInstOf=s=>{const d=s&&SONG_INST[s.id];return d?(S.settings.songInst||{})[s.id]||d.voice:S.settings.inst};
/* a solo wind that sings (text event `sing=1` in its track; C03's saxophone). Until 2026-12-26 every note was the same recording
   started again from its attack at a level that never moved, and the ending an even ramp; Vincent「薩克斯風不夠自然，音沒問題，
   主要是表情，和結尾」. Now one player: slurred notes start inside the recording (skip) and slide in from the note before,
   first long notes are breathed into from just below, long notes bloom, and the tone opens and closes with the loudness
   (a shelf above f, since the loud recordings are never reached under the voices). A phrase's last note holds, then dies away over
   up to `tail` s with the vibrato slowing down and the tone darkening, to silence.
   slow = recordings that dip for a third of a second after the attack: always started past it */
const SOLO={min:.45,tail:4.5,part:.75,skip:.35,slow:[76],lap:.03,step:.01,f:1500,v:.62,smooth:.8},
 soloShape=(dur,m)=>{const N=Math.max(3,Math.ceil(dur/SOLO.step)+1),cents=new Float32Array(N),amp=new Float32Array(N),tone=new Float32Array(N),ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x),
   long=dur>=SOLO.min,r=q=>{const x=Math.sin((m.seed||0)*12.9898+q*78.233)*43758.5453;return x-Math.floor(x)},
   slide=m.from!=null?Math.max(-90,Math.min(90,(m.from-m.p)*50)):long?-45-25*r(1):0,over=m.from!=null?.05:.11+.05*r(2),
   wait=Math.min(.3+.2*r(3),dur*.35),deep=long?12+12*Math.min(1,dur/3)+4*r(4):0,hz=5.2+.5*r(5),len=m.last?Math.min(SOLO.tail,dur*SOLO.part):0,lv=(m.v-SOLO.v)*14;
  let ph=0;for(let i=0;i<N;i++){const t=dur*i/(N-1),x=len?Math.max(0,(t-dur+len)/len):0,d=deep*ease((t-wait)/.8)*(1+.25*x)*(1-.6*ease((x-.75)/.25)),w=Math.sin(ph);ph+=2*Math.PI*hz*(1-.15*x)*dur/(N-1);
   const body=long?-3*(1-ease(t/Math.min(.9,dur*.4)))-(m.last?0:1.5*ease((t/dur-.6)/.4)):0;
   cents[i]=slide*(1-ease(t/over))+d*w+(long?2.5*Math.sin(t*1.7+6*r(6)):0)-10*x*x*x;
   amp[i]=Math.pow(10,(lv+body+.025*d*w-22*Math.pow(x,1.5))/20)*(x>.86?Math.cos((x-.86)/.14*Math.PI/2)**2:1);
   tone[i]=Math.max(-18,Math.min(6,lv*1.1+body*1.4-15*x))}
  if(len)amp[N-1]=0;return{cents,amp,tone}},
 /* which notes a solo slurs into (the pitch they come from) and which end a phrase; asked for every note, so kept per song */
 soloMarks=new WeakMap(),soloMark=(ns,n)=>{let M=soloMarks.get(ns);if(!M){M=new Map();soloMarks.set(ns,M)}
  if(!M.has(n)){const L=ns.filter(x=>x.part===n.part).sort((a,b)=>a.s-b.s);L.forEach((x,i)=>{const q=L[i-1],y=L[i+1];M.set(x,{from:q&&x.s-q.e<LEGATO.gap&&q.p!==x.p?q.p:null,last:!y||y.s-x.e>.25})})}return M.get(n)||{from:null,last:false}},
 /* the limit under the voices is worked out note by note, which threw a solo's notes up and down by 5 dB inside one phrase:
    here the cut moves slowly instead, and the phrase keeps the shape it was written with */
 soloLevel=(notes,parts)=>parts.forEach((pt,i)=>{if(!pt.sing)return;const L=notes.filter(n=>n.part===i),R=L.map(n=>20*Math.log10((n.g??velGain(n.v))/velGain(n.v)));
  L.forEach((n,k)=>{let a=0,w=0;L.forEach((x,j)=>{const d=Math.abs((x.s+x.e-n.s-n.e)/2);if(d<3){const q=(x.e-x.s)*Math.exp(-d/SOLO.smooth);a+=R[j]*q;w+=q}});if(w)n.g=velGain(n.v)*Math.pow(10,a/w/20)})});
const DRUM_SETS=new Set(['timpani','jazzkit']),KIT={level:1.3,pow:1.2,soft:.6,hz:16000,dark:1.4};
const PIANO_UNDER={db:-5,lift:{guitar:5,strings:4,brass:6,horn:9,harp:4,epiano:5,sax:7},win:1.5,floor:-9,bin:.25};
function pianoUnder(notes,parts){const pno=parts.map((p,i)=>isPianoPart(parts,i)&&!DRUM_SETS.has(backingOf(p)[1]));if(!pno.some(Boolean)||!notes.length)return;
 const {db,win,floor,bin}=PIANO_UNDER,mel=melodyOf(parts),lim=Math.pow(10,db/10),fl=Math.pow(10,floor/20),N=Math.ceil(notes.reduce((a,n)=>Math.max(a,n.e),0)/bin)+1,V=new Float64Array(N),B=new Float64Array(N),
  each=(a,b,f)=>{for(let k=Math.max(0,Math.floor(a/bin));k<N&&k*bin<b;k++)f(k,Math.min(b,(k+1)*bin)-Math.max(a,k*bin))};
 for(const n of notes){const g=(n.g??velGain(n.v))*(n.part===mel?Math.pow(10,MELODY_DB/20):1),E=pno[n.part]?B:V;each(n.s,n.e,(k,d)=>{E[k]+=g*g*d})}
 for(const n of notes){if(!pno[n.part])continue;const m=(n.s+n.e)/2;let ec=0,eb=0;each(m-win,m+win,k=>{if(V[k]){ec+=V[k];eb+=B[k]}});
  const top=ec*lim*Math.pow(10,(PIANO_UNDER.lift[backingOf(parts[n.part])[1]]||0)/10);if(eb>top&&ec)n.g=(n.g??velGain(n.v))*Math.max(fl,Math.sqrt(top/eb))}}
/* section levels (2026-12-25, Vincent「C01 伴奏優化，層次感加強」): pianoUnder holds an accompaniment at one distance under
   the voices and velGain narrows what is left, so a verse written soft and a chorus written loud came out 1-2 dB apart.
   An accompaniment track may carry text events `mix=<dB>`: from there on its notes play that much louder or softer,
   after the limit. Tracks without them, and the voices, are untouched.
   `voices=<dB>` in an accompaniment track does the same to all the voices (2026-12-26, Vincent「強弱可以明顯一點」): they sang
   every section at one level, which held the quiet ones up. The voices' own tracks stay as they were written */
const MIX={min:-12,max:4};
function backingMix(notes,parts){const lift=(i,M)=>{if(!M||!M.length)return;
 for(const n of notes){if(n.part!==i)continue;let db=0;for(const e of M){if(e.t>n.t+1e-6)break;db=e.db}
  if(db)n.g=(n.g??velGain(n.v))*Math.pow(10,Math.min(MIX.max,Math.max(MIX.min,db))/20)}};
 const V=(parts.find((p,i)=>p.voices&&isPianoPart(parts,i))||{}).voices;
 parts.forEach((pt,i)=>lift(i,isPianoPart(parts,i)?pt.mix:V))}
function backingUnder(notes,parts){bassUnder(notes,parts);pianoUnder(notes,parts);backingMix(notes,parts);soloLevel(notes,parts)}
const BASS_DOUBLE={organ:{set:'organ_ped',db:-4},strings:{set:'contrabass',db:-5},cello:{set:'contrabass',db:-5},piano:{set:'piano',db:-9,lo:28}},bassOf=parts=>{if(!parts||parts.length<2)return -1;const avg=pt=>!pt.drum&&pt.notes.length?pt.notes.reduce((a,n)=>a+n.p,0)/pt.notes.length:Infinity;const low=parts.reduce((b,pt,i)=>avg(pt)<avg(parts[b])?i:b,0);return isPianoPart(parts,low)?-1:low};
/* room: a real church's impulse response (OpenAIR, St. George's Episcopal Church, public domain; 44 KB, made by
   scripts/bin/room_ir.py) replaced the generated noise tail, which sounded grainy (2026-11-21). Until it has loaded,
   or if it fails, the generated tail plays. Amount 0..1 from the reverb setting; wet = amount × REVERB.wet */
/* the rooms the reverb can be: a real church (OpenAIR St George's, about 3 s) or a small chapel (2026-11-21). Each is
   fetched once when first chosen; the choice is kept in the settings.
   rev (2026-12-20, Vincent「空間帶預設殘響」): each room scales the default reverb amount. With both recordings normalised
   by the ConvolverNode and the default at 25%, the two rooms differed only in how long the tail rang, which the next
   notes covered: on the live site the change could hardly be heard. He listened to church 50% against chapel 12% and
   chose this. Only the default moves (as with 詮釋): a reverb set by hand stays in every room */
const ROOMS={church:{file:'room-ir.mp3',label:'教堂',rev:2},chapel:{file:'room-chapel.mp3',label:'小禮拜堂',rev:.5}},
 ASSET_V=(document.currentScript&&new URL(document.currentScript.src,location.href).search)||'',
 roomKey=()=>ROOMS[S.settings.room]?S.settings.room:'church',roomUrl=k=>(window.HYMNAL_BASE||'')+ROOMS[k].file+ASSET_V;
const REVERB={sec:2.2,decay:4,def:.25,max:.6,wet:.5,lpf:5000},reverbDef=()=>Math.min(REVERB.max,REVERB.def*((ROOMS[roomKey()]||{}).rev??1)),reverbWet=v=>(v??reverbDef())*REVERB.wet;
/* how much each instrument sends to the room (dB next to the piano): in a church the organ and the choir fill the room,
   a guitar or an electric piano sounds closer and drier. Sent from each part after its gain and panner, so muting or
   turning a part down also turns its reverb down */
const REVERB_SEND_DB={organ:3,organ_soft:2,choir:3,oo:2.5,strings:2,violin:2,viola:2,cello:2,brass:1,horn:1,flute:1,clarinet:1,sax:1,trumpet:1,trombone:1,tuba:1,oboe:1,bassoon:1,epiano:-2,guitar:-3,jazzkit:-7},sendGain=k=>Math.pow(10,(REVERB_SEND_DB[k]||0)/20);
/* the generated tail for this rate, made once: an AudioBuffer works in every context */
const IMPULSES={};
function impulse(c,sec,decay){const k=[c.sampleRate,sec,decay].join();return IMPULSES[k]||(IMPULSES[k]=makeImpulse(c,sec,decay))}
function makeImpulse(c,sec,decay){const sr=c.sampleRate,n=Math.round(sr*sec),b=c.createBuffer(2,n,sr);for(let ch=0;ch<2;ch++){let s=ch?987654321:123456789;const d=b.getChannelData(ch);for(let i=0;i<n;i++){s=(Math.imul(s,1664525)+1013904223)>>>0;d[i]=(s/2147483648-1)*Math.pow(1-i/n,decay)}}return b}
/* a part's nodes: gain → panner → master, plus its reverb send and its pedal-resonance tap */
const unwire=g=>{for(const n of [g,g.wd,g.md,g.pan,g.rv,g.res])if(n)try{n.disconnect()}catch(e){}};
/* 'sampled' was the single sampled piano before every instrument had its own set; saved settings may still say so */
const instKey=k=>k==='sampled'?'piano':k;
function monoOf(b){if(b.numberOfChannels<2)return b.getChannelData(0);const l=b.getChannelData(0),r=b.getChannelData(1),o=new Float32Array(l.length);for(let i=0;i<l.length;i++)o[i]=(l[i]+r[i])/2;return o}
/* decoded samples → {key:{offset,gain,loop,silent}} via sample-tune.js (loaded by boot.js); empty when it is missing.
   Held instruments get a loop whose end is cross-faded into the audio before its start (written into the buffer),
   so ensemble sounds (organ, strings, choir, brass) wrap without a bump. */
/* `more`: key → RMS of the set's keys that were measured but not kept (a vowel set decodes only the keys a song sings,
   see vowelNeed). They still count toward the per-key smoothing and the set's level, so a key gets the same gain
   however many of its neighbours were kept (2026-12-16: tuned on the kept keys alone, a set's level came from whatever
   range the song sang; a bass singing oh only on its quiet low keys played them up to 9 dB loud, and 17 of the 21
   Messiah choruses had vowel keys 3-8 dB too loud) */
/* 定音鼓各鍵的音準（2026-12-30，Vincent：「399 2:00左右配樂音準跑掉」）：五個錄音的檔名是 VSCO 的 Timpani.sfz 寫的音，
   主音實際偏了 42–82 音分，G2 偏低、A2 偏高，和樂團差到將近半音。這裡是每個錄音比檔名高多少音分：主音與五度泛音（2:3）
   各量一次，主音算兩份、五度算一份，播放時扣掉。換了這套取樣就要重量。 */
const KEY_CENTS={timpani:{42:-38,46:72,49:42,52:26,54:48}};
/* 弦樂各鍵響度（2026-12-16，Vincent：「第四首伴奏低音提琴音量確認」）：FluidR3 的 strings／strings_f／contrabass 取樣，
   照 tuneSamples 的平滑（起音後 0.3 秒 RMS、只修單鍵跳動、保留高低走勢）校過之後，用 EBU R128 量實際響度，
   strings 的 40–50 鍵仍比 59–62 鍵大 6–11 dB，strings_f 的低音區比 69–76 大 8–12 dB。〈因有一嬰孩〉前奏低音提琴
   正好落在大的那段、小提琴落在小的那段，兩部記譜同為 f，聽起來低音比小提琴大約 8 dB（第一首的前奏約 0 dB）。
   每鍵再乘上這張表（dB，拉到該套中位數，上下限 8 dB），只動這三套弦樂；樂曲強弱不動。
   表是量檔案得來的：換了這三套取樣就要重量。
   2026-12-26 加低音管 63、單簧管 77：起音後 0.3 秒很小聲、之後才開，照起音量的響度會放得太大，
   比左右兩鍵大 11–16 dB、4–8 dB（K 加權，起音後 0.6 與 1.5 秒），各拉回中間值。 */
const KEY_TRIM={strings:{36:-3,40:-7,43:-3.5,50:-3.5,53:-1,55:-1,59:3,62:4,69:2,72:1,76:1,79:-1.5,83:0.5,86:1.5},strings_f:{36:-4.5,40:-6.5,43:-4,47:-3.5,50:-3,53:-5.5,55:-0.5,59:1,62:3.5,66:-2,69:4.5,72:8,76:4.5,79:0.5,83:4,86:3.5},bassoon:{63:-13},clarinet:{77:-6},contrabass:{30:3.5,31:1.5,34:2.5,36:2.5,38:1,40:-3,42:-2,45:1,49:-3.5,52:-5.5,56:-4.5,59:-3}},keyTrim=(inst,tune)=>{const t=KEY_TRIM[inst];if(t)for(const k of Object.keys(tune))if(t[k]&&tune[k])tune[k].gain*=Math.pow(10,t[k]/20)};
/* 人聲各鍵高頻（2026-12-16，Vincent：「女低音 c-e 的音高，有些曲目會有一個不匹配的高頻聲」「有點像孩童聲音」）：
   epic-choir 的錄音每鍵是不同時候錄的，有些鍵在 3.4–5 kHz 特別多，像換了一個聲音比較細、比較年輕的人。
   量法：每個錄音起音後 0.3–2.6 秒，3.4–5 kHz 對 0.8–3 kHz 的能量比；比同一套前後各兩鍵的中位數多 3 dB 以上的鍵，
   在 VOICE_HI.f（跟著移調一起移）放一個 peaking 濾波器把多出來的壓回去（最多 9 dB）。女低音伊 C4、D4 多 3.5–4 dB，
   欸、喔、嗚的 C4 多 5.5–7 dB，啊沒有，所以「有些曲目」（唱伊、欸、喔、嗚的）才聽得到。表是量檔案得來的：換了錄音就要重量。
   之後（Vincent：「女低音期望還能優化」）欸的 C4、D4 開頭滑音拉平後仍有兩組音高，改用 As3、E4 移調補（詩歌播放器
   epic_choir_to_samples.py 的 SKIP）；照同一量法重量，C4 不再偏亮（拿掉），D4 多 3.4 dB（加上）。
   新的 D4 照 tuneSamples 的增益加上這個濾波器後量 EBU R128，比 C4、E4 小約 2.2 dB，VOICE_BAND_MAKEUP 補 2 dB。
   再之後（2026-12-17，Vincent：「母音E的c音也是有兩個聲音」「換成女高音」）欸 C4、D4 改借女高音 E4 降 4、2 個半音
   （詩歌播放器 epic_choir_to_samples.py 的 BORROW），重量：兩鍵 3.4–5 kHz 都跟鄰鍵相當，D4 的修整拿掉；
   D4 照 tuneSamples 的增益量 EBU R128 仍比 C4、E4 平均小約 2 dB，VOICE_BAND_MAKEUP 照舊補 2 dB */
/* 女低音「啊」的 D（2026-12-16，Vincent：「女低音 啊 D的音色」）：拿每鍵的泛音包絡跟前後兩鍵平均比，
   D4（62）的 mf 與 f 錄音在 1.4–2 kHz 多 5–7 dB、5 kHz 附近多 8–9 dB，母音偏亮、偏扁；D5（74）的 mf 在 4.5–5 kHz 多 10–11 dB。
   上面那一個 4.2 kHz 的寬濾波器壓不到，改成每鍵自己的幾個 peaking（[頻率 Hz, dB, Q]，頻率跟著移調一起移），
   choir_a 74 從 VOICE_HI_TRIM 拿掉換成這裡。
   之後 Vincent：「第二個音像是由兩個音高組成」：A_ah_mf_D4 開頭 0.6 秒有一組歌者低約一個半音再滑上來，
   所以 choir_a-62 改用 C4 移上兩個半音補（詩歌播放器的 tools/epic_choir_to_samples.py SKIP），這裡依新檔重量。
   濾波器把這兩個鍵的響度壓低了（之後 Vincent：「音量不一樣」）：照 tuneSamples 的增益加上濾波器後量 EBU R128，
   choir_a 62 比前後兩鍵平均小 2.4 dB、choir_a_f 62 小 0.6 dB；VOICE_BAND_MAKEUP（dB）在濾波器後補回來。
   再之後（2026-12-17，Vincent：「這幾個音用女高音降低頻率（原來聲音還是不理想）測試一下」「換成女高音」）：
   choir_a-62 改借女高音 E4 降兩個半音（詩歌播放器 BORROW），1.4–2 kHz、5 kHz 都不再比鄰鍵多，choir_a 62 的濾波器拿掉；
   照 tuneSamples 的增益量 EBU R128 仍比前後兩鍵平均小約 2.4 dB，VOICE_BAND_MAKEUP 照舊補 2 dB（這鍵現在只有補償沒有濾波器）。
   表是量檔案得來的：換了錄音就要重量。2026-12-21 強音層 choir_{s,a,t,b}_f 換成整段音高拉平的版本（backlog #50），
   照 VOICE_HI_TRIM 的量法重量 _f 四套：3.4–5 kHz 比值新舊差 ≤1.4 dB，VOICE_HI_TRIM 的 _f 照新值調整（女低 78 −8、男低多 62），
   choir_a_f 62 的 VOICE_BANDS／MAKEUP 沒重量（只改音高，頻譜與響度變化 ≤1.4 dB、≤0.1 LU）。
   2026-12-22 女高音的 D（Vincent：「女高音在D(Re)的音色確認，會有較強高頻泛音不自然」）：逐條泛音跟前後兩鍵比，D4、D5 在 4.4–5.3 kHz
   有突出的泛音（D5 啊 4.7 kHz 多 15 dB、欸多 19 dB，D4 伊多 16 dB），VOICE_HI_TRIM 用 3.4–5 kHz 整塊的能量看不出來。
   D5 加上這裡的窄濾波器後，1.2 kHz 以上聽得到的泛音最多比鄰鍵多 5 dB，整鍵響度少 0–0.6 dB，不另補。
   低音區改用換錄音解決（同日，Vincent：「704女聲音色Re跟其他音做個比較，會明顯不同」「還是不同，有點像哇哇音」）：女高音 58–62 的
   原錄音起頭音高沒對齊，而且「啊」唱到約 0.7 秒才打開（亮度重心升 7–15 個半音，64 以上約 1），就是「哇」；第二組歌手唱 Re 時借 60，
   只換 62 還聽得到。改由沒有這兩個毛病的錄音移調、保留共鳴；一個鍵和它下面那一鍵取自不同錄音，兩組歌手疊起來才不會互相抵消：
   啊 58←女低 E4、60←E4、62←F#4；欸 60←E4、62←F#4；喔 62←F#4；嗚 58←E4、60←女低 E4、62←F#4。伊照舊（62 用上面的窄濾波器）。
   啊的 58、60 移得遠、共鳴曲線差 4–5 dB，另在檔案裡用等化對到 64、66、68 的平均（Vincent：「#704第三個音需要優化」＝啊的 Do）；
   來源與等化數值在詩歌播放器 epic_choir_to_samples.py 的 SKIP／BORROW／EQ。強音層的 E4 原錄音更不齊，choir_s_f 不換。
   花腔（melisma）原本沒有套每鍵的修整，同日起經 keyTone 一起套。
   VOICE_D（D5）：只修錄音，實際輸出在 4.7 kHz 只少約 3 dB（第二組歌手唱的是鄰鍵錄音、還有殘響），所以女高音只要唱的音是 D5，
   不論用哪一鍵的錄音，再柔化 4.2 kHz 附近 6 dB（508 獨唱實際輸出共少約 8 dB；Vincent 聽三版後選「加強版」）。花腔的音高一直在滑，不套這一層 */
const VOICE_HI={on:true,f:4200,q:.8},VOICE_D={sets:/^(choir|ee|eh|oh|oo)_s(_f)?$/,p:[74],f:4200,q:.9,db:-6},VOICE_BAND_MAKEUP={choir_a:{62:2},choir_a_f:{62:.5},eh_a:{62:2}},VOICE_BANDS={choir_s:{74:[[4700,-9,4],[4700,-3,2.5]]},choir_s_f:{62:[[4990,-7.5,2.5]]},ee_s:{62:[[4700,-9,1.5],[4990,-6,4]],74:[[5290,-4.5,4]]},eh_s:{74:[[4700,-9,1.5],[5290,-7.5,1.5]]},oh_s:{74:[[4700,-3,2.5]]},oo_s:{74:[[4110,-4.5,1.5]]},choir_a:{74:[[4750,-9,2.5],[1800,-5,2.5]]},choir_a_f:{62:[[1700,-5,.8],[5000,-5.5,2.5]]}},VOICE_HI_TRIM={choir_a:{58:-3},choir_a_f:{70:-3.5,78:-8},choir_b:{42:-5,48:-5.5,50:-5,62:-8.5},choir_b_f:{48:-5.5,50:-3.5,56:-5.5,62:-3.5},choir_s:{64:-4,74:-3.5,78:-5.5},choir_s_f:{78:-5},choir_t:{50:-5.5,60:-4},choir_t_f:{60:-3.5,62:-4},ee_a:{60:-3.5,62:-4,74:-6},ee_b:{48:-8,50:-9,60:-4,62:-9},ee_s:{68:-3.5,74:-9,82:-9},ee_t:{50:-7,62:-3.5},eh_a:{78:-4},eh_b:{50:-7.5,52:-7,62:-6},eh_s:{74:-4,78:-7},eh_t:{50:-3,52:-3.5,60:-9,70:-4.5},oh_a:{60:-7,66:-3.5,74:-8.5},oh_b:{42:-4.5,50:-9,54:-4.5,60:-6.5,62:-4},oh_s:{60:-6.5,74:-7.5,78:-7.5},oh_t:{54:-4,60:-6},oo_a:{58:-9,60:-5.5,64:-3.5,66:-4.5,70:-3,78:-3},oo_b:{42:-6,48:-7,50:-6.5,58:-3,62:-4},oo_s:{64:-6,66:-7,70:-4,74:-5,78:-7},oo_t:{48:-6.5,62:-6.5,70:-4.5}};
/* one decoded recording, read once: onset, level, and for a held instrument its loop (the cross-fade is written into the
   buffer) and where it reaches full voice. `lev` is how loud it sounds as a short note (noteLevel) */
function readSample(b,sustain,narrow=false){const T=window.HymnalSampleTune,d=monoOf(b),sr=b.sampleRate,m=T.measureSample(d,sr),loud=m.rms>(T.SILENT_RMS??0);let loop=null;
 if(loud&&narrow)narrowSides(b,m.offset);
 if(sustain&&T.findLoop&&loud){const L=T.findLoop(d,sr);if(L){loop=L;if(T.loopCrossfade)for(let ch=0;ch<b.numberOfChannels;ch++){const{at,tail}=T.loopCrossfade(b.getChannelData(ch),sr,L);b.copyToChannel(tail,ch,at)}}}
 return{offset:m.offset,rms:m.rms,loop,body:sustain?bodyAt(b,m.offset):0,lev:loud?noteLevel(b,m.offset):0}}
/* a recording whose two channels are mostly each other's inverse is narrowed (sideWidth in sample-tune.js, 2026-12-26): its level
   is measured on the two averaged, where they cancel, so it was turned up and jumped out in headphones (piano C5, 4-7 dB
   over the keys beside it). The average, what one speaker plays, does not change. The choir has its own (STAGE) */
function narrowSides(b,offset){const T=window.HymnalSampleTune;if(!T.sideWidth||b.numberOfChannels!==2)return;const L=b.getChannelData(0),R=b.getChannelData(1),w=T.sideWidth(L,R,b.sampleRate,offset);if(w>=1)return;
 const l=new Float32Array(L.length),r=new Float32Array(L.length);for(let i=0;i<l.length;i++){const m=(L[i]+R[i])/2,d=(L[i]-R[i])/2*w;l[i]=m+d;r[i]=m-d}b.copyToChannel(l,0);b.copyToChannel(r,1)}
/* the tuning of the recordings read (`ms`). `levels` holds the level of every key of the set, loaded or not, so a key's
   gain never depends on which other keys this song needed (2026-12-16: it did, and some vowel notes were 3-8 dB loud) */
/* the four lowest bass keys (2026-12-24): moved down from the lowest real recordings, so a hymn transposed down keeps its
   octave. The other keys are balanced without them, or every bass note would change level (oh by 7.7 dB); they themselves
   follow the lowest real key, which used to stand in for them; db: so low a voice sounds softer at the same level */
function tuneSamples(ms,levels,eff=null,inst=''){const LOW_BASS={sets:/^(choir|ee|eh|oh|oo)_b(_f)?$/,from:42,db:2},low=LOW_BASS.sets.test(inst)?LOW_BASS.from:0;const T=window.HymnalSampleTune;if(!T)return{};const quiet=T.SILENT_RMS??0,lv=Object.fromEntries(Object.entries(levels).filter(([,r])=>r>0)),own=low?Object.fromEntries(Object.entries(lv).filter(([k])=>+k>=low)):lv,g=T.levelGains(own),bank=T.bankGain?T.bankGain(own):1,out={};
 if(low){const k0=Object.keys(own)[0];if(k0)for(const k of Object.keys(lv))if(+k<low)g[k]=g[k0]*lv[k0]/lv[k]*10**(LOW_BASS.db/20)}
 for(const[k,m]of Object.entries(ms)){const loud=m.rms>quiet,gain=(g[k]??1)*bank;out[k]={offset:m.offset,gain,loop:m.loop,silent:!loud,body:m.body,len:Infinity};if(eff&&loud)eff[k]=m.lev*gain}return out}
/* the tail of a recording this song never plays is let go (2026-12-24, 播放器優化策略 item 12): decoded sound takes about
   0.35 MB a second, and most notes end long before their recording does. `len`: seconds needed after the voice is open
   (sampleNeed). Kept whole when the notes get near the loop or the end. The tuning then says how long the whole
   recording was (cut), because where a long note fades and where a run of notes wraps round are worked out from that */
function cutSample(ctx,b,t,len){const keep=Math.max(t.offset+NEED.min,t.offset+Math.max(.3,t.body||0)+Math.max(.5,len)+NEED.pad),n=Math.ceil(keep*b.sampleRate);
 if(!(keep<(t.loop?t.loop.end-.1:b.duration-.4))||!ctx.createBuffer)return b;
 const c=ctx.createBuffer(b.numberOfChannels,n,b.sampleRate);for(let ch=0;ch<b.numberOfChannels;ch++)c.copyToChannel(b.getChannelData(ch).subarray(0,n),ch);t.cut=b.duration;t.len=len;return c}
/* how loud a recording sounds as a short sung note: RMS from 50 ms to 550 ms after its onset. The 0.3 s onset
   window that levels the keys reads a slow-starting low vowel (oh at B2 takes about 0.2 s to open) as far quieter
   than it sounds, so vowel-to-ah alignment uses this window instead (2026-12-16). */
function noteLevel(b,offset){const d=monoOf(b),sr=b.sampleRate,a=Math.round((offset+.05)*sr),z=Math.min(d.length,Math.round((offset+.55)*sr));
 let e=0;for(let i=a;i<z;i++)e+=d[i]*d[i];return z>a?Math.sqrt(e/(z-a)):0}
/* where a held recording reaches full voice: seconds after `offset` until the 10 ms level first gets to 70% of its
   loudest in the first 1.2 s (see CHOIR_PACE) */
function bodyAt(b,offset){const d=monoOf(b),sr=b.sampleRate,w=Math.max(1,Math.round(sr*.01)),a=Math.round(offset*sr),z=Math.min(d.length,a+Math.round(sr*1.2)),lv=[];
 for(let i=a;i+w<=z;i+=w){let e=0;for(let j=i;j<i+w;j++)e+=d[j]*d[j];lv.push(e/w)}const top=Math.max(0,...lv);if(!top)return 0;
 const i=lv.findIndex(e=>e>=top*.49);return i<0?0:i*w/sr}
function getScore(s){if(!s)return null;if(!s.score&&s.midi){try{s.score=applySung(prepareScore(parseMidi(b64buf(s.midi),s.gm)),s.sung)}catch(e){s.midi=null;s.midiError=e.message}}return s.score||null}
/* the score as engraved for this song's transpose: every pitch and every key signature moved together, so the
   auto staff shows the key that is played (it used to stay in the original key while the audio moved).
   A key signature is re-chosen from the new tonic (the major key with the fewest accidentals; F# over Gb), the
   same spelling the key labels use. Cached per score and shift; the stored score is never changed. */
const KS_OF_PC=[0,-5,2,-3,4,-1,6,1,-4,3,-2,5];
const ksShift=(k,n)=>KS_OF_PC[((7*(k||0)+n)%12+12)%12];
const _trScores=new WeakMap();
function engravedScore(s){const sc=getScore(s),n=trFor(s);if(!sc||!n)return sc;
 let by=_trScores.get(sc);if(!by)_trScores.set(sc,by={});
 return by[n]||(by[n]={...sc,trBy:n,ks:ksShift(sc.ks,n),keyMap:(sc.keyMap||[]).map(e=>({...e,ks:ksShift(e.ks,n)})),
  parts:sc.parts.map(pt=>({...pt,notes:pt.notes.map(x=>({...x,p:x.p+n}))}))})}
/* MIDI files often put several voices in one track (piano-style staves). When a song has
   fewer than four tracks, chord tracks are split into voices by pitch order. */
function chordWidth(pt){const g=new Map();for(const n of pt.notes){const t=Math.round(n.t*48);g.set(t,(g.get(t)||0)+1)}
 let chords=0;const cnt={};for(const v of g.values())if(v>1){chords++;cnt[v]=(cnt[v]||0)+1}
 if(!g.size||chords/g.size<.2)return 1;let best=2,bc=0;for(const k in cnt)if(cnt[k]>bc){bc=cnt[k];best=+k}return Math.min(4,best)}
function splitChords(pt,k){const groups=new Map();for(const n of pt.notes){const t=Math.round(n.t*48)/48;if(!groups.has(t))groups.set(t,[]);groups.get(t).push(n)}
 const vs=Array.from({length:k},()=>[]),last=Array(k).fill(null),busy=Array(k).fill(-1);
 for(const [t,ns] of [...groups].sort((a,b)=>a[0]-b[0])){ns.sort((a,b)=>b.p-a.p);
  if(ns.length>=k){ns.forEach((n,i)=>{const v=Math.min(i,k-1);vs[v].push(n);last[v]=n.p;busy[v]=Math.max(busy[v],n.t+n.d)})}
  else{const used=new Set();for(const n of ns){let best=0,bd=1e9;for(let v=0;v<k;v++){if(used.has(v))continue;const lp=last[v]??(76-v*9);const dd=Math.abs(lp-n.p);if(dd<bd){bd=dd;best=v}}
    used.add(best);vs[best].push(n);last[best]=n.p;busy[best]=Math.max(busy[best],n.t+n.d)}
   if(ns.length===1)for(let v=0;v<k;v++)if(!used.has(v)&&busy[v]<=t+1e-3){vs[v].push({...ns[0]});last[v]=ns[0].p;busy[v]=ns[0].t+ns[0].d}}}
 return vs}
const GENERIC=/^(smartmusic.*|\[?staff\s*\d*\]?|instrument\s*\d*|track\s*\d*|聲部\s*\d+|piano.*|voice\s*\d*)?$/i;
function nameParts(parts){const avg=p=>p.notes.reduce((a,n)=>a+n.p,0)/p.notes.length;
 const order=parts.map(p=>({p,a:avg(p)})).sort((x,y)=>y.a-x.a),n=order.length;let labels;
 if(n===1)labels=['主旋律'];else if(n===4)labels=['女高音 S','女低音 A','男高音 T','男低音 B'];
 else if(n===2)labels=['上聲部（女聲）','下聲部（男聲）'];
 else labels=order.map(o=>o.a>=65?'女高音 S':o.a>=58?'女低音 A':o.a>=51?'男高音 T':'男低音 B');
 const tot={},seen={};labels.forEach(l=>tot[l]=(tot[l]||0)+1);
 order.forEach((o,j)=>{let l=labels[j];if(tot[l]>1){seen[l]=(seen[l]||0)+1;l+=seen[l]}o.p.name=l});
 return order.map(o=>o.p)}
/* a track split by pitch keeps its own name, highest voice first: "Left Hand 上／下", "Organ 1／2／3". A track named
   only generically (Track 1, Piano…) stays unnamed so nameParts can call the voices S/A/T/B; before, a piano MIDI
   with one named track showed "Right Hand" followed by two voices with no name at all */
const splitName=(name,j,k)=>{const n=(name||'').trim();return !n||GENERIC.test(n)?'':`${n} ${k===2?['上','下'][j]:j+1}`};
/* a track named for its voice (Soprano, Sop., S…, as in C01 and C02) reads like the built-in hymns: 女高音 S … 男低音 B.
   Before, 101 said 女高音 S, C02 Soprano and C01 just S (2026-11-21 critique, item 4) */
const VOICE_RE=/^(soprano|sop\.?|s|alto|alt\.?|a|tenor|ten\.?|t|bass|bas\.?|b)\s*(\d*)$/i;
const VOICE_NAMES={s:'女高音 S',a:'女低音 A',t:'男高音 T',b:'男低音 B'};
const voiceName=n=>{const m=String(n||'').trim().match(VOICE_RE);return m?VOICE_NAMES[m[1][0].toLowerCase()]+m[2]:n};
/* a written piano accompaniment (isPianoPart) is one part, whatever the melody's track is called (2026-12-25, Vincent
   「伴奏音色不是鋼琴」): 705's tune sits in "[Staff 1]", so its piano was split by pitch into an alto and a bass, which the
   choir then sang. Only the other tracks are split and named */
function prepareScore(m){const orig=m.parts.filter(p=>!p.drum).length;const sounding=m.parts.filter(p=>p.notes.length),pno=new Set(sounding.filter((_,i)=>isPianoPart(sounding,i)));let parts=[],split=0;
 for(const pt of m.parts){if(pno.has(pt)){parts.push(pt);continue}const k=orig<4&&!pt.drum?chordWidth(pt):1;if(k>1){split++;const at=parts.length;splitChords(pt,k).forEach((notes,j)=>{notes.sort((a,b)=>a.t-b.t);parts.push({name:splitName(pt.name,j,k),notes,split:true,...(pt.gm!=null?{gm:pt.gm}:{})})});if(pt.cc11)parts.slice(at).forEach(q=>{q.cc11=pt.cc11})}else parts.push(pt)}
 parts=parts.filter(p=>p.notes.length);parts.forEach(p=>{p.name=voiceName(p.name)});
 const all=parts,voc=parts=all.filter(p=>!pno.has(p));
 {const vo=parts.filter(p=>!p.drum);if(vo.length===parts.length?parts.every(p=>GENERIC.test((p.name||'').trim())):vo.length&&vo.every(p=>GENERIC.test((p.name||'').trim())))parts=[...nameParts(vo),...parts.filter(p=>p.drum)]}
 parts=parts===voc?all:[...parts,...all.filter(p=>pno.has(p))];
 parts.forEach((p,i)=>{if(!(p.name||'').trim())p.name='聲部 '+(i+1)}); /* never a voice with no name in the mixer or the info tab */
 m.parts=parts;m.origTracks=orig;m.splitNote=split?`${split} 軌依音高拆成 ${parts.length} 個聲部`:(orig===1?'只有主旋律':'');return m}

/* ---------- storage (IndexedDB key/value, falls back to memory) ---------- */
/* set() says whether the write reached the device (2026-11-22): before, success, error and an aborted transaction (a full
   disk aborts it) all resolved the same, so the page said 已加入／已儲存 and the playlist was gone on reopening.
   failed holds the keys whose last write didn't land; a later good write of the same key clears it */
const DB={db:null,mem:{},failed:new Set(),
 /* playlists, edited lyrics and added songs live only here: ask the browser not to clear them under storage pressure
    (Safari may decline; nothing leaves the device either way) */
 async open(){try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}catch(e){}
  try{this.db=await Promise.race([new Promise((res,rej)=>{const r=indexedDB.open('hymnal',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}),new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),2000))])}catch(e){this.db=null}},
 get(k){if(!this.db)return Promise.resolve(this.mem[k]);return new Promise(res=>{try{const q=this.db.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(undefined)}catch(e){res(undefined)}})},
 set(k,v){this.mem[k]=v;if(!this.db)return Promise.resolve(false);return new Promise(res=>{let settled=false;
  const done=ok=>{if(settled)return;settled=true;if(ok)this.failed.delete(k);else this.failed.add(k);res(ok)};
  try{const tx=this.db.transaction('kv','readwrite');tx.objectStore('kv').put(v,k);tx.oncomplete=()=>done(true);tx.onerror=()=>done(false);tx.onabort=()=>done(false)}catch(e){done(false)}})}
};
/* sample packs kept on the device (2026-11-21): the browser's HTTP cache is small on an iPhone and often cleared, and the
   sets now add up to some 40 MB. One entry per set in the same IndexedDB (asked to persist), holding only the version
   the catalog names, so a new version replaces the old one. Not through DB.set: that also keeps a copy in memory.
   Samples are openly licensed recordings, nothing private. Any failure just means the network is used. */
const SAMPLE_CACHE={key:k=>'samples:'+k,
 get(inst,ver){if(!ver||!DB.db)return Promise.resolve(null);return new Promise(res=>{try{const q=DB.db.transaction('kv').objectStore('kv').get(SAMPLE_CACHE.key(inst));
  q.onsuccess=()=>{const v=q.result;res(v&&v.v===ver&&v.buf instanceof ArrayBuffer?v.buf:null)};q.onerror=()=>res(null)}catch(e){res(null)}})},
 put(inst,ver,buf){if(!ver||!DB.db)return;try{DB.db.transaction('kv','readwrite').objectStore('kv').put({v:ver,buf},SAMPLE_CACHE.key(inst))}catch(e){}},
 /* a set loaded key by key (choir-player, HymnalAPI.sampleKey): one entry per key (the version is part of its name), so a
    song only adds the keys it needs. A whole pack kept earlier still serves */
 keyOf:(inst,ver,k)=>'sample:'+inst+'@'+ver+':'+k,
 async some(inst,ver,ks){const out={},pack=await this.get(inst,ver);if(pack)try{const f=window.HymnalSampleTune.unpackSampleSet(pack);for(const k of ks)if(f[k])out[k]=f[k]}catch(e){this.drop(inst)}
  const left=ks.filter(k=>!out[k]);if(!left.length||!ver||!DB.db)return out;
  return new Promise(res=>{try{const t=DB.db.transaction('kv'),o=t.objectStore('kv');for(const k of left){const q=o.get(this.keyOf(inst,ver,k));q.onsuccess=()=>{const v=q.result;if(v&&v.buf instanceof ArrayBuffer)out[k]=v.buf}}
   t.oncomplete=t.onerror=t.onabort=()=>res(out)}catch(e){res(out)}})},
 /* the keys of a set this device does not hold yet (P.keepRest). Those of an older version of the set are thrown away here */
 lacks(inst,ver,ks){if(!DB.db)return Promise.resolve([]);return new Promise(res=>{try{const t=DB.db.transaction('kv','readwrite'),o=t.objectStore('kv'),q=o.getAllKeys(),p=o.get(this.key(inst)),now=this.keyOf(inst,ver,''),any='sample:'+inst+'@';let left=[];
   p.onsuccess=()=>{const pack=p.result&&p.result.v===ver,have=new Set(q.result);for(const n of have)if(typeof n==='string'&&n.startsWith(any)&&!n.startsWith(now))o.delete(n);left=pack?[]:ks.filter(k=>!have.has(now+k))};
   t.oncomplete=()=>res(left);t.onerror=t.onabort=()=>res([])}catch(e){res([])}})},
 putKey(inst,ver,k,buf){if(!ver||!DB.db)return;try{DB.db.transaction('kv','readwrite').objectStore('kv').put({buf},SAMPLE_CACHE.keyOf(inst,ver,k))}catch(e){}},
 drop(inst){if(!DB.db)return;try{DB.db.transaction('kv','readwrite').objectStore('kv').delete(SAMPLE_CACHE.key(inst))}catch(e){}}};
/* how loud every key of a set is recorded (measureSample's rms), needed to tune any one of them. choir-player's catalog has
   the table (HYMNAL_SAMPLES_LEVEL, made by its tools/sound_check/levels.mjs); without one the first load of a set measures
   all its keys, and later loads in this visit reuse that. A silent key, or one that would not decode, is never picked */
const LEVELS={rev:0,got:{},quiet:()=>(window.HymnalSampleTune||{}).SILENT_RMS??0,
 get(inst,ver){const g=this.got[inst];if(g&&g.v===ver)return g.rms;const t=(window.HYMNAL_SAMPLES_LEVEL||{})[inst];if(!t||t.v!==ver)return null;this.got[inst]={v:ver,rms:{...t.rms}};return this.got[inst].rms},
 put(inst,ver,rms){this.got[inst]={v:ver,rms};if(Object.values(rms).some(x=>!(x>this.quiet())))this.rev++},
 bad(inst,ver,k){const r=this.get(inst,ver);if(r){r[k]=0;this.rev++}},
 loud(inst,ks){const r=this.get(inst,verOf(inst));return r?ks.filter(k=>r[k]===undefined||r[k]>this.quiet()):ks}};
const verOf=inst=>(window.HYMNAL_SAMPLES_VERSION||{})[inst]||'',byKey=(inst,ver)=>!!(ver&&window.HymnalAPI&&(window.HymnalAPI.sampleKey||window.HymnalAPI.sampleKeys)&&LEVELS.get(inst,ver));
/* one set's pack: kept on the device, else downloaded (and kept). A download already under way is joined, not repeated:
   the song page fetches ahead (P.prefetch) and play() may ask for the same set before it lands (2026-12-20, backlog #47).
   get(…,true) skips the device copy (it did not unpack). Resolves {buf,net}; a failed download rejects */
const PACKS={busy:{},have:new Set(),key:(inst,ver)=>inst+'@'+ver,
 get(inst,ver,net=false){const k=this.key(inst,ver);if(this.busy[k])return this.busy[k];
  /* cleared inside, before the caller hears back: a caller that retries at once (a kept copy that did not unpack,
     a failed download) must start a new one, not get the settled one again */
  const p=this.busy[k]=(async()=>{try{let r=null;if(!net){const kept=await SAMPLE_CACHE.get(inst,ver);if(kept)r={buf:kept,net:false}}
   if(!r){const buf=await HymnalAPI.sampleSet(inst,ver);SAMPLE_CACHE.put(inst,ver,buf);r={buf,net:true}}this.have.add(k);return r}
   finally{if(this.busy[k]===p)delete this.busy[k]}})();
  return p},
 /* some keys of a set, {key:buffer}: from the device, else downloaded, each on its own (HymnalAPI.sampleKey; 2026-12-24,
    播放器優化策略 item 11) or all in one request (sampleKeys, 2026-12-26: a request per key would hit the server's rate limit).
    Every caller gets its own copy, since decoding empties a buffer. prog(0..1): how much of it is here */
 async keys(inst,ver,ks,net=false,prog=()=>{}){const out=net?{}:await SAMPLE_CACHE.some(inst,ver,ks),left=ks.filter(k=>!out[k]);
  if(left.length)SAMPLE_CACHE.drop(inst);/* a whole pack kept here would have had them: it is of an older version */
  const kid=k=>this.key(inst,ver)+':'+k,api=window.HymnalAPI,ask=api.sampleKeys?left.filter(k=>!this.busy[kid(k)]):[],base=ks.length-left.length;let n=base;prog(n/ks.length);
  const all=ask.length?api.sampleKeys(inst,ask,ver,f=>prog((base+ask.length*f)/ks.length)).then(b=>window.HymnalSampleTune.unpackSampleSet(b)):null;
  await Promise.all(left.map(async k=>{const id=kid(k),p=this.busy[id]||(this.busy[id]=(async()=>{try{const b=api.sampleKeys?(await all)[k]:await api.sampleKey(inst,k,ver);if(!b)throw new Error('取樣少了 '+k);SAMPLE_CACHE.putKey(inst,ver,k,b);return b}finally{delete this.busy[id]}})());
   out[k]=(await p).slice(0);n++;if(!all||n===ks.length)prog(n/ks.length)}));
  for(const k of ks)this.have.add(this.key(inst,ver)+':'+k);return out}};
/* decoding a few recordings at a time: each is a megabyte or two until its tail is cut (cutSample) */
const DECODE={max:4,n:0,q:[],async run(f){if(this.n>=this.max)await new Promise(r=>this.q.push(r));this.n++;try{return await f()}finally{this.n--;const r=this.q.shift();if(r)r()}}};
/* which recordings a song plays, and how much of each (P.sampleNeed, 2026-12-24, 播放器優化策略 items 11 and 12).
   slow: worked out for half speed (or a quarter below that), so slowing down to practise loads nothing more; fast: which
   notes can join into a run (MELISMA) at this speed; min, pad: seconds always kept from the onset, and to spare */
const NEED={on:true,slow:[.5,.25],fast:[1.05,1.5,2.5],min:1.3,pad:.1};
/* fetching ahead on the song page (2026-12-20, backlog #47): before, nothing came down until play, so the first play of
   an instrument waited for its whole pack (choir on a song with sung vowels: 9.6 MB). Only the sets that hold up the
   start, only after the page has stayed open a moment, one set at a time, only on a device that has played music before
   (S.settings.played: someone who only shows the words is not made to download, choir with sung vowels is some 18 MB),
   and only where the device keeps them (IndexedDB open) and the browser is not asked to save data: a download that
   cannot be kept would be paid again */
const PREFETCH={delay:1200};
/* the rest of a song's sets (P.keepRest, 2026-12-26): playing waits only for the recordings the song uses; the others follow
   once it plays, `delay` ms in, so that a song never opened before still plays on these instruments without a network */
const KEEP={delay:3000};

/* ---------- state ---------- */
function defaultLang(){const l=(navigator.language||'zh-TW').toLowerCase();
 if(/^zh-(cn|sg|hans)/.test(l))return 'chs';if(/^zh-(hk|mo)/.test(l))return 'yue';if(l.startsWith('zh'))return 'cht';return 'eng'}
const S={stack:[{name:'songs'}],tab:'songs',query:'',lang:defaultLang(),fontSize:21,songTab:'lyrics',editingLyric:false,plEdit:false,
 playlists:[],edits:{},userSongs:[],settings:{inst:'piano_lite',soft:false,expr:true,color:true,nums:false,mine:'',zoom:1,tempo:1,interp:'',countIn:0,countLoop:false,loopRamp:false,bg:false,bpm:{},tr:{},repeat:false},draft:null};
/* every save reports a write that didn't land: a toast right after the action (it replaces 已加入／已儲存) and a notice
   that stays under the header until that data is written. With no database at all the notice is already up from boot */
const STORE_MSG={open:'這次的修改不會保存：這個瀏覽器沒有讓詩歌本使用儲存空間（例如私密瀏覽），之前存的歌單也讀不到。關掉頁面前，請到「說明」匯出備份。',
 write:'剛才的修改沒有存進這台裝置，可能是儲存空間已滿。關掉頁面前，請到「說明」匯出備份。',toast:'沒有存進這台裝置，請到「說明」匯出備份'};
function storeWarn(){const el=$('#storeWarn');if(!el)return;const m=!DB.db?STORE_MSG.open:DB.failed.size?STORE_MSG.write:'';el.textContent=m;el.hidden=!m}
const stored=p=>p.then(ok=>{if(!ok&&DB.db)toast(STORE_MSG.toast);storeWarn();return ok});
const save={pl:()=>stored(DB.set('playlists',keepLocal.pl())),ed:()=>stored(DB.set('edits',keepLocal.ed())),us:()=>stored(DB.set('userSongs',S.userSongs)),st:()=>{const{tr,...keep}=S.settings;return stored(DB.set('settings',{...keep,lang:S.lang,fontSize:S.fontSize}))}};
/* transpose is never saved: it holds for this visit (per song, so moving one hymn doesn't move the next), and
   reopening the hymnal starts every song in its original key again */
const LOCAL=[],isLocal=id=>/^local-/.test(String(id)),
 keepLocal={pl:()=>S.playlists.map(p=>({...p,songs:p.songs.filter(x=>typeof x!=='string'||!isLocal(x))})),ed:()=>Object.fromEntries(Object.entries(S.edits).filter(([k])=>!isLocal(k)))};
const allSongs=()=>[...BASE,...S.userSongs,...LOCAL];
function openLocal(o){const file=String(o&&o.file||'').slice(0,200),
 s={id:'local-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),no:'',title:{eng:String(o.title||file||'本機樂譜').slice(0,200)},lyrics:{},videos:[],sheets:[],
  midi:o.midi,meter:o.meter||'',key:o.key||'',credit:'本機檔案 '+file+'；只在這次開啟，沒有上傳也沒有存起來',words:'',music:'',builtin:true,local:true,file,gm:!!o.gm};
 if(!getScore(s))throw new Error(s.midiError||'這個檔案裡沒有可以播放的音符');
 const i=LOCAL.findIndex(x=>x.file===file);if(i>=0){if(P.song===LOCAL[i])P.stop();LOCAL.splice(i,1)}
 LOCAL.push(s);S.tab='songs';S.stack=[{name:'songs'},{name:'song',id:s.id}];S.songTab='score';S.editingLyric=false;pushNav();render(true);
 return getScore(s).parts.map(p=>p.name)}
const getSong=id=>allSongs().find(s=>s.id===id);
function titleOf(s){if(!s)return '';const t=s.title||{};const order=S.lang==='chs'?['chs','cht','eng']:S.lang==='eng'?['eng','cht','chs']:['cht','chs','eng'];/* 有些詩歌只有粵語或台語歌名 */
 for(const k of [...order,'yue','tw'])if(t[k])return t[k];return '（未命名）'}
function lyricOf(s,l){const e=S.edits[s.id];if(e&&e[l]!=null)return e[l];return (s.lyrics&&s.lyrics[l])||''}
function langsWith(s){return LANGS.map(x=>x[0]).filter(l=>lyricOf(s,l).trim())}
/* 按曲載入（2026-12-26，Vincent「讓 MIDI 按曲載入」）：目錄只說這首有沒有音樂（has_music），不帶 MIDI，打開才快。
   點開或要播哪一首，就先取那一首；頁面能用之後在背景把全部的一次取回來（fill），沒有網路時每一首才都能播。
   目錄裡直接帶 midi 的（彌賽亞播放器、本機樂譜）不經過這裡 */
const waitsMusic=s=>!!(s&&s.has_music&&!s.midi&&!s.score&&!s.midiError),hasMusic=s=>hasScore(s)||waitsMusic(s);
const MUSIC={one:{},all:null,LOST:'音樂讀取失敗，請確認網路連線後再按一次',
 put(s,d){if(waitsMusic(s)&&d&&typeof d.midi==='string'){s.midi=d.midi;if(d.sung)s.sung=d.sung;delete s.musicLost;musicCame(s)}},
 /* 回傳 Promise<這首現在能不能播>；單首取不到（沒有網路）就用全部的那一份 */
 need(s){if(!waitsMusic(s))return Promise.resolve(!!s&&hasScore(s));
  return this.one[s.id]||(this.one[s.id]=HymnalAPI.music(s.no).then(d=>this.put(s,d)).catch(()=>this.fill()).then(()=>{delete this.one[s.id];if(waitsMusic(s)){s.musicLost=true;musicCame(s)}return hasScore(s)}))},
 fill(){if(!BASE.some(waitsMusic))return Promise.resolve();
  return this.all||(this.all=HymnalAPI.allMusic().then(m=>{for(const s of BASE)this.put(s,m[s.no])}).catch(()=>{}).then(()=>{this.all=null}))}};
const hasScore=s=>!!(s.midi||(s.score&&s.score.parts&&s.score.parts.some(p=>p.notes.length)));
const imgsOf=s=>[...(s.images||[]),...(s.sheets||[])];
const hasImgs=s=>imgsOf(s).length>0;
const videosOf=s=>[...(s.videos||[]),...(s.video?[{url:s.video,title:''}]:[])];

/* ---------- time map / flatten、表情：在 expression.js（2026-12-19 拆出，見那支的檔頭） ---------- */

/* ---------- synthesizer + player ---------- */
/* 從頭播放時第一個音前留多少（秒，樂譜時間）。214 首裡 155 首以弱起開頭、前面是休止，4 首開頭有整小節空白
   （906 有 15 拍），按下播放要先安靜一段（101 約 3 秒）。留一點是給起音與人味的提前量（HUMAN.jitter）（2026-12-20，backlog #46） */
const LEAD_IN={keep:.3};
/* the AudioContext (2026-12-23, 播放器優化策略 item 10): 'playback' asks for a bigger output buffer, so a busy phone is less
   likely to crackle (this player never needs an instant response), and 44.1 kHz is the rate of the recordings, so decoding
   does not resample them and the decoded buffers take 8% less memory than at 48 kHz. A browser that refuses the options
   gets a plain context, for the rest of the page: the room recording is cached and must fit the next context's rate */
const CTX_OPTS={latencyHint:'playback',sampleRate:44100};let ctxPlain=false;
/* 開麥克風時（P.micRate，record.js）改用麥克風自己的取樣率（0：裝置的）：iPhone 的麥克風多半是 48 kHz，接到 44.1 kHz 的 context 要靠瀏覽器換算，
   換壞了音高會偏或聽不清楚（48 當成 44.1 就低一個半音又半），Firefox 根本不給接（2026-12-24） */
function newCtx(AC,rate){if(rate!=null)try{return new AC(rate?{...CTX_OPTS,sampleRate:rate}:{latencyHint:CTX_OPTS.latencyHint})}catch(e){}
 if(!ctxPlain)try{return new AC(CTX_OPTS)}catch(e){ctxPlain=true}return new AC()}
/* the parts of a finished note are used for the next one (2026-12-29, Vincent「C08 iphone播放 有鞭炮聲 記憶體問題」). A note takes
   two to six gains, filters and panners, and they used to be thrown away with it. Safari does not see how much memory they
   hold, so it leaves them lying for minutes: about 5 KB a gain and 10 KB a filter, some 200 MB over one playing of C08, on
   top of its recordings. Now oneNote(f) notes down every part f() makes; when the last of its recordings has stopped they are
   taken apart and kept for the next note, so there are only ever as many as sound at once.
   Parts made outside a note (the mix, the clicks) are not touched. Only the live context: a file is made in one go.
   A part rests `rest` s and is set back to how a new one is only when it is taken again: the end of a recording is told while
   that last moment is still being played, and a gain set back to 1 right then let it through at full level, a click */
const PARTS={on:true,rest:.1,Gain:n=>[[n.gain,1]],BiquadFilter:n=>{n.type='lowpass';return[[n.frequency,350],[n.detune,0],[n.Q,1],[n.gain,0]]},StereoPanner:n=>[[n.pan,0]]};
function reuseParts(c){if(!PARTS.on)return c;let own=null;
 const free={},again=(k,n)=>{for(const[q,v]of PARTS[k](n)){q.cancelScheduledValues(0);q.value=v}return n};
 for(const k of ['Gain','BiquadFilter','StereoPanner'])if(c['create'+k]){const make=c['create'+k].bind(c),l=free[k]=[];
  c['create'+k]=()=>{if(!own)return make();const n=l.length&&l[0].at<c.currentTime-PARTS.rest?again(k,l.shift().n):make();own.parts.push([k,n]);return n}}
 for(const k of ['BufferSource','Oscillator']){const make=c['create'+k].bind(c);c['create'+k]=()=>{const s=make();if(own)own.srcs.push(s);return s}}
 const put=o=>{for(const s of o.srcs)s.disconnect();for(const[k,n]of o.parts){n.disconnect();free[k].push({n,at:c.currentTime})}};
 /* a note inside a note (the second vowel of a turn) plays into the first one's parts: both are given back together */
 c.oneNote=f=>{const o=own={parts:[],srcs:[]};c.inNote=true;try{return f()}finally{own=null;c.inNote=false;let left=o.srcs.length;for(const s of o.srcs)s.addEventListener('ended',()=>{if(!--left)put(o)})}};
 return c}
/* count-in clicks by beat level (weak, medium, strong): [Hz, gain]; dry, through the master so 總音量 applies */
/* 逐輪加速 (2026-12-24, backlog #46, item 18 of the MIDI player plan): a practice loop starts at `from` of the song's
   chosen tempo and each round is `step` faster, up to the chosen tempo; then it stays there */
const RAMP={from:.7,step:.05};
const CLICK={tone:[[1100,.22],[1320,.3],[1760,.42]],dec:.055};
/* 給音: the chord, a breath, then my part's first note (s) */
const PITCH={at:.1,chord:2.2,gap:.35,mine:2,v:.5};
const P={ctx:null,master:null,roomIRs:{},sampleFail:{},gains:[],song:null,fl:null,idx:0,playing:false,startSec:0,t0:0,pos:0,micRate:null,
 queue:{ids:[],i:0,name:''},enabled:[],vol:[],pinst:[],mixes:{},samples:{},sampleTune:{},sampleKeys:{},samplesLoading:{},loads:{},kept:new Set(),timer:null,voices:new Set(),wake:null,
 ensure(){
  /* iOS 每次進背景都會中斷 context；中斷多次後 resume() 可能失敗或「running 卻沒聲音」——
     沒在跑的舊 context 直接換新的（在這次點擊裡建，iOS 允許） */
  if(this.ctx&&this.ctx.state!=='running')this.dropCtx();
  if(!this.ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC){toast('這個瀏覽器無法播放音樂，請改用新版 Safari 或 Chrome');return false}
   try{if(navigator.audioSession&&this.micRate==null)navigator.audioSession.type='playback'}catch(e){}
   this.ctx=reuseParts(newCtx(AC,this.micRate));for(const[k,b]of Object.entries(this.roomIRs))if(b.sampleRate!==this.ctx.sampleRate)delete this.roomIRs[k];this.buses(this.ctx,this.dynamics(this.ctx));if(!this.roomIRs[roomKey()])this.loadRoom()}
  /* iOS (and some in-app browsers) start the context "suspended" or leave it "interrupted" after a call or
     the screen locking: resume it inside the user's tap */
  if(this.ctx.state!=='running')try{this.ctx.resume().catch(()=>{})}catch(e){}
  this.keepAlive(true);return true},
 /* the output chain on context c, in two halves (2026-12-23: also built on an OfflineAudioContext, audio-file.js).
    dynamics: compressor → level → limiter → rounded peaks → the speakers; returns where the mix goes in. It reacts to the level of
    everything together, so a file is put through it once, after its stretches are added up */
 dynamics(c){const comp=c.createDynamicsCompressor();for(const k of ['threshold','ratio','knee','attack','release'])comp[k].value=COMP[k];
  const lim=c.createDynamicsCompressor();lim.threshold.value=LIMIT.threshold;lim.knee.value=LIMIT.knee;lim.ratio.value=LIMIT.ratio;lim.attack.value=LIMIT.attack;lim.release.value=LIMIT.release;
  const fit=c.createGain(),round=c.createWaveShaper();fit.gain.value=1/ROUND.max;round.curve=roundCurve();
  this.room=c.createGain();this.setLevel();comp.connect(this.room).connect(lim).connect(fit).connect(round).connect(c.destination);return comp},
 /* buses: what the parts play into (master, room sound, piano resonance), summed into node `into`. All of it is linear */
 buses(c,into){this.master=c.createGain();this.master.gain.value=S.settings.volume??.85;this.master.connect(into);this.into=into;
  const cv=c.createConvolver(),wl=c.createBiquadFilter(),wet=c.createGain(),send=c.createGain();cv.buffer=this.roomIRs[roomKey()]||impulse(c,REVERB.sec,REVERB.decay);
  wl.type='lowpass';wl.frequency.value=REVERB.lpf;wet.gain.value=reverbWet(S.settings.reverb);send.gain.value=this.master.gain.value;send.connect(cv);cv.connect(wl);wl.connect(wet);wet.connect(into);this.send=send;this.wet=wet;this.cv=cv;this.wl=wl;
  const rs=c.createConvolver(),rl=c.createBiquadFilter();rs.buffer=impulse(c,PEDAL_RES.sec,PEDAL_RES.decay);rl.type='lowpass';rl.frequency.value=PEDAL_RES.lpf;rs.connect(rl);rl.connect(this.master);this.res=rs},
 /* 關掉並丟棄 context（2026-11-18 iPhone：切出去幾次後就沒聲音）。解碼好的音色是 AudioBuffer，
    不綁 context，留著給新的 context 用，不必重新下載 */
 dropCtx(){if(!this.ctx)return;this.stopVoices();this.gains.forEach(unwire);this.gains=[];
  const c=this.ctx;this.ctx=null;this.master=null;this.wet=null;this.cv=null;this.wl=null;this.send=null;this.res=null;try{const p=c.close();if(p&&p.catch)p.catch(()=>{})}catch(e){}},
 /* the real room: fetched and decoded once (an AudioBuffer outlives its context), then swapped in for the generated
    tail. A ConvolverNode's buffer can be set only once in some browsers, so a new convolver takes the old one's place */
 loadRoom(){const k=roomKey(),have=this.roomIRs[k];if(have||!this.ctx)return Promise.resolve(have||null);
  const L=this.roomLoading||(this.roomLoading={});
  if(!L[k]){const c=this.ctx;L[k]=(async()=>{try{const r=await fetch(roomUrl(k));if(!r.ok)return null;const ab=await r.arrayBuffer();
   const b=await new Promise((res,rej)=>c.decodeAudioData(ab,res,rej));if(this.ctx&&this.ctx.sampleRate!==b.sampleRate)return null;this.roomIRs[k]=b;if(roomKey()===k)this.useRoom(b);return b}catch(e){return null}})().finally(()=>{delete L[k]})}
  return L[k]},
 /* the room chosen in the settings: swap in its recording (fetching it the first time); the other one stays cached */
 setRoom(){if(!this.ctx)return;if(this.wet)this.wet.gain.setTargetAtTime(reverbWet(S.settings.reverb),this.ctx.currentTime,.02);const b=this.roomIRs[roomKey()];if(b)this.useRoom(b);else this.loadRoom()},
 useRoom(b){if(!this.ctx||!this.cv||!this.wl||!this.send||this.cv.buffer===b)return;const cv=this.ctx.createConvolver();cv.buffer=b;this.send.connect(cv);cv.connect(this.wl);
  try{this.send.disconnect(this.cv)}catch(e){}this.cv=cv},
 /* iPhone's ring/silent switch mutes Web Audio unless a media element is playing: a looping silent clip
    puts the page in "playback" mode so the music is heard with the switch on silent (also helps lock-screen controls) */
 keepAlive(on){try{
  if(!this.silentEl){const n=2000,b=new ArrayBuffer(44+n*2),v=new DataView(b),w=(o,t)=>{for(let i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i))};
   w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
   v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
   const a=document.createElement('audio');a.src=URL.createObjectURL(new Blob([b],{type:'audio/wav'}));a.loop=true;a.setAttribute('playsinline','');a.preload='auto';this.silentEl=a}
  if(on){const p=this.silentEl.play();if(p&&p.catch)p.catch(()=>{})}else this.silentEl.pause()}catch(e){}},
 /* 給音 plays every voice at its normal level, whatever the mix: a singer who muted their own part still needs its note */
 /* back：這次使用中選的伴奏切換（換歌沿用、不存檔）；自己動了聲部開關就清掉。
    oneSide（weighMine 裡算）：正照這個選擇播，關著的那一邊完全靜音，不照「小聲」 */
 back:'',
 setBack(k){const b=backSplit(getScore(this.song).parts);if(!b)return;this.back=k;this.enabled=backOn(b,k);this.applyGains()},
 pickParts(on){this.back='';this.enabled=on;this.applyGains()},
 backNow(){const sc=this.song&&hasScore(this.song)?getScore(this.song):null,b=sc&&backSplit(sc.parts),k=b?backIs(b,this.enabled):'';return k==='all'||k===this.back||!S.settings.soft?k:''},
 gainFor(i){return this.pitching?1:(this.enabled[i]?1:(S.settings.soft&&!this.oneSide?.16:0))*(this.vol[i]??1)*(this.mineW?this.mineW[i]:i===this.mel?Math.pow(10,MELODY_DB/20):1)*(this.backBass(i)?Math.pow(10,BACKING_BASS_DB/20):1)},
 backBass(i){return i===this.ibass&&!(this.pinst||[])[i]&&!!CHOIR[instKey(allInstOf(this.song))]&&voiceBacking()==='strings'&&this.defaultInst(i)==='strings'},
 weighMine(){this.oneSide=!!this.back&&this.backNow()===this.back;this.mineW=this.fl?mineWeights(getScore(this.song).parts.map(p=>p.name),this.enabled,S.settings.mine):null},
 /* the instrument a part plays: its own choice, else the all-parts setting; an ensemble there gives each part its own
    instrument by pitch (cached per song) */
 defaultInst(i){const gs=gmUses(this.song)&&getScore(this.song),gp=gs&&gs.parts[i],gk=gp&&(gmSing(gp)&&gmChoir()||gmInst(gp.gm));if(gk)return gk;const g=allInstOf(this.song),e=ensOf(g);if(this.isPiano(i)&&!(this.song&&this.song.gm))return backingOf(getScore(this.song).parts[i])[1]||(!e&&/^piano/.test(instKey(g))?instKey(g):SONG_INST[this.song.id]?.piano||'piano_lite');if(!e){if(typeof g==='string'&&g.startsWith(ENS))return'piano_lite';const k=instKey(g)||'piano_lite';
   if(CHOIR[k]){const sc=this.song&&hasScore(this.song)?getScore(this.song):null,pt=sc&&sc.parts[i];if(pt&&INSTR_PART.test(pt.name||''))return voiceBacking()}return k}const c=this.ensCache;
  if(!c||c.key!==g||c.song!==this.song){const sc=this.song&&hasScore(this.song)?getScore(this.song):null;this.ensCache={key:g,song:this.song,insts:sc?this.seatEnsemble(sc.parts,e.insts):[]}}
  return this.ensCache.insts[i]||e.insts[0]},
 /* the ensemble's instruments go to the parts that are not the piano accompaniment */
 seatEnsemble(parts,insts){const v=parts.filter((_,i)=>!isPianoPart(parts,i)),x=ensembleInsts(v,insts);return parts.map(p=>x[v.indexOf(p)]||'')},
 /* (defaultInst leaves out a song with .gm, choir-player's own-file songs: there every part follows the chosen instrument) */
 isPiano(i){const sc=this.song&&hasScore(this.song)?getScore(this.song):null;return!!sc&&isPianoPart(sc.parts,i)},
 partInst(i){const sc=this.song&&this.song.gm&&getScore(this.song);if(sc&&sc.parts[i]&&sc.parts[i].drum)return'drums';return this.pinst[i]?instKey(this.pinst[i]):this.defaultInst(i)},
 /* the choir section that sings part i's note p (see CHOIR) */
 choirSec(c,i,p){const sc=getScore(this.song),parts=sc&&sc.parts||[];if(this.choirFor!==sc){this.choirFor=sc;this.choirRk=choirRanks(parts);if(this.song&&this.song.gm)this.choirRk=this.choirRk.map((r,j)=>gmSing(parts[j])||r)}
  let r=CHOIR_ORDER.indexOf(this.choirRk[i]||'s');if(r<0)r=0;
  for(let k=0;k<CHOIR_ORDER.length-1;k++){const sp=choirSpan(CHOIR[c][CHOIR_ORDER[r]]);if(!sp)break;
   if(p>sp[1]+CHOIR_REACH&&r>0)r--;else if(p<sp[0]-CHOIR_REACH&&r<CHOIR_ORDER.length-1)r++;else break}
  return CHOIR[c][CHOIR_ORDER[r]]},
 /* what a note plays on for the unison check: the instrument, or for a choir the section (two sections are two recordings) */
 uniKey(i,p,vw){const b=baseOf(this.partInst(i));return isChoir(b)?this.sungSec(b,i,p,vw):b},
 /* the set a choir note sings on: its section, on its vowel when that set is loaded (only `choir` follows the words;
    `oo` sings oo throughout) */
 sungSec(c,i,p,vw){const sec=this.choirSec(c,i,p);if(c!=='choir')return sec;const k=vowelSet(sec,vw),ks=this.sampleKeys[k];
  if(!this.samples[k]||!ks||!ks.length)return sec;const q=foldInto(p,choirSpan(k));return q>=ks[0]-1&&q<=ks[ks.length-1]+1?k:sec},
 /* the pitch range each vowel set sings in this song, as {set:[lo,hi]}. Vowel sets decode only those keys
    (2026-12-15 measure, Messiah chorus 17 at 48 kHz: all twelve vowel sets in full took 625 MB against 267 MB on ah
    alone, past what an iPhone keeps in a tab). A set another instrument plays in full (oo) is not limited */
 vowelNeed(){const fl=this.fl;if(!fl||!fl.vowels||!fl.vowels.length)return{};const tr=trFor(this.song),sig=this.enabled.map((_,i)=>this.partInst(i)).join()+'|'+tr;
  if(this.vNeed&&this.vNeed.fl===fl&&this.vNeed.sig===sig)return this.vNeed.r;const r={};
  for(const n of fl.notes){const vs=[n.vw,...(n.v2||[])];for(const vw of vs){if(!vw||vw==='ah')continue;const b=baseOf(this.partInst(n.part));if(b!=='choir'||!isChoir(b))continue;
   const p=n.p+tr,sec=this.choirSec(b,n.part,p),k=vowelSet(sec,vw);if(k===sec||!SAMPLE_SETS[k])continue;const q=foldInto(p,choirSpan(k)),x=r[k]||(r[k]=[q,q]);
   if(q<x[0])x[0]=q;if(q>x[1])x[1]=q}}
  this.vNeed={fl,sig,r};return r},
 /* keys to decode of a set: all of them, or for a vowel set nobody plays in full only those this song sings */
 /* a vowel set decoded for another song whose keys don't reach this one's notes: decode it again */
 /* or any set that lacks a key this song plays, or enough of it (sampleNeed) */
 missingKeys(k){const kk=this.keysToLoad(k),lk=this.sampleKeys[k];if(kk&&kk.length&&lk&&lk.length&&(kk[0]<lk[0]||kk[kk.length-1]>lk[lk.length-1]))return true;
  const n=this.needOf(k),t=this.sampleTune[k]||{},b=this.samples[k]||{};return!!n&&Object.keys(n).some(x=>!b[x]||(t[x]?.len??Infinity)<n[x])},
 /* the keys a note may pick in a set (its recorded ones; of a vowel set, the range this song sings) */
 keysOf(set){return LEVELS.loud(set,this.keysToLoad(set)||vowelKeys(set))},
 needOf(set){if(set==='drums')return null;const r=this.sampleNeed();return r&&set!=='jazzkit'?r[set]||{}:null},
 /* what this song plays, as {set:{key:seconds}}: every key a note can land on (its layers, the second desk's neighbour,
    the bass double, key-up noise, both vowels of a turn, a run's groups) and the longest it can be heard, in seconds of
    the recording after the voice is open. Follows voice, sampleVoice, melisma, releaseVoice and unisonOf: where
    they depend on chance or on where playing starts, the longest case counts. All parts count, muted or not, so the mix
    never loads anything. A key this misses is still played, on the nearest one loaded (keyIn).
    null = no song: whole sets */
 sampleNeed(){const fl=this.fl;if(!NEED.on||!fl||!fl.notes||!this.song)return null;const rp=this.tempo==null&&this.ramped(),tp=rp?rateFor(this.song):this.tempo??S.settings.tempo,sl=rp?tp*RAMP.from:tp,lo=NEED.slow.find(x=>x<=sl)||sl,hi=NEED.fast.find(x=>x>=tp)||Infinity,
   tr=trFor(this.song),insts=this.enabled.map((_,i)=>this.partInst(i)),ask=this.pitchAsk||null,sig=[...insts,tr,lo,hi,!!this.alignOn,LEVELS.rev].join('|'),C=this.need;
  if(C&&C.fl===fl&&C.sig===sig&&C.ask===ask)return C.r;
  const r={},ns=fl.notes,K={},keys=x=>K[x]||(K[x]=this.keysOf(x)),have=new Set(insts.flatMap(setsFor)),at=w=>Math.max(24,Math.min(108,w)),
   add=(x,k,len)=>{const q=r[x]||(r[x]={});if(!(q[k]>=len))q[k]=len},
   hit=(x,p,len,desk)=>{const ks=keys(x);if(!ks.length)return;const w=at(p),k=nearKey(x,ks,w),o=desk?deskKey(ks,w,k):k;for(const q of new Set([k,o]))add(x,q,len*Math.pow(2,(p-q)/12)*1.01)},
   /* the first layer always (a note plays on it until the others are loaded), the others for the notes loud or soft enough */
   lays=(inst,g,gl,desk)=>{const L=LAYERS[inst],o=new Set([inst]);if(L){if(XFADE[inst]&&xfadeOf(inst,Math.max(g,gl))>0)o.add(L[L.length-1][0]);
    /* the second player of a strings desk picks its layer by strength even where the first one crossfades (the choir's
       second group crossfades with the main one) */
    if(!XFADE[inst]||desk){const l=L.find(([,top])=>g<top)[0];o.add(l);if(ALT[l])o.add(ALT[l])}}
    return[...o].filter(x=>SAMPLE_SETS[x]&&(x===inst||have.has(x)))},
   play=(inst,p,g,gl,held,rel,desk)=>{if(!SAMPLE_SETS[inst])return;const q=foldInto(p,keys(inst)),len=held+Math.max(.8,5*Math.max(rel,(SAMPLE_ENV[inst]||{}).rel||.1));for(const x of lays(inst,g,gl,desk))hit(x,q,len,desk)},
   sung=(b,i,p,vw)=>{const sec=this.choirSec(b,i,p);if(b!=='choir')return sec;const k=vowelSet(sec,vw),ks=SAMPLE_SETS[k]?keys(k):[],q=ks.length?foldInto(p,choirSpan(k)):0;return ks.length&&q>=ks[0]-1&&q<=ks[ks.length-1]+1?k:sec};
  /* two parts in unison play as one note, the longer and the louder of them (unisonOf) */
  const end=ns.map(n=>n.e),top=ns.map(n=>(n.g??velGain(n.v??.8))*Math.max(1,n.bu||0));
  for(let i=0;i<ns.length;i++)for(let j=i+1;j<ns.length&&ns[j].s-ns[i].s<=UNISON.gap;j++)if(ns[j].p===ns[i].p){end[i]=end[j]=Math.max(end[i],end[j]);top[i]=top[j]=Math.max(top[i],top[j])}
  /* runs: which note a run through this one can have started on, at the earliest, and in which sections' voices */
  const idx=new Map(ns.map((n,i)=>[n,i])),run=ns.map(()=>null),link=ns.map(()=>[]),fwd=ns.map(()=>1),back=ns.map(()=>1),choir=ns.map(n=>isChoir(baseOf(insts[n.part]))),own=ns.map((n,i)=>choir[i]?sung(baseOf(insts[n.part]),n.part,n.p+tr,n.vw):null);
  if(MELISMA.on)ns.forEach((n,i)=>{if(!choir[i]||(n.e-n.s)/hi>MELISMA.max)return;for(const m of end[i]>n.e?[n,{...n,e:end[i]}]:[n]){const x=melNext(ns,m);if(!x||melStop(x,x)||x===n)continue;const j=idx.get(x);if(j<=i)continue;
   link[i].push(j);back[j]=Math.max(back[j],back[i]+1);const a=run[i]||{s:n.s,on:new Set([own[i]])},b=run[j];run[j]={s:Math.min(a.s,b?b.s:Infinity),on:new Set([...a.on,...(b?b.on:[]),own[j]])}}});
  for(let i=ns.length-1;i>=0;i--)for(const j of link[i])fwd[i]=Math.max(fwd[i],fwd[j]+1);
  ns.forEach((n,i)=>{const b=baseOf(insts[n.part]),p=n.p+tr,inst=choir[i]?own[i]:b,se=SAMPLE_ENV[inst]||{},g0=n.g??velGain(n.v??.8),dur=Math.max(.04,(end[i]-n.s+UNISON.gap)/lo),ext=Math.max(LEGATO.lap,n.jg?n.jg/lo+SUNG_LINE.lap:0)+(this.song.score&&this.song.score.parts[n.part]&&this.song.score.parts[n.part].sing?SOLO.skip:0),
    ped=se.pedal?(pedalUntil(ns,end[i]>n.e?{...n,e:end[i]}:n)-n.s)/lo:0,held=Math.max(dur+ext,ped,se.ring||0),rel=n.fin&&choir[i]?.09+dur*.1:0,again=choir[i]&&REPEAT.on&&n.rep?REPEAT.len:0,desk=choir[i]?CHOIR_ENS.on:DESK.on&&DESK.sets.has(inst);
   /* the note's own strength, and the unison's */
   for(const g of new Set([g0,g0*(n.bu||1),top[i]])){const gl=n.gl!=null&&n.g?g*n.gl/n.g:g;play(inst,p,g,gl,held+again,rel,desk);
    if(choir[i]&&n.v2&&GLIDE.on)for(const v of n.v2){const k=sung(b,n.part,p,v);if(k!==inst)play(k,p,g,gl,Math.min(dur,GLIDE.len)+ext,rel,desk)}
    const dbl=BASS_DOUBLE[inst];if(dbl&&n.part===this.bass&&p-12>=(dbl.lo??0))play(dbl.set,p-12,g,g,held,0,false)}
   if(se.pedal&&have.has('piano_rel')){const ks=keys('piano_rel'),w=at(p);if(ks.length){const k=nearKey('piano_rel',ks,w);if(Math.abs(w-k)<=3)add('piano_rel',k,Infinity)}}
   if(back[i]+fwd[i]>MELISMA.min)for(const x of run[i]?run[i].on:[inst])for(const y of[x,x.endsWith('_f')?x.slice(0,-2):x+'_f'])if(SAMPLE_SETS[y])
    hit(y,foldInto(p,keys(y)),(n.s-(run[i]?run[i].s:n.s))/lo+1.3+dur+.15+ext+1.05,false)});
  for(const a of ask||[]){const b=baseOf(insts[a.part]),inst=isChoir(b)?this.choirSec(b,a.part,a.p+tr):b;play(inst,a.p+tr,velGain(PITCH.v),0,a.dur+LEGATO.lap,0,isChoir(b)?CHOIR_ENS.on:DESK.on&&DESK.sets.has(inst));
   const dbl=BASS_DOUBLE[inst];if(dbl&&a.part===this.bass&&a.p+tr-12>=(dbl.lo??0))play(dbl.set,a.p+tr-12,velGain(PITCH.v),0,a.dur+LEGATO.lap,0,false)}
  /* a song sung from its lyrics levels its vowels by the mean over the range it sings (alignVowels): those keys, in both sets */
  if(this.alignOn&&VOWEL_ALIGN.on)for(const x of Object.keys(this.vowelNeed()))if(SAMPLE_SETS[x]){const ah='choir_'+x.slice(-1),A=new Set(keys(ah));for(const k of keys(x)){add(x,k,0);if(A.has(k))add(ah,k,0)}}
  this.need={fl,sig,ask,r};return r},
 keysToLoad(inst){const ks=[...(ensOf(allInstOf(this.song))?[]:[instKey(allInstOf(this.song))]),...this.enabled.map((_,i)=>this.partInst(i))].filter(Boolean);
  if(!/^(ee|eh|oh|oo)_[satb]$/.test(inst)||ks.flatMap(setsFor).includes(inst))return null;const r=this.vowelNeed()[inst];return r?vowelKeys(inst,r):null},
 panFor(i){const x=this.placeOf(i),v=this.enabled.filter((on,j)=>on&&!this.isPiano(j)).length;return baseOf(this.partInst(i))==='piano'?0:this.staged(i)?this.enabled[i]&&v===1?0:x*STAGE.pan/PAN_WIDTH:x},
 /* a part's place from left to right among the parts, not counting a piano accompaniment (it sits in the centre) */
 placeOf(i){if(this.isPiano(i))return 0;const v=this.enabled.map((_,j)=>j).filter(j=>!this.isPiano(j));return partPan(v.indexOf(i),v.length)},
 staged(i){return STAGE.on&&isChoir(baseOf(this.partInst(i)))},
 /* [side path, mono path] of a part: the two add up to width × side + mid */
 widthFor(i){if(!this.staged(i))return[1,0];const k=stageGain(this.placeOf(i),this.panFor(i));return[STAGE.width*k,(1-STAGE.width)*k]},
 sendFor(i){return sendGain(baseOf(this.partInst(i)))},
 applyPans(){const t=this.ctx?this.ctx.currentTime:0,to=(q,v)=>{if(q.setTargetAtTime)q.setTargetAtTime(v,t,.015);else q.value=v};this.setLevel();
  this.gains.forEach((g,i)=>{if(g.pan){to(g.pan.pan,this.panFor(i));const w=this.widthFor(i);to(g.wd.gain,w[0]);to(g.md.gain,w[1])}if(g.rv){g.rv.gain.cancelScheduledValues(0);to(g.rv.gain,this.sendFor(i))}})},
 buildGains(){if(!this.ctx)return;this.gains.forEach(unwire);this.setLevel();
  this.gains=this.enabled.map((_,i)=>{const c=this.ctx,g=c.createGain();g.gain.value=this.gainFor(i);let out=g;
   if(c.createStereoPanner){g.pan=c.createStereoPanner();g.pan.pan.value=this.panFor(i);const w=this.widthFor(i);
    g.wd=c.createGain();g.wd.gain.value=w[0];g.md=c.createGain();g.md.channelCount=1;g.md.channelCountMode='explicit';g.md.gain.value=w[1];
    g.connect(g.wd);g.wd.connect(g.pan);g.connect(g.md);g.md.connect(g.pan);out=g.pan}out.connect(this.master);
   if(this.send){g.rv=c.createGain();g.rv.gain.value=this.sendFor(i);out.connect(g.rv);g.rv.connect(this.send)}
   if(this.res){g.res=c.createGain();g.res.gain.value=PEDAL_RES.amt*this.gainFor(i);g.res.connect(this.res)}return g})},
 applyGains(){this.weighMine();if(!this.ctx)return;const t=this.ctx.currentTime;this.gains.forEach((g,i)=>{g.gain.setTargetAtTime(this.gainFor(i),t,.015);if(g.res)g.res.gain.setTargetAtTime(PEDAL_RES.amt*this.gainFor(i),t,.015)});this.applyPans()},
 /* the level between the compressor and the limiter: the headroom, less what a dense song needs (DENSE).
    2026-12-20（backlog #44）：原本也叫 setRoom，把上面換殘響錄音的 setRoom 蓋掉了，按「空間」沒有作用
    2026-12-24: and what its instruments need (HOT_DB), so it is set again when a part changes instrument */
 levelDb(){const fl=this.fl;if(!fl)return LIMIT.headroom;const at=this.enabled.map((_,i)=>baseOf(this.partInst(i))),k=at.join();
  if(!fl.hot||fl.hot.k!==k)fl.hot={k,db:hotTrim(fl,i=>at[i])};return LIMIT.headroom-denseTrim(fl)-fl.hot.db},
 setLevel(){if(this.room)this.room.gain.value=Math.pow(10,this.levelDb()/20)},
 load(song){this.halt();this.saveMix();if(S.loop&&S.loop.id!==song.id)S.loop=null;if(S.loop)S.loop.r=0;S.settings.tempo=rateFor(song);this.rk=1;this.setUp(song,null,hasScore(song)?mixOf(song):null);this.setLevel();this.pos=0;
  this.gains=[];if(this.ctx)this.buildGains();UI.player();UI.loopBar()},
 /* a song's timeline, melody and bass parts, and voice mix. fl: a timeline already made for it; m: a mix (null: every voice on) */
 setUp(song,fl,m){this.song=song;this.pitchAsk=null;this.alignOn=!!(song&&song.sung);const sc=hasScore(song)?getScore(song):null;this.fl=sc?fl||flatten(sc,S.settings.expr):null;if(this.fl&&!fl)markLines(this.fl.notes);
  const n=this.fl?sc.parts.length:0;this.mel=this.fl?melodyOf(sc.parts):-1;this.bass=this.fl?bassOf(sc.parts):-1;this.ibass=this.fl?instrBassOf(sc.parts):-1;
  if(m&&m.enabled.length===n){this.enabled=m.enabled.slice();this.vol=m.vol.slice();this.pinst=m.pinst.slice()}
  else{this.enabled=Array(n).fill(true);this.vol=Array(n).fill(1);this.pinst=Array(n).fill('')}
  this.weighMine()},
 /* 開關表情：重算這首的時間，停在同一拍上（秒數會因結尾漸慢而不同） */
 setExpr(on){S.settings.expr=!!on;S.settings.exprSet=true;save.st();this.reflatten()},
 /* 換詮釋（INTERPS）：參數換好，正在播的歌從同一拍接著用新的表情播；殘響沒自己調過的跟著這套的預設 */
 /* 換一套 MIDI（2026-12-16 外部評估 P4、Vincent「P4+P1」）：彌賽亞播放器的詮釋是另一份 MIDI，換的時候不重新載入頁面。
    每首換上新的 MIDI、丟掉解析好的譜；正在播的歌從同一拍接著播，聲部開關、音量、移調、速度都不動 */
 swapMidi(map){let hit=false;for(const s of BASE){const m=map[s.id];if(typeof m!=='string'||m===s.midi)continue;s.midi=m;s.score=null;delete s.midiError;if(s===this.song)hit=true}
  this.ensCache=null;if(hit)this.reflatten()},
 setInterp(id){S.settings.interp=applyInterp(id);save.st();if(this.wet&&this.ctx)this.wet.gain.setTargetAtTime(reverbWet(S.settings.reverb),this.ctx.currentTime,.02);this.applyPans();this.reflatten()},
 reflatten(){const sc=this.song&&hasScore(this.song)?getScore(this.song):null;if(!sc||!this.fl)return;
  const was=this.active(),tail=this.now()>=this.fl.dur,beat=this.fl.T.toBeat(this.now());this.halt();this.fl=flatten(sc,S.settings.expr);this.setLevel();markLines(this.fl.notes);this.pos=Math.min(this.fl.dur,this.fl.T.toSec(beat));
  /* 最後一個音已經結束、還在收尾的那一瞬間切換：照常結束（或換下一首），不要從頭再播 */
  if(was&&tail)this.ended();else if(was)this.play();else UI.player()},
 /* the voice mix (on/off, volume, instrument) survives repeats, playlist loops and stop; only resetMix() clears it
    (■ stop used to reset it as a side effect, so stopping to rewind lost a carefully set-up rehearsal mix) */
 saveMix(){if(this.song&&this.enabled.length)this.mixes[this.song.id]={enabled:this.enabled.slice(),vol:this.vol.slice(),pinst:this.pinst.slice()}},
 stop(){this.halt();this.pos=0;if(S.loop)S.loop.r=0;this.pace();UI.loopBar();this.lock(false);this.keepAlive(false);UI.player();Score.playhead()},
 resetMix(){if(this.song)delete this.mixes[this.song.id];const n=this.enabled.length;const hadInst=this.pinst.some(Boolean);
  this.back='';this.enabled=Array(n).fill(true);this.vol=Array(n).fill(1);this.pinst=Array(n).fill('');if(S.settings.mine){S.settings.mine='';save.st()}this.applyGains();if(hadInst)UI.instChanged();UI.player()},
 now(){if(this.file)return this.file.now();if(!this.playing)return this.pos;const c=this.ctx.currentTime,w=this.prevT;
  if(w){if(c<w.until)return w.startSec+Math.max(0,c-w.t0)*w.tp;this.prevT=null}
  return this.startSec+Math.max(0,c-this.t0)*S.settings.tempo},
 /* the practice loop of this song in seconds ({a,b}), or null. Bars come from the engraved score (Score.barBeat) */
 loopSec(){const L=S.loop;if(!L||!this.fl||!this.song||L.id!==this.song.id)return null;const c=this.loopC;
  if(c&&c.L===L&&c.fl===this.fl)return c.v;const T=this.fl.T,a=Math.max(0,T.toSec(L.ta)),b=Math.min(this.fl.dur,T.toSec(L.tb)),v=b>a+.05?{a,b}:null;
  this.loopC={L,fl:this.fl,v};return v},
 /* 逐輪加速 (see RAMP). S.loop.r: rounds of this loop finished so far. A pause keeps it; stop, another song or other bars
    start it over. pace() brings the running tempo in line with it, and leaves it alone when no loop is speeding up.
    Only call it while nothing plays (after halt) or as a round turns over: now() reads the tempo */
 ramped(){const L=S.loop;return!!(S.settings.loopRamp&&L&&this.song&&L.id===this.song.id)},
 rampPct(){return this.ramped()?Math.min(1,Math.round((RAMP.from+RAMP.step*(S.loop.r||0))*100)/100):1},
 rampTop(){if(this.ramped())S.loop.r=Math.ceil((1-RAMP.from)/RAMP.step-1e-6);this.pace();UI.loopBar()},
 pace(){const k=this.rampPct();if(k===(this.rk??1))return;this.rk=k;if(this.song)S.settings.tempo=rateFor(this.song)*k},
 /* 2026-11-21 (iPhone): play used to start at once on the synth while the recordings were still loading, then jump back
    to re-schedule when they landed, cutting off the notes that were sounding. Now it waits ("正在載入音色…") and starts
    on the real instrument; only a set that failed to load leaves the synth, and it says so. Pause or stop while waiting
    cancels the start */
 play(){this.bgPaused=false;if(!this.fl){toast('這首詩歌暫無音樂');return}this.asking=null;this.pace();
  /* 在背景只有音檔能出聲：換到歌單的下一首、鎖定畫面上按播放 */
  if(AF&&document.visibilityState==='hidden'&&(AF.play()||AF.hold()))return;
  if(!this.ensure())return;if(AF&&!this.take){AF.arm();if(AF.play())return}
  if(this.gains.length!==this.enabled.length)this.buildGains();else this.applyPans();
  if(this.waits()){if(this.wait)return;const w=this.wait={};toast('正在載入音色…');UI.player();UI.loading(w);
   this.loadSamples().then(()=>{if(this.wait!==w)return;this.wait=null;if(this.needsSamples().some(k=>!laterSet(k)))toast('音色載入失敗，暫用合成音');this.start()});return}
  this.loadSamples();this.start()},
 /* how much of what is being loaded is here, 0..100; null when it cannot be told (a server that only sends whole sets).
    Unpacking is the last tenth */
 loadPct(){const L=Object.values(this.loads),n=L.reduce((a,x)=>a+x.n,0);return n?Math.floor(L.reduce((a,x)=>a+x.n*.9*x.got+.1*x.dec,0)/n*100):null},
 /* where "from the top" starts: just before the first note (LEAD_IN) */
 leadIn(){const ns=this.fl&&this.fl.notes;return ns&&ns.length?Math.max(0,ns[0].s-LEAD_IN.keep):0},
 start(){if(!this.fl||!this.ctx)return;if(AF)AF.live();this.merged=new WeakSet();
  if(this.pos>=this.fl.dur)this.pos=0;
  /* 有反覆範圍時不跳：點第 0 小節反覆練習刻意保留弱起前的空間（2026-12-02），每一輪繞回都一樣 */
  const L=this.loopSec();if(L&&(this.pos<L.a-1e-4||this.pos>=L.b-1e-4))this.pos=L.a;else if(!L&&this.pos<1e-4)this.pos=this.leadIn();this.prevT=null;
  this.startSec=this.pos;this.t0=this.ctx.currentTime+.06;
  const ns=this.fl.notes;let i=0;while(i<ns.length&&ns[i].s<this.pos-1e-4)i++;this.idx=i;
  if(this.pitching)this.endPitch();if(this.cue){this.cue=false;this.t0+=this.countIn(this.pos,this.t0,!!L)}
  this.playing=true;clearInterval(this.timer);this.timer=setInterval(()=>this.tick(),30);this.tick();if(!S.settings.played){S.settings.played=true;save.st()}this.keepRest();
  this.lock(true);UI.player();loop();
  clearTimeout(this.chk);this.chk=setTimeout(()=>{if(this.playing&&this.ctx&&this.ctx.state!=='running'){this.pause();this.dropCtx();toast('音樂沒有接上，請再按一次播放；還是沒聲音的話，請確認手機音量已調高')}},1200);if(this.take)this.take.started()},
 /* 錄下自己 (2026-12-24, backlog #46): set by record.js while its window records or plays back. It hears when the music
    starts and halts, counts one bar in when 預備拍 is off (`count`), and a practice loop is sung once, not over and over.
    The recording is lined up with the live music, so no audio file takes over meanwhile */
 take:null,
 /* 預備拍 (2026-12-23, backlog #46): the clicks before the music at `sec` (see countBeats), the first one at `at` (context
    time). Returns how much later the music starts. From the top the count leads to the first note, not to the LEAD_IN
    before it; a practice loop counts to its first bar line. The clicks are voices like any note, so pause and stop
    silence them */
 countIn(sec,at,loop){const n=+S.settings.countIn||(this.take&&this.take.count)||0,sc=n&&this.song&&getScore(this.song);if(!sc)return 0;const tp=S.settings.tempo,T=this.fl.T,
   nx=loop?null:this.fl.notes.find(x=>x.s>=sec-1e-4),cl=countBeats(sc,T,nx&&nx.s-sec<=LEAD_IN.keep+.01?nx.t:T.toBeat(sec),n,tp);
  if(!cl.length)return 0;const d=Math.max(0,(sec-cl[0].s)/tp);this.countTo=at+d;
  for(const k of cl)this.click(at+d+(k.s-sec)/tp,k.lv);return d},
 /* still counting: the music of this start (or loop round) has not begun */
 counting(){return this.playing&&!!this.ctx&&this.ctx.currentTime<(this.countTo||0)&&!(this.prevT&&this.ctx.currentTime<this.prevT.until)},
 click(when,lv){const c=this.ctx,o=c.createOscillator(),g=c.createGain(),[f,a]=CLICK.tone[lv];o.type='triangle';o.frequency.value=f;
  g.gain.value=0;g.gain.setValueAtTime(a,when);g.gain.setTargetAtTime(0,when+.004,CLICK.dec/3);o.connect(g);g.connect(this.master);o.start(when);o.stop(when+CLICK.dec*3);
  const v={g,oscs:[o],ped:null,xg:null,eg:null,eo:[],rel:null};this.voices.add(v);o.onended=()=>{this.voices.delete(v);try{g.disconnect()}catch(e){}}},
 /* 給音 (2026-12-23, backlog #46): the first chord from where 播放 would start, then the first note of 我的聲部, on the chosen
    instrument and in the chosen key. Playing stops first. Pressing it again starts it over */
 pitch(){if(!this.fl){toast('這首詩歌暫無音樂');return}if(this.active())this.pause();if(this.pitching)this.endPitch();if(!this.ensure())return;
  if(this.gains.length!==this.enabled.length)this.buildGains();else this.applyPans();
  /* these notes sound longer than in the song */
  this.syncKeys();const x=this.pitchAt().x;this.pitchAsk=x?[...x.chord.map(n=>({p:n.p,part:n.part,dur:PITCH.chord})),...x.mine.map(n=>({p:n.p,part:n.part,dur:PITCH.mine}))]:null;
  if(this.needsSamples().some(k=>!laterSet(k))){const w=this.wait={};toast('正在載入音色…');UI.player();UI.loading(w);
   this.loadSamples(false).then(()=>{if(this.wait!==w)return;this.wait=null;UI.player();this.givePitch()});return}
  this.givePitch()},
 pitchAt(){const L=this.loopSec(),parts=getScore(this.song).parts,p=this.pos,
   sec=L?(p<L.a-1e-4||p>=L.b-1e-4?L.a:p):p<1e-4||p>=this.fl.dur?this.leadIn():p,
   my=mineParts(parts);return{x:pitchNotes(this.fl.notes,sec,my,i=>INSTR_PART.test(parts[i].name||'')),my}},
 givePitch(){if(!this.fl||!this.ctx)return;if(AF)AF.live();const{x,my}=this.pitchAt();
  if(!x){this.keepAlive(false);toast('這裡之後沒有音了');return}
  this.pitching=true;this.applyGains();const t=this.ctx.currentTime+PITCH.at,far=this.fl.dur+60;
  const give=(ns,at,dur)=>{const seen=new Set();for(const n of ns){const k=this.uniKey(n.part,n.p)+':'+n.p;if(seen.has(k))continue;seen.add(k);
   /* `s` past the end of the song: no neighbour to join, slur into or pedal to */
   this.voice({t:n.t,d:n.d,p:n.p,part:n.part,v:PITCH.v,s:far,e:far+dur},at,dur)}};
  give(x.chord,t,PITCH.chord);let len=PITCH.at+PITCH.chord;
  if(x.mine.length){give(x.mine,t+PITCH.chord+PITCH.gap,PITCH.mine);len+=PITCH.gap+PITCH.mine}
  toast(x.mine.length?'給音：先是和弦，再來'+MINE[S.settings.mine]+'的第一個音':'給音：開頭的和弦');
  clearTimeout(this.pitchT);this.pitchT=setTimeout(()=>{this.endPitch();if(!this.active())this.keepAlive(false)},(len+.8)*1000);
  clearTimeout(this.chk);this.chk=setTimeout(()=>{if(this.pitching&&this.ctx&&this.ctx.state!=='running'){this.endPitch();this.dropCtx();toast('音樂沒有接上，請再按一次播放；還是沒聲音的話，請確認手機音量已調高')}},1200)},
 endPitch(){clearTimeout(this.pitchT);this.pitching=false;this.stopVoices();this.applyGains()},
 halt(){this.asking=null;if(this.counting())this.cue=true;this.countTo=0;if(this.pitching)this.endPitch();if(this.playing)this.pos=this.now();this.playing=false;this.wait=null;clearInterval(this.timer);if(AF)AF.drop();this.stopVoices();this.idle();if(this.take)this.take.halted()},
 pause(){this.halt();this.lock(false);this.keepAlive(false);UI.player()},
 /* playing, or waiting for its recordings to start: changing tempo, expression or position keeps it going */
 active(){return this.playing||!!this.wait},
 /* 播放 pressed by the user, or a song starting: with the count-in (`cue`, used up by start()). Re-scheduling (tempo, key,
    instrument, expression, a bar tapped while playing) goes on without one, unless it comes during the count */
 cued(){this.cue=true;this.play()},
 toggle(){this.active()?this.pause():this.cued()},
 seek(sec){const was=this.active();this.halt();this.pace();this.pos=Math.max(0,Math.min(sec,this.fl?this.fl.dur:0));if(was)this.play();else UI.player()},
 /* re-schedule from here with new settings (instrument, freshly loaded samples). Past the last note there is
    nothing left to re-schedule, and seeking to the end would make play() start the song over. */
 restart(){if(this.playing&&this.fl&&this.now()<this.fl.dur)this.seek(this.now())},
/* sample sets this playback needs (main instrument + per-voice overrides) that are not loaded yet */
 /* every set the current instruments use, loaded or not: their velocity layers, alternates and companions included */
 wantedSets(){const ks=[...(ensOf(allInstOf(this.song))?[]:[instKey(allInstOf(this.song))]),...this.enabled.map((_,i)=>this.partInst(i))].filter(Boolean),
  vw=ks.some(k=>baseOf(k)==='choir'&&isChoir('choir'))&&this.fl&&this.fl.vowels||[];
  return new Set([...ks.flatMap(setsFor),...vw.flatMap(v=>CHOIR_ORDER.map(s=>vowelSet(CHOIR.choir[s],v)))].filter(k=>SAMPLE_SETS[k]))},
 needsSamples(){return[...this.wantedSets()].filter(k=>!this.samples[k]||this.missingKeys(k))},
 /* decoded sets were never let go (2026-11-22 measure, song 101 at 48 kHz: piano alone 304 MB, seven instruments in
    one visit 812 MB; an iPhone reloads a tab that holds too much). Before loading another instrument, drop the sets
    the current ones don't use. Notes already sounding keep their own buffers; switching back decodes again from the
    packs kept in IndexedDB, without downloading */
 /* a set that lacks keys this song plays stays until loadSet has added them: what it holds is not decoded again, and a
    note whose key its layer lacks plays on the main layer (keyIn) */
 releaseUnused(){const want=this.wantedSets();for(const k of Object.keys(this.samples))if(!want.has(k)){delete this.samples[k];delete this.sampleTune[k];delete this.sampleKeys[k]}this.syncKeys()},
 /* the keys notes choose from are this song's, whichever song or key the set was loaded for */
 syncKeys(){for(const k of Object.keys(this.samples))this.sampleKeys[k]=this.keysOf(k)},
 /* one line for the player (2026-11-21): whether this song plays real recordings or the synth, so a report of an odd
    sound from a phone can tell the two apart from a screenshot */
 statusText(){if(!this.fl)return'';const main=k=>isChoir(k)?CHOIR_ORDER.map(s=>CHOIR[k][s]):[k],left=new Set(this.needsSamples()),insts=[...new Set(this.enabled.map((_,i)=>baseOf(this.partInst(i))))].filter(k=>main(k).every(s=>SAMPLE_SETS[s]));
  /* 復古電玩是即時合成：只選它時沒有錄音可數，不能說成「全部是真樂器錄音」 */
  const retro=this.enabled.some((_,i)=>RETRO[baseOf(this.partInst(i))]),rt=retro?'復古電玩即時合成，不用下載':'';if(!insts.length&&rt)return rt;
  const fail=insts.filter(k=>main(k).some(s=>this.sampleFail[s]&&!this.samples[s]));if(fail.length)return'載入失敗，改用合成音：'+fail.map(instLabel).join('、');
  if(insts.some(k=>main(k).some(s=>this.samplesLoading[s])))return'正在載入音色…';
  if(insts.some(k=>main(k).some(s=>!this.samples[s]||left.has(s))))return'按播放時載入音色';
  /* 數的是這首實際用的音色（輕量版鋼琴只載 LITE_SETS）；用 baseOf 數會把它當完整鋼琴，永遠說還有錄音要補（2026-12-20，backlog #45） */
  const used=[...new Set(this.enabled.map((_,i)=>this.partInst(i)))].filter(k=>insts.includes(baseOf(k))),
   extra=[...new Set(used.flatMap(setsFor))].filter(k=>SAMPLE_SETS[k]&&(!this.samples[k]||left.has(k))&&laterSet(k)).length;
  return(extra?`真樂器錄音（另有 ${extra} 套力度、輪替錄音會在暫停時補上）`:'全部是真樂器錄音')+(rt?'；'+rt:'')},
 /* playing waits for every recording this song uses, the soft, loud and alternate ones too (2026-12-26, Vincent「做成音檔的解析度？
    音色差距較大」): the first play used to start without them, so a standard piano played its soft notes on the brighter medium
    recordings while the audio file had them all (about 6 dB apart at 4-8 kHz on 101). Only what the song needs is loaded
    (sampleNeed), so the wait is short. An extra layer that failed does not hold it up again; loadLater tries it at the next pause */
 waits(){return this.needsSamples().some(k=>!laterSet(k)||!this.sampleFail[k])},
 async loadSamples(extra=true){this.releaseUnused();if(!Object.keys(this.samplesLoading).length)this.loads={};
  /* all at once (2026-12-26): one set after another cost a round trip each, a dozen or more for a song with an orchestra */
  await Promise.all(this.needsSamples().filter(k=>!laterSet(k)||extra&&!this.playing&&!this.sampleFail[k]).map(k=>this.loadSet(k)));this.loadLater()},
 /* see KEEP. Downloads only, one set at a time, nothing is decoded; steps aside while a song waits for its own recordings.
    Only sets this song plays something of, as before: a loud layer nobody plays stays on the server.
    Not where the browser asks to save data or the device cannot keep them. A failure ends it until the next play */
 async keepRest(){const c=navigator.connection,rest=t=>new Promise(r=>setTimeout(r,t));if(this.keeping||!DB.db||(c&&c.saveData)||!window.HymnalAPI||!window.HymnalAPI.sampleKeys)return;this.keeping=true;
  const id=k=>PACKS.key(k,verOf(k)),next=()=>this.song&&[...this.wantedSets()].find(k=>byKey(k,verOf(k))&&!this.kept.has(id(k))&&Object.keys(this.needOf(k)||{all:1}).length);
  try{await rest(KEEP.delay);for(let k;k=next();){if(this.wait){await rest(500);continue}const i=id(k),ks=await SAMPLE_CACHE.lacks(k,verOf(k),SAMPLE_SETS[k]);if(ks.length)await PACKS.keys(k,verOf(k),ks);this.kept.add(i)}}catch(e){}finally{this.keeping=false}},
 /* what loadSamples did not get (a layer that failed, or 給音, which needs only the medium ones) loads only while nothing
    plays: pause, stop, between songs. On an iPhone, decoding them during the first song broke it up (2026-11-21: odd
    overtones on loud notes, notes cut short; the next song was fine). Until they land notes use the medium layer */
 loadLater(){if(this.laterQ)return;const tried=new Set();
  this.laterQ=(async()=>{for(;;){while(this.playing||this.wait)await new Promise(r=>{this.idleWake=r});
   /* no context (the page went to the background and dropped it): stop; the next play queues them again */
   if(!this.ctx)break;const k=this.needsSamples().find(x=>laterSet(x)&&!tried.has(x));if(!k)break;tried.add(k);await this.loadSet(k)}})().finally(()=>{this.laterQ=null})},
 idle(){const r=this.idleWake;if(r){this.idleWake=null;r()}},
 /* one instrument's set: one request for all its notes (85 single requests would hit the GET rate limit),
    URL carries that set's content fingerprint; decode, tune (sample-tune.js). A set that failed entirely stays
    unloaded, so the next play tries again; meanwhile — and without sample-tune.js — the synth plays. */
 loadSet(inst){if(!SAMPLE_SETS[inst]||!this.ctx||this.samples[inst]&&!this.missingKeys(inst))return Promise.resolve();if(this.samplesLoading[inst])return this.samplesLoading[inst];
  this.samplesLoading[inst]=(async()=>{const T=window.HymnalSampleTune;if(!T||!T.unpackSampleSet)return;
   /* again when the song, its key or its speed changed meanwhile and now needs more */
   for(let i=0;i<3;i++){let got;try{got=await this.fillSet(inst,verOf(inst),this.needOf(inst))}catch(e){got=null}
    /* incomplete: the synth plays all of it, not half; an extra layer keeps what it has */
    if(!got){this.sampleFail[inst]=true;if(!laterSet(inst)){delete this.samples[inst];delete this.sampleTune[inst];delete this.sampleKeys[inst]}return}
    if(!this.wantedSets().has(inst))return;
    this.samples[inst]=got.out;this.sampleTune[inst]=got.tune;(this.sampleEff||(this.sampleEff={}))[inst]=got.eff;this.sampleKeys[inst]=this.keysOf(inst);delete this.sampleFail[inst];this.alignVowels();
    if(!this.missingKeys(inst))return}})().finally(()=>{delete this.samplesLoading[inst];UI.soundStatus()});
  return this.samplesLoading[inst]},
 /* the recordings `need` asks of a set ({key:seconds}, null = all of them, whole), tuned and cut to what is played; those
    decoded before are kept. A set nobody plays in this song (its loud layer, say) comes back empty without a download.
    null = nothing usable */
 async fillSet(inst,ver,need){const ctx=this.ctx,old=this.samples[inst]?{out:this.samples[inst],tune:this.sampleTune[inst]||{},eff:(this.sampleEff||{})[inst]||{}}:null,out={},tune={},eff={},left=[];
  for(const k of need?Object.keys(need):[])if(old&&old.out[k]&&(old.tune[k]?.len??Infinity)>=need[k]){out[k]=old.out[k];tune[k]=old.tune[k];eff[k]=old.eff[k]}else left.push(k);
  if(need&&!left.length)return{out,tune,eff};
  const T=window.HymnalSampleTune,held=heldSet(inst),ms={},dec=b=>new Promise((res,rej)=>ctx.decodeAudioData(b,res,rej)),
   /* not the recording's fault when the context went away meanwhile */
   lost=e=>{if(this.ctx!==ctx)throw e};let lv=LEVELS.get(inst,ver);
  const read=(k,d)=>{ms[k]=readSample(d,held,!CHOIR_SEC.has(inst));const t={offset:ms[k].offset,body:ms[k].body,loop:ms[k].loop};out[k]=cutSample(ctx,d,t,need?need[k]:Infinity);ms[k].t=t};
  if(byKey(inst,ver)){const ks=need?left:LEVELS.loud(inst,vowelKeys(inst)).map(String),pg=this.loads[inst]={n:ks.length,got:0,dec:0},files=await PACKS.keys(inst,ver,ks,false,f=>{pg.got=f});
   await Promise.all(ks.map(k=>DECODE.run(async()=>{pg.dec++;try{read(k,await dec(files[k]))}catch(e){/* the kept copy may be damaged: once more from the network */
    try{read(k,await dec((await PACKS.keys(inst,ver,[k],true))[k]))}catch(e2){lost(e2);LEVELS.bad(inst,ver,k)}}})))}
  else{let files;const got=await PACKS.get(inst,ver);
   try{files=T.unpackSampleSet(got.buf)}catch(e){if(got.net)throw e;SAMPLE_CACHE.drop(inst);files=T.unpackSampleSet((await PACKS.get(inst,ver,true)).buf)}
   /* no table of levels: the first time, every key is measured, and those this song does not play are let go at once */
   const rms=lv||{};await Promise.all(Object.entries(files).filter(([k])=>!lv||!need||left.includes(k)).map(([k,b])=>DECODE.run(async()=>{try{const d=await dec(b);if(!need||left.includes(k)){read(k,d);if(!lv)rms[k]=ms[k].rms}else rms[k]=T.measureSample(monoOf(d),d.sampleRate).rms}catch(e){lost(e);if(lv)LEVELS.bad(inst,ver,k);else rms[k]=0}})));
   if(!lv){lv=rms;LEVELS.put(inst,ver,rms)}}
  const fresh=tuneSamples(ms,lv,eff,inst);keyTrim(inst,fresh);for(const[k,t]of Object.entries(fresh)){if(t.silent){delete out[k];continue}const c=ms[k].t;if(c.cut){t.cut=c.cut;t.len=c.len}tune[k]=t}
  return Object.keys(out).length?{out,tune,eff}:null},
 /* the sets that hold up the start of song s with the current instruments and its saved mix (the same rule as
    play(): wantedSets on a stand-in for P, so P itself is untouched), less those already decoded */
 startSets(s,to=null){const sc=s&&hasScore(s)?getScore(s):null;if(!sc)return[];const n=sc.parts.length,o=Object.create(this),
   m=s===this.song?{enabled:this.enabled,pinst:this.pinst}:this.mixes[s.id],ok=m&&m.enabled.length===n;
  if(s===this.song)return this.needsSamples();
  Object.assign(o,{ensCache:null,vNeed:null,need:null,choirFor:undefined,tempo:rateFor(s),samples:{...this.samples},sampleTune:{...this.sampleTune},sampleKeys:{...this.sampleKeys}});
  o.setUp(s,null,ok?{enabled:m.enabled,vol:m.vol||m.enabled.map(()=>1),pinst:m.pinst}:null);if(to)to.plan=o;
  return o.needsSamples()},
 async prefetch(s){const c=navigator.connection;if(!S.settings.played||!DB.db||(c&&c.saveData)||!window.HymnalAPI)return;
  const to={plan:this};for(const k of this.startSets(s,to)){const v=view();if(v.name!=='song'||v.id!==s.id)return;const ver=verOf(k);if(!ver)continue;
   try{if(byKey(k,ver)){const ks=Object.keys(to.plan.needOf(k)||{}).filter(x=>!PACKS.have.has(PACKS.key(k,ver)+':'+x));if(ks.length)await PACKS.keys(k,ver,ks)}
    else if(!PACKS.have.has(PACKS.key(k,ver)))await PACKS.get(k,ver)}catch(e){return}}},
 /* one sampled note with its tuned onset and level. A key without a recording (FluidR3 has none above 96 for held
    instruments) borrows the nearest one, pitch-shifted. Held instruments loop their steady part; the others fade
    just before the recording runs out instead of cutting off. Returns when to stop, or 0 = no sample (use the synth). */
 /* sung vowels, key by key (2026-12-16, Vincent: in 382 the bass went loud and soft word by word). Two things
    differed from the ah beside them. Low vowel recordings open slowly (oh at B2 takes 0.55 s to reach full voice,
    the ah 0.1 s), so a short note stayed quiet and a long one swelled late; and each set is tuned on its own, so
    at one key oh_b sat 4 dB over the ah and the next key 3 dB under. Once a vowel set and its ah (choir_<section>)
    are both loaded, each key of the vowel set starts where its voice has opened as far as the ah's has (at most
    VOWEL_ALIGN.lead s later), then moves to the ah's level there, measured as a short sung note (noteLevel), at
    most VOWEL_ALIGN.max dB, less the set's own average offset (that one stays with VOWEL_LEVEL). A key the ah has
    no recording for is left alone. Kept beside the tuning (lead, ag) and used only for a song whose vowels come from
    its Chinese lyrics (song.sung): Messiah's English vowels stay exactly as they were */
 alignVowels(){if(!VOWEL_ALIGN.on)return;const E=this.sampleEff||{},S=this.samples||{},done=this.vowelAligned||(this.vowelAligned={});
  for(const set of Object.keys(this.sampleTune)){const m=/^(ee|eh|oh|oo)_([satb])$/.exec(set);if(!m)continue;const ah='choir_'+m[2],A=E[ah],At=this.sampleTune[ah],tn=this.sampleTune[set],B=S[set];
   if(!A||!At||!B||done[set]&&done[set][0]===tn&&done[set][1]===A)continue;const r={};
   for(const k of Object.keys(tn)){const t=tn[k];if(!t||t.silent||!A[k]||!B[k])continue;const lead=Math.max(0,Math.min(VOWEL_ALIGN.lead,(t.body||0)-(At[k]?.body??0)));
    t.lead=lead;const v=noteLevel(B[k],t.offset+lead)*t.gain;if(v)r[k]=Math.log(A[k]/v)}
   const ks=Object.keys(r);if(!ks.length)continue;const mean=ks.reduce((a,k)=>a+r[k],0)/ks.length,lim=VOWEL_ALIGN.max*Math.LN10/20;
   const trim=(VOWEL_ALIGN.trim[set]||0)*Math.LN10/20;for(const k of ks)tn[k].ag=Math.exp(Math.max(-lim,Math.min(lim,r[k]-mean))+trim);done[set]=[tn,A]}},
 sampleVoice(inst,p,vel,when,end,g,oscs,damp=end,lv=vel,desk=null){p=foldInto(p,this.sampleKeys[inst]);const want=Math.max(24,Math.min(108,p)),l0=layerOf(inst,lv,k=>!!this.samples[k]),
   alt=ALT[l0]&&this.samples[ALT[l0]]?ALT[l0]:null,rr=this.rr||(this.rr={}),turn=alt?(rr[l0+':'+want]=!rr[l0+':'+want]):false,
   lay=[turn?alt:l0,l0,inst].find(x=>this.keyIn(x,want,desk));if(!lay)return 0;
  const{k,k0}=this.keyIn(lay,want,desk),b=this.samples[lay][k];if(desk&&desk.distinct&&k===k0)return 0;
  if(desk&&desk.damp)damp=desk.damp;
  const c=this.ctx,src=c.createBufferSource(),tn=this.tuneOf(lay,k)||{offset:0,gain:1,loop:null},rate=Math.pow(2,(p-k-((KEY_CENTS[lay]||{})[k]||0)/100)/12);
  src.buffer=b;src.offsetSec=tn.offset;src.playbackRate.value=rate;if(desk&&desk.cents)src.detune.value=desk.cents;oscs.push(src);
  const env0=SAMPLE_ENV[inst]||{atk:.005,rel:.1},pace=CHOIR_SEC.has(inst)?choirPace(desk&&desk.turn?desk.nd:end-when,tn.body,env0):null,env1=pace?{...env0,atk:pace.atk,rel:pace.rel}:env0;
  let env=desk&&(desk.atk||desk.rel)?{...env1,...(desk.atk?{atk:desk.atk}:{}),...(desk.rel?{rel:Math.min(env1.rel,desk.rel)}:{})}:env1;
  if(desk&&desk.end)env={...env,rel:Math.max(env.rel,desk.end)};
  if(desk&&desk.solo&&(desk.skip||SOLO.slow.includes(k)))src.offsetSec=tn.offset+SOLO.skip;
  if(pace)src.offsetSec=tn.offset+pace.skip;if(desk&&desk.on)src.offsetSec=tn.offset+Math.max(pace?pace.skip:0,(tn.body||0)*desk.on);
  let atk=env.atk,rg=1,rs=0,rf=0;const rp=REPEAT.on&&desk&&desk.rep?REPEAT.at[lay]?.[k]:null,ri=rp?desk.rep%(rp.length/4+1):0;
  if(ri){const q=4*ri-4,body=tn.body||0,at=tn.offset+body+rp[q]+((desk.rep*.618)%1-.5)*REPEAT.wob,len=(end-when+Math.max(.8,5*env.rel))*rate,mx=tn.cut?b.duration-len-.02:tn.loop?tn.loop.end-.1:b.duration-.4-len;
   if(Math.min(at,mx)>tn.offset+body+.3){const rest=Math.max(0,tn.offset+body-src.offsetSec);rs=rp[q+2]*(body?Math.min(1,rest/body/.4):0);rf=REPEAT.f[rp[q+1]];src.offsetSec=Math.min(at,mx);rg=Math.pow(10,rp[q+3]/20);atk=Math.max(atk,Math.min(REPEAT.atk,.8*rest))}}
  let head=src;if(rs){const h=c.createBiquadFilter();h.type='highshelf';h.frequency.value=rf;h.gain.setValueAtTime(rs,when);h.gain.linearRampToValueAtTime(0,when+REPEAT.open);src.connect(h);head=h}
  if(STRING_TONE.sets.has(inst)&&STRING_TONE.db){const h=c.createBiquadFilter();h.type='highshelf';h.frequency.value=STRING_TONE.f;h.gain.value=STRING_TONE.db;src.connect(h);head=h;if(STRING_TONE.lp){const l=c.createBiquadFilter();l.type='lowpass';l.Q.value=.7;l.frequency.value=STRING_TONE.lp;h.connect(l);head=l}}
  head=this.keyTone(head,lay,k,rate);head=this.lowTone(head,lay,p);
  if(VOICE_HI.on&&VOICE_D.p.includes(p)&&VOICE_D.sets.test(lay)){const h=c.createBiquadFilter();h.type='peaking';h.frequency.value=VOICE_D.f;h.Q.value=VOICE_D.q;h.gain.value=VOICE_D.db;head.connect(h);head=h}
  const sf=SOFT_STANDIN[inst],L0=LAYERS[inst];if(sf&&L0&&lv<L0[0][1]&&l0!==L0[0][0]){const h=c.createBiquadFilter();h.type='highshelf';h.frequency.value=sf.f;h.gain.value=sf.db;head.connect(h);head=h}
  if(env.bright&&vel<1){const l=c.createBiquadFilter();l.type='lowpass';l.Q.value=.7;l.frequency.value=Math.min(20000,brightCut(vel,440*Math.pow(2,(p-69)/12)));head.connect(l);l.connect(g)}else head.connect(g);
  /* the attack never runs past half the note; playback lasts until the release has died away (5 time constants) */
  const top=when+(desk&&desk.turn?Math.min(desk.turn,end-when):Math.min(atk,(end-when)/2)),tail=Math.max(.8,5*env.rel);
  const out=tn.loop?Infinity:when+((tn.cut||b.duration)-src.offsetSec)/rate,hEnd=Math.min(end,out-.15);
  const pk=.5*vel*tn.gain*instTrim(inst)*(pace?pace.gain:1)*rg;g.gain.setValueAtTime(0,when);
  /* a vowel turned into (GLIDE) comes in on the other half of the equal-power fade the first one goes out on */
  if(desk&&desk.turn)for(let q=1;q<8;q++)g.gain.linearRampToValueAtTime(pk*Math.sin(q/16*Math.PI),when+(top-when)*q/8);
  g.gain.linearRampToValueAtTime(pk,top);
  /* sus/dec (bowed strings, 2026-11-21): the bow keeps swelling for most of a second even after the slow onset was
     trimmed (+7 dB median over a held note), so long notes grew louder. After the attack the gain settles to sus dB
     with time constant dec, which cancels it (+1.6 dB left, mostly vibrato) */
  if(env.sus&&damp>top)g.gain.setTargetAtTime(pk*Math.pow(10,env.sus/20),top,env.dec);
  if(env.hold&&hEnd>top+.05)g.gain.linearRampToValueAtTime(pk*Math.pow(10,Math.min(HOLD_MAX_DB,env.hold*(hEnd-top))/20),hEnd);
  g.gain.setTargetAtTime(0,damp,env.rel);
  /* a cut recording (cutSample) is as long as this song's notes need. Should one still outlast it (its key was missing, say), it fades there */
  const real=tn.cut?when+(b.duration-src.offsetSec)/rate:Infinity;if(real<Math.min(out,damp+tail)){g.gain.setTargetAtTime(0,Math.max(top,real-.15),.04);return Math.max(when+.05,real)}
  if(tn.loop){if(!tn.cut){src.loop=true;src.loopStart=tn.loop.start;src.loopEnd=tn.loop.end}return damp+tail}
  if(out<damp+tail)g.gain.setTargetAtTime(0,Math.max(top,out-.15),.04);
  return Math.max(when+.05,Math.min(damp+tail,out))},
 /* the recording a note picks in a set, and if that key is not loaded, the nearest one that is (at most a fifth away).
    null: this set has nothing for it */
 keyIn(lay,want,desk){const set=this.samples[lay],ks=this.sampleKeys[lay]||[];if(!set||!ks.length)return null;
  const k0=nearKey(lay,ks,want),k=desk&&desk.other?deskKey(ks,want,k0):k0;if(set[k])return{k,k0};
  let q=null;for(const x in set)if(q===null||Math.abs(x-k)<Math.abs(q-k))q=+x;return q!==null&&Math.abs(q-k)<=7?{k:q,k0}:null},
 /* the soprano's low notes, syllable to syllable (VOICE_LOW); a note's own pitch decides, whatever key it borrows */
 lowTone(head,lay,p){const q=VOICE_LOW.sets[lay],w=q?(VOICE_LOW.p.find(x=>p<=x[0])||[0,0])[1]:0;if(!w)return head;const c=this.ctx;
  for(const[f,db,Q]of q.eq){const h=c.createBiquadFilter();h.type='peaking';h.frequency.value=f;h.Q.value=Q;h.gain.value=db*w;head.connect(h);head=h}
  const g=c.createGain();g.gain.value=Math.pow(10,q.db*w/20);head.connect(g);return g},
 /* one recorded key's own correction (VOICE_HI_TRIM, VOICE_BANDS, VOICE_BAND_MAKEUP), for plain notes and melismas */
 keyTone(head,lay,k,rate){
  const c=this.ctx,ht=VOICE_HI.on&&VOICE_HI_TRIM[lay]?.[k];if(ht){const h=c.createBiquadFilter();h.type='peaking';h.frequency.value=Math.min(16000,VOICE_HI.f*rate);h.Q.value=VOICE_HI.q;h.gain.value=ht;head.connect(h);head=h}
  if(VOICE_HI.on)for(const[bf,bg,bq]of VOICE_BANDS[lay]?.[k]||[]){const h=c.createBiquadFilter();h.type='peaking';h.frequency.value=Math.min(16000,bf*rate);h.Q.value=bq;h.gain.value=bg;head.connect(h);head=h}
  const mk=VOICE_HI.on&&VOICE_BAND_MAKEUP[lay]?.[k];if(mk){const h=c.createGain();h.gain.value=Math.pow(10,mk/20);head.connect(h);head=h}
  return head},
 /* the key-up noise of one piano note, at the moment the damper falls (damp: key-up, or later while the pedal holds).
    Borrows the nearest recorded key, pitch-shifted like the notes. null when the release set is not loaded yet, or when
    no recorded key is within 3 semitones: the Accurate-Salamander set (2026-12-15) has key-up noise only up to MIDI 87,
    as a real grand has no dampers above about F6, so the top keys make none */
 releaseVoice(p,vel,when,damp,out){const set=this.samples.piano_rel,ks=this.sampleKeys.piano_rel;if(!set||!ks||!ks.length||!this.ctx)return null;
  const want=Math.max(24,Math.min(108,p)),k=set[want]?want:ks.reduce((a,x)=>Math.abs(x-want)<Math.abs(a-want)?x:a,ks[0]),b=set[k];if(!b||Math.abs(want-k)>3)return null;
  const c=this.ctx,src=c.createBufferSource(),g=c.createGain(),tn=(this.sampleTune.piano_rel||{})[k]||{offset:0,gain:1};
  src.buffer=b;src.playbackRate.value=Math.pow(2,(p-k)/12);g.gain.value=.5*tn.gain*releaseGain(vel,damp-when);src.connect(g);g.connect(out);
  src.start(damp,tn.offset);src.stop(damp+b.duration);src.onended=()=>{try{g.disconnect()}catch(e){}};return src},
 /* a key's tuning as this song plays it: aligned vowels (see alignVowels) only for a song sung from its lyrics */
 tuneOf(lay,k){const t=(this.sampleTune[lay]||{})[k];if(!t||!this.alignOn||!(t.lead||t.ag))return t;
  return{...t,offset:t.offset+(t.lead||0),body:Math.max(0,(t.body||0)-(t.lead||0)),gain:t.gain*(t.ag||1)}},
 /* practice loop (2026-12-02): notes stop at the loop's end (a held note is cut there), and once the look-ahead reaches
    it the timeline jumps to the loop's start, scheduled to sound right after the last pass: no gap, no re-start.
    prevT keeps now() (playhead, progress) on the old pass until the jump is heard */
 tick(){const ns=this.fl.notes,tp=S.settings.tempo,L=this.loopSec(),lim=L?L.b-1e-4:Infinity,
   hz=this.startSec+Math.max(0,this.ctx.currentTime-this.t0)*tp+.32*tp;
  while(this.idx<ns.length&&ns[this.idx].s<hz&&ns[this.idx].s<lim){const i=this.idx++,n=ns[i];if(n.s<this.startSec-1e-4)continue;
   let m=this.unisonOf(ns,i);if(!m)continue;if(L&&m.e>L.b)m={...m,e:L.b};
   this.voice(m,this.t0+(m.s-this.startSec)/tp,Math.max(.04,(m.e-m.s)/tp))}
  if(L&&L.b>L.a&&hz>=L.b&&!(this.take&&!this.take.loops)){const at=this.t0+(L.b-this.startSec)/tp;this.prevT={startSec:this.startSec,t0:this.t0,until:at,tp};
   if(this.rampPct()<1){S.loop.r=(S.loop.r||0)+1;this.pace();UI.loopBar()}
   this.startSec=L.a;this.t0=at+(S.settings.countLoop?this.countIn(L.a,at,true):0);let i=0;while(i<ns.length&&ns[i].s<L.a-1e-4)i++;this.idx=i;this.merged=new WeakSet();return}
  if((!L||this.take&&!this.take.loops)&&this.now()>=(L?L.b:this.fl.dur)+.35)this.ended()},
 /* two parts on the same pitch at the same moment on the same instrument: a pianist strikes that key once. Played as
    two, it was the same recording twice, a few ms apart after humanize, comb-filtered into hollow, harsh highs, or
    simply 6 dB louder (2026-11-21, iPhone headphones; 14.8% of onsets, in 148 of 173 songs, 711 on a downbeat).
    One note plays: the longer of the lengths, the stronger gain, through the part that is loudest now (so muting or
    soloing a voice still sounds right). Different instruments in unison (an ensemble) both play */
 unisonOf(ns,i){const n=ns[i];if(this.merged&&this.merged.has(n))return null;const inst=this.uniKey(n.part,n.p,n.vw);let m=n;
  for(let j=i+1;j<ns.length&&ns[j].s-n.s<=UNISON.gap;j++){const x=ns[j];
   if(x.p!==n.p||x.part===n.part||this.uniKey(x.part,x.p,x.vw)!==inst||(this.merged&&this.merged.has(x)))continue;
   (this.merged||(this.merged=new WeakSet())).add(x);if(m===n)m={...n};
   if(x.e>m.e)m.e=x.e;const gx=x.g??velGain(x.v??.8),gm=m.g??velGain(m.v??.8);if(gx>gm){m.g=x.g;m.v=x.v}
   if(this.gainFor(x.part)>this.gainFor(m.part))m.part=x.part}
  return m},
 /* a run of short connected notes in a choir part, sung on one breath (see MELISMA). Returns true when the note is
    taken care of: either it starts a run (the whole run is scheduled here) or an earlier note's run already sings it */
 melisma(n,when,dur,inst,p,dest,cast=null){
  const cov=(this.melCov||(this.melCov={}))[n.part];if(cov&&cov.keys.has(n.s)&&when<cov.end+.05)return true;
  if(dur>MELISMA.max)return false;
  const c=this.ctx,ns=this.fl.notes,tp=S.settings.tempo,tr=p-n.p,L=this.loopSec(),lim=L?L.b:Infinity,run=[n];
  for(let cur=n;;){const x=melNext(ns,cur);if(!x||x.s>=lim||(this.merged&&this.merged.has(x))||melStop(x,n))break;run.push(x);if((Math.min(x.e,lim)-x.s)/tp>MELISMA.max)break;cur=x}
  if(run.length<MELISMA.min)return false;
  const last=run[run.length-1],T=run.map(x=>when+(x.s-n.s)/tp),E=run.map((x,i)=>i<run.length-1?T[i+1]:T[i]+(Math.min(x.e,lim)-x.s)/tp),
   dc=dictionOf(ns,n,last,E[E.length-1]-T[T.length-1]),env0=SAMPLE_ENV[inst]||{atk:.03,rel:.2},
   env=dc?{...env0,...(dc.atk?{atk:dc.atk}:{}),...(dc.rel?{rel:Math.min(env0.rel,dc.rel)}:{})}:env0,tEnd=E[E.length-1]+(dc&&dc.cut!=null?-dc.cut:legatoNext(ns,last)?Math.min(LEGATO.lap,(E[E.length-1]-T[T.length-1])*CHOIR_PACE.lap):lineTail(last,tp)),
   v0=n.g??velGain(n.v??.8),tv=n.gl??v0,G=run.map(x=>x.g??velGain(x.v??.8)),g=c.createGain(),oscs=[];
  g.gain.value=1;let sh=null;if(tv<CHOIR_SOFT.below){sh=c.createBiquadFilter();sh.type='highshelf';sh.frequency.value=CHOIR_SOFT.f;sh.gain.value=CHOIR_SOFT.db*Math.min(1,(CHOIR_SOFT.below-tv)/CHOIR_SOFT.span);sh.connect(dest)}g.connect(sh||dest);
  const l0=layerOf(inst,XFADE[inst]?0:v0,k=>!!this.samples[k]),xl=XFADE[inst]?LAYERS[inst][LAYERS[inst].length-1][0]:null,xw=xl&&this.samples[xl]?xfadeOf(inst,tv):0,
   layers=xw>0?[[l0,Math.cos(xw*Math.PI/2)],[xl,Math.sin(xw*Math.PI/2)]]:[[l0,1]],other=k=>k.endsWith('_f')?k.slice(0,-2):k+'_f',
   M=MELISMA,N=run.length,R=(a,b)=>a+Math.random()*(b-a),
   mean=Math.exp(G.reduce((q,x)=>q+Math.log(Math.max(x,1e-3)),0)/N),lvl=G.map(x=>Math.pow(mean,M.even)*Math.pow(x,1-M.even)),
   /* an equal-power fade as short straight lines */
   fade=(a,t,d,f)=>{a.setValueAtTime(f(0),t);for(let q=1;q<=6;q++)a.linearRampToValueAtTime(q<6?f(q/6):Math.round(f(1)*1e6)/1e6,t+d*q/6)};
  let stopAt=when;
  const sungV=baseOf(this.partInst(n.part))==='choir'&&VOWEL_F[inst],fw=sungV?vowelW(inst,tv):0;
  M.groups.forEach((sg0,gi)=>{const cl=(x,q)=>Math.min(q[1],Math.max(q[0],x)),side=cast?Math.sign(cast.side):Math.random()<.5?-1:1,
   /* the same groups of singers as the plain notes (CHOIR_CAST): the later ones take the part's lag and pitch lean */
   lag=sg0.lag?cast&&gi===1?cl(cast.lag,sg0.lag):R(...sg0.lag):0,cents=sg0.cents?side*(cast?cl(Math.abs(cast.side),sg0.cents):R(...sg0.cents)):cast?cast.cents:0,
   tg=sungV?vowelTone(c,inst,sg0.alt?1-fw:fw,g):g;
   for(const[lay0,w0]of layers){const P0=run.map(x=>x.p+tr);const lay=sg0.alt&&this.samples[other(lay0)]&&P0.every(x=>this.keyIn(other(lay0),foldInto(x,this.sampleKeys[other(lay0)]),null))?other(lay0):lay0,set=this.samples[lay],ks=this.sampleKeys[lay]||[],w=w0*sg0.w;if(!set||!ks.length)continue;
    const P=run.map(x=>foldInto(x.p+tr,ks)),C=T.map((t,i)=>t+lag+(i?(Math.random()+Math.random()-1)*M.jit:0)),
     X=T.map((_,i)=>i?Math.min(R(...M.xf),.45*(T[i]-T[i-1])):0),ph=R(0,1.2);
    for(let i=0;i<N;i++){const k=(this.keyIn(lay,P[i],null)||{}).k,buf=set[k];if(!buf)continue;
     const tn=this.tuneOf(lay,k)||{offset:0,gain:1},src=c.createBufferSource(),up=c.createGain(),dn=c.createGain(),rt=q=>Math.pow(2,(q-k)/12),end1=i===N-1,
      a=i?C[i]-X[i]/2:C[0],fi=Math.max(.012,i?X[i]:Math.min(env.atk,(E[0]-T[0])/2)),z=end1?tEnd:Math.max(a+.002,C[i+1]-X[i+1]/2),fo=end1?0:X[i+1]*M.tail,
      pk=.5*lvl[i]*w*tn.gain*instTrim(inst)*Math.pow(10,R(-M.lv,M.lv)/20),body=tn.offset+(i?Math.max(.3,tn.body||0):0),lim=(tn.cut||buf.duration)-.35-(z+fo-a)*rt(P[i]);
     /* each note comes in where the singers would be by now, so a pitch that returns is not the same moment again */
     let off=body+(i?(a-C[0]+ph)*rt(P[i]):0);if(i&&off>lim)off=body+(off-body)%Math.max(.05,lim-body);
     src.buffer=buf;src.detune.value=cents+(i?R(-5,5):0);src.playbackRate.setValueAtTime(rt(i?P[i]-M.lean*(P[i]-P[i-1]):P[i]),a);if(i)src.playbackRate.linearRampToValueAtTime(rt(P[i]),a+R(.02,.045));
     if(end1&&tn.loop){const ls=tn.loop.start,le=tn.loop.end;if(off>le-.1)off=ls+(off-ls)%(le-ls-.1);if(!tn.cut){src.loop=true;src.loopStart=ls;src.loopEnd=le}}
     /* a cut recording that does not reach this far (cutSample): from where it does */
     if(tn.cut&&off+(z-a)*rt(P[i])>buf.duration)off=Math.max(tn.offset,buf.duration-.05-(z-a)*rt(P[i]));
     const out=src.loop?Infinity:a+(buf.duration-off)/rt(P[i]);let end;
     /* starts at 0: a gain's default is 1, and a source that begins one sample early would leak through at full level */
     up.gain.value=0;fade(up.gain,a,fi,q=>pk*Math.sin(q*Math.PI/2));
     if(end1){const rl=Math.max(env.rel,M.rel);up.gain.setTargetAtTime(0,Math.max(a+fi+.001,Math.min(tEnd,out-.15)),rl);end=Math.min(tEnd+5*rl,out)}
     else{const tp=Math.pow(10,-M.taper/20);dn.gain.setValueAtTime(1,a);dn.gain.linearRampToValueAtTime(tp,z);fade(dn.gain,z,fo,q=>tp*Math.cos(q*Math.PI/2));end=z+fo+.01}
     let hd=this.keyTone(src,lay,k,rt(P[i]));(RUN_EQ.sets[lay]?.[k]||[]).forEach((db,q)=>{if(!db)return;const h=c.createBiquadFilter();h.type='peaking';h.frequency.value=RUN_EQ.f[q];h.Q.value=RUN_EQ.q;h.gain.value=db;hd.connect(h);hd=h});
     hd.connect(up);up.connect(dn);dn.connect(tg);src.start(a,off);src.stopT=Math.min(end+.02,out);src.stop(src.stopT);oscs.push(src);stopAt=Math.max(stopAt,end)}}});
  if(!oscs.length){g.disconnect();if(sh)sh.disconnect();return false}
  const rv=this.gains[n.part].rv;if(rv&&N>=M.long){const lv=this.sendFor(n.part);rv.gain.setTargetAtTime(lv*M.rev,when,.08);rv.gain.setTargetAtTime(lv,E[N-2],.15)}
  this.melCov[n.part]={keys:new Set(run.slice(1).map(x=>x.s)),end:tEnd};
  const v={g,oscs,ped:null,xg:null,eg:null,eo:[],rel:null};this.voices.add(v);
  /* the voice is done when the recording that stops last ends: recordings now stop at different times, so not simply the last one made */
  const lastSrc=oscs.reduce((q,o)=>!q||o.stopT>q.stopT?o:q,null);lastSrc.onended=()=>{this.voices.delete(v);try{g.disconnect();if(sh)sh.disconnect()}catch(e){}};
  return true},
 /* the turn of note n: the vowels still to come and when each one starts, or null */
 glideOf(n,when,dur,inst,inst0,p){if(!GLIDE.on||!n.v2||inst0!=='choir'||dur<GLIDE.min)return null;
  const path=n.v2.filter(v=>{const k=this.sungSec(inst0,n.part,p,v);return k!==inst&&/^(ee|eh|oh|oo)_/.test(k)});if(!path.length)return null;
  const len=Math.min(GLIDE.len,dur*GLIDE.part),st=len/path.length;return{path,at:path.map((_,i)=>when+dur-len+i*st),xf:st*GLIDE.xf}},
 /* 復古電玩的一個音（chip.js）：voice() 先把 g 設成 0，模組的每一層自己管音量 */
 retroVoice(inst,n,f,when,dur,vel,g,oscs){g.gain.setValueAtTime(1,when);return HC.playNote(this.ctx,g,RETRO[inst],f,when,dur,vel,this.retroGap(n),oscs)},
 /* 同一聲部下一個音幾秒後開始（復古電玩的釋放在那裡切掉：一個聲道一次一個音）；同時開始的和弦音不算；null＝後面沒有 */
 retroGap(n){const ns=this.fl.notes;let lo=0,hi=ns.length;while(lo<hi){const m=(lo+hi)>>1;if(ns[m].s<=n.s)lo=m+1;else hi=m}
  for(let i=lo;i<ns.length&&i<lo+256;i++)if(ns[i].part===n.part)return(ns[i].s-n.s)/S.settings.tempo;return null},
 /* 各聲部的時間差（2026-12-24，播放器優化第 9 項）：聲部的起音固定晚幾毫秒（MIDI 音軌的文字事件「lag=10」，值寫在
    choir-player 的詮釋檔），像真的合唱團那樣不完全對齊。只在「表情」開著時用；譜面、歌詞和游標不動 */
 partLag(i){const pt=S.settings.expr&&this.song&&this.song.score&&this.song.score.parts[i];return pt&&pt.lag?pt.lag/1000:0},
 voice(n,when,dur){
  const c=this.ctx,dest=this.gains[n.part];if(!dest)return;if(this.partInst(n.part)==='drums')return this.drumVoice(n,when,dest);
  if(c.oneNote&&!c.inNote)return c.oneNote(()=>this.voice(n,when,dur));
  if(this.partInst(n.part)==='jazzkit')return this.kitVoice(n,when,dest);
  const inst0=baseOf(this.partInst(n.part)),p=n.p+trFor(this.song),inst=isChoir(inst0)?this.sungSec(inst0,n.part,p,n.vw):inst0;
  const se=SAMPLE_ENV[inst]||{},live=!!this.samples[inst],cast=live&&CHOIR_ENS.on&&CHOIR_CAST.on&&CHOIR_SEC.has(inst)?choirCast(this.song?this.song.id:'',n.part,n.ph||0):null,hu=live&&se.human?humanize(p,Math.random):live&&STRING_TONE.sets.has(inst)?bowedHumanize(Math.random):n.mo?{dt:0,vg:n.mo.vg}:cast?castHumanize(cast,Math.random):live&&CHOIR_ENS.on&&CHOIR_SEC.has(inst)?choirHumanize(Math.random):{dt:0,vg:1};when=Math.max(c.currentTime,when+hu.dt+(n.mo?0:this.partLag(n.part)));
  if(live&&!n.mo&&MELISMA.on&&CHOIR_SEC.has(inst)&&this.melisma(n,when,dur,inst,p,dest,cast))return;
  const nd=n.mo?n.mo.nd:dur,dic0=live&&CHOIR_SEC.has(inst)?dictionOf(this.fl.notes,n,n,nd):null,dic=n.mo?{...dic0,atk:n.mo.xf}:dic0,art=dic?{...(dic.atk?{atk:dic.atk}:{}),...(dic.rel?{rel:dic.rel}:{}),...(n.mo?{turn:n.mo.xf,nd,on:1}:{})}:{},choir=live&&CHOIR_SEC.has(inst)&&(REPEAT.on&&n.rep&&(art.rep=n.rep),true),lq=choir?lineOf(n,S.settings.tempo):0,fin=choir&&SUNG_LINE.on&&n.fin,fq=fin?Math.max(SUNG_LINE.end,lq):0;
  /* SUNG_LINE: `on` = how far into the open voice the note starts, `end` = the release of a last note */
  if(lq&&n.on&&!n.mo){const at=art.atk||.03;art.on=lq;art.atk=at+lq*Math.max(0,SUNG_LINE.atk-at)}if(fin)art.end=(.09+nd*.1)*(1-fq)+Math.min(SUNG_LINE.rel,.12+nd*.35)*fq;
  const solo=live&&SUSTAIN.has(inst)&&!CHOIR_SEC.has(inst)&&((this.song&&this.song.score&&this.song.score.parts[n.part])||{}).sing?soloMark(this.fl.notes,n):null;
  const f=440*Math.pow(2,(p-69)/12),g=c.createGain(),oscs=[],end=when+dur+(dic&&dic.cut!=null?-dic.cut:live&&SUSTAIN.has(inst)&&legatoNext(this.fl.notes,n)?(CHOIR_SEC.has(inst)?Math.min(LEGATO.lap,nd*CHOIR_PACE.lap):LEGATO.lap):fin?fq*Math.min(SUNG_LINE.hold,nd*.15):choir?lineTail(n,S.settings.tempo):0),v0=(n.g??velGain(n.v??.8))*(n.bu&&this.backBass(n.part)?n.bu:1),tv=n.gl!=null&&n.g?v0*n.gl/n.g:v0,vel=v0*hu.vg;
  const damp=live&&se.pedal?Math.max(end,when+(pedalUntil(this.fl.notes,n)-n.s)/S.settings.tempo):live&&se.ring?Math.max(end,when+se.ring):end;
  g.gain.value=0;g.gain.setValueAtTime(0,when);let out=n.mo?n.mo.bus:dest,sw=null;
  /* CC11 inside the note (n.sw from flatten): one more gain after the note, so the crossfade layer and the bass double follow it too */
  if(n.sw){sw=c.createGain();sw.gain.setValueAtTime(1,when);const tp=S.settings.tempo;for(const x of n.sw){const at=when+x.s/tp;if(at<when+dur)sw.gain.setTargetAtTime(x.r,at,SWELL.tc)}sw.connect(dest);out=sw}
  /* a tied-over suspension leans in when it starts to clash (n.lean from harmonyLean) */
  if(n.lean&&SUSTAIN.has(inst)){const lg=c.createGain(),at=when+n.lean.s/S.settings.tempo;lg.gain.setValueAtTime(1,when);if(at<when+dur)lg.gain.setTargetAtTime(n.lean.r,Math.max(when,at-LEAN.tc),LEAN.tc);lg.connect(out);out=lg}
  if(live&&CHOIR_SWELL.on&&CHOIR_SEC.has(inst)&&!n.sw&&!n.mo&&S.settings.expr&&dur>=CHOIR_SWELL.min){const W=CHOIR_SWELL,f=Math.min(1,(dur-W.min)/(W.full-W.min)),db=x=>Math.pow(10,x*f/20),sg=c.createGain();
   sg.gain.setValueAtTime(db(W.start),when);sg.gain.linearRampToValueAtTime(db(W.up),when+dur*W.peak);sg.gain.linearRampToValueAtTime(db(W.end),when+dur);sg.connect(out);out=sg}
  if(live&&inst==='piano'&&c.createStereoPanner){const pn=c.createStereoPanner();pn.pan.value=pitchPan(p);pn.connect(out);out=pn}
  /* the turn to the second vowel: this vowel fades out, the next one sings on from the same point of the chain */
  if(fin&&!n.sw&&!n.mo&&dur>.2){const e=c.createGain();e.gain.setValueAtTime(1,when+dur*SUNG_LINE.from);e.gain.linearRampToValueAtTime(Math.pow(10,fq*SUNG_LINE.db/20),when+dur);e.connect(out);out=e}
  /* a solo wind that sings: its loudness and tone as curves over the note (soloShape); the pitch goes onto the recording below */
  const shape=solo&&S.settings.expr?soloShape(dur,{...solo,p:n.p,v:n.v??.8,seed:n.s}):null;
  if(shape){const e=c.createGain(),h=c.createBiquadFilter();h.type='highshelf';h.frequency.value=SOLO.f;e.gain.setValueAtTime(shape.amp[0],when);e.gain.setValueCurveAtTime(shape.amp,when,dur);
   h.gain.setValueAtTime(shape.tone[0],when);h.gain.setValueCurveAtTime(shape.tone,when,dur);h.connect(e);e.connect(out);out=h}
  const gl=live?(n.mo?(n.mo.path.length?n.mo:null):this.glideOf(n,when,dur,inst,inst0,p)):null,bus=out;
  if(gl){const fg=c.createGain(),cv=new Float32Array(17).map((_,i)=>Math.cos(i/16*Math.PI/2));fg.gain.setValueAtTime(1,when);fg.gain.setValueCurveAtTime(cv,Math.max(when,gl.at[0]),gl.xf);fg.connect(out);out=fg;
   this.voice({...n,vw:gl.path[0],v2:null,cs:null,sw:null,lean:null,rep:0,mo:{bus,path:gl.path.slice(1),at:gl.at.slice(1),xf:gl.xf,vg:hu.vg,nd}},gl.at[0],when+dur-gl.at[0])}
  let sh=null;if(live&&CHOIR_SEC.has(inst)&&tv<CHOIR_SOFT.below){sh=c.createBiquadFilter();sh.type='highshelf';sh.frequency.value=CHOIR_SOFT.f;sh.gain.value=CHOIR_SOFT.db*Math.min(1,(CHOIR_SOFT.below-tv)/CHOIR_SOFT.span);sh.connect(out)}const tgt=live&&inst0==='choir'?vowelTone(c,inst,vowelW(inst,tv),sh||out):sh||out;g.connect(tgt);
  if(live&&se.pedal&&dest.res&&damp>end+.05)g.connect(dest.res);
  const osc=(type,freq,amp,det=0,target=g)=>{const o=c.createOscillator();o.type=type;o.frequency.value=freq;o.detune.value=det;
   if(amp!==1){const a=c.createGain();a.gain.value=amp;o.connect(a).connect(target)}else o.connect(target);oscs.push(o);return o};
  const lpf=(fr,q=.7)=>{const l=c.createBiquadFilter();l.type='lowpass';l.frequency.value=Math.min(8000,fr);l.Q.value=q;l.connect(g);return l};
  /* a low-pass whose cutoff moves from `a` to `b` (time constant tc): brightness that fades like a plucked or blown note */
  const sweep=(a,b,tc,q=.7)=>{const l=c.createBiquadFilter();l.type='lowpass';l.Q.value=q;l.frequency.setValueAtTime(Math.min(9000,a),when);l.frequency.setTargetAtTime(Math.min(9000,b),when,tc);l.connect(g);return l};
  /* a struck or plucked envelope: quick attack, natural decay of `dec` seconds, damped at the note's end after `rel` */
  const strike=(pk,dec,rel)=>{g.gain.linearRampToValueAtTime(pk,when+.004);g.gain.setTargetAtTime(0,when+.004,dec/3);if(rel!=null)g.gain.setTargetAtTime(0,end,rel)};
  const vib=(targets,rate,cents,delay=0)=>{const lfo=c.createOscillator(),lg=c.createGain();lfo.frequency.value=rate;lg.gain.setValueAtTime(0,when);lg.gain.linearRampToValueAtTime(cents,when+delay+.05);lfo.connect(lg);targets.forEach(t=>lg.connect(t.detune));oscs.push(lfo)};
  let stopAt=end+.5;
  const xl=live&&!shape&&XFADE[inst]?LAYERS[inst][LAYERS[inst].length-1][0]:null,xw=xl&&this.samples[xl]?xfadeOf(inst,tv):0;let xg=null,xStop=0;
  const dk=CHOIR_SEC.has(inst)?CHOIR_ENS:DESK,ens=live&&dk.on&&(dk===CHOIR_ENS||DESK.sets.has(inst)),drift=shape?{solo:1,skip:solo.from!=null||dur>=SOLO.min,atk:solo.from!=null?.035:dur>=SOLO.min?.07:.012,rel:solo.last?.09:.03,damp:solo.last?end:when+dur+SOLO.lap}:ens||dic?{...(ens?{cents:cast?cast.cents+(Math.random()*2-1)*CHOIR_CAST.wob:(Math.random()*2-1)*dk.drift}:{}),...art}:null,vm=ens?vel*dk.main:vel;
  const sp=live?(xw>0?this.sampleVoice(inst,p,vm*Math.cos(xw*Math.PI/2),when,end,g,oscs,damp,0,drift):this.sampleVoice(inst,p,vm,when,end,g,oscs,damp,XFADE[inst]?0:v0,drift)):0;
  if(sp&&xw>0){xg=c.createGain();xg.gain.value=0;xg.gain.setValueAtTime(0,when);xg.connect(out);xStop=this.sampleVoice(inst,p,vm*Math.sin(xw*Math.PI/2),when,end,xg,oscs,damp,1e9,drift);if(!xStop){xg.disconnect();xg=null}}
  if(sp&&shape)for(const o of oscs)if(o.playbackRate){const q=o.playbackRate.value;o.playbackRate.setValueAtTime(q*Math.pow(2,shape.cents[0]/1200),when);o.playbackRate.setValueCurveAtTime(shape.cents.map(x=>q*Math.pow(2,x/1200)),when,dur)}
  let eg=null,xe=null,eStop=0,eo=[];if(sp&&ens){const C=CHOIR_CAST,lag=n.mo?0:cast?Math.max(.004,cast.lag+(Math.random()+Math.random()-1)*C.lagNote):Array.isArray(dk.lag)?dk.lag[0]+Math.random()*(dk.lag[1]-dk.lag[0]):Math.random()*dk.lag,
    ec=cast?cast.side+(Math.random()*2-1)*C.wob:(dk.cents[0]+Math.random()*(dk.cents[1]-dk.cents[0]))*(Math.random()<.5?-1:1);eg=c.createGain();eg.gain.value=0;eg.gain.setValueAtTime(0,when);
   /* the second group's own colour (CHOIR_CAST.bright), then the vowel tone like the first group */
   let bs=null;if(cast&&Math.abs(cast.bright)>.05){bs=c.createBiquadFilter();bs.type='highshelf';bs.frequency.value=C.f;bs.gain.value=cast.bright;bs.connect(tgt);eg.connect(bs)}else eg.connect(tgt);
   /* in a choir the loud recording fades in for this group exactly as for the main one (2026-12-24, Vincent: some high Cs
      jumped out). It used to be picked by strength alone: from .84 up this group sang all loud while the main one had
      hardly begun to, 1-2 dB louder and brighter than the same note beside it. The strings' second desk still does */
   const dv={other:true,cents:ec,distinct:!!dk.distinct,...art},side=(v,lv,to)=>this.sampleVoice(inst,p,v,when+lag,end,to,eo,damp,lv,dv),xs=dk===CHOIR_ENS?xw:0;
   eStop=side(vel*dk.side*Math.cos(xs*Math.PI/2),dk===CHOIR_ENS&&XFADE[inst]?0:v0,eg);
   if(eStop&&xs>0){xe=c.createGain();xe.gain.value=0;xe.gain.setValueAtTime(0,when);xe.connect(bs||tgt);const z=side(vel*dk.side*Math.sin(xs*Math.PI/2),1e9,xe);if(z)eStop=Math.max(eStop,z);else{xe.disconnect();xe=null}}
   const off=()=>{eg.disconnect();if(xe)xe.disconnect();if(bs)bs.disconnect()};
   let left=eo.length;if(eStop)eo.forEach(o=>{o.start(when+lag,o.offsetSec||0);o.stop(eStop);o.onended=()=>{if(--left)return;try{off()}catch(e){}}});else{off();eg=null}}
  if(sp)stopAt=sp;else if(RETRO[inst0])stopAt=this.retroVoice(inst0,n,f,when,dur,vel,g,oscs);else switch(inst0){
  case 'piano':{osc('triangle',f,1);osc('sine',f*2,.28);osc('sine',f*3,.08);const pk=.34*vel,dec=Math.max(.5,2.6-f/500);
   g.gain.linearRampToValueAtTime(pk,when+.006);g.gain.setTargetAtTime(0,when+.006,dec/3);g.gain.setTargetAtTime(0,end,.07);break}
  case 'epiano':{const car=osc('sine',f,1),mod=c.createOscillator(),mg=c.createGain();mod.frequency.value=f;mg.gain.setValueAtTime(f*1.4,when);mg.gain.setTargetAtTime(f*.15,when,.25);mod.connect(mg).connect(car.frequency);oscs.push(mod);
   const pk=.3*vel;g.gain.linearRampToValueAtTime(pk,when+.004);g.gain.setTargetAtTime(0,when+.004,Math.max(.4,2-f/600)/2.5);g.gain.setTargetAtTime(0,end,.08);break}
  case 'organ_soft':case 'organ':{osc('sine',f,1);osc('sine',f*2,.45);osc('sine',f*4,.18);osc('sine',f*.5,.2);const pk=.2*vel;g.gain.linearRampToValueAtTime(pk,when+.02);g.gain.setValueAtTime(pk,end);g.gain.setTargetAtTime(0,end,.035);stopAt=end+.3;break}
  case 'violin':case 'viola':case 'cello':case 'strings':{const l=lpf(Math.min(4000,f*3.5)),a=osc('sawtooth',f,1,-9,l),b=osc('sawtooth',f,1,9,l);osc('sawtooth',f*.5,.35,0,l);vib([a,b],5.5,7,.25);
   const pk=.065*vel;g.gain.setTargetAtTime(pk,when,.07);g.gain.setTargetAtTime(0,end,.18);stopAt=end+1;break}
  case 'flute':{const a=osc('sine',f,1);osc('sine',f*2,.12);osc('triangle',f,.15);vib([a],5,8,.2);const pk=.2*vel;g.gain.setTargetAtTime(pk,when,.025);g.gain.setTargetAtTime(0,end,.06);stopAt=end+.4;break}
  case 'oboe':case 'bassoon':case 'clarinet':{const l=lpf(Math.min(3500,f*3),1);osc('square',f,1,0,l);osc('sine',f,.6,0,l);const pk=.1*vel;g.gain.setTargetAtTime(pk,when,.02);g.gain.setTargetAtTime(0,end,.05);stopAt=end+.4;break}
  case 'guitar':{const l=sweep(f*7,f*1.6,.12);osc('sawtooth',f,.5,0,l);osc('triangle',f,.7,3,l);strike(.26*vel,Math.max(.6,2.2-f/500),.09);stopAt=end+.5;break}
  case 'harp':{const l=sweep(f*5,f*2,.25);osc('triangle',f,1,0,l);osc('sine',f*2,.25,0,l);strike(.3*vel,Math.max(1,3.2-f/450),.35);stopAt=end+1.2;break}
  case 'glock':{osc('sine',f*2,1);osc('sine',f*2*2.76,.35);osc('sine',f*2*5.4,.15);strike(.17*vel,1.4,null);stopAt=when+2;break}
  case 'musicbox':{osc('sine',f*2,1);osc('sine',f*4,.25);osc('sine',f*6,.08);strike(.2*vel,.9,null);stopAt=when+1.4;break}
  case 'vibes':{const tr=c.createGain();tr.gain.value=.78;tr.connect(g);const lfo=c.createOscillator(),lg=c.createGain();lfo.frequency.value=5.2;lg.gain.value=.22;lfo.connect(lg).connect(tr.gain);oscs.push(lfo);
   osc('sine',f,1,0,tr);osc('sine',f*4,.12,0,tr);strike(.26*vel,Math.max(1.5,3.5-f/400),.3);stopAt=end+1;break}
  case 'trumpet':case 'horn':case 'trombone':case 'tuba':case 'brass':{const l=c.createBiquadFilter();l.type='lowpass';l.Q.value=1.2;l.frequency.setValueAtTime(f*1.2,when);l.frequency.linearRampToValueAtTime(Math.min(8000,f*6),when+.07);l.frequency.setTargetAtTime(Math.min(8000,f*3.6),when+.07,.15);l.connect(g);
   const a=osc('sawtooth',f,1,-4,l),b=osc('sawtooth',f,.8,5,l);vib([a,b],5,5,.4);const pk=.12*vel;g.gain.setTargetAtTime(pk,when,.035);g.gain.setTargetAtTime(pk*.85,when+.15,.3);g.gain.setTargetAtTime(0,end,.07);stopAt=end+.5;break}
  case 'sax':{const l=lpf(Math.min(4500,f*3.2),2.2),a=osc('sawtooth',f,.75,0,l),b=osc('square',f,.3,0,l);vib([a,b],5,13,.25);const pk=.15*vel;g.gain.setTargetAtTime(pk,when,.035);g.gain.setTargetAtTime(0,end,.07);stopAt=end+.5;break}
  case 'oo':{const l=lpf(f*2.2),a=osc('sine',f,1,0,l),b=osc('triangle',f,.4,4,l);vib([a,b],5.2,10,.3);const pk=.2*vel;g.gain.setTargetAtTime(pk,when,.06);g.gain.setTargetAtTime(0,end,.1);stopAt=end+.7;break}
  default:{const l=lpf(Math.min(3200,f*4.5),.8),o1=osc('sawtooth',f,1,-7,l),o2=osc('sawtooth',f,1,7,l);osc('sine',f,1.2,0,l);vib([o1,o2],5+Math.random()*.6,9,0);
   const pk=.085*vel;g.gain.setTargetAtTime(pk,when,.045);g.gain.setTargetAtTime(pk*.8,when+.25,.4);g.gain.setTargetAtTime(0,end,.08);stopAt=end+.7}
  }
  if(xStop)stopAt=Math.max(stopAt,xStop);if(eStop)stopAt=Math.max(stopAt,eStop);
  const dbl=BASS_DOUBLE[inst];let ped=null;if(sp&&dbl&&n.part===this.bass&&this.samples[dbl.set]&&p-12>=(dbl.lo??0)){ped=c.createGain();ped.gain.value=0;ped.gain.setValueAtTime(0,when);ped.connect(out);
   const s2=this.sampleVoice(dbl.set,p-12,vel*Math.pow(10,dbl.db/20)*instTrim(inst),when,end,ped,oscs,damp,v0);if(s2)stopAt=Math.max(stopAt,s2);else{ped.disconnect();ped=null}}
  const v={g,oscs,ped,xg,eg,xe,eo,rel:sp&&se.pedal?this.releaseVoice(p,v0,when,damp,out):null};this.voices.add(v);
  oscs.forEach(o=>{if(o.offsetSec)o.start(when,o.offsetSec);else o.start(when);o.stop(stopAt)});oscs[0].onended=()=>{this.voices.delete(v);try{g.disconnect();if(ped)ped.disconnect();if(xg)xg.disconnect();if(sw)sw.disconnect();if(sh)sh.disconnect()}catch(e){}}},
 /* one stroke of the drum kit (2026-12-25, Vincent「可以加上爵士鼓」): the recording of that GM pitch, played through at its
    own pitch whatever the song's key, as loud as the file writes it (the expression curve is for tunes: it would bury the
    hi-hat). A hair of speed and level scatter, so repeated strokes are not one recording over and over. A closed or pedalled
    hi-hat stops the open one. A pitch the kit does not have makes no sound.
    There is one recording of each stroke, so a soft one was a hard one turned down. With the text event `touch=1` in the
    drum track, strokes under KIT.soft also lose their top, more the softer they are (2026-12-26, Vincent「鼓點按表情優化」, C03) */
 kitVoice(n,when,dest){const set=this.samples.jazzkit,b=set&&set[n.p];if(!b)return;const c=this.ctx,src=c.createBufferSource(),g=c.createGain(),off=((this.sampleTune.jazzkit||{})[n.p]||{}).offset||0,rnd=()=>Math.random()*2-1;
  when=Math.max(c.currentTime,when);src.buffer=b;src.playbackRate.value=1+rnd()*.012;g.gain.value=KIT.level*Math.pow(n.v??.8,KIT.pow)*(1+rnd()*.06);const v0=n.v??.8,pt=v0<KIT.soft&&this.song&&this.song.score&&this.song.score.parts[n.part];
  if(pt&&pt.touch){const lp=c.createBiquadFilter();lp.type='lowpass';lp.Q.value=.5;lp.frequency.value=KIT.hz*Math.pow(v0/KIT.soft,KIT.dark);src.connect(lp);lp.connect(g)}else src.connect(g);
  g.connect(dest);
  const v={g,oscs:[src],ped:null,xg:null,eg:null,eo:[],rel:null};let stop=when+(b.duration-off)/.98;
  if(n.p===46){const x=this.fl.notes.find(m=>m.part===n.part&&m.s>n.s&&(m.p===42||m.p===44||m.p===46));if(x){const at=when+(x.s-n.s)/S.settings.tempo;g.gain.setValueAtTime(g.gain.value,at);g.gain.setTargetAtTime(0,at,.02);stop=Math.min(stop,at+.15)}}
  src.start(when,off);src.stop(stop);this.voices.add(v);src.onended=()=>{this.voices.delete(v);try{g.disconnect()}catch(e){}}},
 /* 打擊樂的一下（2026-12-17）：鼓組裡有這個音高（DRUM_KIT）就照原速播到取樣結束，不移調、不跟著移調，沒有就不出聲。
    各個鼓的音量在轉檔時排好（tools/vsco_percussion_to_samples.py），這裡不再逐鍵校音量 */
 drumVoice(n,when,dest){const set=this.samples.drums,k=DRUM_KIT[n.p],b=set&&k&&set[k];if(!b)return;
  const c=this.ctx,src=c.createBufferSource(),g=c.createGain(),off=((this.sampleTune.drums||{})[k]||{}).offset||0;when=Math.max(c.currentTime,when);
  src.buffer=b;g.gain.value=.5*velGain(n.v??.8);src.connect(g);g.connect(dest);src.start(when,off);src.stop(when+Math.max(.05,b.duration-off));
  const v={g,oscs:[src],ped:null,xg:null,eg:null,eo:[],rel:null};this.voices.add(v);src.onended=()=>{this.voices.delete(v);try{g.disconnect()}catch(e){}}},
 stopVoices(){if(!this.ctx)return;this.melCov={};const t=this.ctx.currentTime;
  for(const v of this.voices){try{for(const a of [v.g.gain,v.ped&&v.ped.gain,v.xg&&v.xg.gain,v.eg&&v.eg.gain,v.xe&&v.xe.gain])if(a){if(a.cancelAndHoldAtTime)a.cancelAndHoldAtTime(t);else a.cancelScheduledValues(t);a.setTargetAtTime(0,t,.02)}v.oscs.concat(v.eo||[]).forEach(o=>{try{o.stop(t+.12)}catch(e){}});if(v.rel)try{v.rel.stop(t)}catch(e){}}catch(e){}}
  this.voices.clear()},
 ended(){this.halt();if(this.take){this.take.over();this.lock(false);this.keepAlive(false);UI.player();return}this.pos=0;const q=this.queue;
  if(q.i<q.ids.length-1)this.playIndex(q.i+1,0);
  else if(S.settings.repeat)this.playIndex(0,0);
  else{this.lock(false);this.keepAlive(false);UI.player()}},
 playQueue(ids,i,name){this.queue={ids:ids.slice(),i,name:name||''};this.playIndex(i,0)},
 playIndex(i,guard){const q=this.queue;if(!q.ids.length)return;if(guard>q.ids.length){toast('歌單裡的詩歌都沒有音樂');this.pause();return}
  i=(i+q.ids.length)%q.ids.length;q.i=i;const s=getSong(q.ids[i]);
  /* 音樂還沒到：先在這次點按裡把聲音打開（iPhone 只認點按當下），取到再播。中途按了別的（asking 換掉）就算了 */
  if(waitsMusic(s)){this.halt();this.ensure();const ask=this.asking=MUSIC.need(s).then(ok=>{if(this.asking!==ask||this.queue!==q)return;this.asking=null;if(ok||!waitsMusic(s))this.playIndex(i,guard);else{UI.player();toast(MUSIC.LOST)}});return}
  if(!s||!hasScore(s)){if(q.ids.length===1){if(s)this.load(s);toast('這首詩歌暫無音樂');return}return this.playIndex(i+1,guard+1)}
  const was=this.song;this.load(s);this.cued();media();UI.followSong(was,s)},
 next(){if(this.queue.ids.length>1)this.playIndex(this.queue.i+1,0);else{this.cue=true;this.seek(0)}},
 prev(){if(this.now()>3||this.queue.ids.length<2){this.cue=true;this.seek(0)}else this.playIndex(this.queue.i-1,0)},
 async lock(on){try{if(on&&!this.wake&&navigator.wakeLock){this.wake=await navigator.wakeLock.request('screen');this.wake.addEventListener('release',()=>this.wake=null)}else if(!on&&this.wake){await this.wake.release();this.wake=null}}catch(e){this.wake=null}}
};
/* Notes are scheduled by a 30 ms timer a third of a beat ahead. In the background (another app, screen locked)
   iOS / Android throttle or freeze timers, the scheduler falls behind and the rhythm drags, skips or bunches up.
   So leaving the page pauses (position and voice settings kept); the user resumes with Play. With 背景播放 on and the
   song's file ready, the file plays on instead (audio-file.js).
   The AudioContext is dropped too — even when already paused — because iOS interrupts it on every trip to the
   background, and after a few interruptions it cannot be resumed reliably; Play builds a fresh one. */
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='hidden'){if(AF&&!P.take&&AF.hide()){if(P.file)P.dropCtx();return}if(P.playing){P.pause();P.bgPaused=true}P.dropCtx();return}
 if(P.bgPaused){P.bgPaused=false;toast(S.settings.bg&&AF?'背景播放還沒準備好，已先暫停，按播放繼續':'切到其他 App 或分頁時已自動暫停，按播放繼續')}});
function media(){try{if(!('mediaSession' in navigator)||!P.song)return;
 navigator.mediaSession.metadata=new MediaMetadata({title:titleOf(P.song),artist:HT('合唱分部練唱'),album:P.queue.name||''});
 navigator.mediaSession.setActionHandler('play',()=>P.cued());navigator.mediaSession.setActionHandler('pause',()=>P.pause());
 navigator.mediaSession.setActionHandler('nexttrack',()=>P.next());navigator.mediaSession.setActionHandler('previoustrack',()=>P.prev());navigator.mediaSession.setActionHandler('stop',()=>P.stop())}catch(e){}}
let rafOn=false;
function loop(){if(rafOn)return;rafOn=true;const f=()=>{UI.progress();Score.playhead();if(P.playing)requestAnimationFrame(f);else{rafOn=false;UI.progress();Score.playhead()}};requestAnimationFrame(f)}
/* 這首歌的聲部設定，load() 也用它。選過伴奏切換的話，有伴奏的歌沿用那個選擇；逐個聲部調過的歌保留自己的 */
function mixOf(s){const ps=getScore(s).parts,n=ps.length,m=P.mixes[s.id],x=m&&m.enabled.length===n?m:{enabled:Array(n).fill(true),vol:Array(n).fill(1),pinst:Array(n).fill('')},b=P.back?backSplit(ps):null;
 return b&&backIs(b,x.enabled)?{...x,enabled:backOn(b,P.back)}:x}
if(HA)AF=HA.attach({P,S,melNext,pedalUntil,getScore:s=>getScore(s),getSong:id=>getSong(id),hasScore:s=>hasScore(s),waitMusic:s=>waitsMusic(s)&&!s.musicLost&&!!MUSIC.need(s),trFor:s=>trFor(s),rateFor:s=>rateFor(s),mixOf,roomKey:()=>roomKey(),
 wetNow:()=>reverbWet(S.settings.reverb),media:()=>media(),loop:()=>loop(),player:()=>UI.player(),changed:()=>UI.bgStatus()});
if(AF&&!AF.ok)AF=null;
if(HR)REC=HR.attach({P,S,sheet:h=>sheet(h),closeSheet:()=>closeSheet(),titleOf:s=>titleOf(s),save:()=>save.st(),fmt:t=>fmt(t)});
if(HTN&&HR)TUNE=HTN.attach({P,S,dock:$('#dock'),mic:HR.micOf(P),closeIcon:IC.x,save:()=>save.st(),tr:()=>trFor(P.song),
 parts:()=>{const ps=getScore(P.song).parts,l=ps.map((p,i)=>({i,name:p.name,on:!!P.enabled[i],mine:isMine(p.name,S.settings.mine),n:isPianoPart(ps,i)?0:p.notes.length})).filter(p=>p.n);return l},
 bar:t=>Score.model&&Score.songId===P.song.id&&Score.svg&&Score.svg.isConnected?Score.barPhrase(Score.barOf(t)):''});

/* ---------- MIDI file import ---------- */
function decodeText(bytes){for(const enc of ['utf-8','big5','gbk']){try{return new TextDecoder(enc,{fatal:true}).decode(bytes)}catch(e){}}return String.fromCharCode(...bytes)}
/* the vowel each note sings, from the track's lyric events ("syllable|vowel" at the note's start); a note without one
   (inside a melisma) keeps the vowel before it. The third field also carries the word's stress: ' on a stressed
   syllable, ` on an unstressed one (n.st, WORD in expression.js). No lyric events: no vowels, the choir sings ah as before,
   unless the track carries the text event `vowel=oo` (or ee, eh, oh): then the whole part is sung on that vowel, with
   breaths, joins and dynamics as on ah (2026-12-25, Vincent on 705「人聲改成嗚」) */
function withVowels(ns,lyr){if(!lyr)return ns;let cur=null;for(const n of ns){const x=lyr[n.t0];if(x!=null){const f=String(x).split('|'),v=f[1];const mk=f[2]||'';n.lb=mk.replace(/['`]/g,'');if(mk.includes("'"))n.st=1;else if(mk.includes('`'))n.st=-1;const cs=onsetOf(f[0]);if(cs)n.cs=cs;cur=CHOIR_VOWELS.includes(v)||v==='ah'?v:cur}if(cur)n.vw=cur}return ns}
/* sung vowels for the hymns (2026-12-16, Vincent: 詩歌本依歌詞換母音): the hymn MIDIs carry no lyric events, so the
   choir sang every hymn on ah. The catalog's `sung` (data/songs/sung.json, made by scripts/hymnal/sung.py from the
   first verse of lyricsCht, only for the hymns whose words line up with the melody) gives each syllable as
   [start in beats, vowel a e i o u (ah eh ee oh oo), first consonant p f l v (DICTION)] and `e`, where the melody
   ends. Every note of every part sings the vowel of the syllable sounding at its start, so a held or extra note keeps
   it; a note that starts with a syllable takes its consonant and ends a melisma run (n.sy). The hymn MIDIs are played
   in, so the parts start a syllable up to about 0.06 beat apart: a note within SUNG_SNAP.tol beats (at most `part` of
   the gap to the next or previous syllable) of a syllable start sings that syllable. No lyric mark (n.lb) is set:
   breaths, phrasing and dynamics stay those of a song without lyrics. Parts that already have lyric vowels, and
   notes outside the melody's span, are left alone */
/* a hymn syllable's first consonant (2026-12-16, Vincent: 382's bass broke up): a Chinese stop (b d g z zh j...) took the
   English stop's cut, a 40 ms hole before the syllable; the low voices' recordings take about 0.2 s to come back to
   full voice, so each one left a 10-15 dB gap. Hymns are sung legato through their initials: a stop or a fricative
   only starts its syllable a little crisper (hp, hf: attack only, the legato overlap stays), liquids and vowels as
   without lyrics */
const SUNG_CS={p:'hp',f:'hf'};
const SUNG_V={a:'ah',e:'eh',i:'ee',o:'oh',u:'oo'},SUNG_SNAP={tol:.1,part:.4};
/* the second vowel of a compound final (2026-12-22, backlog #56, Vincent「試做字內母音漸變」): a syllable was one steady vowel,
   so 愛 (ai) stayed "ah". sung.json's 4th item names where the final ends: i (ai ei), o (ao), u (ou). Singers hold
   the main vowel and turn to the second only at the end; the vowels it passes through are listed here, so ai goes
   ah → eh → ee instead of blending two far-apart mouths. The part's last note of the syllable turns (n.v2) */
const SUNG_GLIDE={i:{a:['eh','ee'],e:['ee']},o:{a:['oh']},u:{o:['oo']}};
function applySung(sc,sg){const s=sg&&Array.isArray(sg.s)?sg.s:null;if(!sc||!s||!s.length)return sc;
 const BR=(sg.b||[]).filter(k=>k+1<s.length);
 const tolAt=k=>Math.min(SUNG_SNAP.tol,SUNG_SNAP.part*Math.min(k>0?s[k][0]-s[k-1][0]:1/0,k+1<s.length?s[k+1][0]-s[k][0]:1/0));
 for(const pt of sc.parts){if(pt.notes.some(n=>n.vw||n.lb!=null))continue;const last={};
  for(const n of pt.notes){let lo=0,hi=s.length-1;
   while(lo<hi){const m=(lo+hi+1)>>1;if(s[m][0]<=n.t)lo=m;else hi=m-1}
   let k=lo,on=Math.abs(s[k][0]-n.t)<=tolAt(k);
   if(k+1<s.length&&s[k+1][0]-n.t<=tolAt(k+1)&&(!on||s[k+1][0]-n.t<n.t-s[k][0])){k++;on=true}
   if(n.t<s[0][0]&&!on||n.t>=sg.e-SUNG_SNAP.tol)continue;
   const x=s[k];n.vw=SUNG_V[x[1]]||'ah';if(on){n.sy=1;if(x[2]&&SUNG_CS[x[2]])n.cs=SUNG_CS[x[2]]}
   if(x[3]){const l=last[k];if(!l||n.t>l[0].t)last[k]=[n];else if(n.t===l[0].t)l.push(n)}}
  /* n.le: the part's last note in a lyric line (sg.b), over before the next line starts; it may have begun on an earlier
     syllable (a lower part holding one note through the last words). A note that sounds on into the next line is no
     ending; the note before it is one only if it sings the line's last syllable (the part comes in early for the next line) */
  BR.forEach((k,i)=>{const t0=i?s[BR[i-1]+1][0]:s[0][0],t1=s[k+1][0],tol=SUNG_SNAP.tol,all=pt.notes.filter(n=>n.t>=t0-tol&&n.t<t1-tol),
    ns=all.filter(n=>n.t+n.d<=t1+tol),t=Math.max(...ns.map(n=>n.t));
   if(ns.length&&(ns.length===all.length||t>=s[k][0]-tol))for(const n of ns)if(n.t===t)n.le=1});
  for(const k in last){const v2=(SUNG_GLIDE[s[k][3]]||{})[s[k][1]];if(v2)for(const n of last[k])n.v2=v2}}
 return sc}
function parseMidi(buf,gm){
 const d=new DataView(buf),u8=new Uint8Array(buf);let p=0;
 const str=(at,n)=>String.fromCharCode(...u8.slice(at,at+n));
 if(str(0,4)!=='MThd')throw new Error('這不是有效的 MIDI 檔');
 const hl=d.getUint32(4),ntr=d.getUint16(10),div=d.getUint16(12);
 if(div&0x8000)throw new Error('不支援 SMPTE 時間格式的 MIDI');
 p=8+hl;const tracks=[],tempos=[],tsl=[],ksl=[],pcs=[];const hemi=[];let ts=null,ks=null,swing=0;
 for(let ti=0;ti<ntr&&p+8<=u8.length;ti++){
  const id=str(p,4),len=d.getUint32(p+4);p+=8;const end=Math.min(p+len,u8.length);
  if(id!=='MTrk'){p=end;continue}
  let tick=0,rs=0;const tr={name:'',notes:[],cc:{},lyr:null},open={};
  const vlq=()=>{let v=0,b;do{b=u8[p++];v=(v*128)+(b&0x7f)}while(b&0x80&&p<end);return v};
  while(p<end){
   tick+=vlq();let st=u8[p];
   if(st<0x80)st=rs;else{p++;if(st<0xF0)rs=st}
   if(st===0xFF){const type=u8[p++],l=vlq();
    if(type===3&&!tr.name)tr.name=decodeText(u8.slice(p,p+l)).trim();
    else if(type===1){const s=decodeText(u8.slice(p,p+l)),x=/^lag=(\d{1,2})$/.exec(s),v=/^vowel=(\w+)$/.exec(s);const mx=/^mix=(-?\d{1,2}(?:\.\d)?)$/.exec(s);if(mx)(tr.mix=tr.mix||[]).push({tick,db:+mx[1]});const vx=/^voices=(-?\d{1,2}(?:\.\d)?)$/.exec(s);if(vx)(tr.voices=tr.voices||[]).push({tick,db:+vx[1]});if(s==='touch=1')tr.touch=1;if(s==='sing=1')tr.sing=1;const sg=/^swing=(\d{2})$/.exec(s);if(sg&&+sg[1]>50&&+sg[1]<=75)swing=+sg[1]/100;if(x)tr.lag=+x[1];if(v&&CHOIR_VOWELS.includes(v[1]))tr.vowel=v[1]}
    else if(type===6){if(decodeText(u8.slice(p,p+l))==='hemiola')hemi.push(tick)}
    else if(type===5)(tr.lyr||(tr.lyr={}))[tick]=decodeText(u8.slice(p,p+l));
    else if(type===0x51)tempos.push({tick,us:(u8[p]<<16)|(u8[p+1]<<8)|u8[p+2]});
    else if(type===0x58){tsl.push({tick,n:u8[p],dd:1<<u8[p+1]});if(!ts)ts={n:u8[p],dd:1<<u8[p+1]}}
    else if(type===0x59){ksl.push({tick,ks:d.getInt8(p)});if(ks==null)ks=d.getInt8(p)}
    p+=l}
   else if(st===0xF0||st===0xF7){const l=vlq();p+=l}
   else{const hi=st&0xF0,ch=st&15;
    if(hi===0xC0||hi===0xD0){if(hi===0xC0&&gm)pcs.push({tick,ch,pg:u8[p]&127});p++}
    else{const a=u8[p++],b=u8[p++],k=ch*128+a;
     if(hi===0xB0){if(a===11)(tr.cc[ch]=tr.cc[ch]||[]).push({tick,v:b})}
     else if(hi===0x90&&b>0)(open[k]=open[k]||[]).push({tick,v:b});
     else if(hi===0x80||hi===0x90){const o=open[k]&&open[k].shift();if(o)tr.notes.push({ch,p:a,t0:o.tick,t1:tick,v:o.v})}}}
  }
  for(const k in open)for(const o of open[k])tr.notes.push({ch:Math.floor(k/128),p:k%128,t0:o.tick,t1:tick,v:o.v});
  tracks.push(tr);p=end;
 }
 const parts=[];
 /* channel 10 (percussion) is left out, except a track named 爵士鼓: the drum kit accompaniment (2026-12-25) */
 tracks.forEach(tr=>{if(/爵士鼓/.test(tr.name||''))tr.notes.forEach(n=>{if(n.ch===9)n.ch=16})});
 pcs.sort((a,b)=>a.tick-b.tick);const pgAt=(ch,t)=>{let v=null;for(const e of pcs){if(e.tick>t)break;if(e.ch===ch)v=e.pg}return v};
 tracks.forEach(tr=>{const by={},gp={};tr.notes.forEach(n=>{if(gm){const pg=n.ch===9?null:pgAt(n.ch,n.t0),k=n.ch+':'+(pg??'');gp[k]={ch:n.ch,pg};(by[k]=by[k]||[]).push(n)}else if(n.ch!==9)(by[n.ch]=by[n.ch]||[]).push(n)});
  const chs=Object.keys(by),nch=gm?new Set(chs.map(k=>gp[k].ch)).size:chs.length;
  chs.forEach(k=>{const g=gm?gp[k]:null,c=g?g.ch:+k,multi=!!g&&g.pg!=null&&chs.some(x=>x!==k&&gp[x].ch===c);parts.push({name:tr.name?(nch>1?tr.name+' '+(c+1):tr.name)+(multi?`（音色 ${g.pg+1}）`:''):'',
   ...(g?(c===9?{drum:true}:g.pg!=null?{gm:g.pg}:{}):{}),
   notes:withVowels(by[k].sort((a,b)=>a.t0-b.t0||b.p-a.p),tr.lyr).map(n=>({t:n.t0/div,d:Math.max(.05,(n.t1-n.t0)/div),p:n.p,v:n.v/127,...(n.vw||tr.vowel?{vw:n.vw||tr.vowel}:{}),...(n.lb!=null?{lb:n.lb}:{}),...(n.st?{st:n.st}:{}),...(n.cs?{cs:n.cs}:{})})),
   ...(tr.lag?{lag:tr.lag}:{}),...(tr.mix?{mix:tr.mix.map(e=>({t:e.tick/div,db:e.db}))}:{}),...(tr.voices?{voices:tr.voices.map(e=>({t:e.tick/div,db:e.db}))}:{}),...(tr.touch?{touch:1}:{}),...(tr.sing?{sing:1}:{}),
   ...(tr.cc[c]?{cc11:tr.cc[c].map(e=>({t:e.tick/div,v:e.v}))}:{})})})});
 if(!parts.length)throw new Error('這個 MIDI 檔裡沒有音符');
 parts.forEach((pt,i)=>{if(!pt.name||/^(instrument|track)\s*\d*$/i.test(pt.name))pt.name=pt.drum?'打擊樂':'聲部 '+(i+1)});
 tempos.sort((a,b)=>a.tick-b.tick);
 /* several tempos on one tick: the last one is what plays (toSec looks up the last entry at or before a beat), so keep
    only that one. Before, 101 wrote 60 then 75 at beat 0 and the page called 60 the original tempo while 75 played
    (and the printed score says ♩=75); 142 of the MIDI files do this, mostly 70 then 69.96 (2026-11-21 critique, item 5) */
 for(let i=tempos.length-1;i>0;i--)if(tempos[i-1].tick===tempos[i].tick)tempos.splice(i-1,1);
 const tempo=tempos.length?tempos.map(t=>({b:t.tick/div,bpm:Math.round(6e7/t.us*100)/100})):[{b:0,bpm:120}];
 /* key and meter changes: one entry per change, in beats (duplicates across tracks dropped) */
 const changes=(list,same)=>{const out=[];list.sort((a,b)=>a.tick-b.tick).forEach(e=>{const last=out[out.length-1];
  if(last&&last.tick===e.tick)out[out.length-1]=e;else if(!last||!same(last,e))out.push(e)});return out};
 const meterMap=changes(tsl,(a,b)=>a.n===b.n&&a.dd===b.dd).map(e=>({b:e.tick/div,top:e.n,unit:e.dd}));
 const keyMap=changes(ksl,(a,b)=>a.ks===b.ks).map(e=>({b:e.tick/div,ks:Math.max(-7,Math.min(7,e.ks))}));
 return{tempo,bpm:tempo[0].bpm,beats:ts?ts.n*4/ts.dd:4,beatUnit:ts?ts.dd:4,tsTop:ts?ts.n:4,ks:ks??0,meterMap,keyMap,...(swing?{swing}:{}),...(hemi.length?{hemi:[...new Set(hemi)].sort((a,b)=>a-b).map(k=>k/div)}:{}),parts};
}

/* ---------- score renderer (SVG staff notation from note data) ---------- */
/* Clefs and accidentals are placed by their ink box in the bundled Noto Music font (fonts/NotoMusic-Regular.ttf;
   it draws the F clef wholly above the baseline). The boxes are read from the font file, in em above/below the
   baseline: canvas measureText is not used, because Safari reports a different box than it draws (306 on iPhone:
   bass clef half a space too high, sharps a third of a space too low). */
const NOTO_INK={'\u{1D122}':[.900,-.101],'♯':[.509,.247],'♭':[.615,.055],'♮':[.486,.221]};
const musicInk=(ch,size)=>{const b=NOTO_INK[ch];return b?{asc:b[0]*size,desc:b[1]*size}:null};
/* baseline y that puts the glyph's ink centre at cy (or its ink bottom at bottom, for flats) */
const inkCentre=(ch,size,cy,fallback)=>{const m=musicInk(ch,size);return m?cy+(m.asc-m.desc)/2:fallback};
const inkBottom=(ch,size,bottom,fallback)=>{const m=musicInk(ch,size);return m?bottom-m.desc:fallback};
/* numbered notation (簡譜, movable do: 1 is the major tonic of the key signature, so a minor key rests on 6). Chromatic
   notes are spelled as the staff spells them (DEG below). 1 sits in the octave that needs the fewest dots for the top
   voice, from the F below middle C to the B above it (C05–C07 print the same numbers); the bass staff reads an octave
   lower, and a key change takes the nearest 1. tr: the transposition already in the notes, so dots stay put when it moves */
const NUM=[[1,0],[1,1],[2,0],[3,-1],[3,0],[4,0],[4,1],[5,0],[5,1],[6,0],[7,-1],[7,0]];
const dohOf=(notes,ks,tr)=>{let best=null;for(let d=71;d>=53;d--){if((((d+tr-7*ks)%12)+12)%12)continue;const c=notes.reduce((a,n)=>a+Math.abs(Math.floor((n.p-tr-d)/12)),0);if(!best||c<best.c)best={c,d}}return best.d+tr};
const numOf=(p,doh)=>{const [n,a]=NUM[(((p-doh)%12)+12)%12];return{n,a,o:Math.floor((p-doh)/12)}};
const Score={sys:null,svg:null,songId:null,
 render(m,el,songId){
  const z=S.settings.zoom,s=7*z,W=Math.max(260,el.clientWidth-16),ks=m.ks||0,color=S.settings.color;
  const all=m.parts.map((pt,i)=>({i,pt,avg:pt.notes.reduce((a,n)=>a+n.p,0)/(pt.notes.length||1)})).filter((x,_,a)=>x.pt.notes.length&&(!x.pt.drum||a.every(y=>y.pt.drum)));
  /* four voices with a piano accompaniment: the piano is not drawn (isPianoPart), but still counts for where the song
     starts, ends and has its bars. (choir-player's copy script looks for the line above and the start of this comment) */
  const sung=all.filter(x=>!isPianoPart(m.parts,x.i)),parts=sung.length?sung:all;
  /* four voices: S/A always on the treble staff, T/B on the bass staff; otherwise split by range */
  if(parts.length===4)parts.slice().sort((a,b)=>b.avg-a.avg).forEach((x,j)=>x.staff=j<2?0:1);
  else parts.forEach(x=>x.staff=x.avg>=59?0:1);
  const staffs=[0,1].filter(k=>parts.some(x=>x.staff===k));
  staffs.forEach(k=>{const ps=parts.filter(x=>x.staff===k).sort((a,b)=>b.avg-a.avg);ps.forEach((x,j)=>x.stem=ps.length===1?0:(j<ps.length/2?-1:1))});
  /* 1/12-beat grid: covers 8ths, 16ths and triplets, and absorbs the small timing drift of performed MIDI */
  const q=v=>Math.round(v*12)/12;
  /* key and meter in force at any beat (MIDI files may change either mid-song) */
  const keyMap=(m.keyMap&&m.keyMap.length?m.keyMap:[{b:0,ks}]).slice().sort((a,b)=>a.b-b.b);
  const ksAt=t=>{let k=keyMap[0].ks;for(const e of keyMap)if(e.b<=t+1e-6)k=e.ks;return k};
  const accOf=k=>{const a=Array(7).fill(0);if(k>0)[3,0,4,1,5,2,6].slice(0,k).forEach(l=>a[l]=1);if(k<0)[6,2,5,1,4,0,3].slice(0,-k).forEach(l=>a[l]=-1);return a};
  /* spell a pitch in the key: chromatic notes as #1, b3, #4, #5, b7 of the major key (the last two are the
     relative minor's raised 6th/7th); never a double accidental */
  const NATPC=[0,2,4,5,7,9,11],DEG=[[0,0],[0,1],[1,0],[2,-1],[2,0],[3,0],[3,1],[4,0],[4,1],[5,0],[6,-1],[6,0]];
  const SH=[[0,0],[0,1],[1,0],[1,1],[2,0],[3,0],[3,1],[4,0],[4,1],[5,0],[5,1],[6,0]],FL=[[0,0],[1,-1],[1,0],[2,-1],[2,0],[3,0],[4,-1],[4,0],[5,-1],[5,0],[6,-1],[6,0]];
  const spell=(p,k)=>{const pc=((p%12)+12)%12,T=((7*k)%12+12)%12,tl=((4*k)%7+7)%7,[ls]=DEG[(pc-T+12)%12];
   let l=(tl+ls)%7,a=((pc-NATPC[l])%12+18)%12-6;if(Math.abs(a)>1)[l,a]=(k<0?FL:SH)[pc];
   const o=Math.floor((p-a)/12)-1;return{step:l+7*o,l,a}};
  const meters=(m.meterMap&&m.meterMap.length?m.meterMap:[{b:0,top:m.tsTop||m.beats||4,unit:m.beatUnit||4}])
   .map(x=>({b:x.b,top:x.top,unit:x.unit,len:x.top*4/x.unit,grp:(x.unit===8&&x.top%3===0&&x.top>3)?1.5:x.unit===2?2:1})).sort((a,b)=>a.b-b.b);
  const meterAt=t=>{let r=meters[0];for(const e of meters)if(e.b<=t+1e-6)r=e;return r};
  const ons=new Map(),on=t=>{t=q(t);if(!ons.has(t))ons.set(t,{t,ev:[],bar:false,acc:false});return ons.get(t)};
  let endT=0;all.forEach(x=>x.pt.notes.forEach(n=>endT=Math.max(endT,n.t+n.d)));endT=q(endT);
  /* MIDI stores performed lengths (often ~75% of the written value, leaving a breath gap).
     For notation, a note that ends shortly before the voice's next onset is shown as lasting until it. */
  const dispDur=notes=>{const ts=[...new Set(notes.map(n=>q(n.t)))].sort((a,b)=>a-b),idx=new Map(ts.map((t,i)=>[t,i]));
   return notes.map(n=>{const t=q(n.t),t2=ts[idx.get(t)+1];
    if(t2==null)return Math.max(.25,Math.round(n.d*2+.2)/2);
    const ioi=t2-t,gap=t2-(t+n.d);return gap<=Math.max(.26,ioi*.34)?ioi:n.d})};
  const DDS=new Map(parts.map(x=>[x,dispDur(x.pt.notes)]));
  parts.forEach(x=>{const dds=DDS.get(x);x.pt.notes.forEach((n,ni)=>endT=Math.max(endT,q(q(n.t)+Math.max(1/6,dds[ni]))))});
  // barlines
  let bars=m.bars,off=0;
  if(!bars){const bpb=meters[0].len,lim=meters.length>1?meters[1].b:Infinity;
   /* find the pickup: the bar offset that puts the most note-length on downbeats */
   const score=o=>{let sc=0;for(const x of all)for(const n of x.pt.notes){if(n.t>=lim)continue;const ph=(((q(n.t)-o)%bpb)+bpb)%bpb;if(ph<1e-3||bpb-ph<1e-3)sc+=n.d}return sc};
   const s0=score(0);let best=s0*1.2;if(meters.length===1)for(let o=.25;o<bpb-1e-6;o+=.25){const sc=score(o);if(sc>best){best=sc;off=o}}
   const bl=new Set();meters.forEach((mt,i)=>{const end=i+1<meters.length?meters[i+1].b:endT;if(i)bl.add(q(mt.b));
    for(let b=i?mt.b+mt.len:(off>1e-6?off:mt.len);b<end-1e-6;b+=mt.len)bl.add(q(b))});
   bars=[...bl]}
  else off=((bars[0]||0)%meters[0].grp+meters[0].grp)%meters[0].grp;
  /* the song starts at its first note: whole silent bars before it are dropped and the bar holding it is a pickup */
  const songStart=Math.min(...all.map(x=>q(x.pt.notes[0].t)));
  bars=bars.map(q).filter(b=>b>songStart+1e-6&&b<endT-1e-6).sort((a,b)=>a-b);
  const barStarts=[0,...bars],barIdx=t=>{let lo=0,hi=barStarts.length-1;while(lo<hi){const mid=(lo+hi+1)>>1;if(barStarts[mid]<=t+1e-6)lo=mid;else hi=mid-1}return lo};
  const barEnd=i=>i+1<barStarts.length?barStarts[i+1]:endT;
  /* a bar's beat grid: the pickup bar is counted back from its end */
  const beatStart=i=>i===0?(bars.length?bars[0]-meterAt(0).len:0):barStarts[i];
  bars.forEach(b=>on(b).bar=true);
  /* bar numbers as engraved: a pickup is bar 0, so the first full bar is bar 1 */
  const barFirst=bars.length&&bars[0]-songStart<meterAt(songStart).len-1e-6?0:1;
  /* written values, in twelfths of a beat: whole..16th, dotted, and triplet values */
  const VAL=[[72,'w',1,0],[48,'w',0,0],[36,'h',1,0],[24,'h',0,0],[18,'q',1,0],[16,'h',0,1],[12,'q',0,0],[9,'e',1,0],[8,'q',0,1],[6,'e',0,0],[4,'e',0,1],[3,'s',0,0],[2,'s',0,1]];
  /* fewest tied pieces for a length (triplet pieces cost a little more); a stray 1/12 is dropped */
  const decomp=(()=>{const memo=new Map();const f=u=>{if(u<=0)return Object.assign([],{cost:0});if(memo.has(u))return memo.get(u);let best=null,bc=1e9;
    for(const v of VAL){if(v[0]>u)continue;const r=f(u-v[0]);if(!r)continue;const c=r.cost+1+(v[3]?.6:0);if(c<bc){bc=c;best=Object.assign([v,...r],{cost:c})}}
    if(!best&&u===1)best=Object.assign([],{cost:2});memo.set(u,best);return best};return t=>{const r=f(Math.round(t*12));return(r||[]).slice().sort((a,b)=>b[0]-a[0])}})();
  /* a note becomes tied pieces: split at barlines, then into writable values */
  const pieces=(t,len)=>{const out=[];let a=t;const end=t+len;while(a<end-1e-6){const bi=barIdx(a),b=Math.min(end,bi+1<barStarts.length?barStarts[bi+1]:Infinity);if(b<=a+1e-6)break;
    for(const v of decomp(b-a)){out.push({t:a,dd:v[0]/12,v});a=q(a+v[0]/12)}a=q(b)}return out};
  /* rests: split at beats, then into writable values */
  const restPieces=(a,b,bi)=>{const out=[],g=meterAt(a).grp,bs=beatStart(bi);let x=a;
   while(x<b-1e-6){const nb=Math.min(b,q(bs+(Math.floor((x-bs)/g+1e-6)+1)*g));if(nb<=x+1e-6)break;for(const v of decomp(nb-x)){out.push({t:x,dd:v[0]/12,v});x=q(x+v[0]/12)}x=nb}return out};
  parts.forEach(x=>{const dds=DDS.get(x),segs=[];
   x.pt.notes.forEach((n,ni)=>{const t=q(n.t),next=x.pt.notes[ni+1];
    /* a performed length (not stretched to the next onset) is snapped to the onset's grid: straight or triplet */
    const ext=next&&Math.abs(q(t+dds[ni])-q(next.t))<1e-6,trip=Math.abs(t*4-Math.round(t*4))>1e-6&&Math.abs(t*3-Math.round(t*3))<1e-6;
    let dd=ext?Math.round(dds[ni]*12)/12:Math.max(trip?1/3:.25,Math.round(dds[ni]*(trip?3:4))/(trip?3:4));
    if(next&&q(next.t)>t+1e-6)dd=Math.min(dd,q(next.t)-t);dd=Math.max(1/6,dd);
    const ps=pieces(t,dd);ps.forEach((pc,j)=>{const ev={x,n,ni,sp:null,dd:pc.dd,v:pc.v,cont:j>0,tieTo:j+1<ps.length?ps[j+1].t:(n.tie&&next?q(next.t):null)};
     on(pc.t).ev.push(ev);segs.push({t:pc.t,e:q(pc.t+pc.dd)})})});
   // rests fill what the voice leaves silent in each bar (a whole bar silent: one bar rest)
   segs.sort((a,b)=>a.t-b.t);let si=0;
   for(let bi=0;bi<barStarts.length;bi++){const b0=Math.max(barStarts[bi],songStart),b1=barEnd(bi);if(b1-b0<1e-6)continue;let cur=b0,any=false;
    const gap=(a,b)=>{if(b-a>=.25-1e-6)restPieces(a,b,bi).forEach(r=>on(r.t).ev.push({x,rest:true,dd:r.dd,v:r.v}))};
    while(si<segs.length&&segs[si].t<b1-1e-6){const sg=segs[si++];any=true;gap(cur,sg.t);cur=Math.max(cur,sg.e)}
    if(!any&&(bi>0||b1-b0>=meterAt(b0).len-1e-6)){on(b0).ev.push({x,rest:true,bar:true,dd:b1-b0,v:[48,'w',0,0]});continue}
    gap(cur,b1)}});
  const L=[...ons.values()].sort((a,b)=>a.t-b.t);
  /* accidentals: written when they differ from what is already in force on that line or space of the staff in this bar
     (key signature, or an earlier accidental in the bar); a note tied over keeps its pitch and shows none */
  const inForce=new Map();
  for(const o of L){const k_=ksAt(o.t),ka=accOf(k_),bi=barIdx(o.t);
   for(const e of o.ev){if(e.rest)continue;e.sp=spell(e.n.p,k_);if(e.cont){e.acc=false;continue}
    const key=e.x.staff+':'+bi+':'+e.sp.step,cur=inForce.has(key)?inForce.get(key):ka[e.sp.l];
    e.acc=e.sp.a!==cur;if(e.acc){inForce.set(key,e.sp.a);o.acc=true}}}
  // key and meter changes are drawn after the barline where they happen
  keyMap.slice(1).forEach(c=>{const o=ons.get(q(c.b));if(o)o.kc={from:ksAt(c.b-1e-3),to:c.ks}});
  meters.slice(1).forEach(c=>{const o=ons.get(q(c.b));if(o)o.mc=c});
  const kcN=kc=>{const a=accOf(kc.from),b=accOf(kc.to);let nat=0;for(let l=0;l<7;l++)if(a[l]&&a[l]!==b[l])nat++;return nat+Math.abs(kc.to)};
  L.forEach((o,i)=>{const nt=i+1<L.length?L[i+1].t:endT,dt=Math.max(.125,nt-o.t);
   o.kcW=o.kc?kcN(o.kc)*1.05*s+.6*s:0;o.mcW=o.mc?3.1*s:0;
   o.pre0=(o.acc?1.2*s:0)+o.mcW;o.pre=(o.bar?1.4*s:0)+o.kcW+o.mcW+(o.acc?1.2*s:0);o.w=o.ev.length?s*(1.9+2.5*Math.sqrt(dt)):s*1.2});
  const keyW=k=>Math.abs(k)*1.05*s+(k?.6*s:0),showTS=m.beats>0;
  /* accidental on staff position cy: sharp and natural centred on it, flat with its bowl on it (ink bottom half a space below) */
  const accY=(g,size,cy,off)=>g==='♭'?inkBottom(g,size,cy+.55*s,cy+off):inkCentre(g,size,cy,cy+off);
  const systems=[];let cur;
  /* how far a line's note spacing may tighten to take one more bar: none on wide screens; on a phone 0.65, because at
     full spacing a 390px phone fitted about one bar a line (median 1.3 over 210 songs) and a 16-bar hymn ran 2,500px.
     Only the gaps after notes tighten; heads, accidentals and barline room keep their size */
  const kMin=W<500?.65:1;
  const start=(first,t)=>{const k=ksAt(t);cur={ons:[],ks:k,hdr:3.4*s+keyW(k)+(first&&showTS?2.4*s:0)+.8*s,fixed:0,flex:0};cur.fixed=cur.hdr;systems.push(cur)};
  const push=o=>{cur.fixed+=cur.ons.length?o.pre:o.pre0;cur.flex+=o.w;cur.ons.push(o)};
  start(true,0);
  for(const o of L){
   if(cur.ons.length&&cur.fixed+o.pre+kMin*(cur.flex+o.w)>W-s){let bi=-1;for(let j=cur.ons.length-1;j>0;j--)if(cur.ons[j].bar){bi=j;break}
    const moved=bi>cur.ons.length*.35?cur.ons.splice(bi):[];start(false,moved.length?moved[0].t:o.t);moved.forEach(push)}
   push(o)}
  /* numbers stand in rows, as printed: the upper voices of a staff above it, the lower ones below, clear of each line's
     own stems. ink(sy,k): how far (in px) notes reach above and below staff k on that line */
  const nums=S.settings.nums,nf=Math.max(12,1.9*s),rowH=1.5*nf,upV=k=>parts.filter(x=>x.staff===k&&x.stem<=0).sort((a,b)=>b.avg-a.avg),loV=k=>parts.filter(x=>x.staff===k&&x.stem>0).sort((a,b)=>b.avg-a.avg);
  const doh0=dohOf((parts.slice().sort((a,b)=>b.avg-a.avg)[0]||{pt:{notes:[]}}).pt.notes,ksAt(0),m.trBy||0);
  const dohAt=(t,k)=>doh0+((7*(ksAt(t)-ksAt(0))%12+18)%12+12)%12-6-(k?12:0);
  const ink=(sy,k)=>{let up=1.5*s,dn=1.5*s;for(const o of sy.ons)for(const e of o.ev){if(e.rest||e.x.staff!==k)continue;const y=((k===0?38:26)-e.sp.step)*s/2,d=e.x.stem||(y<=2*s?1:-1);
    up=Math.max(up,-(y-(d<0&&e.v[1]!=='w'?4.2*s:1.6*s)));dn=Math.max(dn,y+(d>0&&e.v[1]!=='w'?4.2*s:1.6*s)-4*s)}return{up,dn}};
  let top=3.6*s,gap=6.4*s,bot=4.2*s;
  if(nums)systems.forEach(sy=>{sy.ink={};staffs.forEach(k=>sy.ink[k]=ink(sy,k));const f=staffs[0],l=staffs[staffs.length-1];
   top=Math.max(top,sy.ink[f].up+upV(f).length*rowH+.6*s);bot=Math.max(bot,sy.ink[l].dn+loV(l).length*rowH+1.2*s);
   if(f!==l)gap=Math.max(gap,sy.ink[f].dn+(loV(f).length+upV(l).length)*rowH+sy.ink[l].up+.4*s)});
  const staffH=4*s,sysH=top+staffH+(staffs.length>1?gap+staffH:0)+bot;
  // positions
  systems.forEach((sy,si)=>{let sw=0,sp=0;sy.ons.forEach((o,j)=>{sw+=o.w;sp+=j?o.pre:o.pre0});
   const last=si===systems.length-1;let k=last?Math.min(1,(W-s-sy.hdr-sp)/sw):(W-s-sy.hdr-sp)/sw;if(!(k>0)||k>1.9)k=last?1:Math.min(1.9,Math.max(.6,k||1));
   let x=sy.hdr;sy.xs=[];sy.barX=[];sy.y0=si*sysH;
   sy.ons.forEach((o,j)=>{const pre=j?o.pre:o.pre0;if(j&&o.bar)sy.barX.push(x+.35*s);o.preX=x+(j&&o.bar?1.2*s:0);o.first=!j;x+=pre;o.x=x;sy.xs.push([o.t,o.x]);x+=o.w*k});
   sy.endX=last?Math.min(W,x+.2*s):W;sy.t0=sy.ons.length?sy.ons[0].t:0});
  systems.forEach((sy,si)=>sy.t1=si+1<systems.length?systems[si+1].t0:endT);
  /* bar edges [beat, x] of each line, for tapping a bar and shading the practice loop: the line's start (after the
     clef), every barline on it, the line's end */
  systems.forEach(sy=>{const inner=bars.filter(b=>b>sy.t0+1e-6&&b<sy.t1-1e-6);
   sy.edges=[[sy.t0,Math.max(2,sy.hdr-.6*s)],...(inner.length===sy.barX.length?inner.map((b,i)=>[b,sy.barX[i]]):[]),[sy.t1,sy.endX]]});
  // draw
  const out=[],col=x=>color?`var(--voice-${x.i%6})`:'var(--ink)',model=[];
  const H=systems.length*sysH;
  const sharpT=[38,35,39,36,33,37,34],flatT=[34,37,33,36,32,35,31];
  /* beams join notes within one beat (a dotted quarter in compound time, a half in cut time) */
  const beatOf=t=>{const bi=barIdx(t),g=meterAt(t).grp;return bi*1000+Math.floor((t-beatStart(bi))/g+1e-6)};
  let st={},yOf=null;
  /* draws a key signature (with naturals cancelling the old one) and returns the x after it */
  const keySig=(k,ks_,x0,from)=>{let x=x0;
   if(from!=null){const a=accOf(from),b=accOf(ks_),order=from>0?sharpT:flatT;
    order.forEach(stp=>{const l=((stp%7)+7)%7;if(a[l]&&a[l]!==b[l]){const step=k===0?stp:stp-14;
     out.push(`<text x="${x}" y="${accY('♮',2.4*s,yOf(k,step),.8*s)}" font-size="${2.4*s}" fill="var(--ink)" font-family="var(--f-music)">♮</text>`);x+=1.05*s}})}
   (ks_>0?sharpT:flatT).slice(0,Math.abs(ks_)).forEach(stp=>{const step=k===0?stp:stp-14;
    out.push(`<text x="${x}" y="${accY(ks_>0?'♯':'♭',2.4*s,yOf(k,step),ks_>0?.85*s:.6*s)}" font-size="${2.4*s}" fill="var(--ink)" font-family="var(--f-music)">${ks_>0?'♯':'♭'}</text>`);x+=1.05*s});
   return x};
  const timeSig=(k,tx,top_,unit_)=>out.push(`<text x="${tx}" y="${st[k]+1.85*s}" text-anchor="middle" font-family="var(--f-display)" font-weight="700" font-size="${2.5*s}" fill="var(--ink)">${top_}</text><text x="${tx}" y="${st[k]+3.85*s}" text-anchor="middle" font-family="var(--f-display)" font-weight="700" font-size="${2.5*s}" fill="var(--ink)">${unit_}</text>`);
  systems.forEach((sy,si)=>{
   st={};let yy=sy.y0+top;staffs.forEach(k=>{st[k]=yy;yy+=staffH+gap});
   yOf=(k,step)=>k===0?st[0]+(38-step)*s/2:st[1]+(26-step)*s/2;
   const yTop=st[staffs[0]],yBot=st[staffs[staffs.length-1]]+staffH;sy.yTop=yTop;sy.yBot=yBot;
   /* the bar number at the start of every line but the first, as printed hymnals do: so "from bar 9" can be found */
   if(si>0)out.push(`<text class="barno" x="${.5*s}" y="${yTop-1.9*s}" font-family="var(--f-display)" font-size="${1.3*s}" fill="var(--ink-2)">${barIdx(sy.t0)+barFirst}</text>`);
   staffs.forEach(k=>{for(let l=0;l<5;l++)out.push(`<line x1="2" x2="${sy.endX}" y1="${st[k]+l*s}" y2="${st[k]+l*s}" stroke="var(--ink-2)" stroke-width="${Math.max(.7,.11*s)}"/>`);
    /* G clef: Noto Music ink runs 1.334em above to .398em below the baseline; with the baseline on the bottom line
       the curl sits on the G line and the clef spans about 1.3 spaces above to 1.6 below the staff, as engraved */
    out.push(k===0?`<text x="${.5*s}" y="${st[0]+4*s}" font-family="var(--f-music)" font-size="${4*s}" fill="var(--ink)">\u{1D11E}</text>`
                  :`<text x="${.55*s}" y="${inkCentre('\u{1D122}',4*s,st[1]+1.6*s,st[1]+1*s)}" font-family="var(--f-music)" font-size="${4*s}" fill="var(--ink)">\u{1D122}</text>`);
    const base=3.6*s;keySig(k,sy.ks,base,null);
    if(si===0&&showTS)timeSig(k,base+keyW(sy.ks)+.9*s,meters[0].top,meters[0].unit);
    // key and meter changes inside this system
    for(const o of sy.ons){let x=o.preX;
     if(o.kc&&!o.first){x=keySig(k,o.kc.to,x,o.kc.from)+.6*s}
     if(o.mc)timeSig(k,x+1.1*s,o.mc.top,o.mc.unit)}
   });
   out.push(`<line x1="2" x2="2" y1="${yTop}" y2="${yBot}" stroke="var(--ink)" stroke-width="${.16*s}"/>`);
   sy.barX.forEach(bx=>out.push(`<line x1="${bx}" x2="${bx}" y1="${yTop}" y2="${yBot}" stroke="var(--ink)" stroke-width="${.13*s}"/>`));
   const last=si===systems.length-1;
   out.push(`<line x1="${sy.endX-(last?.7*s:0)}" x2="${sy.endX-(last?.7*s:0)}" y1="${yTop}" y2="${yBot}" stroke="var(--ink)" stroke-width="${.13*s}"/>`);
   if(last)out.push(`<rect x="${sy.endX-.45*s}" y="${yTop}" width="${.45*s}" height="${yBot-yTop}" fill="var(--ink)"/>`);
   /* a number: its accidental to the left, octave dots above or below */
   if(nums)staffs.forEach(k=>[upV(k),loV(k)].forEach((vs,low)=>vs.forEach((x,j)=>{
    const cy=low?st[k]+staffH+sy.ink[k].dn+(j+.5)*rowH:st[k]-sy.ink[k].up-(vs.length-j-.5)*rowH,c=col(x);
    for(const o of sy.ons)for(const e of o.ev){if(e.rest||e.cont||e.x!==x)continue;const u=numOf(e.n.p,dohAt(o.t,k));
     out.push(`<text class="num" x="${o.x.toFixed(1)}" y="${(cy+.36*nf).toFixed(1)}" text-anchor="middle" font-size="${nf}" fill="${c}">${u.n}</text>`);
     if(u.a)out.push(`<text x="${(o.x-.32*nf).toFixed(1)}" y="${(cy+.1*nf).toFixed(1)}" text-anchor="end" font-size="${.85*nf}" fill="${c}" font-family="var(--f-music)">${u.a>0?'♯':'♭'}</text>`);
     for(let q_=0;q_<Math.abs(u.o);q_++)out.push(`<circle cx="${o.x.toFixed(1)}" cy="${(cy+(u.o>0?-1:1)*(.54+.2*q_)*nf).toFixed(1)}" r="${.075*nf}" fill="${c}"/>`)}})));
   // notes and rests: heads, dots, ties and ledger lines first; stems, flags and beams per voice afterwards
   /* rests are drawn as shapes (no font dependence), in staff spaces around a centre cy:
      whole hangs from the line above cy, half sits on cy, the others are centred on it */
   const RS={w:{ink:[-1,-.5]},h:{ink:[-.5,0]},q:{ink:[-1.5,1.5]},e:{ink:[-.75,1]},s:{ink:[-1.2,1.6]}};
   const restShape=(kind,x0,cy,c)=>{const P=(px,py)=>`${(x0+px*s).toFixed(2)} ${(cy+py*s).toFixed(2)}`;
    if(kind==='w'||kind==='h'){const y0=kind==='w'?cy-s:cy-.5*s;return `<rect x="${x0-.6*s}" y="${y0}" width="${1.2*s}" height="${.5*s}" fill="${c}"/><line x1="${x0-.95*s}" x2="${x0+.95*s}" y1="${kind==='w'?y0:y0+.5*s}" y2="${kind==='w'?y0:y0+.5*s}" stroke="${c}" stroke-width="${.12*s}"/>`}
    if(kind==='q')return `<path d="M${P(-.3,-1.5)} L${P(.3,-.75)} L${P(-.25,0)} L${P(.3,.75)}" fill="none" stroke="${c}" stroke-width="${.32*s}" stroke-linejoin="bevel"/><path d="M${P(.3,.75)} Q${P(-.55,.45)} ${P(-.05,1.5)}" fill="none" stroke="${c}" stroke-width="${.22*s}" stroke-linecap="round"/>`;
    const flag=(dy,sx)=>`<circle cx="${(x0+(sx-.25)*s).toFixed(2)}" cy="${(cy+(dy+.05)*s).toFixed(2)}" r="${.24*s}" fill="${c}"/><path d="M${P(sx-.3,dy+.15)} Q${P(sx+.05,dy+.35)} ${P(sx+.45,dy-.1)}" fill="none" stroke="${c}" stroke-width="${.15*s}"/>`;
    if(kind==='e')return flag(-.6,-.1)+`<line x1="${(x0+.35*s).toFixed(2)}" y1="${(cy-.7*s).toFixed(2)}" x2="${(x0-.15*s).toFixed(2)}" y2="${(cy+s).toFixed(2)}" stroke="${c}" stroke-width="${.15*s}"/>`;
    return flag(-.95,0)+flag(.05,-.25)+`<line x1="${(x0+.45*s).toFixed(2)}" y1="${(cy-1.05*s).toFixed(2)}" x2="${(x0-.25*s).toFixed(2)}" y2="${(cy+1.6*s).toFixed(2)}" stroke="${c}" stroke-width="${.15*s}"/>`};
   /* a voice resting alone on a shared staff moves a space off the middle (two if the other voice rests too);
      two voices resting alike share one rest in the middle */
   const sameRest=(e,f)=>f!==e&&f.rest&&f.x.staff===e.x.staff&&f.x!==e.x&&f.v[1]===e.v[1]&&f.v[2]===e.v[2]&&Math.abs(f.dd-e.dd)<1e-6;
   const drawRest=(e,o)=>{const x=e.x,k=x.staff,[,kind,dot]=e.v,mates=o.ev.filter(f=>sameRest(e,f));
    const merged=mates.length>0;if(merged&&mates.some(f=>o.ev.indexOf(f)<o.ev.indexOf(e))){model.push({part:x.i,t:o.t,rest:true,kind,dot,trip:e.v[3],dd:e.dd,bar:!!e.bar});return}
    const c=merged?'var(--ink-2)':col(x);
    const shift=merged?0:x.stem*(o.ev.some(f=>f!==e&&f.rest&&f.x.staff===k&&f.x!==x)?2:1);
    let cy=(k===0?st[0]:st[1])+2*s+shift*s;const rx=e.bar?o.x+1.2*s:o.x;
    /* keep clear of other voices' notes at this moment: move away from the middle a space at a time */
    const ink=RS[kind].ink,others=o.ev.filter(f=>!f.rest&&f.x!==x&&f.x.staff===k).map(f=>yOf(k,f.sp.step)),dir=x.stem<0?-1:1;
    for(let g=0;g<8&&others.some(oy=>oy>cy+ink[0]*s-.55*s&&oy<cy+ink[1]*s+.55*s);g++)cy+=dir*s;
    out.push(`<g opacity=".85">${restShape(kind,rx,cy,c)}</g>`);
    if(dot)out.push(`<circle cx="${rx+1.1*s}" cy="${cy-.5*s}" r="${.2*s}" fill="${c}"/>`);
    model.push({part:x.i,t:o.t,rest:true,kind,dot,trip:e.v[3],dd:e.dd,bar:!!e.bar})};
   const stems=[];
   for(const o of sy.ons){
    for(const e of o.ev){
     if(e.rest){drawRest(e,o);continue}
     const {x,n,sp}=e,k=x.staff,step=sp.step,y=yOf(k,step),c=col(x);
     const [,kind,dot,trip]=e.v;
     const mid=k===0?34:22;let dir=x.stem===0?(step>=mid?1:-1):x.stem;
     let hx=o.x;
     if(o.ev.some(f=>f!==e&&!f.rest&&f.x.staff===k&&Math.abs(f.sp.step-step)===1)&&dir===-1)hx+=1.25*s;
     const lo=k===0?30:18,hi=k===0?38:26;
     for(let ls=lo-2;ls>=step;ls-=2)out.push(`<line x1="${hx-1.05*s}" x2="${hx+1.05*s}" y1="${yOf(k,ls)}" y2="${yOf(k,ls)}" stroke="var(--ink-2)" stroke-width="${.12*s}"/>`);
     for(let ls=hi+2;ls<=step;ls+=2)out.push(`<line x1="${hx-1.05*s}" x2="${hx+1.05*s}" y1="${yOf(k,ls)}" y2="${yOf(k,ls)}" stroke="var(--ink-2)" stroke-width="${.12*s}"/>`);
     if(e.acc){const ag=sp.a===1?'♯':sp.a===-1?'♭':'♮';out.push(`<text x="${hx-1.15*s}" y="${accY(ag,2.3*s,y,.8*s)}" text-anchor="end" font-size="${2.3*s}" fill="${c}" font-family="var(--f-music)">${ag}</text>`)}
     const hollow=kind==='w'||kind==='h';
     if(kind==='w')out.push(`<ellipse cx="${hx}" cy="${y}" rx="${.8*s}" ry="${.5*s}" fill="var(--surface)" stroke="${c}" stroke-width="${.22*s}"/>`);
     else out.push(`<ellipse cx="${hx}" cy="${y}" rx="${.64*s}" ry="${.45*s}" transform="rotate(-22 ${hx} ${y})" fill="${hollow?'var(--surface)':c}" stroke="${c}" stroke-width="${hollow?.2*s:.05*s}"/>`);
     if(kind!=='w')stems.push({part:x.i,c,hx,y,dir,kind,trip,t:o.t});
     model.push({part:x.i,t:o.t,p:n.p,staff:k,step,acc:e.acc?sp.a:null,kind,dot,trip,dd:e.dd,cont:e.cont,tieTo:e.tieTo,num:numOf(n.p,dohAt(o.t,k))});
     if(dot){const onLine=((k===0?38:26)-step)%2===0;out.push(`<circle cx="${hx+1.15*s}" cy="${y-(onLine?s/2:0)}" r="${.2*s}" fill="${c}"/>`)}
     if(e.cont&&o.first){const yy2=y+(dir<0?.9*s:-.9*s),x1=hx-(o.mc?1.3:2.2)*s;out.push(`<path d="M${x1} ${yy2} Q ${(x1+hx-.75*s)/2} ${yy2+(dir<0?.8*s:-.8*s)} ${hx-.75*s} ${yy2}" fill="none" stroke="${c}" stroke-width="${.15*s}"/>`)}
     if(e.tieTo!=null){let x2=sy.endX-.6*s;const o2=ons.get(e.tieTo);if(o2&&sy.ons.includes(o2))x2=o2.x-.75*s;
      const yy2=y+(dir<0?.9*s:-.9*s),bend=dir<0?1.1*s:-1.1*s;
      out.push(`<path d="M${hx+.7*s} ${yy2} Q ${(hx+x2)/2} ${yy2+bend} ${x2} ${yy2}" fill="none" stroke="${c}" stroke-width="${.15*s}"/>`)}
    }
   }
   const line=(x1,y1,x2,y2,c,w)=>out.push(`<line x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}" stroke="${c}" stroke-width="${w}"/>`);
   const SL=3.4*s,beamW=.5*s,beamGap=.8*s;
   const trips=new Set(),trip3=(mx,my,c)=>{const k=Math.round(mx/(1.5*s));if(trips.has(k))return;trips.add(k);out.push(`<text x="${mx}" y="${my}" text-anchor="middle" font-family="var(--f-display)" font-style="italic" font-weight="700" font-size="${1.7*s}" fill="${c}">3</text>`)};
   const byPart=new Map();stems.forEach(st=>{if(!byPart.has(st.part))byPart.set(st.part,[]);byPart.get(st.part).push(st)});
   for(const list of byPart.values()){
    const byT=new Map();list.forEach(st=>{if(!byT.has(st.t))byT.set(st.t,[]);byT.get(st.t).push(st)});
    const chords=[...byT.values()].map(g=>{const dir=g[0].dir,ys=g.map(v=>v.y);
     return{t:g[0].t,dir,c:g[0].c,kind:g[0].kind,trip:g[0].trip,hx:Math.min(...g.map(v=>v.hx)),yHi:Math.min(...ys),yLo:Math.max(...ys)}}).sort((a,b)=>a.t-b.t);
    const single=ch=>{const sx=ch.dir<0?ch.hx+.58*s:ch.hx-.58*s,y0=ch.dir<0?ch.yLo:ch.yHi,y2=ch.dir<0?ch.yHi-SL:ch.yLo+SL;
     line(sx,y0,sx,y2,ch.c,.13*s);
     const nf=ch.kind==='e'?1:ch.kind==='s'?2:0;for(let fi=0;fi<nf;fi++){const fy=y2-ch.dir*fi*.9*s;
      out.push(ch.dir<0?`<path d="M${sx} ${fy} q ${.25*s} ${1.3*s} ${1.3*s} ${2.1*s} q ${.3*s} ${.5*s} ${-.1*s} ${1.3*s}" fill="none" stroke="${ch.c}" stroke-width="${.16*s}"/>`
                       :`<path d="M${sx} ${fy} q ${.25*s} ${-1.3*s} ${1.3*s} ${-2.1*s} q ${.3*s} ${-.5*s} ${-.1*s} ${-1.3*s}" fill="none" stroke="${ch.c}" stroke-width="${.16*s}"/>`)}};
    const beam=g=>{const up=g.filter(ch=>ch.dir<0).length>=g.length/2,dir=up?-1:1;
     const xs=g.map(ch=>up?ch.hx+.58*s:ch.hx-.58*s),req=g.map(ch=>up?ch.yHi-SL:ch.yLo+SL);
     const x0=xs[0],dx=xs[xs.length-1]-x0||1;let slope=(req[req.length-1]-req[0])/dx;const lim=1.2*s/dx;slope=Math.max(-lim,Math.min(lim,slope));
     let a0=up?Math.min(...req.map((r,i)=>r-slope*(xs[i]-x0))):Math.max(...req.map((r,i)=>r-slope*(xs[i]-x0)));
     const by=x=>a0+slope*(x-x0),c=g[0].c;
     g.forEach((ch,i)=>line(xs[i],up?ch.yLo:ch.yHi,xs[i],by(xs[i]),c,.13*s));
     const bar=(xa,xb,lvl)=>{const o=-dir*lvl*beamGap,ya=by(xa)+o,yb=by(xb)+o,th=up?beamW:-beamW;
      out.push(`<path d="M${xa} ${ya} L${xb} ${yb} L${xb} ${yb+th} L${xa} ${ya+th}Z" fill="${c}"/>`)};
     bar(xs[0],xs[xs.length-1],0);
     for(let i=0;i<g.length;i++)if(g[i].kind==='s'){
      if(i+1<g.length&&g[i+1].kind==='s'){bar(xs[i],xs[i+1],1)}
      else if(!(i>0&&g[i-1].kind==='s')){const xb=i+1<g.length?xs[i]+1.3*s:xs[i]-1.3*s;bar(Math.min(xs[i],xb),Math.max(xs[i],xb),1)}}
     if(g.every(ch=>ch.trip)){const mx=(xs[0]+xs[xs.length-1])/2,my=by(mx)+(up?-1.1*s:2.1*s);
      trip3(mx,my,c)}};
    let i=0;
    while(i<chords.length){const ch=chords[i];
     if(ch.kind==='e'||ch.kind==='s'){const bt=beatOf(ch.t);let j=i+1;
      while(j<chords.length&&(chords[j].kind==='e'||chords[j].kind==='s')&&beatOf(chords[j].t)===bt&&chords[j].t-chords[j-1].t<=.51)j++;
      if(j-i>=2){beam(chords.slice(i,j));i=j;continue}}
     if(ch.trip&&ch.kind!=='e'&&ch.kind!=='s'){let j=i;while(j<chords.length&&j-i<3&&chords[j].trip&&chords[j].kind===ch.kind)j++;
      const g=chords.slice(i,j);g.forEach(single);
      if(g.length===3){const up=g[1].dir<0,m=g[1],mx=m.hx+(up?.58*s:-.58*s),my=up?Math.min(...g.map(c=>c.yHi))-SL-.9*s:Math.max(...g.map(c=>c.yLo))+SL+2*s;
       trip3(mx,my,m.c)}
      i=j;continue}
     single(ch);i++}
   }
  });
  el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="自動產生的五線譜${nums?'，附簡譜':''}">${out.join('')}<rect id="ph" x="-10" y="0" width="${Math.max(2,.3*s)}" height="10" rx="1" fill="var(--gold)" opacity=".85"/></svg>`;
  /* what was engraved, note by note: used by the notation checks in tests */
  this.model={notes:model,bars,ks,keyMap,meters,off,endT,staffs,songStart,barStarts,barFirst};
  this.sys=systems;this.sysH=sysH;this.svgW=W;this.svg=el.querySelector('svg');this.songId=songId;this.lastSys=-1;this.playhead();this.marks();
 },
 /* bars for tapping and the practice loop (2026-12-02). Bar i (0-based) is numbered i+barFirst; bar 0 starts at beat 0,
    so a practice loop on it keeps a pickup's lead-in. Playing the song from the top (no loop) starts just before the
    first note instead (P.leadIn, 2026-12-20) */
 barCount(){return this.model?this.model.barStarts.length:0},
 barNo(i){return i+this.model.barFirst},
 /* what a person reads for bar i: the pickup (numbered 0) says 弱起, because the first line carries no bar number
    and a 0 in the practice-loop list matched nothing on the page (2026-12-05) */
 barLabel(i){const n=this.barNo(i);return n?String(n):'弱起'},
 barPhrase(i){const n=this.barNo(i);return n?`第 ${n} 小節`:'弱起小節'},
 barBeat(i){return i<=0?0:this.model.barStarts[i]},
 barEndBeat(i){const b=this.model.barStarts;return i+1<b.length?b[i+1]:this.model.endT},
 barOf(t){const b=this.model.barStarts;let i=0;while(i+1<b.length&&b[i+1]<=t+1e-6)i++;return i},
 /* the bar under a tap (client coordinates), or -1 */
 barAt(cx,cy){if(!this.svg||!this.svg.isConnected||!this.model)return -1;const r=this.svg.getBoundingClientRect();if(!r.width)return -1;
  const k=this.svgW/r.width,x=(cx-r.left)*k,y=(cy-r.top)*k,sy=this.sys[Math.max(0,Math.min(this.sys.length-1,Math.floor(y/this.sysH)))];if(!sy)return -1;
  let t=sy.edges[0][0];for(const [et,ex] of sy.edges.slice(0,-1))if(x>=ex)t=et;return this.barOf(t)},
 /* shades the practice loop behind the notes */
 marks(){if(!this.svg||!this.svg.isConnected||!this.model)return;const old=this.svg.querySelector('#loopg');if(old)old.remove();
  const L=S.loop;if(!L||L.id!==this.songId)return;const ta=this.barBeat(L.a),tb=this.barEndBeat(L.b);
  const xAt=(sy,t)=>{let x=sy.edges[0][1];for(const [et,ex] of sy.edges)if(et<=t+1e-6)x=ex;return x};let h='';
  for(const sy of this.sys){if(sy.t1<=ta+1e-6||sy.t0>=tb-1e-6)continue;const x0=ta<=sy.t0+1e-6?sy.edges[0][1]:xAt(sy,ta),x1=tb>=sy.t1-1e-6?sy.endX:xAt(sy,tb);
   h+=`<rect x="${x0}" y="${sy.yTop-8}" width="${Math.max(0,x1-x0)}" height="${sy.yBot-sy.yTop+16}" rx="4" fill="var(--gold)" opacity=".16"/>`}
  const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.id='loopg';g.innerHTML=h;this.svg.insertBefore(g,this.svg.firstChild)},
 playhead(){if(!this.svg||!this.svg.isConnected||!P.fl||!P.song||P.song.id!==this.songId)return;
  const ph=this.svg.querySelector('#ph');if(!ph)return;const beat=P.fl.T.toBeat(P.now());
  let si=this.sys.findIndex(sy=>beat>=sy.t0-1e-6&&beat<sy.t1);if(si<0){ph.setAttribute('x',-10);return}
  const sy=this.sys[si],xs=sy.xs;let x=xs[0][1];
  for(let j=0;j<xs.length;j++){const [t,px]=xs[j],nx=j+1<xs.length?xs[j+1]:[sy.t1,sy.endX-8];if(beat>=t&&beat<nx[0]){x=px+(nx[1]-px)*(beat-t)/(nx[0]-t||1);break}}
  ph.setAttribute('x',x-1);ph.setAttribute('y',sy.yTop-10);ph.setAttribute('height',sy.yBot-sy.yTop+20);
  if(P.playing&&si!==this.lastSys){this.lastSys=si;const r=ph.getBoundingClientRect(),vh=innerHeight;
   if(r.top<70||r.bottom>vh-(TUNE&&TUNE.on()?270:170))window.scrollBy({top:r.top-vh*.3,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}}
};

/* ---------- slides export (.pptx) ----------
   A playlist becomes worship slides in the style of the church's own deck (see PPT_EXPORT_PLAN.md):
   a title slide per song (number + title), lyric slides of at most four lines under the stanza label,
   and responsive-reading slides with 啟／應／齊. Prayer, sermon and other items get no slide.
   The .pptx is the template (master, layouts, background video) with its slides replaced. */
const PPT={
 maxLines:4,
 font:'微軟正黑體',
 /* 简体 slides: a font drawn for simplified characters, and the matching language / charset tags */
 fonts:{cht:{face:'微軟正黑體',panose:'020B0604030504040204',charset:'-120',lang:'zh-TW'},chs:{face:'微软雅黑',panose:'020B0503020204020204',charset:'-122',lang:'zh-CN'}},
 ink:'111111',label:'7A2E12',lead:'2E2E2E',all:'8A1C3C',
 parts:{'男':'1B3F7A','女':'8A1C3C','齊':'7A2E12','齐':'7A2E12'},
 /* lyric size by the longest line on the slide (characters), in hundredths of a point */
 lyricSize:n=>n<=12?5400:n<=16?4800:n<=19?4400:4000,
 /* responsive reading: one line holds about this many characters at 42pt next to the 啟/應 label */
 readingChars:18,readingMaxRows:5};
const fullLabel=n=>`（${n}）`;
/* lines in the lyrics that are not sung (2026-11-26 audit of all 211 songs): copyright notices, the order of
   voices per verse (第1遍：女高音), English section names (VERSE 1, PRE CHORUS, Chorus (ENDING), (RAP2)), repeat
   directions ((Begin repeat of inside)) and lines that only name a part ((副歌) (女solo) (男低音)). The lyrics view
   keeps them for the singers; slides leave them out. (男)(女)(齊) alone stay: they mark the next line */
const SLIDE_SKIP=[
 /©|all rights reserved|used by permission|reprinted under license|copyright|版權所有|版权所有|授權|授权/i,
 /^[＊*]?\s*第\s*[0-9０-９一二三四五六七八九十]+\s*遍\s*[:：]/,
 /^[（(]?\s*(pre\s*-?\s*chorus|chorus|verse|bridge|ending|intro|outro|interlude|tag|rap|translation)\s*[a-z]?\s*[0-9]*\s*[)）]?\s*(?:[（(][^）)]*[)）])?\s*[:：]?\s*(?:[（(][^）)]*[)）])?$/i,
 /^[（(]\s*(begin|end|to)\b[^）)]*[)）]$/i,
 /^[（(]\s*(副歌|副|和聲|和声|領唱|领唱|領|领|會眾|会众|全體|全体|全|合|獨唱|独唱|[男女](?:獨唱|独唱|solo)|solo|非洲祖魯語|非洲祖鲁语)\s*[)）]$/i,
 /^[（(]\s*[男女][高中低]音(?:\s*[＋+、]\s*[男女][高中低]音)*\s*[)）]$/];
/* …and directions at the end or start of a sung line: （2次） (３次) x 13 (softly), 934's "// call:" and [notes] */
const slideLine=l=>SLIDE_SKIP.some(r=>r.test(l))?'':l
 .replace(/\s*[（(]\s*[0-9０-９]+\s*次\s*[)）]\s*$/,'').replace(/\s*[（(]?\s*[xX×]\s*[0-9０-９]+\s*[)）]?\s*$/,'')
 .replace(/\s*[（(]\s*(?:softly|slowly|soft|slow)\s*[)）]\s*$/i,'').replace(/^\/\/\s*(?:call|answer)\s*[:：]\s*/i,'').replace(/\s*\[[^\]]*\]?\s*$/,'').trim();
/* lines of a lyric block; `---` on its own line forces a new slide */
function lyricBlocks(text){
 /* a block written under its own （副歌） line is the chorus even when it is sung only once */
 const CHORUS=/^[（(]\s*副歌?\s*[)）]$/,chorus=new WeakSet();
 const blocks=String(text||'').replace(/\r/g,'').split(/\n\s*\n/).map(b=>{const raw=b.split('\n').map(l=>l.trim()).filter(Boolean);
  const out=raw.map(l=>slideLine(l).replace(/[ \u3000]{2,}/g,m=>m.includes('\u3000')?'\u3000':' ')).filter(Boolean);if(raw.length&&CHORUS.test(raw[0]))chorus.add(out);return out}).filter(b=>b.length);
 const key=b=>b.filter(l=>l!=='---').join('').replace(/[\s　]/g,'');
 const count={};blocks.forEach(b=>{const k=key(b);count[k]=(count[k]||0)+1});
 return blocks.map(b=>{let label='';const m=b[0].match(/^[（(]\s*([0-9０-９]+)\s*[)）]$/);
  if(m){label=fullLabel(m[1].replace(/[０-９]/g,d=>String.fromCharCode(d.charCodeAt(0)-0xFEE0)));b=b.slice(1)}else if(chorus.has(b)||count[key(b)]>1)label='副歌';
  const segs=[[]];b.forEach(l=>{if(l==='---'){if(segs[segs.length-1].length)segs.push([])}else segs[segs.length-1].push(l.replace(/^\(([男女齊齐])\)/,'（$1）'))});
  /* a part marker on its own line, （男）, belongs to the line after it */
  const merge=seg=>seg.reduce((o,l,i)=>{if(/^（[男女齊齐]）$/.test(l)&&i+1<seg.length){seg[i+1]=l+seg[i+1];return o}o.push(l);return o},[]);
  return{label,segs:segs.filter(s=>s.length).map(merge)}}).filter(b=>b.segs.length)}
/* splits a run of lines into slides of at most four, as even as possible, never cutting through a
   repeated passage (A B A B stays together: 387's six-line stanzas become 2 + 4) */
function chunkLines(lines,max=PPT.maxLines){
 const n=lines.length;if(n<=max)return[lines];
 const groups=[];for(let L=1;L<=3;L++)for(let i=0;i+2*L<=n;i++){let same=true;for(let j=0;j<L;j++)if(lines[i+j]!==lines[i+L+j]){same=false;break}if(same)groups.push([i,i+2*L])}
 const k=Math.ceil(n/max);let best=null,bestCost=Infinity;
 const walk=(start,parts)=>{if(parts.length===k-1){const last=n-start;if(last<1||last>max)return;const sizes=[...parts,last];
   const cuts=[];let acc=0;sizes.slice(0,-1).forEach(sz=>{acc+=sz;cuts.push(acc)});
   const cutRepeat=cuts.filter(c=>groups.some(([a,b])=>c>a&&c<b&&b-a<=max)).length;
   const cost=cutRepeat*100+(Math.max(...sizes)-Math.min(...sizes))+sizes.filter(s=>s===1).length*10;
   if(cost<bestCost){bestCost=cost;best=sizes}return}
  for(let sz=1;sz<=max;sz++)if(start+sz<n)walk(start+sz,[...parts,sz])};
 walk(0,[]);const out=[];let i=0;for(const sz of best){out.push(lines.slice(i,i+sz));i+=sz}return out}
/* 啟+應 (and a following 齊) stay together; a slide takes at most four lines and about five rows of text
   (a line wraps past ~18 characters, counting its 啟／應 label) */
function readingSlides(text){
 const rows=parseReading(text);const groups=[];
 rows.forEach(r=>{if(r.r==='啟'||!r.r||!groups.length)groups.push([r]);else groups[groups.length-1].push(r)});
 const h=g=>g.reduce((a,r)=>a+Math.max(1,Math.ceil((r.t.length+(r.r?2:0))/PPT.readingChars)),0);
 const out=[];let cur=[],rows_=0;
 for(const g of groups){if(cur.length&&(cur.length+g.length>PPT.maxLines||rows_+h(g)>PPT.readingMaxRows)){out.push(cur);cur=[];rows_=0}cur.push(...g);rows_+=h(g)}
 if(cur.length)out.push(cur);return out}
/* the slide list for a playlist; songs use the chosen lyrics, 繁體 (cht) or 简体 (chs), edited ones first.
   A song without 简体 lyrics falls back to 繁體; responsive readings stay as written (grounded in 和合本 繁體). */
const READING_CHT_NOTE='啟應文維持繁體（照和合本），不轉成簡體。';
function slidesForPlaylist(p,lang='cht'){
 const slides=[],warn=[],items=[];
 p.songs.forEach(x=>{
  if(isItem(x)){if(x.type!=='reading'){items.push({name:x.title,kind:ITEM_KIND[x.type]||'程序',count:0});return}
   const rs=readingSlides(x.text);const start=slides.length;
   slides.push({kind:'title',lines:['啟應文',x.title],lang:'cht'});rs.forEach(rows=>slides.push({kind:'reading',rows,lang:'cht'}));
   if(lang==='chs'&&!warn.includes(READING_CHT_NOTE))warn.push(READING_CHT_NOTE);
   items.push({name:x.title,kind:'啟應文',count:slides.length-start});return}
  const s=getSong(x);if(!s)return;const start=slides.length;
  /* 715's 简体 holds only a licence notice: nothing left to sing counts as no lyrics */
  const sung=t=>lyricBlocks(t).length>0;
  let sl_=lang,lyr=lyricOf(s,lang);
  if(lang==='chs'&&!sung(lyr)&&sung(lyricOf(s,'cht'))){sl_='cht';lyr=lyricOf(s,'cht')}
  const ti=s.title||{},t=(sl_==='chs'?ti.chs||ti.cht:ti.cht||ti.chs)||titleOf(s);
  if(sl_!==lang)warn.push(`${s.no?s.no+' ':''}${t}：沒有簡體歌詞，這首用繁體。`);
  slides.push({kind:'title',lines:[s.no||'',t].filter(Boolean),lang:sl_});
  if(!sung(lyr))warn.push(`${s.no?s.no+' ':''}${t}：沒有${lang==='chs'?'簡體或繁體':'繁體'}歌詞，只輸出標題頁。`);
  /* a part sung by 男／女 that runs onto the next slide shows its marker again there */
  for(const b of lyricBlocks(lyr))for(const seg of b.segs){let part='';for(const lines of chunkLines(seg)){const ls=lines.slice();
   if(part&&!/^（[男女齊齐]）/.test(ls[0]))ls[0]=part+ls[0];lines.forEach(l=>{const m=l.match(/^（[男女齊齐]）/);if(m)part=m[0]});slides.push({kind:'lyrics',label:b.label,lines:ls,lang:sl_})}}
  const long=slides.slice(start).some(sl=>sl.kind==='lyrics'&&sl.lines.some(l=>l.length>22));
  if(long)warn.push(`${s.no?s.no+' ':''}${t}：有超過 22 字的句子，投影片上會自動換行。`);
  items.push({name:`${s.no?s.no+' ':''}${t}`,kind:'詩歌',count:slides.length-start})});
 return{slides,warn,items}}

/* ---- slide XML (same shapes, sizes, colours and glow as the template deck) ---- */
const xmlEsc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function pptRun(text,sz,color,lang='cht'){const F=PPT.fonts[lang]||PPT.fonts.cht,f=`<a:latin typeface="${F.face}" panose="${F.panose}" pitchFamily="34" charset="${F.charset}"/><a:ea typeface="${F.face}" panose="${F.panose}" pitchFamily="34" charset="${F.charset}"/>`;
 return `<a:r><a:rPr lang="${F.lang}" altLang="en-US" sz="${sz}" b="1" dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:effectLst><a:glow rad="152400"><a:srgbClr val="FFFFFF"><a:alpha val="55000"/></a:srgbClr></a:glow></a:effectLst>${f}</a:rPr><a:t${/^\s|\s$|　$/.test(text)?' xml:space="preserve"':''}>${xmlEsc(text)}</a:t></a:r>`}
const pptPara=(runs,{algn='ctr',ln=100000,before=0,after=0,hang=false}={})=>`<a:p><a:pPr algn="${algn}"${hang?' marL="666750" indent="-666750"':''}><a:lnSpc><a:spcPct val="${ln}"/></a:lnSpc><a:spcBef><a:spcPts val="${before}"/></a:spcBef><a:spcAft><a:spcPts val="${after}"/></a:spcAft><a:buNone/></a:pPr>${runs}</a:p>`;
function slideXml(sl){
 let box,paras;const L=sl.lang||'cht',run=(t,sz,c)=>pptRun(t,sz,c,L);
 if(sl.kind==='title'){box=[640080,1188720,10911840,4480560];
  paras=sl.lines.map((t,i)=>pptPara(run(t,sl.lines.length>1&&i===0?7200:6000,PPT.ink),{after:sl.lines.length>1&&i===0?600:0})).join('')}
 else if(sl.kind==='lyrics'){box=[640080,502920,10911840,5852160];const sz=PPT.lyricSize(Math.max(...sl.lines.map(l=>l.length)));
  paras=(sl.label?pptPara(run(sl.label,2800,PPT.label),{after:1400}):'')+sl.lines.map(l=>{const m=l.match(/^（([男女齊齐])）/);
   return pptPara(m?run(m[0],sz,PPT.parts[m[1]])+run(l.slice(m[0].length),sz,PPT.ink):run(l,sz,PPT.ink),{ln:118000})}).join('')}
 else{box=[731520,502920,10728960,5257800];
  paras=sl.rows.map(r=>{const c=r.r==='啟'?[PPT.lead,PPT.lead]:r.r==='應'?[PPT.label,PPT.ink]:r.r==='齊'?[PPT.all,PPT.all]:[PPT.ink,PPT.ink];
   return pptPara((r.r?run(r.r+'　',4200,c[0]):'')+run(r.t,4200,c[1]),{algn:'l',ln:110000,before:r.r==='齊'?600:0,after:r.r==='齊'?600:1000,hang:!!r.r})}).join('')}
 const [x,y,w,h]=box;
 return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr><p:sp><p:nvSpPr><p:cNvPr id="2" name="標題 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="ctrTitle"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" rIns="0" tIns="0" bIns="0" anchor="ctr"><a:noAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`}

/* ---- a small zip reader/writer on the browser's own (de)compression streams: no library, works offline ---- */
const Zip={
 crcTable:null,
 crc(u){let t=this.crcTable;if(!t){t=this.crcTable=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}}
  let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=t[(c^u[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0},
 async inflate(u){return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())},
 async deflate(u){return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())},
 /* → Map(name → bytes), in the archive's order */
 async read(buf){const u=new Uint8Array(buf),d=new DataView(u.buffer,u.byteOffset,u.byteLength);let e=u.length-22;
  while(e>=0&&d.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error('這不是 PowerPoint（.pptx）檔');
  const n=d.getUint16(e+10,true);let p=d.getUint32(e+16,true);const out=new Map(),dec=new TextDecoder();
  for(let i=0;i<n;i++){if(d.getUint32(p,true)!==0x02014b50)throw new Error('這個 .pptx 檔已損壞');
   const method=d.getUint16(p+10,true),cs=d.getUint32(p+20,true),nl=d.getUint16(p+28,true),xl=d.getUint16(p+30,true),cl=d.getUint16(p+32,true),off=d.getUint32(p+42,true);
   const name=dec.decode(u.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;if(name.endsWith('/'))continue;
   const lo=off+30+d.getUint16(off+26,true)+d.getUint16(off+28,true),raw=u.subarray(lo,lo+cs);
   out.set(name,method===0?raw.slice():method===8?await this.inflate(raw):(()=>{throw new Error('不支援的壓縮方式')})())}
  return out},
 /* Map(name → bytes|string) → zip bytes; media is stored, the rest deflated */
 async write(files){const enc=new TextEncoder(),parts=[],central=[];let off=0;
  for(let [name,data] of files){if(typeof data==='string')data=enc.encode(data);const nb=enc.encode(name),crc=this.crc(data);
   const store=/\.(mp4|m4v|mov|png|jpe?g|gif|mp3|m4a|wav|wmv|webm)$/i.test(name),body=store?data:await this.deflate(data);
   const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,store?0:8,true);
   h.setUint32(14,crc,true);h.setUint32(18,body.length,true);h.setUint32(22,data.length,true);h.setUint16(26,nb.length,true);
   const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(10,store?0:8,true);
   c.setUint32(16,crc,true);c.setUint32(20,body.length,true);c.setUint32(24,data.length,true);c.setUint16(28,nb.length,true);c.setUint32(42,off,true);
   parts.push(new Uint8Array(h.buffer),nb,body);central.push(new Uint8Array(c.buffer),nb);off+=30+nb.length+body.length}
  const cdSize=central.reduce((a,b)=>a+b.length,0),eocd=new DataView(new ArrayBuffer(22));eocd.setUint32(0,0x06054b50,true);
  eocd.setUint16(8,files.size,true);eocd.setUint16(10,files.size,true);eocd.setUint32(12,cdSize,true);eocd.setUint32(16,off,true);
  const all=[...parts,...central,new Uint8Array(eocd.buffer)],out=new Uint8Array(all.reduce((a,b)=>a+b.length,0));let q=0;for(const a of all){out.set(a,q);q+=a.length}return out}};

/* the template's slides are replaced by `slides`; master, layouts, theme and media are kept */
async function buildPptx(slides,templateBuf){
 const files=await Zip.read(templateBuf),dec=new TextDecoder(),txt=n=>{const b=files.get(n);if(!b)throw new Error('範本缺少 '+n+'，請改用一般的 .pptx 檔');return typeof b==='string'?b:dec.decode(b)};
 let pres=txt('ppt/presentation.xml'),rels=txt('ppt/_rels/presentation.xml.rels'),ct=txt('[Content_Types].xml');
 /* the layout the template's first slide used (else the first layout) */
 let layout='../slideLayouts/slideLayout1.xml';
 const firstId=(pres.match(/<p:sldId [^>]*r:id="([^"]+)"/)||[])[1];
 if(firstId){const t=(rels.match(new RegExp(`<Relationship [^>]*Id="${firstId}"[^>]*>`))||[''])[0].match(/Target="([^"]+)"/);
  if(t){const sr=files.get('ppt/slides/_rels/'+t[1].split('/').pop()+'.rels');if(sr){const m=dec.decode(sr).match(/Target="(\.\.\/slideLayouts\/[^"]+)"/);if(m)layout=m[1]}}}
 if(!files.has('ppt/'+layout.slice(3)))layout='../slideLayouts/'+[...files.keys()].find(k=>/^ppt\/slideLayouts\/[^/]+\.xml$/.test(k)).split('/').pop();
 /* drop the template's own slides and notes */
 for(const k of [...files.keys()])if(/^ppt\/(slides|notesSlides)\//.test(k))files.delete(k);
 rels=rels.replace(/<Relationship [^>]*relationships\/slide"[^>]*\/>/g,'');
 ct=ct.replace(/<Override PartName="\/ppt\/(slides|notesSlides)\/[^"]*"[^>]*\/>/g,'');
 const ids=[],relAdd=[],ctAdd=[];
 slides.forEach((sl,i)=>{const n=i+1,rid='rIdPptSlide'+n;
  files.set(`ppt/slides/slide${n}.xml`,slideXml(sl));
  files.set(`ppt/slides/_rels/slide${n}.xml.rels`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="${layout}"/></Relationships>`);
  ids.push(`<p:sldId id="${256+i}" r:id="${rid}"/>`);
  relAdd.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${n}.xml"/>`);
  ctAdd.push(`<Override PartName="/ppt/slides/slide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`)});
 const list=`<p:sldIdLst>${ids.join('')}</p:sldIdLst>`;
 if(/<p:sldIdLst\s*\/>/.test(pres))pres=pres.replace(/<p:sldIdLst\s*\/>/,list);
 else if(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/.test(pres))pres=pres.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/,list);
 else pres=pres.replace(/(<\/p:sldMasterIdLst>)/,'$1'+list);
 files.set('ppt/presentation.xml',pres);
 files.set('ppt/_rels/presentation.xml.rels',rels.replace('</Relationships>',relAdd.join('')+'</Relationships>'));
 files.set('[Content_Types].xml',ct.replace('</Types>',ctAdd.join('')+'</Types>'));
 if(files.has('docProps/app.xml'))files.set('docProps/app.xml',txt('docProps/app.xml').replace(/<Slides>\d+<\/Slides>/,`<Slides>${slides.length}</Slides>`).replace(/<Notes>\d+<\/Notes>/,'<Notes>0</Notes>').replace(/<HeadingPairs>[\s\S]*?<\/HeadingPairs>/,'').replace(/<TitlesOfParts>[\s\S]*?<\/TitlesOfParts>/,''));
 files.delete('docProps/thumbnail.jpeg');
 const rootRels=files.get('_rels/.rels');if(rootRels)files.set('_rels/.rels',(typeof rootRels==='string'?rootRels:dec.decode(rootRels)).replace(/<Relationship [^>]*Target="docProps\/thumbnail\.jpeg"[^>]*\/>/,''));
 return Zip.write(files)}

/* ---------- UI helpers ---------- */
/* toasts are also written to a polite live region so screen readers announce them */
let toastT,srT;function toast(msg){const t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,2400);say(msg)}
/* screen readers only: a change that is already visible on screen (the transpose value) is announced once, here,
   instead of from each copy of it (the quick bar and the player both carried aria-live and could speak it twice) */
function say(msg){const sr=$('#srStatus');sr.textContent='';clearTimeout(srT);srT=setTimeout(()=>sr.textContent=msg,60)}
/* marks one form control as wrong: red border, aria-invalid, a message right under it (linked with aria-describedby),
   and focus. The message goes away as soon as the person edits that control (or any of `also`). */
function fieldError(el,msg,also=[]){if(!el)return;const id=(el.id||'field')+'-err';let p=document.getElementById(id);
 if(!p){p=document.createElement('p');p.className='field-error';p.id=id;el.insertAdjacentElement('afterend',p)}
 p.textContent=msg;el.setAttribute('aria-invalid','true');
 const d=(el.getAttribute('aria-describedby')||'').split(' ').filter(x=>x&&x!==id);d.push(id);el.setAttribute('aria-describedby',d.join(' '));
 el.focus({preventScroll:false});
 [el,...also].forEach(x=>{if(!x)return;const f=()=>{clearFieldError(el);x.removeEventListener('input',f);x.removeEventListener('change',f)};x.addEventListener('input',f);x.addEventListener('change',f)})}
function clearFieldError(el){if(!el)return;const id=(el.id||'field')+'-err';el.removeAttribute('aria-invalid');const p=document.getElementById(id);if(p)p.remove();
 const d=(el.getAttribute('aria-describedby')||'').split(' ').filter(x=>x&&x!==id);if(d.length)el.setAttribute('aria-describedby',d.join(' '));else el.removeAttribute('aria-describedby')}
const layer=$('#layer');
/* bottom sheets are modal dialogs: named by their heading, focus moves in, Tab stays inside, and focus returns on close */
let sheetReturn=null;
const focusables=el=>[...el.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(x=>!x.disabled&&x.offsetParent!==null);
/* while a sheet is open the page behind it is inert, so a screen reader's virtual cursor can't wander out of the
   dialog (Tab was already kept inside); the toast and the status live region sit outside these and keep speaking */
const behindSheet=()=>[document.querySelector('header.top'),document.querySelector('main'),$('#dock')];
const setBehind=on=>{behindSheet().forEach(e=>{if(e)e.inert=on});document.body.classList.toggle('sheet-open',on)};
/* the grab bar on top of a sheet looks draggable, so dragging it down closes the sheet */
function grabToClose(el){const g=el.querySelector('.grab');if(!g)return;let y0=null;
 g.addEventListener('pointerdown',e=>{y0=e.clientY;g.setPointerCapture(e.pointerId)});
 g.addEventListener('pointerup',e=>{if(y0!=null&&e.clientY-y0>48)closeSheet();y0=null});g.addEventListener('pointercancel',()=>{y0=null})}
function sheet(html,onMount,label){if(!layer.innerHTML)sheetReturn=document.activeElement;setBehind(true);
 layer.innerHTML=`<div class="scrim" data-scrim><div class="sheet" role="dialog" aria-modal="true"${label?` aria-label="${esc(label)}"`:''}><div class="grab"></div>${html}</div></div>`;
 const sc=layer.firstChild,el=sc.firstChild;sc.addEventListener('click',e=>{if(e.target===sc)closeSheet()});grabToClose(el);onMount&&onMount(el);
 const h=el.querySelector('h3');if(h&&!label){h.id='sheetTitle';el.setAttribute('aria-labelledby','sheetTitle')}
 const first=el.querySelector('input:not([type=hidden]),textarea:not([readonly])')||focusables(el)[0];if(first)first.focus({preventScroll:true});return el}
function closeSheet(){layer.innerHTML='';setBehind(false);if(UI.full)UI.full=false;
 const r=sheetReturn;sheetReturn=null;if(r&&r.isConnected)r.focus({preventScroll:true});else focusMain()}
layer.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const el=layer.querySelector('.sheet');if(!el)return;const f=focusables(el);if(!f.length)return;
 const i=f.indexOf(document.activeElement);if(e.shiftKey&&(i<=0)){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&(i===f.length-1||i<0)){e.preventDefault();f[0].focus()}});
function confirmBox(msg,ok='確定',danger=true){return new Promise(res=>{const el=sheet(`<h3>${esc(msg)}</h3><div class="row actions"><button class="btn" data-no>取消</button><button class="btn ${danger?'destructive':'primary'}" data-yes>${esc(ok)}</button></div>`);
 el.querySelector('[data-no]').onclick=()=>{closeSheet();res(false)};el.querySelector('[data-yes]').onclick=()=>{closeSheet();res(true)}})}
function promptBox(title,val='',ok='確定'){return new Promise(res=>{const el=sheet(`<h3>${esc(title)}</h3><form class="form" id="pf" novalidate><div class="field"><input id="pv" maxlength="40" value="${esc(val)}" aria-label="${esc(title)}" required></div><div class="row actions"><button type="button" class="btn" data-no>取消</button><button class="btn primary">${esc(ok)}</button></div></form>`);
 const i=el.querySelector('#pv');setTimeout(()=>{i.focus();i.select()},60);
 el.querySelector('[data-no]').onclick=()=>{closeSheet();res(null)};
 el.querySelector('#pf').onsubmit=e=>{e.preventDefault();const v=i.value.trim();if(!v){fieldError(i,'請輸入名稱');return}closeSheet();res(v)}})}
async function copyText(txt,area){try{await navigator.clipboard.writeText(txt);toast('已複製');return true}catch(e){if(area){area.focus();area.select();toast('文字已選取，請用系統的「拷貝」')}return false}}
const fmt=t=>{t=Math.max(0,t|0);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};

/* ---------- navigation ---------- */
const view=()=>S.stack[S.stack.length-1];
/* after moving to another page, focus goes to its heading so keyboard and screen-reader users start there */
function focusMain(){const h=$('#main h2')||$('#hdr');if(!h)return;h.setAttribute('tabindex','-1');h.focus({preventScroll:true})}
/* browser history mirrors S.stack: each in-app move is one history entry, so the browser / Android back
   gesture does what the ‹ button does instead of leaving the hymnal. state.hy = the stack, state.idx = how many
   hymnal entries sit before this one (0 = the first; going back from it leaves the hymnal, as it should). */
const urlOf=v=>v.name==='song'?'#s-'+v.id:location.pathname;
const navState=idx=>({hy:S.stack.map(x=>({...x})),tab:S.tab,idx});
let navReady=false; /* boot reads the URL first; until then render() must not rewrite it */
const curIdx=()=>history.state&&Number.isInteger(history.state.idx)?history.state.idx:0;
function pushNav(){if(navReady)history.pushState(navState(curIdx()+1),'',urlOf(view()))}
function syncNav(){if(navReady)history.replaceState(navState(curIdx()),'',urlOf(view()))}
function go(v){S.stack.push(v);S.editingLyric=false;pushNav();render(true);focusMain()}
function back(){if(S.stack.length<2)return;if(curIdx()>0){history.back();return}
 S.stack.pop();S.editingLyric=false;render(true);focusMain()}
function tab(t){S.tab=t;S.stack=[{name:t}];S.plEdit=false;pushNav();render(true);focusMain()}
/* #s-k101 opens a song; #pl-… imports a shared playlist (adds it to 我的歌單) and opens it */
function stackFromHash(){const h=decodeURIComponent(location.hash.slice(1));
 if(/^pl-[0-9a-f]+$/i.test(h)){const p=importPlFrom(h);return p?{tab:'pls',stack:[{name:'pls'},{name:'pl',id:p.id}]}:null}
 return /^s-/.test(h)&&getSong(h.slice(2))?{tab:'songs',stack:[{name:'songs'},{name:'song',id:h.slice(2)}]}:null}
addEventListener('popstate',e=>{const st=e.state;
 if(st&&Array.isArray(st.hy)&&st.hy.length){S.stack=st.hy.map(x=>({...x}));S.tab=st.tab||S.stack[0].name}
 else{const f=stackFromHash()||{tab:'songs',stack:[{name:'songs'}]};S.tab=f.tab;S.stack=f.stack}
 if(view().name==='edit'&&!S.draft)S.stack.pop();
 if(!S.stack.length)S.stack=[{name:S.tab}];
 closeSheet();S.editingLyric=false;S.plEdit=false;render(true);focusMain()});

/* ---------- trial: version, device info, feedback ---------- */
/* build.py stamps window.HYMNAL_VERSION and may load config.js (window.HYMNAL_CONFIG = {feedbackUrl, feedbackEmail}) */
const APP_VERSION=window.HYMNAL_VERSION||(document.currentScript&&new URL(document.currentScript.src).searchParams.get('v'))||'未知';
const CFG=window.HYMNAL_CONFIG||{};
/* 目錄的 access（boot.js）：2026-11-26 起詩歌本專用金鑰也能輸出；export===false 只剩舊伺服器 */
const CAN_EXPORT=!(window.HYMNAL_ACCESS&&window.HYMNAL_ACCESS.export===false);
/* in-app browsers (LINE, Facebook, Instagram) cannot add the app to the home screen */
const inAppBrowser=()=>/\bLine\/|FBAN|FBAV|Instagram/i.test(navigator.userAgent)?(/\bLine\//i.test(navigator.userAgent)?'LINE':'Facebook／Instagram'):'';
function deviceInfo(){const ua=navigator.userAgent;
 const os=/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)?'iPad':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Mac/.test(ua)?'Mac':'其他';
 const osv=(ua.match(/OS (\d+[_.]\d+)/)||ua.match(/Android (\d+(?:\.\d+)?)/)||[])[1];
 const br=inAppBrowser()?inAppBrowser()+' 內建瀏覽器':/CriOS|Chrome\//.test(ua)&&!/Edg/.test(ua)?'Chrome':/Edg/.test(ua)?'Edge':/Firefox|FxiOS/.test(ua)?'Firefox':/Safari/.test(ua)?'Safari':'其他瀏覽器';
 const mode=matchMedia('(display-mode: standalone)').matches||navigator.standalone?'主畫面 App':'瀏覽器分頁';
 return `版本 ${APP_VERSION}｜${os}${osv?' '+osv.replace('_','.'):''}｜${br}｜${mode}｜螢幕 ${screen.width}×${screen.height}｜最後畫面：${S.lastPlace||'詩歌列表'}`}
/* where the person was before opening 說明 (sent with feedback) */
function placeOf(v){if(v.name==='song'){const s=getSong(v.id);return s?`詩歌 ${s.no||''} ${titleOf(s)}・${({lyrics:'歌詞',score:'歌譜',video:'影片',info:'資訊'})[S.songTab]||''}`:'詩歌'}
 if(v.name==='pl'||v.name==='plitem'){const p=S.playlists.find(x=>x.id===v.id);return '歌單 '+(p?p.name:'')}
 return ({songs:'詩歌列表',pls:'歌單列表',edit:'新增／編輯詩歌'})[v.name]||v.name}
function openFeedback(){const info=HT(deviceInfo());
 if(CFG.feedbackUrl){const url=CFG.feedbackUrl.includes('INFO')?CFG.feedbackUrl.replace('INFO',encodeURIComponent(info)):CFG.feedbackUrl;
  const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';document.body.appendChild(a);a.click();a.remove();return}
 /* 2026-11-22: in BSG the feedback goes to the server (HymnalAPI.feedback → data/feedback/); before, with no config.js,
    the only way out was 複製全部 and a LINE message. Copy stays as the fallback when sending fails */
 const canSend=!!(window.HymnalAPI&&window.HymnalAPI.feedback);
 const el=sheet(`<h3>意見回饋</h3><p class="muted small">請寫下遇到的問題或建議${canSend?'，按「送出」會直接傳給維護者':CFG.feedbackEmail?`，用 Email 寄給 <span class="nowrap">${esc(CFG.feedbackEmail)}</span>，或按「複製全部」後傳給維護者`:'，按「複製全部」後傳給維護者'}。下面的裝置資訊會一起附上，方便找出問題。</p>
  <div class="field"><label for="fbText">你的回饋</label><textarea id="fbText" class="sharebox textarea--medium" maxlength="1000" placeholder="例：在 iPhone 上按播放沒有聲音"></textarea></div>
  <div class="field mt-3"><label for="fbInfo">裝置資訊（會一起附上）</label><textarea id="fbInfo" class="sharebox textarea--short" readonly>${esc(info)}</textarea></div>
  <p class="field-error" id="fbErr" role="alert" hidden></p>
  <div class="row actions"><button class="btn" data-no>關閉</button>${CFG.feedbackEmail?`<a class="btn" id="fbMail" href="#">用 Email 寄出</a>`:''}<button class="btn${canSend?'':' primary'}" data-yes>${IC.copy}複製全部</button>${canSend?'<button class="btn primary" data-send>送出</button>':''}</div>`);
 const all=()=>`${el.querySelector('#fbText').value.trim()}\n\n${info}`;
 const need=()=>{const t=el.querySelector('#fbText');if(t.value.trim())return true;fieldError(t,'請先寫下你的回饋');return false};
 el.querySelector('[data-no]').onclick=closeSheet;
 el.querySelector('[data-yes]').onclick=()=>{if(need())copyText(all(),el.querySelector('#fbInfo'))};
 const send=el.querySelector('[data-send]');
 if(send)send.onclick=async()=>{if(!need())return;const err=el.querySelector('#fbErr');err.hidden=true;send.disabled=true;send.textContent='送出中…';
  try{await window.HymnalAPI.feedback(el.querySelector('#fbText').value.trim(),info);closeSheet();toast('已送出，謝謝你的回饋')}
  catch(e){send.disabled=false;send.textContent='送出';err.textContent=`沒有送出${!e||!e.status?'（可能沒有連上網路）':e.status===401?'':`（伺服器回應 ${e.status}）`}。可以再按一次，或按「複製全部」改用 LINE 傳給管理者。`;err.hidden=false}};
 const m=el.querySelector('#fbMail');if(m)m.onclick=e=>{if(!need()){e.preventDefault();return}m.href=`mailto:${CFG.feedbackEmail}?subject=${encodeURIComponent('合唱分部練唱意見回饋')}&body=${encodeURIComponent(all())}`}}

/* ---------- views ---------- */
function badgeRow(s){return hasMusic(s)?'':'<span class="badges"><span class="badge">無音樂</span></span>'}
function songRow(s,extra='',sub=''){return `<button class="songrow" data-act="open" data-id="${s.id}"><span class="row-num">${esc(s.no||'')}</span><span class="row-title"><b>${esc(titleOf(s))}</b><small>${sub||esc(s.credit||[s.words&&('詞 '+s.words),s.music&&('曲 '+s.music)].filter(Boolean).join('　'))||'&nbsp;'}</small></span>${s.builtin?'':'<span class="badge own" title="自己新增的詩歌，可以編輯、刪除">自訂</span>'}${rowKey(s)}${extra}</button>`}
/* the key sits in every row so a worship leader can pick songs without opening each one */
/* the row shows the key itself; a note in brackets (A（粵語版 D/A）) is cut off by the narrow column, so the row keeps
   only what comes before it and the full text stays in the title and on the song page */
function rowKey(s){const full=keyText(s);if(!full)return '';const k=full.replace(/\s*[（(].*$/,'')||full,n=trFor(s);
 const tip=[k!==full?full:'',n?'已'+trText(n):''].filter(Boolean).join('・');
 return `<span class="row-key"${tip?` title="${esc(tip)}"`:''}><span class="sr-only">調性 </span>${esc(n?shiftKey(k,n):k)}${n?'<span class="row-key-tr" aria-hidden="true">*</span><span class="sr-only">（已'+trText(n)+'）</span>':''}</span>`}
/* search results in the order a reader expects: the hymn number itself, then titles that start with the words,
   titles that contain them, credits, and last the songs that only have the words somewhere in a lyric
   (searching 恩典 used to list 奇異恩典 seventh, behind songs that only sing the word) */
function searchRank(s,q){if(!q)return 0;q=q.toLowerCase();const lc=v=>String(v||'').toLowerCase(),titles=Object.values(s.title||{}).map(lc);
 if(lc(s.no)===q)return 0;if(titles.some(t=>t.startsWith(q)))return 1;if(titles.some(t=>t.includes(q)))return 2;
 if([s.no,s.words,s.music,s.tune,s.credit].some(v=>lc(v).includes(q)))return 3;
 return LANGS.some(([l])=>lc(lyricOf(s,l)).includes(q))?4:5}
function searchSongs(q){q=String(q||'').trim();const all=allSongs();if(!q)return all;
 return all.map(s=>[searchRank(s,q),s]).filter(([r])=>r<5).sort((a,b)=>a[0]-b[0]).map(([,s])=>s)}
const searchList=()=>searchSongs(S.query);
/* a song found only through its lyrics shows the line that matched, so the reader can tell why it is listed */
function lyricHit(s,q){q=q.trim().toLowerCase();if(!q)return '';
 for(const [l] of LANGS)for(const line of lyricOf(s,l).split('\n')){const i=line.toLowerCase().indexOf(q);if(i<0)continue;
  const t=line.trim(),j=t.toLowerCase().indexOf(q),a=Math.max(0,j-10),cut=t.slice(a,a+28);
  return `<span class="hit-label">歌詞</span>${a?'…':''}${esc(cut)}${a+28<t.length?'…':''}`}
 return ''}
function vSongs(){
 const iab=inAppBrowser();
 return `${iab&&!S.iabHidden?`<div class="notice" role="note"><span>你正在 ${iab} 裡開啟。請改用 ${/iPhone|iPad/.test(navigator.userAgent)?'Safari':'Chrome'} 開啟，才能加到主畫面。</span><button class="icon-btn icon-btn--muted" data-act="iabhide" aria-label="關閉提示">${IC.x}</button></div>`:''}<div class="search">${IC.search}<input id="q" type="search" placeholder="搜尋歌名、編號、作者或歌詞" value="${esc(S.query)}" aria-label="搜尋詩歌"></div>
 <div class="listhead"><span class="label" id="cnt"></span><div class="row"><button class="btn" data-act="playall" id="playall">${IC.play}<span>播放全部</span></button>${window.HymnalLocal?`<button class="btn" data-act="openlocal" title="開啟電腦或手機上的 MusicXML、MIDI 樂譜（只在這台裝置讀，不上傳）"><svg class="i" viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>開啟樂譜檔</button>`:''}<button class="btn" data-act="newsong">${IC.plus}新增詩歌</button></div></div>
 <ul class="songlist" id="slist"></ul>
 <p class="foot">${window.HYMNAL_CREDIT_SHORT||''}可用「新增詩歌」匯入自己的 MIDI、歌譜與歌詞。</p>`}
function fillSongList(){const ul=$('#slist');if(!ul)return;const list=searchList(),q=S.query.trim();
 $('#cnt').textContent=(S.query?`找到 ${list.length} 首`:`共 ${list.length} 首詩歌`)+(list.some(x=>trFor(x))?'・＊ 這次已移調':''); /* the row's * was explained only by a title, which touch never shows */
 const pa=$('#playall');if(pa){pa.disabled=!list.some(hasScore);pa.lastChild.textContent=S.query&&list.length?`播放這 ${list.length} 首`:'播放全部'}
 ul.innerHTML=list.length?list.map(s=>`<li>${songRow(s,badgeRow(s),q&&searchRank(s,q)===4?lyricHit(s,q):'')}<button class="icon-btn icon-btn--cell" data-act="addto" data-id="${s.id}" aria-label="將《${esc(titleOf(s))}》加入歌單">${IC.plus}</button></li>`).join('')
  :`<li><div class="empty empty--inline">找不到符合「${esc(S.query)}」的詩歌。<br>試試編號、英文歌名，或歌詞裡的一句話。</div></li>`}

/* the user's own songs (2026-12-20, Vincent: 要能刪除或編輯自己新增詩歌，包含覆蓋 MIDI、歌詞): edit and delete sit
   next to「加入歌單」at the top of the song page, whatever tab is open. They used to be at the foot of the 資訊 tab only,
   where nobody found them. The editor already replaces the MIDI (pick a new .mid), the lyrics and everything else */
const ownActs=s=>s.builtin?'':`<button class="icon-btn icon-btn--bordered icon-btn--round icon-btn--md" data-act="editsong" data-id="${s.id}" aria-label="編輯詩歌" title="編輯詩歌（歌詞、MIDI、歌譜、影片）">${IC.edit}</button><button class="icon-btn icon-btn--bordered icon-btn--round icon-btn--md danger" data-act="delsong" data-id="${s.id}" aria-label="刪除詩歌" title="刪除詩歌">${IC.trash}</button>`;
function vSong(s){
 const tabs=[['lyrics','歌詞'],['score','歌譜'],['video','影片'],['info','資訊']];
 return `<section class="songhead"><h2>${esc(titleOf(s))}</h2>
  <div class="sub" id="keyline">${keySub(s)}</div>
  <div class="row"><button class="btn primary" data-act="playsong" ${hasMusic(s)?'':'disabled'}>${IC.play}${hasMusic(s)?'播放':'暫無音樂'}</button>${hasMusic(s)&&REC?`<button class="btn" data-act="recsong" title="跟著伴奏唱一段，錄好馬上聽自己和伴奏合在一起">${IC.mic}錄下自己</button>`:''}${hasMusic(s)&&TUNE?`<button class="btn" data-act="tunesong" title="跟著伴奏唱，馬上看到偏高還是偏低">${IC.tune}看音準</button>`:''}<button class="icon-btn icon-btn--bordered icon-btn--round icon-btn--md" data-act="addto" data-id="${s.id}" aria-label="加入歌單" title="加入歌單"><svg class="i" viewBox="0 0 24 24"><path d="M3 6h13M3 12h13M3 18h8"/><path d="M19 15v6M16 18h6"/></svg></button>${ownActs(s)}${hasMusic(s)?`<button class="btn qtog" data-act="qopen" title="練唱設定" aria-label="練唱設定：${quickSummary(s)}" aria-expanded="${!!S.quickOpen}" aria-controls="quick"><span class="qsum" id="qsum">${quickSummary(s)}</span>${IC.down}</button>`:''}</div>
  ${hasMusic(s)?quickBar(s):''}</section>
  <div class="seg" role="tablist" aria-label="詩歌內容">${tabs.map(([k,n])=>`<button role="tab" id="tab-${k}" aria-controls="sbody" aria-selected="${S.songTab===k}" tabindex="${S.songTab===k?0:-1}" data-act="stab" data-k="${k}">${n}</button>`).join('')}</div>
  <div id="sbody" role="tabpanel" aria-labelledby="tab-${S.songTab}">${songBody(s)}</div>`}
/* tempo is set per song in beats per minute; the engine still runs on a rate (chosen BPM / original BPM) */
const baseBpm=s=>{const sc=s&&getScore(s);if(!sc)return 0;if(!sc._bpm0)sc._bpm0=makeTime(sc).bpm0;return sc._bpm0};
const bpmFor=s=>{const b=Math.round(baseBpm(s));return (S.settings.bpm&&S.settings.bpm[s.id])||b};
const rateFor=s=>{const b=baseBpm(s);return b?bpmFor(s)/b:1};
const BPM_MIN=30,BPM_MAX=240;
/* transpose is set per song too (it used to be one value for every song, so a hymn moved down for Sunday left
   every later song in the wrong key) */
const trFor=s=>(s&&S.settings.tr&&S.settings.tr[s.id])||0;
const trText=n=>n?(n>0?'升 ':'降 ')+Math.abs(n):'原調';
/* the key field is hand-typed in the original app: full-width letters (Ｃ), a meter run into it (G, 4/4) and
   slash forms (D/B, D/Eb, D/F#). The data doesn't say whether a slash is a key change or a slash chord, so the
   text is shown as written and every note name in it moves with the transpose */
const keyText=s=>String(s&&s.key||'').replace(/[Ａ-Ｚａ-ｚ０-９＃]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/\s*[,，:：]\s*\d+\/\d+.*$/,'').trim();
/* the first note is the key and is spelled as a key (Eb, F#, C#m); the notes after it follow that key's sharps or
   flats, so D/B up 2 reads E/C#, not E/Db */
const NOTE_MAJ=['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'],NOTE_MIN=['C','C#','D','Eb','E','F','F#','G','G#','A','Bb','B'],
 NOTE_SH=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'],NOTE_PC={C:0,D:2,E:4,F:5,G:7,A:9,B:11},SHARP_KEYS=/^(G|D|A|E|B|F#|C#|[EBF]#?m|[CG]#m)$/;
const shiftKey=(k,n)=>{if(!n)return k;let sharp=null;
 return k.replace(/(^|[^A-Za-z])([A-G])([#b♯♭]?)(m(?![a-z]))?(?![a-z])/g,(_,pre,l,acc,mi)=>{
  const pc=((NOTE_PC[l]+(/[#♯]/.test(acc)?1:acc?-1:0)+n)%12+12)%12;
  if(sharp===null){const name=(mi?NOTE_MIN:NOTE_MAJ)[pc]+(mi||'');sharp=SHARP_KEYS.test(name);return pre+name}
  return pre+(sharp?NOTE_SH:NOTE_MAJ)[pc]+(mi||'')})};
/* "D → B", or after a transpose "D → B（升 2：E → C#）". The arrow now means a key change inside the song (101, 310, 315),
   so the transposition sits in brackets instead of after a second arrow (2026-11-21 critique, item 5) */
const keyLine=s=>{const k=keyText(s),n=trFor(s);return k&&n?`${k}（${trText(n)}：${shiftKey(k,n)}）`:k};
/* a line that starts with a singer cue — （男）（女）（全）（S+T）(Leader)(Congregation)… or a verse number (1) —
   puts the cue in its own column, shared by the whole stanza, so every line's words start at the same place and a
   wrapped line lines up under the words, not under the cue (on a phone the cue took a third of the width and the
   last one or two characters fell onto a line of their own).
   Only known cues count: echo words such as (祂說) or (A)nother are part of the lyric and stay inline. */
const PART_CUE=/^([（(]\s*(?:男|女|全|合|眾|众|高|低|領|领|領唱|领唱|會眾|会众|[SATB](?:\+[SATB])*|[0-9０-９]{1,2}|副歌|chorus|men|women|all|leader|congregation|solo)\s*[）)])(?=[\s　]|[^\x00-\x7f])[\s　]*(.+)$/i;
/* phrases split by a full-width space (or 2+ spaces) are kept whole when a line wraps: 哦神啊　請不要離棄我
   breaks at the space, not after 請 */
/* so are phrases ended by ，、；： inside a line (12 songs, 199 lines write them that way): the mark and any closing
   quote after it stay with the phrase before, so 不論憂或喜祂慈愛顯明，勞苦中… no longer breaks inside 顯明 */
const PHRASE_PUNCT=/([，、；：][”’」』）)]*)(?=.)/g;
const phrasesHTML=t=>{const parts=t.split(/([\u3000]+|\s{2,})/),cut=x=>x.replace(PHRASE_PUNCT,'$1\u0000').split('\u0000');
 if(parts.length<3&&cut(t).length<2)return esc(t);
 return parts.map((x,i)=>i%2?esc(x):x?cut(x).map(p=>`<span class="ph">${esc(p)}</span>`).join(''):'').join('')};
const CUE_ONLY=new RegExp(PART_CUE.source.replace(/\(\?=.*$/,'$'),'i'); /* a cue on a line of its own: （女） */
/* long cues such as (congregation) would squeeze the words into a narrow column on a phone; a stanza whose cues
   are longer than 5 characters keeps them inline (still small and muted) instead of in their own column */
/* a stanza whose own text starts with its number — (1) on its own line, or (1) before the first words — would show
   the number twice next to the verse number the page already prints ("1 (1)"); that cue is dropped */
const cueNo=c=>{const m=c&&c.match(/^[（(]\s*([0-9０-９]{1,2})\s*[）)]$/);return m?+m[1].replace(/[０-９]/g,d=>String.fromCharCode(d.charCodeAt(0)-0xFEE0)):0};
function stanzaHTML(v,no){let lines=v.trim().split('\n');if(no)lines=lines.filter(l=>!(CUE_ONLY.test(l.trim())&&cueNo(l.trim())===no));
 const cues=lines.map(l=>{const m=l.trim().match(PART_CUE);return m&&no&&cueNo(m[1])===no?null:m});
 if(no)lines=lines.map((l,i)=>{const m=!cues[i]&&l.trim().match(PART_CUE);return m&&cueNo(m[1])===no?m[2]:l});
 const wide=cues.some(m=>m&&m[1].length-2>5);
 const body=lines.map((line,i)=>{const m=cues[i];
  if(!m&&CUE_ONLY.test(line.trim()))return `<span class="ln"><span class="cue-label">${esc(line.trim())}</span></span>`;
  return m?`<span class="ln cue"><span class="cue-label">${esc(m[1])}</span><span>${phrasesHTML(m[2])}</span></span>`:`<span class="ln">${phrasesHTML(line)}</span>`}).join('');
 return `<span class="lines${wide?' inline-cues':''}">${body}</span>`}
/* the last paragraph of a lyric that is a rights notice (©…, 版權所有…, All rights reserved) is not a stanza: no number,
   small print, and it does not count toward the stanzas (2026-11-20: C02's 译词 © 2009 … showed as stanza 4) */
const RIGHTS_RE=/©|版[權权]所有|copyright|all rights reserved/i;
const isRights=(st,i)=>st.length>1&&i===st.length-1&&RIGHTS_RE.test(st[i]);
/* stanza numbers for the lyrics view (2026-12-06; they used to be the block's position, so a chorus counted as a verse and
   C03, C05–C07 read 1 2 3 4 for 1 副歌 2 3, 103 read 1–6 for (1) chorus (2) chorus (3) chorus):
   - lyrics that number their own verses — a block that opens with (1) （２） (Verse 3) — keep those numbers; the blocks
     in between (a chorus written out after each verse, a second half, a leader's intro) get none
   - otherwise blocks are counted 1, 2, 3…, skipping a block whose first line is only a chorus label: （副歌） (副) (Chorus)
     (Refrain) (副歌 I) （副歌女聲） (Repeat Chorus)
   the closing rights notice never gets a number. 0 = no number */
const CHORUS_HEAD=/^[（(]\s*(?:副歌?|(?:repeat\s+)?chorus|refrain)[^）)]*[)）]$/i,VERSE_HEAD=/^[（(]\s*(?:verse\s*)?([0-9０-９]{1,2})\s*[)）]/i;
const headLine=v=>(String(v).trim().split('\n')[0]||'').trim();
const isChorus=v=>CHORUS_HEAD.test(headLine(v));
const verseLabel=v=>{const m=headLine(v).match(VERSE_HEAD);return m?+m[1].replace(/[０-９]/g,d=>String.fromCharCode(d.charCodeAt(0)-0xFEE0)):0};
const stanzaNos=st=>{const lab=st.map(verseLabel),j=lab.findIndex(Boolean);
 /* the first verse left unmarked before a (2) (352's Cantonese lyrics): count back from the first number */
 if(j>0)for(let i=j-1,k=lab[j]-1;i>=0&&k>0;i--)if(!isChorus(st[i])&&!isRights(st,i))lab[i]=k--;
 if(j>=0)return st.map((v,i)=>isRights(st,i)?0:lab[i]);
 let n=0;return st.map((v,i)=>isRights(st,i)||isChorus(v)?0:++n)};
/* the info tab's 作者: one role per line (詞／曲／英譯／翻譯…, split on the ； tidyCredit leaves), and a year range such as
   1813-1882 never breaks at its hyphen (2026-11-21: 100 songs ran it all together and phones cut years and names) */
const creditHTML=c=>c.split('；').map(p=>p.trim()).filter(Boolean).map(p=>`<span class="credit-line">${esc(p).replace(/\d{4}-\d{2,4}/g,'<span class="nowrap">$&</span>')}</span>`).join('');
/* one-of-several segments (.segsm) are radio groups, like the lyric languages: only the checked one is a Tab stop */
const rad=on=>`role="radio" aria-checked="${!!on}" tabindex="${on?0:-1}"`;
function keySub(s){const k=keyLine(s);return esc([k&&'調性 '+k,s.meter].filter(Boolean).join('・'))}
/* the pill stays short: the transposed key is already in the heading and next to the transpose buttons, and on a
   phone the longer text pushed the pill (and everything under it) onto a new line the moment a song was moved */
function quickText(s){const st=S.settings,inst=gmUses(s)?'檔案的樂器':instLabel(allInstOf(s)).split(' ')[0];
 return `${inst}・♩=${bpmFor(s)}・${trText(trFor(s))}`}
const quickSummary=s=>esc(quickText(s));
/* the all-parts sound, from the quick bar or the player. An ensemble gives every part its instrument, so it clears the
   parts picked by hand and opens the mixer to show who plays what (what the ensemble buttons under the mixer used to do) */
function setAllInst(v,s=P.song){if(s&&s.gm){s.gmUse=v==='gm';if(v==='gm'){P.ensCache=null;UI.instChanged();refreshQuick();UI.fillFull();return}}if(s&&SONG_INST[s.id])S.settings.songInst={...S.settings.songInst,[s.id]:v};else S.settings.inst=v;if(ensOf(v)){P.pinst=P.pinst.map(()=>'');UI.mixAdv=true}save.st();UI.instChanged();refreshQuick();UI.fillFull()}
function refreshQuick(){const q=$('#qsum'),v=view();if(q&&v.name==='song'){const s=getSong(v.id);q.innerHTML=quickSummary(s);q.parentNode.setAttribute('aria-label','練唱設定：'+quickText(s))}}
/* the value between − and ＋, and the key it lands on: "+2 F/G" */
const trNum=n=>(n>0?'+':'')+n;
const trKeyHTML=s=>{const n=trFor(s),k=keyText(s);return n&&k?`<span class="trkey">${esc(shiftKey(k,n))}</span>`:''};
/* 詮釋（2026-12-16，Vincent 看到彌賽亞播放器能換詮釋，問詩歌本「在哪裡可以更換詮釋」→「要做」）：詩歌本的表情是播放時照譜算的，
   沒有另外做好的檔案，所以一套詮釋就是把表情參數換一組：收尾漸慢與最後和弦延長多少、強弱拉開多少、強弱拍差多少、句尾怎麼留氣與漸弱、
   圓滑重疊多少、長音裡的漸強弱與樂句起伏多少、預設殘響多少。沒寫到的照預設。速度、移調、音色、自己調過的殘響照各人的設定不動。
   和彌賽亞一樣分練唱、室內合唱、大型合唱、抒情四套（Vincent 2026-12-16 選的）。
   2026-12-24（外部評估第 5 項、Vincent「接著做詮釋聯動」）：詩班的編制（CHOIR_ENS 第二組歌手多少、差幾音分、晚多久，CHOIR_CAST
   整組進得多齊）與站位（STAGE）也跟著換。main²+side² 都約為 1，stageGain 補回寬窄的差，所以響度不變；width 不超過 .7，
   手機單聲道喇叭少掉的在 1.5 dB 以內（同一天 Vincent 聽過第一版：「差別大一點」）。表情關掉時，殘響、編制與站位照樣跟著換 */
const INTERP_TUNE={EXPR,PHRASE,PLAIN,ARCH,LEAN,SUBJECT,LEGATO,CHOIR_SWELL,REVERB,CHOIR_ENS,CHOIR_CAST,STAGE},
 INTERP_BASE=Object.fromEntries(Object.entries(INTERP_TUNE).map(([k,o])=>[k,{...o}]));
const INTERPS=[
 {id:'',label:'預設'},
 /* 練唱：速度不變（2026-12-16 外部評估 P1、Vincent「P4+P1」：練唱要能跟著數拍子，收尾不漸慢、最後和弦不拉長，
    和彌賽亞練唱版「不在終止前漸慢」一致）、強弱與強弱拍都收小、長音不漸強弱、句子乾淨分開、殘響少，聽得清楚每個音 */
 {id:'rehearsal',label:'練唱版',set:{EXPR:{ritTo:1,hold:1,velPow:2.5,velMax:3,gainMax:2.5,beatMid:-1,beatWeak:-2},PLAIN:{weak:-1.2,mid:-.6},
  ARCH:{on:false},LEAN:{on:false},CHOIR_SWELL:{on:false},LEGATO:{lap:.05},PHRASE:{fade:.85,fadeStop:.75},REVERB:{def:.15},
  CHOIR_ENS:{main:.98,side:.2,cents:[1,4],lag:[.004,.01]},CHOIR_CAST:{lead:.003,cents:1},STAGE:{width:.2,pan:.7}}},
 /* 古樂（只有這個播放器有，上游沒有）：拍子的強弱清楚、句子分得開、長音不鼓起來、收尾不拖、殘響少；主題的聲部靠前一點 */
 {id:'period',label:'古樂版',set:{EXPR:{ritTo:.82,hold:1.3,velPow:3.7,beatMid:-1.8,beatWeak:-3.6},PLAIN:{weak:-2.1,mid:-1},LEGATO:{lap:.05},
  CHOIR_SWELL:{up:1,end:-1.8},PHRASE:{comma:.36,stop:.52,fade:.72},SUBJECT:{lift:3},REVERB:{def:.18}}},
 /* 室內合唱：小編制，強弱細、起伏收斂，句尾輕輕放、殘響近 */
 {id:'chamber',label:'室內合唱版',set:{EXPR:{ritTo:.78,hold:1.4,velPow:3,velMax:3.5,gainMax:3},ARCH:{db:2,range:2.5},
  CHOIR_SWELL:{up:1.2,end:-1.2},PHRASE:{comma:.28,stop:.45},LEGATO:{lap:.07},REVERB:{def:.18},
  CHOIR_ENS:{main:.95,side:.31,cents:[2,6],lag:[.005,.016]},CHOIR_CAST:{lead:.007,cents:2},STAGE:{width:.25,pan:.2}}},
 /* 大型合唱：強弱拉更開、強拍更明顯、收尾更慢、最後和弦拉更長、長音漸強更多、主題更突出、殘響大 */
 {id:'grand',label:'大型合唱版',set:{EXPR:{ritTo:.62,hold:1.9,velPow:4.2,velMax:5.5,gainMax:5,beatMid:-1.8,beatWeak:-3.5},PLAIN:{weak:-2.2,mid:-1.1},
  ARCH:{db:3.5,range:4},CHOIR_SWELL:{up:2.2,end:-2},SUBJECT:{lift:3},PHRASE:{stop:.6,fadeStop:.5},REVERB:{def:.4},
  CHOIR_ENS:{main:.71,side:.705,cents:[8,18],lag:[.015,.055]},CHOIR_CAST:{lead:.022,cents:6},STAGE:{width:.7,pan:.65}}},
 /* 抒情：音與音連得更緊、強弱拍淡、句尾留氣短而漸弱長、樂句與和聲起伏大、收尾慢而長 */
 {id:'lyrical',label:'抒情版',set:{EXPR:{ritTo:.66,hold:1.8,beatMid:-1,beatWeak:-2,breath:.08},PLAIN:{weak:-1.2,mid:-.6},LEGATO:{lap:.12},
  PHRASE:{comma:.24,stop:.4,fade:.8,fadeStop:.6},ARCH:{db:3.5,range:3.5},LEAN:{up:2.2,down:-2},CHOIR_SWELL:{up:2.2,peak:.5},REVERB:{def:.32},
  CHOIR_ENS:{main:.79,side:.613,cents:[6,13],lag:[.012,.04]},CHOIR_CAST:{lead:.014},STAGE:{width:.52,pan:.45}}}];
const interpOf=id=>INTERPS.find(x=>x.id===id)||INTERPS[0];
/* 先全部回到預設，再蓋上這套的值；回傳實際用的 id（不認得的回到預設） */
function applyInterp(id){const it=interpOf(id);for(const[k,o]of Object.entries(INTERP_TUNE))Object.assign(o,INTERP_BASE[k],(it.set||{})[k]);return it.id}
function quickBar(s){const st=S.settings,b=bpmFor(s),o=Math.round(baseBpm(s)),n=trFor(s);
 return `<div class="quick" id="quick" aria-label="練唱設定" ${S.quickOpen?'':'hidden'}>
  <label class="qgrp" for="qinst">音色<select id="qinst">${instOptions(allInstOf(s),s)}</select></label>
  <span class="qgrp"><label for="qbpm">速度</label><button class="icon-btn icon-btn--bordered" data-act="qtempo" data-d="-1" aria-label="每分鐘少 1 拍">−</button><input class="bpm" id="qbpm" type="number" inputmode="numeric" min="${BPM_MIN}" max="${BPM_MAX}" value="${b||''}" aria-describedby="qbpmU"><button class="icon-btn icon-btn--bordered" data-act="qtempo" data-d="1" aria-label="每分鐘多 1 拍">＋</button><span id="qbpmU">拍／分</span><button class="btn small" data-act="qbpmreset" id="qbpmreset" ${b===o?'hidden':''}>原速 ${o}</button></span>
  <span class="qgrp">移調<button class="icon-btn icon-btn--bordered" data-act="qtr" data-d="-1" aria-label="降半音">−</button><span class="num val" id="qtrV">${trNum(n)}${trKeyHTML(s)}</span><button class="icon-btn icon-btn--bordered" data-act="qtr" data-d="1" aria-label="升半音">＋</button><button class="btn small" data-act="qtrreset" id="qtrreset" ${n?'':'hidden'}>原調</button></span>
  <label class="qgrp" for="qcount">預備拍<select id="qcount">${COUNT_BARS.map(([k,n])=>`<option value="${k}"${k===(+st.countIn||0)?' selected':''}>${n}</option>`).join('')}</select></label>
  ${hasMusic(s)?'<button class="btn" data-act="pitch" title="先聽開頭的和弦，再聽我的聲部的第一個音">給音</button>':''}
  <button class="btn" data-act="qmix">分部練唱</button></div>`}
/* the song page opens the player or the recorder on its own song: load it unless it is the one already in the player */
function solo(s){if(!P.song||P.song.id!==s.id){P.queue={ids:[s.id],i:0,name:''};P.load(s)}}
/* 預備拍: how many bars to count before the music (2026-12-23) */
const COUNT_BARS=[[0,'關'],[1,'1 小節'],[2,'2 小節']];
function setCount(n){S.settings.countIn=COUNT_BARS.some(x=>x[0]===n)?n:0;save.st();const q=$('#qcount');if(q)q.value=S.settings.countIn;UI.loopBar();UI.fillFull()}
/* sets the chosen BPM for one song; the original tempo is stored as "no override" */
function setBpm(s,v){if(!s||!baseBpm(s))return;const o=Math.round(baseBpm(s));v=Math.round(+v);if(!(v>0))v=o;v=Math.max(BPM_MIN,Math.min(BPM_MAX,v));
 S.settings.bpm=S.settings.bpm||{};if(v===o)delete S.settings.bpm[s.id];else S.settings.bpm[s.id]=v;
 if(P.song&&P.song.id===s.id){const now=P.now(),was=P.active();P.halt();S.settings.tempo=rateFor(s)*P.rampPct();P.pos=now;if(was)P.play();UI.progress();UI.loopBar()}
 save.st();
 const q=$('#qbpm');if(q&&view().name==='song'&&view().id===s.id&&document.activeElement!==q)q.value=v;
 const r=$('#qbpmreset');if(r&&view().id===s.id)r.hidden=v===o;
 const t=$('#tempo');if(t&&P.song&&P.song.id===s.id){t.value=v;$('#tempoV').textContent=v;const pr=$('#tempoReset');if(pr)pr.hidden=v===o}
 refreshQuick()}
/* sets the transpose for one song; 0 (the original key) is stored as "no override" */
function setTranspose(s,v){if(!s)return;v=Math.max(-12,Math.min(12,Math.round(+v)||0));
 S.settings.tr=S.settings.tr||{};if(v)S.settings.tr[s.id]=v;else delete S.settings.tr[s.id];
 if(P.song&&P.song.id===s.id)P.restart();save.st();{const k=keyText(s);say(v?`移調${trText(v)}${k?'，'+shiftKey(k,v):''}`:'原調')}
 const html=trNum(v)+trKeyHTML(s),vw=view();
 if(vw.name==='song'&&vw.id===s.id){const q=$('#qtrV');if(q)q.innerHTML=html;const r=$('#qtrreset');if(r)r.hidden=!v;const k=$('#keyline');if(k)k.innerHTML=keySub(s);
  if(S.songTab==='score'||S.songTab==='info')renderSongBody()} /* the staff, the original-sheet note and the info key follow */
 if(P.song&&P.song.id===s.id){const r=$('#trV');if(r)r.innerHTML=html;const pr=$('#trReset');if(pr)pr.hidden=!v;const k=$('#npKey');if(k)k.textContent=keyLine(s)}
 refreshQuick()}
/* the original sheet is a picture and can't move; after a transpose it says so, instead of showing a key nobody chose */
function sheetTrNote(s){const n=trFor(s);if(!n)return '';const k=keyText(s);
 return `<div class="notice" role="note"><span>原版歌譜是原調${k?' '+esc(k):''}；播放已${trText(n)}${k?'（'+esc(shiftKey(k,n))+'）':''}。</span>${hasScore(s)?'<button class="btn small" data-act="smode" data-k="auto">看移調後的五線譜</button>':''}</div>`}
function songBody(s){
 getScore(s);
 if(S.songTab==='lyrics'){
  const avail=langsWith(s);let l=S.pickLang||S.lang;if(!S.pickLang&&!avail.includes(l)&&avail.length)l=avail[0];S.curLang=l;
  const edited=S.edits[s.id]&&S.edits[s.id][l]!=null;
  const chips=LANGS.map(([k,n])=>`<button class="chip ${avail.includes(k)?'has':'none'}" role="radio" aria-checked="${k===l}" tabindex="${k===l?0:-1}" data-act="lang" data-k="${k}" title="${LANG_NAME[k]}${avail.includes(k)?'':'（沒有歌詞）'}" aria-label="${LANG_NAME[k]}${avail.includes(k)?'':'（沒有歌詞）'}">${n}</button>`).join('');
  if(S.editingLyric)return `<div class="lyrbar"><div class="chips" role="radiogroup" aria-label="歌詞語言">${chips}</div></div>
   <textarea class="lyedit" id="lyedit" aria-label="編輯${LANG_NAME[l]}歌詞">${esc(lyricOf(s,l))}</textarea>
   <p class="hint">段落之間空一行。單獨一行 --- 表示投影片在這裡換頁（歌詞頁不顯示）。編輯只存在這台裝置，不會改動原始歌詞。</p>
   <div class="row mt-4"><button class="btn primary" data-act="lysave">儲存</button><button class="btn" data-act="lycancel">取消</button>${edited&&s.lyrics&&s.lyrics[l]?'<button class="btn danger" data-act="lyreset">還原原始歌詞</button>':''}</div>`;
  const txt=lyricOf(s,l).trim();
  const st=txt?txt.split(/\n\s*\n/).map(v=>v.split('\n').filter(l=>l.trim()!=='---').join('\n')).filter(v=>v.trim()):[];
  return `<div class="lyrbar"><div class="chips" role="radiogroup" aria-label="歌詞語言">${chips}</div><div class="row"><button class="icon-btn icon-btn--bordered" data-act="fs" data-d="-2" aria-label="A− 縮小字體">A−</button><button class="icon-btn icon-btn--bordered" data-act="fs" data-d="2" aria-label="A＋ 放大字體">A＋</button><button class="icon-btn icon-btn--bordered" data-act="lyedit" aria-label="編輯歌詞" title="編輯歌詞">${IC.edit}</button></div></div>
   ${st.length?`<article class="lyrics${stanzaNos(st).filter(Boolean).length<2?' single':''}" id="lyr" style="font-size:${S.fontSize}px" lang="${{eng:'en',chs:'zh-Hans',yue:'yue-Hant',tw:'nan-Hant-TW'}[l]||'zh-Hant'}">${st.map((v,i)=>isRights(st,i)?`<p class="rights">${stanzaHTML(v,0)}</p>`:!stanzaNos(st)[i]?`<p class="${isChorus(v)?'chorus':'unnumbered'}"><span class="verse-gap"></span>${stanzaHTML(v,0)}</p>`:`<p><span class="verse-num">${stanzaNos(st)[i]}</span>${stanzaHTML(v,stanzaNos(st)[i])}</p>`).join('')}</article>
   <p class="hint">${LANG_NAME[l]}${edited?'<span class="edited">已編輯</span>':''}・雙指開合或按 A−／A＋ 調整字級${avail.length<LANGS.length?'・虛線框的語言沒有歌詞':''}</p>`
   :`<div class="empty">這首詩歌沒有${LANG_NAME[l]}歌詞（可能受版權限制）。<br>按這一列最右邊的鉛筆圖示，可以自行加入。</div>`}`}
 if(S.songTab==='score'){
  const parts=getScore(s)?getScore(s).parts:[];
  if(waitsMusic(s)&&(S.scoreMode==='auto'||!hasImgs(s)))return `<div class="empty" role="status">${s.musicLost?MUSIC.LOST.replace('再按一次','重新打開這首歌'):'正在載入歌譜…'}</div>`;
  if(!hasScore(s)&&!hasImgs(s))return `<div class="empty">這首詩歌還沒有歌譜。</div>`;
  const mode=(S.scoreMode||'img')==='img'&&hasImgs(s)||!hasScore(s)?'img':'auto';
  return `<div class="lyrbar"><div class="row">${hasScore(s)&&hasImgs(s)?`<span class="segsm" role="radiogroup" aria-label="歌譜顯示方式"><button ${rad(mode==='img')} data-act="smode" data-k="img">原版歌譜</button><button ${rad(mode==='auto')} data-act="smode" data-k="auto">自動五線譜</button></span>`:''}
   ${mode==='auto'?`<button class="btn tog" aria-pressed="${S.settings.color}" data-act="scolor">聲部上色</button><button class="btn tog" aria-pressed="${!!S.settings.nums}" data-act="snums">簡譜</button>`:''}</div>
   <div class="row"><button class="icon-btn icon-btn--bordered" data-act="zoom" data-d="-0.15" aria-label="縮小歌譜">−</button><button class="icon-btn icon-btn--bordered" data-act="zoom" data-d="0.15" aria-label="放大歌譜">＋</button></div></div>
   ${mode==='auto'?`<div class="loopbar" id="loopbar"></div><div class="scorewrap" id="scorewrap"></div><p class="hint">${parts.map((p,i)=>isPianoPart(parts,i)?'':`<span class="nowrap"><span class="partdot" style="--voice-color:${S.settings.color?`var(--voice-${i%6})`:'var(--ink)'}"></span>${esc(p.name)}</span>`).filter(Boolean).join('　')}<br>${parts.some((_,i)=>isPianoPart(parts,i))?`${[...new Set(parts.filter((_,i)=>isPianoPart(parts,i)).map(p=>backingOf(p)[2]))].join('、')}伴奏沒有畫出來。`:''}由音樂資料自動排版，僅供練唱參考。播放時金色游標會跟著走；點一下任一小節，就從那一小節開始。</p>`
   :`${sheetTrNote(s)}<div class="scoreimgs">${imgsOf(s).map((src,i)=>`<img ${/^sheets\//.test(src)?`data-sheet="${esc(src.slice(7))}"`:`src="${esc(src)}"`} alt="歌譜第 ${i+1} 頁" style="width:${Math.round(100*S.settings.zoom)}%" data-fallback="${/^https?:/.test(src)?esc(src):''}">`).join('')}</div>`}`}
 if(S.songTab==='video'){
  const vs=videosOf(s);
  if(!vs.length)return `<div class="empty">這首詩歌還沒有參考影片。${s.builtin?'':'<br>按上方的「編輯詩歌」（鉛筆）即可加入影片連結。'}</div>`;
  return `<div class="plcards">${vs.map((v,i)=>{let host='';try{host=new URL(v.url).hostname.replace(/^www\./,'')}catch(e){}
   return `<a class="plcard" href="${esc(v.url)}" target="_blank" rel="noopener"><span class="ic">${IC.play}</span><span class="row-title"><b>${esc(v.title||('參考影片 '+(i+1)))}</b><small>${esc(host)}</small></span>${IC.ext}</a>`}).join('')}</div>`}
 const parts=getScore(s)?getScore(s).parts:[];
 return `<div class="card"><dl class="info">
  <dt>編號</dt><dd>${esc(s.no||'—')}</dd>
  ${s.title&&s.title.eng&&titleOf(s)!==s.title.eng?`<dt>英文歌名</dt><dd>${esc(s.title.eng)}</dd>`:''}
  <dt>調性</dt><dd>${esc(keyLine(s)||'—')}</dd><dt>韻律／拍號</dt><dd>${esc(s.meter||'—')}</dd>
  ${s.credit?`<dt>作者</dt><dd>${creditHTML(s.credit)}</dd>`:`<dt>作詞</dt><dd>${esc(s.words||'—')}</dd><dt>作曲</dt><dd>${esc(s.music||'—')}</dd>`}
  ${s.tune?`<dt>曲調名</dt><dd>${esc(s.tune)}</dd>`:''}
  <dt>聲部</dt><dd>${parts.length?parts.map((p,i)=>`<span class="nowrap"><span class="partdot" style="--voice-color:var(--voice-${i%6})"></span>${esc(p.name)}</span>`).join('　'):'—'}</dd>
  ${getScore(s)&&getScore(s).origTracks?`<dt>MIDI 音軌</dt><dd>原始 ${getScore(s).origTracks} 軌${getScore(s).splitNote?'・'+esc(getScore(s).splitNote):''}</dd>`:''}
  <dt>歌詞語言</dt><dd>${langsWith(s).map(l=>LANG_NAME[l]).join('、')||'—'}</dd></dl>
  ${s.scripture&&(s.scripture.text||s.scripture.ref)?`<div class="verse">${esc(s.scripture.text||'')}<cite>${esc(s.scripture.ref||'')}</cite></div>`:''}</div>
  `}

/* a playlist entry is a song id (string) or an order-of-service item {type,title,text} */
const ITEM_KIND={reading:'啟應文',prayer:'禱告',other:'程序'};
const isItem=x=>x&&typeof x==='object';
const plSongs=p=>p.songs.filter(x=>typeof x==='string');
const plItemCount=p=>p.songs.filter(isItem).length;
const plCount=p=>`${plSongs(p).length} 首詩歌${plItemCount(p)?`・${plItemCount(p)} 項程序`:''}`;
/* 啟／應／齊 at the start of a line (full- or half-width colon) */
const parseReading=t=>String(t||'').split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{const m=l.match(/^(啟|應|齊)\s*[：:]\s*(.*)$/);return m?{r:m[1],t:m[2]}:{r:'',t:l}});
function itemBodyHTML(it){
 if(it.type==='reading'){const ls=parseReading(it.text);const c={啟:'rl',應:'rc',齊:'ra'};
  return `<p class="legend"><span>啟＝領讀</span><span>應＝會眾</span><span>齊＝同聲</span></p><div class="resp">${ls.map(x=>x.r?`<div class="${c[x.r]}"><span class="role">${x.r}</span><span class="t">${esc(x.t)}</span></div>`:`<div class="rp"><span class="t">${esc(x.t)}</span></div>`).join('')}</div>`}
 return it.text?`<p>${esc(it.text)}</p>`:''}
function itemRow(it,i){const first=String(it.text||'').split('\n').map(l=>l.replace(/^(啟|應|齊)\s*[：:]\s*/,'').trim()).find(Boolean)||'';
 return `<button class="songrow" data-act="openitem" data-i="${i}"><span class="kindtag">${ITEM_KIND[it.type]||'程序'}</span><span class="row-title"><b>${esc(it.title)}</b><small>${esc(first)||'&nbsp;'}</small></span></button>`}
function vItem(p,i){const it=p.songs[i];
 return `<section class="songhead"><span class="label">${esc(p.name)}・${ITEM_KIND[it.type]||'程序'}</span><h2>${esc(it.title)}</h2></section>
  <div class="lyrbar"><span></span><div class="row"><button class="icon-btn icon-btn--bordered" data-act="fs" data-d="-2" aria-label="A− 縮小字體">A−</button><button class="icon-btn icon-btn--bordered" data-act="fs" data-d="2" aria-label="A＋ 放大字體">A＋</button><button class="icon-btn icon-btn--bordered" data-act="itemedit" data-i="${i}" aria-label="編輯${ITEM_KIND[it.type]||'程序'}" title="編輯">${IC.edit}</button></div></div>
  ${it.text?`<article class="itembody" id="lyr" style="font-size:${S.fontSize}px">${itemBodyHTML(it)}</article>`:`<div class="empty">這一項沒有內容。<br>按這一列最右邊的鉛筆圖示，可以加入說明文字。</div>`}`}
/* add or edit an item in a bottom sheet; i = -1 adds to the end */
function itemForm(pl,type,i){const it=i>=0?pl.songs[i]:{type,title:type==='prayer'?HT('禱告'):'',text:''},k=ITEM_KIND[type]||'程序';
 const el=sheet(`<h3>${i>=0?'編輯':'加入'}${k}</h3><form class="form" id="itf" novalidate><div class="field"><label for="it-title">標題</label><input id="it-title" maxlength="40" value="${esc(it.title)}" placeholder="${type==='reading'?'例：詩篇 96':type==='prayer'?'例：禱告':'例：講道、聖餐、報告、奉獻'}"></div>
  <div class="field"><label for="it-text">${type==='reading'?'經文':'內容（可留白）'}</label><textarea id="it-text" class="sharebox ${type==='reading'?'textarea--tall':'textarea--medium'}">${esc(it.text||'')}</textarea></div>
  ${type==='reading'?'<p class="hint">每行開頭寫「啟：」「應：」或「齊：」，會分別標示領讀、會眾、同聲。</p>':''}
  <div class="row actions"><button type="button" class="btn" data-no>取消</button><button class="btn primary">${i>=0?'儲存':'加入歌單'}</button></div></form>`);
 el.querySelector('[data-no]').onclick=closeSheet;
 el.querySelector('#itf').onsubmit=e=>{e.preventDefault();const title=el.querySelector('#it-title').value.trim(),text=el.querySelector('#it-text').value.replace(/\s+$/,'');
  if(!title){fieldError(el.querySelector('#it-title'),'請填寫標題');return}
  if(type==='reading'&&!text.trim()){fieldError(el.querySelector('#it-text'),'請貼上啟應文經文');return}
  const n={type,title,text};if(i>=0)pl.songs[i]=n;else pl.songs.push(n);save.pl();closeSheet();render();toast(i>=0?'已儲存':`已加入「${title}」`)}}

function vPls(){
 return `${plLocalNote()}<div class="listhead mt-0"><span class="label">我的歌單</span><div class="row"><button class="btn" data-act="importpl">匯入歌單</button><button class="btn primary" data-act="newpl">${IC.plus}新歌單</button></div></div>
 ${S.playlists.length?`<div class="plcards">${S.playlists.map(p=>`<button class="plcard" data-act="openpl" data-id="${p.id}"><span class="ic">${IC.list}</span><span class="row-title"><b>${esc(p.name)}</b><small>${plCount(p)}</small></span>${IC.chevron}</button>`).join('')}</div>`
 :`<div class="empty">還沒有歌單。<br>按「新歌單」建立，或在詩歌旁按 ＋ 加入。</div>`}`}
/* a removed row leaves a 復原 line in its place until the next edit, so a mis-tap on × (right beside ↓) — or a
   typed 啟應文 — isn't lost for good. It is a real row with a real button, not an aria-hidden toast */
function undoRow(p,i){const u=S.plUndo;return u&&u.pl===p.id&&u.i===i&&S.plEdit?`<div class="plrow plrow--undo"><span class="row-title">已移除《${esc(u.title)}》</span><button class="btn small" data-act="plundo">復原</button></div>`:''}
const plTitle=x=>isItem(x)?x.title:titleOf(getSong(x)||{});
/* edits redraw the page; focus goes back to the control the person was on, at its new place */
function plFocus(sel){const b=$(sel);if(b&&!b.disabled)b.focus({preventScroll:false});else{const h=$('#main h2');if(h)h.focus()}}
/* said when a playlist is made, not only on the help page: an iPad and a phone keep two separate sets of lists */
/* stays on the page until dismissed (remembered in settings). It used to be a 2.4 s toast after creating a playlist:
   too long to read in that time, and it sat over 刪除歌單 while it showed */
const PL_LOCAL_NOTE='歌單只存在這台裝置。換裝置前，請到「說明」匯出備份，或用「分享」傳過去。';
function plLocalNote(){return S.settings.plNoteHidden?'':`<div class="notice" role="note" data-note="pl-local"><span>${PL_LOCAL_NOTE}</span><button class="icon-btn icon-btn--muted" data-act="plnotehide" aria-label="關閉提示">${IC.x}</button></div>`}
function vPl(p){
 const rows=p.songs.map((id,i)=>{const it=isItem(id)?id:null,s=it?null:getSong(id);if(!it&&!s)return '';
  const before=p.songs.slice(0,i).filter(x=>typeof x==='string').length;
  const nm=esc(it?it.title:titleOf(s));
  return `${undoRow(p,i)}<div class="plrow">${it?itemRow(it,i):songRow(s)}${S.plEdit?`<button class="icon-btn icon-btn--muted" data-act="plmv" data-i="${i}" data-d="-1" aria-label="上移《${nm}》" ${i?'':'disabled'}>${IC.up}</button><button class="icon-btn icon-btn--muted" data-act="plmv" data-i="${i}" data-d="1" aria-label="下移《${nm}》" ${i<p.songs.length-1?'':'disabled'}>${IC.down}</button>${it?`<button class="icon-btn icon-btn--muted" data-act="itemedit" data-i="${i}" aria-label="編輯「${esc(it.title)}」">${IC.edit}</button>`:''}<button class="icon-btn icon-btn--muted" data-act="plrm" data-i="${i}" aria-label="從歌單移除《${nm}》">${IC.x}</button>`:it?'<span class="spacer"></span>':`<button class="icon-btn icon-btn--muted" data-act="plplay" data-i="${before}" aria-label="從這首開始播放">${IC.play}</button>`}</div>`}).join('');
 return `${plLocalNote()}<section class="songhead"><span class="label">歌單</span><h2>${esc(p.name)}</h2><div class="sub">${plCount(p)}</div>
  <div class="row"><button class="btn primary" data-act="plplay" data-i="0" ${plSongs(p).length?'':'disabled'}>${IC.play}播放歌單</button><button class="btn" data-act="plshare" ${p.songs.length?'':'disabled'}>${IC.share}分享</button>${CAN_EXPORT?`<button class="btn" data-act="plppt" ${p.songs.length?'':'disabled'}>${IC.slides}輸出投影片</button>`:''}<button class="btn tog" aria-pressed="${S.plEdit}" data-act="pledit">${IC.edit}${S.plEdit?'完成':'編輯歌單'}</button></div>
  ${S.plEdit?'<div class="row"><button class="btn" data-act="plrename">重新命名</button></div>':''}</section>
  ${p.songs.length||S.plUndo&&S.plUndo.pl===p.id?`<div class="songlist${S.plEdit?' editing':''}">${rows}${undoRow(p,p.songs.length)}</div>`:`<div class="empty">這個歌單還沒有詩歌。<br><button class="btn" data-act="pladd" data-t="song">${IC.plus}加入詩歌</button></div>`}
  ${S.plEdit?`<div class="pladd"><button class="btn" data-act="pladd" data-t="song">${IC.plus}詩歌</button><button class="btn" data-act="pladd" data-t="reading">${IC.plus}啟應文</button><button class="btn" data-act="pladd" data-t="prayer">${IC.plus}禱告</button><button class="btn" data-act="pladd" data-t="other">${IC.plus}其他程序</button></div><p class="hint">講道、聖餐、報告、奉獻可用「其他程序」。</p>`:''}
  <div class="pl-foot"><button class="btn danger" data-act="pldel">${IC.trash}刪除歌單</button></div>`}

/* help is grouped by task (find a song, read and transpose the score, rehearse, build Sunday's list), not one long
   feature list where 移調 hid inside 分部練唱 */
function vHelp(){return `<div class="help">
 <section class="songhead"><span class="label">關於</span><h2>合唱分部練唱</h2><div class="sub">${window.HYMNAL_ABOUT||''}</div></section>
 <div class="verse">當用詩章、頌詞、靈歌，彼此對說，口唱心和地讚美主。<cite>以弗所書 5:19（和合本）</cite></div>
 <h3>找歌</h3><div class="card"><ul>
  <li><b>搜尋</b>：輸入編號、歌名、作者或歌詞裡的一句話。編號完全相同的排最前，接著是歌名，最後才是只在歌詞裡出現的歌（會顯示命中的那一句）。每一列右邊是這首歌的調性。</li>
  <li><b>歌詞</b>：繁體、簡體、粵語、英語、台語，用語言鍵切換；預設語言跟著裝置語系。雙指開合或 A−／A＋ 調整字級。</li>
  <li><b>編輯歌詞</b>：每種語言都能自己修改或補上，隨時可還原原始歌詞。</li>
  <li><b>資訊</b>：調性、韻律、作詞作曲與相關經文。</li>
  <li><b>影片</b>：每首詩歌可附參考影片連結。</li></ul></div>
 <h3>看譜與移調</h3><div class="card"><ul>
  <li><b>歌譜</b>：可看原版歌譜圖片，或切到「自動五線譜」：依音樂資料自動排版，會跟著移調（原版歌譜是圖片，維持原調），含休止符、連結線、轉調與換拍號，各聲部用顏色區分（關閉「聲部上色」時，同一譜表上方聲部符桿朝上、下方聲部朝下），播放時金色游標會跟著走。按「簡譜」，每個音加上首調的數字（1 是這個調的 do，小調以 6 為主音）：上方聲部寫在譜表上面、下方聲部寫在下面，數字上下的點是高低八度；移調時數字不變。</li>
  <li><b>移調</b>：在詩歌頁按練唱設定，或在播放器裡，用 −／＋ 一次移半音，旁邊會顯示移到哪個調。每首歌各自移，換頁時保留；重新開啟詩歌本後回到原調，按「原調」可立刻還原。</li></ul></div>
 <h3>練唱</h3><div class="card"><ul>
  <li><b>從某一小節練</b>：在「自動五線譜」上點任一小節，就從那一小節開始（停著的時候，按播放才開始）。每一行開頭的小數字是小節號；以弱起開頭的歌，第一個不完整的小節在選單裡寫「弱起」。</li>
  <li><b>反覆練唱</b>：在自動五線譜上方選「第幾到第幾小節」，按「反覆這段」，就會一直反覆那幾小節，五線譜上會用淡金色標出範圍；再按一次「取消反覆」。點範圍外的小節或拖動進度條到範圍外，也會取消反覆。只記在這次頁面，不會存下來。</li>
  <li><b>逐輪加速</b>：反覆練唱時按「逐輪加速」，第一輪用七成速度，之後每一輪快一點，第七輪回到你設定的速度，就一直用那個速度。暫停再播會接著原來那一輪；按 ■ 停止、換小節或換歌就從七成重新開始。鎖定螢幕或切到別的 App 時，直接用你設定的速度反覆。</li>
  <li><b>預備拍</b>：在詩歌頁按練唱設定，或在播放器裡，選 1 小節或 2 小節，按播放時就先敲拍子再開始，第一拍的聲音比較高。弱起的歌會多敲弱起那一小節前面的拍子，數到第一個音為止。反覆練唱時按「每輪預備拍」，每一輪之間也會先敲。選一次就記在這台裝置。</li>
  <li><b>給音</b>：按「給音」會先彈開頭的和弦；選了「我的聲部」，接著再彈那一部的第一個音。從中間某一小節開始或反覆一段時，給的是那裡的音；移調後給移調後的音。</li>
  ${AF?`<li><b>背景播放</b>：在播放器裡打開後，鎖定螢幕或切到別的 App 也會繼續播，歌單會接著播下一首。按播放後會先在這台裝置準備，好了會寫在下面；還沒準備好就離開，會先暫停。換速度、音色或聲部時要重新準備。</li>
  <li><b>做成音檔</b>：在播放器裡按「做成音檔」，會照現在的聲部、音色、速度與移調做成一個檔，可以下載或傳給別人；正在反覆一段時，用你設定的速度，做的是那一段連播 4 次。</li>`:''}
  ${REC?`<li><b>錄下自己</b>：在詩歌頁按「錄下自己」，或在播放器裡按「錄音」，再按「開始錄音」，敲完預備拍就跟著伴奏唱，按「停止」或唱完之後，馬上能聽自己和伴奏合在一起。正在反覆一段時，錄的是那一段，唱一次。請戴耳機，伴奏才不會一起錄進去；藍牙耳機的聲音會慢一點，對不準時按「早一點」或「晚一點」調整。錄音只留在這台裝置，不會上傳，關掉那個畫面就清掉。</li>`:''}
  ${TUNE?`<li><b>看音準</b>：在詩歌頁按「看音準」，或在播放器的「看音準」按「打開」，選自己的聲部，再按「開始」跟著伴奏唱。橫條是譜上的音，線是你唱的音，落在橫條上就是準；太高顯示「偏高」，太低顯示「偏低」。平常差半個半音以內都算準，想練得更準，把「一般」改成「嚴格」（四分之一個半音）。差八度不算錯。正在反覆一段時，會一輪一輪練下去。請戴耳機，在安靜的地方唱，不然會把伴奏當成你的聲音。聲音不錄下來，也不上傳。</li>`:''}
  <li><b>我的聲部</b>：在播放器的「分部練唱」選 S、A、T 或 B，那一部會比較大聲，其他聲部變成小聲的伴奏。選一次就記在這台裝置，換歌也有效；選「不指定」或按「還原聲部」就回到平常的音量。</li>
  <li><b>分部練唱</b>：在播放器裡點聲部名稱開關該聲部，按旁邊的「獨」（或長按聲部名稱）只聽這一部；「關閉的聲部」選「小聲」，就能留著其他聲部當伴奏。在詩歌頁按練唱設定，再按「分部練唱」也能打開。有伴奏的歌，聲部清單上方多一個「伴奏」：選「只有人聲」練和聲，選「只有伴奏」跟著唱，換歌會沿用，重新開啟後回到「人聲＋伴奏」；伴奏的每一種樂器也能單獨開關。按「調整各聲部音量與音色」可分聲部調音量，並從 ${INSTS.length} 種音色中整體或分聲部選擇。預設的「鋼琴（輕量版）」少載輕聲與輪替錄音，手機比較不會因記憶體不足重新載入；新手機或電腦可改選「鋼琴」，力度變化較完整。聲部設定在反覆播放、循環歌單、按 ■ 停止時都會保留，按「還原聲部」才回到預設。</li>
  <li><b>速度</b>：以每分鐘幾拍設定，可按 −／＋ 或直接輸入數字。每首詩歌各自記住自己的速度，按「原速」即可還原。</li>
  <li><b>表情</b>：開著時，全曲最後兩小節會漸慢、最後一個和弦拉長、長音後留一口氣、照拍號帶出強弱拍（四拍「強弱次強弱」、三拍「強弱弱」、兩拍「強弱」）、每個聲部自己的強弱也會拉開；聲部之間的音量比例、歌譜和原本的速度設定都不變。預設開啟，可以在播放器裡關掉；練拍子時建議關著。</li></ul></div>
 <h3>排主日歌單</h3><div class="card"><ul>
  <li><b>歌單</b>：建立、改名、調整順序。按「編輯歌單」→「＋ 詩歌」可以直接搜尋加歌，不必回「詩歌」頁；也能加入啟應文、禱告、講道等敬拜程序，播放時只播詩歌。可透過 LINE、WhatsApp、微信、電子郵件分享，對方貼上歌單代碼即可匯入，啟應文內容也會一起帶過去。</li>
  <li><b>新增詩歌</b>：匯入標準 MIDI 檔（每個音軌成為一個聲部；彈和弦的音軌會依音高拆成幾個聲部）、歌譜圖片、多語歌詞與影片連結。</li></ul></div>
 <h3>意見回饋</h3><div class="card"><p class="mt-0">遇到問題或有建議，請按「填寫回饋」寫下來${window.HymnalAPI&&window.HymnalAPI.feedback?'送出，會直接傳給維護者':'，再傳給維護者'}。手機型號、瀏覽器與 App 版本會一起附上，方便找出問題。</p>
  <div class="row"><button class="btn primary" data-act="feedback">填寫回饋</button>${window.HYMNAL_VERSION?'<a class="btn" href="guide.html" target="_blank" rel="noopener">使用說明</a>':''}</div><p class="hint">目前版本：${esc(APP_VERSION)}</p></div>
${window.HymnalOffline?window.HymnalOffline.card():''} <h3>資料與備份</h3><div class="card"><p class="mt-0">歌單、編輯過的歌詞和新增的詩歌都存在這個瀏覽器裡，不會上傳。換裝置或清除瀏覽資料前請先備份。</p>
  <div class="row"><button class="btn" data-act="bkexport">${IC.copy}匯出備份</button><button class="btn" data-act="bkimport">匯入備份</button></div></div>
 <h3>版權說明</h3><div class="card"><p class="m-0">${window.HYMNAL_CREDIT||''}經文取自《和合本》。${Object.keys(SAMPLE_SETS).length?'鋼琴音色取自 Alexander Holm 的 <a href="https://github.com/sfzinstruments/SalamanderGrandPiano" target="_blank" rel="noopener">Salamander Grand Piano V3</a>，採 <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a> 授權；管風琴（含踏板，Ivy Audio 的 Simon Dalzell 錄製）、柔和風琴（Renaissance Organ 的 8 呎音栓）、薩克斯風、豎琴、顫音琴音色取自 Versilian Studios 的 <a href="https://github.com/sgossner/VCSL" target="_blank" rel="noopener">VCSL</a>，採 <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener">CC0</a>；弦樂（含低音提琴）、定音鼓、長笛、雙簧管、單簧管、低音管、銅管、小號、長號、低音號、定音鼓與鼓組（大鼓、小鼓、銅鈸、鈴鼓、三角鐵）音色取自 Versilian Studios（Sam Gossner）的 <a href="https://github.com/sgossner/VSCO-2-CE" target="_blank" rel="noopener">VSCO-2 Community Edition</a>，採 CC0；殘響的空間取自 <a href="https://www.openairlib.net/" target="_blank" rel="noopener">OpenAIR</a> 的 St. George’s Episcopal Church（Adam Townsell 錄製）與比利時 Molenbeek-Wersbeek 的 Saint Lawrence Church（小禮拜堂），皆為公有領域；電鋼琴音色取自 Jeff Learman 的 <a href="https://github.com/sfzinstruments/jlearman.jRhodes3d" target="_blank" rel="noopener">jRhodes3d</a>（1977 年 Rhodes Mark I），採 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> 授權；詩班（啊、嗚）的女高、女低、男高、男低音色取自 thepok 的 <a href="https://github.com/thepok/epic-choir" target="_blank" rel="noopener">epic-choir</a>，由 <a href="https://doi.org/10.5281/zenodo.1442513" target="_blank" rel="noopener">VocalSet</a>（Wilkins、Seetharaman、Wahl、Pardo，2018）改作而來，採 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> 授權，本站截短、校正音準並補上兩端音域；爵士鼓音色取自 Versilian Studios 與 Karoryfer Samples 的 <a href="https://github.com/sfzinstruments/virtuosity_drums" target="_blank" rel="noopener">Virtuosity Drums</a>，採 CC0，本站混合三支麥克風並調整各鼓音量；木吉他音色取自 FreePats 的 <a href="https://github.com/freepats/spanish-classical-guitar" target="_blank" rel="noopener">Spanish classical guitar</a>，採 CC0；法國號（中高音區）與長笛的強奏音色取自愛荷華大學電子音樂工作室（Lawrence Fritts）的 <a href="https://theremin.music.uiowa.edu/MIS.html" target="_blank" rel="noopener">Musical Instrument Samples</a>，可自由使用、不設限制；其他樂器音色取自 FluidR3_GM，採 <a href="https://creativecommons.org/licenses/by/3.0/us/" target="_blank" rel="noopener">CC BY 3.0</a> 授權，取自 <a href="https://github.com/gleitz/midi-js-soundfonts" target="_blank" rel="noopener">gleitz/midi-js-soundfonts</a>。以上音色皆經轉檔並調整起音、音量與長音循環。':''}自行匯入的詩歌請確認已取得詞曲或歌譜的使用授權。</p></div>
</div>`}

function vEdit(){
 const d=S.draft;const parts=d.score?d.score.parts:[];
 return `<form class="form" id="songform" novalidate>
 <fieldset><legend>基本資料</legend><p class="hint">歌名至少填一種語言。</p>
  <div class="grid2"><div class="field"><label for="f-no">編號</label><input id="f-no" value="${esc(d.no)}" maxlength="10"></div>
  <div class="field"><label for="f-key">調性</label><input id="f-key" value="${esc(d.key)}" placeholder="例：D 大調"></div></div>
  <div class="field"><label for="f-tcht">歌名（繁體）</label><input id="f-tcht" value="${esc(d.title.cht)}" required></div>
  <div class="grid2"><div class="field"><label for="f-tchs">歌名（简体）</label><input id="f-tchs" value="${esc(d.title.chs)}"></div>
  <div class="field"><label for="f-teng">歌名（English）</label><input id="f-teng" value="${esc(d.title.eng)}"></div></div>
  <div class="grid2"><div class="field"><label for="f-words">作詞</label><input id="f-words" value="${esc(d.words)}"></div>
  <div class="field"><label for="f-music">作曲</label><input id="f-music" value="${esc(d.music)}"></div></div>
  <div class="field"><label for="f-meter">韻律／拍號</label><input id="f-meter" value="${esc(d.meter)}" placeholder="例：4/4 拍"></div>
 </fieldset>
 <fieldset><legend>經文</legend>
  <div class="field"><label for="f-sref">出處</label><input id="f-sref" value="${esc(d.scripture.ref)}" placeholder="例：詩篇 23:1"></div>
  <div class="field"><label for="f-stext">經文內容</label><textarea id="f-stext" class="textarea--short">${esc(d.scripture.text)}</textarea></div>
 </fieldset>
 <fieldset><legend>歌詞</legend><p class="hint">段落之間空一行。沒有的語言留白即可。</p>
  ${LANGS.map(([k])=>`<div class="field"><label for="f-ly-${k}">${LANG_NAME[k]}</label><textarea id="f-ly-${k}">${esc(d.lyrics[k]||'')}</textarea></div>`).join('')}
 </fieldset>
 <fieldset><legend>音樂（MIDI）</legend>
  <div class="field"><label for="f-midi">選擇 .mid 檔：每個音軌會成為一個聲部</label><input id="f-midi" type="file" accept=".mid,.midi,audio/midi,audio/x-midi"></div>
  ${parts.length?`<div class="grid2">${parts.map((p,i)=>`<div class="field"><label for="f-pn-${i}"><span class="partdot" style="--voice-color:var(--voice-${i%6})"></span>聲部 ${i+1}（${p.notes.length} 個音）</label><input id="f-pn-${i}" value="${esc(p.name)}"></div>`).join('')}</div>
   <div class="grid2"><div class="field"><label for="f-bpm">速度（每分鐘拍數）</label><input id="f-bpm" type="number" min="20" max="300" value="${Math.round(d.score.tempo?d.score.tempo[0].bpm:d.score.bpm)}"></div>
   <div class="field"><label for="f-ks">調號</label><select id="f-ks">${[-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6].map(k=>`<option value="${k}" ${k===(d.score.ks||0)?'selected':''}>${k===0?'無升降':k>0?k+' 個升記號':(-k)+' 個降記號'}</option>`).join('')}</select></div></div>
   <button type="button" class="btn danger" data-act="clearmidi">移除 MIDI</button>`:'<p class="hint">尚未載入音樂。</p>'}
 </fieldset>
 <fieldset><legend>歌譜圖檔與影片</legend>
  <div class="field"><label for="f-imgs">歌譜圖片（可多選，依順序成為各頁）</label><input id="f-imgs" type="file" accept="image/*" multiple></div>
  ${d.images.length?`<p class="hint">已載入 ${d.images.length} 頁歌譜。</p><button type="button" class="btn danger" data-act="clearimgs">移除歌譜圖檔</button>`:''}
  <div class="field"><label for="f-video">參考影片網址</label><input id="f-video" type="url" value="${esc(d.video)}" placeholder="https://www.youtube.com/watch?v=…"></div>
 </fieldset>
 <div class="row"><button class="btn primary" type="submit">儲存詩歌</button><button class="btn" type="button" data-act="back">取消</button></div>
 </form>`}

/* ---------- render ---------- */
function headerTitle(v){if(v.name==='song'){const s=getSong(v.id);return s&&s.no?'No. '+s.no:'詩歌'}if(v.name==='pl'||v.name==='plitem'){const p=S.playlists.find(x=>x.id===v.id);return p?p.name:'歌單'}
 if(v.name==='edit')return S.draft&&S.draft.id?'編輯詩歌':'新增詩歌';return {songs:'合唱分部練唱',pls:'歌單',help:'說明'}[v.name]||'合唱分部練唱'}
function render(top){
 let v=view();const main=$('#main');
 if(v.name==='song'&&!getSong(v.id)){S.stack.pop();v=view()}
 if(v.name==='pl'&&!S.playlists.find(x=>x.id===v.id)){S.stack.pop();v=view()}
 if(v.name==='plitem'){const p=S.playlists.find(x=>x.id===v.id);if(!p||!isItem(p.songs[v.i])){S.stack.pop();v=view()}}
 if(v.name!=='help')S.lastPlace=placeOf(v);
 $('#backBtn').hidden=S.stack.length<2;$('#hdr').textContent=headerTitle(v);
 document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===S.tab?'page':'false'));
 if(v.name==='songs'){main.innerHTML=vSongs();fillSongList()}
 else if(v.name==='song'){const s=getSong(v.id);delete s.musicLost;main.innerHTML=vSong(s);afterSong()}
 else if(v.name==='pls')main.innerHTML=vPls();
 else if(v.name==='pl')main.innerHTML=vPl(S.playlists.find(x=>x.id===v.id));
 else if(v.name==='plitem'){main.innerHTML=vItem(S.playlists.find(x=>x.id===v.id),v.i);const ly=$('#lyr');if(ly)pinch(ly)}
 else if(v.name==='help')main.innerHTML=vHelp();
 else if(v.name==='edit')main.innerHTML=vEdit();
 syncNav();if(P.song)UI.player(); /* the dock says when it holds another song than this page */
 if(top)window.scrollTo(0,0);
}
let prefT;
/* 這一頁的音樂到了（或確定取不到）：速度、歌譜與聲部跟著補上。歌詞、影片頁不重畫，正在編輯的歌詞不受影響 */
function musicCame(s){const v=view(),h=$('#main .songhead');if(v.name!=='song'||v.id!==s.id||!h)return;
 if(hasScore(s)||!hasMusic(s)){const a=document.activeElement,k=a&&h.contains(a)?(a.id?'#'+a.id:a.dataset.act?`[data-act="${a.dataset.act}"]${a.dataset.d?`[data-d="${a.dataset.d}"]`:''}`:''):'';
  const t=document.createElement('template');t.innerHTML=vSong(s);h.replaceWith(t.content.querySelector('.songhead'));if(k){const n=$('#main .songhead '+k);if(n)n.focus({preventScroll:true})}UI.songBtn()}
 if(S.songTab==='score'||S.songTab==='info')renderSongBody()}
function afterSong(){const v=view();if(v.name!=='song')return;UI.songBtn();const s=getSong(v.id);
 clearTimeout(prefT);prefT=setTimeout(()=>{const w=view();if(w.name==='song'&&w.id===s.id)MUSIC.need(s).then(()=>P.prefetch(s))},PREFETCH.delay);
 if(!s.musicLost)MUSIC.need(s);
 const sw=$('#scorewrap');if(sw&&getScore(s)){Score.render(engravedScore(s),sw,s.id);sw.addEventListener('click',e=>{const i=Score.barAt(e.clientX,e.clientY);if(i>=0)seekBar(s,i)});UI.loopBar()}
 document.querySelectorAll('img[data-sheet]').forEach(img=>{HymnalAPI.sheetURL(img.dataset.sheet).then(u=>{img.src=u}).catch(()=>{img.alt+='（讀取失敗）';img.classList.add('sheet-failed')})});
 document.querySelectorAll('img[data-fallback]').forEach(img=>{const u=img.dataset.fallback;if(!u)return;
  const fail=()=>{const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener';a.className='btn';a.innerHTML=IC.ext+'開啟'+esc(img.alt);img.replaceWith(a)};
  if(img.complete&&img.naturalWidth===0)fail();else img.addEventListener('error',fail)});
 const ly=$('#lyr');if(ly)pinch(ly);
 const ta=$('#lyedit');if(ta)ta.focus()}
/* practice loop and tap-to-seek on the auto score (2026-12-02). S.loop {id,a,b,ta,tb}: bars a..b of one song (0-based,
   ta/tb their beats), kept for this page visit only; S.loopPick remembers the chosen bars while the loop is off */
function setLoop(s,a,b,on){if(b<a)b=a;const was=!!(S.loop&&S.loop.id===s.id);S.loopPick={id:s.id,a,b};
 S.loop=on?{id:s.id,a,b,ta:Score.barBeat(a),tb:Score.barEndBeat(b)}:null;
 if(P.song&&P.song.id===s.id&&P.fl){const L=P.loopSec(),now=P.now();if(L&&(now<L.a-1e-4||now>=L.b-1e-4))P.seek(L.a);else if(P.rampPct()!==(P.rk??1))P.seek(now)}
 UI.loopBar();Score.marks();Score.playhead();if(on||was)say(on?(a===b?`反覆${Score.barPhrase(a)}`:`反覆${Score.barNo(a)?'第 '+Score.barNo(a):'弱起'}到第 ${Score.barNo(b)} 小節`):'已取消反覆')}
/* a tap on a bar: playing goes on from there; stopped, the next play starts there. Another song playing is left alone */
function seekBar(s,i){if(P.song&&P.song.id!==s.id&&P.active()){toast('正在播放另一首詩歌；先按這首的「播放」，再點小節');return}
 if(!P.song||P.song.id!==s.id)P.load(s);if(!P.fl)return;
 const L=S.loop&&S.loop.id===s.id?S.loop:null;if(L&&(i<L.a||i>L.b)){S.loop=null;Score.marks();toast('點了反覆範圍外的小節，已取消反覆')}
 if(!S.loop){const pk=S.loopPick&&S.loopPick.id===s.id?S.loopPick:null;S.loopPick={id:s.id,a:i,b:Math.min(Score.barCount()-1,i+(pk?pk.b-pk.a:3))}}
 UI.loopBar();P.seek(P.fl.T.toSec(Score.barBeat(i)));Score.playhead();UI.songBtn();
 if(P.active())say(`從${Score.barPhrase(i)}開始`);else toast(`按播放，從${Score.barPhrase(i)}開始`)}
function renderSongBody(){const v=view();if(v.name!=='song')return;const b=$('#sbody');b.innerHTML=songBody(getSong(v.id));
 document.querySelectorAll('.seg button').forEach(x=>{const on=x.dataset.k===S.songTab;x.setAttribute('aria-selected',on);x.tabIndex=on?0:-1});b.setAttribute('aria-labelledby','tab-'+S.songTab);afterSong()}
function pinch(el){let d0=0,f0=0;const dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
 el.addEventListener('touchstart',e=>{if(e.touches.length===2){d0=dist(e.touches);f0=S.fontSize}},{passive:true});
 el.addEventListener('touchmove',e=>{if(e.touches.length===2&&d0){e.preventDefault();S.fontSize=Math.round(Math.max(13,Math.min(48,f0*dist(e.touches)/d0)));el.style.fontSize=S.fontSize+'px'}},{passive:false});
 el.addEventListener('touchend',()=>{if(d0){d0=0;save.st()}})}

/* ---------- player UI ---------- */
const UI={full:false,
 /* the song page's own play button mirrors the player: 暫停 while this song is playing */
 songBtn(){const b=$('#main [data-act="playsong"]');if(!b||b.disabled)return;const v=view(),on=P.playing&&!!P.song&&v.name==='song'&&P.song.id===v.id;b.innerHTML=(on?IC.pause:IC.play)+(on?'暫停':'播放')},
 /* the practice-loop row under the auto score: updated in place, so a select keeps the keyboard focus */
 loopBar(){const el=$('#loopbar'),v=view();if(!el||v.name!=='song'||Score.songId!==v.id||!Score.barCount())return;
  const n=Score.barCount(),L=S.loop&&S.loop.id===v.id?S.loop:null,pk=S.loopPick&&S.loopPick.id===v.id?S.loopPick:null,
   a=L?L.a:pk?pk.a:0,b=L?L.b:pk?pk.b:Math.min(n-1,a+3),btn=L?'取消反覆':'反覆這段',cl=el.querySelector('[data-act=countloop]'),rb=el.querySelector('[data-act=looprate]'),rt=el.querySelector('#loopRate'),pace=this.loopPace(v.id);
  if(cl){cl.hidden=!+S.settings.countIn;cl.setAttribute('aria-pressed',!!S.settings.countLoop)}
  if(rb)rb.setAttribute('aria-pressed',!!S.settings.loopRamp);if(rt){rt.hidden=!pace;if(rt.textContent!==pace)rt.textContent=pace}
  const sa=el.querySelector('#loopA'),sb=el.querySelector('#loopB'),bt=el.querySelector('[data-act=loop]');
  if(sa&&sb&&bt&&sa.options.length===n){sa.value=a;sb.value=b;bt.textContent=btn;bt.setAttribute('aria-pressed',!!L);return}
  const opts=sel=>Array.from({length:n},(_,i)=>`<option value="${i}" ${i===sel?'selected':''}>${Score.barLabel(i)}</option>`).join('');
  el.innerHTML=`<span class="loopbar-label">反覆練唱</span><label class="nowrap">第 <select id="loopA" aria-label="反覆從第幾小節">${opts(a)}</select></label><label class="nowrap">到 <select id="loopB" aria-label="反覆到第幾小節">${opts(b)}</select> 小節</label><button class="btn tog" data-act="loop" aria-pressed="${!!L}">${btn}</button><button class="btn tog" data-act="countloop" aria-pressed="${!!S.settings.countLoop}" ${+S.settings.countIn?'':'hidden'}>每輪預備拍</button><button class="btn tog" data-act="looprate" aria-pressed="${!!S.settings.loopRamp}" title="從七成速度開始，每輪快一點，到你設定的速度為止">逐輪加速</button><span class="num nowrap" id="loopRate" ${pace?'':'hidden'}>${pace}</span>`},
 /* 逐輪加速 走到哪裡：這一輪的速度；沒開或沒在反覆時是空字串 */
 loopPace(id){if(!P.song||P.song.id!==id||!P.ramped())return'';const k=P.rampPct();return k<1?`第 ${(S.loop.r||0)+1} 輪，每分鐘 ${Math.round(bpmFor(P.song)*k)} 拍`:`已到每分鐘 ${bpmFor(P.song)} 拍`},
 /* a playlist moving on (by itself or with prev/next) turns the page too: the song page that showed the song just
    played now shows the one playing (2026-11-29: the player said 102 while the page still showed 101's words and
    score). Replaces the page instead of adding one, so 返回 still goes back to the playlist; never while lyrics are
    being edited, and a page of some other song is left alone */
 followSong(was,s){const v=view();if(!was||!s||was.id===s.id||v.name!=='song'||v.id!==was.id||S.editingLyric)return;
  S.stack[S.stack.length-1]={...v,id:s.id};render(true)},
 player(){this.songBtn();const has=!!P.song;$('#mini').hidden=!has;document.documentElement.style.setProperty('--dock-h',has?'122px':'64px');
  if(!has)return;$('#miniTitle').textContent=titleOf(P.song);
  /* on another song's page the dock still holds the last song: say so, so its play button isn't mistaken for this page's */
  const v=view(),other=!P.playing&&v.name==='song'&&v.id!==P.song.id;$('#mini').classList.toggle('other',other);
  const q=P.queue;$('#miniPrev').hidden=$('#miniNext').hidden=q.ids.length<2; /* prev / next only when playing a playlist */
  $('#miniSub').textContent=(other?'上次播放・':'')+(q.ids.length>1?`${q.name||'歌單'}・${q.i+1}/${q.ids.length}　`:'')+(P.fl?(P.enabled.every(Boolean)?(P.mineW?`我的聲部：${MINE[S.settings.mine]}`:keyLine(P.song)):['voices','band'].includes(P.backNow())?BACK_MODES.find(([k])=>k===P.backNow())[1]:'只開 '+getScore(P.song).parts.map((p,i)=>P.enabled[i]?shortName(p.name):'').filter(Boolean).join(' ')):'暫無音樂'); /* "S1 S2 A1 A2 B" said nothing when every voice was on */
  $('#miniPlay').innerHTML=P.active()?IC.pause:IC.play;
  /* filled gold is this page's own play button; the last song's button steps down to an outline */
  $('#miniPlay').classList.toggle('icon-btn--filled',!other);$('#miniPlay').classList.toggle('icon-btn--bordered',other);$('#miniPlay').setAttribute('aria-label',`${P.active()?'暫停':other?'繼續播放':'播放'}《${titleOf(P.song)}》`);
  if(this.full)this.fillFull();this.progress()},
 /* waiting for recordings (P.wait === w): the message stays up and counts, so a slow network does not look stuck. Not
    spoken again at every step */
 loading(w){const T='正在載入音色…',t=$('#toast');let last=T;const step=()=>{const mine=t.textContent===last;if(P.wait!==w){clearInterval(id);if(mine)t.hidden=true;return}
   const p=P.loadPct();if(!mine&&!t.hidden)return;last=p==null?T:`${T} ${p}%`;t.textContent=last;t.hidden=false;clearTimeout(toastT)},id=setInterval(step,200)},
 soundStatus(){const el=$('#sstat');if(el){const t=HT(P.statusText());if(el.textContent!==t)el.textContent=t}},
 /* 背景播放準備到哪裡 */
 bgStatus(){const el=$('#bgstat');if(!el||!AF)return;const t=AF.status();el.hidden=!t;if(el.textContent!==t)el.textContent=t},
 progress(){if(!P.song)return;this.soundStatus();this.bgStatus();const dur=P.fl?P.fl.dur:0,t=P.now(),pc=dur?Math.min(1,t/dur):0;$('#miniBar').style.width=(pc*100)+'%';
  if(this.full&&!this.dragging){const r=$('#seek');if(r){r.value=Math.round(pc*1000);$('#tcur').textContent=fmt(t/S.settings.tempo);$('#ttot').textContent=fmt(dur/S.settings.tempo);
   r.setAttribute('aria-valuetext',`${fmt(t/S.settings.tempo)}／${fmt(dur/S.settings.tempo)}`)}}}, /* a screen reader says 1:03／2:42, not 375 */
 openFull(){this.full=true;const el=sheet(`<div id="np"></div>`,null,'播放器');this.fillFull();const f=focusables(el)[0];if(f)f.focus({preventScroll:true})},
 fillFull(){const np=$('#np');if(!np||!P.song)return;
  /* the player is redrawn on every change: keep keyboard focus on the same control */
  const a=document.activeElement,keep=a&&np.contains(a)?(a.id?'#'+a.id:['data-pa','data-part','data-pinst','data-vol'].map(k=>a.hasAttribute(k)?`[${k}="${a.getAttribute(k)}"]`:'').join('')+(a.dataset.i!=null&&!a.hasAttribute('data-part')?`[data-i="${a.dataset.i}"]`:'')):'';
  this._fill();if(keep){const b=np.querySelector(keep);if(b)b.focus({preventScroll:true})}},
 /* tempo and transpose are what a rehearsal changes most: they sit right under the transport, not past the mixer
    (on a phone they started 931px down, two scrolls past the voices) */
 _fill(){const np=$('#np');const s=P.song,q=P.queue,parts=P.fl?getScore(s).parts:[],st=S.settings;
  np.innerHTML=`<div class="row np-head"><div class="np-meta">${s.no?`<span class="row-num">No. ${esc(s.no)}</span>`:''}<p class="np-title">${esc(titleOf(s))}</p><div class="muted small">${q.ids.length>1?esc(q.name||'歌單')+`・第 ${q.i+1}／${q.ids.length} 首`:`<span id="npKey">${esc(keyLine(s))}</span>`}</div></div>
   <button class="icon-btn icon-btn--round icon-btn--lg" data-pa="close" aria-label="關閉播放器">${IC.down}</button></div>
   <div class="prog"><input type="range" id="seek" min="0" max="1000" value="0" aria-label="播放進度" ${P.fl?'':'disabled'}><div class="times"><span id="tcur">0:00</span><span id="ttot">0:00</span></div></div>
   <div class="transport"><button class="icon-btn icon-btn--round icon-btn--lg tog" data-pa="repeat" aria-pressed="${st.repeat}" aria-label="循環播放">${IC.repeat}</button><button class="icon-btn icon-btn--round icon-btn--lg" data-pa="prev" aria-label="上一首">${IC.prev}</button><button class="icon-btn icon-btn--round icon-btn--xl icon-btn--filled" data-pa="play" aria-label="${P.active()?'暫停':'播放'}">${P.active()?IC.pause:IC.play}</button><button class="icon-btn icon-btn--round icon-btn--lg" data-pa="stop" aria-label="停止">${IC.stop}</button><button class="icon-btn icon-btn--round icon-btn--lg" data-pa="next" aria-label="下一首">${IC.next}</button><button class="icon-btn icon-btn--round icon-btn--lg" data-pa="song" aria-label="開啟歌詞">${IC.list}</button></div>
   <div class="opts opts--top">
    ${P.fl?`<div class="opt opt--stack"><span>速度</span><span class="row"><button class="icon-btn icon-btn--bordered" data-pa="tempo" data-d="-1" aria-label="每分鐘少 1 拍">−</button><span class="num val" id="tempoV">${bpmFor(s)}</span><button class="icon-btn icon-btn--bordered" data-pa="tempo" data-d="1" aria-label="每分鐘多 1 拍">＋</button><span class="muted small">拍／分</span><button class="btn small" data-pa="bpmreset" id="tempoReset" ${bpmFor(s)===Math.round(baseBpm(s))?'hidden':''}>原速 ${Math.round(baseBpm(s))}</button></span><input type="range" id="tempo" aria-label="速度（拍／分）" min="${BPM_MIN}" max="${Math.min(BPM_MAX,Math.max(160,Math.round(baseBpm(s)*2)))}" step="1" value="${bpmFor(s)}" aria-valuetext="每分鐘 ${bpmFor(s)} 拍"></div>`:''}
    <div class="opt"><span>移調</span><span class="row"><button class="icon-btn icon-btn--bordered" data-pa="tr" data-d="-1" aria-label="降半音">−</button><span class="num val" id="trV">${trNum(trFor(s))}${trKeyHTML(s)}</span><button class="icon-btn icon-btn--bordered" data-pa="tr" data-d="1" aria-label="升半音">＋</button><button class="btn small" data-pa="trreset" id="trReset" ${trFor(s)?'':'hidden'}>原調</button></span></div>
    ${P.fl?`<div class="opt"><span>預備拍</span><span class="row"><span class="segsm" role="radiogroup" aria-label="預備拍">${COUNT_BARS.map(([k,n])=>`<button data-pa="count${k}" ${rad(k===(+st.countIn||0))}>${n}</button>`).join('')}</span><button class="btn small" data-pa="pitch" title="先聽開頭的和弦，再聽我的聲部的第一個音">給音</button></span></div>`:''}
    ${P.fl&&AF?`<div class="opt"><span>背景播放</span><span class="row"><span class="segsm" role="radiogroup" aria-label="背景播放">${[['0','關'],['1','開']].map(([k,n])=>`<button data-pa="bg${k}" ${rad(k===(st.bg?'1':'0'))}>${n}</button>`).join('')}</span><button class="btn small" data-pa="mkfile">做成音檔</button></span></div><p class="hint" id="bgstat" role="status" ${st.bg?'':'hidden'}>${esc(AF.status())}</p>`:''}
    ${P.fl&&REC?`<div class="opt"><span>錄下自己</span><button class="btn small" data-pa="rec" title="跟著伴奏唱一段，錄好馬上聽自己和伴奏合在一起">錄音</button></div>`:''}
    ${P.fl&&TUNE?`<div class="opt"><span>看音準</span><button class="btn small" data-pa="tune" title="跟著伴奏唱，馬上看到偏高還是偏低">打開</button></div>`:''}
   </div>
   ${/* what a rehearsal reaches for: transport, tempo and transpose, the voices and how muted voices sound. The sound
       design (expression, volume, reverb, room, instrument, recording status) folds behind 聲音設定; the 2026-11-21
       critique measured the phone sheet at 1222px in a 747px screen with all of it open */''}
   ${parts.length?`<div class="label mb-2">分部練唱</div>
    ${parts.length>1?`<div class="opt opt--mine"><span>我的聲部</span><span class="segsm" role="radiogroup" aria-label="我的聲部"><button data-pa="mine-" ${rad(!MINE[st.mine])}>不指定</button>${Object.entries(MINE).map(([k,n])=>`<button data-pa="mine-${k}" aria-label="${n}" ${rad(st.mine===k)}>${k}</button>`).join('')}</span></div>
    <p class="hint hint--mine" role="status">${mineHint(parts)}</p>${mineSoloBtn(parts)}`:''}
    ${backSplit(parts)?`<div class="opt opt--back"><span>伴奏</span><span class="segsm" role="radiogroup" aria-label="伴奏">${BACK_MODES.map(([k,n],i)=>`<button data-pa="back-${k}" ${backRad(k,i)}>${n}</button>`).join('')}</span></div>`:''}
    <div class="row mix-head"><span class="muted small">點聲部名稱開關${parts.length>1?'；按「獨」只聽這一部，再按一次回到全部':''}</span><button class="btn" data-pa="allon" ${P.enabled.every(Boolean)?'disabled':''}>全部開啟</button></div>
    <div class="mix${this.mixAdv?'':' simple'}" id="parts">${parts.map((p,i)=>`<div class="mixrow${P.enabled[i]?'':' off'}" style="--voice-color:var(--voice-${i%6})"><button class="part" data-part="${i}" aria-pressed="${P.enabled[i]}"><span class="dot"></span><span class="part-name">${esc(p.name)}</span></button>${parts.length>1?`<button class="solo" data-pa="solo" data-i="${i}" aria-label="只聽${esc(p.name)}" aria-pressed="${soloOf()===i}">獨</button>`:'<span></span>'}
     ${this.mixAdv?`<input type="range" min="0" max="150" step="5" value="${Math.round((P.vol[i]??1)*100)}" data-vol="${i}" aria-label="${esc(p.name)} 音量">
     ${DRUM_SETS.has(P.defaultInst(i))?`<span class="muted small">${backingOf(p)[2]}</span>`:`${p.drum?`<span class="muted small">${instLabel('drums')}</span>`:`<select data-pinst="${i}" aria-label="${esc(p.name)} 音色"><option value="">${esc(instLabel(P.defaultInst(i)).split(' ')[0])}</option>${instGroups(P.pinst[i])}</select>`}`}`:''}</div>`).join('')}</div>
    <div class="row mix-foot"><button class="btn small" data-pa="mixadv" aria-expanded="${!!this.mixAdv}" aria-controls="parts">${this.mixAdv?'收起':'調整'}各聲部音量與音色</button><button class="btn small" data-pa="mixreset">還原聲部</button></div>
    <div class="opt opt--inline"><span>關閉的聲部</span><span class="segsm" role="radiogroup" aria-label="關閉的聲部"><button data-pa="soft0" ${rad(!st.soft)}>靜音</button><button data-pa="soft1" ${rad(st.soft)}>小聲</button></span></div>
    <p class="hint">反覆播放、停止都會保留這些設定；按「還原聲部」回到全部開啟、原音量與預設音色，也不再指定我的聲部。</p>
    ${getScore(s).splitNote?`<p class="hint">MIDI 原始 ${getScore(s).origTracks} 軌：${esc(getScore(s).splitNote)}。</p>`:''}`:'<div class="empty">這首詩歌暫無音樂</div>'}
   <div class="row sound-head"><button class="btn small" data-pa="sound" aria-expanded="${!!this.soundOpen}" aria-controls="sound">${this.soundOpen?'收起':'展開'}聲音設定</button><span class="muted small" id="soundSum">音色：${esc(gmUses(s)?'照檔案裡的樂器':instLabel(allInstOf(P.song)))}</span></div>
   <div class="opts" id="sound" ${this.soundOpen?'':'hidden'}>
    ${P.fl?`<div class="opt"><span>表情<span class="muted small">　結尾漸慢、換氣、強弱</span></span><span class="segsm" role="radiogroup" aria-label="表情"><button data-pa="expr0" ${rad(!st.expr)}>關</button><button data-pa="expr1" ${rad(st.expr)}>開</button></span></div>`:''}
    <div class="opt"><label for="mvol">總音量 <span class="num" id="mvolV">${Math.round((st.volume??.85)*100)}%</span></label><input type="range" id="mvol" min="0" max="100" step="1" value="${Math.round((st.volume??.85)*100)}"></div>
    <div class="opt"><label for="mrev">殘響 <span class="num" id="mrevV">${Math.round((st.reverb??reverbDef())*100)}%</span></label><input type="range" id="mrev" min="0" max="100" step="1" value="${Math.round((st.reverb??reverbDef())*100)}"></div>
    <div class="opt"><span>空間</span><span class="segsm" role="radiogroup" aria-label="空間">${Object.entries(ROOMS).map(([k,r])=>`<button data-pa="room-${k}" ${rad(roomKey()===k)}>${r.label}</button>`).join('')}</span></div>
    <div class="opt"><label for="ginst">音色（全部聲部）</label><select id="ginst">${instOptions(allInstOf(P.song),P.song)}</select></div>
    ${P.fl?`<div class="opt"><span>音色狀態</span><span class="muted small" id="sstat" role="status">${esc(P.statusText())}</span></div>`:''}
   </div>`;
  const r=$('#seek');r.addEventListener('input',()=>{this.dragging=true;const c=fmt(r.value/1000*P.fl.dur/st.tempo);$('#tcur').textContent=c;r.setAttribute('aria-valuetext',`${c}／${fmt(P.fl.dur/st.tempo)}`)});
  r.addEventListener('change',()=>{this.dragging=false;const sec=r.value/1000*P.fl.dur,L=P.loopSec();
   if(L&&(sec<L.a-1e-4||sec>=L.b-1e-4)){S.loop=null;Score.marks();this.loopBar();toast('拖到反覆範圍外，已取消反覆')}P.seek(sec);Score.playhead()});
  const tp=$('#tempo');if(tp){tp.addEventListener('input',()=>{$('#tempoV').textContent=tp.value;tp.setAttribute('aria-valuetext','每分鐘 '+tp.value+' 拍')});
  tp.addEventListener('change',()=>setBpm(P.song,tp.value))}
  np.querySelectorAll('[data-vol]').forEach(r=>r.addEventListener('input',()=>{P.vol[+r.dataset.vol]=r.value/100;P.applyGains()}));
  np.querySelectorAll('[data-pinst]').forEach(sel=>sel.addEventListener('change',()=>{P.pinst[+sel.dataset.pinst]=sel.value;this.instChanged()}));
  $('#ginst').addEventListener('change',e=>setAllInst(e.target.value,P.song));
  const mv=$('#mvol');mv.addEventListener('input',()=>{S.settings.volume=mv.value/100;$('#mvolV').textContent=mv.value+'%';if(P.master){P.master.gain.setTargetAtTime(S.settings.volume,P.ctx.currentTime,.02);if(P.send)P.send.gain.setTargetAtTime(S.settings.volume,P.ctx.currentTime,.02)}});mv.addEventListener('change',()=>save.st());
  const rv=$('#mrev');rv.addEventListener('input',()=>{S.settings.reverb=rv.value/100;$('#mrevV').textContent=rv.value+'%';if(P.wet)P.wet.gain.setTargetAtTime(reverbWet(S.settings.reverb),P.ctx.currentTime,.02)});rv.addEventListener('change',()=>save.st());
  this.bindParts();this.progress()},
 /* a new instrument whose recordings are not here yet: playing stops where it is, loads and goes on from the same
    beat (play() waits for them), instead of carrying on with the synth in the meantime */
 instChanged(){if(P.waits()){if(P.playing||P.wait){P.halt();P.play()}else{if(!P.ensure())return;toast('正在載入音色…');P.loadSamples().then(()=>toast('音色已載入'))}}else P.restart()},
 bindParts(){const box=$('#parts');if(!box)return;let timer=null,long=false;
  box.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-part]');if(!b)return;long=false;clearTimeout(timer);
   timer=setTimeout(()=>{long=true;const i=+b.dataset.part;P.pickParts(P.enabled.map((_,j)=>j===i));toast('只聽：'+getScore(P.song).parts[i].name);this.refreshParts()},480)});
  ['pointerup','pointerleave','pointercancel'].forEach(ev=>box.addEventListener(ev,()=>clearTimeout(timer)));
  box.addEventListener('contextmenu',e=>e.preventDefault());
  box.addEventListener('click',e=>{const b=e.target.closest('[data-part]');if(!b)return;if(long){long=false;return}
   const i=+b.dataset.part;const on=P.enabled.map((x,j)=>j===i?!x:x);P.pickParts(on.some(Boolean)?on:P.enabled);this.refreshParts()})},
 refreshParts(){document.querySelectorAll('[data-part]').forEach(b=>{const on=P.enabled[+b.dataset.part];b.setAttribute('aria-pressed',on);b.closest('.mixrow').classList.toggle('off',!on)});
  const so=soloOf();document.querySelectorAll('#np .solo').forEach(b=>b.setAttribute('aria-pressed',so===+b.dataset.i));
  const now=P.backNow();BACK_MODES.forEach(([k],i)=>{const b=$(`#np [data-pa="back-${k}"]`);if(b){b.setAttribute('aria-checked',now===k);b.tabIndex=now===k||!now&&!i?0:-1}});
  const al=$('#np [data-pa="allon"]');if(al)al.disabled=P.enabled.every(Boolean);
  const sc=P.song&&hasScore(P.song)?getScore(P.song):null,mh=$('#np .hint--mine'),mb=$('#np [data-pa="minesolo"]');
  if(sc&&mh)mh.textContent=mineHint(sc.parts);if(sc&&mb){const o=mineOnly(sc.parts);mb.setAttribute('aria-pressed',o);mb.textContent=o?'回到全部聲部':'只聽我的聲部'}
  this.player()}
};
/* 一個選項都不符合時（自己關了某個聲部），鍵盤仍要進得去：第一顆留著 tabindex 0 */
const backRad=(k,i)=>{const now=P.backNow();return`role="radio" aria-checked="${now===k}" tabindex="${now===k||!now&&!i?0:-1}"`};
const mineHint=parts=>{const n=MINE[S.settings.mine];if(!n)return'選一個聲部，其他聲部就變成小聲的伴奏；換歌也會記得';
 return mineOnly(parts)?`只聽${n}，其他聲部都關了`:parts.some(p=>isMine(p.name,S.settings.mine))?`${n}較大聲，其他聲部當伴奏；換歌也會記得`:`這首沒有分出${n}，照平常的音量播放`};
/* 只聽我的聲部（2026-12-17，Vincent：「分部時 無法將其他聲部靜音？」：選了我的聲部 A、「關閉的聲部」選靜音，
   以為其他聲部會關掉，其實六部都還開著；「兩個都改」）：選了我的聲部、這首又分得出那一部時，多一顆鍵只開我的聲部
   （兩聲部的歌，上聲部算 S、A，下聲部算 T、B），再按一次回到全部。跟「獨」一樣只改開關，不動我的聲部的設定 */
const mineParts=parts=>MINE[S.settings.mine]?parts.map((p,i)=>isMine(p.name,S.settings.mine)?i:-1).filter(i=>i>=0):[],
 mineOnly=parts=>{const m=mineParts(parts);return m.length>0&&m.length<parts.length&&P.enabled.every((x,i)=>x===m.includes(i))},
 mineSoloBtn=parts=>{const m=mineParts(parts);if(!m.length||m.length===parts.length)return'';const o=mineOnly(parts);
  return`<div class="row mine-solo"><button class="btn small" data-pa="minesolo" aria-pressed="${o}">${o?'回到全部聲部':'只聽我的聲部'}</button></div>`};
/* the one voice left on when every other is off (a solo); -1 otherwise */
const soloOf=()=>{const on=P.enabled.map((x,i)=>x?i:-1).filter(i=>i>=0);return P.enabled.length>1&&on.length===1?on[0]:-1};
const shortName=n=>{const m=n.match(/([SATB]\d?)$/);return m?m[1]:n.replace(/^聲部\s*/,'#').slice(0,4)};

/* ---------- sharing ---------- */
function toHex(str){return [...new TextEncoder().encode(str)].map(b=>b.toString(16).padStart(2,'0')).join('')}
function fromHex(h){const b=new Uint8Array(h.length/2);for(let i=0;i<b.length;i++)b[i]=parseInt(h.substr(i*2,2),16);return new TextDecoder().decode(b)}
function plCode(p){const ok=id=>getSong(id)&&getSong(id).builtin;const o={n:p.name,s:plSongs(p).filter(ok)};
 if(p.songs.some(isItem))o.o=p.songs.filter(x=>isItem(x)||ok(x)).map(x=>isItem(x)?{t:x.type,ti:x.title,x:x.text||''}:x);
 return 'pl-'+toHex(JSON.stringify(o))}
const HT=x=>window.HYMNAL_T?window.HYMNAL_T(x):x;
function shareText(p){return HT(shareTextZh(p))}
function shareTextZh(p){const lines=p.songs.map(id=>{if(isItem(id)){const k=ITEM_KIND[id.type]||'程序';return id.type==='reading'&&!id.title.includes('啟應')?`${id.title}（${k}）`:id.title}const s=getSong(id);return s?`${s.no?s.no+' ':''}${titleOf(s)}`:''}).filter(Boolean).map((l,i)=>`${i+1}. ${l}`);
 let link='';try{if(window.top===window&&/^https?:/.test(location.protocol))link='\n\n開啟歌單：'+location.href.split('#')[0]+'#'+plCode(p)}catch(e){}
 return `【${p.name}】\n${lines.join('\n')}\n\n在「合唱分部練唱」的歌單頁按「匯入歌單」，貼上這段文字即可加入：\n${plCode(p)}${link}`}
function openShare(p){const txt=shareText(p),enc=encodeURIComponent(txt);
 const el=sheet(`<h3>分享「${esc(p.name)}」</h3><textarea class="sharebox" id="shtxt" readonly aria-label="分享內容">${esc(txt)}</textarea>
  <div class="share-grid">
   <button class="btn primary" data-sh="copy">${IC.copy}複製文字</button>
   <a class="btn" href="https://line.me/R/msg/text/?${enc}" target="_blank" rel="noopener">LINE</a>
   <a class="btn" href="https://wa.me/?text=${enc}" target="_blank" rel="noopener">WhatsApp</a>
   <button class="btn" data-sh="wechat">微信</button>
   <a class="btn" href="mailto:?subject=${encodeURIComponent(p.name)}&body=${enc}">電子郵件</a>
   ${navigator.share?'<button class="btn" data-sh="sys">更多…</button>':''}
  </div><p class="hint">你自己新增的詩歌只會分享歌名，對方需要自行新增。</p>`);
 el.addEventListener('click',async e=>{const b=e.target.closest('[data-sh]');if(!b)return;const k=b.dataset.sh;
  if(k==='copy')copyText(txt,$('#shtxt'));
  if(k==='wechat'){if(await copyText(txt,$('#shtxt')))toast('已複製，請到微信貼上')}
  if(k==='sys'){try{await navigator.share({title:p.name,text:txt})}catch(err){if(err.name!=='AbortError')copyText(txt,$('#shtxt'))}}})}
function importPlFrom(text,onErr=toast){const m=String(text).match(/pl-([0-9a-f]+)/i);if(!m)return onErr('找不到歌單代碼，請貼上朋友分享的整段文字'),false;
 try{const o=JSON.parse(fromHex(m[1]));const ids=(o.s||[]).filter(id=>getSong(id));
  const songs=Array.isArray(o.o)?o.o.map(x=>x&&typeof x==='object'?{type:ITEM_KIND[x.t]?x.t:'other',title:String(x.ti||'').slice(0,40)||'程序',text:String(x.x||'')}:x).filter(x=>isItem(x)||getSong(x)):ids;
  const p={id:'p'+Date.now().toString(36),name:String(o.n||'匯入的歌單').slice(0,40),songs};S.playlists.push(p);save.pl();
  const miss=(o.s||[]).length-ids.length;toast(`已匯入「${p.name}」，${plCount(p)}`+(miss?`（${miss} 首這本詩歌本裡沒有，已略過）`:''));return p}catch(e){onErr('歌單代碼不完整，請重新複製整段文字');return false}}

/* ---------- slides export: dialog ---------- */
const PPT_DEFAULT_NAME='主日敬拜（內建）';
/* the viewer's own template (uploaded once, kept in this browser) or the built-in one */
/* the built-in template comes from the BSG media API, loaded only when someone exports */
async function pptTemplate(){const t=await DB.get('pptTemplate');if(t&&t.bytes)return t;
 let bytes;try{bytes=await HymnalAPI.media('templates','ppt-template.pptx')}catch(e){throw new Error('讀不到內建範本，請確認網路連線後再試一次，或在輸出視窗改用自己的 .pptx 範本')}
 return{name:PPT_DEFAULT_NAME,bytes}}
const safeFileName=n=>String(n).replace(/[\\/:*?"<>|]+/g,'-').replace(/\s+/g,' ').trim()||'歌單';
/* inside claude.ai the page may not start a download itself: it asks the viewer through `downloads` */
async function saveFile(name,blob){let d=null;
 try{d=window.claude&&window.claude.use?await window.claude.use('downloads'):null}catch(e){d=null}
 if(d){try{await d.save({filename:name,data:blob});return true}catch(e){const c=e&&e.code;
   if(c==='declined')return false;if(c==='rate_limited')throw new Error('還有一個下載確認視窗沒有關閉，請先處理它');throw new Error('這個畫面無法下載檔案。請改用 Safari（iPhone）或 Chrome 開啟詩歌本再下載。')}}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
 setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);return true}
/* 做成音檔 (2026-12-23, backlog #46): the song, or the practice loop four times over, as the player plays it now: voices,
   instruments, tempo, key, count-in. Playing stops first: both at once would strain a phone */
const FILE_LOOPS=4,sizeText=n=>n>=1e6?(n/1e6).toFixed(1)+' MB':Math.ceil(n/1e3)+' KB';
function openAudioFile(){const s=P.song;if(!s||!P.fl||!AF)return;const L=P.loopSec(),n=+S.settings.countIn||0;let live=null;if(P.active())P.pause();
 const el=sheet(`<h3>做成音檔</h3><p>《${esc(titleOf(s))}》${L?`反覆的那一段，連播 ${FILE_LOOPS} 次`:'整首'}。照現在的設定做：聲部、音色、速度、移調${n&&(!L||S.settings.countLoop)?'、預備拍':''}。</p>
  <div class="prog" id="afProg" hidden><progress id="afBar" max="100" value="0" aria-label="製作進度"></progress></div><p class="muted small" id="afMsg" role="status"></p>
  <div class="row actions"><button class="btn" data-no>取消</button><button class="btn primary" data-yes>開始製作</button></div>`);
 const no=el.querySelector('[data-no]'),yes=el.querySelector('[data-yes]'),msg=$('#afMsg'),bar=$('#afBar'),open=()=>el.isConnected;
 no.onclick=closeSheet;
 yes.onclick=async()=>{if(live)return;live={};yes.disabled=true;$('#afProg').hidden=false;msg.textContent='製作中，請讓畫面開著';
  try{const f=await AF.file(L,{times:FILE_LOOPS,alive:open,prog:p=>{if(open())bar.value=Math.round(p*100)}});if(!open())return;
   const name=safeFileName((s.no?s.no+' ':'')+titleOf(s))+'.'+f.ext,m=Math.floor(f.secs/60)+':'+String(Math.floor(f.secs%60)).padStart(2,'0');let file=null;
   try{file=new File([f.blob],name,{type:f.blob.type});if(!(navigator.canShare&&navigator.canShare({files:[file]})))file=null}catch(e){file=null}
   $('#afProg').hidden=true;msg.textContent=`做好了：${m}，${sizeText(f.blob.size)}（${f.ext}）`;no.textContent='關閉';yes.textContent='下載';yes.disabled=false;yes.focus({preventScroll:true});
   yes.onclick=async()=>{try{if(await saveFile(name,f.blob))toast('已下載音檔')}catch(e){msg.textContent=e.message}};
   if(file){const b=document.createElement('button');b.className='btn';b.textContent='傳給別人';b.onclick=()=>navigator.share({files:[file],title:titleOf(s)}).catch(e=>{if(e&&e.name!=='AbortError')toast('這台裝置沒辦法直接傳，請先下載')});yes.before(b)}
  }catch(e){if(!open())return;console.warn('audio file',e);live=null;yes.disabled=false;yes.textContent='再試一次';$('#afProg').hidden=true;msg.textContent='沒有做成。可能是裝置的記憶體不足，請關掉其他分頁再試一次'}}}
function slideSummary(sl){if(sl.kind==='title')return `標題：${sl.lines.join(' ')}`;
 if(sl.kind==='reading')return sl.rows.map(r=>(r.r?r.r+'　':'')+r.t)[0]+(sl.rows.length>1?`…（${sl.rows.length} 句）`:'');
 return `${sl.label?sl.label+' ':''}${sl.lines[0]}${sl.lines.length>1?`…（${sl.lines.length} 行）`:''}`}
async function openExport(pl){
 const lang=S.settings.pptLang==='chs'?'chs':'cht';
 const {slides,warn,items}=slidesForPlaylist(pl,lang);
 const tpl=await DB.get('pptTemplate'),tname=tpl&&tpl.name||PPT_DEFAULT_NAME;
 const skipped=items.filter(i=>!i.count&&i.kind!=='詩歌');
 let at=0;const groups=items.filter(i=>i.count).map(i=>{const g={...i,slides:slides.slice(at,at+i.count),from:at+1};at+=i.count;return g});
 const el=sheet(`<h3>輸出投影片</h3>
  <div class="ppt-lang"><span class="small">歌詞</span><span class="segsm" role="radiogroup" aria-label="投影片歌詞"><button type="button" data-x="lang" data-k="cht" ${rad(lang==='cht')}>繁體</button><button type="button" data-x="lang" data-k="chs" ${rad(lang==='chs')} lang="zh-Hans">简体</button></span></div>
  <p class="muted small">共 ${slides.length} 張，用範本的背景與字型產生${skipped.length?`；${esc(skipped.map(i=>i.name).join('、'))}不產生投影片`:''}。</p>
  ${warn.length?`<ul class="ppt-warn">${warn.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:''}
  <div class="ppt-list">${groups.map(g=>`<details><summary><span class="kindtag">${g.kind}</span><span class="ppt-name">${esc(g.name)}</span><span class="muted small">${g.count} 張</span></summary>
   <ol start="${g.from}">${g.slides.map(sl=>`<li>${esc(slideSummary(sl))}</li>`).join('')}</ol></details>`).join('')}</div>
  <div class="ppt-tpl"><span class="small">範本：<b>${esc(tname)}</b></span><span class="row"><button class="btn small" type="button" data-x="tpl">更換範本…</button>${tpl?'<button class="btn small" type="button" data-x="tplreset">改回內建範本</button>':''}</span>
   <input type="file" id="tplFile" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" hidden aria-label="選擇範本 .pptx 檔"></div>
  <p class="hint">要讓某段歌詞在投影片上換頁，可在編輯歌詞時於該處單獨寫一行 ---。</p>
  <div class="row actions"><button class="btn" data-no>取消</button><button class="btn primary" data-yes ${slides.length?'':'disabled'}>下載 .pptx</button></div>`);
 el.querySelector('[data-no]').onclick=closeSheet;
 el.querySelectorAll('[data-x="lang"]').forEach(b=>b.onclick=()=>{if(b.dataset.k===lang)return;S.settings.pptLang=b.dataset.k;save.st();openExport(pl)});
 const file=el.querySelector('#tplFile');
 el.querySelector('[data-x="tpl"]').onclick=()=>file.click();
 file.onchange=async()=>{const f=file.files[0];if(!f)return;
  try{const bytes=await f.arrayBuffer(),z=await Zip.read(bytes.slice(0));if(!z.has('ppt/presentation.xml'))throw new Error('這不是 PowerPoint（.pptx）檔');
   await DB.set('pptTemplate',{name:f.name,bytes});toast(`已改用範本「${f.name}」`);openExport(pl)}
  catch(e){toast((e&&e.message||'無法讀取這個檔案')+'，範本沒有更換')}};
 const rs=el.querySelector('[data-x="tplreset"]');if(rs)rs.onclick=async()=>{await DB.set('pptTemplate',null);toast('已改回內建範本');openExport(pl)};
 const yes=el.querySelector('[data-yes]');
 yes.onclick=async()=>{yes.disabled=true;const label=yes.textContent;yes.textContent='產生中…';
  try{const t=await pptTemplate(),bytes=await buildPptx(slides,t.bytes.slice(0)),name=safeFileName(pl.name)+'.pptx';
   const ok=await saveFile(name,new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}));
   if(ok){closeSheet();toast(`已下載「${name}」，共 ${slides.length} 張`)}}
  catch(e){toast(e&&e.message||'產生投影片時發生問題，請再試一次')}
  finally{if(yes.isConnected){yes.disabled=false;yes.textContent=label}}}}

/* ---------- playlist picker ---------- */
/* add hymns from inside a playlist (2026-11-21 critique: songs could only come from the 詩歌 tab, so building a Sunday
   list meant going back and forth). Same search and order as the song list; several can be added before 完成; a song
   already in the list says so and is not added twice. The playlist underneath is redrawn as songs go in. */
function pickSongs(p){
 const row=s=>{const has=p.songs.includes(s.id);return `<li class="pkrow"><span class="row-num">${esc(s.no||'')}</span><span class="row-title"><b>${esc(titleOf(s))}</b></span>${rowKey(s)}<button class="btn small" data-pk="${s.id}" data-no="${esc(s.no||'')}" ${has?'disabled':''} aria-label="${has?'已加入':'加入'}《${esc(titleOf(s))}》">${has?'已加入':'加入'}</button></li>`};
 const el=sheet(`<h3>加入詩歌到「${esc(p.name)}」</h3>
  <div class="search"><input id="pkq" type="search" placeholder="搜尋歌名、編號或歌詞" aria-label="搜尋詩歌" autocomplete="off"></div>
  <ul class="pklist" id="pklist"></ul>
  <div class="row actions"><button class="btn primary" data-done>完成</button></div>`);
 const ul=el.querySelector('#pklist'),q=el.querySelector('#pkq');
 const fill=()=>{const list=searchSongs(q.value);ul.innerHTML=list.length?list.map(row).join(''):`<li><div class="empty empty--inline">找不到符合「${esc(q.value.trim())}」的詩歌。</div></li>`};
 fill();q.addEventListener('input',fill);
 el.querySelector('[data-done]').onclick=closeSheet;
 ul.addEventListener('click',e=>{const b=e.target.closest('[data-pk]');if(!b||b.disabled)return;const s=getSong(b.dataset.pk);if(!s||p.songs.includes(s.id))return;
  p.songs.push(s.id);save.pl();b.disabled=true;b.textContent='已加入';b.setAttribute('aria-label',`已加入《${titleOf(s)}》`);say(`已加入《${titleOf(s)}》`);
  if(view().name==='pl'&&view().id===p.id)render()})}
function pickPlaylist(songId){
 const el=sheet(`<h3>加入歌單</h3><div class="picklist">${S.playlists.map(p=>`<button class="plcard" data-pick="${p.id}"><span class="ic">${IC.list}</span><span class="row-title"><b>${esc(p.name)}</b><small>${plSongs(p).length} 首${p.songs.includes(songId)?'・已在歌單中':''}</small></span></button>`).join('')}
  <button class="plcard" data-pick="new"><span class="ic">${IC.plus}</span><span class="row-title"><b>建立新歌單並加入</b></span></button></div>
  <div class="row actions"><button class="btn" data-no>取消</button></div>`); /* the only way out used to be Esc or the thin strip of scrim */
 el.querySelector('[data-no]').onclick=closeSheet;
 el.addEventListener('click',async e=>{const b=e.target.closest('[data-pick]');if(!b)return;let p;
  if(b.dataset.pick==='new'){const name=await promptBox('新歌單名稱',HT('新歌單'),'建立');if(!name)return;p={id:'p'+Date.now().toString(36),name,songs:[]};S.playlists.push(p)}
  else p=S.playlists.find(x=>x.id===b.dataset.pick);
  if(p.songs.includes(songId)){toast(`這首詩歌已在「${p.name}」裡`);return}
  p.songs.push(songId);save.pl();closeSheet();toast(`已加入「${p.name}」`);if(view().name==='pls')render()})}

/* ---------- song editor ---------- */
function newDraft(s){const b=s?JSON.parse(JSON.stringify(s)):null;
 return b?{...b,title:{cht:'',chs:'',eng:'',...b.title},lyrics:{...b.lyrics},scripture:{ref:'',text:'',...(b.scripture||{})},images:b.images||[],score:b.score||null}
  :{id:null,no:String(Math.max(100,...allSongs().map(x=>parseInt(x.no,10)||0))+1),title:{cht:'',chs:'',eng:''},words:'',music:'',key:'',meter:'',scripture:{ref:'',text:''},lyrics:{},video:'',images:[],score:null}}
function readDraftForm(){const d=S.draft,v=id=>{const e=$('#'+id);return e?e.value.trim():''};
 d.no=v('f-no');d.key=v('f-key');d.title={cht:v('f-tcht'),chs:v('f-tchs'),eng:v('f-teng')};d.words=v('f-words');d.music=v('f-music');d.meter=v('f-meter');
 d.scripture={ref:v('f-sref'),text:v('f-stext')};LANGS.forEach(([k])=>{const e=$('#f-ly-'+k);d.lyrics[k]=e?e.value.replace(/\s+$/,''):''});d.video=v('f-video');
 if(d.score){d.score.parts.forEach((p,i)=>{const e=$('#f-pn-'+i);if(e&&e.value.trim())p.name=e.value.trim()});
  const bpm=+v('f-bpm');if(bpm>=20&&bpm<=300){const old=d.score.tempo?d.score.tempo[0].bpm:d.score.bpm;const r=bpm/old;if(Math.abs(r-1)>1e-3){d.score.bpm=bpm;if(d.score.tempo)d.score.tempo=d.score.tempo.map(t=>({b:t.b,bpm:t.bpm*r}))}}
  const ks=$('#f-ks');if(ks)d.score.ks=+ks.value}}
function shrinkImage(file){return new Promise((res,rej)=>{const fr=new FileReader();fr.onerror=()=>rej(fr.error);fr.onload=()=>{const img=new Image();img.onload=()=>{
 const max=1800,k=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
 const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.85))};img.onerror=()=>rej(new Error('無法讀取圖片，請改用 JPG 或 PNG'));img.src=fr.result};fr.readAsDataURL(file)})}

/* ---------- backup ---------- */
function backupJSON(){return JSON.stringify({app:'hymnal',v:1,playlists:keepLocal.pl(),edits:keepLocal.ed(),userSongs:S.userSongs})}
function restore(o){if(!o||o.app!=='hymnal')throw new Error('這不是合唱分部練唱的備份');
 S.playlists=o.playlists||[];S.edits=o.edits||{};S.userSongs=o.userSongs||[];save.pl();save.ed();save.us();}

/* ---------- events ---------- */
$('#backBtn').onclick=back;
document.querySelector('.tabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)tab(b.dataset.tab)});
$('#miniPlay').onclick=()=>P.toggle();
$('#miniStop').innerHTML=IC.stop;$('#miniStop').onclick=()=>P.stop();
$('#miniOpen').onclick=()=>UI.openFull();
$('#miniPrev').innerHTML=IC.prev;$('#miniPrev').onclick=()=>{P.prev();UI.player()};
$('#miniNext').innerHTML=IC.next;$('#miniNext').onclick=()=>{P.next();UI.player()};
layer.addEventListener('click',e=>{const b=e.target.closest('[data-pa]');if(!b)return;const a=b.dataset.pa,st=S.settings;
 if(a==='close')closeSheet();
 else if(a==='play')P.toggle();
 else if(a==='stop')P.stop();
 else if(a==='mixadv'){UI.mixAdv=!UI.mixAdv;UI.fillFull()}
 else if(a==='sound'){UI.soundOpen=!UI.soundOpen;UI.fillFull()}
 else if(a==='mixreset'){P.resetMix();toast('聲部已還原')}
 else if(a==='prev')P.prev();
 else if(a==='next')P.next();
 else if(a==='repeat'){st.repeat=!st.repeat;b.setAttribute('aria-pressed',st.repeat);save.st()}
 else if(a==='song'){closeSheet();if(view().name!=='song'||view().id!==P.song.id){S.tab='songs';S.stack=[{name:'songs'},{name:'song',id:P.song.id}];S.songTab='lyrics';pushNav();render(true)}}
 else if(a==='soft0'||a==='soft1'){st.soft=a==='soft1';P.applyGains();save.st();UI.fillFull()}
 else if(a.startsWith('mine-')){st.mine=a.slice(5);P.applyGains();save.st();UI.player();UI.fillFull()}
 else if(/^count\d$/.test(a))setCount(+a[5]);
 else if(a==='pitch')P.pitch();
 else if((a==='bg0'||a==='bg1')&&AF){st.bg=a==='bg1';save.st();AF.sync();if(st.bg)AF.arm();UI.fillFull()}
 else if(a==='mkfile'&&AF)openAudioFile();
 else if(a==='rec'&&REC){if(TUNE)TUNE.close();REC.open()}
 else if(a==='tune'&&TUNE){closeSheet();TUNE.open()}
 else if(a==='expr0'||a==='expr1'){P.setExpr(a==='expr1');UI.fillFull()}
 else if(a.startsWith('room-')&&ROOMS[a.slice(5)]){st.room=a.slice(5);save.st();P.setRoom();UI.fillFull()}
 else if(a.startsWith('back-')){P.setBack(a.slice(5));UI.refreshParts()}
 else if(a==='allon'){P.pickParts(P.enabled.map(()=>true));UI.refreshParts()}
 else if(a==='solo'){const i=+b.dataset.i;if(soloOf()===i){P.pickParts(P.enabled.map(()=>true));UI.refreshParts();toast('全部聲部已開啟')}
  else{P.pickParts(P.enabled.map((_,j)=>j===i));UI.refreshParts();toast('只聽：'+getScore(P.song).parts[i].name)}}
 else if(a==='minesolo'){const parts=getScore(P.song).parts,m=mineParts(parts);if(!m.length)return;
  if(mineOnly(parts)){P.pickParts(P.enabled.map(()=>true));toast('全部聲部已開啟')}else{P.pickParts(P.enabled.map((_,j)=>m.includes(j)));toast('只聽：'+MINE[st.mine])}
  UI.refreshParts()}
 else if(a==='tr')setTranspose(P.song,trFor(P.song)+ +b.dataset.d);
 else if(a==='trreset')setTranspose(P.song,0);
 else if(a==='bpmreset')setBpm(P.song,baseBpm(P.song));
 else if(a==='tempo')setBpm(P.song,bpmFor(P.song)+ +b.dataset.d);
 if(['play','prev','next'].includes(a))UI.player()});

let qT;
const main=$('#main');
/* the count is announced once typing pauses, not on every keystroke */
/* Enter in the search opens the hymn with exactly that number (the one on the bulletin), or the only result */
main.addEventListener('keydown',e=>{if(e.target.id!=='q'||e.key!=='Enter'||e.isComposing)return;const q=S.query.trim().toLowerCase(),list=searchList();
 const hit=list.find(s=>String(s.no||'').toLowerCase()===q)||(list.length===1?list[0]:null);if(hit){e.preventDefault();S.pickLang=null;go({name:'song',id:hit.id})}});
let qSay;main.addEventListener('input',e=>{if(e.target.id==='q'){S.query=e.target.value;clearTimeout(qT);qT=setTimeout(fillSongList,80);
 clearTimeout(qSay);qSay=setTimeout(()=>{const c=$('#cnt');if(c&&S.query.trim())say(c.textContent)},700)}});
main.addEventListener('change',async e=>{
if(e.target.id==='qbpm'){const v=view();setBpm(getSong(v.id),e.target.value);e.target.value=bpmFor(getSong(v.id));return}
 if(e.target.id==='qinst'){setAllInst(e.target.value,(v=>v.name==='song'?getSong(v.id):null)(view()));return}
 if(e.target.id==='qcount'){setCount(+e.target.value);return}
 if(e.target.id==='qinterp'){P.setInterp(e.target.value);refreshQuick();return}
 if(e.target.id==='loopA'||e.target.id==='loopB'){const s=getSong(view().id);if(!s)return;let a=+$('#loopA').value,b=+$('#loopB').value;
  if(b<a){if(e.target.id==='loopA')b=a;else a=b}setLoop(s,a,b,!!(S.loop&&S.loop.id===s.id));return}
 if(e.target.id==='f-midi'&&e.target.files[0]){readDraftForm();try{const m=parseMidi(await e.target.files[0].arrayBuffer());S.draft.score=prepareScore(m);
   if(!S.draft.meter)S.draft.meter=`${m.tsTop}/${m.beatUnit} 拍`;toast(`已載入 ${m.parts.length} 個聲部`);render()}catch(err){e.target.value='';fieldError(e.target,(err.message?err.message+'。':'無法讀取這個 MIDI 檔。')+'請確認是標準 MIDI（.mid）檔。')}}
 if(e.target.id==='f-imgs'&&e.target.files.length){readDraftForm();try{for(const f of e.target.files)S.draft.images.push(await shrinkImage(f));toast(`已載入 ${e.target.files.length} 頁歌譜`);render()}catch(err){e.target.value='';fieldError(e.target,err.message||'無法讀取圖片，請改用 JPG 或 PNG')}}
});
main.addEventListener('submit',e=>{if(e.target.id!=='songform')return;e.preventDefault();readDraftForm();const d=S.draft;
 if(!d.title.cht&&!d.title.eng&&!d.title.chs){fieldError($('#f-tcht'),'請至少填一種語言的歌名（繁體、简体或 English）',[$('#f-tchs'),$('#f-teng')]);return}
 if(d.video&&!/^https?:\/\//i.test(d.video)){fieldError($('#f-video'),'影片網址需以 http:// 或 https:// 開頭');return}
 Object.keys(d.lyrics).forEach(k=>{if(!d.lyrics[k])delete d.lyrics[k]});
 const isNew=!d.id;if(isNew)d.id='u'+Date.now().toString(36);d.builtin=false;
 const i=S.userSongs.findIndex(x=>x.id===d.id);if(i>=0)S.userSongs[i]=d;else S.userSongs.push(d);save.us();
 if(P.song&&P.song.id===d.id&&!P.playing)P.load(d);
 S.songTab='info';S.draft=null;
 if(!isNew&&curIdx()>0){history.back()}else{S.stack.pop();if(isNew)S.stack.push({name:'song',id:d.id});render(true)}toast('詩歌已儲存');
});
main.addEventListener('click',async e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,v=view();
 const song=v.name==='song'?getSong(v.id):null,pl=v.name==='pl'||v.name==='plitem'?S.playlists.find(x=>x.id===v.id):null;
 if(['recsong','tunesong','qmix','pitch','qtempo'].includes(a)&&waitsMusic(song)){P.ensure();
  if(!await MUSIC.need(song)){toast(MUSIC.LOST);return}const w=view();if(w.name!=='song'||w.id!==song.id)return}
 switch(a){
 case 'open':S.pickLang=null;
  /* a phone keeps the next song's lyrics in view: the quick bar (open for the last song) folds back to its summary pill,
     and a video or info tab doesn't carry over to a song nobody asked that of (the score mode is a preference and stays) */
  if(matchMedia('(max-width: 600px)').matches)S.quickOpen=false;
  if(S.songTab==='video'||S.songTab==='info')S.songTab='lyrics';
  go({name:'song',id:b.dataset.id});break;
 case 'openlocal':window.HymnalLocal&&window.HymnalLocal.pick();break;
 case 'addto':pickPlaylist(b.dataset.id);break;
 case 'playall':{const ids=searchList().filter(hasMusic).map(s=>s.id);if(!ids.length)return toast('沒有可播放的詩歌');P.playQueue(ids,0,'全部詩歌');break}
 case 'newsong':S.draft=newDraft(null);go({name:'edit'});break;
 case 'back':back();break;
 case 'stab':S.songTab=b.dataset.k;S.editingLyric=false;renderSongBody();break;
 case 'lang':if(S.editingLyric){const ta=$('#lyedit');if(ta&&ta.value!==lyricOf(song,S.curLang)){toast('請先儲存或取消目前的編輯');return}}S.pickLang=b.dataset.k;if(langsWith(song).includes(b.dataset.k)){S.lang=b.dataset.k;save.st()}renderSongBody();break;
 case 'fs':S.fontSize=Math.max(13,Math.min(48,S.fontSize+ +b.dataset.d));save.st();const ly=$('#lyr');if(ly)ly.style.fontSize=S.fontSize+'px';break;
 case 'lyedit':S.lang=S.curLang;S.editingLyric=true;renderSongBody();break;
 case 'lycancel':S.editingLyric=false;renderSongBody();break;
 case 'lysave':{const t=$('#lyedit').value.replace(/\s+$/,'');const base=(song.lyrics&&song.lyrics[S.curLang])||'';S.edits[song.id]=S.edits[song.id]||{};
  if(t===base)delete S.edits[song.id][S.curLang];else S.edits[song.id][S.curLang]=t;save.ed();S.editingLyric=false;S.lang=S.curLang;renderSongBody();toast('歌詞已儲存');break}
 case 'lyreset':if(await confirmBox('還原成原始歌詞？你的修改會被刪除。','還原歌詞')){delete S.edits[song.id][S.curLang];save.ed();S.editingLyric=false;renderSongBody();toast('已還原原始歌詞')}break;
 case 'playsong':{if(P.song&&P.song.id===song.id&&(P.playing||P.pos>0)){P.toggle();break}const ctxIds=S.stack.length>2&&S.stack[S.stack.length-2].name==='pl'?S.playlists.find(x=>x.id===S.stack[S.stack.length-2].id):null;
  if(ctxIds&&ctxIds.songs.includes(song.id))P.playQueue(plSongs(ctxIds),plSongs(ctxIds).indexOf(song.id),ctxIds.name);else P.playQueue([song.id],0,'');break}
 case 'qopen':{S.quickOpen=!S.quickOpen;const q=$('#quick');if(q)q.hidden=!S.quickOpen;b.setAttribute('aria-expanded',S.quickOpen);break}
 case 'qtempo':setBpm(song,bpmFor(song)+ +b.dataset.d);break;
 case 'qbpmreset':setBpm(song,baseBpm(song));break;
 case 'qtr':setTranspose(song,trFor(song)+ +b.dataset.d);break;
 case 'qtrreset':setTranspose(song,0);break;
 case 'qmix':solo(song);UI.openFull();break;
 case 'recsong':if(REC){if(TUNE)TUNE.close();solo(song);REC.open()}break;
 case 'tunesong':if(TUNE){solo(song);TUNE.open()}break;
 case 'zoom':S.settings.zoom=Math.max(.6,Math.min(2.2,+(S.settings.zoom+ +b.dataset.d).toFixed(2)));save.st();renderSongBody();break;
 case 'scolor':S.settings.color=!S.settings.color;save.st();renderSongBody();break;
 case 'snums':S.settings.nums=!S.settings.nums;save.st();renderSongBody();break;
 case 'smode':S.scoreMode=b.dataset.k;renderSongBody();break;
 case 'pitch':if(!P.song||P.song.id!==song.id){P.queue={ids:[song.id],i:0,name:''};P.load(song);UI.player()}P.pitch();break;
 case 'countloop':{S.settings.countLoop=!S.settings.countLoop;save.st();UI.loopBar();break}
 case 'looprate':{S.settings.loopRamp=!S.settings.loopRamp;save.st();if(S.loop)S.loop.r=0;if(P.fl&&P.rampPct()!==(P.rk??1))P.seek(P.now());UI.loopBar();break}
 case 'loop':{if(!song||!$('#loopA'))break;setLoop(song,+$('#loopA').value,+$('#loopB').value,!(S.loop&&S.loop.id===song.id));break}
 case 'editsong':S.draft=newDraft(getSong(b.dataset.id));go({name:'edit'});break;
 case 'delsong':if(await confirmBox(`刪除「${titleOf(song)}」？也會從所有歌單中移除，無法復原。`,'刪除詩歌')){S.userSongs=S.userSongs.filter(x=>x.id!==song.id);S.playlists.forEach(p=>p.songs=p.songs.filter(id=>id!==song.id));delete S.edits[song.id];save.us();save.pl();save.ed();
   if(P.song&&P.song.id===song.id){P.halt();P.song=null;P.fl=null;UI.player()}back();toast('已刪除詩歌')}break;
 case 'clearmidi':readDraftForm();S.draft.score=null;render();break;
 case 'clearimgs':readDraftForm();S.draft.images=[];render();break;
 case 'newpl':{const name=await promptBox('新歌單名稱',HT('新歌單'),'建立');if(!name)return;const p={id:'p'+Date.now().toString(36),name,songs:[]};S.playlists.push(p);save.pl();go({name:'pl',id:p.id});break}
 case 'openpl':S.plEdit=false;go({name:'pl',id:b.dataset.id});break;
 case 'importpl':{const el=sheet(`<h3>匯入歌單</h3><p class="muted small">貼上朋友分享的整段文字或 pl- 開頭的代碼。</p><textarea class="sharebox" id="impTxt" aria-label="歌單代碼"></textarea><div class="row actions"><button class="btn" data-no>取消</button><button class="btn primary" data-yes>匯入</button></div>`);
  el.querySelector('[data-no]').onclick=closeSheet;el.querySelector('[data-yes]').onclick=()=>{const p=importPlFrom($('#impTxt').value,m=>fieldError($('#impTxt'),m));if(p){closeSheet();go({name:'pl',id:p.id})}};setTimeout(()=>$('#impTxt').focus(),60);break}
 /* 播放歌單 opens the song being played (2026-11-29: Vincent asked to land on the song page, not stay on the list);
    from there UI.followSong turns the page as the list moves on, and 返回 comes back to the playlist */
 case 'plplay':{const i=+b.dataset.i;P.playQueue(plSongs(pl),i,pl.name);if(P.asking){await P.asking;if(view()!==v)break}const s=P.song;if(s&&P.queue.ids[P.queue.i]===s.id)go({name:'song',id:s.id});break}
 case 'openitem':go({name:'plitem',id:pl.id,i:+b.dataset.i});break;
 case 'pladd':if(b.dataset.t==='song')pickSongs(pl);else itemForm(pl,b.dataset.t,-1);break;
 case 'itemedit':{const i=+b.dataset.i;itemForm(pl,pl.songs[i].type,i);break}
 case 'plshare':openShare(pl);break;
 case 'plppt':if(CAN_EXPORT)openExport(pl);break;
 case 'iabhide':S.iabHidden=true;render();break;
 case 'plnotehide':S.settings.plNoteHidden=true;save.st();render();break;
 case 'feedback':openFeedback();break;
 case 'pledit':S.plEdit=!S.plEdit;S.plUndo=null;render();break;
 case 'plmv':{const i=+b.dataset.i,d=+b.dataset.d,j=i+d;[pl.songs[i],pl.songs[j]]=[pl.songs[j],pl.songs[i]];S.plUndo=null;save.pl();render();
  {const same=$(`[data-act="plmv"][data-i="${j}"][data-d="${d}"]`);plFocus(same&&!same.disabled?`[data-act="plmv"][data-i="${j}"][data-d="${d}"]`:`[data-act="plmv"][data-i="${j}"][data-d="${-d}"]`)}
  say(`《${plTitle(pl.songs[j])}》移到第 ${j+1} 項`);break}
 case 'plrm':{const i=+b.dataset.i,item=pl.songs[i];S.plUndo={pl:pl.id,i,item,title:plTitle(item)};pl.songs.splice(i,1);save.pl();render();
  plFocus('[data-act="plundo"]');say(`已移除《${S.plUndo.title}》，可以按復原`);break}
 case 'plundo':{const u=S.plUndo;if(!u||u.pl!==pl.id)break;pl.songs.splice(Math.min(u.i,pl.songs.length),0,u.item);S.plUndo=null;save.pl();render();
  plFocus(`[data-act="plrm"][data-i="${u.i}"]`);say(`已復原《${u.title}》`);break}
 case 'plrename':{const n=await promptBox('重新命名歌單',pl.name,'儲存');if(n){pl.name=n;save.pl();render()}break}
 case 'pldel':if(await confirmBox(`刪除歌單「${pl.name}」？歌單裡的詩歌不會被刪除。`,'刪除歌單')){S.playlists=S.playlists.filter(x=>x!==pl);save.pl();back();toast('已刪除歌單')}break;
 case 'bkexport':{const j=backupJSON();const el=sheet(`<h3>匯出備份</h3><p class="muted small">複製下面的內容，存到記事本、雲端硬碟或寄給自己。大小約 ${Math.ceil(j.length/1024)} KB。</p><textarea class="sharebox" id="bk" readonly aria-label="備份內容">${esc(j)}</textarea><div class="row actions"><button class="btn" data-no>關閉</button><button class="btn primary" data-yes>${IC.copy}複製</button></div>`);
  el.querySelector('[data-no]').onclick=closeSheet;el.querySelector('[data-yes]').onclick=()=>copyText(j,$('#bk'));break}
 case 'bkimport':{const el=sheet(`<h3>匯入備份</h3><p class="muted small">貼上備份內容或選擇備份檔。匯入會<b>取代</b>目前的歌單、歌詞修改與新增的詩歌。</p><textarea class="sharebox" id="bki" aria-label="備份內容"></textarea><div class="field mt-3"><label for="bkf">或選擇檔案</label><input type="file" id="bkf" accept=".json,.txt,application/json,text/plain"></div><div class="row actions"><button class="btn" data-no>取消</button><button class="btn primary" data-yes>匯入並取代</button></div>`);
  el.querySelector('#bkf').onchange=async ev=>{const f=ev.target.files[0];if(f)$('#bki').value=await f.text()};
  el.querySelector('[data-no]').onclick=closeSheet;el.querySelector('[data-yes]').onclick=()=>{try{restore(JSON.parse($('#bki').value));closeSheet();render();toast('備份已匯入')}catch(err){fieldError($('#bki'),err.message&&err.message.includes('備份')?err.message+'。請貼上從「匯出備份」複製的內容。':'備份內容不完整，請確認從頭到尾都有複製到。')}};break}
 }});
let rzT,lastW=innerWidth;addEventListener('resize',()=>{clearTimeout(rzT);rzT=setTimeout(()=>{if(Math.abs(innerWidth-lastW)>20){lastW=innerWidth;if($('#scorewrap'))renderSongBody()}},200)});
/* the lyric languages are one-of-five, so they are a radio group: arrows move and pick, Tab leaves the group */
main.addEventListener('keydown',e=>{const t=e.target.closest('.chips[role=radiogroup] [role=radio]');if(!t)return;
 const all=[...t.parentNode.querySelectorAll('[role=radio]')],i=all.indexOf(t);
 const c=e.code,j=/^Arrow(Right|Down)$/.test(c)?(i+1)%all.length:/^Arrow(Left|Up)$/.test(c)?(i-1+all.length)%all.length:c==='Home'?0:c==='End'?all.length-1:-1;
 if(j<0)return;e.preventDefault();const k=all[j].dataset.k;all[j].click();const n=$(`.chips [data-act="lang"][data-k="${k}"]`);if(n)n.focus()});
/* .segsm radio groups (score view, muted parts, expression, room, slide lyrics): arrows move and pick. Picking redraws
   the group, so focus goes back to the new button by the same data attribute; the export sheet is outside main.
   The redraws are synchronous, so focus moves right after the click: waiting a frame left focus on <body> in between,
   and a second arrow pressed in that gap went to the page instead of the group. The frame check stays as a backstop. */
addEventListener('keydown',e=>{const t=e.target.closest('.segsm[role=radiogroup] [role=radio]');if(!t)return;
 const all=[...t.parentNode.querySelectorAll('[role=radio]')],i=all.indexOf(t);
 const c=e.code,j=/^Arrow(Right|Down)$/.test(c)?(i+1)%all.length:/^Arrow(Left|Up)$/.test(c)?(i-1+all.length)%all.length:c==='Home'?0:c==='End'?all.length-1:-1;
 if(j<0)return;e.preventDefault();const b=all[j],key=['data-pa','data-act','data-x','data-k'].filter(a=>b.hasAttribute(a)).map(a=>`[${a}="${b.getAttribute(a)}"]`).join('');
 b.click();const back=()=>{const n=document.querySelector(`.segsm[role=radiogroup] [role=radio]${key}`);if(n&&n!==document.activeElement)n.focus()};back();requestAnimationFrame(back)});
main.addEventListener('keydown',e=>{const t=e.target.closest('.seg [role=tab]');if(!t)return;const all=[...document.querySelectorAll('.seg [role=tab]')],i=all.indexOf(t);
 const j=e.key==='ArrowRight'?(i+1)%all.length:e.key==='ArrowLeft'?(i-1+all.length)%all.length:e.key==='Home'?0:e.key==='End'?all.length-1:-1;
 if(j<0)return;e.preventDefault();S.songTab=all[j].dataset.k;S.editingLyric=false;renderSongBody();all[j].focus()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&layer.innerHTML)closeSheet();if(e.code==='Space'&&P.song&&!/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement.tagName)){e.preventDefault();P.toggle()}});

/* ---------- boot ---------- */
(async()=>{
 render();UI.player();
 await DB.open();storeWarn();
 const [pl,ed,us,st]=await Promise.all([DB.get('playlists'),DB.get('edits'),DB.get('userSongs'),DB.get('settings')]);
 if(Array.isArray(pl))S.playlists=pl;
 else S.playlists=[{id:'p-demo',name:HT('主日敬拜（範例）'),songs:BASE.filter(hasMusic).slice(0,3).map(s=>s.id)}];
 if(ed)S.edits=ed;if(Array.isArray(us))S.userSongs=us;
 if(st){const{lang,fontSize,...rest}=st;/* 表情預設改成開之前存下的 expr:false 不是使用者關的；親手切換過（exprSet）才照存的值 */if(!rest.exprSet)delete rest.expr;/* the old single transpose for every song can't be pinned on one song; it starts again from the original key */delete rest.transpose;delete rest.tr;Object.assign(S.settings,rest);S.settings.tr={};S.settings.inst=instKey(S.settings.inst);S.settings.interp=applyInterp(S.settings.interp);if(AF)AF.sync();if(lang)S.lang=lang;if(fontSize)S.fontSize=fontSize}
 const h=decodeURIComponent(location.hash.slice(1)),hs=history.state;navReady=true;
 /* reload: the history entry still holds where we were */
 if(hs&&Array.isArray(hs.hy)&&hs.hy.length&&!/^pl-/i.test(h)){S.stack=hs.hy.map(x=>({...x})).filter(x=>x.name!=='song'||getSong(x.id));S.tab=hs.tab||S.stack[0].name;if(view().name==='edit')S.stack.pop()}
 else{const deep=stackFromHash();
  /* deep link: put the list under it so back (in-app or browser) lands on the list first */
  if(deep){S.tab=deep.tab;S.stack=[deep.stack[0]];history.replaceState(navState(0),'',location.pathname);S.stack=deep.stack;pushNav()}
  else history.replaceState(navState(0),'',location.pathname)}
 render();
 /* 給包著這個引擎的頁面（彌賽亞播放器的 boot.js）：換詮釋時換 MIDI、換表情參數，不必重新載入 */
 window.HymnalPlayer={setInterp:id=>{P.setInterp(id);refreshQuick();return S.settings.interp},swapMidi:map=>P.swapMidi(map||{}),openLocal:o=>openLocal(o),mine:k=>{if(k!=null){S.settings.mine=MINE[k]?k:'';P.applyGains();save.st();UI.player()}return MINE[S.settings.mine]?S.settings.mine:''},toast:m=>toast(m),sounds:{ok:()=>!!DB.db,label:()=>instLabel(S.settings.inst),all:()=>Object.keys(SAMPLE_SETS),
  sets(){const e=ensOf(S.settings.inst),ks=new Set([...(e?e.insts:[instKey(S.settings.inst)||'piano_lite']),...Object.values(P.mixes).flatMap(m=>m.pinst||[]).concat(P.pinst||[]).filter(Boolean).map(instKey)]);
   if([...ks].some(k=>CHOIR[k]))ks.add(voiceBacking());const out=[...ks].flatMap(setsFor);if(ks.has('choir'))for(const s of CHOIR_ORDER)for(const v of CHOIR_VOWELS)out.push(vowelSet(CHOIR.choir[s],v));return[...new Set(out)].filter(k=>SAMPLE_SETS[k])},
  /* 每套還差多少（0＝都存了、1＝都沒有）。逐音存的看名稱就知道，以前整套存的要讀出來核對版本 */
  async left(ks){const names=await this.names(),out={};for(const k of ks){const all=SAMPLE_SETS[k]||[],v=verOf(k),n=all.filter(x=>!names.has(SAMPLE_CACHE.keyOf(k,v,x))).length;
    out[k]=n&&names.has(SAMPLE_CACHE.key(k))&&await SAMPLE_CACHE.get(k,v)?0:n/(all.length||1)}return out},
  names:()=>new Promise(r=>{try{const q=DB.db.transaction('kv').objectStore('kv').getAllKeys();q.onsuccess=()=>r(new Set(q.result.filter(k=>typeof k==='string'&&/^samples?:/.test(k))));q.onerror=()=>r(new Set())}catch(e){r(new Set())}}),
  fetch:k=>PACKS.keys(k,verOf(k),SAMPLE_SETS[k]||[]),
  del:ks=>new Promise(r=>{try{const t=DB.db.transaction('kv','readwrite'),o=t.objectStore('kv');for(const k of ks)o.delete(k);t.oncomplete=t.onerror=t.onabort=()=>r()}catch(e){r()}}),
  async drop(k){await this.del([...await this.names()].filter(n=>n===SAMPLE_CACHE.key(k)||n.startsWith('sample:'+k+'@')))},
  /* 目錄裡已經沒有的音色，和換過版本的舊錄音 */
  async prune(){await this.del([...await this.names()].filter(n=>{const m=/^sample:([^@]+)@([^:]*):(.+)$/.exec(n);return m?!(SAMPLE_SETS[m[1]]||[]).includes(m[3])||m[2]!==verOf(m[1]):!SAMPLE_SETS[n.slice(8)]}))}}};
 window.dispatchEvent(new Event('hymnal-ready'));
 /* 背景取全部的音樂；正開著一首就讓那一首先到。斷線後恢復連線再補一次 */
 const open=view();MUSIC.need(open.name==='song'?getSong(open.id):null).then(()=>MUSIC.fill());
 addEventListener('online',()=>MUSIC.fill());
})();
})();
