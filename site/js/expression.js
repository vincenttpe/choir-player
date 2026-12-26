/* 詩歌本的表情與時間軸（2026-12-19 自 hymnal.js 拆出，docs/ENGINEERING_BACKLOG.md #43）。

   算「每個音何時起、多長、多大聲」：速度表與拍↔秒（makeTime）、表情（結尾漸慢、強弱拍、同一聲部的強弱拉開、
   樂句與換氣、樂句起伏、賦格主題、倚音、單音突強），最後由 flatten 把一首歌攤成播放用的音符清單。
   只做計算，不碰 Web Audio、畫面或頁面狀態，所以 node 可以直接 import 來測（tests/unit/test_hymnal_expression_module.py；
   舊測試從 hymnal.js 切文字的，經 tests/unit/_hymnal_js.py 把這支放回原位再切）。
   8 首歌每個音的起音、結束、音量凍結在 tests/fixtures/hymnal/note_baseline.json（tests/unit/test_hymnal_note_baseline.py）：
   刻意改了這裡的規則或參數，跑 python3 tests/support/freeze_hymnal_note_baseline.py 重新凍結。

   boot.js 在載入 hymnal.js 之前 import 這支、放在 window.HymnalExpression；hymnal.js 開頭把要用的名稱解構出來，
   用法與拆出前相同。各常數是物件、匯出的是同一個參照：「詮釋」選單（hymnal.js 的 applyInterp）照舊直接改它們的屬性。
   flatten 的第三個參數是 hymnal.js 的 backingUnder（合唱在唱時把低音伴奏與鋼琴伴奏壓在詩班下面），它屬於混音，留在 hymnal.js。

   choir-player（vincenttpe/choir-player）的 tools/vendor_hymnal.py 連這支一起複製，並在這支套用它對 flatten 的修改
   （本機 MIDI 的打擊樂不進表情）；改 flatten 的開頭或結尾時，那邊的修改要重新對。 */

/* sung instruments and the orchestra (2026-12-15): with the choir picked for every part, Messiah's Violino I (up to E6)
   went to the sopranos and the Bassi to the basses, so the choir sang the violin line, often an octave over the soprano
   part and far above any choir (Vincent heard "sopranos an octave too high"). A part named as an instrument now plays on
   the strings (else the light piano) when a sung instrument is picked for all parts; a part picked by hand keeps its pick */
export const INSTR_PART=/violin|violino|viola|cello|bassi\b|contrabass|continuo|organ|piano|orchestra|伴奏|小提琴|中提琴|大提琴|管風琴|鋼琴|guitar|吉他|flute|長笛|french horn|法國號|\bharp\b|豎琴|strings|弦樂|timpani|定音鼓|brass|銅管|爵士鼓|saxophone|薩克斯風/i;
/* a rest this long (s) or longer ends a phrase (phraseNums, lineBreaths); hymnal.js's CHOIR_CAST.gap is this value */
export const PHRASE_GAP=.6;

/* ---------- time map / flatten ---------- */
export const tempoList=m=>(m.tempo&&m.tempo.length?m.tempo:[{b:0,bpm:m.bpm||90}]).slice().sort((a,b)=>a.b-b.b);
/* swing (2026-12-25, 535, Vincent「更有搖擺感」): the first half of every beat takes `swing` of it (.5 = even eighths, .67 =
   triplet swing). It bends the time map, so voices, accompaniment and the score's playhead swing together, while the
   notes and the printed score stay in even eighths. Set by a MIDI text event `swing=<percent>`; without one nothing changes */
export function makeTime(m,tempo){
 let tm=tempo||tempoList(m);
 if(tm[0].b>0)tm.unshift({b:0,bpm:tm[0].bpm});
 const acc=[0];for(let i=1;i<tm.length;i++)acc[i]=acc[i-1]+(tm[i].b-tm[i-1].b)*60/tm[i-1].bpm;
 const sw=m.swing||0,bend=(b,p,q)=>{if(!sw)return b;const k=Math.floor(b),x=b-k;return k+(x<p?x*q/p:q+(x-p)*(1-q)/(1-p))};
 return{toSec(b){b=bend(b,.5,sw);let i=tm.length-1;while(i>0&&tm[i].b>b)i--;return acc[i]+(b-tm[i].b)*60/tm[i].bpm},
  toBeat(s){let i=tm.length-1;while(i>0&&acc[i]>s)i--;return bend(tm[i].b+(s-acc[i])*tm[i].bpm/60,sw,.5)},bpm0:tm[0].bpm};
}
/* ---------- 表情（預設開） ----------
   只改播放用的時間與音量：結尾漸慢、最後一個和弦延長、長音後換氣、依拍號的強弱拍、同一聲部裡的強弱拉開。
   MIDI 資料、五線譜（讀 m.parts）與聲部之間的平衡都不動，關掉就回到原樣。
   力度拉開的上下限（2026-12-06，101、902 照譜寫了 p～fff）：相對該聲部平均 0.25～3 倍、絕對 2.5（原本 0.54～1.63、1.18，
   p 與 mp、f 與 ff 與 fff 分不出來）。其他歌的力度多半集中在平均 ±15% 內，不受影響；響的段落仍由壓縮器與限幅器收住。
   2026-12-15（Vincent：「強弱維度差異不足」）：velPow 2.64→3.5，平均 ±15% 的力度從 +3.2／-3.7 dB 拉到 +4.2／-4.9 dB；
   上下限跟著放到 0.2～4.5 倍、絕對 4，902 的 ff 與 fff 才不會一起頂到上限。壓縮器也放鬆（見 COMP）  */
export const EXPR={ritBars:2,ritTo:.72,ritSteps:8,ritSkip:.92,hold:1.5,holdSkip:.6,breath:.12,breathMin:1.5,velPow:3.5,velMin:.2,velMax:4.5,gainMax:4,
 beatMid:-1.5,beatWeak:-3,beatFull:.5,levelWin:1,jitter:1.5,knee:6,kneeRatio:.5};
/* 2026-12-16（Vincent：「No.17 30-34小節音量變化不自然」）：velPow 3.5 把 MIDI 的 f→p（力度 .69→.44）放大成 -13.7 dB，
   第 17 首 31 小節第 4 拍一下掉 10～14 dB，35 小節又一下跳回來。比整首平均小超過 knee dB 的部分只算 kneeRatio，
   這段播出來從小 10～14 dB 變成小 6～10 dB；
   一般的強弱（小 6 dB 以內）和大聲的一邊（gainMax 已經擋住）不變。 */
