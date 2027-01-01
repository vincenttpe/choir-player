/* 詩歌本的投影片輸出（2027-01-01 自 hymnal.js 拆出，docs/ENGINEERING_BACKLOG.md #43）。

   歌單 → 投影片清單（attach 回傳的 slidesForPlaylist）→ .pptx（buildPptx）。只做計算，不碰播放、畫面或頁面狀態，
   所以 node 可以直接 import 來測（tests/unit/test_hymnal_slides_module.py、test_hymnal_slide_filter.py；
   11/15 歌單 47 張的逐張比對在 tests/unit/test_hymnal_slide_baseline.py）。輸出視窗、範本與下載留在 hymnal.js。

   boot.js 在載入 hymnal.js 之前 import 這支、放在 window.HymnalSlides；載不到時「輸出投影片」按鈕不出現。
   查歌、歌名、歌詞（含使用者編輯過的）、伴奏分組與啟應文的讀法由 hymnal.js 經 attach 傳進來，這裡不另寫一份。

   choir-player（vincenttpe/choir-player）複製詩歌本時要連這支一起複製、在它的 boot.js 載入；沒有的話那邊的按鈕不出現。 */

/* ---------- slides export (.pptx) ----------
   A playlist becomes worship slides in the style of the church's own deck (see PPT_EXPORT_PLAN.md):
   a title slide per song (number + title), lyric slides of at most four lines under the stanza label,
   and responsive-reading slides with 啟／應／齊. Prayer, sermon and other items get no slide.
   The .pptx is the template (master, layouts, background video) with its slides replaced. */
export const PPT={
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
export function lyricBlocks(text){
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
export function chunkLines(lines,max=PPT.maxLines){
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
const READING_CHT_NOTE='啟應文維持繁體（照和合本），不轉成簡體。';
/* hymnal.js passes in how to look a song up (edited lyrics, titles, accompaniment groups) and how to read a playlist item */
export function attach({getSong,lyricOf,titleOf,noOf,verGroup,isItem,ITEM_KIND,parseReading}){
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
  /* 投影片上是這首歌的歌名與歌號，不是伴奏版本的 */
  const g=verGroup(s),no=noOf(s),ti=(g?g.title?{cht:g.title}:getSong(g.main).title:s.title)||{},t=(sl_==='chs'?ti.chs||ti.cht:ti.cht||ti.chs)||titleOf(s);
  if(sl_!==lang)warn.push(`${no?no+' ':''}${t}：沒有簡體歌詞，這首用繁體。`);
  slides.push({kind:'title',lines:[no,t].filter(Boolean),lang:sl_});
  if(!sung(lyr))warn.push(`${no?no+' ':''}${t}：沒有${lang==='chs'?'簡體或繁體':'繁體'}歌詞，只輸出標題頁。`);
  /* a part sung by 男／女 that runs onto the next slide shows its marker again there */
  for(const b of lyricBlocks(lyr))for(const seg of b.segs){let part='';for(const lines of chunkLines(seg)){const ls=lines.slice();
   if(part&&!/^（[男女齊齐]）/.test(ls[0]))ls[0]=part+ls[0];lines.forEach(l=>{const m=l.match(/^（[男女齊齐]）/);if(m)part=m[0]});slides.push({kind:'lyrics',label:b.label,lines:ls,lang:sl_})}}
  const long=slides.slice(start).some(sl=>sl.kind==='lyrics'&&sl.lines.some(l=>l.length>22));
  if(long)warn.push(`${no?no+' ':''}${t}：有超過 22 字的句子，投影片上會自動換行。`);
  items.push({name:`${no?no+' ':''}${t}`,kind:'詩歌',count:slides.length-start})});
 return{slides,warn,items}}
return{slidesForPlaylist}}

/* ---- slide XML (same shapes, sizes, colours and glow as the template deck) ---- */
const xmlEsc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function pptRun(text,sz,color,lang='cht'){const F=PPT.fonts[lang]||PPT.fonts.cht,f=`<a:latin typeface="${F.face}" panose="${F.panose}" pitchFamily="34" charset="${F.charset}"/><a:ea typeface="${F.face}" panose="${F.panose}" pitchFamily="34" charset="${F.charset}"/>`;
 return `<a:r><a:rPr lang="${F.lang}" altLang="en-US" sz="${sz}" b="1" dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:effectLst><a:glow rad="152400"><a:srgbClr val="FFFFFF"><a:alpha val="55000"/></a:srgbClr></a:glow></a:effectLst>${f}</a:rPr><a:t${/^\s|\s$|　$/.test(text)?' xml:space="preserve"':''}>${xmlEsc(text)}</a:t></a:r>`}
const pptPara=(runs,{algn='ctr',ln=100000,before=0,after=0,hang=false}={})=>`<a:p><a:pPr algn="${algn}"${hang?' marL="666750" indent="-666750"':''}><a:lnSpc><a:spcPct val="${ln}"/></a:lnSpc><a:spcBef><a:spcPts val="${before}"/></a:spcBef><a:spcAft><a:spcPts val="${after}"/></a:spcAft><a:buNone/></a:pPr>${runs}</a:p>`;
export function slideXml(sl){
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
export const Zip={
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
export async function buildPptx(slides,templateBuf){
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
