#!/usr/bin/env python3
"""從 Bible Study Generator 的和聲詩歌本複製播放引擎，套上獨立版需要的少數修改。

播放引擎（hymnal.js：取樣、ADSR、連奏、踏板、殘響、表情、五線譜、分部練唱）原封不動沿用；
表情與時間軸（expression.js，2026-12-19 和聲詩歌本自 hymnal.js 拆出）一起複製，打擊樂不進表情的修改套在那支。
這裡只改：樂器選單只留獨立版附的音色、殘響檔的路徑、App 名稱、版權說明、回饋說明、開啟本機樂譜檔、
本機 MIDI 照檔案裡的 GM 樂器與第 10 聲道打擊樂播放、軌名寫人聲的軌用詩班。
每一處修改都必須剛好找到一次，找不到就停下來（上游改版時才知道要重新對）。
上游正在改的地方可以把前後兩種寫法都列出來（RENAMED），一樣要剛好找到其中一種、一次。

用法：python3 vendor_hymnal.py <bible-study-generator 資料夾> <site 資料夾>
"""
import shutil, sys
from pathlib import Path

from stamp_version import stamp

APP = "合唱分部練唱"

PATCHES = [
    # 樂器選單：只列 window.HYMNAL_INSTS 裡的（獨立版附的音色）
    ("['musicbox','八音盒']];",
     "['musicbox','八音盒']].filter(x=>!window.HYMNAL_INSTS||window.HYMNAL_INSTS.includes(x[0]));"),
    ("INST_COMMON=['piano_lite','piano','choir','organ','strings'],",
     "INST_COMMON=['piano_lite','piano','choir','organ','strings','brass'].filter(k=>INSTS.some(x=>x[0]===k)),"),
    # 殘響檔與頁面放在一起（GitHub Pages 的網址不在網站根目錄）
    ("roomUrl=k=>'/static/hymnal/'+ROOMS[k].file+ASSET_V", "roomUrl=k=>(window.HYMNAL_BASE||'')+ROOMS[k].file+ASSET_V"),
    # 版權說明：曲目來源由 boot.js 的設定提供
    ("${CATALOG?'曲目、歌詞、MIDI 與歌譜連結取自原「天國之歌」App 的資料，僅供教會內部使用。':'內建詩歌皆為公共領域作品。'}",
     "${window.HYMNAL_CREDIT_SHORT||''}"),
    ("${CATALOG?'曲目、歌詞、MIDI 與歌譜取自原「天國之歌」App 的資料，版權屬原作者與出版者，僅供教會內部使用，請勿公開散布。':'內建的〈讚美三一頌〉與〈奇異恩典〉詞曲皆屬公共領域，和聲由本程式編寫。'}經文取自《和合本》。",
     "${window.HYMNAL_CREDIT||''}經文取自《和合本》。"),
    ('<div class="sub">給詩班與小組的電子歌本：看歌詞、看譜、分部練唱、排歌單。</div>',
     '<div class="sub">${window.HYMNAL_ABOUT||\'\'}</div>'),
    # 詮釋（2026-12-16）：獨立版的詮釋是另一份 MIDI，選單在畫面上方（boot.js），同時換表情參數；
    # 練唱設定裡詩歌本自己的「詮釋」選單拿掉，免得兩個選單各說各的
    ("""  <label class="qgrp" for="qinterp">詮釋<select id="qinterp">${INTERPS.map(x=>`<option value="${x.id}"${x.id===interpOf(st.interp).id?' selected':''}>${x.label}</option>`).join('')}</select></label>\n""",
     ""),
    # 聲音設定的摘要（2026-12-17）：照 MIDI 檔裡的樂器播時寫「照檔案裡的樂器」，不寫「音色」選單上的鋼琴（輕量版）
    ("<span class=\"muted small\" id=\"soundSum\">音色：${esc(instLabel(st.inst))}</span>",
     "<span class=\"muted small\" id=\"soundSum\">音色：${esc(gmUses(s)?'照檔案裡的樂器':instLabel(st.inst))}</span>"),
    # 開啟本機樂譜檔（2026-12-17，Vincent「做開檔功能」）：boot.js＋local-score.js 把使用者電腦上的 MusicXML／MIDI 轉成 MIDI，
    # 交給 HymnalPlayer.openLocal。這首歌只在這次瀏覽的記憶體（LOCAL）：不進 userSongs，歌單與歌詞修改存檔、備份時拿掉，
    # 重新整理後 history 裡指向它的頁面略過
    ("const allSongs=()=>[...BASE,...S.userSongs];",
     "const LOCAL=[],isLocal=id=>/^local-/.test(String(id)),\n"
     " keepLocal={pl:()=>S.playlists.map(p=>({...p,songs:p.songs.filter(x=>typeof x!=='string'||!isLocal(x))})),ed:()=>Object.fromEntries(Object.entries(S.edits).filter(([k])=>!isLocal(k)))};\n"
     "const allSongs=()=>[...BASE,...S.userSongs,...LOCAL];\n"
     "function openLocal(o){const file=String(o&&o.file||'').slice(0,200),\n"
     " s={id:'local-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),no:'',title:{eng:String(o.title||file||'本機樂譜').slice(0,200)},lyrics:{},videos:[],sheets:[],\n"
     "  midi:o.midi,meter:o.meter||'',key:o.key||'',credit:'本機檔案 '+file+'；只在這次開啟，沒有上傳也沒有存起來',words:'',music:'',builtin:true,local:true,file,gm:!!o.gm};\n"
     " if(!getScore(s))throw new Error(s.midiError||'這個檔案裡沒有可以播放的音符');\n"
     " const i=LOCAL.findIndex(x=>x.file===file);if(i>=0){if(P.song===LOCAL[i])P.stop();LOCAL.splice(i,1)}\n"
     " LOCAL.push(s);S.tab='songs';S.stack=[{name:'songs'},{name:'song',id:s.id}];S.songTab='score';S.editingLyric=false;pushNav();render(true);\n"
     " return getScore(s).parts.map(p=>p.name)}"),
    ("const save={pl:()=>stored(DB.set('playlists',S.playlists)),ed:()=>stored(DB.set('edits',S.edits)),",
     "const save={pl:()=>stored(DB.set('playlists',keepLocal.pl())),ed:()=>stored(DB.set('edits',keepLocal.ed())),"),
    ("playlists:S.playlists,edits:S.edits,userSongs", "playlists:keepLocal.pl(),edits:keepLocal.ed(),userSongs"),
    ("S.stack=hs.hy.map(x=>({...x}));", "S.stack=hs.hy.map(x=>({...x})).filter(x=>x.name!=='song'||getSong(x.id));"),
    ('<button class="btn" data-act="newsong">${IC.plus}新增詩歌</button>',
     '${window.HymnalLocal?`<button class="btn" data-act="openlocal" title="開啟電腦或手機上的 MusicXML、MIDI 樂譜（只在這台裝置讀，不上傳）"><svg class="i" viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>開啟樂譜檔</button>`:\'\'}'
     '<button class="btn" data-act="newsong">${IC.plus}新增詩歌</button>'),
    ("case 'addto':pickPlaylist(b.dataset.id);break;",
     "case 'openlocal':window.HymnalLocal&&window.HymnalLocal.pick();break;\n case 'addto':pickPlaylist(b.dataset.id);break;"),
    ("swapMidi:map=>P.swapMidi(map||{})};", "swapMidi:map=>P.swapMidi(map||{}),openLocal:o=>openLocal(o),toast:m=>toast(m)};"),
    # 本機檔案（和沒編號的自訂詩歌）沒有編號：播放器標題上不要只剩「No.」
    ('<span class="row-num">No. ${esc(s.no||\'\')}</span>',
     '${s.no?`<span class="row-num">No. ${esc(s.no)}</span>`:\'\'}'),
    # 本機 MIDI 的樂器（2026-12-17，Vincent「請協助製作」）：開本機 MIDI 時讀 program change 照 GM 編號選音色（沒有取樣先找同家族，
    # 再退回鋼琴），第 10 聲道照音高打鼓組（沒有取樣的音高不出聲），定音鼓（47）有自己的取樣。只有 boot.js 標了 gm 的本機 MIDI
    # 才這樣讀；詩歌本、彌賽亞的 MIDI 和 MusicXML 轉出的 MIDI 照舊。樂器名稱、GM 對照表、選單的「照檔案裡的樂器」
    ("instLabel=v=>{const e=ensOf(v);return e?e.label:(INSTS.find(x=>x[0]===v)||INSTS.find(x=>x[0]==='piano_lite'))[1]};",
     'instLabel=v=>{const e=ensOf(v);return e?e.label:GM_LABEL[v]||(INSTS.find(x=>x[0]===v)||INSTS.find(x=>x[0]===\'piano_lite\'))[1]};\n/* 本機 MIDI 的樂器（2026-12-17，Vincent「請協助製作」）：開本機 MIDI 檔時照每個聲道的 program change（GM 編號 0–127）\n   選音色：有這個樂器的取樣就用它，沒有就用同一家族（GM 每 8 號一族）有的，再沒有就鋼琴。鋼琴用完整的鋼琴（piano），不用輕量版（2026-12-17，Vincent：「鋼琴音色直接用鋼琴 不要用輕量版」）。人聲（52–54）照「音色」選單，\n   和以前一樣。撥弦（45 撥奏、46 豎琴）不拿拉奏的弦樂代替，用鋼琴。第 10 聲道是打擊樂：照音高打鼓組的取樣（DRUM_KIT，\n   GM 打擊樂的音高；35 大鼓 2、40 小鼓 2、57 銅鈸 2 借相近的那一個），沒有取樣的音高不出聲 */\nconst GM_LABEL={contrabass:\'低音提琴\',timpani:\'定音鼓\',drums:\'鼓組\'},\n GM_EXACT={19:\'organ\',20:\'organ_soft\',40:\'violin\',41:\'viola\',42:\'cello\',43:\'contrabass\',47:\'timpani\',56:\'trumpet\',57:\'trombone\',58:\'tuba\',59:\'trumpet\',60:\'horn\',68:\'oboe\',69:\'oboe\',70:\'bassoon\',71:\'clarinet\',73:\'flute\'},\n GM_FAMILY=[\'piano\',\'\',\'organ\',\'\',\'\',\'strings\',\'strings\',\'brass\',\'clarinet\',\'flute\'],GM_PLUCK=new Set([45,46]),GM_VOICE=new Set([52,53,54]),\n gmHas=k=>!!(SAMPLE_SETS[baseOf(k)]||[]).length,\n gmInst=pg=>{if(pg==null||GM_VOICE.has(pg))return\'\';for(const k of [GM_EXACT[pg],GM_PLUCK.has(pg)?\'\':GM_FAMILY[pg>>3]])if(k&&gmHas(k))return k;return\'piano\'},\n /* 檔案裡有打擊樂，或有鋼琴（0）以外、不是人聲的樂器，才照檔案的樂器；全部是鋼琴或沒寫的檔案照「音色」選單，和以前一樣 */\n gmFile=s=>{const sc=s&&s.gm&&getScore(s);if(!sc)return false;if(sc.gmAny==null)sc.gmAny=sc.parts.some(p=>p.drum||p.gm>0&&!!gmInst(p.gm));return sc.gmAny},\n /* 「音色」選單選了別的樂器，這首就改照選單（s.gmUse=false）；選回「照檔案裡的樂器」再照檔案。打擊樂一直是鼓組 */\n gmUses=s=>gmFile(s)&&s.gmUse!==false,\n gmOpt=s=>gmFile(s)?`<optgroup label="這個 MIDI 檔"><option value="gm" ${gmUses(s)?\'selected\':\'\'}>照檔案裡的樂器</option></optgroup>`:\'\',\n DRUM_KIT={35:36,36:36,38:38,40:38,49:49,57:49,54:54,80:80,81:81};'),
    ('instOptions=sel=>instGroups(sel,`<optgroup label="合奏組合">${Object.entries(ENSEMBLES).map(([k,e])=>instOpt(ENS+k,e.label,sel)).join(\'\')}</optgroup>`),',
     'instOptions=(sel0,s)=>{const sel=gmUses(s)?\'gm\':sel0;return gmOpt(s)+instGroups(sel,`<optgroup label="合奏組合">${Object.entries(ENSEMBLES).map(([k,e])=>instOpt(ENS+k,e.label,sel)).join(\'\')}</optgroup>`)},'),
    ('<select id="qinst">${instOptions(st.inst)}',
     '<select id="qinst">${instOptions(st.inst,s)}'),
    ('<select id="ginst">${instOptions(st.inst)}',
     '<select id="ginst">${instOptions(st.inst,P.song)}'),
    ("$('#ginst').addEventListener('change',e=>setAllInst(e.target.value));",
     "$('#ginst').addEventListener('change',e=>setAllInst(e.target.value,P.song));"),
    ("if(e.target.id==='qinst'){setAllInst(e.target.value);return}",
     "if(e.target.id==='qinst'){setAllInst(e.target.value,(v=>v.name==='song'?getSong(v.id):null)(view()));return}"),
    ('function setAllInst(v){S.settings.inst=v;',
     "function setAllInst(v,s){if(s&&s.gm){s.gmUse=v==='gm';if(v==='gm'){P.ensCache=null;UI.instChanged();refreshQuick();UI.fillFull();return}}S.settings.inst=v;"),
    ("function quickText(s){const st=S.settings,inst=instLabel(st.inst).split(' ')[0];",
     "function quickText(s){const st=S.settings,inst=gmUses(s)?'檔案的樂器':instLabel(st.inst).split(' ')[0];"),
    ('prepareScore(parseMidi(b64buf(s.midi)))',
     'prepareScore(parseMidi(b64buf(s.midi),s.gm))'),
    ('function parseMidi(buf){',
     'function parseMidi(buf,gm){'),
    ('p=8+hl;const tracks=[],tempos=[],tsl=[],ksl=[];',
     'p=8+hl;const tracks=[],tempos=[],tsl=[],ksl=[],pcs=[];'),
    ('if(hi===0xC0||hi===0xD0)p++;',
     'if(hi===0xC0||hi===0xD0){if(hi===0xC0&&gm)pcs.push({tick,ch,pg:u8[p]&127});p++}'),
    (" tracks.forEach(tr=>{const by={};tr.notes.forEach(n=>{if(n.ch!==9)(by[n.ch]=by[n.ch]||[]).push(n)});const chs=Object.keys(by);\n  chs.forEach(c=>parts.push({name:tr.name?(chs.length>1?tr.name+' '+(+c+1):tr.name):'',\n   notes:withVowels(by[c].sort(",
     " pcs.sort((a,b)=>a.tick-b.tick);const pgAt=(ch,t)=>{let v=null;for(const e of pcs){if(e.tick>t)break;if(e.ch===ch)v=e.pg}return v};\n tracks.forEach(tr=>{const by={},gp={};tr.notes.forEach(n=>{if(gm){const pg=n.ch===9?null:pgAt(n.ch,n.t0),k=n.ch+':'+(pg??'');gp[k]={ch:n.ch,pg};(by[k]=by[k]||[]).push(n)}else if(n.ch!==9)(by[n.ch]=by[n.ch]||[]).push(n)});\n  const chs=Object.keys(by),nch=gm?new Set(chs.map(k=>gp[k].ch)).size:chs.length;\n  chs.forEach(k=>{const g=gm?gp[k]:null,c=g?g.ch:+k,multi=!!g&&g.pg!=null&&chs.some(x=>x!==k&&gp[x].ch===c);parts.push({name:tr.name?(nch>1?tr.name+' '+(c+1):tr.name)+(multi?`（音色 ${g.pg+1}）`:''):'',\n   ...(g?(c===9?{drum:true}:g.pg!=null?{gm:g.pg}:{}):{}),\n   notes:withVowels(by[k].sort("),
    ('...(tr.cc[c]?{cc11:tr.cc[c].map(e=>({t:e.tick/div,v:e.v}))}:{})}))});',
     '...(tr.cc[c]?{cc11:tr.cc[c].map(e=>({t:e.tick/div,v:e.v}))}:{})})})});'),
    ("/^(instrument|track)\\s*\\d*$/i.test(pt.name))pt.name='聲部 '+(i+1)});",
     "/^(instrument|track)\\s*\\d*$/i.test(pt.name))pt.name=pt.drum?'打擊樂':'聲部 '+(i+1)});"),
    ('function prepareScore(m){const orig=m.parts.length;',
     'function prepareScore(m){const orig=m.parts.filter(p=>!p.drum).length;'),
    ('const k=orig<4?chordWidth(pt):1;',
     'const k=orig<4&&!pt.drum?chordWidth(pt):1;'),
    ('parts.push({name:splitName(pt.name,j,k),notes,split:true})',
     'parts.push({name:splitName(pt.name,j,k),notes,split:true,...(pt.gm!=null?{gm:pt.gm}:{})})'),
    ("if(parts.every(p=>GENERIC.test((p.name||'').trim())))parts=nameParts(parts);",
     "{const vo=parts.filter(p=>!p.drum);if(vo.length===parts.length?parts.every(p=>GENERIC.test((p.name||'').trim())):vo.length&&vo.every(p=>GENERIC.test((p.name||'').trim())))parts=[...nameParts(vo),...parts.filter(p=>p.drum)]}"),
    ("order=parts.map((_,i)=>i).sort((a,b)=>avg(parts[b])-avg(parts[a])),n=order.length,out=Array(n).fill('');",
     "order=parts.map((_,i)=>i).filter(i=>!parts[i].drum).sort((a,b)=>avg(parts[b])-avg(parts[a])),n=order.length,out=Array(parts.length).fill('');"),
    ('melodyOf=parts=>{if(!parts||parts.length<2)return -1;const avg=pt=>pt.notes.length?',
     'melodyOf=parts=>{if(!parts||parts.length<2)return -1;const avg=pt=>!pt.drum&&pt.notes.length?'),
    ('bassOf=parts=>{if(!parts||parts.length<2)return -1;const avg=pt=>pt.notes.length?',
     'bassOf=parts=>{if(!parts||parts.length<2)return -1;const avg=pt=>!pt.drum&&pt.notes.length?'),
    ('.filter(x=>x.pt.notes.length);\n  /* four voices',
     '.filter((x,_,a)=>x.pt.notes.length&&(!x.pt.drum||a.every(y=>y.pt.drum)));\n  /* four voices'),
    ('defaultInst(i){const g=S.settings.inst,e=ensOf(g);',
     'defaultInst(i){const gs=gmUses(this.song)&&getScore(this.song),gk=gs&&gs.parts[i]&&gmInst(gs.parts[i].gm);if(gk)return gk;const g=S.settings.inst,e=ensOf(g);'),
    ('partInst(i){return this.pinst[i]?',
     "partInst(i){const sc=this.song&&this.song.gm&&getScore(this.song);if(sc&&sc.parts[i]&&sc.parts[i].drum)return'drums';return this.pinst[i]?"),
    ('const SAMPLE_ENV={choir:{atk:.03,rel:.2},',
     'const SAMPLE_ENV={timpani:{atk:.003,rel:.5,ring:2},choir:{atk:.03,rel:.2},'),
    ('Math.max(end,when+(pedalUntil(this.fl.notes,n)-n.s)/S.settings.tempo):end;',
     'Math.max(end,when+(pedalUntil(this.fl.notes,n)-n.s)/S.settings.tempo):live&&se.ring?Math.max(end,when+se.ring):end;'),
    ('const c=this.ctx,dest=this.gains[n.part];if(!dest)return;',
     "const c=this.ctx,dest=this.gains[n.part];if(!dest)return;if(this.partInst(n.part)==='drums')return this.drumVoice(n,when,dest);"),
    (' stopVoices(){if(!this.ctx)return;',
     ' /* 打擊樂的一下（2026-12-17）：鼓組裡有這個音高（DRUM_KIT）就照原速播到取樣結束，不移調、不跟著移調，沒有就不出聲。\n    各個鼓的音量在轉檔時排好（tools/vsco_percussion_to_samples.py），這裡不再逐鍵校音量 */\n drumVoice(n,when,dest){const set=this.samples.drums,k=DRUM_KIT[n.p],b=set&&k&&set[k];if(!b)return;\n  const c=this.ctx,src=c.createBufferSource(),g=c.createGain(),off=((this.sampleTune.drums||{})[k]||{}).offset||0;when=Math.max(c.currentTime,when);\n  src.buffer=b;g.gain.value=.5*velGain(n.v??.8);src.connect(g);g.connect(dest);src.start(when,off);src.stop(when+Math.max(.05,b.duration-off));\n  const v={g,oscs:[src],ped:null,xg:null,eg:null,eo:[],rel:null};this.voices.add(v);src.onended=()=>{this.voices.delete(v);try{g.disconnect()}catch(e){}}},\n stopVoices(){if(!this.ctx)return;'),
    ('<select data-pinst="${i}" aria-label="${esc(p.name)} 音色"><option value="">${esc(instLabel(P.defaultInst(i)).split(\' \')[0])}</option>${instGroups(P.pinst[i])}</select>',
     '${p.drum?`<span class="muted small">${instLabel(\'drums\')}</span>`:`<select data-pinst="${i}" aria-label="${esc(p.name)} 音色"><option value="">${esc(instLabel(P.defaultInst(i)).split(\' \')[0])}</option>${instGroups(P.pinst[i])}</select>`}'),
    ('低音號音色取自 Versilian Studios（Sam Gossner）的',
     '低音號、定音鼓與鼓組（大鼓、小鼓、銅鈸、鈴鼓、三角鐵）音色取自 Versilian Studios（Sam Gossner）的'),
    # 軌名寫人聲的軌照檔案時用詩班（2026-12-17，Vincent「開這個 PR」）：接在前面的 GM 修改之後
    ('DRUM_KIT={35:36,36:36,38:38,40:38,49:49,57:49,54:54,80:80,81:81};',
     "DRUM_KIT={35:36,36:36,38:38,40:38,49:49,57:49,54:54,80:80,81:81},\n /* 軌名寫人聲的軌（2026-12-17，Vincent「開這個 PR」）：照檔案裡的樂器時，軌名有 Soprano、Alto、Tenor、Bass（也認 Mezzo、\n    Contralto、Countertenor、Baritone，中文的女高、女中、女低、男高、男中、男低，或整個軌名只是 S、A、T、B 加編號）的軌\n    用詩班唱，不管它的樂器編號：MuseScore 等軟體匯出時常把聲部配成長笛、雙簧管等樂器。「音色」選單是詩班就用那一組，\n    不是就用「詩班（啊）」；女高、女低、男高、男低照軌名分（choirSec）。寧可少認也不要誤認：名稱後面直接接樂器的\n    （Alto Sax、Bass Guitar、Tenor Drum、Bass Clarinet…）、Double、Electric 等開頭的 Bass、打擊樂、貝斯（GM 32–39）\n    與低音提琴（43）的軌都照樂器編號。自己在混音裡替一部選的音色照舊優先 */\n GM_SING=[[/\\b(mezzo|contralto|countertenor)\\b/i,'a'],[/\\bsoprano\\b/i,'s'],[/\\balto\\b/i,'a'],[/\\btenor\\b/i,'t'],[/\\b(bass|baritone)\\b/i,'b'],\n  [/女高/,'s'],[/女中|女低/,'a'],[/男高/,'t'],[/男中|男低/,'b']],\n GM_NOT_SING=/\\b(soprano|alto|tenor|bass|baritone)\\s*(sax|flute|fl\\b|clar|cl\\b|trom|tbn|guit|gtr|drum|recorder|horn|oboe|tuba|viol|cornet|bugle|banjo|uke|synth|pad)|\\b(double|string|electric|acoustic|fretless|synth|slap|upright|finger\\w*|pick\\w*)\\s*bass\\b/i,\n gmSing=pt=>{if(!pt||pt.drum||pt.gm>=32&&pt.gm<40||pt.gm===43)return'';const nm=String(pt.name||'').trim();if(!nm||GM_NOT_SING.test(nm))return'';\n  const m=/^(\\d+[\\s.:_-]*)?([SATB])\\d?\\.?$/.exec(nm);if(m)return m[2].toLowerCase();for(const[re,r]of GM_SING)if(re.test(nm))return r;return''},\n gmChoir=()=>{const k=instKey(S.settings.inst);return isChoir(k)?k:['choir','oo'].find(isChoir)||''};"),
    (',gk=gs&&gs.parts[i]&&gmInst(gs.parts[i].gm);if(gk)return gk;',
     ',gp=gs&&gs.parts[i],gk=gp&&(gmSing(gp)&&gmChoir()||gmInst(gp.gm));if(gk)return gk;'),
    ('if(this.choirFor!==sc){this.choirFor=sc;this.choirRk=choirRanks(parts)}',
     'if(this.choirFor!==sc){this.choirFor=sc;this.choirRk=choirRanks(parts);if(this.song&&this.song.gm)this.choirRk=this.choirRk.map((r,j)=>gmSing(parts[j])||r)}'),
    # 中英文切換（2026-12-23）：畫面上的字由 site/js/i18n.js 換，這裡只處理不經過畫面、或每一刻都在比對的字
    ("function shareText(p){", "const HT=x=>window.HYMNAL_T?window.HYMNAL_T(x):x;\nfunction shareText(p){return HT(shareTextZh(p))}\nfunction shareTextZh(p){"),
    ("artist:'和聲詩歌本'", "artist:HT('和聲詩歌本')"),
    ("const info=deviceInfo();", "const info=HT(deviceInfo());"),
    ("const t=P.statusText();if(el.textContent!==t)", "const t=HT(P.statusText());if(el.textContent!==t)"),
    ("promptBox('新歌單名稱','新歌單','建立');if(!name)return;p=", "promptBox('新歌單名稱',HT('新歌單'),'建立');if(!name)return;p="),
    ("promptBox('新歌單名稱','新歌單','建立');if(!name)return;const p=", "promptBox('新歌單名稱',HT('新歌單'),'建立');if(!name)return;const p="),
    ("name:'主日敬拜（範例）'", "name:HT('主日敬拜（範例）')"),
    ("title:type==='prayer'?'禱告':''", "title:type==='prayer'?HT('禱告'):''"),
]
# 表情與時間軸（2026-12-19 和聲詩歌本自 hymnal.js 拆成 expression.js，ES module）：flatten 在這支，
# 打擊樂的修改改套在這裡。flatten 前面有 export，新的 drumNotes 要插在 export 之前，flatten 才照舊匯出
EXPR_PATCHES = [
    ('export function flatten(m,expr,bassUnder){\n const out=[];\n m.parts.forEach((pt,pi)=>{let prev=null;',
     '/* 打擊樂（本機 MIDI 的第 10 聲道）不進表情：不算旋律、和聲、樂句、呼吸，照檔案的時間與力度打（2026-12-17） */\nfunction drumNotes(m,out,T,dur){let any=false;m.parts.forEach((pt,pi)=>{if(!pt.drum)return;for(const n of pt.notes){const s=T.toSec(n.t),e=T.toSec(n.t+n.d);\n  out.push({t:n.t,d:n.d,p:n.p,v:n.v??.8,part:pi,s,e,drum:1});dur=Math.max(dur,e);any=true}});if(any)out.sort((a,b)=>a.s-b.s);return dur}\nexport function flatten(m,expr,bassUnder){\n const out=[];\n m.parts.forEach((pt,pi)=>{if(pt.drum)return;let prev=null;'),
    ('if(expr)hymnAccents(out,m.parts);return{notes:out,dur,T,',
     'if(expr)hymnAccents(out,m.parts);dur=drumNotes(m,out,T,dur);return{notes:out,dur,T,'),
]
# 做成音檔（2026-12-23）：這裡的曲目可以自由使用，拿掉和聲詩歌本「僅供教會內部」的提醒
PATCHES += [
    ('\n  <p class="hint">僅供教會內部練唱使用，請勿公開發布。</p><div class="prog" id="afProg" hidden>', '\n  <div class="prog" id="afProg" hidden>'),
    ("做的是那一段連播 4 次。僅供教會內部練唱使用。</li>", "做的是那一段連播 4 次。</li>"),
]
# 離線使用（2026-12-23，site/js/offline.js）：說明頁多一段；把引擎存音色的地方開給它用。
# sets：現在的音色（含各首自己分聲部選的）在全部曲目會用到的錄音；詩班連母音、伴奏聲部的弦樂都算
PATCHES += [
    (' <h3>資料與備份</h3>', '${window.HymnalOffline?window.HymnalOffline.card():\'\'} <h3>資料與備份</h3>'),
    ("toast:m=>toast(m)};\n window.dispatchEvent(",
     """toast:m=>toast(m),sounds:{ok:()=>!!DB.db,label:()=>instLabel(S.settings.inst),all:()=>Object.keys(SAMPLE_SETS),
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
 window.dispatchEvent("""),
]
# 只載入每首用得到的音（2026-12-24）：鼓組照音高打、不移調，整套載入；定音鼓敲了以後響 ring 秒
PATCHES += [
    (" needOf(set){const r", " needOf(set){if(set==='drums')return null;const r"),
    ("held=Math.max(dur+ext,ped),", "held=Math.max(dur+ext,ped,se.ring||0),"),
]
# 古樂版（2026-12-24，Vincent「放上合唱播放器」）：MIDI 在 site/interp/period.json，這裡加同名的那一套表情參數。
# 和聲詩歌本沒有這一套（它的「詮釋」選單列出 INTERPS 的每一個），所以只加在這裡，不加在上游
PATCHES += [
    (" /* 室內合唱：小編制", """ /* 古樂（只有這個播放器有，上游沒有）：拍子的強弱清楚、句子分得開、長音不鼓起來、收尾不拖、殘響少；主題的聲部靠前一點 */
 {id:'period',label:'古樂版',set:{EXPR:{ritTo:.82,hold:1.3,velPow:3.7,beatMid:-1.8,beatWeak:-3.6},PLAIN:{weak:-2.1,mid:-1},LEGATO:{lap:.05},
  CHOIR_SWELL:{up:1,end:-1.8},PHRASE:{comma:.36,stop:.52,fade:.72},SUBJECT:{lift:3},REVERB:{def:.18}}},
 /* 室內合唱：小編制"""),
]
GLOBAL = [
    ("和聲詩歌本", APP),
    ("管理者（給你存取金鑰的人）", "維護者"),
    ("（金鑰已失效，請重新整理頁面、再輸入一次金鑰）", ""),
]


