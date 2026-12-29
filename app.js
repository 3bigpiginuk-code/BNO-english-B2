// 版本：v2026-12-29-d（底稿：v2026-12-21-o）— Batch 4（F15）：接駁 sync.js（window.BNOAppBridge / saveState({ skipSync, replaceAll }) / lastSavedStateSnapshot），完整保留 batch2.js 6 個選填欄位並避免寫覆蓋，修正 DST 跨日 getYesterdayStr()，公開 window.BNO_APP_VERSION 單一版號來源，補齊 SW 註冊閉合尾段
// 更新摘要：
// 1. 完整保留既有核心功能：t1–t6 打卡（t1=鏡前口型＋發音跟讀）、5 分鐘熱身、15 句生活句型、83 項英式自然拼讀、15 個粵語糾音與口型鏡、A/B 對比、雙引擎 MP3/TTS、#backup-modal、離線提示條、漏日友善徽章、「上次停喺邊」續讀記憶與 A1–B2 學習路線圖。
// 2. F15 同步接駁：新增 OPTIONAL_EXTRA_KEYS（lastBackupAt, customPhrases, reviewNotes, listeningLogs, geseTopicNotes, blindQuizStats）驗證保留與磁碟合併保護，防止 app.js saveState() 沖走 batch2.js 直接寫入之資料。
// 3. 新增 window.BNOAppBridge 與 isApplyingRemote 防迴圈保護；套用雲端資料時必傳 { skipSync: true, replaceAll: true }。
// 4. 統一版號來源：window.BNO_APP_VERSION = APP_VERSION（同步更新 #app-version / #backup-version / #hc-version）。

const APP_VERSION = "v2026-12-29-d";
const APP_CACHE_VER = "2026-12-29-d";
if (typeof window !== "undefined") {
  window.BNO_APP_VERSION = APP_VERSION;
}
const HAS_ROADMAP = Boolean(window.ROADMAP_DATA && window.ROADMAP_HELPERS);

// ==========================================
// 1. 學習資料庫（每日清單 / 15句型 / 15音標 / AI指令）
// ==========================================

const DAILY_TASKS = [
  {
    id: "t1",
    period: "晨間喚醒（15 分鐘）",
    mins: 10,
    title: "鏡前口型＋發音跟讀（10 分鐘）",
    desc: "對鏡練習 /θ/、/ð/ 咬舌音與 /æ/、/e/ 母音區分，配合 App 0.75x 慢速跟讀"
  },
  {
    id: "t2",
    period: "晨間喚醒（15 分鐘）",
    mins: 5,
    title: "Super Duolingo 每日單元（5 分鐘）",
    desc: "完成 1 個基礎文法或核心詞彙關卡，維持每日語感與連續紀錄"
  },
  {
    id: "t3",
    period: "日間磨耳朵（20 分鐘）",
    mins: 5,
    title: "Listen A Minute 盲聽抓關鍵字（5 分鐘）",
    desc: "選 1 篇一分鐘短文，不看文字連續聽 2 遍，記下聽得懂的 3 至 5 個單字"
  },
  {
    id: "t4",
    period: "日間磨耳朵（20 分鐘）",
    mins: 15,
    title: "逐字稿影子跟讀 Shadowing（15 分鐘）",
    desc: "對照逐字稿逐句暫停跟讀 3 遍，刻意模仿英式語調高低與字尾連讀"
  },
  {
    id: "t5",
    period: "晚間開口實戰（25 分鐘）",
    mins: 15,
    title: "Gemini Live 句型替換造句（15 分鐘）",
    desc: "貼上 A1 家教指令，挑選今日 2 個核心句型，各自造出 3 個生活句子並糾音"
  },
  {
    id: "t6",
    period: "晚間開口實戰（25 分鐘）",
    mins: 10,
    title: "睡前錯誤覆盤與朗讀（10 分鐘）",
    desc: "請 AI 列出今日最常錯的 3 個發音或文法，大聲朗讀正確英式句子 3 遍"
  }
];

const WARMUP_STEPS = [
  "第 1 分鐘：放鬆下巴，輕吐中央弱讀 /ə/（water, about）與英式滑音 /əʊ/（go, cold）",
  "第 2 分鐘：上下門牙輕夾舌尖 2mm 練 /θ/、/ð/（three, this），按喉嚨確認 /v/、/z/ 振動",
  "第 3 分鐘：拉開長短母音對比——/iː/ vs /ɪ/（sheep/ship）、/æ/ 兩指寬大開口（bad/bed）",
  "第 4 分鐘：舌尖頂上牙齦練暗 L（milk, school），懸空微捲舌練 /r/（right vs light）",
  "第 5 分鐘：手背放嘴前感受字尾氣流，清晰送出 -t/-d/-k/-g 與複數 -s（books, bags）"
];

const WARMUP_WORDS = [
  ["water", "about", "go", "cold"],
  ["three", "this", "very", "zoo"],
  ["sheep", "ship", "bad", "bed"],
  ["milk", "school", "right", "light"],
  ["good", "work", "books", "bags"]
];

const TASK_ACTIONS = {
  t1: { type: "tabs", targets: [{ target: "tab-ipa", label: "前往糾音" }, { target: "tab-phonics", label: "自然拼讀" }] },
  t2: { type: "url", url: "https://www.duolingo.com/", label: "開啟 Duolingo" },
  t3: { type: "url", url: "https://listenaminute.com/", label: "開啟短文" },
  t4: { type: "url", url: "https://listenaminute.com/", label: "開啟逐字稿" },
  t5: { type: "tab", target: "tab-phrases", label: "生活句型" },
  t6: { type: "tab", target: "tab-ai", label: "AI 教練" }
};

const PHRASES = [
  {
    id: 1,
    cat: "supermarket",
    catLabel: "超市採購",
    template: "Excuse me, where can I find {slot}?",
    options: ["the milk", "soy sauce", "the frozen food"],
    zh: "請問［某物品］放在哪裡？",
    tip: "在超市找貨架時，先說 Excuse me 再發問是最道地的英式禮貌。"
  },
  {
    id: 2,
    cat: "supermarket",
    catLabel: "超市採購",
    template: "Could I have {slot}, please?",
    options: ["two carrier bags", "a receipt", "half a kilo of pork"],
    zh: "唔該，我想要［數量＋物品］。",
    tip: "英國購物與點餐一律用 Could I have... 代替直接說 I want...，語氣更客氣。"
  },
  {
    id: 3,
    cat: "supermarket",
    catLabel: "超市採購",
    template: "I'd like to pay by {slot}, please.",
    options: ["card", "contactless", "cash"],
    zh: "我想用［付款方式］付款。",
    tip: "英國超市與商店感應拍卡統稱為 contactless。"
  },
  {
    id: 4,
    cat: "school",
    catLabel: "學校接送",
    template: "I'm here to pick up {slot}.",
    options: ["my son", "my two boys", "my child"],
    zh: "我來接［孩子］放學。",
    tip: "在校門口向老師報到接放學時最標準的開頭句。"
  },
  {
    id: 5,
    cat: "school",
    catLabel: "學校接送",
    template: "My son {slot} today.",
    options: ["is not feeling well", "has a slight fever", "won't be in"],
    zh: "我兒子今天［身體不適／請假］。",
    tip: "致電或發訊息向學校請病假（reporting absence）時非常實用。"
  },
  {
    id: 6,
    cat: "school",
    catLabel: "學校接送",
    template: "What time does {slot} finish?",
    options: ["school", "the after-school club", "parents' evening"],
    zh: "請問［某活動／課堂］幾點結束？",
    tip: "英國學校家長會稱為 parents' evening。"
  },
  {
    id: 7,
    cat: "gp",
    catLabel: "GP 診所",
    template: "I'd like to make an appointment to see {slot}.",
    options: ["a GP", "a nurse", "a doctor for my son"],
    zh: "我想預約看［醫護人員］。",
    tip: "英國家庭醫生簡稱 GP（General Practitioner）。"
  },
  {
    id: 8,
    cat: "gp",
    catLabel: "GP 診所",
    template: "I have had {slot}.",
    options: ["a sore throat for two days", "a bad cough for a week", "a fever since yesterday"],
    zh: "我出現［某症狀］已經持續一段時間了。",
    tip: "用 have had + 症狀 + for + 時間，準確表達症狀持續多久。"
  },
  {
    id: 9,
    cat: "gp",
    catLabel: "GP 診所",
    template: "Do you have anything for {slot}?",
    options: ["a headache", "allergies", "a blocked nose"],
    zh: "請問有沒有治療［某症狀］的成藥？",
    tip: "在 Boots 或社區藥房（Pharmacy）向藥劑師買非處方藥時最實用。"
  },
  {
    id: 10,
    cat: "home",
    catLabel: "居家快遞",
    template: "I have a parcel for {slot}.",
    options: ["number 12", "Mr Wong", "collection"],
    zh: "我有一個給［門牌或姓氏］的包裹。",
    tip: "收取快遞或幫鄰居代收包裹（parcel）時的高頻句。"
  },
  {
    id: 11,
    cat: "home",
    catLabel: "居家快遞",
    template: "Could you leave it {slot}, please?",
    options: ["by the front door", "in the porch", "with my neighbour"],
    zh: "請問可以把它放在［某位置］嗎？",
    tip: "英國住宅前門的小玄關稱為 porch。"
  },
  {
    id: 12,
    cat: "home",
    catLabel: "居家快遞",
    template: "Sorry to bother you, {slot}",
    options: ["is this your bin?", "could you move your car slightly?", "have you seen my parcel?"],
    zh: "不好意思打擾你，［請求內容］。",
    tip: "與英國鄰居溝通垃圾桶（bin）或停車問題時，先說 Sorry to bother you 極有禮貌。"
  },
  {
    id: 13,
    cat: "polite",
    catLabel: "萬用禮貌",
    template: "Sorry, I didn't quite catch that. {slot}",
    options: ["Could you say that again, please?", "Could you speak a bit slower?", "Could you write it down?"],
    zh: "不好意思，我剛才沒聽清楚。［請求重複／放慢］",
    tip: "比直接說 What? 禮貌得多，英國本地人每天都在用。"
  },
  {
    id: 14,
    cat: "polite",
    catLabel: "萬用禮貌",
    template: "I'm still learning English, {slot}.",
    options: ["thank you for your patience", "please bear with me", "sorry for my slow English"],
    zh: "我還在學英語，謝謝你的耐心。",
    tip: "英國人聽到這句通常會立刻放慢語速並給予友善鼓勵，強烈建議優先背熟。"
  },
  {
    id: 15,
    cat: "polite",
    catLabel: "萬用禮貌",
    template: "That's lovely, thank you so much. {slot}",
    options: ["Have a nice day!", "Have a lovely weekend!", "Take care!"],
    zh: "太好了，非常感謝你。祝你有美好的一天！",
    tip: "英國人道別時最常說 lovely 與 Take care。"
  }
];

const IPA_LIST = [
  {
    id: 1,
    group: "fricatives",
    ipa: "1. /θ/ 清咬舌音",
    mistake: "粵語易錯：誤讀成 /f/ 或 /s/（three 讀成 free）",
    tip: "上下門牙輕輕夾住舌尖約 2 毫米，聲帶不振動，只從牙縫吹出氣流。",
    words: [
      { word: "three", phon: "/θriː/", zh: "三" },
      { word: "free", phon: "/friː/", zh: "免費(對比)" },
      { word: "healthy", phon: "/ˈhelθi/", zh: "健康的" }
    ]
  },
  {
    id: 2,
    group: "fricatives",
    ipa: "2. /ð/ 濁咬舌音",
    mistake: "粵語易錯：誤讀成 /d/（this 讀成 dis）",
    tip: "舌尖位置與 /θ/ 相同，但聲帶必須持續振動（喉嚨有麻感）。",
    words: [
      { word: "this", phon: "/ðɪs/", zh: "這個" },
      { word: "mother", phon: "/ˈmʌðə/", zh: "母親" },
      { word: "together", phon: "/təˈɡeðə/", zh: "一起" }
    ]
  },
  {
    id: 3,
    group: "fricatives",
    ipa: "3. /v/ 濁唇齒音",
    mistake: "粵語易錯：誤讀成 /w/（very 讀成 wery）",
    tip: "上門牙輕觸下唇內側，聲帶振動吹氣，雙唇切勿撮圓。",
    words: [
      { word: "very", phon: "/ˈveri/", zh: "非常" },
      { word: "wary", phon: "/ˈweəri/", zh: "謹慎(對比)" },
      { word: "vegetable", phon: "/ˈvedʒtəbl/", zh: "蔬菜" }
    ]
  },
  {
    id: 4,
    group: "fricatives",
    ipa: "4. /z/ 濁齒齦擦音",
    mistake: "粵語易錯：誤讀成清音 /s/（zoo 讀成 soo）",
    tip: "舌尖靠近上牙齦（如讀「絲」），同時聲帶持續振動發出蜜蜂嗡嗡聲。",
    words: [
      { word: "zoo", phon: "/zuː/", zh: "動物園" },
      { word: "please", phon: "/pliːz/", zh: "請" },
      { word: "easy", phon: "/ˈiːzi/", zh: "容易的" }
    ]
  },
  {
    id: 5,
    group: "vowels",
    ipa: "5. /iː/ vs /ɪ/ 長衣 vs 短衣",
    mistake: "粵語易錯：兩者全讀成粵語「衣」音，不分長短",
    tip: "/iː/ 嘴角向兩旁拉緊拉長 2 秒；/ɪ/ 雙唇放鬆、短促急停。",
    words: [
      { word: "sheep", phon: "/ʃiːp/", zh: "羊(長)" },
      { word: "ship", phon: "/ʃɪp/", zh: "船(短)" },
      { word: "eat", phon: "/iːt/", zh: "吃(長)" }
    ]
  },
  {
    id: 6,
    group: "vowels",
    ipa: "6. /æ/ vs /e/ 大開口 vs 小開口",
    mistake: "粵語易錯：兩者全讀成 /e/（bad 讀成 bed）",
    tip: "/æ/ 下巴大幅向下拉開（約兩指寬），嘴角向兩旁咧開；/e/ 僅約一指寬。",
    words: [
      { word: "bad", phon: "/bæd/", zh: "壞(大開)" },
      { word: "bed", phon: "/bed/", zh: "床(小開)" },
      { word: "man", phon: "/mæn/", zh: "男人(大開)" }
    ]
  },
  {
    id: 7,
    group: "vowels",
    ipa: "7. /uː/ vs /ʊ/ 長烏 vs 短烏",
    mistake: "粵語易錯：兩者全讀成粵語「烏」音",
    tip: "/uː/ 雙唇用力撮圓突出並拉長；/ʊ/ 雙唇微圓放鬆、短促收音。",
    words: [
      { word: "food", phon: "/fuːd/", zh: "食物(長)" },
      { word: "foot", phon: "/fʊt/", zh: "腳(短)" },
      { word: "pool", phon: "/puːl/", zh: "泳池(長)" }
    ]
  },
  {
    id: 8,
    group: "vowels",
    ipa: "8. /ɔː/ vs /ɒ/ 英式長圓唇 vs 短圓唇",
    mistake: "粵語易錯：兩者不分長短，缺少英式短促 /ɒ/ 音",
    tip: "/ɔː/ 雙唇收圓拉長；/ɒ/ 口腔打開、雙唇微圓、極短促發出「柯」音。",
    words: [
      { word: "caught", phon: "/kɔːt/", zh: "捉住(長)" },
      { word: "cot", phon: "/kɒt/", zh: "嬰兒床(短)" },
      { word: "spot", phon: "/spɒt/", zh: "地點(短)" }
    ]
  },
  {
    id: 9,
    group: "vowels",
    ipa: "9. /ɑː/ vs /ʌ/ 長啊音 vs 短央元音",
    mistake: "粵語易錯：常把 /ʌ/ 讀成過長的「啊」",
    tip: "/ɑː/ 舌頭放平、口腔大開拉長（英式 r 不捲舌）；/ʌ/ 嘴巴微張短促輕彈。",
    words: [
      { word: "cart", phon: "/kɑːt/", zh: "手推車(長)" },
      { word: "cut", phon: "/kʌt/", zh: "切(短)" },
      { word: "park", phon: "/pɑːk/", zh: "公園(長)" }
    ]
  },
  {
    id: 10,
    group: "liquids",
    ipa: "10. /r/ vs /l/ 捲舌近音 vs 邊音",
    mistake: "粵語易錯：兩者互換誤讀（right 讀成 light）",
    tip: "/r/ 舌尖向後微捲但絕不觸碰上顎；/l/ 則必須用舌尖頂住上牙齦。",
    words: [
      { word: "right", phon: "/raɪt/", zh: "正確" },
      { word: "light", phon: "/laɪt/", zh: "燈光" },
      { word: "rice", phon: "/raɪs/", zh: "米飯" }
    ]
  },
  {
    id: 11,
    group: "liquids",
    ipa: "11. /əʊ/ 英式「歐」雙母音",
    mistake: "粵語易錯：過度重讀開頭的「O」音",
    tip: "純正英式標誌：先從完全放鬆的中央音 /ə/ 開始，再自然滑向圓唇 /ʊ/。",
    words: [
      { word: "go", phon: "/ɡəʊ/", zh: "去" },
      { word: "cold", phon: "/kəʊld/", zh: "寒冷的" },
      { word: "no", phon: "/nəʊ/", zh: "不" }
    ]
  },
  {
    id: 12,
    group: "liquids",
    ipa: "12. /ə/ 中央弱讀音（Schwa）",
    mistake: "粵語易錯：每個音節都讀得太重太滿，或字尾 -er 捲舌",
    tip: "嘴巴完全放鬆，輕輕吐出一聲極短、無重音的「呃」（英式字尾 -er 不捲舌）。",
    words: [
      { word: "water", phon: "/ˈwɔːtə/", zh: "水" },
      { word: "better", phon: "/ˈbetə/", zh: "較好的" },
      { word: "about", phon: "/əˈbaʊt/", zh: "關於" }
    ]
  },
  {
    id: 13,
    group: "finals",
    ipa: "13. 字尾暗 L（Dark L /ɫ/）",
    mistake: "粵語易錯：直接省略或讀成 /w/（milk 讀成 miwk）",
    tip: "發完母音後，舌尖必須向上頂住上門牙背後的牙齦，停頓半秒才收音。",
    words: [
      { word: "milk", phon: "/mɪlk/", zh: "牛奶" },
      { word: "school", phon: "/skuːl/", zh: "學校" },
      { word: "ball", phon: "/bɔːl/", zh: "球" }
    ]
  },
  {
    id: 14,
    group: "finals",
    ipa: "14. 字尾爆破音（-t / -d / -k / -g）",
    mistake: "粵語易錯：受入聲習慣影響，只閉嘴不吐氣，完全沒有尾音",
    tip: "清音 -t/-k 結束時輕吐一小口氣；濁音 -d/-g 結束時聲帶輕震一下。",
    words: [
      { word: "good", phon: "/ɡʊd/", zh: "好的" },
      { word: "work", phon: "/wɜːk/", zh: "工作" },
      { word: "bag", phon: "/bæɡ/", zh: "袋子" }
    ]
  },
  {
    id: 15,
    group: "finals",
    ipa: "15. 字尾變化音（-s / -ed）",
    mistake: "粵語易錯：習慣性完全漏讀複數與過去式字尾音",
    tip: "遇到字尾有 s 或 ed 時，刻意放慢 0.2 秒補上輕微氣流聲或聲帶振動。",
    words: [
      { word: "books", phon: "/bʊks/", zh: "書本(複數)" },
      { word: "bags", phon: "/bæɡz/", zh: "袋子(複數)" },
      { word: "worked", phon: "/wɜːkt/", zh: "工作過" }
    ]
  }
];

const SOS_PHRASES = [
  { en: "Sorry, could you speak more slowly, please?", zh: "不好意思，請你說慢一點好嗎？" },
  { en: "Could you repeat that, please?", zh: "請你再重複一次好嗎？" },
  { en: "How do I say that in British English?", zh: "請問那個詞的英式英語怎麼說？" },
  { en: "Please give me a sentence starter.", zh: "請給我一個開頭句型提示。" }
];

const AI_PROMPTS = [
  {
    title: "1. 核心 A1 慢速英式家教總指令（每日必貼）",
    desc: "設定慢速英式口音、每次只問 1 題，並內建繁體中文救場與即時糾錯。",
    text: `Act as my patient, encouraging British English speaking tutor. My current level is CEFR A1 (complete beginner). Please follow these strict rules during our voice conversation:

1. Accent & Speed: Always use natural British English vocabulary (e.g., GP, trolley, rubbish, queue) and speak slowly, clearly, and warmly.
2. Short Turns: Keep every response very short—maximum 1 to 2 simple sentences, followed by ONE easy question for me to answer.
3. Sentence Frames: Help me build full sentences by giving me a starter frame when needed (e.g., "Try saying: I would like...").
4. Gentle Correction:
   - Grammar: If I make a grammar mistake, repeat my sentence correctly in a natural way, explain why in 5 words or less, and ask me to repeat the correct sentence.
   - Pronunciation: If any word I say sounds unclear or mispronounced, say the word slowly in British English and ask me to repeat it once.
5. Bilingual Safety Net: If I freeze, say "I don't know", or speak in Traditional Chinese, briefly translate the phrase I need into Traditional Chinese and give me the English words to repeat.

Start now by greeting me slowly and asking one simple question about my day.`
  },
  {
    title: "2. 句型替換造句訓練（訓練開口反射）",
    desc: "強迫自己用完整句子表達需求，每次用一個高頻句型造 3 句。",
    text: `Let's practise basic British English sentence frames today. Give me one simple frame like "Could I have..." or "I'd like to...", give me one example, and ask me to make 3 different sentences using it. Correct my pronunciation after each sentence.`
  },
  {
    title: "3. 英國日常生活實戰模擬（超市 / GP / 學校）",
    desc: "模擬英國本地真實場景對話，每次只練一個微情境。",
    text: `Let's do a slow role-play at a UK supermarket checkout (or GP reception / school gate). You play the staff member, and I will be the customer. Speak slowly, use simple A1 British English words, and pause after each line so I can reply.`
  },
  {
    title: "4. 粵語 15 易錯音標「盲測猜字」指令",
    desc: "透過最小對立組（如 sheep vs ship）測試你的發音是否讓本地人聽得準。",
    text: `Act as a British English (RP) pronunciation coach for a native Cantonese speaker. Test me one minimal pair at a time (e.g., "three" vs "free", "sheep" vs "ship", "bad" vs "bed", "milk" vs "Mick"). Say both words slowly first, let me repeat them, and tell me in Traditional Chinese (under 25 words) how to adjust my tongue or lips if they sound unclear. Every 3 pairs, do a blind challenge where I say only ONE word and you guess which one you heard.`
  },
  {
    title: "5. 結束前 2 分鐘總結糾錯（固定收尾）",
    desc: "語音練習結束前貼上，整理當天最常錯的 3 個盲點方便抄筆記。",
    text: `We are finishing today's session. Please list the top 3 grammar or pronunciation mistakes I made today, show the correct British English version, and explain briefly in Traditional Chinese.`
  }
];

