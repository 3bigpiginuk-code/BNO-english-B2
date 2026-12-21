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
// 2. 狀態管理（LocalStorage 持久化儲存）
// ==========================================

const STORAGE_KEY = "bno_b2_english_state_v1";

function getTodayStr() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
}

function getYesterdayStr() {
  const d = new Date(Date.now() - 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(d);
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  const defaultState = {
    totalMins: 0,
    streak: 0,
    lastLitDate: "",
    dailyLog: {},
    phraseStars: {},
    selectedSlots: {}
  };
  if (!raw) return defaultState;
  try {
    return { ...defaultState, ...JSON.parse(raw) };
  } catch {
    return defaultState;
  }
}

let state = loadState();

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getTodayRecord() {
  const today = getTodayStr();
  if (!state.dailyLog[today]) {
    state.dailyLog[today] = { tasks: [], bonusMins: 0 };
  }
  return state.dailyLog[today];
}

function calculateTodayMins() {
  const rec = getTodayRecord();
  const taskMins = rec.tasks.reduce((sum, id) => {
    const t = DAILY_TASKS.find(item => item.id === id);
    return sum + (t ? t.mins : 0);
  }, 0);
  return taskMins + (rec.bonusMins || 0);
}

function updateStreakAndHeader() {
  const today = getTodayStr();
  const yesterday = getYesterdayStr();
  const todayMins = calculateTodayMins();

  if (state.lastLitDate && state.lastLitDate !== today && state.lastLitDate !== yesterday) {
    state.streak = 0;
  }

  if (todayMins >= 15 && state.lastLitDate !== today) {
    state.streak = (state.lastLitDate === yesterday) ? state.streak + 1 : 1;
    state.lastLitDate = today;
  }
  saveState();

  document.getElementById("streak-count").textContent = state.streak;
  document.getElementById("today-mins").textContent = todayMins;

  const pct = Math.min(100, Math.round((todayMins / 60) * 100));
  document.getElementById("today-bar").style.width = `${pct}%`;

  const statusPill = document.getElementById("daily-status");
  if (todayMins >= 60) {
    statusPill.textContent = "🎉 今日 60 分鐘全達成！";
    statusPill.classList.add("lit");
  } else if (todayMins >= 15) {
    statusPill.textContent = "🔥 已達保底 15 分鐘！";
    statusPill.classList.add("lit");
  } else {
    statusPill.textContent = `距保底還差 ${15 - todayMins} 分鐘`;
    statusPill.classList.remove("lit");
  }

  const hours = (state.totalMins / 60);
  document.getElementById("total-hours").textContent = hours.toFixed(1);
  const totalPct = Math.min(100, (hours / 1460) * 100);
  document.getElementById("total-bar").style.width = `${totalPct}%`;

  const levelBadge = document.getElementById("current-level-badge");
  if (hours >= 700) levelBadge.textContent = "B2 GESE 7 衝刺";
  else if (hours >= 250) levelBadge.textContent = "B1 敘事進階期";
  else if (hours >= 50) levelBadge.textContent = "A2 生活溝通期";
  else levelBadge.textContent = "A1 破冰起步期";
}

// ==========================================
// 3. 英式英語 TTS 發音引擎（Web Speech API）
// ==========================================

let cachedVoices = [];
function loadVoices() {
  if ("speechSynthesis" in window) {
    cachedVoices = window.speechSynthesis.getVoices();
  }
}
loadVoices();
if ("speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

function speakUK(text, rate = 1.0) {
  if (!("speechSynthesis" in window)) {
    showToast("此瀏覽器不支援語音朗讀，請使用 Chrome 或 Safari");
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "en-GB";
  utter.rate = rate;

  const ukVoice =
    cachedVoices.find(v => v.lang === "en-GB" && v.name.includes("Google")) ||
    cachedVoices.find(v => v.lang === "en-GB" || v.lang === "en_GB");
  if (ukVoice) utter.voice = ukVoice;

  window.speechSynthesis.speak(utter);
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 2200);
}

// ==========================================
// 4. 分頁渲染與互動綁定
// ==========================================

function renderChecklist() {
  const container = document.getElementById("checklist-container");
  const rec = getTodayRecord();
  container.innerHTML = DAILY_TASKS.map(task => {
    const isDone = rec.tasks.includes(task.id);
    return `
      <div class="task-item ${isDone ? "checked" : ""}" data-id="${task.id}">
        <div class="task-checkbox">${isDone ? "✓" : ""}</div>
        <div class="task-body">
          <div class="task-meta">
            <span>${task.period}</span>
            <span>+${task.mins} 分鐘</span>
          </div>
          <div class="task-title">${task.title}</div>
          <div class="task-desc">${task.desc}</div>
        </div>
      </div>
    `;
  }).join("");

  container.querySelectorAll(".task-item").forEach(el => {
    el.addEventListener("click", () => {
      const id = el.dataset.id;
      const task = DAILY_TASKS.find(t => t.id === id);
      const idx = rec.tasks.indexOf(id);
      if (idx === -1) {
        rec.tasks.push(id);
        state.totalMins += task.mins;
        showToast(`✅ 完成任務！+${task.mins} 分鐘`);
      } else {
        rec.tasks.splice(idx, 1);
        state.totalMins = Math.max(0, state.totalMins - task.mins);
      }
      saveState();
      renderChecklist();
      updateStreakAndHeader();
    });
  });
}

let timerSeconds = 300;
let timerInterval = null;

function updateTimerUI() {
  const m = String(Math.floor(timerSeconds / 60)).padStart(2, "0");
  const s = String(timerSeconds % 60).padStart(2, "0");
  document.getElementById("warmup-timer").textContent = `${m}:${s}`;

  const elapsed = 300 - timerSeconds;
  const stepIdx = Math.min(4, Math.floor(elapsed / 60));
  document.getElementById("warmup-step-text").textContent = WARMUP_STEPS[stepIdx];
}

document.getElementById("btn-timer-toggle").addEventListener("click", () => {
  const btn = document.getElementById("btn-timer-toggle");
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
    btn.textContent = "▶ 繼續熱身";
  } else {
    btn.textContent = "⏸ 暫停";
    timerInterval = setInterval(() => {
      if (timerSeconds > 0) {
        timerSeconds--;
        updateTimerUI();
      } else {
        clearInterval(timerInterval);
        timerInterval = null;
        btn.textContent = "▶ 開始熱身";
        showToast("🎉 5 分鐘熱身完成！記得按右側「完成」打卡");
      }
    }, 1000);
  }
});

document.getElementById("btn-timer-reset").addEventListener("click", () => {
  clearInterval(timerInterval);
  timerInterval = null;
  timerSeconds = 300;
  document.getElementById("btn-timer-toggle").textContent = "▶ 開始熱身";
  updateTimerUI();
});

document.getElementById("btn-warmup-done").addEventListener("click", () => {
  const rec = getTodayRecord();
  rec.bonusMins = (rec.bonusMins || 0) + 5;
  state.totalMins += 5;
  saveState();
  updateStreakAndHeader();
  showToast("🪞 5 分鐘鏡前熱身已記錄！+5 分鐘");
});

document.getElementById("btn-bonus-mins").addEventListener("click", () => {
  const rec = getTodayRecord();
  rec.bonusMins = (rec.bonusMins || 0) + 10;
  state.totalMins += 10;
  saveState();
  updateStreakAndHeader();
  showToast("🌟 已記錄 10 分鐘額外聽說練習！");
});

let activePhraseCat = "all";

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
      `<span class="slot-highlight">${currentSlot}</span>`
    );
    const fullSentence = p.template.replace("{slot}", currentSlot);
    const starLevel = state.phraseStars[p.id] || 0;

    const optionsHTML = p.options.map(opt => `
      <button class="sub-pill ${opt === currentSlot ? "selected" : ""}" data-id="${p.id}" data-opt="${opt}">
        ${opt}
      </button>
    `).join("");

    return `
      <div class="card">
        <div class="card-header">
          <span class="badge-blue">#${p.id} ${p.catLabel}</span>
          <button class="btn-mini star-btn" data-star-id="${p.id}">${starLabels[starLevel]}</button>
        </div>
        <div class="phrase-en">${displayHTML}</div>
        <div class="phrase-zh">${p.zh}</div>
        <div class="sub-options">${optionsHTML}</div>
        <div class="phrase-tip">💡 ${p.tip}</div>
        <div class="phrase-actions">
          <button class="btn btn-primary" data-speak="${encodeURIComponent(fullSentence)}" data-rate="1.0">🔊 正常</button>
          <button class="btn btn-outline" data-speak="${encodeURIComponent(fullSentence)}" data-rate="0.75">🐢 慢速</button>
          <button class="btn-copy-sm" data-copy-phrase="${encodeURIComponent(fullSentence)}">📋</button>
        </div>
      </div>
    `;
  }).join("");

  container.querySelectorAll(".sub-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.id);
      const opt = btn.dataset.opt;
      state.selectedSlots[id] = opt;
      saveState();
      renderPhrases();
      const phrase = PHRASES.find(item => item.id === id);
      speakUK(phrase.template.replace("{slot}", opt), 0.95);
    });
  });

  container.querySelectorAll("[data-speak]").forEach(btn => {
    btn.addEventListener("click", () => {
      const text = decodeURIComponent(btn.dataset.speak);
      const rate = Number(btn.dataset.rate);
      speakUK(text, rate);
    });
  });

  container.querySelectorAll("[data-copy-phrase]").forEach(btn => {
    btn.addEventListener("click", () => {
      copyTextFallback(decodeURIComponent(btn.dataset.copyPhrase));
    });
  });

  container.querySelectorAll("[data-star-id]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.starId);
      state.phraseStars[id] = ((state.phraseStars[id] || 0) + 1) % 3;
      saveState();
      renderPhrases();
      if (state.phraseStars[id] === 2) {
        showToast("🌟 恭喜！又多一句已在英國生活開口實戰！");
      }
    });
  });
}

