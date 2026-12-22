// 版本：v2026-12-21-n（底稿：v2026-12-21-m）
// 更新摘要：
// 1. 接入 A1–B2 學習路線圖模組（roadmap-data.js）：新增 HAS_ROADMAP 防缺檔開關；即使 roadmap-data.js 未同步載入，App 仍可正常啟動唔會白屏。
// 2. 持久化狀態新增 gateChecks（plain object、避開 UNSAFE_KEYS、僅允許整數 0 或 1），向後相容舊版 JSON 備份（缺失時預設 {}）。
// 3. updateStreakAndHeader() 改讀 ROADMAP_HELPERS.getRoadmapStageProgress(hours) 與 ROADMAP_DATA.totalTargetHours（缺檔自動退回預設門檻 0/50/250/700/1460 小時）。
// 4. renderChecklist() 支援 taskOverrides 文案覆寫（鎖死 id 與 mins，唔影響 getRecordMins() / 熱身 / 保底包計時邏輯），並於清單頂部顯示當前階段 minPlan 保底提示。
// 5. 保留 v2026-12-21-m 所有既有修復：全站儲存失敗回滾、離線狀態提示條、下載/匯入 .json 備份檔、漏日友善進度、runTTSAsync() 動態逾時、雙引擎 MP3/TTS、CVC 事件驅動逐格發音、copyTextFallback()、UTC getWeeklyActiveDays()、完整 JSON 驗證與「上次停喺邊」記憶。

const APP_VERSION = "v2026-12-21-n";
const APP_CACHE_VER = "2026-12-21-n";
const HAS_ROADMAP = Boolean(
  typeof window !== "undefined" &&
  window.ROADMAP_DATA &&
  window.ROADMAP_HELPERS &&
  Array.isArray(window.ROADMAP_DATA.stages) &&
  window.ROADMAP_DATA.stages.length > 0 &&
  typeof window.ROADMAP_HELPERS.getRoadmapStageProgress === "function"
);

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
// 2. 狀態管理（LocalStorage 持久化儲存＋結構驗證）
// ==========================================

const STORAGE_KEY = "bno_b2_english_state_v1";
const VOICE_PREF_KEY = "bno_b2_uk_voice_v1";
const UI_STATE_KEY = "bno_b2_ui_state_v1";
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const STATE_KEYS = ["totalMins", "streak", "lastLitDate", "dailyLog", "phraseStars", "selectedSlots", "phonicsStars", "gateChecks"];

const VALID_TABS = new Set(["tab-daily", "tab-phrases", "tab-phonics", "tab-ipa", "tab-ai"]);
const VALID_PHRASE_CATS = new Set(["all", "supermarket", "school", "gp", "home", "polite"]);
const VALID_IPA_GROUPS = new Set(["all", "fricatives", "vowels", "liquids", "finals"]);
const VALID_PHONICS_TABS = new Set(["letters", "cvc", "digraphs", "magice"]);