// ==========================================
// 1B. 路線圖安全存取輔助（支援無檔降級及 -n 精簡 schema）
// ==========================================

function getTotalTargetHoursSafe() {
  if (HAS_ROADMAP && typeof window.ROADMAP_DATA.totalTargetHours === "number" && window.ROADMAP_DATA.totalTargetHours > 0) {
    return window.ROADMAP_DATA.totalTargetHours;
  }
  return 1460;
}

function getFallbackStage(hours) {
  const h = typeof hours === "number" && Number.isFinite(hours) && hours > 0 ? hours : 0;
  if (h >= 700) return { id: "b2", level: "B2", badgeText: "B2 GESE 7 衝刺", minHours: 700, maxHours: 1460 };
  if (h >= 250) return { id: "b1", level: "B1", badgeText: "B1 敘事進階期", minHours: 250, maxHours: 700 };
  if (h >= 50) return { id: "a2", level: "A2", badgeText: "A2 生活溝通期", minHours: 50, maxHours: 250 };
  return { id: "a1", level: "A1", badgeText: "A1 破冰起步期", minHours: 0, maxHours: 50 };
}

function getCurrentStageProgressSafe(hours) {
  const h = typeof hours === "number" && Number.isFinite(hours) && hours > 0 ? hours : 0;
  const totalTarget = getTotalTargetHoursSafe();
  if (HAS_ROADMAP && typeof window.ROADMAP_HELPERS.getRoadmapStageProgress === "function") {
    const p = window.ROADMAP_HELPERS.getRoadmapStageProgress(h);
    const stage = p && p.stage ? p.stage : getFallbackStage(h);
    const span = Math.max(1, (stage.maxHours || totalTarget) - (stage.minHours || 0));
    return {
      hours: typeof p.hours === "number" ? p.hours : h,
      stage,
      nextStage: p.nextStage || null,
      stagePct: typeof p.stagePct === "number" ? p.stagePct : Math.min(100, Math.max(0, ((h - (stage.minHours || 0)) / span) * 100)),
      overallPct: typeof p.overallPct === "number" ? p.overallPct : Math.min(100, (h / totalTarget) * 100),
      remainingToNext: typeof p.remainingToNext === "number"
        ? p.remainingToNext
        : (p.nextStage ? Math.max(0, p.nextStage.minHours - h) : Math.max(0, totalTarget - h)),
      nextSubMilestone: p.nextSubMilestone || null
    };
  }
  const stage = getFallbackStage(h);
  const span = Math.max(1, stage.maxHours - stage.minHours);
  return {
    hours: h,
    stage,
    nextStage: null,
    stagePct: Math.min(100, Math.max(0, ((h - stage.minHours) / span) * 100)),
    overallPct: Math.min(100, (h / totalTarget) * 100),
    remainingToNext: Math.max(0, stage.maxHours - h),
    nextSubMilestone: null
  };
}

function getStageByIdSafe(stageId) {
  if (!HAS_ROADMAP || !Array.isArray(window.ROADMAP_DATA.stages)) {
    return getFallbackStage(0);
  }
  if (typeof window.ROADMAP_HELPERS.getRoadmapStageById === "function") {
    return window.ROADMAP_HELPERS.getRoadmapStageById(stageId);
  }
  return window.ROADMAP_DATA.stages.find(s => s.id === stageId) || window.ROADMAP_DATA.stages[0];
}

function getEffectiveDailyTasksSafe(baseTasks, stageId) {
  if (HAS_ROADMAP && typeof window.ROADMAP_HELPERS.getEffectiveDailyTasks === "function") {
    return window.ROADMAP_HELPERS.getEffectiveDailyTasks(baseTasks, stageId);
  }
  return baseTasks;
}

function getGateItemsForStage(stage) {
  if (!stage) return [];
  if (Array.isArray(stage.checkGate)) return stage.checkGate;
  if (Array.isArray(stage.gates)) return stage.gates;
  return [];
}

function getRoadmapPromptsSafe(stageFilter, currentStageId) {
  if (!HAS_ROADMAP || !Array.isArray(window.ROADMAP_DATA.stages)) {
    return AI_PROMPTS.map((p, idx) => ({
      id: `base-${idx}`,
      source: "base",
      stageId: "a1",
      levelTag: "共用核心",
      title: p.title,
      desc: p.desc,
      whenToUse: "",
      text: p.text
    }));
  }

  if (stageFilter === "all") {
    const combined = AI_PROMPTS.map((p, idx) => ({
      id: `base-${idx}`,
      source: "base",
      stageId: "all",
      levelTag: "共用核心",
      title: p.title,
      desc: p.desc,
      whenToUse: "",
      text: p.text
    }));
    const extras = typeof window.ROADMAP_HELPERS.getAllExtraPrompts === "function"
      ? window.ROADMAP_HELPERS.getAllExtraPrompts()
      : window.ROADMAP_DATA.stages.flatMap(st => (Array.isArray(st.extraPrompts) ? st.extraPrompts : []).map(ep => ({ ...ep, stageId: st.id })));
    extras.forEach((p, i) => {
      const stageObj = getStageByIdSafe(p.stageId);
      combined.push({
        id: p.id || `${p.stageId || "extra"}-${i}`,
        source: "extra",
        stageId: p.stageId || "",
        levelTag: p.levelTag || (stageObj && stageObj.level) || "進階",
        title: p.title,
        desc: p.desc || "",
        whenToUse: p.whenToUse || "",
        text: p.text
      });
    });
    return combined;
  }

  const targetStageId = stageFilter === "current" ? currentStageId : stageFilter;
  if (typeof window.ROADMAP_HELPERS.getRoadmapPromptsForStage === "function") {
    return window.ROADMAP_HELPERS.getRoadmapPromptsForStage(targetStageId, AI_PROMPTS);
  }

  const stageObj = getStageByIdSafe(targetStageId);
  const refs = Array.isArray(stageObj.promptRefs) ? stageObj.promptRefs : [0, 1, 2, 3, 4];
  const list = [];
  refs.forEach(idx => {
    const p = AI_PROMPTS[idx];
    if (!p) return;
    list.push({
      id: `base-${idx}`,
      source: "base",
      stageId: stageObj.id,
      levelTag: "共用核心",
      title: p.title,
      desc: p.desc,
      whenToUse: "",
      text: p.text
    });
  });
  (Array.isArray(stageObj.extraPrompts) ? stageObj.extraPrompts : []).forEach((p, i) => {
    list.push({
      id: p.id || `${stageObj.id}-extra-${i}`,
      source: "extra",
      stageId: stageObj.id,
      levelTag: p.levelTag || stageObj.level || "進階",
      title: p.title,
      desc: p.desc || "",
      whenToUse: p.whenToUse || "",
      text: p.text
    });
  });
  return list;
}

// ==========================================
// 2. 狀態管理（LocalStorage 持久化儲存＋結構驗證＋Batch 2 欄位保留＋F15 同步接駁）
// ==========================================

const STORAGE_KEY = "bno_b2_english_state_v1";
const VOICE_PREF_KEY = "bno_b2_uk_voice_v1";
const UI_STATE_KEY = "bno_b2_ui_state_v1";
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const STATE_KEYS = ["totalMins", "streak", "lastLitDate", "dailyLog", "phraseStars", "selectedSlots", "phonicsStars", "gateChecks"];
const OPTIONAL_EXTRA_KEYS = [
  "lastBackupAt",
  "customPhrases",
  "reviewNotes",
  "listeningLogs",
  "geseTopicNotes",
  "blindQuizStats"
];

const VALID_TABS = new Set(["tab-daily", "tab-phrases", "tab-phonics", "tab-ipa", "tab-ai", "tab-roadmap"]);
const VALID_PHRASE_CATS = new Set(["all", "supermarket", "school", "gp", "home", "polite"]);
const VALID_IPA_GROUPS = new Set(["all", "fricatives", "vowels", "liquids", "finals"]);
const VALID_PHONICS_TABS = new Set(["letters", "cvc", "digraphs", "magice"]);
const VALID_AI_STAGE_FILTERS = new Set(["current", "a1", "a2", "b1", "b2", "all"]);

function isPlainObject(val) {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function sanitizeJsonValue(val) {
  if (Array.isArray(val)) return val.map(sanitizeJsonValue);
  if (isPlainObject(val)) {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (UNSAFE_KEYS.has(k) || typeof v === "function" || v === undefined) continue;
      out[k] = sanitizeJsonValue(v);
    }
    return out;
  }
  return val;
}

function safeDeepClone(val) {
  try {
    return sanitizeJsonValue(JSON.parse(JSON.stringify(val)));
  } catch {
    return createDefaultState();
  }
}

function escapeHtmlAttr(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function createDefaultState() {
  return {
    totalMins: 0,
    streak: 0,
    lastLitDate: "",
    dailyLog: {},
    phraseStars: {},
    selectedSlots: {},
    phonicsStars: {},
    gateChecks: {}
  };
}

function validateAndNormalizeState(parsed) {
  if (!isPlainObject(parsed)) {
    return { ok: false, error: "最外層必須為 JSON 物件（{ ... }），不可為陣列或純文字" };
  }

  const hasKnownKey = STATE_KEYS.some(key => Object.prototype.hasOwnProperty.call(parsed, key));
  if (!hasKnownKey) {
    return { ok: false, error: "找不到可識別的學習紀錄欄位（如 totalMins、dailyLog）" };
  }

  const clean = createDefaultState();

  if (Object.prototype.hasOwnProperty.call(parsed, "totalMins")) {
    if (typeof parsed.totalMins !== "number" || !Number.isFinite(parsed.totalMins) || parsed.totalMins < 0) {
      return { ok: false, error: "totalMins 必須為大於或等於 0 的數字" };
    }
    clean.totalMins = parsed.totalMins;
  }

  if (Object.prototype.hasOwnProperty.call(parsed, "streak")) {
    if (typeof parsed.streak !== "number" || !Number.isInteger(parsed.streak) || parsed.streak < 0) {
      return { ok: false, error: "streak 必須為大於或等於 0 的整數" };
    }
    clean.streak = parsed.streak;
  }

  if (Object.prototype.hasOwnProperty.call(parsed, "lastLitDate")) {
    if (typeof parsed.lastLitDate !== "string" || (parsed.lastLitDate !== "" && !DATE_KEY_REGEX.test(parsed.lastLitDate))) {
      return { ok: false, error: "lastLitDate 必須為空字串或 YYYY-MM-DD 格式" };
    }
    clean.lastLitDate = parsed.lastLitDate;
  }

  if (Object.prototype.hasOwnProperty.call(parsed, "dailyLog")) {
    if (!isPlainObject(parsed.dailyLog)) {
      return { ok: false, error: "dailyLog 必須為物件" };
    }
    for (const [dateKey, rec] of Object.entries(parsed.dailyLog)) {
      if (UNSAFE_KEYS.has(dateKey)) continue;
      if (!DATE_KEY_REGEX.test(dateKey) || !isPlainObject(rec)) {
        return { ok: false, error: `dailyLog 日期項目「${dateKey}」格式有誤` };
      }
      const cleanRec = { tasks: [], bonusMins: 0 };
      if (Object.prototype.hasOwnProperty.call(rec, "tasks")) {
        if (!Array.isArray(rec.tasks) || !rec.tasks.every(id => typeof id === "string")) {
          return { ok: false, error: `dailyLog[${dateKey}].tasks 必須為字串陣列` };
        }
        cleanRec.tasks = Array.from(new Set(rec.tasks));
      }
      if (Object.prototype.hasOwnProperty.call(rec, "bonusMins")) {
        if (typeof rec.bonusMins !== "number" || !Number.isFinite(rec.bonusMins) || rec.bonusMins < 0) {
          return { ok: false, error: `dailyLog[${dateKey}].bonusMins 必須為大於或等於 0 的數字` };
        }
        cleanRec.bonusMins = rec.bonusMins;
      }
      clean.dailyLog[dateKey] = cleanRec;
    }
  }

  if (Object.prototype.hasOwnProperty.call(parsed, "phraseStars")) {
    if (!isPlainObject(parsed.phraseStars)) {
      return { ok: false, error: "phraseStars 必須為物件" };
    }
    for (const [k, v] of Object.entries(parsed.phraseStars)) {
      if (UNSAFE_KEYS.has(k)) continue;
      if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 2) {
        return { ok: false, error: `phraseStars[${k}] 必須為 0、1 或 2` };
      }
      clean.phraseStars[k] = v;
    }
  }

  if (Object.prototype.hasOwnProperty.call(parsed, "selectedSlots")) {
    if (!isPlainObject(parsed.selectedSlots)) {
      return { ok: false, error: "selectedSlots 必須為物件" };
    }
    for (const [k, v] of Object.entries(parsed.selectedSlots)) {
      if (UNSAFE_KEYS.has(k)) continue;
      if (typeof v !== "string") {
        return { ok: false, error: `selectedSlots[${k}] 必須為字串` };
      }
      clean.selectedSlots[k] = v;
    }
  }

  if (Object.prototype.hasOwnProperty.call(parsed, "phonicsStars")) {
    if (!isPlainObject(parsed.phonicsStars)) {
      return { ok: false, error: "phonicsStars 必須為物件" };
    }
    for (const [k, v] of Object.entries(parsed.phonicsStars)) {
      if (UNSAFE_KEYS.has(k)) continue;
      if (typeof v !== "number" || !Number.isInteger(v) || (v !== 0 && v !== 1)) {
        return { ok: false, error: `phonicsStars[${k}] 必須為 0 或 1` };
      }
      clean.phonicsStars[k] = v;
    }
  }

  if (Object.prototype.hasOwnProperty.call(parsed, "gateChecks")) {
    if (!isPlainObject(parsed.gateChecks)) {
      return { ok: false, error: "gateChecks 必須為物件" };
    }
    for (const [k, v] of Object.entries(parsed.gateChecks)) {
      if (UNSAFE_KEYS.has(k)) continue;
      if (typeof v !== "number" || !Number.isInteger(v) || (v !== 0 && v !== 1)) {
        return { ok: false, error: `gateChecks[${k}] 必須為 0 或 1` };
      }
      clean.gateChecks[k] = v;
    }
  }

  // 安全保留 Batch 1/2 選填欄位（向下相容舊版 JSON 備份，同時絕不誤刪新功能資料）
  if (Object.prototype.hasOwnProperty.call(parsed, "lastBackupAt")) {
    if (parsed.lastBackupAt === null || typeof parsed.lastBackupAt === "string") {
      clean.lastBackupAt = parsed.lastBackupAt;
    }
  }
  ["customPhrases", "reviewNotes", "listeningLogs"].forEach(key => {
    if (Object.prototype.hasOwnProperty.call(parsed, key) && Array.isArray(parsed[key])) {
      clean[key] = sanitizeJsonValue(parsed[key]);
    }
  });
  if (Object.prototype.hasOwnProperty.call(parsed, "geseTopicNotes")) {
    const val = parsed.geseTopicNotes;
    if (isPlainObject(val) || Array.isArray(val) || typeof val === "string") {
      clean.geseTopicNotes = sanitizeJsonValue(val);
    }
  }
  if (Object.prototype.hasOwnProperty.call(parsed, "blindQuizStats") && isPlainObject(parsed.blindQuizStats)) {
    clean.blindQuizStats = sanitizeJsonValue(parsed.blindQuizStats);
  }

  return { ok: true, data: clean };
}

function getTodayStr() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
}

function getYesterdayStr() {
  // 按 Europe/London 日期字面做 UTC 日曆減 1，避免 GMT/BST 夏冬令時切換日跳錯日
  const [y, m, d] = getTodayStr().split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

function getWeeklyActiveDays() {
  if (!isPlainObject(state.dailyLog)) return 0;
  const [y, m, d] = getTodayStr().split("-").map(Number);
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d - i));
    const key = dt.toISOString().slice(0, 10);
    if (getRecordMins(state.dailyLog[key]) >= 15) count++;
  }
  return count;
}

function getTotalActiveDays() {
  if (!isPlainObject(state.dailyLog)) return 0;
  return Object.values(state.dailyLog).filter(rec => getRecordMins(rec) >= 15).length;
}

let storageReadFailed = false;
let storageReadErrorMsg = "";
let isApplyingRemote = false;

function loadState() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (err) {
    storageReadFailed = true;
    storageReadErrorMsg = "瀏覽器限制讀取本地儲存（如無痕模式），目前暫用預設進度";
    console.warn("localStorage.getItem failed:", err);
    return createDefaultState();
  }
  if (!raw) return createDefaultState();
  try {
    const parsed = JSON.parse(raw);
    const result = validateAndNormalizeState(parsed);
    if (!result.ok) {
      storageReadFailed = true;
      storageReadErrorMsg = `原有儲存格式異常（${result.error}），暫用預設進度`;
      console.warn("Stored state validation failed:", result.error);
      return createDefaultState();
    }
    return result.data;
  } catch (err) {
    storageReadFailed = true;
    storageReadErrorMsg = "原有紀錄 JSON 解析失敗，暫用預設進度（未覆寫原資料）";
    console.warn("Failed to parse stored state:", err);
    return createDefaultState();
  }
}

let state = loadState();
let lastSavedStateSnapshot = safeDeepClone(state);

function mergeDiskExtrasIntoState(targetState) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const disk = JSON.parse(raw);
    if (!isPlainObject(disk)) return;
    OPTIONAL_EXTRA_KEYS.forEach(key => {
      if (!Object.prototype.hasOwnProperty.call(disk, key)) return;
      const val = disk[key];
      if (val === undefined) return;
      if (key === "lastBackupAt") {
        if (val === null || typeof val === "string") targetState[key] = val;
      } else if (key === "customPhrases" || key === "reviewNotes" || key === "listeningLogs") {
        if (Array.isArray(val)) targetState[key] = sanitizeJsonValue(val);
      } else if (key === "geseTopicNotes") {
        if (isPlainObject(val) || Array.isArray(val) || typeof val === "string") {
          targetState[key] = sanitizeJsonValue(val);
        }
      } else if (key === "blindQuizStats") {
        if (isPlainObject(val)) targetState[key] = sanitizeJsonValue(val);
      }
    });
  } catch {
    // 忽略磁碟讀取例外，保留現有記憶體狀態
  }
}

function saveState(options = {}) {
  const opts = isPlainObject(options) ? options : {};
  const skipSync = Boolean(opts.skipSync || isApplyingRemote);
  const replaceAll = Boolean(opts.replaceAll);

  if (!replaceAll && !isApplyingRemote) {
    mergeDiskExtrasIntoState(state);
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn("saveState failed:", err);
    showToast("⚠️ 儲存失敗！可能為無痕模式或空間已滿，請先按右上角 💾 複製備份 JSON", 4500);
    return false;
  }

  const prevSnap = lastSavedStateSnapshot;
  lastSavedStateSnapshot = safeDeepClone(state);

  if (!skipSync && typeof window !== "undefined" && window.BNOCloudSync && typeof window.BNOCloudSync.notifyLocalSave === "function") {
    try {
      window.BNOCloudSync.notifyLocalSave(prevSnap, safeDeepClone(lastSavedStateSnapshot));
    } catch (syncErr) {
      console.warn("Cloud sync notify skipped:", syncErr);
    }
  }
  return true;
}

function getTodayRecord() {
  const today = getTodayStr();
  if (!isPlainObject(state.dailyLog)) {
    state.dailyLog = {};
  }
  const existing = state.dailyLog[today];
  if (!isPlainObject(existing)) {
    state.dailyLog[today] = { tasks: [], bonusMins: 0 };
  } else {
    if (!Array.isArray(existing.tasks)) existing.tasks = [];
    if (typeof existing.bonusMins !== "number" || !Number.isFinite(existing.bonusMins) || existing.bonusMins < 0) {
      existing.bonusMins = 0;
    }
  }
  return state.dailyLog[today];
}

function getRecordMins(rec) {
  if (!isPlainObject(rec)) return 0;
  const tasks = Array.isArray(rec.tasks) ? rec.tasks : [];
  const taskMins = tasks.reduce((sum, id) => {
    const t = DAILY_TASKS.find(item => item.id === id);
    return sum + (t ? t.mins : 0);
  }, 0);
  const bonus = (typeof rec.bonusMins === "number" && Number.isFinite(rec.bonusMins) && rec.bonusMins > 0)
    ? rec.bonusMins
    : 0;
  return taskMins + bonus;
}

function calculateTodayMins() {
  return getRecordMins(getTodayRecord());
}