document.getElementById("phrase-filters").addEventListener("click", e => {
  if (!e.target.classList.contains("chip")) return;
  document.querySelectorAll("#phrase-filters .chip").forEach(c => c.classList.remove("active"));
  e.target.classList.add("active");
  activePhraseCat = e.target.dataset.cat;
  renderPhrases();
});

let activeIpaGroup = "all";

function renderIPA() {
  const container = document.getElementById("ipa-container");
  const filtered = activeIpaGroup === "all"
    ? IPA_LIST
    : IPA_LIST.filter(item => item.group === activeIpaGroup);

  container.innerHTML = filtered.map(item => `
    <div class="card">
      <div class="ipa-top">
        <div class="ipa-title">${item.ipa}</div>
        <button class="btn-mini" data-ab="${item.words.slice(0,2).map(w=>w.word).join('|')}">⇄ A/B 對比</button>
      </div>
      <div class="ipa-mistake">⚠️ ${item.mistake}</div>
      <div class="ipa-tip">👄 ${item.tip}</div>
      <div class="word-pairs">
        ${item.words.map(w => `
          <button class="word-btn" data-word="${w.word}">
            <span class="word-main">🔊 ${w.word}</span>
            <span class="word-sub">${w.phon} · ${w.zh}</span>
          </button>
        `).join("")}
      </div>
    </div>
  `).join("");

  container.querySelectorAll(".word-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      speakUK(btn.dataset.word, 0.85);
    });
  });

  container.querySelectorAll("[data-ab]").forEach(btn => {
    btn.addEventListener("click", () => {
      const [w1, w2] = btn.dataset.ab.split("|");
      speakUK(w1, 0.82);
      setTimeout(() => speakUK(w2, 0.82), 950);
    });
  });
}