function isPlainObject(val) {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function escapeHtmlAttr(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function getTotalTargetHours() {
  if (
    HAS_ROADMAP &&
    typeof window.ROADMAP_DATA.totalTargetHours === "number" &&
    Number.isFinite(window.ROADMAP_DATA.totalTargetHours) &&
    window.ROADMAP_DATA.totalTargetHours > 0
  ) {
    return window.ROADMAP_DATA.totalTargetHours;
  }
  return 1460;
}

function getFallbackStageBadge(hours) {
  if (hours >= 700) return "B2 GESE 7 衝刺";
  if (hours >= 250) return "B1 敘事進階期";
  if (hours >= 50) return "A2 生活溝通期";
  return "A1 破冰起步期";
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

  // 向後相容舊備份：缺失 gateChecks 時保留預設 {}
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

  return { ok: true, data: clean };
}

function getTodayStr() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
}

function getYesterdayStr() {
  const d = new Date(Date.now() - 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(d);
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

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    console.warn("saveState failed:", err);
    showToast("⚠️ 儲存失敗！可能為無痕模式或空間已滿，請先按右上角 💾 複製備份 JSON", 4500);
    return false;
  }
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

function updateStreakAndHeader() {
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
  if (stateChanged && !saveState()) {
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
  document.getElementById("total-hours").textContent = hours.toFixed(1);

  const totalTargetHours = getTotalTargetHours();
  const totalPct = Math.min(100, (hours / totalTargetHours) * 100);
  const totalBar = document.getElementById("total-bar");
  if (totalBar) totalBar.style.width = `${totalPct}%`;

  const levelBadge = document.getElementById("current-level-badge");
  if (HAS_ROADMAP) {
    const progress = window.ROADMAP_HELPERS.getRoadmapStageProgress(hours);
    if (levelBadge) {
      levelBadge.textContent = (progress && progress.stage && progress.stage.badgeText)
        ? progress.stage.badgeText
        : getFallbackStageBadge(hours);
      if (progress && progress.nextStage && typeof progress.remainingToNext === "number") {
        levelBadge.title = `距離 ${progress.nextStage.level} 還差 ${progress.remainingToNext.toFixed(1)} 小時（點擊查看 A1–B2 學習路線圖）`;
      } else {
        levelBadge.title = `目標 ${totalTargetHours.toLocaleString("en-GB")} 小時（點擊查看 A1–B2 學習路線圖）`;
      }
    }
  } else if (levelBadge) {
    levelBadge.textContent = getFallbackStageBadge(hours);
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
  s: "suh",
  a: "ah",
  t: "tuh",
  p: "puh",
  i: "ih",
  n: "nuh",
  c: "kuh",
  k: "kuh",
  e: "eh",
  h: "huh",
  r: "ruh",
  m: "muh",
  d: "duh",
  g: "guh",
  o: "aw",
  u: "uh",
  l: "luh",
  f: "fuh",
  b: "buh",
  j: "juh",
  z: "zuh",
  w: "wuh",
  v: "vuh",
  q: "kwuh",
  x: "kuh suh",
  y: "yuh"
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

function syncDayRollover() {
  const currentToday = getTodayStr();
  if (currentToday !== lastRenderedDate) {
    lastRenderedDate = currentToday;
    renderChecklist();
    updateStreakAndHeader();
    renderResumeBanner();
    return true;
  }
  return false;
}

function renderChecklist() {
  const container = document.getElementById("checklist-container");
  lastRenderedDate = getTodayStr();
  const rec = getTodayRecord();

  const currentStage = (HAS_ROADMAP && typeof window.ROADMAP_HELPERS.getRoadmapStage === "function")
    ? window.ROADMAP_HELPERS.getRoadmapStage(state.totalMins / 60)
    : null;
  const activeTasks = (HAS_ROADMAP && currentStage && typeof window.ROADMAP_HELPERS.getEffectiveDailyTasks === "function")
    ? window.ROADMAP_HELPERS.getEffectiveDailyTasks(DAILY_TASKS, currentStage.id)
    : DAILY_TASKS;

  const minPlanHtml = (currentStage && currentStage.minPlan)
    ? `
      <div class="roadmap-minplan" role="note" aria-label="目前階段保底版">
        <div class="roadmap-minplan-title">🌱 ${escapeHtmlAttr(currentStage.level)} ${escapeHtmlAttr(currentStage.minPlan.title)}（${escapeHtmlAttr(currentStage.minPlan.mins)}）</div>
        <div class="roadmap-minplan-steps">${escapeHtmlAttr(currentStage.minPlan.steps)}</div>
      </div>
    `
    : "";

  container.innerHTML = minPlanHtml + activeTasks.map(task => {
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
      // 嚴格對照原始 DAILY_TASKS 以鎖死 id 與 mins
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
    });
  });
}

const WARMUP_TOTAL_SECONDS = 300;
let warmupRemaining = WARMUP_TOTAL_SECONDS;
let warmupInterval = null;
let warmupEndTime = null;
let lastWarmupStep = -1;

function updateWarmupUI() {
  const mins = String(Math.floor(warmupRemaining / 60)).padStart(2, "0");
  const secs = String(warmupRemaining % 60).padStart(2, "0");
  const display = document.getElementById("warmup-display");
  const tip = document.getElementById("warmup-tip");
  if (display) display.textContent = `${mins}:${secs}`;

  const elapsed = WARMUP_TOTAL_SECONDS - warmupRemaining;
  const stepIdx = Math.min(WARMUP_STEPS.length - 1, Math.floor(elapsed / 60));
  if (tip && stepIdx !== lastWarmupStep) {
    lastWarmupStep = stepIdx;
    const words = WARMUP_WORDS[stepIdx] || [];
    tip.innerHTML = `
      <div>${escapeHtmlAttr(WARMUP_STEPS[stepIdx])}</div>
      <div class="warmup-words">
        ${words.map(w => `<button type="button" class="btn-mini" data-warmup-word="${escapeHtmlAttr(w)}">🔊 ${escapeHtmlAttr(w)}</button>`).join("")}
      </div>
    `;
    tip.querySelectorAll("[data-warmup-word]").forEach(btn => {
      btn.addEventListener("click", () => speakUK(btn.dataset.warmupWord, 0.8));
    });
  }
}

function stopWarmupTimer() {
  if (warmupInterval !== null) {
    clearInterval(warmupInterval);
    warmupInterval = null;
  }
  warmupEndTime = null;
  const startBtn = document.getElementById("btn-warmup-start");
  if (startBtn) startBtn.textContent = "開始";
}

function startWarmupTimer() {
  if (warmupInterval !== null) {
    stopWarmupTimer();
    return;
  }
  if (warmupRemaining <= 0) {
    warmupRemaining = WARMUP_TOTAL_SECONDS;
    lastWarmupStep = -1;
  }
  warmupEndTime = Date.now() + warmupRemaining * 1000;
  const startBtn = document.getElementById("btn-warmup-start");
  if (startBtn) startBtn.textContent = "暫停";
  updateWarmupUI();

  warmupInterval = setInterval(() => {
    const left = Math.max(0, Math.ceil((warmupEndTime - Date.now()) / 1000));
    warmupRemaining = left;
    updateWarmupUI();
    if (left <= 0) {
      stopWarmupTimer();
      showToast("⏰ 5 分鐘鏡前熱身完成！記得撳「✓ 完成」記時", 3500);
    }
  }, 250);
}

function resetWarmupTimer() {
  stopWarmupTimer();
  warmupRemaining = WARMUP_TOTAL_SECONDS;
  lastWarmupStep = -1;
  updateWarmupUI();
}

const btnWarmupStart = document.getElementById("btn-warmup-start");
if (btnWarmupStart) btnWarmupStart.addEventListener("click", startWarmupTimer);

const btnWarmupReset = document.getElementById("btn-warmup-reset");
if (btnWarmupReset) btnWarmupReset.addEventListener("click", resetWarmupTimer);

const btnWarmupDone = document.getElementById("btn-warmup-done");
if (btnWarmupDone) {
  btnWarmupDone.addEventListener("click", () => {
    syncDayRollover();
    const rec = getTodayRecord();
    const prevTasks = [...rec.tasks];
    const prevBonus = rec.bonusMins || 0;
    const prevTotal = state.totalMins;

    if (!rec.tasks.includes("t1")) {
      rec.tasks.push("t1");
      state.totalMins += 10;
      if (!saveState()) {
        rec.tasks = prevTasks;
        state.totalMins = prevTotal;
        return;
      }
      resetWarmupTimer();
      renderChecklist();
      updateStreakAndHeader();
      showToast("✅ 已自動勾選 t1 鏡前熱身（+10 分鐘）");
    } else {
      rec.bonusMins = prevBonus + 5;
      state.totalMins += 5;
      if (!saveState()) {
        rec.bonusMins = prevBonus;
        state.totalMins = prevTotal;
        return;
      }
      resetWarmupTimer();
      renderChecklist();
      updateStreakAndHeader();
      showToast("✅ 已額外記錄 5 分鐘鏡前熱身（可用 -5分 撤銷）");
    }
  });
}

const btnBonusMins = document.getElementById("btn-bonus-mins");
if (btnBonusMins) {
  btnBonusMins.addEventListener("click", () => {
    syncDayRollover();
    const rec = getTodayRecord();
    const prevBonus = rec.bonusMins || 0;
    const prevTotal = state.totalMins;
    rec.bonusMins = prevBonus + 5;
    state.totalMins += 5;
    if (!saveState()) {
      rec.bonusMins = prevBonus;
      state.totalMins = prevTotal;
      return;
    }
    renderChecklist();
    updateStreakAndHeader();
    showToast("✅ 已手動加時 +5 分鐘");
  });
}

const btnRescue15 = document.getElementById("btn-rescue-15");
if (btnRescue15) {
  btnRescue15.addEventListener("click", () => {
    syncDayRollover();
    const rec = getTodayRecord();
    const curMins = getRecordMins(rec);
    if (curMins >= 15) {
      showToast("今日已達保底 15 分鐘啦！🔥");
      return;
    }
    const need = 15 - curMins;
    const prevBonus = rec.bonusMins || 0;
    const prevTotal = state.totalMins;
    rec.bonusMins = prevBonus + need;
    state.totalMins += need;
    if (!saveState()) {
      rec.bonusMins = prevBonus;
      state.totalMins = prevTotal;
      return;
    }
    renderChecklist();
    updateStreakAndHeader();
    showToast(`🔥 已補齊保底 15 分鐘（+${need} 分），今日繼續保持！`);
  });
}

// ==========================================
// 5. 生活句型分頁
// ==========================================

let activePhraseCat = VALID_PHRASE_CATS.has(uiState.activePhraseCat) ? uiState.activePhraseCat : "all";

function renderPhrases() {
  const container = document.getElementById("phrases-container");
  if (!container) return;
  const list = activePhraseCat === "all"
    ? PHRASES
    : PHRASES.filter(p => p.cat === activePhraseCat);

  container.innerHTML = list.map(p => {
    const selected = state.selectedSlots[p.id] || p.options[0];
    const fullSentence = p.template.replace("{slot}", selected);
    const starVal = state.phraseStars[p.id] || 0;
    const starText = starVal === 2 ? "已熟練" : starVal === 1 ? "練習中" : "未標記";
    return `
      <div class="phrase-card" data-phrase-card="${p.id}">
        <div class="phrase-head">
          <span class="badge">${escapeHtmlAttr(p.catLabel)}</span>
          <button type="button" class="btn-star star-${starVal}" data-star-phrase="${p.id}">${starVal === 2 ? "★★" : starVal === 1 ? "★" : "☆"} ${starText}</button>
        </div>
        <div class="phrase-en">${escapeHtmlAttr(fullSentence)}</div>
        <div class="phrase-zh">${escapeHtmlAttr(p.zh)}</div>
        <div class="phrase-slots">
          ${p.options.map(opt => `
            <button type="button" class="slot-chip ${opt === selected ? "active" : ""}" data-phrase-id="${p.id}" data-slot="${escapeHtmlAttr(opt)}">${escapeHtmlAttr(opt)}</button>
          `).join("")}
        </div>
        <div class="phrase-tip">💡 ${escapeHtmlAttr(p.tip)}</div>
        <div class="phrase-actions">
          <button type="button" class="btn-mini" data-speak-phrase="${escapeHtmlAttr(fullSentence)}" data-rate="1.0" data-pid="${p.id}">🔊 正常 1.0x</button>
          <button type="button" class="btn-mini" data-speak-phrase="${escapeHtmlAttr(fullSentence)}" data-rate="0.75" data-pid="${p.id}">🐢 慢速 0.75x</button>
        </div>
      </div>
    `;
  }).join("");

  container.querySelectorAll("[data-slot]").forEach(btn => {
    btn.addEventListener("click", () => {
      const pid = Number(btn.dataset.phraseId);
      const prevVal = state.selectedSlots[pid];
      state.selectedSlots[pid] = btn.dataset.slot;
      if (!saveState()) {
        if (prevVal === undefined) delete state.selectedSlots[pid];
        else state.selectedSlots[pid] = prevVal;
        return;
      }
      renderPhrases();
    });
  });

  container.querySelectorAll("[data-star-phrase]").forEach(btn => {
    btn.addEventListener("click", () => {
      const pid = Number(btn.dataset.starPhrase);
      const prevVal = state.phraseStars[pid];
      const nextVal = ((prevVal || 0) + 1) % 3;
      state.phraseStars[pid] = nextVal;
      if (!saveState()) {
        if (prevVal === undefined) delete state.phraseStars[pid];
        else state.phraseStars[pid] = prevVal;
        return;
      }
      renderPhrases();
    });
  });

  container.querySelectorAll("[data-speak-phrase]").forEach(btn => {
    btn.addEventListener("click", () => {
      const pid = Number(btn.dataset.pid);
      const p = PHRASES.find(item => item.id === pid);
      if (p) {
        recordLastSpot({
          tab: "tab-phrases",
          phraseCat: activePhraseCat,
          phraseId: pid,
          label: `生活句型：${p.catLabel} #${pid}`
        });
      }
      speakUK(btn.dataset.speakPhrase, Number(btn.dataset.rate) || 1.0);
    });
  });
}

const phraseFilters = document.getElementById("phrase-filters");
if (phraseFilters) {
  phraseFilters.querySelectorAll(".chip").forEach(chip => {
    chip.addEventListener("click", () => {
      activePhraseCat = chip.dataset.cat;
      uiState.activePhraseCat = activePhraseCat;
      saveUiState();
      syncFilterChipGroup("phrase-filters", "data-cat", activePhraseCat);
      renderPhrases();
    });
  });
}

// ==========================================
// 6. 粵語 15 易錯音標 + 口型鏡
// ==========================================

let activeIpaGroup = VALID_IPA_GROUPS.has(uiState.activeIpaGroup) ? uiState.activeIpaGroup : "all";

function renderIPA() {
  const container = document.getElementById("ipa-container");
  if (!container) return;
  const list = activeIpaGroup === "all"
    ? IPA_LIST
    : IPA_LIST.filter(item => item.group === activeIpaGroup);

  container.innerHTML = list.map(item => `
    <div class="ipa-card" data-ipa-card="${item.id}">
      <div class="ipa-title">${escapeHtmlAttr(item.ipa)}</div>
      <div class="ipa-mistake">${escapeHtmlAttr(item.mistake)}</div>
      <div class="ipa-tip">👄 ${escapeHtmlAttr(item.tip)}</div>
      <div class="ipa-words">
        ${item.words.map(w => `
          <button type="button" class="word-btn" data-ipa-word="${escapeHtmlAttr(w.word)}" data-ipa-id="${item.id}">
            <strong>${escapeHtmlAttr(w.word)}</strong>
            <span class="phon">${escapeHtmlAttr(w.phon)}</span>
            <span class="zh">${escapeHtmlAttr(w.zh)}</span>
          </button>
        `).join("")}
      </div>
    </div>
  `).join("");

  container.querySelectorAll("[data-ipa-word]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.ipaId);
      const it = IPA_LIST.find(x => x.id === id);
      if (it) {
        recordLastSpot({
          tab: "tab-ipa",
          ipaGroup: activeIpaGroup,
          ipaId: id,
          label: `粵語糾音：${it.ipa}`
        });
      }
      speakUK(btn.dataset.ipaWord, 0.75);
    });
  });
}