function rollbackTodayFlameIfNeeded(prevMins, nextMins) {
  if (prevMins < 15 || nextMins >= 15) return false;
  const today = getTodayStr();
  if (state.lastLitDate !== today) return false;
  const yesterday = getYesterdayStr();
  const yMins = getRecordMins(isPlainObject(state.dailyLog) ? state.dailyLog[yesterday] : null);
  if (yMins >= 15 || state.streak > 1) {
    state.lastLitDate = yesterday;
    state.streak = Math.max(1, state.streak - 1);
  } else {
    state.lastLitDate = "";
    state.streak = 0;
  }
  return true;
}

function updateStreakAndHeader(options = {}) {
  const opts = isPlainObject(options) ? options : {};
  const today = getTodayStr();
  const yesterday = getYesterdayStr();
  const todayMins = calculateTodayMins();
  const missedStreak = Boolean(state.lastLitDate && state.lastLitDate !== today && state.lastLitDate !== yesterday);

  const prevStreak = state.streak;
  const prevLastLitDate = state.lastLitDate;
  let stateChanged = false;
  if (missedStreak) {
    if (state.streak !== 0) {
      state.streak = 0;
      stateChanged = true;
    }
  }

  if (todayMins >= 15 && state.lastLitDate !== today) {
    state.streak = (state.lastLitDate === yesterday) ? state.streak + 1 : 1;
    state.lastLitDate = today;
    stateChanged = true;
  }
  if (stateChanged && !saveState({ skipSync: Boolean(opts.skipSync || isApplyingRemote) })) {
    state.streak = prevStreak;
    state.lastLitDate = prevLastLitDate;
  }

  const weeklyDays = getWeeklyActiveDays();
  const totalDays = getTotalActiveDays();

  const streakBadgeEl = document.getElementById("streak-badge");
  const streakIconEl = document.getElementById("streak-icon");
  const streakPrefixEl = document.getElementById("streak-prefix");
  const streakCountEl = document.getElementById("streak-count");

  const displayStreak = missedStreak && todayMins < 15 ? 0 : state.streak;
  if (displayStreak > 0) {
    if (streakIconEl) streakIconEl.textContent = "🔥";
    if (streakPrefixEl) streakPrefixEl.classList.add("hidden");
    if (streakCountEl) streakCountEl.textContent = displayStreak;
    if (streakBadgeEl) {
      streakBadgeEl.classList.remove("streak-badge-gentle");
      streakBadgeEl.title = `已連續 ${displayStreak} 天達標｜本週 ${weeklyDays}/7 天｜累積 ${totalDays} 天`;
    }
  } else if (totalDays > 0) {
    if (streakIconEl) streakIconEl.textContent = "📅";
    if (streakPrefixEl) streakPrefixEl.classList.remove("hidden");
    if (streakCountEl) streakCountEl.textContent = totalDays;
    if (streakBadgeEl) {
      streakBadgeEl.classList.add("streak-badge-gentle");
      streakBadgeEl.title = `歡迎返嚟！已累積 ${totalDays} 天｜本週 ${weeklyDays}/7 天，今日夠 15 分鐘即可接返火焰`;
    }
  } else {
    if (streakIconEl) streakIconEl.textContent = "🌱";
    if (streakPrefixEl) streakPrefixEl.classList.add("hidden");
    if (streakCountEl) streakCountEl.textContent = 0;
    if (streakBadgeEl) {
      streakBadgeEl.classList.add("streak-badge-gentle");
      streakBadgeEl.title = "今日完成至少 15 分鐘即可點亮第 1 天火焰";
    }
  }

  document.getElementById("today-mins").textContent = todayMins;

  const pct = Math.min(100, Math.round((todayMins / 60) * 100));
  document.getElementById("today-bar").style.width = `${pct}%`;

  const statusPill = document.getElementById("daily-status");
  if (todayMins >= 60) {
    statusPill.textContent = `🎉 今日 60 分鐘全達成！｜本週 ${weeklyDays}/7 天`;
    statusPill.classList.add("lit");
  } else if (todayMins >= 15) {
    statusPill.textContent = `🔥 已達保底 15 分鐘！｜本週 ${weeklyDays}/7 天`;
    statusPill.classList.add("lit");
  } else if (missedStreak && totalDays > 0) {
    statusPill.textContent = `差 ${15 - todayMins} 分鐘接返｜本週 ${weeklyDays}/7 · 累積 ${totalDays} 天`;
    statusPill.classList.remove("lit");
  } else {
    statusPill.textContent = `距保底還差 ${15 - todayMins} 分鐘｜本週 ${weeklyDays}/7 天`;
    statusPill.classList.remove("lit");
  }

  const hours = state.totalMins / 60;
  const totalTarget = getTotalTargetHoursSafe();
  const progress = getCurrentStageProgressSafe(hours);
  document.getElementById("total-hours").textContent = hours.toFixed(1);
  const totalPct = Math.min(100, (hours / totalTarget) * 100);
  document.getElementById("total-bar").style.width = `${totalPct}%`;

  const levelBadge = document.getElementById("current-level-badge");
  if (levelBadge) {
    levelBadge.textContent = `${progress.stage.badgeText} 🗺️`;
  }
}

// ==========================================
// 2B. 「上次停喺邊」UI 記憶（獨立 key，唔改動備份結構）
// ==========================================

function createDefaultUiState() {
  return {
    activeTab: "tab-daily",
    lastActiveDate: "",
    activePhraseCat: "all",
    activeIpaGroup: "all",
    activePhonicsTab: "letters",
    selectedPhonicsLetter: "s",
    phonicsRate: 0.75,
    activeAiStageFilter: "current",
    lastSpot: null
  };
}

function loadUiState() {
  const base = createDefaultUiState();
  let raw = null;
  try {
    raw = localStorage.getItem(UI_STATE_KEY);
  } catch {
    return base;
  }
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return base;
    if (VALID_TABS.has(parsed.activeTab)) base.activeTab = parsed.activeTab;
    if (typeof parsed.lastActiveDate === "string" && DATE_KEY_REGEX.test(parsed.lastActiveDate)) {
      base.lastActiveDate = parsed.lastActiveDate;
    }
    if (VALID_PHRASE_CATS.has(parsed.activePhraseCat)) base.activePhraseCat = parsed.activePhraseCat;
    if (VALID_IPA_GROUPS.has(parsed.activeIpaGroup)) base.activeIpaGroup = parsed.activeIpaGroup;
    if (VALID_PHONICS_TABS.has(parsed.activePhonicsTab)) base.activePhonicsTab = parsed.activePhonicsTab;
    if (typeof parsed.selectedPhonicsLetter === "string" && /^[a-z]$/.test(parsed.selectedPhonicsLetter)) {
      base.selectedPhonicsLetter = parsed.selectedPhonicsLetter;
    }
    if (parsed.phonicsRate === 1 || parsed.phonicsRate === 0.75) {
      base.phonicsRate = parsed.phonicsRate;
    }
    if (VALID_AI_STAGE_FILTERS.has(parsed.activeAiStageFilter)) {
      base.activeAiStageFilter = parsed.activeAiStageFilter;
    }
    if (isPlainObject(parsed.lastSpot) && VALID_TABS.has(parsed.lastSpot.tab) && typeof parsed.lastSpot.label === "string" && parsed.lastSpot.label.trim()) {
      const s = parsed.lastSpot;
      const cleanSpot = {
        tab: s.tab,
        label: s.label.trim().slice(0, 80),
        at: (typeof s.at === "number" && Number.isFinite(s.at) && s.at > 0) ? s.at : 0
      };
      if (VALID_PHRASE_CATS.has(s.phraseCat)) cleanSpot.phraseCat = s.phraseCat;
      if (typeof s.phraseId === "number" && Number.isInteger(s.phraseId) && s.phraseId >= 1 && s.phraseId <= PHRASES.length) {
        cleanSpot.phraseId = s.phraseId;
      }
      if (VALID_IPA_GROUPS.has(s.ipaGroup)) cleanSpot.ipaGroup = s.ipaGroup;
      if (typeof s.ipaId === "number" && Number.isInteger(s.ipaId) && s.ipaId >= 1 && s.ipaId <= IPA_LIST.length) {
        cleanSpot.ipaId = s.ipaId;
      }
      if (VALID_PHONICS_TABS.has(s.phonicsTab)) cleanSpot.phonicsTab = s.phonicsTab;
      if (typeof s.phonicsItemId === "string" && s.phonicsItemId.trim()) {
        cleanSpot.phonicsItemId = s.phonicsItemId.trim().slice(0, 24);
      }
      base.lastSpot = cleanSpot;
    }
    return base;
  } catch {
    return base;
  }
}

let uiState = loadUiState();

function saveUiState() {
  try {
    localStorage.setItem(UI_STATE_KEY, JSON.stringify(uiState));
    return true;
  } catch {
    return false;
  }
}

function formatSpotTime(ts) {
  if (!ts || !Number.isFinite(ts)) return "";
  const dt = new Date(ts);
  const dateStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(dt);
  const timeStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(dt);
  if (dateStr === getTodayStr()) return `今日 ${timeStr}`;
  if (dateStr === getYesterdayStr()) return `尋日 ${timeStr}`;
  const [, m, d] = dateStr.split("-");
  return `${Number(m)}/${Number(d)} ${timeStr}`;
}

function renderResumeBanner() {
  const card = document.getElementById("resume-card");
  const labelEl = document.getElementById("resume-label");
  const timeEl = document.getElementById("resume-time");
  if (!card || !labelEl || !timeEl) return;

  const spot = uiState.lastSpot;
  if (!spot || !spot.label || spot.tab === "tab-daily") {
    card.classList.add("hidden");
    return;
  }
  labelEl.textContent = spot.label;
  const when = formatSpotTime(spot.at);
  timeEl.textContent = when ? `最後練習：${when}` : "撳「繼續」即刻接返";
  card.classList.remove("hidden");
}

function recordLastSpot(spot) {
  if (!spot || !VALID_TABS.has(spot.tab) || !spot.label) return;
  uiState.lastSpot = {
    ...spot,
    label: String(spot.label).trim().slice(0, 80),
    at: Date.now()
  };
  uiState.lastActiveDate = getTodayStr();
  saveUiState();
  renderResumeBanner();
}

function syncFilterChipGroup(containerId, attrName, value) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;
  wrap.querySelectorAll(".chip").forEach(c => {
    const isAct = c.getAttribute(attrName) === value;
    c.classList.toggle("active", isAct);
    c.setAttribute("aria-pressed", isAct ? "true" : "false");
  });
}

function syncPhonicsRateButtons() {
  document.querySelectorAll("[data-phonics-rate]").forEach(b => {
    const val = Number(b.dataset.phonicsRate) || 0.75;
    const isAct = val === phonicsRate;
    b.classList.toggle("active", isAct);
    b.setAttribute("aria-pressed", isAct ? "true" : "false");
  });
}

let resumeHighlightTimer = null;

function highlightAndScrollTo(el) {
  if (!el) return;
  const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth", block: "center" });
  document.querySelectorAll(".resume-highlight").forEach(node => node.classList.remove("resume-highlight"));
  el.classList.add("resume-highlight");
  clearTimeout(resumeHighlightTimer);
  resumeHighlightTimer = setTimeout(() => {
    el.classList.remove("resume-highlight");
  }, 1800);
}

function goToLastSpot() {
  const spot = uiState.lastSpot;
  if (!spot || !VALID_TABS.has(spot.tab)) return;

  let targetEl = null;

  if (spot.tab === "tab-phrases") {
    let targetCat = VALID_PHRASE_CATS.has(spot.phraseCat) ? spot.phraseCat : activePhraseCat;
    if (spot.phraseId && targetCat !== "all") {
      const p = PHRASES.find(item => item.id === spot.phraseId);
      if (p && p.cat !== targetCat) targetCat = "all";
    }
    activePhraseCat = targetCat;
    uiState.activePhraseCat = targetCat;
    syncFilterChipGroup("phrase-filters", "data-cat", activePhraseCat);
    renderPhrases();
    switchTab("tab-phrases", { skipScroll: true });
    if (spot.phraseId) {
      targetEl = document.querySelector(`[data-phrase-card="${spot.phraseId}"]`);
    }
  } else if (spot.tab === "tab-ipa") {
    let targetGroup = VALID_IPA_GROUPS.has(spot.ipaGroup) ? spot.ipaGroup : activeIpaGroup;
    if (spot.ipaId && targetGroup !== "all") {
      const it = IPA_LIST.find(item => item.id === spot.ipaId);
      if (it && it.group !== targetGroup) targetGroup = "all";
    }
    activeIpaGroup = targetGroup;
    uiState.activeIpaGroup = targetGroup;
    syncFilterChipGroup("ipa-filters", "data-group", activeIpaGroup);
    renderIPA();
    switchTab("tab-ipa", { skipScroll: true });
    if (spot.ipaId) {
      targetEl = document.querySelector(`[data-ipa-card="${spot.ipaId}"]`);
    }
  } else if (spot.tab === "tab-phonics") {
    const targetPTab = VALID_PHONICS_TABS.has(spot.phonicsTab) ? spot.phonicsTab : activePhonicsTab;
    activePhonicsTab = targetPTab;
    uiState.activePhonicsTab = targetPTab;
    if (targetPTab === "letters" && spot.phonicsItemId && PHONICS_LETTERS.some(l => l.ch === spot.phonicsItemId)) {
      selectedPhonicsLetter = spot.phonicsItemId;
      uiState.selectedPhonicsLetter = spot.phonicsItemId;
    }
    syncFilterChipGroup("phonics-filters", "data-pcat", activePhonicsTab);
    renderPhonics();
    switchTab("tab-phonics", { skipScroll: true });
    if (targetPTab === "letters") {
      targetEl = document.querySelector(".letter-detail-card");
    } else if (targetPTab === "cvc" && spot.phonicsItemId) {
      targetEl = document.querySelector(`[data-cvc-card="${spot.phonicsItemId}"]`);
    } else if (targetPTab === "digraphs" && spot.phonicsItemId) {
      targetEl = document.querySelector(`[data-digraph-card="${spot.phonicsItemId}"]`);
    } else if (targetPTab === "magice" && spot.phonicsItemId) {
      targetEl = document.querySelector(`[data-magice-card="${spot.phonicsItemId}"]`);
    }
  } else {
    switchTab(spot.tab, { skipScroll: false });
    return;
  }

  if (targetEl) {
    requestAnimationFrame(() => highlightAndScrollTo(targetEl));
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

// ==========================================
// 3. 英式英語雙引擎（靜態母語 MP3 優先 + 穩定版 en-GB TTS 兜底）
// ==========================================

const AUDIO_BASE_URL = "./audio/phonics";
const AUDIO_MANIFEST_URL = `${AUDIO_BASE_URL}/manifest.json`;

const audioManifest = {
  loaded: false,
  baseUrl: AUDIO_BASE_URL,
  letterPrefix: "",
  wordPrefix: "word-",
  letters: new Set(),
  words: new Set(),
  failedUrls: new Set()
};

const audioBlobUrlCache = new Map();

function buildLetterAudioPath(ch) {
  const key = String(ch || "").toLowerCase();
  return `${audioManifest.baseUrl}/${audioManifest.letterPrefix}${key}.mp3`;
}

function buildWordAudioPath(word) {
  const key = String(word || "").trim().toLowerCase();
  return `${audioManifest.baseUrl}/${audioManifest.wordPrefix}${key}.mp3`;
}

function hasLetterAudio(ch) {
  const key = String(ch || "").toLowerCase();
  if (!key || !audioManifest.letters.has(key)) return false;
  return !audioManifest.failedUrls.has(buildLetterAudioPath(key));
}

function getLetterAudioUrl(ch) {
  const key = String(ch || "").toLowerCase();
  return hasLetterAudio(key) ? buildLetterAudioPath(key) : "";
}

function hasWordAudio(word) {
  const key = String(word || "").trim().toLowerCase();
  if (!key || !/^[a-z]+$/.test(key) || !audioManifest.words.has(key)) return false;
  return !audioManifest.failedUrls.has(buildWordAudioPath(key));
}

function getWordAudioUrl(word) {
  const key = String(word || "").trim().toLowerCase();
  return hasWordAudio(key) ? buildWordAudioPath(key) : "";
}

function hasAnyPhonicsAudio() {
  return audioManifest.letters.size > 0 || audioManifest.words.size > 0;
}

async function loadAudioManifest() {
  try {
    const res = await fetch(`${AUDIO_MANIFEST_URL}?v=${encodeURIComponent(APP_CACHE_VER)}`, { cache: "no-cache" });
    if (!res.ok) return;
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("json")) return;
    const data = await res.json();
    if (!isPlainObject(data)) return;

    if (typeof data.baseUrl === "string" && data.baseUrl.trim()) {
      audioManifest.baseUrl = data.baseUrl.trim().replace(/\/+$/, "");
    }
    if (typeof data.letterPrefix === "string") {
      audioManifest.letterPrefix = data.letterPrefix.trim();
    }
    if (typeof data.wordPrefix === "string") {
      audioManifest.wordPrefix = data.wordPrefix.trim();
    }
    audioManifest.letters.clear();
    audioManifest.words.clear();
    audioManifest.failedUrls.clear();
    if (Array.isArray(data.letters)) {
      data.letters.forEach(item => {
        if (typeof item === "string" && item.trim()) {
          audioManifest.letters.add(item.trim().toLowerCase());
        }
      });
    }
    if (Array.isArray(data.words)) {
      data.words.forEach(item => {
        if (typeof item === "string" && item.trim()) {
          audioManifest.words.add(item.trim().toLowerCase());
        }
      });
    }
    audioManifest.loaded = hasAnyPhonicsAudio();
    renderPhonics();
  } catch {
    // 沒有放置 manifest.json 或離線時，靜默使用 TTS 模式
  }
}

const PHONEME_TTS_FALLBACK = {
  s: "suh", a: "ah", t: "tuh", p: "puh", i: "ih", n: "nuh",
  c: "kuh", k: "kuh", e: "eh", h: "huh", r: "ruh", m: "muh",
  d: "duh", g: "guh", o: "aw", u: "uh", l: "luh", f: "fuh",
  b: "buh", j: "juh", z: "zuh", w: "wuh", v: "vuh", q: "kwuh",
  x: "kuh suh", y: "yuh"
};

let cachedVoices = [];
let selectedVoiceName = "";

try {
  selectedVoiceName = localStorage.getItem(VOICE_PREF_KEY) || "";
} catch {
  selectedVoiceName = "";
}

function getAvailableVoices() {
  if (!("speechSynthesis" in window)) return [];
  const live = window.speechSynthesis.getVoices();
  if (live && live.length > 0) {
    cachedVoices = live;
  }
  return cachedVoices;
}

function scoreUKVoice(v) {
  const name = String(v.name || "");
  let score = 0;
  if (/natural|neural|enhanced|premium/i.test(name)) score += 50;
  if (/google uk english/i.test(name)) score += 40;
  if (/google|british|united kingdom|england|\buk\b/i.test(name)) score += 25;
  if (/serena|daniel|martha|kate|arthur|oliver|libby|sonia|ryan|george|hazel|susan/i.test(name)) score += 15;
  if (v.localService) score += 5;
  return score;
}

function getUKVoices() {
  const all = getAvailableVoices();
  return all
    .filter(v => /^en[-_]gb$/i.test(String(v.lang || "").trim()))
    .sort((a, b) => scoreUKVoice(b) - scoreUKVoice(a));
}

function pickBestUKVoice() {
  const ukVoices = getUKVoices();
  if (!ukVoices.length) return null;
  if (selectedVoiceName) {
    const manual = ukVoices.find(v => v.name === selectedVoiceName);
    if (manual) return manual;
  }
  return ukVoices[0];
}

function loadVoices() {
  getAvailableVoices();
  updatePhonicsVoiceBar();
}
loadVoices();
if ("speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

let abTimer = null;
let blendTimers = [];
let blendWaiters = [];
let blendRunId = 0;
let currentAudio = null;
let activeUtterance = null;
let speechSessionId = 0;

function stopAudioOnly() {
  if (currentAudio) {
    const a = currentAudio;
    currentAudio = null;
    a.onended = null;
    a.onerror = null;
    try {
      a.pause();
      a.currentTime = 0;
    } catch {
      // 忽略瀏覽器音訊重置例外
    }
  }
}

function clearBlendTimers() {
  blendTimers.forEach(id => clearTimeout(id));
  blendTimers = [];
  const pendingWaiters = blendWaiters;
  blendWaiters = [];
  pendingWaiters.forEach(fn => fn(false));
  document.querySelectorAll(".blending-active").forEach(el => el.classList.remove("blending-active"));
}

function clearABTimer() {
  if (abTimer !== null) {
    clearTimeout(abTimer);
    abTimer = null;
  }
  clearBlendTimers();
}

function stopSpeech() {
  blendRunId++;
  speechSessionId++;
  clearABTimer();
  stopAudioOnly();
  activeUtterance = null;
  if ("speechSynthesis" in window) {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
    }
  }
}

function waitBlend(ms, myRun) {
  if (myRun !== blendRunId) return Promise.resolve(false);
  return new Promise(resolve => {
    let settled = false;
    const finish = ok => {
      if (settled) return;
      settled = true;
      blendTimers = blendTimers.filter(x => x !== id);
      blendWaiters = blendWaiters.filter(x => x !== finish);
      resolve(ok);
    };
    const id = setTimeout(() => finish(myRun === blendRunId), ms);
    blendTimers.push(id);
    blendWaiters.push(finish);
  });
}

async function resolveAudioPlaySrc(url) {
  if (audioBlobUrlCache.has(url)) return audioBlobUrlCache.get(url);
  try {
    const res = await fetch(url, { cache: "force-cache" });
    if (!res.ok) {
      if (navigator.onLine !== false) audioManifest.failedUrls.add(url);
      throw new Error(`HTTP ${res.status}`);
    }
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (ct.includes("html")) {
      audioManifest.failedUrls.add(url);
      throw new Error("unexpected html response for audio");
    }
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    audioBlobUrlCache.set(url, blobUrl);
    return blobUrl;
  } catch {
    return url;
  }
}

function applyAudioPlaybackRate(audio, safeRate) {
  try {
    audio.defaultPlaybackRate = safeRate;
    audio.playbackRate = safeRate;
    if ("preservesPitch" in audio) audio.preservesPitch = true;
    else if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = true;
    else if ("mozPreservesPitch" in audio) audio.mozPreservesPitch = true;
  } catch {}
}

function playAudioUrlAsync(url, sessionId, maxMs = 6000, rate = 1.0) {
  return resolveAudioPlaySrc(url).then(playSrc => new Promise((resolve, reject) => {
    if (sessionId !== speechSessionId) {
      resolve(false);
      return;
    }
    if (audioManifest.failedUrls.has(url)) {
      reject(new Error("audio unavailable"));
      return;
    }
    const safeRate = (typeof rate === "number" && Number.isFinite(rate))
      ? Math.min(2.0, Math.max(0.5, rate))
      : 1.0;

    stopAudioOnly();
    const audio = new Audio(playSrc);
    audio.preload = "auto";
    applyAudioPlaybackRate(audio, safeRate);
    audio.addEventListener("loadedmetadata", () => applyAudioPlaybackRate(audio, safeRate), { once: true });
    currentAudio = audio;
    let settled = false;

    const cleanup = () => {
      clearTimeout(safetyTimer);
      audio.onended = null;
      audio.onerror = null;
      if (currentAudio === audio) currentAudio = null;
    };

    const safetyTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      try { audio.pause(); } catch {}
      resolve(sessionId === speechSessionId);
    }, maxMs);

    audio.onended = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(sessionId === speechSessionId);
    };

    audio.onerror = () => {
      if (settled) return;
      settled = true;
      if (playSrc !== url) {
        try { URL.revokeObjectURL(playSrc); } catch {}
        audioBlobUrlCache.delete(url);
      }
      if (navigator.onLine !== false) audioManifest.failedUrls.add(url);
      cleanup();
      reject(new Error("audio load failed"));
    };

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(err => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      });
    }
  }));
}

