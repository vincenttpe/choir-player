/**
 * 中英文介面切換（2026-12-23，Vincent「做Choir中英文版本切換」）。
 *
 * 播放引擎 hymnal.js 是從和聲詩歌本複製來的，介面文字全是中文，有些中文還兼作判斷（聲部名「女高音」、啟應文的「啟／應／齊」），
 * 所以不改程式裡的字：選英文時，畫面上每出現一段中文，就照下面的對照表換成英文（MutationObserver，在畫出來之前換好）。
 * 選中文時什麼都不做，只放一顆語言鍵。切換語言會重新載入頁面。
 *
 * - 語言：網址的 ?lang=en／?lang=zh 優先，再來是上次選的（localStorage choir-lang），都沒有就看瀏覽器語言（中文以外用英文）。
 * - 對照表 D 是整段文字（去掉頭尾空白）；R 是夾著歌名、數字的句子，$1 照抄，{1} 再翻一次。
 *   都對不上時依「。」「；」「・」「｜」「、」和全形空白拆開各翻一次；還是沒有就留中文。
 * - 不經過畫面的字（分享出去的文字、手機鎖定畫面）由 hymnal.js 呼叫 window.HYMNAL_T（tools/vendor_hymnal.py 加的）。
 * - 歌詞、使用者自己打的字不翻。
 * 改了介面文字之後跑 tools/test_english_ui.mjs：用瀏覽器把每個畫面走一遍，列出漏翻的。
 */