document.getElementById("ipa-filters").addEventListener("click", e => {
  if (!e.target.classList.contains("chip")) return;
  document.querySelectorAll("#ipa-filters .chip").forEach(c => c.classList.remove("active"));
  e.target.classList.add("active");
  activeIpaGroup = e.target.dataset.group;
  renderIPA();
});

let cameraStream = null;
document.getElementById("btn-toggle-camera").addEventListener("click", async () => {
  const wrapper = document.getElementById("camera-wrapper");
  const video = document.getElementById("mirror-video");
  const btn = document.getElementById("btn-toggle-camera");

  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
    video.srcObject = null;
    wrapper.classList.add("hidden");
    btn.textContent = "📷 開啟口型鏡";
    return;
  }

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user" },
      audio: false
    });
    video.srcObject = cameraStream;
    wrapper.classList.remove("hidden");
    btn.textContent = "✕ 關閉鏡頭";
  } catch (err) {
    showToast("無法啟動鏡頭：請確認已使用 HTTPS 網址並允許相機權限");
  }
});

function copyTextFallback(text) {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(() => {
      showToast("✅ 已複製指令！請切換到 Gemini Live 貼上");
    });
  } else {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    showToast("✅ 已複製指令！請切換到 Gemini Live 貼上");
  }
}