function runTTSAsync(text, rate = 1.0, sessionId = speechSessionId, maxMs = 5000) {
  return new Promise(resolve => {
    const cleanText = String(text || "").trim();
    if (!cleanText || sessionId !== speechSessionId) {
      resolve(false);
      return;
    }
    if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      showToast("此瀏覽器不支援語音朗讀，請使用 Chrome 或 Safari");
      resolve(false);
      return;
    }

    const synth = window.speechSynthesis;
    const safeRate = (typeof rate === "number" && Number.isFinite(rate))
      ? Math.min(2.0, Math.max(0.5, rate))
      : 1.0;

    // 依句長動態放寬逾時上限，避免生活句型／SOS 長句被 5 秒提早截斷
    const effectiveMaxMs = Math.max(maxMs, Math.ceil((cleanText.length * 130 + 2500) / safeRate));

    const utter = new SpeechSynthesisUtterance(cleanText);
    const ukVoice = pickBestUKVoice();
    utter.lang = (ukVoice && ukVoice.lang) ? ukVoice.lang : "en-GB";
    if (ukVoice) utter.voice = ukVoice;
    utter.rate = safeRate;
    utter.pitch = 1.0;

    let settled = false;
    let safetyTimer = null;

    const finish = ok => {
      if (settled) return;
      settled = true;
      if (safetyTimer !== null) clearTimeout(safetyTimer);
      utter.onend = null;
      utter.onerror = null;
      if (activeUtterance === utter) activeUtterance = null;
      resolve(Boolean(ok) && sessionId === speechSessionId);
    };

    utter.onend = () => finish(true);
    utter.onerror = evt => {
      const code = evt && evt.error;
      if (code && code !== "canceled" && code !== "interrupted") {
        console.warn("TTS error:", code);
      }
      finish(false);
    };

    // 保留參照，防 Chrome GC 中途吞音
    activeUtterance = utter;

    safetyTimer = setTimeout(() => {
      if (activeUtterance === utter && (synth.speaking || synth.pending)) {
        try { synth.cancel(); } catch {}
      }
      finish(false);
    }, effectiveMaxMs);

    try {
      // 同步觸發 speak()，保留 iOS Safari 點擊發音權限
      if (synth.paused) {
        try { synth.resume(); } catch {}
      }
      synth.speak(utter);
    } catch (err) {
      console.warn("speechSynthesis.speak failed:", err);
      finish(false);
    }
  });
}

async function speakUKAsync(text, rate = 1.0, options = {}) {
  const {
    audioUrl = "",
    fallbackText = "",
    fallbackRate = null,
    maxMs = 5000,
    keepBlend = false,
    expectedRunId = null
  } = options;

  if (!keepBlend) {
    stopSpeech();
  } else {
    speechSessionId++;
    stopAudioOnly();
    activeUtterance = null;
    if ("speechSynthesis" in window && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
      window.speechSynthesis.cancel();
    }
  }

  const mySession = speechSessionId;
  if (expectedRunId !== null && expectedRunId !== blendRunId) return false;

  const autoWordUrl = !audioUrl && /^[a-z]+$/i.test(String(text || "").trim())
    ? getWordAudioUrl(text)
    : "";
  const targetUrl = audioUrl || autoWordUrl;

  if (targetUrl) {
    try {
      const ok = await playAudioUrlAsync(targetUrl, mySession, maxMs, rate);
      if (expectedRunId !== null && expectedRunId !== blendRunId) return false;
      return ok;
    } catch {
      if (mySession !== speechSessionId) return false;
      if (expectedRunId !== null && expectedRunId !== blendRunId) return false;
      updatePhonicsVoiceBar();
    }
  }

  const ttsText = targetUrl && fallbackText ? fallbackText : text;
  const ttsRate = targetUrl && fallbackRate !== null ? fallbackRate : rate;
  const ok = await runTTSAsync(ttsText, ttsRate, mySession, maxMs);
  if (expectedRunId !== null && expectedRunId !== blendRunId) return false;
  return ok;
}

function speakUK(text, rate = 1.0, audioUrl = "") {
  speakUKAsync(text, rate, { audioUrl, keepBlend: false }).catch(err => {
    console.warn("speakUK failed:", err);
  });
}

function speakPhonemeAsync(ch, options = {}) {
  const key = String(ch || "").toLowerCase();
  const fallbackText = PHONEME_TTS_FALLBACK[key] || key;
  const url = getLetterAudioUrl(key);
  if (url) {
    const targetRate = typeof options.rate === "number" ? options.rate : phonicsRate;
    const scaledMaxMs = Math.max(options.maxMs || 1800, Math.ceil(1800 / Math.max(0.5, targetRate)));
    return speakUKAsync(key, targetRate, {
      audioUrl: url,
      fallbackText,
      fallbackRate: 0.92,
      maxMs: scaledMaxMs,
      keepBlend: Boolean(options.keepBlend),
      expectedRunId: options.expectedRunId ?? null
    });
  }
  return speakUKAsync(fallbackText, 0.92, {
    maxMs: options.maxMs || 1300,
    keepBlend: Boolean(options.keepBlend),
    expectedRunId: options.expectedRunId ?? null
  });
}

function speakPhoneme(ch) {
  speakPhonemeAsync(ch, { keepBlend: false }).catch(err => {
    console.warn("speakPhoneme failed:", err);
  });
}

function showToast(msg, duration = 2200) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, duration);
}

// ==========================================
// 4. 分頁渲染與互動綁定
// ==========================================

let lastRenderedDate = getTodayStr();
let activeAiStageFilter = uiState.activeAiStageFilter || "current";
let selectedRoadmapStageId = "";

function syncDayRollover() {
  const currentToday = getTodayStr();
  if (currentToday !== lastRenderedDate) {
    lastRenderedDate = currentToday;
    renderChecklist();
    updateStreakAndHeader();
    renderResumeBanner();
    renderRoadmap();
    return true;
  }
  return false;
}

function renderChecklist() {
  const container = document.getElementById("checklist-container");
  lastRenderedDate = getTodayStr();
  const rec = getTodayRecord();
  const currentStage = getCurrentStageProgressSafe(state.totalMins / 60).stage;
  const activeTasks = getEffectiveDailyTasksSafe(DAILY_TASKS, currentStage.id);

  const minPlanEl = document.getElementById("daily-minplan-hint");
  if (minPlanEl) {
    if (currentStage && currentStage.minPlan && currentStage.minPlan.steps) {
      const mpTitle = escapeHtmlAttr(currentStage.minPlan.title || "保底版");
      const mpMins = currentStage.minPlan.mins ? `（${escapeHtmlAttr(currentStage.minPlan.mins)}）` : "";
      const mpSteps = escapeHtmlAttr(currentStage.minPlan.steps);
      minPlanEl.innerHTML = `<div class="roadmap-minplan-title">${escapeHtmlAttr(currentStage.badgeText)}・${mpTitle}${mpMins}</div><div class="roadmap-minplan-steps">${mpSteps}</div>`;
      minPlanEl.classList.remove("hidden");
    } else {
      minPlanEl.classList.add("hidden");
      minPlanEl.innerHTML = "";
    }
  }

  container.innerHTML = activeTasks.map(task => {
    const isDone = rec.tasks.includes(task.id);
    return `
      <div class="task-item ${isDone ? "checked" : ""}" data-id="${escapeHtmlAttr(task.id)}">
        <div class="task-checkbox">${isDone ? "✓" : ""}</div>
        <div class="task-body">
          <div class="task-meta">
            <span>${escapeHtmlAttr(task.period)}</span>
            <span>+${task.mins} 分鐘</span>
          </div>
          <div class="task-title">${escapeHtmlAttr(task.title)}</div>
          <div class="task-desc">${escapeHtmlAttr(task.desc)}</div>
          ${(() => {
            const act = TASK_ACTIONS[task.id];
            if (!act) return "";
            if (act.type === "tabs" && Array.isArray(act.targets)) {
              return `<div class="task-quick-actions">${act.targets.map(item => `<button type="button" class="btn-mini" data-go-tab="${item.target}">${item.label} →</button>`).join("")}</div>`;
            }
            if (act.type === "tab") {
              return `<div class="task-quick-actions"><button type="button" class="btn-mini" data-go-tab="${act.target}">${act.label} →</button></div>`;
            }
            return `<div class="task-quick-actions"><a class="btn-mini task-ext-link" href="${act.url}" target="_blank" rel="noopener noreferrer" data-ext-link="1">${act.label} ↗</a></div>`;
          })()}
        </div>
      </div>
    `;
  }).join("");

  container.querySelectorAll("[data-go-tab]").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      switchTab(btn.dataset.goTab);
    });
  });

  container.querySelectorAll("[data-ext-link]").forEach(link => {
    link.addEventListener("click", e => {
      e.stopPropagation();
    });
  });

  const warmupDoneBtn = document.getElementById("btn-warmup-done");
  if (warmupDoneBtn) {
    if (!rec.tasks.includes("t1")) {
      warmupDoneBtn.textContent = "✓ 完成 (記 t1 +10分)";
      warmupDoneBtn.title = "自動勾選今日 t1 任務（+10 分鐘，防重複計時）";
    } else {
      warmupDoneBtn.textContent = "✓ 完成 (+5分)";
      warmupDoneBtn.title = "t1 已完成，改為額外記錄 5 分鐘鏡前熱身（可用 -5分 撤銷）";
    }
  }

  const bonusBtn = document.getElementById("btn-bonus-mins");
  if (bonusBtn && bonusBtn.parentNode) {
    let undoBtn = document.getElementById("btn-bonus-undo");
    if (rec.bonusMins >= 5) {
      if (!undoBtn) {
        undoBtn = document.createElement("button");
        undoBtn.type = "button";
        undoBtn.id = "btn-bonus-undo";
        undoBtn.className = "btn-mini";
        undoBtn.title = "撤銷 5 分鐘手動加時紀錄";
        undoBtn.textContent = "-5分";
        undoBtn.addEventListener("click", () => {
          syncDayRollover();
          const liveRec = getTodayRecord();
          const curBonus = liveRec.bonusMins || 0;
          if (curBonus <= 0) return;
          const delta = Math.min(5, curBonus);
          const prevTodayMins = getRecordMins(liveRec);
          const prevTotalMins = state.totalMins;
          const prevStreak = state.streak;
          const prevLastLitDate = state.lastLitDate;
          liveRec.bonusMins = curBonus - delta;
          state.totalMins = Math.max(0, state.totalMins - delta);
          const rolledBack = rollbackTodayFlameIfNeeded(prevTodayMins, getRecordMins(liveRec));
          if (!saveState()) {
            liveRec.bonusMins = curBonus;
            state.totalMins = prevTotalMins;
            state.streak = prevStreak;
            state.lastLitDate = prevLastLitDate;
            return;
          }
          renderChecklist();
          updateStreakAndHeader();
          renderRoadmap();
          showToast(rolledBack ? `↺ 已撤銷 ${delta} 分鐘加時，火焰已同步回滾` : `↺ 已撤銷 ${delta} 分鐘手動加時`);
        });
        bonusBtn.parentNode.appendChild(undoBtn);
      }
    } else if (undoBtn) {
      undoBtn.remove();
    }
  }

  container.querySelectorAll(".task-item").forEach(el => {
    el.addEventListener("click", () => {
      if (syncDayRollover()) {
        showToast("📅 已跨日，今日清單已更新為新一天", 3000);
        return;
      }
      const liveRec = getTodayRecord();
      const id = el.dataset.id;
      const task = DAILY_TASKS.find(t => t.id === id);
      if (!task) return;
      const prevTodayMins = getRecordMins(liveRec);
      const prevTotalMins = state.totalMins;
      const prevTasks = [...liveRec.tasks];
      const prevStreak = state.streak;
      const prevLastLitDate = state.lastLitDate;
      const idx = liveRec.tasks.indexOf(id);
      let saved = false;
      let flameRolledBack = false;
      if (idx === -1) {
        liveRec.tasks.push(id);
        state.totalMins += task.mins;
        saved = saveState();
        if (saved) {
          showToast(`✅ 完成任務！+${task.mins} 分鐘`);
        } else {
          liveRec.tasks = prevTasks;
          state.totalMins = prevTotalMins;
        }
      } else {
        liveRec.tasks.splice(idx, 1);
        state.totalMins = Math.max(0, state.totalMins - task.mins);
        flameRolledBack = rollbackTodayFlameIfNeeded(prevTodayMins, getRecordMins(liveRec));
        saved = saveState();
        if (!saved) {
          liveRec.tasks = prevTasks;
          state.totalMins = prevTotalMins;
          state.streak = prevStreak;
          state.lastLitDate = prevLastLitDate;
        } else if (flameRolledBack) {
          showToast("↺ 已取消任務，今日不足 15 分鐘已同步回滾火焰");
        }
      }
      renderChecklist();
      updateStreakAndHeader();
      renderRoadmap();
    });
  });
}

const WARMUP_TOTAL_SECONDS = 300;
let timerSeconds = WARMUP_TOTAL_SECONDS;
let timerInterval = null;
let timerEndAt = null;

function stopTimerInterval() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function updateTimerUI() {
  const m = String(Math.floor(timerSeconds / 60)).padStart(2, "0");
  const s = String(timerSeconds % 60).padStart(2, "0");
  document.getElementById("warmup-timer").textContent = `${m}:${s}`;

  const elapsed = WARMUP_TOTAL_SECONDS - timerSeconds;
  const stepIdx = Math.min(4, Math.floor(elapsed / 60));
  const guideEl = document.getElementById("warmup-step-text");
  guideEl.textContent = WARMUP_STEPS[stepIdx];

  let wordsBar = document.getElementById("warmup-words-bar");
  if (!wordsBar) {
    wordsBar = document.createElement("div");
    wordsBar.id = "warmup-words-bar";
    wordsBar.className = "sub-options warmup-words-bar";
    guideEl.insertAdjacentElement("afterend", wordsBar);
  }
  if (wordsBar.dataset.step !== String(stepIdx)) {
    wordsBar.dataset.step = String(stepIdx);
    const words = WARMUP_WORDS[stepIdx] || [];
    wordsBar.innerHTML = words.map(w =>
      `<button type="button" class="sub-pill" data-warmup-word="${w}">🔊 ${w}</button>`
    ).join("");
    wordsBar.querySelectorAll("[data-warmup-word]").forEach(btn => {
      btn.addEventListener("click", () => {
        speakUK(btn.dataset.warmupWord, 0.75);
      });
    });
  }
}

function completeWarmupTimer() {
  stopTimerInterval();
  timerEndAt = null;
  timerSeconds = 0;
  document.getElementById("btn-timer-toggle").textContent = "▶ 開始熱身";
  updateTimerUI();
  showToast("🎉 5 分鐘熱身完成！記得按右側「完成」打卡");
}

function syncTimerFromClock() {
  if (timerEndAt === null) return;
  const remaining = Math.max(0, Math.ceil((timerEndAt - Date.now()) / 1000));
  timerSeconds = remaining;
  if (remaining <= 0) {
    completeWarmupTimer();
  } else {
    updateTimerUI();
  }
}

document.getElementById("btn-timer-toggle").addEventListener("click", () => {
  const btn = document.getElementById("btn-timer-toggle");
  if (timerEndAt !== null) {
    syncTimerFromClock();
    if (timerEndAt === null) return;
    stopTimerInterval();
    timerEndAt = null;
    btn.textContent = "▶ 繼續熱身";
    updateTimerUI();
  } else {
    if (timerSeconds <= 0) timerSeconds = WARMUP_TOTAL_SECONDS;
    timerEndAt = Date.now() + timerSeconds * 1000;
    btn.textContent = "⏸ 暫停";
    updateTimerUI();
    stopTimerInterval();
    timerInterval = setInterval(syncTimerFromClock, 500);
  }
});

document.getElementById("btn-timer-reset").addEventListener("click", () => {
  stopTimerInterval();
  timerEndAt = null;
  timerSeconds = WARMUP_TOTAL_SECONDS;
  document.getElementById("btn-timer-toggle").textContent = "▶ 開始熱身";
  updateTimerUI();
});

document.getElementById("btn-warmup-done").addEventListener("click", () => {
  syncDayRollover();
  const rec = getTodayRecord();
  const prevTasks = [...rec.tasks];
  const prevBonusMins = rec.bonusMins || 0;
  const prevTotalMins = state.totalMins;

  if (!rec.tasks.includes("t1")) {
    const t1 = DAILY_TASKS.find(t => t.id === "t1");
    const addMins = t1 ? t1.mins : 10;
    rec.tasks.push("t1");
    state.totalMins += addMins;
    const saved = saveState();
    if (!saved) {
      rec.tasks = prevTasks;
      state.totalMins = prevTotalMins;
    } else {
      showToast(`🪞 熱身完成！已自動勾選 t1 任務 (+${addMins} 分鐘，防重複計時)`);
    }
  } else {
    rec.bonusMins = prevBonusMins + 5;
    state.totalMins += 5;
    const saved = saveState();
    if (!saved) {
      rec.bonusMins = prevBonusMins;
      state.totalMins = prevTotalMins;
    } else {
      showToast("🪞 已額外記錄 5 分鐘鏡前熱身 (+5 分鐘，可用「-5分」撤銷)");
    }
  }
  renderChecklist();
  updateStreakAndHeader();
  renderRoadmap();
});

document.getElementById("btn-bonus-mins").addEventListener("click", () => {
  syncDayRollover();
  const rec = getTodayRecord();
  const prevBonusMins = rec.bonusMins || 0;
  const prevTotalMins = state.totalMins;
  rec.bonusMins = prevBonusMins + 10;
  state.totalMins += 10;
  const saved = saveState();
  if (!saved) {
    rec.bonusMins = prevBonusMins;
    state.totalMins = prevTotalMins;
  } else {
    showToast("🌟 已記錄 10 分鐘額外聽說練習（可用「-5分」撤銷）");
  }
  renderChecklist();
  updateStreakAndHeader();
  renderRoadmap();
});

let activePhraseCat = uiState.activePhraseCat;

function recordPhraseSpot(id) {
  const p = PHRASES.find(item => item.id === id);
  if (!p) return;
  recordLastSpot({
    tab: "tab-phrases",
    phraseCat: activePhraseCat,
    phraseId: p.id,
    label: `生活句型・#${p.id} ${p.catLabel}`
  });
}