const ipaFilters = document.getElementById("ipa-filters");
if (ipaFilters) {
  ipaFilters.querySelectorAll(".chip").forEach(chip => {
    chip.addEventListener("click", () => {
      activeIpaGroup = chip.dataset.group;
      uiState.activeIpaGroup = activeIpaGroup;
      saveUiState();
      syncFilterChipGroup("ipa-filters", "data-group", activeIpaGroup);
      renderIPA();
    });
  });
}

// ==========================================
// 7. 自然拼讀 Phonics（簡潔穩定版）
// ==========================================

let activePhonicsTab = VALID_PHONICS_TABS.has(uiState.activePhonicsTab) ? uiState.activePhonicsTab : "letters";
let selectedPhonicsLetter = uiState.selectedPhonicsLetter || "s";
let phonicsRate = uiState.phonicsRate === 1 ? 1 : 0.75;

const PHONICS_LETTERS = [
  { ch: "s", sound: "/s/", tip: "舌尖近上牙齦吹氣（蛇聲）", words: ["sun", "sit", "bus"] },
  { ch: "a", sound: "/æ/", tip: "大開口約兩指寬，短促", words: ["ant", "cat", "bag"] },
  { ch: "t", sound: "/t/", tip: "舌尖彈上牙齦吐氣", words: ["top", "ten", "hat"] },
  { ch: "p", sound: "/p/", tip: "雙唇閉合再輕爆氣", words: ["pen", "pig", "cup"] },
  { ch: "i", sound: "/ɪ/", tip: "短衣音，雙唇放鬆急停", words: ["ink", "sit", "pig"] },
  { ch: "n", sound: "/n/", tip: "舌尖頂上牙齦鼻音", words: ["net", "nap", "sun"] },
  { ch: "c", sound: "/k/", tip: "舌根輕彈爆破音", words: ["cat", "cup", "cap"] },
  { ch: "k", sound: "/k/", tip: "同 c，清音不振動", words: ["kid", "kit", "ink"] },
  { ch: "e", sound: "/e/", tip: "小開口約一指寬", words: ["egg", "bed", "red"] },
  { ch: "h", sound: "/h/", tip: "喉嚨輕哈氣", words: ["hat", "hen", "hop"] },
  { ch: "r", sound: "/r/", tip: "舌尖微捲唔掂上顎", words: ["red", "run", "rat"] },
  { ch: "m", sound: "/m/", tip: "雙唇緊閉鼻音哼出", words: ["man", "map", "jam"] },
  { ch: "d", sound: "/d/", tip: "舌尖彈上牙齦濁音", words: ["dog", "dad", "bed"] },
  { ch: "g", sound: "/ɡ/", tip: "舌根振動濁音", words: ["get", "dog", "bag"] },
  { ch: "o", sound: "/ɒ/", tip: "英式短圓唇「柯」", words: ["dog", "hot", "pot"] },
  { ch: "u", sound: "/ʌ/", tip: "短促放鬆「呃」", words: ["up", "cup", "sun"] },
  { ch: "l", sound: "/l/", tip: "舌尖頂住上牙齦", words: ["leg", "lip", "bell"] },
  { ch: "f", sound: "/f/", tip: "上門牙輕貼下唇吹氣", words: ["fan", "fish", "off"] },
  { ch: "b", sound: "/b/", tip: "雙唇閉合濁爆音", words: ["bag", "bed", "bat"] },
  { ch: "j", sound: "/dʒ/", tip: "濁塞擦音，聲帶振動", words: ["jam", "jet", "jog"] },
  { ch: "z", sound: "/z/", tip: "蜜蜂嗡嗡聲（振動）", words: ["zip", "zoo", "buzz"] },
  { ch: "w", sound: "/w/", tip: "雙唇撮圓再滑開", words: ["wet", "win", "web"] },
  { ch: "v", sound: "/v/", tip: "上門牙輕觸下唇振動", words: ["van", "vet", "vat"] },
  { ch: "q", sound: "/kw/", tip: "常配 u，讀作 kw", words: ["quiz", "quit", "quick"] },
  { ch: "x", sound: "/ks/", tip: "字尾讀 k + s", words: ["box", "six", "fox"] },
  { ch: "y", sound: "/j/", tip: "字首讀輕柔「也」", words: ["yes", "yap", "yet"] }
];