function renderAI() {
  const sosContainer = document.getElementById("sos-container");
  sosContainer.innerHTML = SOS_PHRASES.map(item => `
    <div class="sos-item">
      <div>
        <div class="sos-en">${item.en}</div>
        <div class="sos-zh">${item.zh}</div>
      </div>
      <button class="btn-mini" data-sos="${encodeURIComponent(item.en)}">🔊 試聽</button>
    </div>
  `).join("");

  sosContainer.querySelectorAll("[data-sos]").forEach(btn => {
    btn.addEventListener("click", () => {
      speakUK(decodeURIComponent(btn.dataset.sos), 0.9);
    });
  });

  const promptsContainer = document.getElementById("prompts-container");
  promptsContainer.innerHTML = AI_PROMPTS.map((p, idx) => `
    <div class="card">
      <h2>${p.title}</h2>
      <p class="helper-text">${p.desc}</p>
      <div class="prompt-box">${p.text}</div>
      <button class="btn btn-primary" style="width:100%" data-copy-idx="${idx}">📋 一鍵複製指令</button>
    </div>
  `).join("");

  promptsContainer.querySelectorAll("[data-copy-idx]").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.copyIdx);
      copyTextFallback(AI_PROMPTS[idx].text);
    });
  });
}

// ==========================================
// 5. 底部導航切換與初始化
// ==========================================

document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.target).classList.add("active");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
});

updateStreakAndHeader();
renderChecklist();
updateTimerUI();
renderPhrases();
renderIPA();
renderAI();

document.getElementById("btn-rescue-15").addEventListener("click", () => {
  const rec = getTodayRecord();
  ["t1", "t2"].forEach(id => {
    if (!rec.tasks.includes(id)) {
      rec.tasks.push(id);
      const t = DAILY_TASKS.find(x => x.id === id);
      state.totalMins += t.mins;
    }
  });
  saveState();
  renderChecklist();
  updateStreakAndHeader();
  showToast("⚡ 已完成 15 分鐘保底包，火焰已點亮！");
});

const backupModal = document.getElementById("backup-modal");
const backupTextarea = document.getElementById("backup-textarea");
document.getElementById("btn-open-backup").addEventListener("click", () => {
  backupTextarea.value = JSON.stringify(state, null, 2);
  backupModal.classList.remove("hidden");
});
document.getElementById("btn-close-backup").addEventListener("click", () => {
  backupModal.classList.add("hidden");
});
document.getElementById("btn-export-json").addEventListener("click", () => {
  backupTextarea.value = JSON.stringify(state, null, 2);
  copyTextFallback(backupTextarea.value);
});
document.getElementById("btn-import-json").addEventListener("click", () => {
  try {
    const parsed = JSON.parse(backupTextarea.value);
    if (typeof parsed !== "object" || parsed === null) throw new Error("invalid");
    state = { ...loadState(), ...parsed };
    saveState();
    updateStreakAndHeader();
    renderChecklist();
    renderPhrases();
    showToast("✅ 學習紀錄已還原！");
    backupModal.classList.add("hidden");
  } catch {
    showToast("❌ JSON 格式有誤，請檢查後再貼上");
  }
});
document.getElementById("btn-reset-today").addEventListener("click", () => {
  const rec = getTodayRecord();
  const removed = rec.tasks.reduce((s, id) => {
    const t = DAILY_TASKS.find(x => x.id === id);
    return s + (t ? t.mins : 0);
  }, 0) + (rec.bonusMins || 0);
  state.totalMins = Math.max(0, state.totalMins - removed);
  rec.tasks = [];
  rec.bonusMins = 0;
  saveState();
  renderChecklist();
  updateStreakAndHeader();
  showToast("↺ 已重設今日勾選");
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