function renderPhrases() {
  const container = document.getElementById("phrases-container");
  const filtered = activePhraseCat === "all"
    ? PHRASES
    : PHRASES.filter(p => p.cat === activePhraseCat);

  const starLabels = ["☆ 未學", "⭐ 跟讀中", "🌟 已實戰開口"];
  const masteredTotal = Object.values(state.phraseStars).filter(v => v === 2).length;
  document.getElementById("mastered-count").textContent = masteredTotal;

  container.innerHTML = filtered.map(p => {
    const currentSlot = state.selectedSlots[p.id] || p.options[0];
    const displayHTML = p.template.replace(
      "{slot}",
      `<span class="slot-highlight">${escapeHtmlAttr(currentSlot)}</span>`
    );
    const fullSentence = p.template.replace("{slot}", currentSlot);
    const starLevel = state.phraseStars[p.id] || 0;

    const optionsHTML = p.options.map(opt => `
      <button type="button" class="sub-pill ${opt === currentSlot ? "selected" : ""}" data-id="${p.id}" data-opt="${escapeHtmlAttr(opt)}">
        ${escapeHtmlAttr(opt)}
      </button>
    `).join("");

    return `
      <div class="card" data-phrase-card="${p.id}">
        <div class="card-header">
          <span class="badge-blue">#${p.id} ${p.catLabel}</span>
          <button type="button" class="btn-mini star-btn" data-star-id="${p.id}">${starLabels[starLevel]}</button>
        </div>
        <div class="phrase-en">${displayHTML}</div>
        <div class="phrase-zh">${p.zh}</div>
        <div class="sub-options">${optionsHTML}</div>
        <div class="phrase-tip">💡 ${p.tip}</div>
        <div class="phrase-actions">
          <button type="button" class="btn btn-primary" data-speak="${encodeURIComponent(fullSentence)}" data-phrase-id="${p.id}" data-rate="1.0">🔊 正常</button>
          <button type="button" class="btn btn-outline" data-speak="${encodeURIComponent(fullSentence)}" data-phrase-id="${p.id}" data-rate="0.75">🐢 慢速</button>
          <button type="button" class="btn-copy-sm" data-copy-phrase="${encodeURIComponent(fullSentence)}" data-phrase-id="${p.id}" aria-label="複製句型 #${p.id}">📋</button>
        </div>
      </div>
    `;
  }).join("");

  container.querySelectorAll(".sub-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.id);
      const opt = btn.dataset.opt;
      const hasPrevSlot = Object.prototype.hasOwnProperty.call(state.selectedSlots, id);
      const prevSlot = state.selectedSlots[id];
      state.selectedSlots[id] = opt;
      if (!saveState()) {
        if (hasPrevSlot) state.selectedSlots[id] = prevSlot;
        else delete state.selectedSlots[id];
        renderPhrases();
        return;
      }
      recordPhraseSpot(id);
      renderPhrases();
      const phrase = PHRASES.find(item => item.id === id);
      if (phrase) speakUK(phrase.template.replace("{slot}", opt), 0.95);
    });
  });

  container.querySelectorAll("[data-speak]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.phraseId);
      if (id) recordPhraseSpot(id);
      const text = decodeURIComponent(btn.dataset.speak);
      const rate = Number(btn.dataset.rate);
      speakUK(text, rate);
    });
  });

  container.querySelectorAll("[data-copy-phrase]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.phraseId);
      if (id) recordPhraseSpot(id);
      copyTextFallback(
        decodeURIComponent(btn.dataset.copyPhrase),
        "✅ 已複製句型！可貼到 Gemini Live 練習",
        "⚠️ 自動複製失敗，請長按句型文字手動複製"
      );
    });
  });

  container.querySelectorAll("[data-star-id]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.starId);
      const hasPrevStar = Object.prototype.hasOwnProperty.call(state.phraseStars, id);
      const prevStar = state.phraseStars[id];
      state.phraseStars[id] = ((prevStar || 0) + 1) % 3;
      if (!saveState()) {
        if (hasPrevStar) state.phraseStars[id] = prevStar;
        else delete state.phraseStars[id];
        renderPhrases();
        return;
      }
      recordPhraseSpot(id);
      renderPhrases();
      if (state.phraseStars[id] === 2) {
        showToast("🌟 恭喜！又多一句已在英國生活開口實戰！");
      }
    });
  });
}

document.getElementById("phrase-filters").addEventListener("click", e => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  stopSpeech();
  activePhraseCat = chip.dataset.cat;
  uiState.activePhraseCat = activePhraseCat;
  uiState.lastActiveDate = getTodayStr();
  saveUiState();
  syncFilterChipGroup("phrase-filters", "data-cat", activePhraseCat);
  renderPhrases();
});

let activeIpaGroup = uiState.activeIpaGroup;

function recordIpaSpot(id) {
  const item = IPA_LIST.find(x => x.id === id);
  if (!item) return;
  recordLastSpot({
    tab: "tab-ipa",
    ipaGroup: activeIpaGroup,
    ipaId: item.id,
    label: `粵語糾音・${item.ipa}`
  });
}

function renderIPA() {
  const container = document.getElementById("ipa-container");
  const filtered = activeIpaGroup === "all"
    ? IPA_LIST
    : IPA_LIST.filter(item => item.group === activeIpaGroup);

  container.innerHTML = filtered.map(item => `
    <div class="card" data-ipa-card="${item.id}">
      <div class="ipa-top">
        <div class="ipa-title">${item.ipa}</div>
        <button type="button" class="btn-mini" data-ipa-id="${item.id}" data-ab="${item.words.slice(0, 2).map(w => w.word).join("|")}">⇄ A/B 對比</button>
      </div>
      <div class="ipa-mistake">⚠️ ${item.mistake}</div>
      <div class="ipa-tip">👄 ${item.tip}</div>
      <div class="word-pairs">
        ${item.words.map(w => `
          <button type="button" class="word-btn" data-ipa-id="${item.id}" data-word="${w.word}">
            <span class="word-main">🔊 ${w.word}</span>
            <span class="word-sub">${w.phon} · ${w.zh}</span>
          </button>
        `).join("")}
      </div>
    </div>
  `).join("");

  container.querySelectorAll(".word-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.ipaId);
      if (id) recordIpaSpot(id);
      speakUK(btn.dataset.word, 0.85);
    });
  });

  container.querySelectorAll("[data-ab]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.ipaId);
      if (id) recordIpaSpot(id);
      const [w1, w2] = btn.dataset.ab.split("|");
      if (!w1) return;
      stopSpeech();
      const myRun = ++blendRunId;
      const ipaTab = document.getElementById("tab-ipa");
      if (!ipaTab || !ipaTab.classList.contains("active") || document.hidden) return;

      await speakUKAsync(w1, 0.82, { keepBlend: true, expectedRunId: myRun, maxMs: 2200 });
      if (!w2 || myRun !== blendRunId) return;
      const ok = await waitBlend(320, myRun);
      if (!ok || !ipaTab.classList.contains("active") || document.hidden) return;
      await speakUKAsync(w2, 0.82, { keepBlend: true, expectedRunId: myRun, maxMs: 2200 });
    });
  });
}

document.getElementById("ipa-filters").addEventListener("click", e => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  stopSpeech();
  activeIpaGroup = chip.dataset.group;
  uiState.activeIpaGroup = activeIpaGroup;
  uiState.lastActiveDate = getTodayStr();
  saveUiState();
  syncFilterChipGroup("ipa-filters", "data-group", activeIpaGroup);
  renderIPA();
});

let cameraStream = null;

function stopCameraMirror() {
  if (!cameraStream) return;
  cameraStream.getTracks().forEach(track => track.stop());
  cameraStream = null;
  const video = document.getElementById("mirror-video");
  const wrapper = document.getElementById("camera-wrapper");
  const btn = document.getElementById("btn-toggle-camera");
  if (video) video.srcObject = null;
  if (wrapper) wrapper.classList.add("hidden");
  if (btn) btn.textContent = "📷 開啟口型鏡";
}

document.getElementById("btn-toggle-camera").addEventListener("click", async () => {
  const wrapper = document.getElementById("camera-wrapper");
  const video = document.getElementById("mirror-video");
  const btn = document.getElementById("btn-toggle-camera");

  if (cameraStream) {
    stopCameraMirror();
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user" },
      audio: false
    });
    const ipaTab = document.getElementById("tab-ipa");
    if (!ipaTab || !ipaTab.classList.contains("active")) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    cameraStream = stream;
    video.srcObject = cameraStream;
    wrapper.classList.remove("hidden");
    btn.textContent = "✕ 關閉鏡頭";
  } catch {
    showToast("無法啟動鏡頭：請確認已使用 HTTPS 網址並允許相機權限");
  }
});

function legacyExecCopy(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "-9999px";
  ta.style.left = "-9999px";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  const prevActive = document.activeElement;
  let ok = false;
  try {
    try {
      ta.focus({ preventScroll: true });
    } catch {
      ta.focus();
    }
    ta.select();
    ta.setSelectionRange(0, text.length);
    ok = document.execCommand("copy");
  } catch (err) {
    console.warn("execCommand copy failed:", err);
    ok = false;
  } finally {
    if (ta.parentNode) ta.parentNode.removeChild(ta);
    if (prevActive && typeof prevActive.focus === "function") {
      try {
        prevActive.focus({ preventScroll: true });
      } catch {
        // 忽略舊元素無法重新聚焦
      }
    }
  }
  return ok;
}

function copyTextFallback(
  text,
  successMsg = "✅ 已複製指令！請切換到 Gemini Live 貼上",
  failMsg = "⚠️ 自動複製失敗，請長按內容手動複製"
) {
  const finishLegacy = () => {
    if (legacyExecCopy(text)) {
      showToast(successMsg);
    } else {
      showToast(failMsg, 3800);
    }
  };

  if (navigator.clipboard && window.isSecureContext && typeof navigator.clipboard.writeText === "function") {
    try {
      navigator.clipboard.writeText(text).then(() => {
        showToast(successMsg);
      }).catch(err => {
        console.warn("navigator.clipboard.writeText failed:", err);
        finishLegacy();
      });
      return;
    } catch (err) {
      console.warn("navigator.clipboard.writeText threw:", err);
    }
  }
  finishLegacy();
}

function renderAI() {
  const sosContainer = document.getElementById("sos-container");
  sosContainer.innerHTML = SOS_PHRASES.map(item => `
    <div class="sos-item">
      <div>
        <div class="sos-en">${item.en}</div>
        <div class="sos-zh">${item.zh}</div>
      </div>
      <button type="button" class="btn-mini" data-sos="${encodeURIComponent(item.en)}">🔊 試聽</button>
    </div>
  `).join("");

  sosContainer.querySelectorAll("[data-sos]").forEach(btn => {
    btn.addEventListener("click", () => {
      recordLastSpot({ tab: "tab-ai", label: "AI 教練・防卡關求救口令" });
      speakUK(decodeURIComponent(btn.dataset.sos), 0.9);
    });
  });

  const stageFiltersEl = document.getElementById("ai-stage-filters");
  if (stageFiltersEl) {
    stageFiltersEl.classList.toggle("hidden", !HAS_ROADMAP);
    syncFilterChipGroup("ai-stage-filters", "data-ai-stage", activeAiStageFilter);
  }

  const currentStage = getCurrentStageProgressSafe(state.totalMins / 60).stage;
  const list = getRoadmapPromptsSafe(activeAiStageFilter, currentStage.id);
  const promptMap = new Map();
  list.forEach(item => {
    promptMap.set(String(item.id), item);
  });

  const promptsContainer = document.getElementById("prompts-container");
  promptsContainer.innerHTML = list.map(p => {
    const metaHtml = (p.levelTag || p.whenToUse)
      ? `<div class="prompt-meta-row">
          ${p.levelTag ? `<span class="prompt-level-badge">${escapeHtmlAttr(p.levelTag)}</span>` : ""}
          ${p.whenToUse ? `<span class="prompt-when-tag">${escapeHtmlAttr(p.whenToUse)}</span>` : ""}
        </div>`
      : "";
    return `
      <div class="card">
        ${metaHtml}
        <h2>${escapeHtmlAttr(p.title)}</h2>
        ${p.desc ? `<p class="helper-text">${escapeHtmlAttr(p.desc)}</p>` : ""}
        <div class="prompt-box">${escapeHtmlAttr(p.text)}</div>
        <button type="button" class="btn btn-primary btn-copy-prompt" data-copy-prompt-id="${escapeHtmlAttr(p.id)}">📋 一鍵複製指令</button>
      </div>
    `;
  }).join("");

  promptsContainer.querySelectorAll("[data-copy-prompt-id]").forEach(btn => {
    btn.addEventListener("click", () => {
      const pid = btn.dataset.copyPromptId;
      const item = promptMap.get(pid);
      if (!item) return;
      recordLastSpot({ tab: "tab-ai", label: `AI 教練・${item.title.slice(0, 28)}` });
      copyTextFallback(item.text);
    });
  });
}

const aiStageFiltersEl = document.getElementById("ai-stage-filters");
if (aiStageFiltersEl) {
  aiStageFiltersEl.addEventListener("click", e => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    const nextStage = chip.dataset.aiStage;
    if (!VALID_AI_STAGE_FILTERS.has(nextStage)) return;
    activeAiStageFilter = nextStage;
    uiState.activeAiStageFilter = activeAiStageFilter;
    uiState.lastActiveDate = getTodayStr();
    saveUiState();
    renderAI();
  });
}

// ==========================================
// 4B. 英式自然拼讀 Phonics 模組（完整 83 項）
// ==========================================

const PHONICS_LETTER_SETS = [
  { id: "set1", title: "第 1 組：s a t p i n", sub: "學完即刻可以拼 sat, pin, tap, nap" },
  { id: "set2", title: "第 2 組：c k e h r m d", sub: "補齊短 e 音同常用子音" },
  { id: "set3", title: "第 3 組：g o u l f b", sub: "補齊短 o、u，解鎖大部分 CVC 字" },
  { id: "set4", title: "第 4 組：j z w v", sub: "注意 /v/ 上門牙咬下唇震喉" },
  { id: "set5", title: "第 5 組：q x y", sub: "q 多數拍住 u 讀 /kw/；x 多數喺字尾讀 /ks/" }
];

const PHONICS_LETTERS = [
  { ch: "s", set: "set1", vowel: false, ipa: "/s/", word: "sun", wordIpa: "/sʌn/", zh: "太陽", tip: "純音拉長「嘶——」，舌尖近牙背送氣，唔好加「啊」尾音。" },
  { ch: "a", set: "set1", vowel: true, ipa: "/æ/", word: "apple", wordIpa: "/ˈæp.əl/", zh: "蘋果", tip: "短母音：下巴張開兩隻手指闊，短促有力，唔好讀成粵語「呀」或「誒」。" },
  { ch: "t", set: "set1", vowel: false, ipa: "/t/", word: "tap", wordIpa: "/tæp/", zh: "水龍頭", tip: "純清爆破音：舌尖輕點上牙齦後彈氣，只送氣唔出聲。" },
  { ch: "p", set: "set1", vowel: false, ipa: "/p/", word: "pan", wordIpa: "/pæn/", zh: "平底鍋", tip: "雙唇抿埋再爆氣，純氣音，避免讀成「帕/pah」。" },
  { ch: "i", set: "set1", vowel: true, ipa: "/ɪ/", word: "ink", wordIpa: "/ɪŋk/", zh: "墨水", tip: "短促放鬆嘅「伊」，嘴角唔使拉太闊（短過 sheep 嘅 /iː/）。" },
  { ch: "n", set: "set1", vowel: false, ipa: "/n/", word: "net", wordIpa: "/net/", zh: "網", tip: "舌尖頂住上牙齦，由鼻腔發出輕輕嘅「唔——」（切忌同 l 混淆）。" },
  { ch: "c", set: "set2", vowel: false, ipa: "/k/", word: "cat", wordIpa: "/kæt/", zh: "貓", tip: "硬 c（喺 a/o/u 前）：喉嚨後部輕爆氣 /k/，唔加尾音。" },
  { ch: "k", set: "set2", vowel: false, ipa: "/k/", word: "kid", wordIpa: "/kɪd/", zh: "小孩", tip: "同硬 c 發完全一樣嘅純 /k/ 音（常見喺 i/e 前）。" },
  { ch: "e", set: "set2", vowel: true, ipa: "/e/", word: "egg", wordIpa: "/eɡ/", zh: "蛋", tip: "下巴開度約一指闊，比 /æ/ 細好多，讀短促乾淨嘅 /e/。" },
  { ch: "h", set: "set2", vowel: false, ipa: "/h/", word: "hat", wordIpa: "/hæt/", zh: "帽", tip: "純哈氣「呵——」，完全唔震聲帶。" },
  { ch: "r", set: "set2", vowel: false, ipa: "/r/", word: "red", wordIpa: "/red/", zh: "紅色", tip: "嘴唇微圓嘟起，舌尖向上捲起但唔碰上顎（英式字尾通常唔捲舌）。" },
  { ch: "m", set: "set2", vowel: false, ipa: "/m/", word: "map", wordIpa: "/mæp/", zh: "地圖", tip: "雙唇緊閉，鼻腔哼出長音「唔——」。" },
  { ch: "d", set: "set2", vowel: false, ipa: "/d/", word: "dog", wordIpa: "/dɒɡ/", zh: "狗", tip: "舌尖點上牙齦震聲帶彈開，記得要輕短，唔好拖長「達」。" },
  { ch: "g", set: "set3", vowel: false, ipa: "/ɡ/", word: "goat", wordIpa: "/ɡəʊt/", zh: "山羊", tip: "硬 g：舌根頂軟顎輕震聲帶彈開，留意唔好吞咗字尾嘅 /ɡ/。" },
  { ch: "o", set: "set3", vowel: true, ipa: "/ɒ/", word: "orange", wordIpa: "/ˈɒr.ɪndʒ/", zh: "橙", tip: "正宗英式短 /ɒ/：嘴唇圓細、短促開口（同美式拉長唔同）。" },
  { ch: "u", set: "set3", vowel: true, ipa: "/ʌ/", word: "cup", wordIpa: "/kʌp/", zh: "杯", tip: "放鬆下巴短促「呃」，唔好嘟嘴（英國南部標準口音）。" },
  { ch: "l", set: "set3", vowel: false, ipa: "/l/", word: "leg", wordIpa: "/leɡ/", zh: "腳", tip: "舌尖頂實上牙齦送聲；喺字尾（milk/school）舌根要稍微向後沉。" },
  { ch: "f", set: "set3", vowel: false, ipa: "/f/", word: "fish", wordIpa: "/fɪʃ/", zh: "魚", tip: "上門牙輕放喺下唇邊，純送氣拉長「夫——」。" },
  { ch: "b", set: "set3", vowel: false, ipa: "/b/", word: "bus", wordIpa: "/bʌs/", zh: "巴士", tip: "雙唇合埋輕震聲帶彈開，短促乾淨，切忌讀「巴」。" },
  { ch: "j", set: "set4", vowel: false, ipa: "/dʒ/", word: "jam", wordIpa: "/dʒæm/", zh: "果醬", tip: "嘴唇微突，舌尖頂牙齦後方再爆開同時震喉。" },
  { ch: "z", set: "set4", vowel: false, ipa: "/z/", word: "zip", wordIpa: "/zɪp/", zh: "拉鍊", tip: "口型同 /s/ 一樣，但要震動聲帶（好似蜜蜂「嗡嗡」聲）。" },
  { ch: "w", set: "set4", vowel: false, ipa: "/w/", word: "web", wordIpa: "/web/", zh: "網", tip: "雙唇嘟成細圓圈再迅速滑開，唔好讀成咬唇嘅 /v/。" },
  { ch: "v", set: "set4", vowel: false, ipa: "/v/", word: "van", wordIpa: "/væn/", zh: "貨車", tip: "上門牙輕觸下唇同時震喉，千祈唔好讀成 /w/。" },
  { ch: "q", set: "set5", vowel: false, ipa: "/kw/", word: "queen", wordIpa: "/kwiːn/", zh: "女王", tip: "英文入面 q 幾乎一定拍住 u 出現（qu），合讀 /k/+/w/。" },
  { ch: "x", set: "set5", vowel: false, ipa: "/ks/", word: "box", wordIpa: "/bɒks/", zh: "盒", tip: "通常放字尾，連續發出 /k/ 同 /s/（兩音連貫「克絲」）。" },
  { ch: "y", set: "set5", vowel: false, ipa: "/j/", word: "yes", wordIpa: "/jes/", zh: "是", tip: "放字首時讀半母音 /j/（由輕「伊」滑去後面母音）。" }
];

const PHONICS_CVC_GROUPS = [
  { id: "a", label: "短 a /æ/ — 下巴張開約兩指闊" },
  { id: "e", label: "短 e /e/ — 下巴微開約一指闊" },
  { id: "i", label: "短 i /ɪ/ — 短促放鬆嘅「伊」" },
  { id: "o", label: "短 o /ɒ/ — 英式圓唇短音" },
  { id: "u", label: "短 u /ʌ/ — 放鬆短促「呃」" }
];

const PHONICS_CVC = [
  { word: "cat", vowel: "a", ipa: "/kæt/", zh: "貓", tiles: [["c","/k/",0],["a","/æ/",1],["t","/t/",0]] },
  { word: "sat", vowel: "a", ipa: "/sæt/", zh: "坐下", tiles: [["s","/s/",0],["a","/æ/",1],["t","/t/",0]] },
  { word: "pan", vowel: "a", ipa: "/pæn/", zh: "平底鍋", tiles: [["p","/p/",0],["a","/æ/",1],["n","/n/",0]] },
  { word: "map", vowel: "a", ipa: "/mæp/", zh: "地圖", tiles: [["m","/m/",0],["a","/æ/",1],["p","/p/",0]] },
  { word: "bed", vowel: "e", ipa: "/bed/", zh: "床", tiles: [["b","/b/",0],["e","/e/",1],["d","/d/",0]] },
  { word: "pen", vowel: "e", ipa: "/pen/", zh: "筆", tiles: [["p","/p/",0],["e","/e/",1],["n","/n/",0]] },
  { word: "ten", vowel: "e", ipa: "/ten/", zh: "十", tiles: [["t","/t/",0],["e","/e/",1],["n","/n/",0]] },
  { word: "leg", vowel: "e", ipa: "/leɡ/", zh: "腳", tiles: [["l","/l/",0],["e","/e/",1],["g","/ɡ/",0]] },
  { word: "pin", vowel: "i", ipa: "/pɪn/", zh: "針/扣針", tiles: [["p","/p/",0],["i","/ɪ/",1],["n","/n/",0]] },
  { word: "sit", vowel: "i", ipa: "/sɪt/", zh: "坐", tiles: [["s","/s/",0],["i","/ɪ/",1],["t","/t/",0]] },
  { word: "pig", vowel: "i", ipa: "/pɪɡ/", zh: "豬", tiles: [["p","/p/",0],["i","/ɪ/",1],["g","/ɡ/",0]] },
  { word: "lid", vowel: "i", ipa: "/lɪd/", zh: "蓋子", tiles: [["l","/l/",0],["i","/ɪ/",1],["d","/d/",0]] },
  { word: "dog", vowel: "o", ipa: "/dɒɡ/", zh: "狗", tiles: [["d","/d/",0],["o","/ɒ/",1],["g","/ɡ/",0]] },
  { word: "hot", vowel: "o", ipa: "/hɒt/", zh: "熱", tiles: [["h","/h/",0],["o","/ɒ/",1],["t","/t/",0]] },
  { word: "pot", vowel: "o", ipa: "/pɒt/", zh: "鍋/壺", tiles: [["p","/p/",0],["o","/ɒ/",1],["t","/t/",0]] },
  { word: "mop", vowel: "o", ipa: "/mɒp/", zh: "地拖", tiles: [["m","/m/",0],["o","/ɒ/",1],["p","/p/",0]] },
  { word: "cup", vowel: "u", ipa: "/kʌp/", zh: "杯", tiles: [["c","/k/",0],["u","/ʌ/",1],["p","/p/",0]] },
  { word: "sun", vowel: "u", ipa: "/sʌn/", zh: "太陽", tiles: [["s","/s/",0],["u","/ʌ/",1],["n","/n/",0]] },
  { word: "bus", vowel: "u", ipa: "/bʌs/", zh: "巴士", tiles: [["b","/b/",0],["u","/ʌ/",1],["s","/s/",0]] },
  { word: "hut", vowel: "u", ipa: "/hʌt/", zh: "小屋", tiles: [["h","/h/",0],["u","/ʌ/",1],["t","/t/",0]] }
];