const CVC_WORDS = [
  { id: "cat", letters: ["c", "a", "t"], word: "cat", zh: "貓" },
  { id: "bed", letters: ["b", "e", "d"], word: "bed", zh: "床" },
  { id: "sit", letters: ["s", "i", "t"], word: "sit", zh: "坐" },
  { id: "dog", letters: ["d", "o", "g"], word: "dog", zh: "狗" },
  { id: "sun", letters: ["s", "u", "n"], word: "sun", zh: "太陽" },
  { id: "milk", letters: ["m", "i", "l", "k"], word: "milk", zh: "牛奶" }
];

const DIGRAPHS = [
  { id: "sh", combo: "sh", sound: "/ʃ/", words: ["ship", "fish", "shop"] },
  { id: "ch", combo: "ch", sound: "/tʃ/", words: ["chip", "chat", "lunch"] },
  { id: "th", combo: "th", sound: "/θ/ /ð/", words: ["three", "this", "bath"] },
  { id: "ee", combo: "ee", sound: "/iː/", words: ["sheep", "tree", "see"] }
];

const MAGICE_WORDS = [
  { id: "cap-cape", base: "cap", magic: "cape", note: "短 /æ/ → 長 /eɪ/" },
  { id: "hop-hope", base: "hop", magic: "hope", note: "短 /ɒ/ → 英式 /əʊ/" },
  { id: "kit-kite", base: "kit", magic: "kite", note: "短 /ɪ/ → /aɪ/" }
];