(() => {
    const KEY = 'choir-lang';
    const pick = () => {
        const q = new URLSearchParams(location.search).get('lang');
        if (q === 'en' || q === 'zh') return q;
        try { const v = localStorage.getItem(KEY); if (v === 'en' || v === 'zh') return v; } catch (_e) { /* 無痕模式 */ }
        return /^zh/i.test(navigator.language || 'zh') ? 'zh' : 'en';
    };
    const lang = pick(), en = lang === 'en';
    window.CHOIR_LANG = lang;

    /* 語言鍵：寫的是「按下去會變成」的語言。boot.js 放進畫面上方 */
    window.choirLangButton = () => {
        const b = document.createElement('button');
        b.id = 'langBtn';
        b.type = 'button';
        b.className = 'langbtn';
        b.lang = en ? 'zh-Hant' : 'en';
        b.textContent = en ? '中文' : 'EN';
        b.setAttribute('aria-label', en ? '切換為中文' : 'Switch to English');
        b.onclick = () => {
            // 只在這次開啟的樂譜檔，重新載入就沒有了：先問
            if (window.HymnalLocal && window.HymnalLocal.opened
                && !confirm(en ? 'Switching language reloads the page, so you will need to open your score file again. Switch now?'
                    : '切換語言會重新載入頁面，剛才開的樂譜檔要再開一次。現在切換？')) return;
            const to = en ? 'zh' : 'en';
            let saved = true;
            try { localStorage.setItem(KEY, to); } catch (_e) { saved = false; }
            const u = new URL(location.href);
            u.searchParams.delete('lang');
            if (!saved) u.searchParams.set('lang', to);
            history.replaceState(history.state, '', u);
            location.reload();
        };
        return b;
    };
    if (!en) return;

    /* ---------- 對照表 ---------- */
    const D = {
        // 框架
        '合唱分部練唱｜彌賽亞': 'Choir Part Practice | Messiah',
        '合唱分部練唱': 'Choir Part Practice',
        '返回': 'Back', '開啟播放器': 'Open player', '停止': 'Stop', '上一首': 'Previous', '下一首': 'Next', '播放': 'Play', '暫停': 'Pause',
        '主選單': 'Main menu', '詩歌': 'Songs', '歌單': 'Playlists', '說明': 'Help', '關閉': 'Close', '取消': 'Cancel', '確定': 'OK', '儲存': 'Save',
        '編輯': 'Edit', '完成': 'Done', '加入': 'Add', '已加入': 'Added', '建立': 'Create', '複製': 'Copy', '匯入': 'Import', '復原': 'Undo', '分享': 'Share',
        '關閉提示': 'Dismiss', '已複製': 'Copied', '送出': 'Send', '送出中…': 'Sending…', '未知': 'unknown', '其他': 'Other', '原調': 'original key',
        '沒有載入': 'Could not load', '程式檔讀取失敗，請確認網路連線後重新整理。': 'Part of the page failed to download. Check your connection and reload.',
        // 詮釋
        '詮釋': 'Interpretation', '預設詮釋': 'Default', '預設': 'Default', '練唱版': 'Rehearsal', '古樂版': 'Period style', '室內合唱版': 'Chamber choir', '大型合唱版': 'Large choir', '抒情版': 'Lyrical',
        '巴洛克合唱的一般做法：依聲部多寡分層次的力度、樂句內隨旋律起伏、長音的漸強漸弱、一字一音之間留空隙而花腔連奏、進入慢板前漸慢。拍子強弱、換氣、結尾漸慢由播放器的「表情」處理。':
            'The usual Baroque choral approach: dynamics layered by how many parts are singing, phrases that rise and fall with the melody, swells on long notes, syllables slightly detached and runs joined, slowing before an Adagio. Beat accents, breaths and the final slowing come from “Expression” in the player.',
        '穩定的拍速、清楚的起音、力度對比小：適合跟著唱、數拍子。不在終止前漸慢，延長記號只停一點點。':
            'Steady tempo, clear attacks and small dynamic contrast: good for singing along and counting. No slowing before cadences, and only a short hold on fermatas.',
        '早期樂器樂團的做法：速度稍快、咬字短而分明、句尾乾淨不拖，樂句之間強弱分明，拍子帶著走。〈哈利路亞〉約 4 分 10 秒。':
            'In the manner of period-instrument groups: a little faster, short and distinct syllables, clean phrase endings, clear contrast between phrases, and a beat that carries the music along. “Hallelujah” takes about 4:10.',
        '透明、細緻、聲部清楚：整體力度較輕，層次細，樂句內的起伏較明顯，長音輕輕帶過。':
            'Transparent and detailed, with clear parts: lighter overall, finely layered, more shape within phrases, long notes sung gently.',
        '寬廣、厚實、力度對比大：速度稍慢，字和字連得較緊，長音的漸強漸弱較明顯，終止前放慢較多，延長記號停得較久。':
            'Broad and full, with strong dynamic contrast: slightly slower, words more connected, bigger swells on long notes, more slowing before cadences and longer fermatas.',
        '樂句連貫、呼吸與速度較自由：速度稍慢，字和字連著唱，樂句隨旋律起伏較大，長音漸強漸弱明顯，終止前放慢較多。':
            'Flowing phrases with freer breathing and tempo: slightly slower, words sung legato, phrases that follow the melody more, clear swells on long notes, more slowing before cadences.',
        // 詩歌列表
        '搜尋詩歌': 'Search songs', '搜尋歌名、編號、作者或歌詞': 'Search title, number or lyrics', '搜尋歌名、編號或歌詞': 'Search title, number or lyrics',
        '播放全部': 'Play all', '開啟樂譜檔': 'Open a score', '新增詩歌': 'Add a song', '編輯詩歌': 'Edit song', '刪除詩歌': 'Delete song', '＊ 這次已移調': '* transposed for now',
        '開啟電腦或手機上的 MusicXML、MIDI 樂譜（只在這台裝置讀，不上傳）': 'Open a MusicXML or MIDI score from your computer or phone (read on this device only, never uploaded)',
        '可用「新增詩歌」匯入自己的 MIDI、歌譜與歌詞。': 'Use “Add a song” to bring in your own MIDI, sheet music and lyrics.',
        '試試編號、英文歌名，或歌詞裡的一句話。': 'Try a number, a title or a line from the lyrics.',
        '無音樂': 'No music', '自訂': 'Mine', '自己新增的詩歌，可以編輯、刪除': 'A song you added; you can edit or delete it', '全部詩歌': 'All songs', '（未命名）': '(Untitled)',
        '編輯詩歌（歌詞、MIDI、歌譜、影片）': 'Edit song (lyrics, MIDI, sheet music, video)', '本機樂譜': 'My score',
        // 歌曲頁
        '調性': 'Key', '練唱設定': 'Practice settings', '歌詞': 'Lyrics', '歌譜': 'Score', '影片': 'Video', '資訊': 'Info', '詩歌內容': 'Song content', '暫無音樂': 'No music yet',
        '加入歌單': 'Add to playlist', '音色': 'Sound', '速度': 'Tempo', '移調': 'Transpose', '拍／分': 'bpm', '每分鐘少 1 拍': '1 bpm slower', '每分鐘多 1 拍': '1 bpm faster', '降半音': 'Down a semitone', '升半音': 'Up a semitone',
        '檔案的樂器': 'Instruments in the file', '照檔案裡的樂器': 'Instruments in the file', '這個 MIDI 檔': 'This MIDI file',
        '看移調後的五線譜': 'Show the transposed score', '已編輯': 'Edited',
        '歌詞語言': 'Lyrics language', '繁體中文': 'Traditional Chinese', '简体中文': 'Simplified Chinese', '粵語': 'Cantonese', '台語': 'Taiwanese', '（沒有歌詞）': '(no lyrics)',
        'A− 縮小字體': 'A− Smaller text', 'A＋ 放大字體': 'A+ Larger text', '編輯歌詞': 'Edit lyrics',
        '雙指開合或按 A−／A＋ 調整字級': 'pinch or tap A−/A+ to resize', '虛線框的語言沒有歌詞': '',
        '段落之間空一行。單獨一行 --- 表示投影片在這裡換頁（歌詞頁不顯示）。編輯只存在這台裝置，不會改動原始歌詞。':
            'Leave a blank line between verses. Edits stay on this device; the original lyrics are kept.',
        '還原原始歌詞': 'Restore original lyrics', '還原歌詞': 'Restore lyrics', '還原成原始歌詞？你的修改會被刪除。': 'Restore the original lyrics? Your changes will be deleted.',
        '已還原原始歌詞': 'Original lyrics restored', '歌詞已儲存': 'Lyrics saved', '請先儲存或取消目前的編輯': 'Save or cancel your current edit first',
        '按這一列最右邊的鉛筆圖示，可以自行加入。': 'Tap the pencil at the right of this row to add them yourself.',
        '這首詩歌還沒有歌譜。': 'This song has no score yet.', '這首詩歌還沒有參考影片。': 'This song has no reference video yet.',
        '按上方的「編輯詩歌」（鉛筆）即可加入影片連結。': 'Tap “Edit song” (the pencil) above to add a video link.',
        '聲部上色': 'Color parts', '簡譜': 'Numbers', '縮小歌譜': 'Smaller score', '放大歌譜': 'Larger score', '歌譜顯示方式': 'Score view', '原版歌譜': 'Original sheet', '自動五線譜': 'Auto score',
        '自動產生的五線譜': 'Automatically engraved score', '自動產生的五線譜，附簡譜': 'Automatically engraved score with numbered notation',
        '由音樂資料自動排版，僅供練唱參考。播放時金色游標會跟著走；點一下任一小節，就從那一小節開始。':
            'Engraved automatically from the music data, for practice only. A gold cursor follows the playback; tap any bar to start from there.',
        '反覆練唱': 'Loop', '第': 'Bar', '到': 'to', '小節': '', '反覆從第幾小節': 'Loop from bar', '反覆到第幾小節': 'Loop to bar', '反覆這段': 'Loop these bars', '取消反覆': 'Stop looping', '已取消反覆': 'Looping stopped',
        '逐輪加速': 'Speed up each round', '從七成速度開始，每輪快一點，到你設定的速度為止': 'Starts at 70% of your tempo and gets a little faster each round, up to your tempo',
        '弱起': 'Pickup', '弱起小節': 'the pickup bar',
        '點了反覆範圍外的小節，已取消反覆': 'You tapped outside the loop, so looping stopped', '拖到反覆範圍外，已取消反覆': 'You moved outside the loop, so looping stopped',
        '正在播放另一首詩歌；先按這首的「播放」，再點小節': 'Another song is playing. Press Play on this one first, then tap a bar.',
        '這首詩歌暫無音樂': 'This song has no music yet', '沒有可播放的詩歌': 'No songs to play', '歌單裡的詩歌都沒有音樂': 'None of the songs in this playlist have music',
        '編號': 'Number', '英文歌名': 'English title', '韻律／拍號': 'Meter / time signature', '作者': 'Author', '作詞': 'Words', '作曲': 'Music', '曲調名': 'Tune name', '聲部': 'Parts', 'MIDI 音軌': 'MIDI tracks',
        '只有主旋律': 'melody only', '主旋律': 'Melody',
        '韓德爾《彌賽亞》': 'Handel, Messiah', '詞：Jennens（取自欽定本聖經）': 'words: Jennens (from the King James Bible)',
        '只在這次開啟，沒有上傳也沒有存起來': 'open for this visit only; not uploaded or saved',
        // 音色
        '常用': 'Common', '更多樂器': 'More instruments', '合奏組合': 'Ensembles',
        '詩班（啊）': 'Choir (ah)', '詩班（嗚）': 'Choir (oo)', '鋼琴': 'Piano', '鋼琴（輕量版）': 'Piano (light)', '電鋼琴': 'Electric piano', '風琴': 'Organ', '柔和風琴': 'Soft organ', '弦樂': 'Strings',
        '小提琴': 'Violin', '中提琴': 'Viola', '大提琴': 'Cello', '低音提琴': 'Double bass', '長笛': 'Flute', '雙簧管': 'Oboe', '單簧管': 'Clarinet', '低音管': 'Bassoon', '薩克斯風': 'Saxophone', '銅管': 'Brass',
        '小號': 'Trumpet', '法國號': 'French horn', '長號': 'Trombone', '低音號': 'Tuba', '木吉他': 'Acoustic guitar', '豎琴': 'Harp', '顫音琴': 'Vibraphone', '鐘琴': 'Glockenspiel', '八音盒': 'Music box', '定音鼓': 'Timpani', '鼓組': 'Drums', '打擊樂': 'Percussion',
        '復古電玩（主旋律）': 'Retro game (melody)', '復古電玩（和聲）': 'Retro game (harmony)', '復古電玩（中音）': 'Retro game (middle)', '復古電玩（低音）': 'Retro game (bass)', '復古電玩（雙聲道）': 'Retro game (stereo)',
        '弦樂四重奏': 'String quartet', '銅管四重奏': 'Brass quartet', '木管四重奏': 'Woodwind quartet', '復古電玩四重奏': 'Retro game quartet',
        '女高音 S': 'Soprano', '女低音 A': 'Alto', '男高音 T': 'Tenor', '男低音 B': 'Bass', '女高音': 'Soprano', '女低音': 'Alto', '男高音': 'Tenor', '男低音': 'Bass', '上聲部（女聲）': 'Upper part (women)', '下聲部（男聲）': 'Lower part (men)',
        // 播放器
        '播放器': 'Player', '關閉播放器': 'Close player', '播放進度': 'Playback position', '循環播放': 'Repeat', '開啟歌詞': 'Open lyrics', '速度（拍／分）': 'Tempo (bpm)', '上次播放': 'Last played', '繼續播放': 'Resume',
        '預備拍': 'Count-in', '1 小節': '1 bar', '2 小節': '2 bars', '每輪預備拍': 'Count-in every round', '給音': 'Give pitch', '先聽開頭的和弦，再聽我的聲部的第一個音': 'Hear the opening chord, then the first note of My part',
        '給音：開頭的和弦': 'Pitch: the opening chord', '這裡之後沒有音了': 'There are no notes after this point',
        '錄下自己': 'Record yourself',
        '錄音': 'Record',
        '開始錄音': 'Start recording',
        '重錄': 'Record again',
        '我的聲音': 'My voice',
        '伴奏': 'Accompaniment', '管風琴': 'Organ', '吉他': 'Guitar', '爵士鼓': 'Drum kit', '人聲＋伴奏': 'Voices + accompaniment', '只有人聲': 'Voices only', '只有伴奏': 'Accompaniment only',
        '對齊': 'Alignment',
        '我的聲音早一點': 'My voice earlier',
        '晚一點': 'Later',
        '跟著伴奏唱一段，錄好馬上聽自己和伴奏合在一起': 'Sing along with the accompaniment, then hear yourself together with it right away',
        '請戴耳機，伴奏才不會一起錄進去；有線耳機最準。錄音只留在這台裝置，不會上傳，關掉這個畫面就清掉。': 'Please wear headphones so the accompaniment is not recorded too; wired ones are the most accurate. The recording stays on this device, is never uploaded, and is cleared when you close this window.',
        '請允許使用麥克風': 'Please allow the microphone',
        '預備…': 'Get ready…',
        '錄好了，按播放聽聽看。對不準的時候，用「對齊」調整；沒戴耳機的話，把伴奏關小一點。': 'Done. Press Play to listen. If the voice and music are not together, adjust “Alignment”. If you were not wearing headphones, turn the accompaniment down a little.',
        '錄到的太短了，再錄一次': 'That was too short. Please record again.',
        '幾乎沒有錄到聲音。請確認麥克風沒有被遮住或關掉，再錄一次': 'Almost no sound was recorded. Check that the microphone is not covered or turned off, then record again.',
        '這個瀏覽器不能錄音，請改用 Safari（iPhone）或 Chrome 開啟': 'This browser cannot record. Please open the page in Safari (iPhone) or Chrome.',
        '還沒開始錄就停了，要錄請再按一次': 'It stopped before recording began. Tap again to record.',
        '麥克風斷線了，請再按一次': 'The microphone was disconnected. Please tap again.',
        '聲音沒有接上，請再按一次': 'The sound did not start. Please tap again.',
        '麥克風沒有接上，請再按一次': 'The microphone did not start. Please tap again.',
        '沒有麥克風的使用權限。請在瀏覽器的網站設定裡允許麥克風，再按一次': 'The microphone is not allowed. Allow it in the browser’s site settings, then tap again.',
        '找不到麥克風，請接上之後再按一次': 'No microphone was found. Connect one, then tap again.',
        '麥克風沒有打開，可能有別的 App 正在用。關掉它之後再按一次': 'The microphone did not open. Another app may be using it. Close that app, then tap again.',
        '看音準': 'Pitch guide',
        '關閉看音準': 'Close pitch guide',
        '看哪一個聲部': 'Which part to follow',
        '橫條是譜上的音，線是你唱的音': 'The bars are the written notes, the line is your voice',
        '跟著伴奏唱，馬上看到偏高還是偏低': 'Sing along and see at once whether you are sharp or flat',
        '請戴耳機，在安靜的地方唱。聲音不錄下來，也不上傳。': 'Wear headphones and sing somewhere quiet. Nothing is recorded or uploaded.',
        '準': 'In tune',
        '一般': 'Normal',
        '嚴格': 'Strict',
        '差多少算準': 'How close counts as in tune',
        '打開': 'Open',
        '開始': 'Start',
        '偏高': 'Sharp',
        '偏低': 'Flat',
        '不是這個音': 'Other note',
        '跟著唱，線落在橫條上就是準。': 'Sing along. On the bar means in tune.',
        '從你進來之前幾秒開始。': 'Starting a few seconds before you come in.',
        '麥克風聽到伴奏了。請戴上耳機，不然會把伴奏當成你的聲音。': 'The microphone can hear the accompaniment. Please put on headphones, or it will be taken for your voice.',
        '沒有聽到清楚的歌聲。請確認麥克風沒有被遮住，再唱一次': 'No clear singing was heard. Check that the microphone is not covered, then sing again.',
        '這個瀏覽器不能用麥克風，請改用 Safari（iPhone）或 Chrome 開啟': 'This browser cannot use the microphone. Please open the page in Safari (iPhone) or Chrome.',
        '麥克風斷線了，請再按一次開始': 'The microphone was disconnected. Please tap Start again.',
        '聲音中斷了，請再按一次開始': 'The sound was interrupted. Please tap Start again.',
        '背景播放': 'Background play', '做成音檔': 'Make audio file', '按播放後會開始準備，好了之後可以鎖定螢幕': 'Press Play to get it ready. After that you can lock the screen.',
        '準備好了，馬上接過去': 'Ready, switching over now', '準備好了，鎖定螢幕也會繼續播': 'Ready. The music will go on when the screen is locked.', '可以鎖定螢幕或切到別的 App，會繼續播': 'You can lock the screen or switch apps; the music goes on.',
        '這台裝置沒辦法準備背景播放，鎖定螢幕時會暫停': 'This device could not get background play ready, so the music pauses when the screen is locked.', '背景播放還沒準備好，已先暫停，按播放繼續': 'Background play was not ready yet, so the music paused. Press Play to continue.',
        '製作進度': 'Progress', '開始製作': 'Start', '下載': 'Download', '製作中，請讓畫面開著': 'Working on it. Please keep this page open.', '再試一次': 'Try again', '傳給別人': 'Send to someone', '已下載音檔': 'Audio file downloaded',
        '這台裝置沒辦法直接傳，請先下載': 'This device can’t send it directly. Please download it first.', '沒有做成。可能是裝置的記憶體不足，請關掉其他分頁再試一次': 'That didn’t work. The device may be low on memory. Close other tabs and try again.',
        '你唱哪一部？': 'Which part do you sing?', '你的聲部會比較大聲，其他聲部變成小聲的伴奏。': 'Your part plays louder and the others become a quiet accompaniment.',
        '先不選，聽全部': 'Not now, play all parts', '我的聲部：': 'My part:', '更換': 'Change', '選聲部': 'Choose',
        '分部練唱': 'Part practice', '我的聲部': 'My part', '不指定': 'None', '選一個聲部，其他聲部就變成小聲的伴奏；換歌也會記得': 'Pick your part and the others become a quiet accompaniment. It is remembered for every song.',
        '只聽我的聲部': 'My part only', '回到全部聲部': 'Back to all parts', '全部聲部已開啟': 'All parts are on', '全部開啟': 'All on', '獨': 'Solo',
        '點聲部名稱開關': 'Tap a part to turn it on or off', '按「獨」只聽這一部，再按一次回到全部': 'tap “Solo” to hear only that part, and again for all parts',
        '調整各聲部音量與音色': 'Adjust volume and sound of each part', '收起各聲部音量與音色': 'Hide part volumes and sounds', '還原聲部': 'Reset parts', '聲部已還原': 'Parts reset',
        '關閉的聲部': 'Parts turned off', '靜音': 'Muted', '小聲': 'Quiet',
        '反覆播放、停止都會保留這些設定；按「還原聲部」回到全部開啟、原音量與預設音色，也不再指定我的聲部。': 'These settings stay when you repeat or stop. “Reset parts” turns every part on with its original volume and sound, and clears My part.',
        '展開聲音設定': 'Show sound settings', '收起聲音設定': 'Hide sound settings', '表情': 'Expression', '結尾漸慢、換氣、強弱': 'final slowing, breaths, accents', '關': 'Off', '開': 'On',
        '總音量': 'Volume', '殘響': 'Reverb', '空間': 'Space', '教堂': 'Church', '小禮拜堂': 'Chapel', '音色（全部聲部）': 'Sound (all parts)', '音色狀態': 'Sound status',
        '按播放時載入音色': 'Sounds load when you press Play', '全部是真樂器錄音': 'All real instrument recordings', '正在載入音色…': 'Loading sounds…', '音色已載入': 'Sounds loaded', '復古電玩即時合成，不用下載': 'Retro game sounds are generated live, nothing to download',
        '音色載入失敗，暫用合成音': 'Sounds could not load; using synthesized sounds for now', '這個瀏覽器無法播放音樂，請改用新版 Safari 或 Chrome': 'This browser cannot play the music. Please use a recent Safari or Chrome.',
        '音樂沒有接上，請再按一次播放；還是沒聲音的話，請確認手機音量已調高': 'Playback did not start. Press Play again; if there is still no sound, check that your volume is up.',
        '切到其他 App 或分頁時已自動暫停，按播放繼續': 'Paused when you switched to another app or tab. Press Play to continue.',
        // 歌單
        '我的歌單': 'My playlists', '匯入歌單': 'Import playlist', '新歌單': 'New playlist', '新歌單名稱': 'New playlist name', '匯入的歌單': 'Imported playlist', '主日敬拜（範例）': 'Sunday worship (example)', '建立新歌單並加入': 'Create a new playlist and add it',
        '歌單只存在這台裝置。換裝置前，請到「說明」匯出備份，或用「分享」傳過去。': 'Playlists are stored on this device only. Before changing devices, export a backup under “Help”, or send them with “Share”.',
        '還沒有歌單。': 'No playlists yet.', '按「新歌單」建立，或在詩歌旁按 ＋ 加入。': 'Tap “New playlist” to make one, or tap + next to a song.', '請輸入名稱': 'Please enter a name', '已在歌單中': 'already in this playlist',
        '播放歌單': 'Play', '輸出投影片': 'Export slides', '編輯歌單': 'Edit playlist', '重新命名': 'Rename', '重新命名歌單': 'Rename playlist', '刪除歌單': 'Delete playlist', '已刪除歌單': 'Playlist deleted', '從這首開始播放': 'Play from here',
        '這個歌單還沒有詩歌。': 'This playlist has no songs yet.', '加入詩歌': 'Add songs', '啟應文': 'Responsive reading', '禱告': 'Prayer', '程序': 'Item', '其他程序': 'Other item', '講道、聖餐、報告、奉獻可用「其他程序」。': 'Use “Other item” for the sermon, communion, announcements or offering.',
        '標題': 'Title', '內容（可留白）': 'Text (optional)', '例：詩篇 96': 'e.g. Psalm 96', '例：禱告': 'e.g. Prayer', '例：講道、聖餐、報告、奉獻': 'e.g. Sermon, Communion, Announcements, Offering',
        '每行開頭寫「啟：」「應：」或「齊：」，會分別標示領讀、會眾、同聲。': 'Start a line with 啟： (leader), 應： (people) or 齊： (all) to mark who reads it.', '啟＝領讀': '啟 = leader', '應＝會眾': '應 = people', '齊＝同聲': '齊 = all',
        '請填寫標題': 'Please enter a title', '請貼上啟應文經文': 'Please paste the reading', '已儲存': 'Saved', '這一項沒有內容。': 'This item has no text.', '按這一列最右邊的鉛筆圖示，可以加入說明文字。': 'Tap the pencil at the right of this row to add some.',
        // 分享、匯入
        '分享內容': 'Text to share', '複製文字': 'Copy text', '微信': 'WeChat', '電子郵件': 'Email', '更多…': 'More…', '你自己新增的詩歌只會分享歌名，對方需要自行新增。': 'Songs you added yourself are shared by title only; the other person needs to add them.',
        '已複製，請到微信貼上': 'Copied. Paste it in WeChat.', '文字已選取，請用系統的「拷貝」': 'Text selected. Use your device’s Copy command.',
        '貼上朋友分享的整段文字或 pl- 開頭的代碼。': 'Paste the whole message you were sent, or the code starting with pl-.', '歌單代碼': 'Playlist code', '找不到歌單代碼，請貼上朋友分享的整段文字': 'No playlist code found. Please paste the whole message you were sent.',
        '歌單代碼不完整，請重新複製整段文字': 'The playlist code is incomplete. Please copy the whole message again.', '在「合唱分部練唱」的歌單頁按「匯入歌單」，貼上這段文字即可加入：': 'In Choir Part Practice, open Playlists, tap “Import playlist” and paste this text:',
        // 投影片
        '投影片歌詞': 'Slide lyrics', '繁體': 'Traditional', '简体': 'Simplified', '範本：': 'Template: ', '主日敬拜（內建）': 'Sunday worship (built in)', '更換範本…': 'Change template…', '改回內建範本': 'Use the built-in template', '已改回內建範本': 'Now using the built-in template',
        '選擇範本 .pptx 檔': 'Choose a .pptx template', '要讓某段歌詞在投影片上換頁，可在編輯歌詞時於該處單獨寫一行 ---。': 'To start a new slide within a verse, add a line with only --- when editing the lyrics.', '下載 .pptx': 'Download .pptx', '產生中…': 'Creating…',
        '產生投影片時發生問題，請再試一次': 'Something went wrong while creating the slides. Please try again.', '無法讀取這個檔案': 'This file could not be read', '範本沒有更換': 'the template was not changed', '這不是 PowerPoint（.pptx）檔': 'This is not a PowerPoint (.pptx) file',
        '這個 .pptx 檔已損壞': 'This .pptx file is damaged', '不支援的壓縮方式': 'Unsupported compression method', '啟應文維持繁體（照和合本），不轉成簡體。': 'Responsive readings stay in Traditional Chinese.',
        '讀不到內建範本，請確認網路連線後再試一次，或在輸出視窗改用自己的 .pptx 範本': 'The built-in template could not be loaded. Check your connection and try again, or choose your own .pptx template in the export window.',
        '還有一個下載確認視窗沒有關閉，請先處理它': 'Another download prompt is still open. Please close it first.', '這個畫面無法下載檔案。請改用 Safari（iPhone）或 Chrome 開啟詩歌本再下載。': 'Files cannot be downloaded here. Please open this site in Safari (iPhone) or Chrome.',
        '有超過 22 字的句子，投影片上會自動換行。': 'some lines are longer than 22 characters and will wrap on the slide.', '副歌': 'Chorus',
        // 說明頁
        // 離線使用（offline.js）
        '離線使用': 'Use offline', '停止下載': 'Stop downloading', '刪除存下的音色': 'Delete saved sounds', '下載進度': 'Download progress',
        '這個瀏覽器不能把網頁存下來，沒有網路時打不開。': 'This browser cannot save the page, so it will not open without the internet.',
        '手機開著「省流量」，所以沒有把網頁存下來；關掉後再開一次，就會存好。': 'Data saver is on, so the page was not saved. Turn it off and open the page again to save it.',
        '正在把網頁和曲目存到這台裝置…': 'Saving the page and songs to this device…',
        '網頁、曲目和詮釋已經存在這台裝置，沒有網路也能打開。': 'The page, songs and interpretations are saved on this device and open without the internet.',
        '這次沒有把網頁存好，下次有網路時打開會再試一次。': 'The page was not saved this time. It will try again the next time you open it online.',
        '這個瀏覽器不能存音色，播放時要有網路。': 'This browser cannot save sounds, so playing needs the internet.',
        '播過的歌，用到的音會自動存下來。想要每一首都能離線播放，請按上面的下載；換了音色要再下載一次。iPhone 的 Safari 如果很多天沒開這個網站，可能會清掉存下的東西，練唱前請先開一次確認。':
            'The notes used by songs you have played are saved automatically. To play every song offline, use the download above; if you change the sound, download again. Safari on iPhone may clear what is saved if you have not opened this site for many days, so open it once to check before practice.',
        '已停止。存好的部分會留著，下次從這裡接著下載。': 'Stopped. What was saved stays, and the next download continues from here.',
        '這台裝置的空間不夠，沒有全部存好。': 'There is not enough space on this device, so not everything was saved.',
        '下載中斷了。存好的部分會留著，有網路時再按一次就會接著下載。': 'The download was interrupted. What was saved stays; press again when you are online to continue.',
        '已刪除存下的音色。': 'Saved sounds deleted.',
        '關於': 'About', '找歌': 'Finding songs', '搜尋': 'Search', '看譜與移調': 'Score and transposing', '練唱': 'Practicing', '從某一小節練': 'Start from any bar', '排主日歌單': 'Planning a service', '意見回饋': 'Feedback', '資料與備份': 'Data and backup', '版權說明': 'Credits and licenses',
        '當用詩章、頌詞、靈歌，彼此對說，口唱心和地讚美主。': 'Speaking to yourselves in psalms and hymns and spiritual songs, singing and making melody in your heart to the Lord;', '以弗所書 5:19（和合本）': 'Ephesians 5:19 (KJV)',
        '：輸入編號、歌名、作者或歌詞裡的一句話。編號完全相同的排最前，接著是歌名，最後才是只在歌詞裡出現的歌（會顯示命中的那一句）。每一列右邊是這首歌的調性。':
            ': type a number, a title, an author or a line from the lyrics. An exact number comes first, then titles, then songs that match only in the lyrics (the matching line is shown). The key is at the right of each row.',
        '：繁體、簡體、粵語、英語、台語，用語言鍵切換；預設語言跟著裝置語系。雙指開合或 A−／A＋ 調整字級。':
            ': shown in English, the language Handel set. Pinch or tap A−/A+ to change the text size.',
        '：每種語言都能自己修改或補上，隨時可還原原始歌詞。': ': change the lyrics or add your own notes, and restore the original at any time.',
        '：調性、韻律、作詞作曲與相關經文。': ': key, meter, authors and the related Bible passage.', '：每首詩歌可附參考影片連結。': ': each song can have links to reference videos.',
        '：可看原版歌譜圖片，或切到「自動五線譜」：依音樂資料自動排版，會跟著移調（原版歌譜是圖片，維持原調），含休止符、連結線、轉調與換拍號，各聲部用顏色區分（關閉「聲部上色」時，同一譜表上方聲部符桿朝上、下方聲部朝下），播放時金色游標會跟著走。按「簡譜」，每個音加上首調的數字（1 是這個調的 do，小調以 6 為主音）：上方聲部寫在譜表上面、下方聲部寫在下面，數字上下的點是高低八度；移調時數字不變。':
            ': the score is engraved from the music data and follows your transposition, with rests, ties, key changes and time changes. Each part has its own color (with “Color parts” off, the upper part on a staff has stems up and the lower part stems down), and a gold cursor follows the playback. Songs you add can also show the original sheet as a picture, which stays in the original key. Tap “Numbers” to add movable-do numbers to each note (1 is do in the current key; minor keys centre on 6): the upper part’s numbers sit above the staff, the lower part’s below, and dots above or below a number mark the octave. The numbers do not change when you transpose.',
        '：在詩歌頁按練唱設定，或在播放器裡，用 −／＋ 一次移半音，旁邊會顯示移到哪個調。每首歌各自移，換頁時保留；重新開啟詩歌本後回到原調，按「原調」可立刻還原。':
            ': open the practice settings on a song page, or the player, and tap −/+ to move by a semitone; the new key is shown beside it. Each song is transposed separately and stays that way as you move between pages. Songs return to the original key when you reopen the site, or right away if you tap “original key”.',
        '：在「自動五線譜」上點任一小節，就從那一小節開始（停著的時候，按播放才開始）。每一行開頭的小數字是小節號；以弱起開頭的歌，第一個不完整的小節在選單裡寫「弱起」。':
            ': tap any bar on the score to start from it (if the music is stopped, press Play to begin). The small number at the start of each line is the bar number; if a song starts with an incomplete bar, the menus call it “Pickup”.',
        '：在自動五線譜上方選「第幾到第幾小節」，按「反覆這段」，就會一直反覆那幾小節，五線譜上會用淡金色標出範圍；再按一次「取消反覆」。點範圍外的小節或拖動進度條到範圍外，也會取消反覆。只記在這次頁面，不會存下來。':
            ': choose the first and last bar above the score and tap “Loop these bars” to repeat them; the range is shaded light gold on the score. Tap “Stop looping” to end it. Tapping a bar or dragging the position outside the range also ends it. The loop is not saved.',
        '：反覆練唱時按「逐輪加速」，第一輪用七成速度，之後每一輪快一點，第七輪回到你設定的速度，就一直用那個速度。暫停再播會接著原來那一輪；按 ■ 停止、換小節或換歌就從七成重新開始。鎖定螢幕或切到別的 App 時，直接用你設定的速度反覆。':
            ': when looping, tap “Speed up each round” to sing the first round at 70% of your tempo and each round after it a little faster. The seventh round reaches the tempo you set, and the loop stays there. If you pause, you go on from the same round. Stopping (■), choosing other bars or changing songs starts again at 70%. When you lock the screen or switch apps, the loop goes straight to the tempo you set.',
        '：在詩歌頁按練唱設定，或在播放器裡，選 1 小節或 2 小節，按播放時就先敲拍子再開始，第一拍的聲音比較高。弱起的歌會多敲弱起那一小節前面的拍子，數到第一個音為止。反覆練唱時按「每輪預備拍」，每一輪之間也會先敲。選一次就記在這台裝置。':
            ': in the practice settings on a song page, or in the player, choose 1 or 2 bars, and pressing Play counts the beats before the music starts; the first beat of each bar is higher. A song that starts with a pickup also gets the beats before it, up to the first note. When looping, tap “Count-in every round” to count before each round too. Your choice is remembered on this device.',
        '：在播放器裡打開後，鎖定螢幕或切到別的 App 也會繼續播，歌單會接著播下一首。按播放後會先在這台裝置準備，好了會寫在下面；還沒準備好就離開，會先暫停。換速度、音色或聲部時要重新準備。':
            ': turn it on in the player and the music goes on when you lock the screen or switch apps, and a playlist moves on to its next song. After you press Play it first gets ready on this device, and the line below says when it is done. If you leave before then, the music pauses. Changing the tempo, sound or parts means getting ready again.',
        '：在播放器裡按「做成音檔」，會照現在的聲部、音色、速度與移調做成一個檔，可以下載或傳給別人；正在反覆一段時，用你設定的速度，做的是那一段連播 4 次。':
            ': tap “Make audio file” in the player to make a file with the current parts, sound, tempo and key, to download or send. While you are looping some bars, the file holds those bars four times over, at the tempo you set.',
        '：在詩歌頁按「錄下自己」，或在播放器裡按「錄音」，再按「開始錄音」，敲完預備拍就跟著伴奏唱，按「停止」或唱完之後，馬上能聽自己和伴奏合在一起。正在反覆一段時，錄的是那一段，唱一次。請戴耳機，伴奏才不會一起錄進去；藍牙耳機的聲音會慢一點，對不準時按「早一點」或「晚一點」調整。錄音只留在這台裝置，不會上傳，關掉那個畫面就清掉。':
            ': tap “Record yourself” on the song page, or “Record” in the player, then “Start recording”. Wait for the count-in, sing along with the accompaniment, and tap “Stop” or sing to the end to hear yourself together with it. While you are looping some bars, those bars are recorded, sung once. Wear headphones so the accompaniment is not recorded too. Bluetooth headphones add a delay, so if the voice and music are not together, adjust with “My voice earlier” or “Later”. The recording stays on this device, is never uploaded, and is cleared when you close the window.',
        '：在詩歌頁按「看音準」，或在播放器的「看音準」按「打開」，選自己的聲部，再按「開始」跟著伴奏唱。橫條是譜上的音，線是你唱的音，落在橫條上就是準；太高顯示「偏高」，太低顯示「偏低」。平常差半個半音以內都算準，想練得更準，把「一般」改成「嚴格」（四分之一個半音）。差八度不算錯。正在反覆一段時，會一輪一輪練下去。請戴耳機，在安靜的地方唱，不然會把伴奏當成你的聲音。聲音不錄下來，也不上傳。':
            ': tap “Pitch guide” on the song page, or “Open” beside “Pitch guide” in the player. Choose your part, tap “Start” and sing along with the accompaniment. The bars are the written notes and the line is your voice: on the bar means in tune, “Sharp” means too high and “Flat” means too low. Normally anything within half a semitone counts as in tune; for closer practice, change “Normal” to “Strict” (a quarter of a semitone). Singing an octave higher or lower still counts. While you are looping some bars, it goes on round after round. Wear headphones and sing somewhere quiet, or the accompaniment may be taken for your voice. Nothing is recorded or uploaded.',
        '：按「給音」會先彈開頭的和弦；選了「我的聲部」，接著再彈那一部的第一個音。從中間某一小節開始或反覆一段時，給的是那裡的音；移調後給移調後的音。':
            ': tap “Give pitch” to hear the opening chord. If you have chosen “My part”, its first note follows. If you start from a later bar or loop some bars, you hear the notes from there; if the song is transposed, you hear the transposed notes.',
        '：在播放器的「分部練唱」選 S、A、T 或 B，那一部會比較大聲，其他聲部變成小聲的伴奏。選一次就記在這台裝置，換歌也有效；選「不指定」或按「還原聲部」就回到平常的音量。':
            ': under “Part practice” in the player, choose S, A, T or B. That part gets louder and the others become a quiet accompaniment. Your choice is remembered on this device for every song; choose “None” or tap “Reset parts” to go back to normal.',
        '：以每分鐘幾拍設定，可按 −／＋ 或直接輸入數字。每首詩歌各自記住自己的速度，按「原速」即可還原。': ': set in beats per minute with −/+ or by typing a number. Each song remembers its own tempo; tap “Original” to restore it.',
        '：開著時，全曲最後兩小節會漸慢、最後一個和弦拉長、長音後留一口氣、照拍號帶出強弱拍（四拍「強弱次強弱」、三拍「強弱弱」、兩拍「強弱」）、每個聲部自己的強弱也會拉開；聲部之間的音量比例、歌譜和原本的速度設定都不變。預設開啟，可以在播放器裡關掉；練拍子時建議關著。':
            ': when on, the last two bars slow down, the final chord is held, there is a breath after long notes, beats are accented by the time signature (strong–weak–medium–weak in four, strong–weak–weak in three, strong–weak in two), and each part has a wider dynamic range. The balance between parts, the score and your tempo setting stay the same. It is on by default and can be turned off in the player; turn it off when practicing rhythm.',
        '：建立、改名、調整順序。按「編輯歌單」→「＋ 詩歌」可以直接搜尋加歌，不必回「詩歌」頁；也能加入啟應文、禱告、講道等敬拜程序，播放時只播詩歌。可透過 LINE、WhatsApp、微信、電子郵件分享，對方貼上歌單代碼即可匯入，啟應文內容也會一起帶過去。':
            ': create, rename and reorder them. Tap “Edit playlist”, then “+ Songs” to search and add songs without going back to the Songs page. You can also add prayers, the sermon and other items; only songs are played. Share by LINE, WhatsApp, WeChat or email: the other person pastes the playlist code to import it.',
        '：匯入標準 MIDI 檔（每個音軌成為一個聲部；彈和弦的音軌會依音高拆成幾個聲部）、歌譜圖片、多語歌詞與影片連結。': ': import a standard MIDI file (each track becomes a part; tracks with chords are split into parts by pitch), pictures of the sheet music, lyrics and video links.',
        '遇到問題或有建議，請按「填寫回饋」寫下來，再傳給維護者。手機型號、瀏覽器與 App 版本會一起附上，方便找出問題。': 'If you run into a problem or have a suggestion, tap “Write feedback” and send it to the maintainer. Your device type, browser and app version are included to help find the cause.',
        '填寫回饋': 'Write feedback', '歌單、編輯過的歌詞和新增的詩歌都存在這個瀏覽器裡，不會上傳。換裝置或清除瀏覽資料前請先備份。': 'Playlists, edited lyrics and songs you add are stored in this browser and never uploaded. Make a backup before you change devices or clear your browsing data.',
        '匯出備份': 'Export backup', '匯入備份': 'Import backup', '備份內容': 'Backup text', '匯入並取代': 'Import and replace', '或選擇檔案': 'Or choose a file', '備份已匯入': 'Backup imported',
        '貼上備份內容或選擇備份檔。匯入會': 'Paste the backup text or choose a backup file. Importing will', '取代': 'replace', '目前的歌單、歌詞修改與新增的詩歌。': 'your current playlists, lyric edits and added songs.',
        '備份內容不完整，請確認從頭到尾都有複製到。': 'The backup is incomplete. Make sure you copied all of it.', '這不是合唱分部練唱的備份。請貼上從「匯出備份」複製的內容。': 'This is not a backup from this site. Please paste the text copied from “Export backup”.',
        // 意見回饋
        '請寫下遇到的問題或建議，按「複製全部」後傳給維護者。下面的裝置資訊會一起附上，方便找出問題。': 'Describe the problem or suggestion, tap “Copy all” and send it to the maintainer. The device details below are included to help find the cause.',
        '你的回饋': 'Your feedback', '例：在 iPhone 上按播放沒有聲音': 'e.g. No sound when I press Play on my iPhone', '裝置資訊（會一起附上）': 'Device details (included)', '複製全部': 'Copy all', '用 Email 寄出': 'Send by email', '請先寫下你的回饋': 'Please write your feedback first',
        '瀏覽器分頁': 'browser tab', '主畫面 App': 'Home Screen app', '詩歌列表': 'Song list', '歌單列表': 'Playlists', '新增／編輯詩歌': 'Add/edit song',
        // 新增詩歌
        '基本資料': 'Basics', '歌名至少填一種語言。': 'A title is required.', '例：D 大調': 'e.g. D major', '歌名（繁體）': 'Title (Traditional Chinese)', '歌名（简体）': 'Title (Simplified Chinese)', '歌名（English）': 'Title', '例：4/4 拍': 'e.g. 4/4',
        '經文': 'Scripture', '出處': 'Reference', '經文內容': 'Passage', '例：詩篇 23:1': 'e.g. Psalm 23:1', '段落之間空一行。沒有的語言留白即可。': 'Leave a blank line between verses.',
        '音樂（MIDI）': 'Music (MIDI)', '選擇 .mid 檔：每個音軌會成為一個聲部': 'Choose a .mid file: each track becomes a part', '尚未載入音樂。': 'No music loaded yet.', '移除 MIDI': 'Remove MIDI', '速度（每分鐘拍數）': 'Tempo (beats per minute)', '調號': 'Key signature', '無升降': 'No sharps or flats',
        '歌譜圖檔與影片': 'Sheet music and video', '歌譜圖片（可多選，依順序成為各頁）': 'Sheet music pictures (choose several; they become pages in order)', '移除歌譜圖檔': 'Remove sheet music', '參考影片網址': 'Reference video link', '儲存詩歌': 'Save song', '詩歌已儲存': 'Song saved', '已刪除詩歌': 'Song deleted',
        '請至少填一種語言的歌名（繁體、简体或 English）': 'Please enter a title', '影片網址需以 http:// 或 https:// 開頭': 'The video link must start with http:// or https://', '無法讀取圖片，請改用 JPG 或 PNG': 'This picture could not be read. Please use JPG or PNG.', '無法讀取這個 MIDI 檔。': 'This MIDI file could not be read.', '請確認是標準 MIDI（.mid）檔。': 'Please check that it is a standard MIDI (.mid) file.',
        '這不是有效的 MIDI 檔': 'This is not a valid MIDI file', '不支援 SMPTE 時間格式的 MIDI': 'MIDI files with SMPTE timing are not supported', '這個 MIDI 檔裡沒有音符': 'This MIDI file has no notes', '這個檔案裡沒有可以播放的音符': 'This file has no notes to play',
        // 儲存失敗
        '這次的修改不會保存：這個瀏覽器沒有讓詩歌本使用儲存空間（例如私密瀏覽），之前存的歌單也讀不到。關掉頁面前，請到「說明」匯出備份。': 'Changes will not be saved: this browser does not let the site use storage (for example in private browsing), and earlier playlists cannot be read. Export a backup under “Help” before you close the page.',
        '這次的修改不會保存：這個瀏覽器沒有讓合唱分部練唱使用儲存空間（例如私密瀏覽），之前存的歌單也讀不到。關掉頁面前，請到「說明」匯出備份。': 'Changes will not be saved: this browser does not let the site use storage (for example in private browsing), and earlier playlists cannot be read. Export a backup under “Help” before you close the page.',
        '剛才的修改沒有存進這台裝置，可能是儲存空間已滿。關掉頁面前，請到「說明」匯出備份。': 'Your last change was not saved on this device; its storage may be full. Export a backup under “Help” before you close the page.', '沒有存進這台裝置，請到「說明」匯出備份': 'Not saved on this device. Export a backup under “Help”.',
        // 開啟樂譜檔
        '選擇樂譜檔（MusicXML 或 MIDI）': 'Choose a score file (MusicXML or MIDI)', '這個檔案讀不出來': 'This file could not be read', '這不是 MusicXML（.musicxml、.xml、.mxl）或 MIDI（.mid）檔': 'This is not a MusicXML (.musicxml, .xml, .mxl) or MIDI (.mid) file',
        '這個 .mxl 檔裡找不到樂譜': 'No score was found in this .mxl file', '這個 .mxl 檔壞了（不是完整的壓縮檔）': 'This .mxl file is damaged (incomplete archive)', '這個 .mxl 檔壞了': 'This .mxl file is damaged', '這個 .mxl 檔用了不支援的壓縮方式': 'This .mxl file uses an unsupported compression method',
        '這個瀏覽器不能解開 .mxl，請在 MuseScore 改存成未壓縮的 MusicXML（.musicxml）': 'This browser cannot open .mxl files. In MuseScore, export as uncompressed MusicXML (.musicxml) instead.', '樂譜檔的內容壞了，讀不出來': 'The score file is damaged and could not be read',
        '這個 MusicXML 是 timewise 格式，請在 MuseScore 重新匯出（檔案 → 匯出 → MusicXML）': 'This MusicXML is in timewise format. Please export it again from MuseScore (File → Export → MusicXML).', '這不是 MusicXML 樂譜': 'This is not a MusicXML score', '這個樂譜裡沒有聲部': 'This score has no parts', '這個樂譜裡沒有可以播放的音符': 'This score has no notes to play',
        '打擊樂（沒有音高的音）略過': 'percussion (unpitched notes) was skipped',
        // 版權說明（中間夾著連結，照順序一段一段）
        '樂譜：Nicolas Sceaux 依 Chrysander 版（1902）打譜，Mutopia Project，CC BY 4.0。': 'Score: typeset by Nicolas Sceaux from the Chrysander edition (1902), Mutopia Project, CC BY 4.0.',
        '樂譜取自 Mutopia Project 的《彌賽亞》（Nicolas Sceaux 依 Friedrich Chrysander 的德國韓德爾協會版第 45 冊〔1902〕打譜），授權 CC BY 4.0；本站把它轉成分部 MIDI，並加上表情（力度、樂句、速度）。':
            'The score is the Mutopia Project’s Messiah (typeset by Nicolas Sceaux from Friedrich Chrysander’s edition for the German Handel Society, vol. 45, 1902), licensed CC BY 4.0. This site turned it into MIDI by part and added expression (dynamics, phrasing, tempo).',
        '歌詞為 Charles Jennens 的原文（1741，公共領域）。': 'The words are Charles Jennens’s original text (1741, public domain).',
        '人聲取樣：epic-choir（thepok），改作自 VocalSet（Wilkins、Seetharaman、Wahl、Pardo，2018），CC BY 4.0。': 'Voice samples: epic-choir (thepok), adapted from VocalSet (Wilkins, Seetharaman, Wahl, Pardo, 2018), CC BY 4.0.', '其餘取樣與授權見 NOTICE.md。': 'See NOTICE.md for the other samples and licenses.',
        '經文取自《和合本》。': 'Bible passages in the English version are from the King James Version.', '鋼琴音色取自 Alexander Holm 的': 'Piano sounds are from Alexander Holm’s', '，採': ', licensed', '授權': '',
        '授權；管風琴（含踏板，Ivy Audio 的 Simon Dalzell 錄製）、柔和風琴（Renaissance Organ 的 8 呎音栓）、薩克斯風、豎琴、顫音琴音色取自 Versilian Studios 的': '; organ (with pedals, recorded by Simon Dalzell of Ivy Audio), soft organ (8′ stops of a Renaissance Organ), saxophone, harp and vibraphone are from Versilian Studios’',
        '；弦樂（含低音提琴）、定音鼓、長笛、雙簧管、單簧管、低音管、銅管、小號、長號、低音號、定音鼓與鼓組（大鼓、小鼓、銅鈸、鈴鼓、三角鐵）音色取自 Versilian Studios（Sam Gossner）的':
            '; strings (with double bass), flute, oboe, clarinet, bassoon, brass, trumpet, trombone, tuba, timpani and drums (bass drum, snare, cymbals, tambourine, triangle) are from Versilian Studios’ (Sam Gossner)',
        '，採 CC0；殘響的空間取自': ', licensed CC0; the reverb spaces are from',
        '的 St. George’s Episcopal Church（Adam Townsell 錄製）與比利時 Molenbeek-Wersbeek 的 Saint Lawrence Church（小禮拜堂），皆為公有領域；電鋼琴音色取自 Jeff Learman 的':
            ': St. George’s Episcopal Church (recorded by Adam Townsell) and Saint Lawrence Church in Molenbeek-Wersbeek, Belgium (the chapel), both public domain; electric piano is from Jeff Learman’s',
        '（1977 年 Rhodes Mark I），採': ' (a 1977 Rhodes Mark I), licensed', '授權；詩班（啊、嗚）的女高、女低、男高、男低音色取自 thepok 的': '; the choir voices (ah, oo; soprano, alto, tenor, bass) are from thepok’s', '，由': ', adapted from',
        '（Wilkins、Seetharaman、Wahl、Pardo，2018）改作而來，採': ' (Wilkins, Seetharaman, Wahl, Pardo, 2018), licensed', '授權，本站截短、校正音準並補上兩端音域；爵士鼓音色取自 Versilian Studios 與 Karoryfer Samples 的': '; this site shortened them, corrected the tuning and extended the range at both ends; the jazz drum kit is from Versilian Studios and Karoryfer Samples’',
        '，採 CC0，本站混合三支麥克風並調整各鼓音量；木吉他音色取自 FreePats 的': ', licensed CC0; this site mixed its three microphones and adjusted the level of each drum; acoustic guitar is from FreePats’',
        '，採 CC0；法國號（中高音區）與長笛的強奏音色取自愛荷華大學電子音樂工作室（Lawrence Fritts）的': ', licensed CC0; the loud French horn (middle and high range) and flute sounds are from the University of Iowa Electronic Music Studios’ (Lawrence Fritts)',
        '，可自由使用、不設限制；其他樂器音色取自 FluidR3_GM，採': ', free to use without restriction; other instruments are from FluidR3_GM, licensed', '授權，取自': ', via',
        '。以上音色皆經轉檔並調整起音、音量與長音循環。自行匯入的詩歌請確認已取得詞曲或歌譜的使用授權。': '. All of these were converted, with attacks, volume and long-note loops adjusted. For songs you import, please make sure you have permission to use the words, music or sheet music.',
    };
    // 關於（boot.js 的 HYMNAL_ABOUT，一句一句）
    Object.assign(D, {
        '韓德爾《彌賽亞》合唱曲的分部練唱：每個聲部可以單獨聽、把自己的聲部放大，播放時帶有力度起伏、樂句與速度的表情。': 'Practice the choruses of Handel’s Messiah part by part: hear any part alone or make your own part louder, played with dynamics, phrasing and flexible tempo.',
        '畫面右上角可以換詮釋（預設、練唱版、古樂版、室內合唱版、大型合唱版、抒情版），每一套的力度、速度與連音做法不同；換了馬上生效，記在這台裝置。': 'Choose an interpretation at the top right (Default, Rehearsal, Period style, Chamber choir, Large choir, Lyrical). Each has its own dynamics, tempo and phrasing; it takes effect at once and is remembered on this device.',
        '在「詩歌」頁按「開啟樂譜檔」，可以開自己電腦或手機上的 MusicXML（.musicxml、.mxl，例如用 MuseScore 匯出的）或 MIDI（.mid）來分部練唱：檔案只在這台裝置的瀏覽器裡讀，不上傳、也不存起來，重新整理頁面後要再開一次。':
            'On the Songs page, tap “Open a score” to practice from your own MusicXML (.musicxml or .mxl, for example exported from MuseScore) or MIDI (.mid) file. It is read in this browser only, never uploaded or saved, so you need to open it again after reloading the page.',
    });

    /* 夾著歌名、數字的句子：$1 照抄，{1} 再翻一次 */
    const n1 = (n, w) => `${n} ${w}${+n === 1 ? '' : 's'}`;
    const R = [
        [/^音色「(.+)」是即時合成，不用下載。$/, 'The “{1}” sound is generated live, so there is nothing to download.'], [/^音色「(.+)」已經存好，每一首都能離線播放。$/, 'The “{1}” sound is saved. Every song plays offline.'],
        [/^音色「(.+)」：要讓每一首都能離線播放，還要下載約 ([\d.]+) MB。$/, 'To play every song offline with the “{1}” sound, download about $2 MB more.'],
        [/^下載音色（約 ([\d.]+) MB）$/, 'Download sounds (about $1 MB)'], [/^「(.+)」存好了。$/, '“{1}” is saved.'],
        [/^([A-Ga-g][♭♯b#]?) 大調$/, '$1 major'], [/^([A-Ga-g][♭♯b#]?) 小調$/, '$1 minor'], [/^(\d+\/\d+) 拍$/, '$1'],
        [/^調性 (.+)$/, 'Key: {1}'], [/^練唱設定：(.+)$/, 'Practice settings: {1}'], [/^原速 (\d+)$/, 'Original $1'], [/^升 (\d+)$/, 'up $1'], [/^降 (\d+)$/, 'down $1'],
        [/^(.+ [大小]調)（([升降] \d+)：(.+)）$/, '{1} ({2}: {3})'], [/^移調([升降] \d+)，(.+)$/, 'Transposed {1} to {2}'], [/^移調([升降] \d+)$/, 'Transposed {1}'], [/^（?已([升降] \d+)）?$/, 'transposed {1}'],
        [/^共 (\d+) 首詩歌$/, (_, n) => n1(n, 'song')], [/^找到 (\d+) 首$/, (_, n) => `${n1(n, 'song')} found`], [/^播放這 (\d+) 首$/, (_, n) => `Play ${+n === 1 ? 'this song' : `these ${n}`}`],
        [/^找不到符合「(.*)」的詩歌。$/, 'No songs match “$1”.'], [/^(\d+) 首詩歌$/, (_, n) => n1(n, 'song')], [/^(\d+) 首$/, (_, n) => n1(n, 'song')], [/^(\d+) 項程序$/, (_, n) => n1(n, 'item')],
        [/^將《(.+)》加入歌單$/, 'Add “$1” to a playlist'], [/^(播放|暫停|繼續播放|加入|已加入)《(.+)》$/, '{1} “$2”'], [/^上移《(.+)》$/, 'Move “$1” up'], [/^下移《(.+)》$/, 'Move “$1” down'], [/^從歌單移除《(.+)》$/, 'Remove “$1” from the playlist'],
        [/^《(.+)》移到第 (\d+) 項$/, '“$1” moved to position $2'], [/^已移除《(.+)》$/, 'Removed “$1”'], [/^已移除《(.+)》，可以按復原$/, 'Removed “$1”. You can tap Undo.'], [/^已復原《(.+)》$/, 'Restored “$1”'],
        [/^已加入「(.+)」$/, 'Added “$1”'], [/^編輯「(.+)」$/, 'Edit “$1”'], [/^分享「(.+)」$/, 'Share “$1”'], [/^加入詩歌到「(.+)」$/, 'Add songs to “$1”'], [/^這首詩歌已在「(.+)」裡$/, 'This song is already in “$1”'],
        [/^(加入|編輯)(啟應文|禱告|程序)$/, (_, a, k) => `${a === '加入' ? 'Add' : 'Edit'} ${T(k).toLowerCase()}`], [/^刪除「(.+)」？也會從所有歌單中移除，無法復原。$/, 'Delete “$1”? It will also be removed from every playlist. This cannot be undone.'], [/^刪除歌單「(.+)」？歌單裡的詩歌不會被刪除。$/, 'Delete the playlist “$1”? The songs in it are not deleted.'],
        [/^已匯入「(.+)」，(\d+ 首詩歌(?:・\d+ 項程序)?)(?:（(\d+) 首這本詩歌本裡沒有，已略過）)?$/, (_, a, b, c) => `Imported “${a}”: ${T(b)}${c ? ` (${n1(c, 'song')} not found here, skipped)` : ''}`],
        [/^(.+)（沒有歌詞）$/, '{1} (no lyrics)'], [/^編輯(.+)歌詞$/, 'Edit {1} lyrics'], [/^這首詩歌沒有(.+)歌詞（可能受版權限制）。$/, 'This song has no {1} lyrics (possibly for copyright reasons).'], [/^歌譜第 (\d+) 頁(（讀取失敗）)?$/, (_, n, f) => `Sheet music page ${n}${f ? ' (could not load)' : ''}`], [/^開啟(歌譜第 \d+ 頁)$/, 'Open {1}'],
        [/^參考影片 (\d+)$/, 'Reference video $1'], [/^原始 (\d+) 軌$/, (_, n) => `${n1(n, 'original track')}`], [/^(\d+) 軌依音高拆成 (\d+) 個聲部$/, (_, a, b) => `${n1(a, 'track')} split by pitch into ${n1(b, 'part')}`], [/^MIDI 原始 (\d+) 軌：(.+?)。?$/, (_, n, t) => `MIDI has ${n1(n, 'track')}: ${T(t)}.`],
        [/^(.+)・(\d+\/\d+)$/, '{1} · $2'], [/^第 (\d+) 小節$/, 'bar $1'], [/^第 (\d+) 輪，每分鐘 (\d+) 拍$/, 'Round $1, $2 bpm'], [/^已到每分鐘 (\d+) 拍$/, 'Now at $1 bpm'],
        [/^聽到 (\d+) 個音：(.+?)。(?:整體偏([高低])約 (\d+) 音分（一個半音是 100）。)?(?:最偏的是(.+)。)?$/, (_, n, l, d, c, w) => {
            const kind = { 準: 'in tune', 偏高: 'sharp', 偏低: 'flat', 唱到別的音: 'on another note' };
            const all = l.split('、').map(x => x.replace(/^(\D+) (\d+) 個$/, (_a, k, c) => `${c} ${kind[k]}`)).join(', ');
            const far = w ? w.split('、').map(x => x.replace(/^(.+)偏([高低])$/, (_a, b, h) => `${T(b)} (${h === '高' ? 'sharp' : 'flat'})`)).join(', ') : '';
            return `Heard ${n1(n, 'note')}: ${all}.${d ? ` Overall about ${c} cents ${d === '高' ? 'sharp' : 'flat'} (a semitone is 100).` : ''}${far ? ` Furthest off: ${far}.` : ''}`;
        }],
        [/^錄音中 (.+)$/, 'Recording $1'], [/^([+−]?\d+) 毫秒$/, '$1 ms'], [/^《(.+)》反覆的那一段，唱一次。$/, '“{1}”: the bars you are looping, sung once.'],
        [/^《(.+)》從 (\d+:\d+) 開始，唱到哪裡都可以停。$/, '“{1}” from $2. You can stop at any point.'], [/^《(.+)》從頭開始，唱到哪裡都可以停。$/, '“{1}” from the beginning. You can stop at any point.'], [/^按播放，從(.+)開始$/, 'Press Play to start from {1}'], [/^從(.+)開始$/, 'Starting from {1}'], [/^反覆(?:第 (\d+)|(弱起))到第 (\d+) 小節$/, (_, a, p, b) => `Looping ${p ? `the pickup to bar ${b}` : `bars ${a} to ${b}`}`], [/^反覆(第 \d+ 小節|弱起小節)$/, 'Looping {1}'],
        [/^原版歌譜是原調(?: (.+?))?；播放已([升降] \d+)(?:（(.+?)）)?。$/, (_, k, n, to) => `The original sheet is in the original key${k ? ` (${T(k)})` : ''}; playback is transposed ${T(n)}${to ? ` (${T(to)})` : ''}.`],
        [/^正在載入音色… (\d+)%$/, 'Loading sounds… $1%'],
        [/^準備中 (\d+)%，好了之後可以鎖定螢幕$/, 'Getting ready ($1%). You can lock the screen when it is done.'], [/^做好了：(\d+:\d+)，(.+)（(\w+)）$/, 'Done: $1, $2 ($3)'],
        [/^《(.+)》(?:反覆的那一段，連播 (\d+) 次|整首)。照現在的設定做：聲部、音色、速度、移調(、預備拍)?。$/, (_, t, n, c) => `“${T(t)}”, ${n ? `the looped bars, ${n} times over` : 'the whole song'}. Made with your current settings: parts, sound, tempo, key${c ? ', count-in' : ''}.`],
        [/^每分鐘 (\d+) 拍$/, '$1 beats per minute'], [/^第 (\d+)／(\d+) 首$/, '$1 of $2'], [/^我的聲部：(.+)$/, 'My part: {1}'], [/^給音：先是和弦，再來(.+)的第一個音$/, 'Pitch: the chord, then the first note for {1}'], [/^只開 (.+)$/, (_, p) => `Only ${p} on`], [/^只聽：(.+)$/, 'Only: {1}'],
        [/^：在播放器裡點聲部名稱開關該聲部，按旁邊的「獨」（或長按聲部名稱）只聽這一部；「關閉的聲部」選「小聲」，就能留著其他聲部當伴奏。在詩歌頁按練唱設定，再按「分部練唱」也能打開。有伴奏的歌，聲部清單上方多一個「伴奏」：選「只有人聲」練和聲，選「只有伴奏」跟著唱，換歌會沿用，重新開啟後回到「人聲＋伴奏」；伴奏的每一種樂器也能單獨開關。按「調整各聲部音量與音色」可分聲部調音量，並從 (\d+) 種音色中整體或分聲部選擇。預設的「鋼琴（輕量版）」少載輕聲與輪替錄音，手機比較不會因記憶體不足重新載入；新手機或電腦可改選「鋼琴」，力度變化較完整。聲部設定在反覆播放、循環歌單、按 ■ 停止時都會保留，按「還原聲部」才回到預設。$/,
            ': tap a part’s name in the player to turn it on or off, or tap “Solo” beside it (or press and hold the name) to hear only that part. Set “Parts turned off” to “Quiet” to keep the others as accompaniment. You can also get there from the practice settings on a song page. Songs with an accompaniment have an extra “Accompaniment” setting above the list of parts: “Voices only” to practice the harmony, “Accompaniment only” to sing along. It carries over to other songs and goes back to “Voices + accompaniment” when you reopen the app; each accompanying instrument can also be turned on or off by itself. “Adjust volume and sound of each part” sets the volume part by part and offers $1 sounds for the whole choir or a single part. The default “Piano (light)” leaves out the softer recordings and alternate takes so phones do not run out of memory; on a newer phone or a computer, choose “Piano” for a fuller dynamic range. Part settings are kept while repeating, playing a playlist or after ■ Stop, until you tap “Reset parts”.'],
        [/^(.+)較大聲，其他聲部當伴奏；換歌也會記得$/, '{1} is louder, with the other parts as accompaniment. It is remembered for every song.'], [/^只聽(.+)，其他聲部都關了$/, 'Only {1}; the other parts are off'], [/^這首沒有分出(.+)，照平常的音量播放$/, 'This song has no separate {1} part, so it plays at normal volume'], [/^只聽(.+)$/, 'Solo {1}'],
        [/^([^。]+)伴奏沒有畫出來。(.+)$/, (_, a, b) => `The ${T(a).toLowerCase()} accompaniment is not shown. ${T(b)}`],
        [/^音色：(.+)$/, 'Sound: {1}'], [/^(.+) 音量$/, '{1} volume'], [/^(.+) 音色$/, '{1} sound'], [/^真樂器錄音（另有 (\d+) 套力度、輪替錄音會在暫停時補上）$/, 'Real instrument recordings (more loudness levels load while paused: $1)'], [/^載入失敗，改用合成音：(.+)$/, 'Could not load, using synthesized sounds for: {1}'],
        [/^聲部 (\d+)$/, 'Part $1'], [/^聲部 (\d+)（(\d+) 個音）$/, (_, a, b) => `Part ${a} (${n1(b, 'note')})`], [/^(.+)（音色 (\d+)）$/, '{1} (program $2)'], [/^(.+) ([上下])$/, (_, a, b) => `${T(a)} ${b === '上' ? 'upper' : 'lower'}`], [/^(\d+) 個升記號$/, (_, n) => n1(n, 'sharp')], [/^(\d+) 個降記號$/, (_, n) => n1(n, 'flat')],
        [/^已載入 (\d+) 個聲部$/, (_, n) => `${n1(n, 'part')} loaded`], [/^已載入 (\d+) 頁歌譜(。?)$/, (_, n, d) => `${n1(n, 'page')} of sheet music loaded${d ? '.' : ''}`], [/^本機檔案 (.+)$/, 'File on this device: $1'],
        [/^已開啟「(.+)」：([^（）]*(?:（[女男]聲）[^（）]*)*)(?:（(.+)）)?$/, (_, a, b, c) => `Opened “${a}”: ${T(b)}${c ? ` (${T(c)})` : ''}`],
        [/^複製下面的內容，存到記事本、雲端硬碟或寄給自己。大小約 (\d+) KB。$/, 'Copy the text below and keep it in a note, a cloud drive or an email to yourself. About $1 KB.'],
        [/^目前版本：(.+)$/, 'Current version: $1'], [/^版本 (.+)$/, 'Version {1}'], [/^螢幕 (.+)$/, 'Screen $1'], [/^最後畫面：詩歌 (.*)・(.+)$/, 'Last page: song $1, {2}'], [/^最後畫面：歌單 (.+)$/, 'Last page: playlist $1'], [/^最後畫面：(.+)$/, 'Last page: {1}'], [/^(.+) 內建瀏覽器$/, '$1 in-app browser'],
        [/^你正在 (.+) 裡開啟。請改用 (Safari|Chrome) 開啟，才能加到主畫面。$/, 'You opened this inside $1. Open it in $2 to add it to your Home Screen.'],
        [/^共 (\d+) 張，用範本的背景與字型產生(?:；(.+)不產生投影片)?。$/, (_, n, k) => `${n1(n, 'slide')}, using the template’s background and fonts${k ? `. No slides for: ${k.replace(/、/g, ', ')}` : ''}.`], [/^(\d+) 張$/, (_, n) => n1(n, 'slide')], [/^標題：啟應文 (.+)$/, 'Title: Responsive reading $1'], [/^標題：(.+)$/, 'Title: $1'],
        [/^(.+)…（(\d+) 句）$/, '$1… ($2 lines)'], [/^(.+)…（(\d+) 行）$/, (_, a, n) => `${a}… (${n1(n, 'line')})`],
        [/^(.+)：沒有(?:繁體|簡體|簡體或繁體)歌詞，只輸出標題頁。$/, '$1: no Chinese lyrics, so only a title slide is made.'], [/^(.+)：沒有簡體歌詞，這首用繁體。$/, '$1: no Simplified Chinese lyrics, so Traditional is used.'], [/^(.+)：有超過 22 字的句子，投影片上會自動換行。$/, '$1: some lines are longer than 22 characters and will wrap on the slide.'],
        [/^已下載「(.+)」，共 (\d+) 張$/, (_, a, n) => `Downloaded “${a}” (${n1(n, 'slide')})`], [/^已改用範本「(.+)」$/, 'Now using the template “$1”'], [/^範本缺少 (.+)，請改用一般的 .pptx 檔$/, 'The template is missing $1. Please use a regular .pptx file.'], [/^(.+)，範本沒有更換$/, '{1}; the template was not changed'], [/^範本讀取失敗（(\d+)）$/, 'The template could not be loaded ($1)'],
        [/^【(.+)】$/, '[$1]'], [/^(\d+\. .+)（(啟應文|禱告|程序)）$/, '$1 ({2})'], [/^開啟歌單：(.+)$/, 'Open the playlist: $1'],
        [/^([^（）；。・]+)（([^（）]+)）$/, (_, a, b) => { const x = T(a), y = T(b); return x !== a || y !== b ? `${x} (${y})` : _; }],
    ];

    const HAN = /[\u3400-\u9fff・]/;
    const memo = new Map();
    const SPLIT = [[/(?<=。)(?=[^」』）])/, ' '], ['｜', ' | '], ['　', '  '], ['；', '; '], ['・', ' · '], ['、', ', ']];
    function one(s) {
        if (Object.prototype.hasOwnProperty.call(D, s)) return D[s];
        for (const [re, to] of R) {
            const m = re.exec(s);
            if (!m) continue;
            if (typeof to === 'function') { const v = to(...m); if (v !== s) return v; continue; }
            return to.replace(/\$(\d)|\{(\d)\}/g, (_, a, b) => (a ? m[a] : T(m[b])));
        }
        if (/^[^。]+。$/.test(s)) { const k = s.slice(0, -1), v = T(k); if (v !== k) return `${v}.`; }
        for (const [by, join] of SPLIT) {
            const ps = s.split(by);
            if (ps.length < 2) continue;
            const out = ps.map(p => T(p));
            if (out.some((p, i) => p !== ps[i])) return out.filter((p, i) => p || !ps[i]).join(join);
        }
        return s;
    }
    /* 翻一段字：頭尾空白照留；沒有中文就原樣 */
    function T(s) {
        if (typeof s !== 'string' || !s) return s;
        if (!HAN.test(s)) return s;
        let v = memo.get(s);
        if (v !== undefined) return v;
        if (s.includes('\n')) v = s.split('\n').map(T).join('\n');
        else {
            const [, a, k, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
            v = a + one(k) + b;
            if (!/[\u3400-\u9fff]/.test(v)) v = v.replace(/・/g, ' · ');
        }
        if (memo.size > 3000) memo.clear();
        memo.set(s, v);
        return v;
    }
    window.HYMNAL_T = T;

    /* ---------- 畫面 ---------- */
    const ATTRS = ['aria-label', 'title', 'placeholder', 'alt', 'aria-valuetext', 'label', 'content'];
    // 歌詞、經文、使用者打的字不動；自己翻好的語言鍵也不動
    const SKIP = 'script,style,textarea,#lyr,#langBtn,.resp,.itembody';
    function attrs(el) {
        for (const a of ATTRS) {
            const v = el.getAttribute(a);
            if (!v || !HAN.test(v) || el.id === 'langBtn' || (a === 'content' && el.name !== 'description')) continue;
            const t = T(v);
            if (t !== v) el.setAttribute(a, t);
        }
    }
    function text(n) {
        const v = n.data;
        if (!HAN.test(v)) return;
        const p = n.parentElement;
        if (!p || p.closest(SKIP)) return;
        let t = T(v);
        if (n.previousSibling && n.previousSibling.nodeName === 'A') t = t.replace(/^\s+(?=[;,.:])/, '');   // 連結後面的標點不留空格
        if (t !== v) n.data = t;
    }
    function walk(root) {
        if (root.nodeType === 3) { text(root); return; }
        if (root.nodeType !== 1) return;
        attrs(root);
        if (root.namespaceURI === 'http://www.w3.org/2000/svg') return;   // 五線譜有上萬個元素，只看最外層的說明
        for (let c = root.firstChild; c; c = c.nextSibling) walk(c);
    }
    new MutationObserver(ms => {
        for (const m of ms) {
            if (m.type === 'childList') m.addedNodes.forEach(walk);
            else if (m.type === 'attributes') attrs(m.target);
            else text(m.target);
        }
    }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    document.documentElement.lang = 'en';
    walk(document.documentElement);

    /* 曲目資料裡的經文：英文版用欽定本（KJV，公共領域） */
    const KJV = {
        m01: ["Isaiah 40:5 (KJV)", "And the glory of the LORD shall be revealed, and all flesh shall see it together: for the mouth of the LORD hath spoken it."],
        m02: ["Malachi 3:3 (KJV)", "And he shall sit as a refiner and purifier of silver: and he shall purify the sons of Levi, and purge them as gold and silver, that they may offer unto the LORD an offering in righteousness."],
        m03: ["Isaiah 40:9; Isaiah 60:1 (KJV)", "O Zion, that bringest good tidings, get thee up into the high mountain; O Jerusalem, that bringest good tidings, lift up thy voice with strength; lift it up, be not afraid; say unto the cities of Judah, Behold your God!\nArise, shine; for thy light is come, and the glory of the LORD is risen upon thee."],
        m04: ["Isaiah 9:6 (KJV)", "For unto us a child is born, unto us a son is given: and the government shall be upon his shoulder: and his name shall be called Wonderful, Counsellor, The mighty God, The everlasting Father, The Prince of Peace."],
        m05: ["Luke 2:14 (KJV)", "Glory to God in the highest, and on earth peace, good will toward men."],
        m06: ["Matthew 11:30 (KJV)", "For my yoke is easy, and my burden is light."],
        m07: ["John 1:29 (KJV)", "The next day John seeth Jesus coming unto him, and saith, Behold the Lamb of God, which taketh away the sin of the world."],
        m08: ["Isaiah 53:4-5 (KJV)", "Surely he hath borne our griefs, and carried our sorrows: yet we did esteem him stricken, smitten of God, and afflicted. But he was wounded for our transgressions, he was bruised for our iniquities: the chastisement of our peace was upon him; and with his stripes we are healed."],
        m09: ["Isaiah 53:5 (KJV)", "But he was wounded for our transgressions, he was bruised for our iniquities: the chastisement of our peace was upon him; and with his stripes we are healed."],
        m10: ["Isaiah 53:6 (KJV)", "All we like sheep have gone astray; we have turned every one to his own way; and the LORD hath laid on him the iniquity of us all."],
        m11: ["Psalm 22:8 (KJV)", "He trusted on the LORD that he would deliver him: let him deliver him, seeing he delighted in him."],
        m12: ["Psalm 24:7-10 (KJV)", "Lift up your heads, O ye gates; and be ye lift up, ye everlasting doors; and the King of glory shall come in. Who is this King of glory? The LORD strong and mighty, the LORD mighty in battle. Lift up your heads, O ye gates; even lift them up, ye everlasting doors; and the King of glory shall come in. Who is this King of glory? The LORD of hosts, he is the King of glory. Selah."],
        m13: ["Hebrews 1:6 (KJV)", "And again, when he bringeth in the firstbegotten into the world, he saith, And let all the angels of God worship him."],
        m14: ["Psalm 68:11 (KJV)", "The Lord gave the word: great was the company of those that published it."],
        m15: ["Romans 10:18 (KJV)", "But I say, Have they not heard? Yes verily, their sound went into all the earth, and their words unto the ends of the world."],
        m16: ["Psalm 2:3 (KJV)", "Let us break their bands asunder, and cast away their cords from us."],
        m17: ["Revelation 19:6; Revelation 11:15; Revelation 19:16 (KJV)", "And I heard as it were the voice of a great multitude, and as the voice of many waters, and as the voice of mighty thunderings, saying, Alleluia: for the Lord God omnipotent reigneth.\nAnd the seventh angel sounded; and there were great voices in heaven, saying, The kingdoms of this world are become the kingdoms of our Lord, and of his Christ; and he shall reign for ever and ever.\nAnd he hath on his vesture and on his thigh a name written, KING OF KINGS, AND LORD OF LORDS."],
        m18: ["1 Corinthians 15:21-22 (KJV)", "For since by man came death, by man came also the resurrection of the dead. For as in Adam all die, even so in Christ shall all be made alive."],
        m19: ["1 Corinthians 15:57 (KJV)", "But thanks be to God, which giveth us the victory through our Lord Jesus Christ."],
        m20: ["Revelation 5:12-13 (KJV)", "Saying with a loud voice, Worthy is the Lamb that was slain to receive power, and riches, and wisdom, and strength, and honour, and glory, and blessing. And every creature which is in heaven, and on the earth, and under the earth, and such as are in the sea, and all that are in them, heard I saying, Blessing, and honour, and glory, and power, be unto him that sitteth upon the throne, and unto the Lamb for ever and ever."],
        m21: ["Revelation 5:14 (KJV)", "And the four beasts said, Amen. And the four and twenty elders fell down and worshipped him that liveth for ever and ever."],
    };
    window.choirCatalog = songs => {
        for (const s of songs || []) if (KJV[s.id]) s.scripture = { ref: KJV[s.id][0], text: KJV[s.id][1] };
    };
})();