const PHONICS_DIGRAPHS = [
  { id: "sh", type: "子音組合", pattern: "sh", ipa: "/ʃ/", tip: "似叫人靜啲「噓——」，雙唇微微嘟出送氣，唔出聲。", words: [{ w: "ship", p: "/ʃɪp/", z: "船" }, { w: "fish", p: "/fɪʃ/", z: "魚" }, { w: "shop", p: "/ʃɒp/", z: "商店" }] },
  { id: "ch", type: "子音組合", pattern: "ch", ipa: "/tʃ/", tip: "先頂住再爆氣「次——」，無震喉，短促有力。", words: [{ w: "chip", p: "/tʃɪp/", z: "薯條" }, { w: "chat", p: "/tʃæt/", z: "傾偈" }, { w: "much", p: "/mʌtʃ/", z: "好多" }] },
  { id: "th1", type: "子音組合", pattern: "th (清)", ipa: "/θ/", tip: "上下門牙輕輕夾住舌尖吹氣（無震喉），切忌讀成 /f/ 或 /s/。", words: [{ w: "three", p: "/θriː/", z: "三" }, { w: "bath", p: "/bɑːθ/", z: "洗澡" }, { w: "thank", p: "/θæŋk/", z: "謝謝" }] },
  { id: "th2", type: "子音組合", pattern: "th (濁)", ipa: "/ð/", tip: "同一個夾舌尖動作，但要震動聲帶，切忌讀成 /d/。", words: [{ w: "this", p: "/ðɪs/", z: "這個" }, { w: "that", p: "/ðæt/", z: "那個" }, { w: "with", p: "/wɪð/", z: "同…一齊" }] },
  { id: "ng", type: "子音組合", pattern: "ng", ipa: "/ŋ/", tip: "舌根向後頂住發鼻音（似粵語「鷹」尾音），字尾唔好亂加 /ɡ/。", words: [{ w: "ring", p: "/rɪŋ/", z: "戒指/響" }, { w: "song", p: "/sɒŋ/", z: "歌" }, { w: "long", p: "/lɒŋ/", z: "長" }] },
  { id: "ck", type: "子音組合", pattern: "ck", ipa: "/k/", tip: "常出現喺短母音之後，兩個字母合讀一個 /k/，唔讀兩次。", words: [{ w: "duck", p: "/dʌk/", z: "鴨" }, { w: "clock", p: "/klɒk/", z: "鐘" }, { w: "back", p: "/bæk/", z: "背部/返回" }] },
  { id: "ph", type: "子音組合", pattern: "ph", ipa: "/f/", tip: "合讀同 /f/ 一樣（上門牙輕放喺下唇吹氣）。", words: [{ w: "phone", p: "/fəʊn/", z: "電話" }, { w: "photo", p: "/ˈfəʊ.təʊ/", z: "相片" }, { w: "dolphin", p: "/ˈdɒl.fɪn/", z: "海豚" }] },
  { id: "wh", type: "子音組合", pattern: "wh", ipa: "/w/", tip: "現代英式英語一般只讀 /w/（h 唔發音），嘟圓嘴唇滑開。", words: [{ w: "when", p: "/wen/", z: "何時" }, { w: "what", p: "/wɒt/", z: "甚麼" }, { w: "wheel", p: "/wiːl/", z: "車輪" }] },
  { id: "ee", type: "母音組合", pattern: "ee", ipa: "/iː/", tip: "長「衣——」，嘴角向兩旁微笑拉長（明顯長過短 i）。", words: [{ w: "sheep", p: "/ʃiːp/", z: "羊" }, { w: "green", p: "/ɡriːn/", z: "綠色" }, { w: "see", p: "/siː/", z: "看見" }] },
  { id: "ea", type: "母音組合", pattern: "ea", ipa: "/iː/", tip: "大部分情況讀長 /iː/（亦有個案讀短 /e/，如 bread、head）。", words: [{ w: "tea", p: "/tiː/", z: "茶" }, { w: "read", p: "/riːd/", z: "閱讀" }, { w: "meat", p: "/miːt/", z: "肉" }] },
  { id: "ai", type: "母音組合", pattern: "ai", ipa: "/eɪ/", tip: "多數出現喺字中間，由 /e/ 順滑去 /ɪ/。", words: [{ w: "rain", p: "/reɪn/", z: "下雨" }, { w: "train", p: "/treɪn/", z: "火車" }, { w: "wait", p: "/weɪt/", z: "等待" }] },
  { id: "ay", type: "母音組合", pattern: "ay", ipa: "/eɪ/", tip: "同 ai 讀一樣 /eɪ/，但通常擺喺字尾。", words: [{ w: "day", p: "/deɪ/", z: "日子" }, { w: "play", p: "/pleɪ/", z: "玩" }, { w: "pay", p: "/peɪ/", z: "付款" }] },
  { id: "oa", type: "母音組合", pattern: "oa", ipa: "/əʊ/", tip: "英式雙母音滑音：由中央弱音 /ə/ 滑去圓唇 /ʊ/。", words: [{ w: "boat", p: "/bəʊt/", z: "船" }, { w: "coat", p: "/kəʊt/", z: "外套" }, { w: "road", p: "/rəʊd/", z: "馬路" }] },
  { id: "oo1", type: "母音組合", pattern: "oo (長)", ipa: "/uː/", tip: "長「烏——」，嘴唇收圓嘟前拉長。", words: [{ w: "food", p: "/fuːd/", z: "食物" }, { w: "moon", p: "/muːn/", z: "月亮" }, { w: "school", p: "/skuːl/", z: "學校" }] },
  { id: "oo2", type: "母音組合", pattern: "oo (短)", ipa: "/ʊ/", tip: "短促放鬆嘅「嗚」，常見喺 k/d 前面，唔好拉太長。", words: [{ w: "book", p: "/bʊk/", z: "書" }, { w: "look", p: "/lʊk/", z: "看" }, { w: "good", p: "/ɡʊd/", z: "好" }] },
  { id: "ar", type: "英式不捲舌", pattern: "ar", ipa: "/ɑː/", tip: "英式唔捲舌！喉嚨打開讀長「呀——」，舌頭唔使向上捲。", words: [{ w: "car", p: "/kɑː/", z: "汽車" }, { w: "park", p: "/pɑːk/", z: "公園" }, { w: "farm", p: "/fɑːm/", z: "農場" }] },
  { id: "or", type: "英式不捲舌", pattern: "or", ipa: "/ɔː/", tip: "英式唔捲舌！圓唇拉長讀「奧——」，好似粵語長音「哦」。", words: [{ w: "fork", p: "/fɔːk/", z: "叉" }, { w: "morning", p: "/ˈmɔː.nɪŋ/", z: "早上" }, { w: "short", p: "/ʃɔːt/", z: "短/矮" }] },
  { id: "er", type: "英式不捲舌", pattern: "er / ir / ur", ipa: "/ɜː/", tip: "三組喺英式都讀同一個長央母音 /ɜː/（放鬆唔捲舌），唔好讀成「啊」。", words: [{ w: "her", p: "/hɜː/", z: "她" }, { w: "bird", p: "/bɜːd/", z: "雀仔" }, { w: "turn", p: "/tɜːn/", z: "轉彎" }] },
  { id: "oi", type: "雙母音", pattern: "oi / oy", ipa: "/ɔɪ/", tip: "由圓唇 /ɔː/ 順滑去 /ɪ/（oi 多喺字中，oy 多喺字尾）。", words: [{ w: "coin", p: "/kɔɪn/", z: "硬幣" }, { w: "oil", p: "/ɔɪl/", z: "油" }, { w: "boy", p: "/bɔɪ/", z: "男仔" }] },
  { id: "ou", type: "雙母音", pattern: "ou / ow", ipa: "/aʊ/", tip: "嘴先張大發 /a/ 再迅速收圓滑去 /ʊ/（好似驚訝「哎喲」）。", words: [{ w: "house", p: "/haʊs/", z: "屋" }, { w: "mouth", p: "/maʊθ/", z: "嘴" }, { w: "cow", p: "/kaʊ/", z: "牛" }] }
];

const PHONICS_MAGIC_E = [
  { id: "cap", pat: "a_e", ipa: "/eɪ/", pre: "c", v: "a", post: "p", sIpa: "/kæp/", sZh: "鴨舌帽", mIpa: "/keɪp/", mZh: "披肩/斗篷", tip: "字尾加唔發音嘅 e，短 a /æ/ 即刻變成長音 /eɪ/（字母 A 名）" },
  { id: "tap", pat: "a_e", ipa: "/eɪ/", pre: "t", v: "a", post: "p", sIpa: "/tæp/", sZh: "水龍頭", mIpa: "/teɪp/", mZh: "膠紙/錄音帶", tip: "tap 短促開口；tape 滑成「ei」" },
  { id: "mad", pat: "a_e", ipa: "/eɪ/", pre: "m", v: "a", post: "d", sIpa: "/mæd/", sZh: "生氣/瘋狂", mIpa: "/meɪd/", mZh: "製造(過去式)", tip: "留意字尾 /d/ 兩字都要輕彈出嚟" },
  { id: "plan", pat: "a_e", ipa: "/eɪ/", pre: "pl", v: "a", post: "n", sIpa: "/plæn/", sZh: "計劃", mIpa: "/pleɪn/", mZh: "飛機", tip: "多加一粒 e，即刻由 plan 變 plane" },
  { id: "pet", pat: "e_e", ipa: "/iː/", pre: "p", v: "e", post: "t", sIpa: "/pet/", sZh: "寵物", mIpa: "/piːt/", mZh: "人名 Pete", tip: "e_e 喺日常字較少見（其他例子：these, theme, complete）" },
  { id: "them", pat: "e_e", ipa: "/iː/", pre: "th", v: "e", post: "m", sIpa: "/ðem/", sZh: "他們", mIpa: "/ðiːz/", mZh: "這些 (these)", tip: "右邊用高頻字 these（/ðiːz/）示範 e_e 讀長 /iː/", magicWordOverride: "these" },
  { id: "kit", pat: "i_e", ipa: "/aɪ/", pre: "k", v: "i", post: "t", sIpa: "/kɪt/", sZh: "工具包", mIpa: "/kaɪt/", mZh: "風箏", tip: "短 i /ɪ/ 變成長雙母音 /aɪ/（字母 I 名）" },
  { id: "bit", pat: "i_e", ipa: "/aɪ/", pre: "b", v: "i", post: "t", sIpa: "/bɪt/", sZh: "一點點", mIpa: "/baɪt/", mZh: "咬", tip: "bit 短促；bite 由 /a/ 滑去 /ɪ/" },
  { id: "pin", pat: "i_e", ipa: "/aɪ/", pre: "p", v: "i", post: "n", sIpa: "/pɪn/", sZh: "針", mIpa: "/paɪn/", mZh: "松樹", tip: "pin 鬆口短音；pine 飽滿滑音" },
  { id: "rid", pat: "i_e", ipa: "/aɪ/", pre: "r", v: "i", post: "d", sIpa: "/rɪd/", sZh: "擺脫", mIpa: "/raɪd/", mZh: "乘搭/踩單車", tip: "記得字尾要送出濁 /d/" },
  { id: "hop", pat: "o_e", ipa: "/əʊ/", pre: "h", v: "o", post: "p", sIpa: "/hɒp/", sZh: "單腳跳", mIpa: "/həʊp/", mZh: "希望", tip: "英式 o_e 讀滑音 /əʊ/（由央音 /ə/ 滑去圓唇 /ʊ/）" },
  { id: "not", pat: "o_e", ipa: "/əʊ/", pre: "n", v: "o", post: "t", sIpa: "/nɒt/", sZh: "不是", mIpa: "/nəʊt/", mZh: "筆記/紙幣", tip: "not 英式短圓 /ɒ/；note 英式 /əʊ/" },
  { id: "cod", pat: "o_e", ipa: "/əʊ/", pre: "c", v: "o", post: "d", sIpa: "/kɒd/", sZh: "鱈魚", mIpa: "/kəʊd/", mZh: "密碼/代碼", tip: "英國炸魚薯條常見 cod；加 e 變 code" },
  { id: "rob", pat: "o_e", ipa: "/əʊ/", pre: "r", v: "o", post: "b", sIpa: "/rɒb/", sZh: "搶劫", mIpa: "/rəʊb/", mZh: "長袍/浴袍", tip: "注意兩個字嘅 r 都要嘟唇、字尾 b 輕震喉" },
  { id: "cub", pat: "u_e", ipa: "/juː/", pre: "c", v: "u", post: "b", sIpa: "/kʌb/", sZh: "幼獸", mIpa: "/kjuːb/", mZh: "立方體", tip: "u_e 好多時讀 /juː/（前面帶個輕「y」音）" },
  { id: "cut", pat: "u_e", ipa: "/juː/", pre: "c", v: "u", post: "t", sIpa: "/kʌt/", sZh: "切/剪", mIpa: "/kjuːt/", mZh: "可愛", tip: "cut 短 /ʌ/；cute 滑去 /juː/" },
  { id: "tub", pat: "u_e", ipa: "/juː/", pre: "t", v: "u", post: "b", sIpa: "/tʌb/", sZh: "澡盆/桶", mIpa: "/tjuːb/", mZh: "地鐵/管", tip: "英式 London Underground 叫 the Tube，常讀 /tjuːb/ 或 /tʃuːb/" }
];

const PHONICS_TOTAL_ITEMS = PHONICS_LETTERS.length + PHONICS_CVC.length + PHONICS_DIGRAPHS.length + PHONICS_MAGIC_E.length;

let activePhonicsTab = uiState.activePhonicsTab;
let selectedPhonicsLetter = PHONICS_LETTERS.some(l => l.ch === uiState.selectedPhonicsLetter)
  ? uiState.selectedPhonicsLetter
  : "s";
let phonicsRate = uiState.phonicsRate;

function getPhonicsStarKey(prefix, id) {
  return `${prefix}_${id}`;
}

function isPhonicsMastered(key) {
  return Boolean(state.phonicsStars && state.phonicsStars[key] === 1);
}

function countPhonicsMastered() {
  if (!state.phonicsStars) return 0;
  let count = 0;
  PHONICS_LETTERS.forEach(item => { if (isPhonicsMastered(getPhonicsStarKey("L", item.ch))) count++; });
  PHONICS_CVC.forEach(item => { if (isPhonicsMastered(getPhonicsStarKey("C", item.word))) count++; });
  PHONICS_DIGRAPHS.forEach(item => { if (isPhonicsMastered(getPhonicsStarKey("D", item.id))) count++; });
  PHONICS_MAGIC_E.forEach(item => { if (isPhonicsMastered(getPhonicsStarKey("M", item.id))) count++; });
  return count;
}

function updatePhonicsProgressPill() {
  const pill = document.getElementById("phonics-progress-pill");
  if (pill) pill.textContent = `已熟練 ${countPhonicsMastered()} / ${PHONICS_TOTAL_ITEMS}`;
}

function recordPhonicsSpotFromEl(el) {
  if (!el) return;
  const cvcCard = el.closest("[data-cvc-card]");
  if (cvcCard) {
    const word = cvcCard.dataset.cvcCard;
    recordLastSpot({
      tab: "tab-phonics",
      phonicsTab: "cvc",
      phonicsItemId: word,
      label: `自然拼讀・CVC「${word}」`
    });
    return;
  }
  const digraphCard = el.closest("[data-digraph-card]");
  if (digraphCard) {
    const id = digraphCard.dataset.digraphCard;
    const item = PHONICS_DIGRAPHS.find(d => d.id === id);
    if (item) {
      recordLastSpot({
        tab: "tab-phonics",
        phonicsTab: "digraphs",
        phonicsItemId: item.id,
        label: `自然拼讀・組合「${item.pattern}」`
      });
    }
    return;
  }
  const magicCard = el.closest("[data-magice-card]");
  if (magicCard) {
    const id = magicCard.dataset.magiceCard;
    const item = PHONICS_MAGIC_E.find(m => m.id === id);
    if (item) {
      recordLastSpot({
        tab: "tab-phonics",
        phonicsTab: "magice",
        phonicsItemId: item.id,
        label: `自然拼讀・Magic E「${item.pat}」`
      });
    }
    return;
  }
  recordLastSpot({
    tab: "tab-phonics",
    phonicsTab: "letters",
    phonicsItemId: selectedPhonicsLetter,
    label: `自然拼讀・單字母「${selectedPhonicsLetter}」`
  });
}

function updatePhonicsVoiceBar() {
  const container = document.getElementById("phonics-container");
  if (!container || !container.parentNode) return;

  let bar = document.getElementById("phonics-voice-bar");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "phonics-voice-bar";
    bar.className = "phonics-voice-bar";
    container.insertAdjacentElement("beforebegin", bar);
  } else {
    bar.className = "phonics-voice-bar";
    bar.removeAttribute("style");
  }

  const ukVoices = getUKVoices();
  const activeVoice = pickBestUKVoice();
  const activeLetterCount = Array.from(audioManifest.letters).filter(k => !audioManifest.failedUrls.has(buildLetterAudioPath(k))).length;
  const activeWordCount = Array.from(audioManifest.words).filter(k => !audioManifest.failedUrls.has(buildWordAudioPath(k))).length;
  const usingMp3Letters = activeLetterCount > 0;
  const usingMp3Words = activeWordCount > 0;

  let statusLine = "";
  if (usingMp3Letters && usingMp3Words) {
    statusLine = `🎧 <strong>音檔模式</strong>：已載入英式母語 MP3（單音 ${activeLetterCount} / 單字 ${activeWordCount}）`;
  } else if (usingMp3Letters || usingMp3Words) {
    const ttsTag = activeVoice ? `｜TTS：${escapeHtmlAttr(activeVoice.name)}` : "";
    statusLine = `🎧 <strong>混合模式</strong>：純音 MP3 已就緒（${activeLetterCount} 粒，單字 ${activeWordCount}）${ttsTag}`;
  } else if (activeVoice) {
    statusLine = `🔊 <strong>系統 TTS</strong>：${escapeHtmlAttr(activeVoice.name)}`;
  } else {
    statusLine = `⚠️ <strong>未偵測到 en-GB 英式語音包</strong>，建議喺手機「文字轉語音」安裝英國英語（或上傳母語 MP3）`;
  }

  const voiceSelectHtml = ukVoices.length > 1
    ? `<div class="phonics-voice-row">
        <select id="phonics-voice-select" class="phonics-voice-select" aria-label="選擇英式語音聲線">
          ${ukVoices.map(v => `<option value="${escapeHtmlAttr(v.name)}" ${activeVoice && v.name === activeVoice.name ? "selected" : ""}>${escapeHtmlAttr(v.name)}</option>`).join("")}
        </select>
        <button type="button" class="btn-mini" id="btn-voice-test">試聽 cat</button>
      </div>`
    : "";

  const noteHtml = !usingMp3Letters
    ? `<div class="phonics-voice-note">註：純音（如 /æ/、/ɪ/、/ɒ/）暫用 TTS 近似發音代替；上傳 MP3 至 <code>audio/phonics/</code> 即自動切換。</div>`
    : "";

  bar.innerHTML = `<div>${statusLine}</div>${voiceSelectHtml}${noteHtml}`;

  const sel = document.getElementById("phonics-voice-select");
  if (sel) {
    sel.addEventListener("change", () => {
      selectedVoiceName = sel.value;
      try { localStorage.setItem(VOICE_PREF_KEY, selectedVoiceName); } catch {}
      showToast(`已切換聲線：${selectedVoiceName}`, 1800);
      speakUK("cat", phonicsRate);
    });
  }

  const testBtn = document.getElementById("btn-voice-test");
  if (testBtn) {
    testBtn.addEventListener("click", () => speakUK("cat", phonicsRate));
  }
}

function togglePhonicsMastered(key, triggerEl) {
  if (!state.phonicsStars || typeof state.phonicsStars !== "object") state.phonicsStars = {};
  const hasPrev = Object.prototype.hasOwnProperty.call(state.phonicsStars, key);
  const prevVal = state.phonicsStars[key];
  const next = isPhonicsMastered(key) ? 0 : 1;
  if (next === 1) {
    state.phonicsStars[key] = 1;
  } else {
    delete state.phonicsStars[key];
  }
  if (!saveState()) {
    if (hasPrev) state.phonicsStars[key] = prevVal;
    else delete state.phonicsStars[key];
    updatePhonicsProgressPill();
    renderPhonics();
    return;
  }
  if (triggerEl) recordPhonicsSpotFromEl(triggerEl);
  updatePhonicsProgressPill();
  renderPhonics();
  showToast(next === 1 ? "✓ 已標記熟練！" : "已重設為練習中", 1400);
}