export const exprKnee=k=>{const d=-20*Math.log10(k);return d<=EXPR.knee?k:Math.pow(10,-(EXPR.knee+(d-EXPR.knee)*EXPR.kneeRatio)/20)};
/* 2026-12-15（Vincent：「17哈利路亞 強弱不自然」）：彌賽亞的 MIDI 每個音都有約 ±0.3 dB 的細部起伏（choir-player 的 interpret.py 依音高輪廓、重音、樂句漸強弱寫進力度，21 首都有），
   velPow 把它放大 3.5 倍，個別音會突然小 3～6 dB。現在 velPow 只拉開「這一段的力度」：每個音取同一聲部前後 levelWin 拍
   力度的平均（四個音以上去掉最大、最小各一個，重音不會拉高旁邊的音）當這一段的強弱；音自己和這一段差在 jitter dB 以內的照原樣（不放大），差更多的（真的寫了重音或突強）照舊放大。
   強弱拍也看音有多長：beatFull 秒以上的音照舊（弱拍 -3 dB），比它短的按比例縮小，快的八分、十六分音符不再一大一小 */
/* phrases (2026-12-15, Vincent's plan step 2, breaths and phrase ends): a song whose lyric events carry punctuation
   (third field: '-' the word goes on, ',' a comma, colon or semicolon, '.' a full stop, ! or ?) breathes where the
   words do. The last note before a comma ends `comma` beats before the next note and before a full stop `stop` beats
   (MIDI lengths that already leave less than that are cut further, never by more than `cap` of the note), and a last note of `fadeMin` s or longer fades over its second half to `fade` (comma) or `fadeStop`.
   Nobody breathes inside a word or a melisma. Songs without lyric events keep the long-note breath of EXPR */
export const PHRASE={comma:.33,stop:.5,cap:.4,fade:.75,fadeStop:.6,fadeMin:.7};
export const velGain=v=>.55+.45*v;
/* 最後 ritBars 小節逐步放慢到 ritTo；原檔在那一段已經自己慢下來的就不再疊一層。
   最後一個和弦再拉長到 hold 倍（司琴收尾的延長）；原檔在最後一個和弦已經自己大幅放慢（低於 holdSkip，
   等於寫了延長記號，2026-11-21 量 192 首有 4 首）就不再拉 */
export function exprTempo(m,end,last){
 const tm=tempoList(m),mt=m.meterMap&&m.meterMap.length?m.meterMap[m.meterMap.length-1]:null,bar=mt?mt.top*4/mt.unit:(m.beats||4);
 const start=Math.max(end/2,end-EXPR.ritBars*bar),bpmAt=(l,b)=>{let i=l.length-1;while(i>0&&l[i].b>b)i--;return l[i].bpm},at=b=>bpmAt(tm,b),before=at(start);
 let out=tm;
 if(end>start&&!tm.some(t=>t.b>start&&t.b<end&&t.bpm<before*EXPR.ritSkip)){
  const k=b=>1-(1-EXPR.ritTo)*Math.min(1,Math.max(0,(b-start)/(end-start)));
  out=tm.map(t=>({b:t.b,bpm:t.bpm*k(t.b)}));
  for(let i=1;i<=EXPR.ritSteps;i++){const b=start+(end-start)*i/EXPR.ritSteps;out.push({b,bpm:at(b)*k(b)})}
  out.sort((a,b)=>a.b-b.b)}
 if(last==null||!(last<end)||at(last)<before*EXPR.holdSkip)return out;
 const v=bpmAt(out,last);
 return [...out.map(t=>t.b>=last?{b:t.b,bpm:t.bpm/EXPR.hold}:t),{b:last,bpm:v/EXPR.hold}].sort((a,b)=>a.b-b.b)}
/* 每個聲部各算各的：長音緊接下一個音時留一口氣（n.len）；音量以該聲部自己的平均力度為中心拉開（n.g） */
/* songs with no dynamics (2026-12-16, Vincent:「一般無強弱記號的曲目，人聲強弱差異可以減少較為自然？」→「先縮小強弱」): a hymn
   exported from notation software writes only the beat into the velocity (343: 77 on the downbeat, 73 and 75 on the
   others, the same in every bar), and exprShape then spread it with velPow while exprBeats took the weak beats down again,
   so the meter was counted twice and a line went 0, -5, -5, -1, -6 dB note by note. A song is plain when no part carries
   lyric marks and in every sung part the level over `win` beats around each note (trimmed mean, as localLevel) moves
   less than `db` dB over the whole song (181 of the 214 hymns; Messiah, whose interpreted dynamics move 0.55-7 dB, all
   carry lyrics). Then a sung note keeps its part's level (only a real accent, more than EXPR.jitter dB above the notes
   around it, is kept, unamplified) and the beat is counted once, `weak`/`mid` dB instead of EXPR.beatWeak/beatMid */
export const PLAIN={db:1,win:4,weak:-1.8,mid:-.9};
export function plainDyn(m){if(m.parts.some(pt=>pt.notes.some(n=>n.lb!=null)))return false;
 for(const pt of m.parts){if(INSTR_PART.test(pt.name||''))continue;const ns=[...pt.notes].sort((a,b)=>a.t-b.t);if(ns.length<8)continue;
  let lo=Infinity,hi=-Infinity,a=0;for(const n of ns){while(ns[a].t<n.t-PLAIN.win)a++;const w=[];for(let j=a;j<ns.length&&ns[j].t<=n.t+PLAIN.win;j++)w.push(ns[j].v);
   if(w.length>3){w.sort((x,y)=>x-y);w.pop();w.shift()}const l=w.reduce((x,v)=>x+v,0)/w.length;lo=Math.min(lo,l);hi=Math.max(hi,l)}
  if(lo>0&&20*Math.log10(hi/lo)>=PLAIN.db)return false}
 return true}