function updatePhonicsVoiceBar() {
  const bar = document.getElementById("phonics-voice-status");
  if (!bar) return;
  const v = pickBestUKVoice();
  const engine = hasAnyPhonicsAudio() ? "母語 MP3 優先" : "en-GB 語音";
  bar.textContent = v ? `${engine}｜${v.name}` : `${engine}（預設英式）`;
}

function renderPhonics() {
  const container = document.getElementById("phonics-container");
  if (!container) return;
  updatePhonicsVoiceBar();
  syncPhonicsRateButtons();

  if (activePhonicsTab === "letters") {
    const cur = PHONICS_LETTERS.find(l => l.ch === selectedPhonicsLetter) || PHONICS_LETTERS[0];
    container.innerHTML = `
      <div class="phonics-grid">
        ${PHONICS_LETTERS.map(l => `
          <button type="button" class="letter-tile ${l.ch === cur.ch ? "active" : ""}" data-select-letter="${l.ch}">${l.ch}</button>
        `).join("")}
      </div>
      <div class="letter-detail-card">
        <div class="letter-detail-head">
          <strong class="big-letter">${cur.ch}</strong>
          <span class="badge">${escapeHtmlAttr(cur.sound)}</span>
          <button type="button" class="btn-mini" data-play-phoneme="${cur.ch}">🔊 讀音素</button>
        </div>
        <div class="phonics-tip">${escapeHtmlAttr(cur.tip)}</div>
        <div class="phrase-actions">
          ${cur.words.map(w => `<button type="button" class="btn-mini" data-play-word="${escapeHtmlAttr(w)}">🔊 ${escapeHtmlAttr(w)}</button>`).join("")}
        </div>
      </div>
    `;
    container.querySelectorAll("[data-select-letter]").forEach(btn => {
      btn.addEventListener("click", () => {
        selectedPhonicsLetter = btn.dataset.selectLetter;
        uiState.selectedPhonicsLetter = selectedPhonicsLetter;
        saveUiState();
        recordLastSpot({ tab: "tab-phonics", phonicsTab: "letters", phonicsItemId: selectedPhonicsLetter, label: `自然拼讀：字母 ${selectedPhonicsLetter}` });
        renderPhonics();
        speakPhoneme(selectedPhonicsLetter);
      });
    });
    container.querySelectorAll("[data-play-phoneme]").forEach(btn => {
      btn.addEventListener("click", () => speakPhoneme(btn.dataset.playPhoneme));
    });
    container.querySelectorAll("[data-play-word]").forEach(btn => {
      btn.addEventListener("click", () => speakUK(btn.dataset.playWord, phonicsRate));
    });
  } else if (activePhonicsTab === "cvc") {
    container.innerHTML = CVC_WORDS.map(item => {
      const done = state.phonicsStars[item.id] === 1;
      return `
        <div class="phonics-card" data-cvc-card="${item.id}">
          <div class="phrase-head">
            <strong>${escapeHtmlAttr(item.word)}（${escapeHtmlAttr(item.zh)}）</strong>
            <button type="button" class="btn-star ${done ? "star-2" : ""}" data-star-phonics="${item.id}">${done ? "★ 已掌握" : "☆ 未標記"}</button>
          </div>
          <div class="cvc-tiles">
            ${item.letters.map((ch, idx) => `<span class="cvc-tile" data-cvc-tile="${item.id}-${idx}">${escapeHtmlAttr(ch)}</span>`).join("")}
          </div>
          <div class="phrase-actions">
            <button type="button" class="btn-mini" data-blend-id="${item.id}">🔊 逐格拼讀</button>
            <button type="button" class="btn-mini" data-play-word="${escapeHtmlAttr(item.word)}">🔊 整字發音</button>
          </div>
        </div>
      `;
    }).join("");
    container.querySelectorAll("[data-blend-id]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const item = CVC_WORDS.find(x => x.id === btn.dataset.blendId);
        if (!item) return;
        stopSpeech();
        const myRun = blendRunId;
        recordLastSpot({ tab: "tab-phonics", phonicsTab: "cvc", phonicsItemId: item.id, label: `自然拼讀：拼讀 ${item.word}` });
        for (let i = 0; i < item.letters.length; i++) {
          if (myRun !== blendRunId) return;
          document.querySelectorAll(".blending-active").forEach(el => el.classList.remove("blending-active"));
          const tile = document.querySelector(`[data-cvc-tile="${item.id}-${i}"]`);
          if (tile) tile.classList.add("blending-active");
          const ok = await speakPhonemeAsync(item.letters[i], { keepBlend: true, expectedRunId: myRun });
          if (!ok || myRun !== blendRunId) return;
          const waited = await waitBlend(180, myRun);
          if (!waited) return;
        }
        document.querySelectorAll(".blending-active").forEach(el => el.classList.remove("blending-active"));
        await speakUKAsync(item.word, phonicsRate, { keepBlend: true, expectedRunId: myRun });
      });
    });
    container.querySelectorAll("[data-play-word]").forEach(btn => {
      btn.addEventListener("click", () => speakUK(btn.dataset.playWord, phonicsRate));
    });
    container.querySelectorAll("[data-star-phonics]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.starPhonics;
        const prev = state.phonicsStars[id];
        state.phonicsStars[id] = prev === 1 ? 0 : 1;
        if (!saveState()) {
          if (prev === undefined) delete state.phonicsStars[id];
          else state.phonicsStars[id] = prev;
          return;
        }
        renderPhonics();
      });
    });
  } else if (activePhonicsTab === "digraphs") {
    container.innerHTML = DIGRAPHS.map(d => `
      <div class="phonics-card" data-digraph-card="${d.id}">
        <div class="phrase-head"><strong>${escapeHtmlAttr(d.combo)}</strong><span class="badge">${escapeHtmlAttr(d.sound)}</span></div>
        <div class="phrase-actions">
          ${d.words.map(w => `<button type="button" class="btn-mini" data-play-word="${escapeHtmlAttr(w)}" data-dg="${d.id}">🔊 ${escapeHtmlAttr(w)}</button>`).join("")}
        </div>
      </div>
    `).join("");
    container.querySelectorAll("[data-play-word]").forEach(btn => {
      btn.addEventListener("click", () => {
        recordLastSpot({ tab: "tab-phonics", phonicsTab: "digraphs", phonicsItemId: btn.dataset.dg, label: `自然拼讀：雙字母 ${btn.dataset.dg}` });
        speakUK(btn.dataset.playWord, phonicsRate);
      });
    });
  } else {
    container.innerHTML = MAGICE_WORDS.map(m => `
      <div class="phonics-card" data-magice-card="${m.id}">
        <div class="phrase-head"><strong>${escapeHtmlAttr(m.base)} → ${escapeHtmlAttr(m.magic)}</strong><span class="badge">${escapeHtmlAttr(m.note)}</span></div>
        <div class="phrase-actions">
          <button type="button" class="btn-mini" data-play-word="${escapeHtmlAttr(m.base)}" data-me="${m.id}">🔊 ${escapeHtmlAttr(m.base)}</button>
          <button type="button" class="btn-mini" data-play-word="${escapeHtmlAttr(m.magic)}" data-me="${m.id}">🔊 ${escapeHtmlAttr(m.magic)}</button>
        </div>
      </div>
    `).join("");
    container.querySelectorAll("[data-play-word]").forEach(btn => {
      btn.addEventListener("click", () => {
        recordLastSpot({ tab: "tab-phonics", phonicsTab: "magice", phonicsItemId: btn.dataset.me, label: `自然拼讀：魔法 e` });
        speakUK(btn.dataset.playWord, phonicsRate);
      });
    });
  }
}