# 上游改版前後的兩種寫法（2026-12-26）：和聲詩歌本讓個別的歌有自己的預設音色，「全部聲部」的音色改由 allInstOf(歌) 決定，
# 原本寫 S.settings.inst（或 st.inst）的地方跟著改。PATCHES 的原文與改法照這張表換成新寫法，找不到舊寫法時用。
# 上游那一版合併、這裡也同步過之後，可以把 PATCHES 直接改成新寫法，刪掉這張表
RENAMED = {
    "<span class=\"muted small\" id=\"soundSum\">音色：${esc(instLabel(st.inst))}</span>":
        [("instLabel(st.inst)", "instLabel(allInstOf(P.song))")],
    '<select id="qinst">${instOptions(st.inst)}': [("instOptions(st.inst", "instOptions(allInstOf(s)")],
    '<select id="ginst">${instOptions(st.inst)}': [("instOptions(st.inst", "instOptions(allInstOf(P.song)")],
    "if(e.target.id==='qinst'){setAllInst(e.target.value);return}":
        [("setAllInst(e.target.value)", "setAllInst(e.target.value,getSong(view().id))")],
    "function setAllInst(v){S.settings.inst=v;":
        [("setAllInst(v)", "setAllInst(v,s=P.song)"), ("setAllInst(v,s)", "setAllInst(v,s=P.song)"),
         ("S.settings.inst=v;", "if(s&&SONG_INST[s.id])S.settings.songInst={...S.settings.songInst,[s.id]:v};else S.settings.inst=v;")],
    "function quickText(s){const st=S.settings,inst=instLabel(st.inst).split(' ')[0];":
        [("instLabel(st.inst)", "instLabel(allInstOf(s))")],
    "defaultInst(i){const g=S.settings.inst,e=ensOf(g);": [("const g=S.settings.inst,", "const g=allInstOf(this.song),")],
}