export function exprShape(notes,nParts,plain){
 for(let pi=0;pi<nParts;pi++){const ns=notes.filter(n=>n.part===pi);if(!ns.length)continue;
  const mean=ns.reduce((a,n)=>a+n.v,0)/ns.length,ts=[...new Set(ns.map(n=>n.t))].sort((a,b)=>a-b),idx=new Map(ts.map((t,i)=>[t,i]));
  const byT=[...ns].sort((a,b)=>a.t-b.t),localLevel=n=>{const w=[];for(const x of byT){if(x.t<n.t-EXPR.levelWin)continue;if(x.t>n.t+EXPR.levelWin)break;w.push(x.v)}
   if(w.length>3){w.sort((a,b)=>a-b);w.pop();w.shift()}return w.reduce((a,v)=>a+v,0)/w.length};
  /* with lyrics: at each onset, the marks of the syllable being sung and whether a new syllable starts there */
  const syl=new Map();for(const n of ns)if(n.lb!=null&&!syl.has(n.t))syl.set(n.t,n.lb);
  const at=new Map();if(syl.size){let cur='';for(const t of ts){const s=syl.get(t);if(s!=null)cur=s;at.set(t,{cur,start:s!=null})}}
  for(const n of ns){const nx=ts[idx.get(n.t)+1],joined=nx!=null&&Math.abs(nx-(n.t+n.d))<.05;
   if(at.size){const a=at.get(n.t),last=nx==null||at.get(nx).start,brk=last?(a.cur.includes('.')?2:a.cur.includes(',')?1:0):0;
    if(brk){n.pf=brk;const end=nx==null?Infinity:nx-(brk>1?PHRASE.stop:PHRASE.comma);if(n.t+n.d>end)n.len=Math.max(n.d*(1-PHRASE.cap),end-n.t)}
    else if(last&&!a.cur.includes('-')&&n.d>=EXPR.breathMin&&joined)n.len=n.d-EXPR.breath}
   else if(n.d>=EXPR.breathMin&&joined)n.len=n.d-EXPR.breath;
   const L=localLevel(n),r=n.v/L,k=plain?(20*Math.log10(r)>EXPR.jitter?r:1):Math.abs(20*Math.log10(r))<=EXPR.jitter?Math.pow(L/mean,EXPR.velPow)*r:Math.pow(n.v/mean,EXPR.velPow);
   n.g=Math.min(EXPR.gainMax,velGain(mean)*Math.min(EXPR.velMax,Math.max(EXPR.velMin,mean>0?exprKnee(k):1)))}}}
/* 強弱拍：四拍「強弱次強弱」、三拍「強弱弱」、兩拍「強弱」；六、九、十二拍三個一組，每組第一拍是次強（全小節第一拍是強）。
   回傳某一拍位置的等級：2 強、1 次強、0 弱（不在拍點上的音也算弱）。小節線的算法與五線譜相同（含弱起；時間同樣先對齊到 1/12 拍）。 */
export function beatLevels(m){const q=v=>Math.round(v*12)/12;
 const meters=(m.meterMap&&m.meterMap.length?m.meterMap:[{b:0,top:m.tsTop||m.beats||4,unit:m.beatUnit||4}]).map(x=>({b:x.b,top:x.top,unit:x.unit,len:x.top*4/x.unit})).sort((a,b)=>a.b-b.b);
 let off=0;const bars=Array.isArray(m.bars)&&m.bars.length?m.bars.slice().sort((a,b)=>a-b):null;
 if(!bars&&meters.length===1){const bpb=meters[0].len,score=o=>{let sc=0;for(const pt of m.parts)for(const n of pt.notes){const ph=(((q(n.t)-o)%bpb)+bpb)%bpb;if(ph<1e-3||bpb-ph<1e-3)sc+=n.d}return sc};
  let best=score(0)*1.2;for(let o=.25;o<bpb-1e-6;o+=.25){const sc=score(o);if(sc>best){best=sc;off=o}}}
 return t=>{t=q(t);let i=meters.length-1;while(i>0&&meters[i].b>t+1e-6)i--;const mt=meters[i];let org=i?mt.b:off;
  if(bars){org=bars[0]-mt.len;for(const b of bars){if(q(b)<=t+1e-6)org=q(b);else break}}
  const unit=4/mt.unit;let ph=(((t-org)%mt.len)+mt.len)%mt.len;if(mt.len-ph<1e-3)ph=0;
  const k=Math.round(ph/unit);if(Math.abs(ph-k*unit)>1e-3)return 0;
  if(k===0)return 2;
  return (mt.top===4&&k===2)||(mt.top%3===0&&mt.top>3&&k%3===0)?1:0}}
/* 預備拍（2026-12-23，backlog #46(b)）：從 b0 那一拍開始唱之前要敲的拍子，回傳 [{s 樂譜秒, lv 強弱（同 beatLevels）}]，由早到晚。
   敲 bars 個完整小節，b0 在小節中間（弱起、從小節中間接著播）就再加這一小節 b0 之前的拍子：四拍子第 4 拍弱起、1 小節是
   「1 2 3 4 1 2 3（唱）」。速度用 b0 那裡的，往前固定不變（漸慢不往前推）。六、九、十二拍太快時只敲大拍（COUNT.fast 秒）。
   離 b0 不到 near 個拍子的不敲：人彈的 MIDI 起音差一點點，拍子不能貼著第一個音 */
export const COUNT={fast:.3,near:.25};
export function countBeats(m,T,b0,bars,tempo=1){if(!(bars>0))return[];
 const ms=(m.meterMap&&m.meterMap.length?m.meterMap:[{b:0,top:m.tsTop||m.beats||4,unit:m.beatUnit||4}]).slice().sort((a,b)=>a.b-b.b);
 let i=ms.length-1;while(i>0&&ms[i].b>b0+.05)i--;
 const top=ms[i].top,unit=4/ms[i].unit,len=top*unit,spb=(T.toSec(b0+.01)-T.toSec(b0))*100,s0=T.toSec(b0),lv=beatLevels(m),q=Math.round(b0*12)/12;
 let bar=q;for(let k=0;k<=len*12;k++)if(lv(q-k/12)===2){bar=q-k/12;break}
 const step=top%3===0&&top>3&&unit*spb/tempo<COUNT.fast?3:1,out=[];
 for(let k=0;;k+=step){const b=bar-bars*len+k*unit;if(b>b0-COUNT.near*unit*step)break;const p=k%top;
  out.push({s:s0-(b0-b)*spb,lv:p===0?2:(top===4&&p===2)||(top%3===0&&top>3&&p%3===0)?1:0})}
 return out}
/* 給音（2026-12-23，backlog #46(c)）：從 sec（樂譜秒）開始唱之前要先聽到的音。chord 是開頭 span 拍裡聲部最齊的第一個和弦
   （弱起常常只有一兩部先進，那幾個音不成和弦），每部一個音；mine 是 mine 那幾部各自的第一個音。skip(part) 為真的聲部
   （伴奏）不算；全部都是伴奏就都算。sec 之後沒有音時回傳 null */