const phonicsFilters = document.getElementById("phonics-filters");
if (phonicsFilters) {
  phonicsFilters.querySelectorAll(".chip").forEach(chip => {
    chip.addEventListener("click", () => {
      activePhonicsTab = chip.dataset.pcat;
      uiState.activePhonicsTab = activePhonicsTab;
      saveUiState();
      syncFilterChipGroup("phonics-filters", "data-pcat", activePhonicsTab);
      renderPhonics();
    });
  });
}

document.querySelectorAll("[data-phonics-rate]").forEach(btn => {
  btn.addEventListener("click", () => {
    phonicsRate = Number(btn.dataset.phonicsRate) || 0.75;
    uiState.phonicsRate = phonicsRate;
    saveUiState();
    syncPhonicsRateButtons();
  });
});

// ==========================================
// 8. AI 教練（接駁 extraPrompts、#ai-stage-filters、Map + data-copy-prompt-id）
// ==========================================

let activeAiStageFilter = "all";

function copyTextFallback(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

async function copyPromptText(text, successMsg = "✅ 已複製指令！") {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
      return;
    } catch {
      // 退回 fallback
    }
  }
  if (copyTextFallback(text)) {
    showToast(successMsg);
  } else {
    showToast("⚠️ 複製失敗，請長按文字手動複製", 3000);
  }
}