function renderPhonics() {
  const container = document.getElementById("phonics-container");
  if (!container) return;
  updatePhonicsProgressPill();
  updatePhonicsVoiceBar();

  if (activePhonicsTab === "letters") {
    renderPhonicsLetters(container);
  } else if (activePhonicsTab === "cvc") {
    renderPhonicsCVC(container);
  } else if (activePhonicsTab === "digraphs") {
    renderPhonicsDigraphs(container);
  } else if (activePhonicsTab === "magice") {
    renderPhonicsMagicE(container);
  }
}

function renderPhonicsLetters(container) {
  const current = PHONICS_LETTERS.find(x => x.ch === selectedPhonicsLetter) || PHONICS_LETTERS[0];
  const curKey = getPhonicsStarKey("L", current.ch);
  const curMastered = isPhonicsMastered(curKey);
  const upper = current.ch.toUpperCase();
  const hasPureMp3 = hasLetterAudio(current.ch);

  const detailHtml = `
    <div class="card letter-detail-card">
      <div class="letter-detail-top">
        <div class="letter-hero-wrap">
          <div class="letter-hero-badge ${current.vowel ? "is-vowel" : ""}">${current.ch} ${upper}</div>
          <div>
            <div class="letter-hero-ipa">${current.ipa} <span class="letter-hero-kind">(${current.vowel ? "短母音" : "子音"})</span></div>
            <div class="letter-hero-tag">示範字：<strong>${current.word}</strong> ${current.wordIpa} · ${current.zh}</div>
          </div>
        </div>
        <button type="button" class="master-btn ${curMastered ? "active" : ""}" data-p-star="${curKey}" aria-pressed="${curMastered ? "true" : "false"}">${curMastered ? "✓ 已熟練" : "☆ 標記熟練"}</button>
      </div>
      <div class="ipa-tip">👄 ${current.tip}</div>
      <div class="letter-actions">
        <button type="button" class="btn-mini" data-p-phoneme="${current.ch}"><span aria-hidden="true">🎯</span> ${hasPureMp3 ? "讀純音" : "讀純音(近似)"} (${current.ipa})</button>
        <button type="button" class="btn-mini" data-p-speak="${current.word}"><span aria-hidden="true">🔊</span> 讀示範字 (${current.word})</button>
        <button type="button" class="btn-mini" data-p-speak="${upper}" data-p-rate-override="0.82"><span aria-hidden="true">🔤</span> 讀字母名 (${upper})</button>
      </div>
    </div>
  `;

  const setsHtml = PHONICS_LETTER_SETS.map(set => {
    const items = PHONICS_LETTERS.filter(l => l.set === set.id);
    return `
      <div class="card phonics-set-card">
        <div class="phonics-set-title">
          <span>${set.title}</span>
          <span class="phonics-set-sub">${set.sub}</span>
        </div>
        <div class="letter-grid" role="group" aria-label="${set.title}">
          ${items.map(item => {
            const k = getPhonicsStarKey("L", item.ch);
            const m = isPhonicsMastered(k);
            const sel = item.ch === current.ch;
            return `<button type="button" class="letter-tile ${item.vowel ? "is-vowel" : ""} ${m ? "mastered" : ""} ${sel ? "selected" : ""}" data-p-letter="${item.ch}" aria-pressed="${sel ? "true" : "false"}" aria-label="字母 ${item.ch} ${item.ipa} 示範字 ${item.word}${m ? " 已熟練" : ""}">
              <span>${item.ch}</span>
              <span class="tile-ipa">${item.ipa}</span>
            </button>`;
          }).join("")}
        </div>
      </div>`;
  }).join("");

  container.innerHTML = detailHtml + setsHtml;

  container.querySelectorAll("[data-p-letter]").forEach(btn => {
    btn.addEventListener("click", () => {
      selectedPhonicsLetter = btn.dataset.pLetter;
      uiState.selectedPhonicsLetter = selectedPhonicsLetter;
      recordLastSpot({
        tab: "tab-phonics",
        phonicsTab: "letters",
        phonicsItemId: selectedPhonicsLetter,
        label: `自然拼讀・單字母「${selectedPhonicsLetter}」`
      });
      const info = PHONICS_LETTERS.find(x => x.ch === selectedPhonicsLetter);
      renderPhonicsLetters(container);
      if (!info) return;
      if (hasLetterAudio(info.ch)) {
        speakPhoneme(info.ch);
      } else {
        speakUK(info.word, phonicsRate);
      }
    });
  });

  bindPhonicsCommonHandlers(container);
}

function renderPhonicsCVC(container) {
  const intro = `<div class="card card-intro">
    <p class="helper-text"><span aria-hidden="true">💡</span> <strong>拼讀法：</strong>撳「逐粒跟讀」會依次讀出 3 粒字母音，再讀慢速英式整字（亦可以直接撳任何單格重聽）；黃色格子係短母音。嘗試先跟讀三粒音，再連埋一齊！</p>
  </div>`;

  const groupsHtml = PHONICS_CVC_GROUPS.map(grp => {
    const words = PHONICS_CVC.filter(w => w.vowel === grp.id);
    return `<div class="vowel-group-banner">${grp.label}</div>
      <div class="stack-list">${words.map(item => {
        const k = getPhonicsStarKey("C", item.word);
        const m = isPhonicsMastered(k);
        return `
          <div class="card" data-cvc-card="${item.word}">
            <div class="cvc-card-top">
              <div class="cvc-meta">${item.ipa} · ${item.zh}</div>
              <button type="button" class="master-btn ${m ? "active" : ""}" data-p-star="${k}" aria-pressed="${m ? "true" : "false"}">${m ? "✓ 已熟練" : "☆ 標記熟練"}</button>
            </div>
            <div class="cvc-blender">
              ${item.tiles.map((t, idx) => `
                <div class="cvc-tile ${t[2] ? "is-vowel" : ""}" role="button" tabindex="0" data-cvc-tile="${item.word}-${idx}" data-cvc-sound="${t[0]}" aria-label="單獨聽 ${t[0]} 嘅音 ${t[1]}">
                  <span class="cvc-tile-char">${t[0]}</span>
                  <span class="cvc-tile-ipa">${t[1]}</span>
                </div>
                ${idx < 2 ? '<span class="cvc-arrow" aria-hidden="true">+</span>' : ""}
              `).join("")}
              <span class="cvc-arrow" aria-hidden="true">→</span>
              <div class="cvc-result" role="button" tabindex="0" data-cvc-result="${item.word}" data-cvc-word="${item.word}" aria-label="讀整字 ${item.word}">${item.word}</div>
            </div>
            <div class="cvc-actions">
              <button type="button" class="btn-mini" data-cvc-blend="${item.word}"><span aria-hidden="true">🐢</span> 逐粒跟讀</button>
              <button type="button" class="btn-mini" data-p-speak="${item.word}"><span aria-hidden="true">🔊</span> 整字 (${item.word})</button>
            </div>
          </div>`;
      }).join("")}</div>`;
  }).join("");

  container.innerHTML = intro + groupsHtml;

  container.querySelectorAll("[data-cvc-sound]").forEach(tileEl => {
    const playTile = () => {
      recordPhonicsSpotFromEl(tileEl);
      stopSpeech();
      tileEl.classList.add("blending-active");
      const myRun = blendRunId;
      speakPhonemeAsync(tileEl.dataset.cvcSound, { keepBlend: true, expectedRunId: myRun }).then(() => {
        if (myRun === blendRunId) tileEl.classList.remove("blending-active");
      });
    };
    tileEl.addEventListener("click", e => {
      e.stopPropagation();
      playTile();
    });
    tileEl.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        playTile();
      }
    });
  });

  container.querySelectorAll("[data-cvc-word]").forEach(resEl => {
    const playWord = () => {
      recordPhonicsSpotFromEl(resEl);
      stopSpeech();
      resEl.classList.add("blending-active");
      const myRun = blendRunId;
      speakUKAsync(resEl.dataset.cvcWord, Math.min(phonicsRate, 0.78), { keepBlend: true, expectedRunId: myRun, maxMs: 2200 }).then(() => {
        if (myRun === blendRunId) resEl.classList.remove("blending-active");
      });
    };
    resEl.addEventListener("click", e => {
      e.stopPropagation();
      playWord();
    });
    resEl.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        playWord();
      }
    });
  });

  container.querySelectorAll("[data-cvc-blend]").forEach(btn => {
    btn.addEventListener("click", async e => {
      e.stopPropagation();
      const word = btn.dataset.cvcBlend;
      const item = PHONICS_CVC.find(w => w.word === word);
      if (!item) return;

      recordPhonicsSpotFromEl(btn);
      stopSpeech();
      const myRun = blendRunId;
      const pTab = document.getElementById("tab-phonics");
      if (!pTab || !pTab.classList.contains("active") || document.hidden) return;

      for (let idx = 0; idx < item.tiles.length; idx++) {
        if (myRun !== blendRunId || !pTab.classList.contains("active") || document.hidden) return;
        document.querySelectorAll(".blending-active").forEach(el => el.classList.remove("blending-active"));
        const tileEl = container.querySelector(`[data-cvc-tile="${word}-${idx}"]`);
        if (tileEl) tileEl.classList.add("blending-active");

        await speakPhonemeAsync(item.tiles[idx][0], { keepBlend: true, expectedRunId: myRun, maxMs: 1400 });
        if (myRun !== blendRunId) return;
        const okGap = await waitBlend(180, myRun);
        if (!okGap) return;
      }

      if (myRun !== blendRunId || !pTab.classList.contains("active") || document.hidden) return;
      const okPreWord = await waitBlend(160, myRun);
      if (!okPreWord || !pTab.classList.contains("active") || document.hidden) return;

      document.querySelectorAll(".blending-active").forEach(el => el.classList.remove("blending-active"));
      const resEl = container.querySelector(`[data-cvc-result="${word}"]`);
      if (resEl) resEl.classList.add("blending-active");

      await speakUKAsync(word, Math.min(phonicsRate, 0.78), { keepBlend: true, expectedRunId: myRun, maxMs: 2400 });
      if (myRun !== blendRunId) return;
      await waitBlend(500, myRun);
      if (resEl && myRun === blendRunId) resEl.classList.remove("blending-active");
    });
  });

  bindPhonicsCommonHandlers(container);
}

function renderPhonicsDigraphs(container) {
  const cardsHtml = PHONICS_DIGRAPHS.map(item => {
    const k = getPhonicsStarKey("D", item.id);
    const m = isPhonicsMastered(k);
    return `
      <div class="card" data-digraph-card="${item.id}">
        <div class="digraph-head">
          <div class="digraph-badge-wrap">
            <span class="digraph-pattern">${item.pattern}</span>
            <span class="digraph-ipa">${item.ipa}</span>
            <span class="digraph-type">${item.type}</span>
          </div>
          <button type="button" class="master-btn ${m ? "active" : ""}" data-p-star="${k}" aria-pressed="${m ? "true" : "false"}">${m ? "✓ 已熟練" : "☆ 標記熟練"}</button>
        </div>
        <div class="ipa-tip">👄 ${item.tip}</div>
        <div class="word-pairs">
          ${item.words.map(w => `
            <button type="button" class="word-btn" data-p-speak="${w.w}">
              <span class="word-main"><span aria-hidden="true">🔊</span> ${w.w}</span>
              <span class="word-sub">${w.p} · ${w.z}</span>
            </button>`).join("")}
        </div>
      </div>`;
  }).join("");

  container.innerHTML = `<div class="stack-list">${cardsHtml}</div>`;
  bindPhonicsCommonHandlers(container);
}

function renderPhonicsMagicE(container) {
  const intro = `<div class="card card-intro">
    <p class="helper-text"><span aria-hidden="true">✨</span> <strong>Magic E 魔法規律：</strong>字尾加粒唔發音嘅 <strong>e</strong>（深藍色），佢會令前面嘅短母音（黃色）讀成長音／字母原本嘅名！</p>
  </div>`;

  const cardsHtml = PHONICS_MAGIC_E.map(item => {
    const k = getPhonicsStarKey("M", item.id);
    const m = isPhonicsMastered(k);
    const shortWord = `${item.pre}${item.v}${item.post}`;
    const magicWord = item.magicWordOverride || `${item.pre}${item.v}${item.post}e`;
    const magicDisplay = item.magicWordOverride
      ? `${item.pre}<span class="magice-hl">${item.v}</span>s<span class="magice-e">e</span>`
      : `${item.pre}<span class="magice-hl">${item.v}</span>${item.post}<span class="magice-e">e</span>`;

    return `
      <div class="card" data-magice-card="${item.id}">
        <div class="digraph-head">
          <div class="digraph-badge-wrap">
            <span class="digraph-pattern">${item.pat}</span>
            <span class="digraph-ipa">${item.ipa}</span>
          </div>
          <div class="magice-controls">
            <button type="button" class="btn-mini" data-magice-ab="${shortWord}|${magicWord}|${item.id}"><span aria-hidden="true">⇄</span> 對比慢讀</button>
            <button type="button" class="master-btn ${m ? "active" : ""}" data-p-star="${k}" aria-pressed="${m ? "true" : "false"}" aria-label="${m ? "取消熟練標記" : "標記熟練"}">${m ? "✓" : "☆"}</button>
          </div>
        </div>
        <div class="magice-pair">
          <button type="button" class="magice-word-btn" data-p-speak="${shortWord}" data-magice-box="${item.id}-a">
            <span class="magice-word-main"><span aria-hidden="true">🔊</span> ${item.pre}<span class="magice-hl">${item.v}</span>${item.post}</span>
            <span class="magice-word-sub">${item.sIpa} · ${item.sZh}</span>
          </button>
          <div class="magice-arrow-col" aria-hidden="true">→</div>
          <button type="button" class="magice-word-btn is-magic" data-p-speak="${magicWord}" data-magice-box="${item.id}-b">
            <span class="magice-word-main"><span aria-hidden="true">🔊</span> ${magicDisplay}</span>
            <span class="magice-word-sub">${item.mIpa} · ${item.mZh}</span>
          </button>
        </div>
        <div class="ipa-tip">👄 ${item.tip}</div>
      </div>`;
  }).join("");

  container.innerHTML = intro + `<div class="stack-list">${cardsHtml}</div>`;

  container.querySelectorAll("[data-magice-ab]").forEach(btn => {
    btn.addEventListener("click", async () => {
      recordPhonicsSpotFromEl(btn);
      const [w1, w2, id] = btn.dataset.magiceAb.split("|");
      if (!w1) return;
      stopSpeech();
      const myRun = blendRunId;
      const pTab = document.getElementById("tab-phonics");
      if (!pTab || !pTab.classList.contains("active") || document.hidden) return;

      const boxA = container.querySelector(`[data-magice-box="${id}-a"]`);
      const boxB = container.querySelector(`[data-magice-box="${id}-b"]`);
      if (boxA) boxA.classList.add("blending-active");
      await speakUKAsync(w1, phonicsRate, { keepBlend: true, expectedRunId: myRun, maxMs: 2200 });
      if (boxA) boxA.classList.remove("blending-active");
      if (!w2 || myRun !== blendRunId) return;

      const okGap = await waitBlend(320, myRun);
      if (!okGap || !pTab.classList.contains("active") || document.hidden) return;

      if (boxB) boxB.classList.add("blending-active");
      await speakUKAsync(w2, phonicsRate, { keepBlend: true, expectedRunId: myRun, maxMs: 2200 });
      if (myRun !== blendRunId) return;
      await waitBlend(350, myRun);
      if (boxB && myRun === blendRunId) boxB.classList.remove("blending-active");
    });
  });

  bindPhonicsCommonHandlers(container);
}

function bindPhonicsCommonHandlers(container) {
  container.querySelectorAll("[data-p-speak]").forEach(btn => {
    btn.addEventListener("click", () => {
      recordPhonicsSpotFromEl(btn);
      const rate = btn.dataset.pRateOverride ? Number(btn.dataset.pRateOverride) : phonicsRate;
      speakUK(btn.dataset.pSpeak, rate);
    });
  });

  container.querySelectorAll("[data-p-phoneme]").forEach(btn => {
    btn.addEventListener("click", () => {
      recordPhonicsSpotFromEl(btn);
      speakPhoneme(btn.dataset.pPhoneme);
    });
  });

  container.querySelectorAll("[data-p-star]").forEach(btn => {
    btn.addEventListener("click", () => {
      togglePhonicsMastered(btn.dataset.pStar, btn);
    });
  });
}

const phonicsFiltersEl = document.getElementById("phonics-filters");
if (phonicsFiltersEl) {
  phonicsFiltersEl.addEventListener("click", e => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    stopSpeech();
    activePhonicsTab = chip.dataset.pcat;
    uiState.activePhonicsTab = activePhonicsTab;
    uiState.lastActiveDate = getTodayStr();
    saveUiState();
    syncFilterChipGroup("phonics-filters", "data-pcat", activePhonicsTab);
    renderPhonics();
  });
}

document.querySelectorAll("[data-phonics-rate]").forEach(btn => {
  btn.addEventListener("click", () => {
    stopSpeech();
    phonicsRate = Number(btn.dataset.phonicsRate) || 0.75;
    uiState.phonicsRate = phonicsRate;
    saveUiState();
    syncPhonicsRateButtons();
    showToast(phonicsRate < 1 ? "已切換為慢速 0.75x 英式發音" : "已切換為正常 1.0x 英式發音", 1400);
  });
});

const phonicsStopBtn = document.getElementById("btn-phonics-stop");
if (phonicsStopBtn) {
  phonicsStopBtn.addEventListener("click", () => {
    stopSpeech();
    showToast("已停止發音", 1000);
  });
}

function syncPhonicsFilterCounts() {
  const map = {
    letters: `1. 單字母 (${PHONICS_LETTERS.length})`,
    cvc: `2. CVC 拼讀 (${PHONICS_CVC.length})`,
    digraphs: `3. 字母組合 (${PHONICS_DIGRAPHS.length})`,
    magice: `4. Magic E (${PHONICS_MAGIC_E.length})`
  };
  Object.entries(map).forEach(([key, label]) => {
    const el = document.querySelector(`#phonics-filters [data-pcat="${key}"]`);
    if (el) el.textContent = label;
  });
}

// ==========================================
// 4C. A1–B2 / Trinity GESE Grade 7 學習路線圖模組
// ==========================================

function toggleGateCheck(gateId) {
  if (!isPlainObject(state.gateChecks)) state.gateChecks = {};
  const hasPrev = Object.prototype.hasOwnProperty.call(state.gateChecks, gateId);
  const prevVal = state.gateChecks[gateId];
  const nextVal = prevVal === 1 ? 0 : 1;
  if (nextVal === 1) {
    state.gateChecks[gateId] = 1;
  } else {
    delete state.gateChecks[gateId];
  }
  if (!saveState()) {
    if (hasPrev) state.gateChecks[gateId] = prevVal;
    else delete state.gateChecks[gateId];
    renderRoadmap();
    return;
  }
  renderRoadmap();
  showToast(nextVal === 1 ? "✓ 已勾選階段自檢目標！" : "已取消勾選", 1400);
}