export function pitchNotes(ns,sec,mine=[],skip=()=>false,span=4){
 const all=ns.filter(n=>!n.drum),voc=all.filter(n=>!skip(n.part)),use=voc.length?voc:all,first=use.find(n=>n.s>=sec-1e-4);if(!first)return null;
 let chord=[];for(const o of use){if(o.s<sec-1e-4||o.t>=first.t+span)continue;const by=new Map();
  for(const n of use){if(n.s>o.s+.06)break;if(n.e>o.s+.1)by.set(n.part,n)}
  if(by.size>chord.length)chord=[...by.values()]}
 return{chord,mine:mine.map(p=>all.find(n=>n.part===p&&n.s>=sec-1e-4)).filter(Boolean)}}
/* 同一拍上所有聲部乘同一個係數（n.ac），聲部之間的比例不變；強拍是 1，其餘往下減，不會比原本大聲。
   減多少看這一拍上最長的音（beatFull 秒以上減足，短的按比例少減），同一拍上各聲部仍是同一個係數；
   「同一拍」跟 beatLevels 一樣先對齊到 1/12 拍（有些 MIDI 是人彈的，各聲部起音差幾十分之一拍） */
/* hemiola（2026-12-24，播放器優化第 6 項）：三拍子在終止前常把兩小節合成一個三大拍（強弱、次強弱、次強弱），照小節線
   給「強弱弱、強弱弱」會把重音放錯。m.hemi 是人工標出來的兩小節開頭（拍），來自 MIDI 的標記事件「hemiola」（parseMidi）；
   這兩小節改用新的強弱，只影響音量。預備拍（countBeats）照舊敲三拍 */
export function hemiLevels(m,lv){const hs=m.hemi;if(!hs||!hs.length)return lv;
 const ms=(m.meterMap&&m.meterMap.length?m.meterMap:[{b:0,top:m.tsTop||m.beats||4,unit:m.beatUnit||4}]).slice().sort((a,b)=>a.b-b.b);
 const wins=hs.map(b=>{let i=ms.length-1;while(i>0&&ms[i].b>b+1e-6)i--;return{b,u:4/ms[i].unit,on:ms[i].top===3}}).filter(w=>w.on);
 return t=>{const q=Math.round(t*12)/12,w=wins.find(w=>q>=w.b-1e-3&&q<w.b+6*w.u-1e-3);if(!w)return lv(t);
  const x=(q-w.b)/w.u,k=Math.round(x);return Math.abs(x-k)>1e-3?0:k===0?2:k%2?0:1}}
/* 歌詞的輕重音（2026-12-24，播放器優化第 7 項）：GLO-ry、re-VEAL-ed。歌詞事件標了輕重（n.st 1 重、-1 輕，見 withVowels）
   的音節，第一個音照字的重音調整。強拍上的重音節大聲 up dB；弱拍上的重音節把弱拍減掉的還回來 lift dB；強拍（含次強拍）
   上的輕音節小聲 down dB；弱拍上的輕音節不再減，免得一輕再輕。短音照 beatFull 按比例少調，跟強弱拍一樣。
   沒有標輕重的歌完全不變 */
export const WORD={on:true,up:1.2,lift:1.5,down:-1.5};
export function wordStress(notes,T){if(!WORD.on)return;
 for(const n of notes){if(!n.st||n.g==null)continue;const db=n.st>0?(n.lv===2?WORD.up:WORD.lift):n.lv?WORD.down:0;if(!db)continue;
  const sec=T.toSec(n.t+n.d)-T.toSec(n.t);n.g=Math.min(EXPR.gainMax,n.g*Math.pow(10,db*Math.min(1,sec/EXPR.beatFull)/20))}}
export function exprBeats(m,notes,T,plain){const lv=hemiLevels(m,beatLevels(m)),db=plain?[PLAIN.weak,PLAIN.mid,0]:[EXPR.beatWeak,EXPR.beatMid,0],len=new Map(),q=v=>Math.round(v*12)/12;
 for(const n of notes){const sec=T?T.toSec(n.t+n.d)-T.toSec(n.t):EXPR.beatFull,k=q(n.t);len.set(k,Math.max(len.get(k)||0,sec))}
 for(const n of notes){n.lv=lv(n.t);n.ac=Math.pow(10,db[n.lv]*Math.min(1,len.get(q(n.t))/EXPR.beatFull)/20);n.g*=n.ac}}
/* 表情控制器 CC11（2026-12-05，C04〈主雖然〉長音裡的漸強漸弱）：一個音發聲期間的音量變化。起音那一刻的 CC11 值當 1，
   之後每個新值換成倍數（MIDI 建議的 40·log10(v/127) dB 乘 db 倍：2026-12-05 使用者要效果放大一倍，C04 最大的漸強由約 3 dB 變約 6 dB），夾在 min–max；起音前、結束後的事件不算。
   回傳 [{b 拍, r 倍數}]。只讀 CC11：CC7 是整體音量，187 首都設成定值，不當表情。只用 CC11、不用力度做漸強的檔案，
   每個新音會從當下的 CC11 重新算起，所以長音之間不會累加；目前歌本裡只有 C04 用 CC11 */
export const SWELL={min:.25,max:4,tc:.04,db:2};
export function ccSwell(cc,t0,t1){if(!cc||!cc.length)return[];const f=v=>Math.pow(Math.max(1,v)/127,2*SWELL.db);let base=127;for(const e of cc){if(e.t<=t0+1e-6)base=e.v;else break}const out=[];let last=base;for(const e of cc){if(e.t<=t0+1e-6)continue;if(e.t>=t1-1e-6)break;if(e.v===last)continue;last=e.v;out.push({b:e.t,r:Math.min(SWELL.max,Math.max(SWELL.min,f(e.v)/f(base)))})}return out}
/* phrase number per part (CHOIR_CAST, 2026-12-16): a rest of PHRASE_GAP s or more, or a breath mark (n.pf), starts
   the next phrase */
export function phraseNums(ns){const last={};for(const n of [...ns].sort((a,b)=>a.s-b.s)){const L=last[n.part];n.ph=!L?0:L.ph+(n.s-L.e>=PHRASE_GAP||L.pf?1:0);if(!L||n.e>=L.e||n.ph>L.ph)last[n.part]=n}return ns}
/* fugue entries (2026-12-16): the density rule gives every singing part the same level, so in a fugue the subject coming
   in against two or three parts already singing was covered by them. A sung part (not an instrument by name) that comes
   in after a rest of `rest` beats or more (an entry, not a breath inside a line), alone (no other sung part comes in
   within `sim` beats) while another sung part is singing (a note of its own from a beat before to `busy` beats after), with a head of
   `k` notes whose intervals and rhythm match another sung part's entry (`tol` misses; an interval one or two semitones
   off in the same direction, as in a tonal answer, counts half), sings that matching run
   (at most `max` beats) `lift` dB louder wherever another sung part sounds with it; the other sung parts' notes under it (those that began at most `busy` beats
   before, and not themselves an entry) give way just enough that the sung total stays as loud as before (four parts: about 1.3 dB), never more than
   `duck` dB, the lift shrinking when even that is not enough (two parts, or a part holding an older note). Score beats; expression only (n.g), so the plain practice playback stays even */