function renderAI() {
  const sosContainer = document.getElementById("sos-container");
  if (sosContainer) {
    sosContainer.innerHTML = SOS_PHRASES.map(s => `
      <div class="sos-item">
        <div>
          <div class="sos-en">${escapeHtmlAttr(s.en)}</div>
          <div class="sos-zh">${escapeHtmlAttr(s.zh)}</div>
        </div>
        <button type="button" class="btn-mini" data-sos-speak="${escapeHtmlAttr(s.en)}">🔊 0.8x</button>
      </div>
    `).join("");
    sosContainer.querySelectorAll("[data-sos-speak]").forEach(btn => {
      btn.addEventListener("click", () => speakUK(btn.dataset.sosSpeak, 0.8));
    });
  }

  const aiStageFilters = document.getElementById("ai-stage-filters");
  if (aiStageFilters) {
    if (HAS_ROADMAP && Array.isArray(window.ROADMAP_DATA.stages)) {
      const stages = window.ROADMAP_DATA.stages;
      aiStageFilters.innerHTML = [
        `<button type="button" class="chip ${activeAiStageFilter === "all" ? "active" : ""}" data-ai-stage="all" aria-pressed="${activeAiStageFilter === "all"}">全部階段</button>`,
        ...stages.map(st => {
          const isAct = activeAiStageFilter === st.id;
          return `<button type="button" class="chip ${isAct ? "active" : ""}" data-ai-stage="${escapeHtmlAttr(st.id)}" aria-pressed="${isAct}">${escapeHtmlAttr(st.level)}</button>`;
        })
      ].join("");
      aiStageFilters.classList.remove("hidden");
      aiStageFilters.querySelectorAll("[data-ai-stage]").forEach(btn => {
        btn.addEventListener("click", () => {
          activeAiStageFilter = btn.dataset.aiStage;
          renderAI();
        });
      });
    } else {
      aiStageFilters.innerHTML = "";
      aiStageFilters.classList.add("hidden");
    }
  }

  const promptContainer = document.getElementById("ai-prompts-container");
  if (!promptContainer) return;

  const promptMap = new Map();
  const baseItems = AI_PROMPTS.map((p, idx) => ({
    id: `core-${idx}`,
    stageId: "core",
    stageLabel: "核心 A1",
    title: p.title,
    desc: p.desc,
    text: p.text
  }));

  const extraItems = [];
  if (HAS_ROADMAP && Array.isArray(window.ROADMAP_DATA.stages)) {
    window.ROADMAP_DATA.stages.forEach(st => {
      if (Array.isArray(st.extraPrompts)) {
        st.extraPrompts.forEach((p, idx) => {
          extraItems.push({
            id: `rm-${st.id}-${idx}`,
            stageId: st.id,
            stageLabel: st.level,
            title: p.title,
            desc: p.desc,
            text: p.text
          });
        });
      }
    });
  }

  const allItems = [...baseItems, ...extraItems];
  allItems.forEach(item => promptMap.set(item.id, item.text));

  const visibleItems = activeAiStageFilter === "all"
    ? allItems
    : allItems.filter(item => item.stageId === activeAiStageFilter || (activeAiStageFilter === "a1" && item.stageId === "core"));

  promptContainer.innerHTML = visibleItems.map(item => `
    <div class="prompt-card">
      <div class="phrase-head">
        <span class="prompt-title">${escapeHtmlAttr(item.title)}</span>
        <span class="badge">${escapeHtmlAttr(item.stageLabel)}</span>
      </div>
      <div class="prompt-desc">${escapeHtmlAttr(item.desc)}</div>
      <pre class="prompt-text">${escapeHtmlAttr(item.text)}</pre>
      <button type="button" class="btn-primary btn-copy-prompt" data-copy-prompt-id="${escapeHtmlAttr(item.id)}">📋 複製指令</button>
    </div>
  `).join("");

  promptContainer.querySelectorAll("[data-copy-prompt-id]").forEach(btn => {
    btn.addEventListener("click", () => {
      const text = promptMap.get(btn.dataset.copyPromptId);
      if (text) copyPromptText(text, "✅ 已複製 AI 家教指令！");
    });
  });
}

// ==========================================
// 9. A1–B2 學習路線圖分頁（gateChecks + 跨頁跳轉）
// ==========================================

function renderRoadmap() {
  const container = document.getElementById("roadmap-container");
  if (!container) return;

  if (!HAS_ROADMAP) {
    container.innerHTML = `
      <div class="roadmap-empty">
        <p>目前未載入路線圖資料檔（<code>roadmap-data.js</code>），其餘學習功能依然可正常使用。</p>
      </div>
    `;
    return;
  }

  const hours = state.totalMins / 60;
  const totalTargetHours = getTotalTargetHours();
  const progress = window.ROADMAP_HELPERS.getRoadmapStageProgress(hours);
  const currentStageId = progress && progress.stage ? progress.stage.id : "";
  const stages = window.ROADMAP_DATA.stages;

  if (!isPlainObject(state.gateChecks)) {
    state.gateChecks = {};
  }

  const summaryHtml = `
    <div class="roadmap-summary">
      <div class="roadmap-summary-title">累積進度：<strong>${hours.toFixed(1)}</strong> / ${totalTargetHours.toLocaleString("en-GB")} 小時</div>
      <div class="roadmap-summary-sub">
        ${progress && progress.nextStage
          ? `目前階段：<strong>${escapeHtmlAttr(progress.stage.level)}</strong>｜距下一階段 ${escapeHtmlAttr(progress.nextStage.level)} 還差 <strong>${progress.remainingToNext.toFixed(1)}</strong> 小時`
          : `目前階段：<strong>${escapeHtmlAttr(progress && progress.stage ? progress.stage.level : "B2")}</strong>｜已達路線圖目標時數 🎉`}
      </div>
    </div>
  `;

  const stagesHtml = stages.map(st => {
    const isCurrent = st.id === currentStageId;
    const isReached = typeof st.minHours === "number" && hours >= st.minHours;
    const gates = Array.isArray(st.gates) ? st.gates : [];
    return `
      <div class="roadmap-stage-card ${isCurrent ? "current" : ""} ${isReached ? "reached" : ""}">
        <div class="phrase-head">
          <strong>${escapeHtmlAttr(st.level)}｜${escapeHtmlAttr(st.title || "")}</strong>
          <span class="badge">${isCurrent ? "目前階段" : `${st.minHours || 0}h+`}</span>
        </div>
        ${st.goal ? `<div class="roadmap-stage-goal">${escapeHtmlAttr(st.goal)}</div>` : ""}
        ${gates.length > 0 ? `
          <div class="roadmap-gates">
            ${gates.map(g => {
              const gId = String(g.id || "");
              const checked = state.gateChecks[gId] === 1;
              return `
                <label class="roadmap-gate-item ${checked ? "checked" : ""}">
                  <input type="checkbox" data-gate-id="${escapeHtmlAttr(gId)}" ${checked ? "checked" : ""}>
                  <span>${escapeHtmlAttr(g.label || g.text || gId)}</span>
                </label>
              `;
            }).join("")}
          </div>
        ` : ""}
      </div>
    `;
  }).join("");

  container.innerHTML = summaryHtml + stagesHtml + `
    <div class="roadmap-footer-actions">
      <button type="button" id="btn-roadmap-ai" class="btn-primary">前往 AI 教練查看階段指令 →</button>
    </div>
  `;

  container.querySelectorAll("[data-gate-id]").forEach(input => {
    input.addEventListener("change", () => {
      const gId = input.dataset.gateId;
      if (!gId || UNSAFE_KEYS.has(gId)) return;
      const prevVal = state.gateChecks[gId];
      state.gateChecks[gId] = input.checked ? 1 : 0;
      if (!saveState()) {
        if (prevVal === undefined) delete state.gateChecks[gId];
        else state.gateChecks[gId] = prevVal;
        input.checked = prevVal === 1;
        return;
      }
      const label = input.closest(".roadmap-gate-item");
      if (label) label.classList.toggle("checked", input.checked);
    });
  });

  const btnRoadmapAi = document.getElementById("btn-roadmap-ai");
  if (btnRoadmapAi) {
    btnRoadmapAi.addEventListener("click", () => {
      if (currentStageId) activeAiStageFilter = currentStageId;
      renderAI();
      switchTab("tab-ai");
    });
  }
}