function renderRoadmap() {
  const heroEl = document.getElementById("roadmap-hero");
  const chipsEl = document.getElementById("roadmap-stage-chips");
  const detailEl = document.getElementById("roadmap-detail");
  const examEl = document.getElementById("roadmap-exam-card");
  if (!heroEl || !chipsEl || !detailEl || !examEl) return;

  if (!HAS_ROADMAP || !Array.isArray(window.ROADMAP_DATA.stages)) {
    heroEl.innerHTML = `<div class="roadmap-empty">尚未載入 <code>roadmap-data.js</code>，請確認該檔案已與 <code>app.js</code> 同步上傳至專案根目錄。現有每日打卡與發音功能不受影響。</div>`;
    chipsEl.innerHTML = "";
    detailEl.innerHTML = "";
    examEl.innerHTML = "";
    return;
  }

  const hours = state.totalMins / 60;
  const totalTarget = getTotalTargetHoursSafe();
  const progress = getCurrentStageProgressSafe(hours);
  if (!selectedRoadmapStageId || !window.ROADMAP_DATA.stages.some(s => s.id === selectedRoadmapStageId)) {
    selectedRoadmapStageId = progress.stage.id;
  }

  const remainText = progress.nextStage
    ? `距下一階段「${escapeHtmlAttr(progress.nextStage.badgeText)}」仲差 ${progress.remainingToNext.toFixed(1)} 小時`
    : (progress.remainingToNext > 0
      ? `距 ${totalTarget.toLocaleString()} 小時目標仲差 ${progress.remainingToNext.toFixed(1)} 小時`
      : `🎉 已達成 ${totalTarget.toLocaleString()} 小時目標！`);
  const nextSubHtml = progress.nextSubMilestone
    ? `<div class="roadmap-meta-note">下一小里程碑：<strong>${escapeHtmlAttr(progress.nextSubMilestone.label)}</strong>（${progress.nextSubMilestone.atHours} 小時）</div>`
    : "";
  const heroMinPlanHtml = progress.stage.minPlan
    ? `<div class="roadmap-minplan">
        <div class="roadmap-minplan-title">${escapeHtmlAttr(progress.stage.minPlan.title || "保底版")}${progress.stage.minPlan.mins ? `（${escapeHtmlAttr(progress.stage.minPlan.mins)}）` : ""}</div>
        <div class="roadmap-minplan-steps">${escapeHtmlAttr(progress.stage.minPlan.steps || "")}</div>
      </div>`
    : "";

  heroEl.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <span class="badge-blue">當前階段：${escapeHtmlAttr(progress.stage.badgeText)}</span>
        </div>
        <span class="mastered-counter">${hours.toFixed(1)} / ${totalTarget.toLocaleString()} 小時</span>
      </div>
      <p class="helper-text" style="margin-bottom:6px;">${remainText}</p>
      <div class="roadmap-progress-track" aria-hidden="true">
        <div class="roadmap-progress-fill" style="width:${progress.stagePct.toFixed(1)}%"></div>
      </div>
      <div class="cvc-meta" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <span>階段進度 ${Math.round(progress.stagePct)}%（${progress.stage.minHours}–${progress.stage.maxHours}h）</span>
        <span>總進度 ${progress.overallPct.toFixed(1)}%</span>
      </div>
      <div class="roadmap-progress-track" aria-hidden="true">
        <div class="roadmap-progress-fill gold" style="width:${progress.overallPct.toFixed(1)}%"></div>
      </div>
      ${nextSubHtml}
      ${heroMinPlanHtml}
    </div>
  `;

  chipsEl.innerHTML = window.ROADMAP_DATA.stages.map(st => {
    const isSel = st.id === selectedRoadmapStageId;
    const isCur = st.id === progress.stage.id;
    const isDone = hours >= st.maxHours;
    const label = `${st.level.replace(/^CEFR\s+/i, "")}${isCur ? " · 目前" : (isDone ? " ✓" : "")}`;
    return `<button type="button" class="chip ${isSel ? "active" : ""}" data-roadmap-stage="${escapeHtmlAttr(st.id)}" aria-pressed="${isSel ? "true" : "false"}">${escapeHtmlAttr(label)}</button>`;
  }).join("");

  chipsEl.querySelectorAll("[data-roadmap-stage]").forEach(btn => {
    btn.addEventListener("click", () => {
      selectedRoadmapStageId = btn.dataset.roadmapStage;
      renderRoadmap();
    });
  });

  const stage = getStageByIdSafe(selectedRoadmapStageId);
  const gateItems = getGateItemsForStage(stage);
  const gateMap = isPlainObject(state.gateChecks) ? state.gateChecks : {};
  const gateDone = gateItems.filter(g => gateMap[g.id] === 1).length;

  const coreFocusHtml = Array.isArray(stage.coreFocus) && stage.coreFocus.length
    ? `<h3 style="font-size:0.95rem;margin:12px 0 6px;">核心訓練重點</h3>
      <ul class="roadmap-list">${stage.coreFocus.map(cf => `<li><strong>${escapeHtmlAttr(cf.title)}：</strong>${escapeHtmlAttr(cf.detail)}</li>`).join("")}</ul>`
    : "";

  const materialsHtml = Array.isArray(stage.materials) && stage.materials.length
    ? `<h3 style="font-size:0.95rem;margin:12px 0 6px;">推薦素材與工具</h3>
      <ul class="roadmap-list">${stage.materials.map(m => `<li><a href="${escapeHtmlAttr(m.url)}" target="_blank" rel="noopener noreferrer">${escapeHtmlAttr(m.label)} ↗</a>${m.note ? ` — ${escapeHtmlAttr(m.note)}` : ""}</li>`).join("")}</ul>`
    : "";

  const gatesHtml = gateItems.length
    ? `<div class="section-title-row" style="margin-top:12px;">
        <h3 style="font-size:0.95rem;margin:0;">進階自檢 Gate</h3>
        <span class="badge-blue">${gateDone} / ${gateItems.length}</span>
      </div>
      <div class="stack-list compact">
        ${gateItems.map(g => {
          const checked = gateMap[g.id] === 1;
          const metaHtml = (g.metric || g.target)
            ? `<div class="gate-meta">
                ${g.metric ? `<span>評估：${escapeHtmlAttr(g.metric)}</span>` : ""}
                ${g.target ? `<span class="gate-target">目標：${escapeHtmlAttr(g.target)}</span>` : ""}
              </div>`
            : "";
          return `<button type="button" class="gate-item ${checked ? "checked" : ""}" role="checkbox" aria-checked="${checked ? "true" : "false"}" data-gate-id="${escapeHtmlAttr(g.id)}">
            <span class="gate-check-box" aria-hidden="true">${checked ? "✓" : ""}</span>
            <span class="gate-body">
              <span class="gate-label">${escapeHtmlAttr(g.label)}</span>
              ${metaHtml}
            </span>
          </button>`;
        }).join("")}
      </div>`
    : "";

  const subMilestones = Array.isArray(stage.subMilestones) ? stage.subMilestones : [];
  let firstUpcomingFound = false;
  const subMsHtml = subMilestones.length
    ? `<h3 style="font-size:0.95rem;margin:12px 0 6px;">階段內小里程碑</h3>
      <ul class="submilestone-list">
        ${subMilestones.map(m => {
          const reached = hours >= m.atHours;
          let cls = "";
          if (reached) cls = "reached";
          else if (!firstUpcomingFound) { cls = "next"; firstUpcomingFound = true; }
          return `<li class="submilestone-item ${cls}">
            <span class="submilestone-hours">${reached ? "✓" : "○"} ${m.atHours}h</span>
            <span>${escapeHtmlAttr(m.label)}</span>
          </li>`;
        }).join("")}
      </ul>`
    : "";

  detailEl.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2>${escapeHtmlAttr(stage.badgeText)}</h2>
          <div class="cvc-meta">${stage.minHours}–${stage.maxHours} 小時${stage.monthsEst ? ` · ${escapeHtmlAttr(stage.monthsEst)}` : ""}</div>
        </div>
      </div>
      <p class="helper-text" style="margin-bottom:8px;">${escapeHtmlAttr(stage.summary || stage.goal || "")}</p>
      ${coreFocusHtml}
      ${materialsHtml}
      ${gatesHtml}
      ${subMsHtml}
      <div style="margin-top:14px;">
        <button type="button" class="btn btn-primary" id="btn-roadmap-ai">🤖 查看「${escapeHtmlAttr(stage.level)}」專屬 AI 指令 →</button>
      </div>
    </div>
  `;

  detailEl.querySelectorAll("[data-gate-id]").forEach(btn => {
    btn.addEventListener("click", () => {
      toggleGateCheck(btn.dataset.gateId);
    });
  });

  const aiJumpBtn = document.getElementById("btn-roadmap-ai");
  if (aiJumpBtn) {
    aiJumpBtn.addEventListener("click", () => {
      activeAiStageFilter = VALID_AI_STAGE_FILTERS.has(stage.id) ? stage.id : "current";
      uiState.activeAiStageFilter = activeAiStageFilter;
      uiState.lastActiveDate = getTodayStr();
      saveUiState();
      renderAI();
      const aiNavBtn = document.querySelector('.nav-btn[data-target="tab-ai"]');
      if (aiNavBtn) aiNavBtn.click();
      else switchTab("tab-ai");
    });
  }

  const ex = window.ROADMAP_DATA.examInfo;
  if (ex) {
    const phasesHtml = Array.isArray(ex.phases) && ex.phases.length
      ? `<ul class="roadmap-list">${ex.phases.map(ph => `<li><strong>${escapeHtmlAttr(ph.name)}：</strong>${escapeHtmlAttr(ph.desc)}</li>`).join("")}</ul>`
      : "";
    const funcsHtml = Array.isArray(ex.functions) && ex.functions.length
      ? `<h3 style="font-size:0.95rem;margin:10px 0 6px;">核心語言功能（8 項）</h3>
        <ul class="roadmap-list">${ex.functions.map(fn => `<li>${escapeHtmlAttr(fn)}</li>`).join("")}</ul>`
      : "";
    const urlsHtml = Array.isArray(ex.officialUrls) && ex.officialUrls.length
      ? `<div class="inline-btns" style="margin-top:10px;">
          ${ex.officialUrls.map(u => `<a class="btn-mini task-ext-link" href="${escapeHtmlAttr(u.url)}" target="_blank" rel="noopener noreferrer">${escapeHtmlAttr(u.label)} ↗</a>`).join("")}
        </div>`
      : "";
    examEl.innerHTML = `
      <div class="card">
        <h2>🎓 ${escapeHtmlAttr(ex.name || "Trinity GESE Grade 7")}</h2>
        ${ex.durationNote ? `<p class="helper-text" style="margin-top:6px;margin-bottom:8px;">${escapeHtmlAttr(ex.durationNote)}</p>` : ""}
        ${phasesHtml}
        ${funcsHtml}
        ${ex.languageNote ? `<div class="roadmap-meta-note">${escapeHtmlAttr(ex.languageNote)}</div>` : ""}
        ${ex.lastChecked ? `<div class="roadmap-meta-note">最後檢視：${escapeHtmlAttr(ex.lastChecked)}</div>` : ""}
        ${urlsHtml}
      </div>
    `;
  } else {
    examEl.innerHTML = "";
  }
}

// ==========================================
// 5. 底部導航切換、初始化與備份視窗
// ==========================================

function switchTab(targetTab, { skipScroll = false, skipSave = false } = {}) {
  if (!VALID_TABS.has(targetTab)) return;
  const panel = document.getElementById(targetTab);
  if (!panel) return;

  stopSpeech();
  if (targetTab !== "tab-ipa") {
    stopCameraMirror();
  }
  document.querySelectorAll(".nav-btn").forEach(b => {
    const isAct = b.dataset.target === targetTab;
    b.classList.toggle("active", isAct);
    if (isAct) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  document.querySelectorAll(".tab-panel").forEach(p => {
    p.classList.toggle("active", p.id === targetTab);
  });

  if (targetTab === "tab-roadmap") {
    renderRoadmap();
  }

  if (!skipSave) {
    uiState.activeTab = targetTab;
    uiState.lastActiveDate = getTodayStr();
    saveUiState();
  }

  syncTimerFromClock();
  syncDayRollover();
  renderResumeBanner();
  if (!skipScroll) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    switchTab(btn.dataset.target);
  });
});

const levelBadgeBtn = document.getElementById("current-level-badge");
if (levelBadgeBtn) {
  levelBadgeBtn.addEventListener("click", () => {
    switchTab("tab-roadmap");
  });
}

const roadmapBackBtn = document.getElementById("btn-roadmap-back");
if (roadmapBackBtn) {
  roadmapBackBtn.addEventListener("click", () => {
    const dailyBtn = document.querySelector('.nav-btn[data-target="tab-daily"]');
    if (dailyBtn) dailyBtn.click();
    else switchTab("tab-daily");
  });
}

const resumeLastBtn = document.getElementById("btn-resume-last");
if (resumeLastBtn) {
  resumeLastBtn.addEventListener("click", goToLastSpot);
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    stopSpeech();
  } else if (document.visibilityState === "visible") {
    syncTimerFromClock();
    syncDayRollover();
  }
});

window.addEventListener("pagehide", () => {
  stopSpeech();
  stopCameraMirror();
});

const appVersionEl = document.getElementById("app-version");
if (appVersionEl) appVersionEl.textContent = APP_VERSION;
const backupVersionEl = document.getElementById("backup-version");
if (backupVersionEl) backupVersionEl.textContent = APP_VERSION;
const hcVersionEl = document.getElementById("hc-version");
if (hcVersionEl) hcVersionEl.textContent = APP_VERSION;

syncFilterChipGroup("phrase-filters", "data-cat", activePhraseCat);
syncFilterChipGroup("ipa-filters", "data-group", activeIpaGroup);
syncFilterChipGroup("phonics-filters", "data-pcat", activePhonicsTab);
syncFilterChipGroup("ai-stage-filters", "data-ai-stage", activeAiStageFilter);
syncPhonicsRateButtons();

updateStreakAndHeader();
renderChecklist();
updateTimerUI();
syncPhonicsFilterCounts();
renderPhrases();
renderPhonics();
renderIPA();
renderAI();
renderRoadmap();
renderResumeBanner();

if (uiState.lastActiveDate === getTodayStr() && uiState.activeTab !== "tab-daily") {
  switchTab(uiState.activeTab, { skipScroll: true, skipSave: true });
}

loadAudioManifest();
if (storageReadFailed && storageReadErrorMsg) {
  showToast(`⚠️ ${storageReadErrorMsg}`, 4500);
}

document.getElementById("btn-rescue-15").addEventListener("click", () => {
  syncDayRollover();
  const rec = getTodayRecord();
  const prevTasks = [...rec.tasks];
  const prevTotalMins = state.totalMins;
  ["t1", "t2"].forEach(id => {
    if (!rec.tasks.includes(id)) {
      rec.tasks.push(id);
      const t = DAILY_TASKS.find(x => x.id === id);
      if (t) state.totalMins += t.mins;
    }
  });
  const saved = saveState();
  if (!saved) {
    rec.tasks = prevTasks;
    state.totalMins = prevTotalMins;
  } else {
    showToast("⚡ 已完成 15 分鐘保底包，火焰已點亮！");
  }
  renderChecklist();
  updateStreakAndHeader();
  renderRoadmap();
});

const backupModal = document.getElementById("backup-modal");
const backupTextarea = document.getElementById("backup-textarea");
document.getElementById("btn-open-backup").addEventListener("click", () => {
  mergeDiskExtrasIntoState(state);
  backupTextarea.value = JSON.stringify(state, null, 2);
  backupModal.classList.remove("hidden");
});
document.getElementById("btn-close-backup").addEventListener("click", () => {
  backupModal.classList.add("hidden");
});

function importBackupJsonText(rawText) {
  const trimmed = (rawText || "").trim();
  if (!trimmed) {
    showToast("❌ 請先貼上或選擇備份 JSON 內容", 3000);
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    showToast("❌ JSON 格式有誤，請檢查後再試", 3200);
    return;
  }

  const result = validateAndNormalizeState(parsed);
  if (!result.ok) {
    showToast(`❌ 備份結構無效：${result.error}`, 4000);
    return;
  }

  const curHours = (state.totalMins / 60).toFixed(1);
  const newHours = (result.data.totalMins / 60).toFixed(1);
  const confirmed = window.confirm(
    `確定要還原這份備份嗎？目前紀錄會被覆寫。\n\n` +
    `目前進度：${curHours} 小時｜連續 ${state.streak} 天\n` +
    `還原進度：${newHours} 小時｜連續 ${result.data.streak} 天\n\n` +
    `（建議覆寫前先複製或下載留存一份現有 JSON 備份）`
  );
  if (!confirmed) return;

  const prevState = state;
  state = result.data;
  if (!saveState({ replaceAll: true })) {
    state = prevState;
    showToast("⚠️ 還原中止：無法寫入瀏覽器儲存空間，原有狀態已保留", 4500);
    return;
  }

  updateStreakAndHeader();
  renderChecklist();
  renderPhrases();
  renderPhonics();
  renderAI();
  renderRoadmap();
  try {
    window.dispatchEvent(new CustomEvent("bno:remote-sync", { detail: { updatedAt: Date.now(), source: "import" } }));
  } catch {}
  showToast("✅ 學習紀錄已還原！");
  backupModal.classList.add("hidden");
}

document.getElementById("btn-export-json").addEventListener("click", () => {
  mergeDiskExtrasIntoState(state);
  backupTextarea.value = JSON.stringify(state, null, 2);
  copyTextFallback(
    backupTextarea.value,
    "✅ 已複製備份 JSON！請貼到筆記或雲端保存",
    "⚠️ 自動複製失敗，請長按備份欄內的 JSON 手動全選複製"
  );
});

const btnDownloadJson = document.getElementById("btn-download-json");
if (btnDownloadJson) {
  btnDownloadJson.addEventListener("click", () => {
    mergeDiskExtrasIntoState(state);
    const jsonText = JSON.stringify(state, null, 2);
    backupTextarea.value = jsonText;
    const filename = `bno-b2-backup-${getTodayStr()}.json`;
    try {
      const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`📥 已下載備份檔：${filename}`, 3200);
    } catch (err) {
      console.warn("JSON download failed:", err);
      showToast("⚠️ 無法直接下載檔案，請改按「⬇ 複製 JSON」手動備份", 4200);
    }
  });
}

const btnImportFile = document.getElementById("btn-import-file");
const backupFileInput = document.getElementById("backup-file-input");
if (btnImportFile && backupFileInput) {
  btnImportFile.addEventListener("click", () => {
    backupFileInput.value = "";
    backupFileInput.click();
  });
  backupFileInput.addEventListener("change", () => {
    const file = backupFileInput.files && backupFileInput.files[0];
    if (!file) return;
    const handleText = (text) => {
      backupTextarea.value = text;
      importBackupJsonText(text);
    };
    if (typeof file.text === "function") {
      file.text().then(handleText).catch(() => {
        showToast("❌ 無法讀取所選檔案，請確認為 UTF-8 .json 備份檔", 3600);
      });
    } else {
      const reader = new FileReader();
      reader.onload = () => handleText(String(reader.result || ""));
      reader.onerror = () => showToast("❌ 無法讀取所選檔案，請確認為 UTF-8 .json 備份檔", 3600);
      reader.readAsText(file, "utf-8");
    }
  });
}

document.getElementById("btn-import-json").addEventListener("click", () => {
  importBackupJsonText(backupTextarea.value);
});

document.getElementById("btn-reset-today").addEventListener("click", () => {
  if (syncDayRollover()) {
    showToast("📅 已跨日，已切換至今日清單，未清除尋日紀錄", 3500);
    return;
  }
  const rec = getTodayRecord();
  const prevTodayMins = getRecordMins(rec);
  if (rec.tasks.length === 0 && !rec.bonusMins) {
    showToast("今日未有可重設的勾選或加時紀錄", 2500);
    return;
  }

  const today = getTodayStr();
  const willRollbackFlame = prevTodayMins >= 15 && state.lastLitDate === today;
  const confirmed = window.confirm(
    `確定要重設今日（${today}）的打卡紀錄嗎？\n\n` +
    `將清除：${rec.tasks.length} 項任務勾選、共 ${prevTodayMins} 分鐘` +
    (willRollbackFlame ? `\n（今日已點亮的火焰與連續天數將同步回滾）` : "")
  );
  if (!confirmed) return;

  const prevTotalMins = state.totalMins;
  const prevTasks = [...rec.tasks];
  const prevBonusMins = rec.bonusMins || 0;
  const prevStreak = state.streak;
  const prevLastLitDate = state.lastLitDate;

  state.totalMins = Math.max(0, state.totalMins - prevTodayMins);
  rec.tasks = [];
  rec.bonusMins = 0;
  const flameRolledBack = rollbackTodayFlameIfNeeded(prevTodayMins, 0);

  if (!saveState()) {
    state.totalMins = prevTotalMins;
    rec.tasks = prevTasks;
    rec.bonusMins = prevBonusMins;
    state.streak = prevStreak;
    state.lastLitDate = prevLastLitDate;
    showToast("⚠️ 重設中止：無法寫入瀏覽器儲存空間，今日紀錄已保留", 4500);
    return;
  }

  backupTextarea.value = JSON.stringify(state, null, 2);
  renderChecklist();
  updateStreakAndHeader();
  renderRoadmap();
  showToast(flameRolledBack ? "↺ 已重設今日勾選，火焰已同步回滾" : "↺ 已重設今日勾選");
});

function updateOnlineStatus(notify) {
  const banner = document.getElementById("offline-banner");
  const isOffline = navigator.onLine === false;
  if (banner) {
    banner.classList.toggle("hidden", !isOffline);
  }
  if (notify) {
    if (isOffline) {
      showToast("📡 目前離線：打卡進度仍會存喺本機", 3000);
    } else {
      showToast("📶 已重新連線", 2200);
    }
  }
}

updateOnlineStatus(false);
window.addEventListener("offline", () => updateOnlineStatus(true));
window.addEventListener("online", () => updateOnlineStatus(true));

// ==========================================
// 5B. F15 跨裝置同步橋接物件（window.BNOAppBridge）
// ==========================================

function applyRemoteState(remoteData) {
  if (!isPlainObject(remoteData)) return false;
  const result = validateAndNormalizeState(remoteData);
  if (!result.ok) {
    console.warn("applyRemoteState rejected invalid data:", result.error);
    return false;
  }
  const prevState = state;
  isApplyingRemote = true;
  try {
    state = result.data;
    if (!saveState({ skipSync: true, replaceAll: true })) {
      state = prevState;
      return false;
    }
    updateStreakAndHeader({ skipSync: true });
    renderChecklist();
    renderPhrases();
    renderPhonics();
    renderIPA();
    renderAI();
    renderRoadmap();
    if (backupModal && !backupModal.classList.contains("hidden") && backupTextarea) {
      backupTextarea.value = JSON.stringify(state, null, 2);
    }
    try {
      window.dispatchEvent(new CustomEvent("bno:remote-sync", { detail: { updatedAt: Date.now(), source: "remote" } }));
    } catch {}
    return true;
  } finally {
    isApplyingRemote = false;
  }
}

if (typeof window !== "undefined") {
  window.BNOAppBridge = {
    getVersion: () => APP_VERSION,
    storageKey: STORAGE_KEY,
    createDefaultState,
    validateState: validateAndNormalizeState,
    getState: () => {
      const copy = safeDeepClone(state);
      mergeDiskExtrasIntoState(copy);
      return copy;
    },
    getDiskState: () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return safeDeepClone(state);
        const parsed = JSON.parse(raw);
        const res = validateAndNormalizeState(parsed);
        return res.ok ? res.data : safeDeepClone(state);
      } catch {
        return safeDeepClone(state);
      }
    },
    getRecordMins,
    getTodayStr,
    getYesterdayStr,
    showToast,
    applyRemoteState
  };
}

// ==========================================
// 6. Service Worker 註冊與自動更新（SKIP_WAITING）
// ==========================================

if ("serviceWorker" in navigator) {
  let swRefreshing = false;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || swRefreshing) return;
    swRefreshing = true;
    window.location.reload();
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
      .then((reg) => {
        if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
        reg.addEventListener("updatefound", () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener("statechange", () => {
            if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
              newWorker.postMessage({ type: "SKIP_WAITING" });
            }
          });
        });
      })
      .catch((err) => {
        console.warn("ServiceWorker registration failed:", err);
      });
  });
}