export const SUBJECT={on:true,rest:3,sim:.5,busy:3,k:6,tol:1,max:8,lift:2.5,duck:-3};
export function subjectLift(notes,parts){if(!SUBJECT.on)return;const Q=SUBJECT,voc=parts.map(pt=>!INSTR_PART.test(pt.name||'')),by={};
 for(const n of notes)if(voc[n.part]&&n.g!=null)(by[n.part]||(by[n.part]=[])).push(n);
 const L={},E=[];for(const k of Object.keys(by)){const a=by[k].sort((x,y)=>x.t-y.t||y.p-x.p),m=[];for(const n of a)if(!m.length||n.t-m[m.length-1].t>1e-6)m.push(n);L[k]=m;
  for(let i=0;i+Q.k<m.length;i++){const n=m[i],pv=m[i-1];if(pv&&n.t-(pv.t+pv.d)<Q.rest)continue;E.push({part:+k,i,t:n.t,m})}}
 const iv=(e,j)=>e.m[e.i+j+1].p-e.m[e.i+j].p,du=(e,j)=>e.m[e.i+j+1].t-e.m[e.i+j].t,
  step=(a,b,j,sc)=>{if(j+1+a.i>=a.m.length||j+1+b.i>=b.m.length)return 9;const x=iv(a,j),y=iv(b,j),r=du(a,j)/(du(b,j)*sc);
   return(x===y?0:Math.abs(x-y)<=2&&Math.sign(x)===Math.sign(y)?.5:1)+(Math.abs(r-1)>.12?1:0)},
  run=(a,b)=>{const sc=du(a,0)/du(b,0);if(!(sc>.45&&sc<2.2))return-1;let miss=0;for(let j=0;j<Q.k;j++)miss+=step(a,b,j,sc);if(miss>Q.tol)return-1;
   let j=Q.k;while(a.i+j+1<a.m.length&&a.m[a.i+j+1].t-a.t<Q.max&&step(a,b,j,sc)<=.5)j++;return j};
 const up=new Map(),win=[];E.sort((x,y)=>x.t-y.t);
 for(const a of E){if(E.some(b=>b.part!==a.part&&Math.abs(b.t-a.t)<Q.sim))continue;
  if(!Object.keys(L).some(k=>+k!==a.part&&L[k].some(n=>n.t<a.t+Q.busy&&n.t+n.d>a.t-1)))continue;
  let len=-1;for(const b of E)if(b.part!==a.part)len=Math.max(len,run(a,b));if(len<0)continue;
  const sub=a.m.slice(a.i,a.i+len+1),end=Math.min(a.t+Q.max,sub[sub.length-1].t+sub[sub.length-1].d);
  const inW=n=>n.t>=a.t-1e-6&&n.t<end-1e-6,over=n=>n.t<end-1e-6&&n.t+n.d>a.t+1e-6,give=n=>over(n)&&n.t>=a.t-Q.busy-1e-6&&!up.has(n),
   oth=Object.keys(by).filter(k=>+k!==a.part&&by[k].some(over)),nd=oth.filter(k=>by[k].some(give)).length,free=oth.length-nd,N=1+oth.length,
   L2=Math.pow(10,Q.lift/10),D2=nd?Math.max(Math.pow(10,Q.duck/10),(N-free-L2)/nd):1,lift=Math.sqrt(Math.min(L2,N-free-nd*D2));
  if(lift<1.05)continue;
  for(const n of by[a.part])if(inW(n)&&!up.has(n)&&oth.some(k=>by[k].some(x=>x.t<n.t+n.d-1e-6&&x.t+x.d>n.t+1e-6)))up.set(n,lift);win.push({part:a.part,t:a.t,end,lift,duck:Math.sqrt(D2),give})}
 for(const[n,l]of up){n.g*=l;n.sj=1}
 for(const w of win)for(const k of Object.keys(by))if(+k!==w.part)for(const n of by[k])if(!n.sj&&w.give(n)){n.g*=w.duck;n.sj=-1}
 return win}
/* leaning on a dissonance (2026-12-16): a held sung note that clashes with the harmony (a second, a seventh, or a fourth
   above the lowest sounding note) and then steps to a note that fits was sung as loud as its resolution, so a 4-3 or
   7-6 suspension or an appoggiatura passed without the small push singers give it. A sung note of `minD` beats or more
   whose next note follows straight on, a step away (down one or two semitones, or up one) and consonant, leans `up` dB
   when it clashes from its own start on a beat (an appoggiatura, or a suspension sung again), the clash held by a note
   of another part until the resolution; the resolution is sung `down` dB softer. A note that only starts to clash
   later (a tied-over suspension: another part moves on a beat at least `prep` beats in) grows by `up` dB at that beat
   (n.lean, played as a gain inside the note on sustaining sounds). Only notes of `part` beats or more count as the
   harmony, so a passing quaver does not make a clash. Score beats; expression only (n.g) */