// ==========================================
// 10. 分頁切換、備份匯出／匯入、離線條與 SW 註冊
// ==========================================

function switchTab(tabId, options = {}) {
  const { skipScroll = false } = options;
  stopSpeech();

  document.querySelectorAll(".tab-panel").forEach(panel => {
    panel.classList.toggle("active", panel.id === tabId);
  });
  document.querySelectorAll(".bottom-nav .nav-item").forEach(btn => {
    const isAct = btn.dataset.tab === tabId;
    btn.classList.toggle("active", isAct);
    btn.setAttribute("aria-current", isAct ? "page" : "false");
  });

  if (VALID_TABS.has(tabId)) {
    uiState.activeTab = tabId;
    saveUiState();
  }
  if (!skipScroll) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

document.querySelectorAll(".bottom-nav .nav-item").forEach(btn => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

const levelBadgeBtn = document.getElementById("current-level-badge");
if (levelBadgeBtn) {
  levelBadgeBtn.addEventListener("click", () => {
    if (!HAS_ROADMAP) {
      showToast("尚未載入 roadmap-data.js 路線圖資料");
      return;
    }
    renderRoadmap();
    switchTab("tab-roadmap");
  });
}

const btnRoadmapBack = document.getElementById("btn-roadmap-back");
if (btnRoadmapBack) {
  btnRoadmapBack.addEventListener("click", () => switchTab("tab-daily"));
}

const btnResumeGo = document.getElementById("btn-resume-go");
if (btnResumeGo) btnResumeGo.addEventListener("click", goToLastSpot);

const btnResetToday = document.getElementById("btn-reset-today");
if (btnResetToday) {
  btnResetToday.addEventListener("click", () => {
    if (!confirm("確定要清空今日打卡與手動加時嗎？（累積總天數與舊日子不受影響）")) return;
    syncDayRollover();
    const today = getTodayStr();
    const rec = getTodayRecord();
    const prevRec = { tasks: [...rec.tasks], bonusMins: rec.bonusMins || 0 };
    const prevMins = getRecordMins(rec);
    const prevTotal = state.totalMins;
    const prevStreak = state.streak;
    const prevLastLit = state.lastLitDate;

    state.dailyLog[today] = { tasks: [], bonusMins: 0 };
    state.totalMins = Math.max(0, state.totalMins - prevMins);
    rollbackTodayFlameIfNeeded(prevMins, 0);
    if (!saveState()) {
      state.dailyLog[today] = prevRec;
      state.totalMins = prevTotal;
      state.streak = prevStreak;
      state.lastLitDate = prevLastLit;
      return;
    }
    renderChecklist();
    updateStreakAndHeader();
    showToast("↺ 今日紀錄已重設");
  });
}

function downloadBackupJson() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bno-b2-backup-${getTodayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast("💾 已下載 JSON 備份檔");
}

function importBackupJsonText(rawText) {
  try {
    const parsed = JSON.parse(rawText);
    const res = validateAndNormalizeState(parsed);
    if (!res.ok) {
      showToast(`⚠️ 備份格式無效：${res.error}`, 4000);
      return false;
    }
    const prevState = state;
    state = res.data;
    if (!saveState()) {
      state = prevState;
      return false;
    }
    renderChecklist();
    updateStreakAndHeader();
    renderPhrases();
    renderPhonics();
    renderRoadmap();
    showToast("✅ 備份還原成功！");
    return true;
  } catch {
    showToast("⚠️ 無法解析 JSON，請確認檔案未損毀", 3500);
    return false;
  }
}

const btnBackup = document.getElementById("btn-backup");
if (btnBackup) btnBackup.addEventListener("click", downloadBackupJson);

const inputImport = document.getElementById("input-import-json");
if (inputImport) {
  inputImport.addEventListener("change", () => {
    const file = inputImport.files && inputImport.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      importBackupJsonText(String(reader.result || ""));
      inputImport.value = "";
    };
    reader.readAsText(file);
  });
}

function updateOnlineStatus() {
  const banner = document.getElementById("offline-banner");
  if (!banner) return;
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  banner.classList.toggle("hidden", !offline);
}

window.addEventListener("online", updateOnlineStatus);
window.addEventListener("offline", updateOnlineStatus);

// 初始化啟動
syncFilterChipGroup("phrase-filters", "data-cat", activePhraseCat);
syncFilterChipGroup("ipa-filters", "data-group", activeIpaGroup);
syncFilterChipGroup("phonics-filters", "data-pcat", activePhonicsTab);
renderChecklist();
updateStreakAndHeader();
updateWarmupUI();
renderResumeBanner();
renderPhrases();
renderIPA();
renderPhonics();
renderAI();
renderRoadmap();
updateOnlineStatus();
loadAudioManifest();

if (uiState.activeTab && VALID_TABS.has(uiState.activeTab)) {
  switchTab(uiState.activeTab, { skipScroll: true });
}

if (storageReadFailed && storageReadErrorMsg) {
  showToast(`⚠️ ${storageReadErrorMsg}`, 5000);
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").then(reg => {
      reg.addEventListener("updatefound", () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener("statechange", () => {
          if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
            newWorker.postMessage({ type: "SKIP_WAITING" });
          }
        });
      });
    }).catch(err => {
      console.warn("SW registration failed:", err);
    });
  });
}