def renamed(old: str, new: str):
    """PATCHES 的一處修改換成上游的新寫法。"""
    for a, b in RENAMED.get(old, []):
        old, new = old.replace(a, b), new.replace(a, b)
    return old, new


def main(bsg: Path, site: Path):
    src = bsg / "web/static/hymnal"
    js = (src / "js/hymnal.js").read_text(encoding="utf-8")
    for old, new in PATCHES:
        if old in RENAMED and old not in js:
            old, new = renamed(old, new)
        n = js.count(old)
        if n != 1:
            sys.exit(f"hymnal.js：找到 {n} 處（應為 1）：{old[:60]}")
        js = js.replace(old, new)
    for old, new in GLOBAL:
        js = js.replace(old, new)
    (site / "js").mkdir(parents=True, exist_ok=True)
    (site / "js/hymnal.js").write_text(js, encoding="utf-8")
    ex = (src / "js/expression.js").read_text(encoding="utf-8")
    for old, new in EXPR_PATCHES:
        n = ex.count(old)
        if n != 1:
            sys.exit(f"expression.js：找到 {n} 處（應為 1）：{old[:60]}")
        ex = ex.replace(old, new)
    for old, new in GLOBAL:
        ex = ex.replace(old, new)
    (site / "js/expression.js").write_text(ex, encoding="utf-8")
    for f in ["js/sample-tune.js", "js/chip.js", "js/audio-file.js", "js/record.js", "js/pitch.js", "js/theme-early.js", "hymnal.css", "room-ir.mp3", "room-chapel.mp3",
              "fonts/NotoMusic-Regular.ttf"]:
        (site / f).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(src / f, site / f)
    css = (site / "hymnal.css").read_text(encoding="utf-8")
    if "/static/" in css:
        css = css.replace("/static/hymnal/", "")
        (site / "hymnal.css").write_text(css, encoding="utf-8")
    print("ok，版本號", stamp(site))


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