export const LEAN={on:true,minD:1,part:.5,prep:.5,up:1.5,down:-1.5,tc:.1};
export function harmonyLean(notes,parts){if(!LEAN.on)return[];const Q=LEAN,voc=parts.map(pt=>!INSTR_PART.test(pt.name||'')),D=new Set([1,2,10,11]),
  S=notes.filter(n=>n.d>=Q.part-1e-6),onBeat=t=>Math.abs(t-Math.round(t))<1e-3,
  bad=(p,t,k)=>{const s=S.filter(x=>x.part!==k&&x.t<=t+1e-6&&x.t+x.d>t+1e-6);if(!s.length)return[];let lo=Infinity;for(const x of s)lo=Math.min(lo,x.p);
   return s.filter(x=>D.has(Math.abs(p-x.p)%12)||(p>lo&&(p-lo)%12===5&&x.p===lo))},
  up=Math.pow(10,Q.up/20),dn=Math.pow(10,Q.down/20),by={},hit=[];
 for(const n of notes)if(voc[n.part]&&n.g!=null)(by[n.part]||(by[n.part]=[])).push(n);
 for(const key of Object.keys(by)){const k=+key,a=by[key].sort((x,y)=>x.t-y.t||y.p-x.p),m=[];for(const n of a)if(!m.length||n.t-m[m.length-1].t>1e-6)m.push(n);
  for(let i=0;i+1<m.length;i++){const n=m[i],nx=m[i+1],st=nx.p-n.p,held=b=>b.some(x=>x.t+x.d>nx.t+1e-3);
   if(n.d<Q.minD-1e-6||Math.abs(n.t+n.d-nx.t)>.05||!(st===-2||st===-1||st===1)||bad(nx.p,nx.t+1e-3,k).length)continue;
   if(onBeat(n.t)&&held(bad(n.p,n.t+1e-3,k))){hit.push([n,nx,null]);continue}
   if(st>0)continue;
   const os=[...new Set(S.filter(x=>x.part!==k&&x.t>=n.t+Q.prep-1e-6&&x.t<n.t+n.d-1e-6&&onBeat(x.t)).map(x=>x.t))].sort((x,y)=>x-y);
   for(const o of os)if(held(bad(n.p,o+1e-3,k))){hit.push([n,nx,o]);break}}}
 for(const[n,nx,o]of hit){if(o==null)n.g*=up;else n.lean={b:o,r:up};nx.g*=dn;n.hl=1;nx.hl=-1}
 return hit}
/* phrase shape (2026-12-16): inside a phrase every note kept the level the score and the beat gave it, where singers
   grow towards the high point of a line and ease off after it. In each sung phrase (phraseNums: per part, broken by a
   rest or a breath) of `minN` notes or more, `minS`–`maxS` s long and spanning `range` semitones or more, the highest
   note (the longest of them if it comes more than once) is the high point: the level rises evenly from the start of the
   phrase to it and falls evenly to the end, `db` dB from the edges to the top, then the whole phrase is shifted so it
   carries the same energy as before (so the start and end sit a little under, the top a little over, n.ar in dB).
   Seconds; expression only (n.g) */
export const ARCH={on:true,minN:4,minS:2,maxS:12,range:3,db:2.5,cut:1.5,cutB:1};
/* a phrase longer than maxS (a hymn whose MIDI has no rest between lines, so the whole verse reads as one phrase) is cut
   after each held note (at least `cut` times the phrase's middle note length and `cutB` beats, the next note starting
   only when it ends): the end of a line. Pieces shorter than minS s or minN notes join the piece before them */
export function lineCuts(a,se){const Q=ARCH;if(a.length<2*Q.minN)return[a];const ds=a.map(n=>n.d).sort((x,y)=>x-y),
  md=ds[ds.length>>1],lim=Math.max(Q.cut*md,Q.cutB),out=[];let cur=[];
 a.forEach((n,i)=>{cur.push(n);const nx=a[i+1];if(nx&&n.d>=lim-1e-6&&nx.t>=n.t+n.d-1e-6){out.push(cur);cur=[]}});if(cur.length)out.push(cur);
 const span=p=>se(p[p.length-1])[1]-se(p[0])[0],small=p=>p.length<Q.minN||span(p)<Q.minS,m=[];
 for(const p of out){if(m.length&&(small(p)||small(m[m.length-1])))m[m.length-1].push(...p);else m.push(p)}return m}
export function lyricLines(ns){const out=[];let cur=[];const a=[...ns].sort((x,y)=>x.s-y.s);
 a.forEach((n,i)=>{cur.push(n);const nx=a[i+1];if(n.le&&nx&&nx.s>n.s+1e-6){out.push(cur);cur=[]}});if(cur.length)out.push(cur);return out}
export function archLines(ns){return lineCuts([...ns].sort((x,y)=>x.s-y.s),n=>[n.s,n.e])}
/* breaths between lines (2026-12-16, Vincent: 詩歌本換氣): a hymn MIDI has no rest and no lyric events between its lines, so
   a sung part only took the short EXPR breath and never ended a phrase. In a sung part with no lyric marks, a run longer
   than ARCH.maxS s (notes closer than PHRASE_GAP s) is cut into lines as phraseArch does (lineCuts); the held note
   that ends each line, and the notes of its chord, take a comma breath (PHRASE.comma beats before the next line, at most
   PHRASE.cap of the note) and the phrase-end fade, and phraseNums starts the next phrase there. Expression only.
   Every `every`-th line end only (2026-12-16, Vincent: 樂句若無指定兩句換氣一次): the choir sings two lines on one breath,
   counted from the start of each run (a real rest starts the count again) */
/* where the lyrics are timed to the tune, their own line ends are used instead of guessing from held notes (2026-12-22,
   Vincent: 383 樂句分段; n.le on the last note of a lyric line, set by applySung): the guess breathed in the middle of
   「主關心｜而且瞭解」 and ran through 「力量殆盡，」. The choir breathes at each line end, except that a short line runs on when
   the next one ends within `one` s of the last breath, and the parts take the breath together; phraseArch shapes each lyric line on its own. */
export const LINE={near:.3,every:2,group:1,maxS:14,one:10};
export function lineBreaths(notes,parts,T){const voc=parts.map(pt=>!INSTR_PART.test(pt.name||'')),by={},cuts=[],lyr=[],
  se=n=>[T.toSec(n.t),T.toSec(n.t+(n.len??n.d))];
 for(const n of notes)if(voc[n.part])(by[n.part]||(by[n.part]=[])).push(n);
 for(const k of Object.keys(by)){const a=by[k].sort((x,y)=>x.t-y.t||y.p-x.p);if(a.some(n=>n.lb!=null||n.pf))continue;
  if(a.some(n=>n.le)){const ends=a.filter(n=>n.le);let t0=null;
   a.forEach(n=>{if(t0==null)t0=se(n)[0];const nx=a.find(x=>x.t>n.t+1e-6);if(!nx)return;
    if(se(nx)[0]-se(n)[1]>=PHRASE_GAP){t0=null;return}
    if(!n.le)return;const z=ends.find(x=>x.t>n.t+1e-6)||a[a.length-1],c={a,n,nt:nx.t,on:se(z)[1]-t0>LINE.one};lyr.push(c);if(c.on)t0=null});continue}
  const runs=[];let cur=[],end=-Infinity;
  a.forEach((n,i)=>{cur.push(n);end=Math.max(end,se(n)[1]);const nx=a[i+1];if(!nx||se(nx)[0]-end>=PHRASE_GAP){runs.push([cur,end]);cur=[];end=-Infinity}});
  for(const[r,e0]of runs){if(e0-se(r[0])[0]<=ARCH.maxS)continue;const ps=lineCuts(r,se);
   for(let i=0;i+1<ps.length;i++){const p=ps[i],l=p[p.length-1];cuts.push({part:+k,p,t0:l.t,x:l.t+l.d,nt:ps[i+1][0].t,r0:r[0].t})}}}
 /* lyric line ends: when one part breathes, the parts ending the same line there breathe with it */
 for(const c of lyr)if(lyr.some(x=>x.on&&Math.abs(x.nt-c.nt)<LINE.near)){const e=c.nt-PHRASE.comma;
  for(const n of c.a)if(Math.abs(n.t-c.n.t)<1e-6){n.pf=1;if(n.t+(n.len??n.d)>e)n.len=Math.max(n.d*(1-PHRASE.cap),e-n.t)}}
 /* the choir breathes together: a line end is kept where at least half of the sung parts singing across it end a line
    within `near` beats too (a part holding on while the tune breathes does not breathe alone) */
 const sing=(k,x)=>by[k].some(n=>n.t<x-1e-6&&n.t+n.d>x-1e-6||Math.abs(n.t+n.d-x)<LINE.near),
  ends=k=>cuts.filter(c=>c.part===+k).map(c=>c.x);
 for(const c of cuts){const act=Object.keys(by).filter(k=>sing(k,c.x)),agr=act.filter(k=>ends(k).some(x=>Math.abs(x-c.x)<LINE.near));
  if(agr.length*2>=act.length)c.ok=1}
 /* one breath every LINE.every lines: the kept line ends, grouped across parts (within `near` beats), are counted in time
    order (line ends of different parts up to LINE.group beats apart count as one); the count starts again after a rest
    (a group whose run begins after the previous group). A part that has sung LINE.maxS s since its own last breath or rest
    breathes at its next line end anyway (it may miss the groups it holds across, or the count may fall on them) */
 const keep=cuts.filter(c=>c.ok).sort((a,b)=>a.x-b.x),grp=[];
 for(const c of keep){const g=grp[grp.length-1];if(g&&c.x-g.x<=LINE.group+1e-6)g.cs.push(c);else grp.push({x:c.x,r0:c.r0,cs:[c]})}
 let i=0,prev=null;const last={},run={};
 for(const g of grp){g.r0=Math.max(...g.cs.map(c=>c.r0));if(prev&&g.r0>prev.x+1e-6)i=0;prev=g;const on=!(++i%LINE.every);
  for(const c of g.cs){if(run[c.part]!==c.r0){run[c.part]=c.r0;last[c.part]=T.toSec(c.r0)}const xs=T.toSec(c.x);
   if(!on&&xs-last[c.part]<LINE.maxS)continue;last[c.part]=xs;const e=c.nt-PHRASE.comma;
   for(const n of c.p)if(Math.abs(n.t-c.t0)<1e-6){n.pf=1;if(n.t+(n.len??n.d)>e)n.len=Math.max(n.d*(1-PHRASE.cap),e-n.t)}}}}
export function phraseArch(notes,parts){if(!ARCH.on)return;const Q=ARCH,voc=parts.map(pt=>!INSTR_PART.test(pt.name||'')),by=new Map();
 for(const n of notes)if(voc[n.part]&&n.g!=null){const k=n.part+':'+(n.ph||0);if(!by.has(k))by.set(k,[]);by.get(k).push(n)}
 const groups=[];for(const ns of by.values()){const sp=Math.max(...ns.map(n=>n.e))-Math.min(...ns.map(n=>n.s));if(ns.some(n=>n.le))groups.push(...lyricLines(ns));else if(sp>Q.maxS)groups.push(...archLines(ns));else groups.push(ns)}
 for(const ns of groups){if(ns.length<Q.minN)continue;let s0=Infinity,e0=-Infinity,hi=-Infinity,lo=Infinity,pk=null;
  for(const n of ns){s0=Math.min(s0,n.s);e0=Math.max(e0,n.e);hi=Math.max(hi,n.p);lo=Math.min(lo,n.p)}
  if(e0-s0<Q.minS||e0-s0>Q.maxS||hi-lo<Q.range)continue;
  for(const n of ns)if(n.p===hi&&(!pk||n.e-n.s>pk.e-pk.s+1e-6))pk=n;
  const tp=pk.s,x=t=>t<=tp?(tp-s0>1e-6?(t-s0)/(tp-s0):1):(e0-tp>1e-6?(e0-t)/(e0-tp):1),
   db=ns.map(n=>Q.db*Math.max(0,Math.min(1,n===pk?1:x((n.s+n.e)/2)))),w=ns.map(n=>n.g*n.g*Math.max(1e-3,n.e-n.s)),
   W=w.reduce((a,v)=>a+v,0),off=-10*Math.log10(ns.reduce((a,n,i)=>a+w[i]*Math.pow(10,db[i]/10),0)/W);
  ns.forEach((n,i)=>{n.ar=db[i]+off;n.g*=Math.pow(10,n.ar/20)})}}
/* single-note jumps in hymns (2026-12-16, Vincent:「506 男生會有幾個音突然大聲」→「不只男聲聲部，有不同的母音音量會明顯不同」):
   hymn MIDI files write a few notes a little harder (506: tenor and soprano 78 against 73 on the downbeat every two bars),
   and with the strong-beat lift and velPow such a note came out 3-6 dB above the notes on either side (62 of the 214
   hymns had notes 3 dB or more over their neighbours, 506 had 44). It also crossed the choir's forte line (.84) alone,
   so that one note was sung from the f recording, brighter and with another vowel colour than the notes around it, and
   the next note went back to mf: in 208 of the 214 hymns some sung note did that. Now, in songs without lyric marks (the
   hymns; Messiah's interpreted accents stay as written), a sung note is at most `cap` dB above its neighbours in the
   same part (the geometric mean of the notes just before and after it; a neighbour more than `gap` s away is left out,
   so the first note of a louder line keeps its level), and its timbre (f cross-fade, vowel forte shelf, soft shelf)
   follows the passage, the geometric mean of the note and its neighbours, never brighter than the note itself (n.gl).
   A loud passage still sings from the f recordings, and a crescendo still grows, because its neighbours grow with it.
   n.hc is the factor a capped note's gain was scaled by (<1), as n.ar is for the phrase arch */
/* a line comes to rest on its last held note (2026-12-22, Vincent: 367 bar 8 and 338 bar 4, the soprano "突然太強"): the
   downbeat lift, and the phrase arch when the short piece after the line was joined to it, made that note the loudest
   of its line. A sung note held at least `held` times as long as each of the `n` notes before it, and lower than the
   highest of them (a line may still end on its high point), is no louder than their mean, lowered by at most `max` dB. Only
   in songs with no written dynamics (plainDyn): there a loud arrival is an accident of the meter, elsewhere it is the
   composer's. Runs before hymnAccents, which then takes the note's timbre from the new level */
export const REST={on:true,held:1.5,n:3,minS:1.2,max:2};
export function lineRests(ns,parts){if(!REST.on||ns.some(n=>n.lb!=null))return;const by={},g=n=>n.g??velGain(n.v);
 for(const n of ns)if(!INSTR_PART.test(parts[n.part].name||''))(by[n.part]=by[n.part]||[]).push(n);
 for(const a of Object.values(by)){a.sort((x,y)=>x.s-y.s);const g0=a.map(g);
  a.forEach((n,i)=>{const len=n.e-n.s;if(i<REST.n||len<REST.minS)return;const pv=[];
   for(let j=i-1;j>=0&&pv.length<REST.n;j--){if((pv.length?a[pv[pv.length-1]].s:n.s)-a[j].e>ACCENT.gap)break;pv.push(j)}
   if(pv.length<REST.n||pv.some(j=>(a[j].e-a[j].s)*REST.held>len)||n.p>=Math.max(...pv.map(j=>a[j].p)))return;
   const top=Math.pow(pv.reduce((q,j)=>q*g0[j],1),1/pv.length);if(g0[i]>top)n.g=Math.max(top,g0[i]*Math.pow(10,-REST.max/20))})}}
export const ACCENT={on:true,cap:2,gap:1};
export function hymnAccents(ns,parts){if(!ACCENT.on||ns.some(n=>n.lb!=null))return;
 const by={},g=n=>n.g??velGain(n.v);for(const n of ns){if(INSTR_PART.test(parts[n.part].name||''))continue;(by[n.part]=by[n.part]||[]).push(n)}
 const gm=a=>Math.pow(a.reduce((x,y)=>x*y,1),1/a.length);
 for(const a of Object.values(by)){a.sort((x,y)=>x.s-y.s);
  const near=i=>[a[i-1]&&a[i].s-a[i-1].e<=ACCENT.gap?i-1:-1,a[i+1]&&a[i+1].s-a[i].e<=ACCENT.gap?i+1:-1].filter(j=>j>=0);
  const g0=a.map(g),lim=Math.pow(10,ACCENT.cap/20);
  a.forEach((n,i)=>{const nb=near(i);if(nb.length){const top=gm(nb.map(j=>g0[j]))*lim;if(g0[i]>top){n.g=top;n.hc=top/g0[i]}}});
  const g1=a.map(g);
  a.forEach((n,i)=>{const nb=near(i);if(nb.length){const lv=gm([g1[i],...nb.map(j=>g1[j])]);if(lv<g1[i]-1e-6)n.gl=lv}})}}
/* 打擊樂（本機 MIDI 的第 10 聲道）不進表情：不算旋律、和聲、樂句、呼吸，照檔案的時間與力度打（2026-12-17） */
function drumNotes(m,out,T,dur){let any=false;m.parts.forEach((pt,pi)=>{if(!pt.drum)return;for(const n of pt.notes){const s=T.toSec(n.t),e=T.toSec(n.t+n.d);
  out.push({t:n.t,d:n.d,p:n.p,v:n.v??.8,part:pi,s,e,drum:1});dur=Math.max(dur,e);any=true}});if(any)out.sort((a,b)=>a.s-b.s);return dur}
export function flatten(m,expr,bassUnder){
 const out=[];
 m.parts.forEach((pt,pi)=>{if(pt.drum)return;let prev=null;for(const n of pt.notes){
  if(prev&&prev.tie&&prev.p===n.p&&Math.abs(prev.t+prev.d-n.t)<1e-6){if(n.le)prev.le=1;prev.d+=n.d;prev.tie=n.tie;if(n.v2)prev.v2=n.v2;continue}
  prev={t:n.t,d:n.d,p:n.p,v:n.v??.8,tie:n.tie,part:pi,...(n.vw?{vw:n.vw}:{}),...(n.v2?{v2:n.v2}:{}),...(n.lb!=null?{lb:n.lb}:{}),...(n.st?{st:n.st}:{}),...(n.cs?{cs:n.cs}:{}),...(n.sy?{sy:1}:{}),...(n.le?{le:1}:{})};out.push(prev)}});
 let endB=0,lastB=0;for(const n of out){endB=Math.max(endB,n.t+n.d);lastB=Math.max(lastB,n.t)}
 const T=makeTime(m,expr?exprTempo(m,endB,lastB):null);let plain=false;if(expr){plain=plainDyn(m);exprShape(out,m.parts.length,plain);exprBeats(m,out,T,plain);wordStress(out,T);harmonyLean(out,m.parts);lineBreaths(out,m.parts,T)}
 let dur=0;for(const n of out){n.s=T.toSec(n.t);n.e=T.toSec(n.t+(n.len??n.d));dur=Math.max(dur,T.toSec(n.t+n.d));
  if(n.lean)n.lean={s:T.toSec(n.lean.b)-n.s,r:n.lean.r};
  const cc=m.parts[n.part].cc11,sw=cc?ccSwell(cc,n.t,n.t+(n.len??n.d)):[];if(sw.length)n.sw=sw.map(x=>({s:T.toSec(x.b)-n.s,r:x.r}));
  /* end of a phrase: the long last note dies away over its second half (see PHRASE) */
  else if(n.pf&&n.e-n.s>=PHRASE.fadeMin){const len=n.e-n.s,r=n.pf>1?PHRASE.fadeStop:PHRASE.fade;n.sw=[1,2,3,4].map(i=>({s:len*(.4+.13*i),r:1-(1-r)*i/4}))}}
 if(expr)subjectLift(out,m.parts);phraseNums(out);out.sort((a,b)=>a.s-b.s);if(bassUnder)bassUnder(out,m.parts);if(expr)phraseArch(out,m.parts);if(plain)lineRests(out,m.parts);if(expr)hymnAccents(out,m.parts);dur=drumNotes(m,out,T,dur);return{notes:out,dur,T,vowels:[...new Set(out.flatMap(n=>[n.vw,...(n.v2||[])]).filter(v=>v&&v!=='ah'))]};
}
