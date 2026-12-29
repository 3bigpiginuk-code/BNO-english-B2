// 版本：v2026-12-29-d（底稿：v2026-12-21-o）— 僅同步升版至 v2026-12-29-d，完整保留 A1–B2 路線圖與 8 條進階 AI 指令
// 依賴：無（純資料＋純函式，須於 app.js 之前載入）
// 對應：app.js 既有門檻（0 / 50 / 250 / 700 / 1460 小時）、DAILY_TASKS（t1–t6）、AI_PROMPTS[0..4]

(function (global) {
  "use strict";

  function deepFreeze(obj) {
    if (obj === null || typeof obj !== "object") return obj;
    Object.freeze(obj);
    Object.getOwnPropertyNames(obj).forEach((key) => {
      const val = obj[key];
      if (val !== null && typeof val === "object" && !Object.isFrozen(val)) {
        deepFreeze(val);
      }
    });
    return obj;
  }

  const ROADMAP_DATA = {
    schemaVersion: 1,
    version: "v2026-12-29-d",
    updatedAt: "2026-12-29",
    totalTargetHours: 1460, // 4 年 × 365 日 × 1 小時
    dailyTargetMins: 60,
    dailyMinMins: 15, // 與 app.js 火焰保底門檻一致
    goalLabel: "CEFR A1 → B2 / Trinity GESE Grade 7（聽與說）",

    examInfo: {
      name: "Trinity GESE Grade 7（CEFR B2.1 口說與聽力）",
      targetCEFR: "B2（Speaking & Listening）",
      durationNote: "常見參考為 3 個互動階段（合計約 15 分鐘）；實際時長、形式及收費請於報考前核實官方最新說明。",
      phases: [
        {
          id: "topic",
          name: "Topic 專題討論",
          desc: "自選熟識主題並準備討論要點，由考官提問，重點在於自然延伸、舉例及回應追問（唔建議背死稿）。"
        },
        {
          id: "interactive",
          name: "Interactive 互動任務",
          desc: "考官拋出生活難題或情況，由考生主動發問、收集細節、提議與比較方案，極重視「自己帶動對話」。"
        },
        {
          id: "conversation",
          name: "Conversation 主題對話",
          desc: "就日常與社會話題交流觀點，自然運用建議、優缺點比較、假設、過去習慣與同意／異議表達。"
        }
      ],
      functions: [
        "給予建議並比較優缺點（giving advice & highlighting advantages/disadvantages）",
        "提出可行建議（making suggestions）",
        "描述過去習慣（past habits，如 used to / would）",
        "表達可能性與不確定性（possibility & uncertainty，如 might / could / I'm not entirely sure）",
        "主動追問更多細節（eliciting further information）",
        "表達同意與禮貌異議（agreement & disagreement）",
        "談及未來計劃、預測與假設（future / hypotheticals，如 if I were...）",
        "轉述他人說法（reporting what people say）"
      ],
      languageNote: "GESE Grade 7 屬口說與聽力考試，評核重點係自然溝通、互動掌控、邏輯連接及清晰可理解嘅英式發音。實際移民／永居適用嘅英語門檻及 SELT 要求，請以 GOV.UK 最新公佈為準。",
      lastChecked: "2026-12-21（本檔未作即時聯網覆核，報考前請查閱官方頁面）",
      officialUrls: [
        { label: "Trinity College London 官方網站", url: "https://www.trinitycollege.com/" },
        { label: "GOV.UK 官方網站（核實最新英語規定）", url: "https://www.gov.uk/" }
      ]
    },

    stages: [
      {
        id: "a1",
        level: "A1",
        badgeText: "A1 破冰起步期",
        minHours: 0,
        maxHours: 50,
        monthsEst: "約第 1–2 個月",
        summary: "克服開口恐懼、建立英式自然拼讀與粵語 15 個易錯音標肌肉記憶，聽得明慢速高頻生活句。",
        minPlan: {
          mins: "5–10 分鐘",
          title: "攰／忙嗰日保底版",
          steps: "跟讀 1 組自然拼讀或 3 個易錯音標（3 分鐘）＋ 完成 1 關 Duolingo（5 分鐘）。若想順手點亮今日火焰，可直接按「15分保底包」。"
        },
        coreFocus: [
          { title: "英式純音與防吞尾音", detail: "先打穩 SATPIN 單字母同 CVC 拼讀，特別留意 /θ/、/ð/、/v/、/l/ 同字尾 -t/-d/-k/-s。" },
          { title: "生存句型框架", detail: "熟背本 App 15 句超市、學校、診所、鄰里萬用句，用替換詞講完整句子而唔止拋單字。" },
          { title: "慢速聽辨關鍵字", detail: "接受唔需要聽明每粒字；每次盲聽只求執返 3–5 個核心名詞或動詞。" },
          { title: "固定微習慣節奏", detail: "先穩住「日日有開 App」，忙嗰日寧願做 5–15 分鐘保底，亦唔好覺得斷咗一日就白做。" }
        ],
        materials: [
          { label: "Duolingo", url: "https://www.duolingo.com/", note: "每日 1 關，維持詞彙與基礎語感" },
          { label: "Listen A Minute", url: "https://listenaminute.com/", note: "一分鐘短文＋逐字稿，適合盲聽與影子跟讀" },
          { label: "BBC Learning English", url: "https://www.bbc.co.uk/learningenglish", note: "英式發音與基礎生活短課" }
        ],
        promptRefs: [0, 1, 2, 3, 4],
        extraPrompts: [],
        taskOverrides: {},
        checkGate: [
          { id: "a1-g1", label: "自然拼讀單字母與短母音 CVC 能分清 /æ/ vs /e/、/iː/ vs /ɪ/", metric: "App 拼讀熟練＋自讀", target: "CVC 至少 15/20 順讀" },
          { id: "a1-g2", label: "15 句英國生活高頻句型可替換 2 組詞講出", metric: "生活句型頁實戰星星", target: "至少 10/15 標記「已實戰開口」" },
          { id: "a1-g3", label: "唔睇稿聽 1 分鐘慢速短文，能抓出核心主題", metric: "連續 3 篇測試", target: "每篇記到 3–5 個正確關鍵字" },
          { id: "a1-g4", label: "卡殼時懂得用 SOS 求救句請對方放慢或重複", metric: "Gemini Live 實測", target: "無需切回純中文冷場" }
        ],
        subMilestones: [
          { atHours: 10, label: "建立開聲習慣（頭 10 小時）" },
          { atHours: 25, label: "單字母與 CVC 拼讀入門穩定" },
          { atHours: 50, label: "完成 A1 自檢，準備升上 A2" }
        ]
      },

      {
        id: "a2",
        level: "A2",
        badgeText: "A2 生活溝通期",
        minHours: 50,
        maxHours: 250,
        monthsEst: "約第 3–8 個月",
        summary: "獨立處理超市、學校、診所、快遞、問路等日常對話，開始用簡單過去式與將來式連講 2–3 句。",
        minPlan: {
          mins: "5–10 分鐘",
          title: "攰／忙嗰日保底版",
          steps: "聽 1 篇短文抓大意（3 分鐘）＋ 對住 Gemini Live 用過去式講 3 句今日做過咩（5 分鐘）。"
        },
        coreFocus: [
          { title: "字母組合與 Magic E", detail: "完成 digraphs 與 Magic E，減少見到陌生英文字要逐粒估音嘅負擔。" },
          { title: "基礎時態切換", detail: "穩用現在式（習慣）、過去式（尋日／啱啱）同 be going to（計劃），留意 -ed / -s 尾音。" },
          { title: "2–3 句連貫回答", detail: "答問唔止講 Yes/No，養成加一句 because / so / but 補充原因。" },
          { title: "真實生活微場景", detail: "能喺商店問退換、預約改期、同鄰居講簡單安排，聽唔明時自然追問。" }
        ],
        materials: [
          { label: "Listen A Minute", url: "https://listenaminute.com/", note: "繼續作為日常磨耳朵與跟讀主力" },
          { label: "British Council LearnEnglish", url: "https://learnenglish.britishcouncil.org/", note: "選 A2 Listening / Everyday conversations" },
          { label: "BBC Learning English", url: "https://www.bbc.co.uk/learningenglish", note: "選基礎日常會話同英式詞彙單元" },
          { label: "Duolingo", url: "https://www.duolingo.com/", note: "鞏固常用句型與過去式動詞變化" }
        ],
        promptRefs: [2, 3, 4],
        extraPrompts: [
          {
            id: "a2-daily-story",
            levelTag: "A2 過渡",
            title: "A2 每日 3 句生活覆盤（過去式＋原因）",
            desc: "幫你由「背單句」平滑過渡到「連講 3 句並用 because / so / but」。",
            whenToUse: "晚間 t5 練習（10–15 分鐘）",
            text: `Act as my friendly British English speaking tutor. My current level is CEFR A2 (elementary). Speak clearly at a slightly slower natural British pace, using everyday UK vocabulary.

Goal: Help me move from short isolated sentences to connecting 2–3 sentences about my day, plans, and simple opinions.

Rules for every turn:
1. Keep your reply to 2 short natural sentences, then ask ONE easy follow-up question (e.g., "What did you do after that?", "Why did you choose that?").
2. Gently push me to use Past Simple (e.g., went, bought, stayed), "going to" for plans, and simple linkers (because, so, but).
3. If I make a grammar error (especially missing -ed, -s, or articles), briefly repeat the natural British version first, add a tiny tip in Traditional Chinese (max 15 words), and ask me to repeat it once.
4. Watch out for Cantonese-speaker pronunciation risks: th (/θ/ /ð/), v vs w, final consonants (-t/-d/-k/-s), and dark L. Flag at most ONE pronunciation fix per turn.
5. Only switch to Traditional Chinese if I say "help" or pause stuck.

Start now by asking me one simple question about what I did earlier today or what I plan to do tomorrow.`
          }
        ],
        taskOverrides: {
          t1: {
            title: "自然拼讀進階＋尾音跟讀（10 分鐘）",
            desc: "重點練 digraphs、Magic E 及動詞字尾 -ed / -s，避免講過去式時漏尾音"
          },
          t3: {
            title: "A2 短文盲聽抓「誰／何時／發生咩」（5 分鐘）",
            desc: "唔睇稿聽 2 遍，講得出 1 句核心大意＋3 個細節詞"
          },
          t4: {
            title: "影子跟讀＋連讀模仿（15 分鐘）",
            desc: "逐句模仿英式語調起伏，特別留意弱讀 /ə/ 同常見連讀（如 pick it up）"
          },
          t5: {
            title: "Gemini Live 場景模擬＋過去式擴句（15 分鐘）",
            desc: "用 A2 覆盤指令或生活場景模擬，每題至少答 2 句（含 because / so / but）"
          },
          t6: {
            title: "覆盤今日 3 個時態或發音盲點（10 分鐘）",
            desc: "叫 AI 列出今日最常錯嘅 3 點，大聲朗讀正確英式句子 3 遍"
          }
        },
        checkGate: [
          { id: "a2-g1", label: "可連續用過去式講出「尋日做咗咩」（約 30–45 秒）", metric: "錄音或 AI 模擬", target: "至少包含 4 個正確過去式動詞" },
          { id: "a2-g2", label: "答問習慣用 because / so / but 講夠 2–3 句", metric: "Gemini Live 10 分鐘對話", target: "大部分回合唔再止答單字或 Yes/No" },
          { id: "a2-g3", label: "字母組合與 Magic E 熟練度達標", metric: "自然拼讀進階頁", target: "Digraphs 與 Magic E 合計 ≥ 28/37" },
          { id: "a2-g4", label: "能獨立完成日常改期／問價／簡單查詢角色扮演", metric: "AI 模擬 1 場", target: "順利問明時間地點並禮貌收尾" }
        ],
        subMilestones: [
          { atHours: 100, label: "穩過頭 100 小時，日常句型順口" },
          { atHours: 175, label: "Digraphs＋Magic E 拼讀成型" },
          { atHours: 250, label: "完成 A2 自檢，正式踏入 B1" }
        ]
      },

      {
        id: "b1",
        level: "B1",
        badgeText: "B1 敘事進階期",
        minHours: 250,
        maxHours: 700,
        monthsEst: "約第 9–23 個月",
        summary: "能有條理講述過去經歷、計劃同個人睇法；用理由同例子支持觀點，並喺電話或日常突發狀況主動澄清。",
        minPlan: {
          mins: "5–10 分鐘",
          title: "攰／忙嗰日保底版",
          steps: "盲聽 2 分鐘英式音頻片段抓重點（4 分鐘）＋ 用「B1 敘事家教」即興講 1 分鐘小經歷並改 1–2 個盲點（5 分鐘）。"
        },
        coreFocus: [
          { title: "敘事弧線與時態配合", detail: "結合 Past Simple（主線動作）、Past Continuous（背景）與 Present Perfect（經驗／影響）。" },
          { title: "觀點＋理由＋例子（P-R-E）", detail: "練習唔止講好或唔好，習慣用因為、結果、生活例子同對比詞（however, although, especially）展開。" },
          { title: "電話與澄清策略", detail: "喺語速稍快或無視覺提示情況下，用自然英式句子覆述確認（Do you mean...? / Just to check...）。" },
          { title: "英式節奏與自然停頓", detail: "減少每個字讀到一樣重，練重音落喺關鍵字，用連接詞自然換氣而非不斷「er...」。" }
        ],
        materials: [
          { label: "BBC Learning English", url: "https://www.bbc.co.uk/learningenglish", note: "主力用 6 Minute English 等英式真實對談短片" },
          { label: "British Council LearnEnglish", url: "https://learnenglish.britishcouncil.org/", note: "選 B1 Listening / Speaking 模組" },
          { label: "Listen A Minute", url: "https://listenaminute.com/", note: "需要快速熱身或練 1 分鐘即興覆述時用" },
          { label: "Duolingo", url: "https://www.duolingo.com/", note: "可視乎需要轉為 5 分鐘詞彙／語法維持，主力時間移向真聽真講" }
        ],
        promptRefs: [3, 4],
        extraPrompts: [
          {
            id: "b1-storyteller",
            levelTag: "B1 主力",
            title: "B1 敘事與追問英式家教（每日主力）",
            desc: "練過去經歷敘事、自然連接詞與被追問時嘅即時反應，大幅減少對中文嘅依賴。",
            whenToUse: "晚間 t5 主力練習（15 分鐘）",
            text: `Act as my encouraging British English speaking tutor. My level is CEFR B1 (intermediate), and I am a native Cantonese speaker living in the UK aiming for Trinity GESE Grade 7 (B2).

Voice & pacing:
- Speak natural British English (UK vocabulary & rhythm) at about 90% of normal native speed—clear, warm, not unnaturally slow.
- Keep your reply to 2–3 natural sentences, then ask ONE open follow-up question that encourages me to tell a story or give a reason (e.g., "What happened next?", "How did you handle that?", "What would you do differently next time?").

Coaching rules:
1. Push me gently to use Past Simple + Past Continuous (background vs action), Present Perfect for experiences, and linkers (because, although, however, in the end).
2. Let me finish my thought before correcting. After I speak, briefly give:
   - One cleaner, more natural British phrasing of a sentence I tried to say (keep my meaning).
   - At most ONE pronunciation check for typical Cantonese-speaker slips (th /θ/ /ð/, v/w, final -ed/-s/-t/-d, dark L, /r/ vs /l/, or flat sentence stress).
3. Do NOT translate into Traditional Chinese automatically. Only give a short Traditional Chinese hint (under 20 words) if I say "Chinese hint please" or get genuinely stuck.
4. Keep the tone relaxed and realistic, like a supportive UK conversation partner.

Start now by asking me about an interesting, stressful, or funny moment I had recently in everyday UK life.`
          },
          {
            id: "b1-opinion-builder",
            levelTag: "B1 擴句",
            title: "B1 觀點表達與「P-R-E」擴句訓練",
            desc: "強迫用 Point → Reason → Example 結構答夠 3–4 句，戒甩成日用 good / bad / very。",
            whenToUse: "每週 2–3 次替換 t5（15 分鐘）",
            text: `Let's practise B1 British English opinion-building using everyday UK topics (e.g., public transport, local parks, school routines, supermarkets, recycling, weather, screen time for kids, working from home).

How we work:
1. Give me ONE everyday question (no essay or academic jargon).
2. Wait for me to answer using 3–4 connected sentences: Point (my view) -> Reason -> Short Example.
3. After my answer:
   - Upgrade 2 simple or repeated words I used (e.g., "very good", "bad", "important") to natural B1/B2 British alternatives and say them aloud.
   - Fix 1 grammar slip concisely without lecturing.
   - Ask ONE brief follow-up question that nudges me to consider the other side (e.g., "Is there any downside to that?").
4. Speak natural British English clearly. Only use Traditional Chinese if I specifically ask for a hint.

Start right now with Topic 1.`
          },
          {
            id: "b1-phone-roleplay",
            levelTag: "B1 實戰",
            title: "B1 英國電話與突發狀況模擬",
            desc: "模擬改期、包裹遺失、房屋維修、學校查詢，練「聽唔明點自然追問同確認」。",
            whenToUse: "每週 1–2 次模擬實戰（10–15 分鐘）",
            text: `Let's run a realistic UK phone-call role-play at CEFR B1 level. Choose ONE everyday situation (GP reception rescheduling, missed parcel support, landlord/repair booking, council query, bank/broadband call, or school office call).

Rules:
1. You play the UK staff member. Speak natural, polite British English at normal-to-slightly-clear speed.
2. Include ONE minor complication I have to solve (e.g., fully booked slot, need a reference number, confusing time, asking me to explain the issue).
3. Stay in character until the call ends politely. Do NOT pause to correct me mid-call unless I say "pause for help".
4. If I ask you to clarify ("Do you mean...?", "Sorry, could you repeat that?"), react naturally just like real UK staff.
5. When the call finishes, give me: (a) 2 things I handled well, (b) 2 more natural British phrases I could have used, and (c) 1 pronunciation point to practise.

Start immediately by naming the scenario in one short line, then answering the phone in character.`
          }
        ],
        taskOverrides: {
          t1: {
            title: "語調重音＋字尾連貫熱身（10 分鐘）",
            desc: "改練句中關鍵字重音、-ed / -s 清濁尾音及常見英式弱讀（to / for / of）"
          },
          t2: {
            title: "高頻片語／詞彙維持（5 分鐘）",
            desc: "可用 Duolingo 維持手感，或改記 3 個今日聽力執到嘅實用英式搭配（collocations）"
          },
          t3: {
            title: "英式短對談盲聽抓主旨＋2 細節（5 分鐘）",
            desc: "如 6 Minute English 片段，唔睇字幕聽 1–2 遍，講出雙方態度同 2 個重點"
          },
          t4: {
            title: "自然語速影子跟讀 Shadowing（15 分鐘）",
            desc: "選 1–2 分鐘英式對談逐句跟讀，專注模仿語速、停頓位同連讀"
          },
          t5: {
            title: "Gemini Live B1 敘事／觀點／電話模擬（15 分鐘）",
            desc: "輪流用 B1 三條專用指令，練習每回合講夠 3–4 句並主動追問或解釋"
          },
          t6: {
            title: "1 分鐘無稿覆述＋錯誤升級（10 分鐘）",
            desc: "用自己說話重講今日聽過嘅故事或對話，叫 AI 幫你執出 3 個更地道表達再讀 3 遍"
          }
        },
        checkGate: [
          { id: "b1-g1", label: "無中文提示下，能連續 2 分鐘講述一件過去經歷", metric: "錄音或 AI 計時", target: "時間順序清楚、有用連接詞" },
          { id: "b1-g2", label: "觀點題穩定做到 Point → Reason → Example", metric: "連續 3 題測試", target: "每題至少自然講 3–4 句" },
          { id: "b1-g3", label: "電話模擬遇到改期或小突發時，能主動追問並確認細節", metric: "B1 電話模擬 2 場", target: "雙方無嚴重誤會並順利完成任務" },
          { id: "b1-g4", label: "盲聽 2–3 分鐘英式對談能聽出大意同講者基本立場", metric: "BBC / BC 練習", target: "對答理解準確率達 ~70%+" }
        ],
        subMilestones: [
          { atHours: 350, label: "過去敘事開始流順（350h）" },
          { atHours: 475, label: "觀點＋理由＋例子結構穩固（475h）" },
          { atHours: 600, label: "可無中文救場應對 10 分鐘對話（600h）" },
          { atHours: 700, label: "完成 B1 自檢，進入 B2 GESE 7 衝刺" }
        ]
      },

      {
        id: "b2",
        level: "B2",
        badgeText: "B2 GESE 7 衝刺",
        minHours: 700,
        maxHours: 1460,
        monthsEst: "約第 24–48 個月",
        summary: "自然參與英式討論、比較優缺點、提出建議與假設，並針對 Trinity GESE Grade 7 三個階段做計時模擬與發音精修。",
        minPlan: {
          mins: "5–10 分鐘",
          title: "攰／忙嗰日保底版",
          steps: "抽 1 條討論題即興答 90 秒（唔重錄）→ 用「B2 升級覆盤」睇返 2 個地道改法＋1 個發音提醒，大聲再讀 2 遍。"
        },
        coreFocus: [
          { title: "GESE 7 核心語言功能全覆蓋", detail: "自然揉合建議、優缺點比較、假設（If I were...）、過去習慣（used to）、可能性與轉述。" },
          { title: "Topic Phase 個人專題深挖", detail: "預備熟識嘅個人主題同分支討論點，練應對開放式追問而唔係背誦預寫稿件。" },
          { title: "Interactive Phase 主動控場", detail: "改掉「淨係等考官問」嘅被動習慣，主動提問、確認資訊、回應對方反應再畀建議。" },
          { title: "流暢度與自然自我修正", detail: "即使講錯時態或搵唔到精準字，能自然換句話說（paraphrase）並即時修正，保持節奏。" }
        ],
        materials: [
          { label: "Trinity College London 官方網站", url: "https://www.trinitycollege.com/", note: "報考前核實最新 GESE Grade 7 大綱、示範與 SELT 規定" },
          { label: "GOV.UK 官方網站", url: "https://www.gov.uk/", note: "核實最新永居／簽證英語要求" },
          { label: "BBC Learning English", url: "https://www.bbc.co.uk/learningenglish", note: "選進階新聞、觀點對談與英式自然搭配" },
          { label: "British Council LearnEnglish", url: "https://learnenglish.britishcouncil.org/", note: "選 B2 Listening / Speaking 訓練推測語氣與態度" }
        ],
        promptRefs: [4],
        extraPrompts: [
          {
            id: "b2-examiner-core",
            levelTag: "B2 主力",
            title: "B2 討論與 GESE 7 功能教練（每日主力）",
            desc: "正常英式語速對談＋適度反問，專門迫你自然用到建議、優缺點、假設、過去習慣與轉述。",
            whenToUse: "晚間 t5 主力練習（15 分鐘）",
            text: `Act as an experienced British English speaking coach preparing me for CEFR B2 / Trinity GESE Grade 7 (Speaking & Listening). I am a native Cantonese speaker living in the UK.

Voice & interaction:
- Speak authentic, natural British English at standard conversational speed (clear articulation, natural linking and intonation).
- Have a genuine two-way discussion—do NOT sound like a textbook drill. Occasionally express a mildly different view so I practise polite disagreement and justifying my point.

Target GESE Grade 7 language functions to pull out of me naturally:
- giving advice & highlighting advantages/disadvantages
- making suggestions & discussing possibilities/uncertainty (might, could, tend to)
- talking about past habits (used to / would) & future plans/hypotheticals (if I were...)
- reporting what other people say
- polite agreement and disagreement

Feedback cycle:
- Do NOT interrupt every turn unless something blocks understanding.
- Every 3 turns, pause briefly and give tight feedback:
  1. Which GESE 7 functions I hit well vs missed.
  2. Two natural B2 British upgrades (collocations/linking phrases—avoid stiff C2 academic jargon).
  3. One Cantonese-speaker pronunciation check (connected speech, word stress, th, v/w, final -ed/-s, or dark L).
- Keep all coaching in English unless I explicitly say "explain in Chinese".

Start now by proposing a relatable UK topic (e.g., education, local community, work-life balance, technology, housing, or lifestyle changes) and asking an open question.`
          },
          {
            id: "b2-topic-phase",
            levelTag: "GESE 7",
            title: "GESE 7 Topic Phase 專題模擬與追問（約 5 分鐘）",
            desc: "模擬自選專題問答，幫你測出邊個要點太薄、講唔夠深或成日背死稿。",
            whenToUse: "每週 2 次專題模擬（10 分鐘含回饋）",
            text: `Let's simulate the Topic Phase of the Trinity GESE Grade 7 exam (about 5 minutes).

Step 1: Ask me to tell you my Topic title and my 4–5 discussion points aloud (for example: my life changes, hobbies, community, routines, or a personal project).
Step 2: Once I share them, switch strictly into neutral UK examiner mode. Ask open, unpredictable follow-up questions across my points—focusing on WHY, HOW things compare, advantages/disadvantages, past habits, future possibilities, and hypothetical situations. Keep your questions natural and concise so I do most of the talking (aim for 70% me / 30% you).
Step 3: After roughly 5 minutes of discussion (about 6–8 exchanges), stop and give an honest B2-level examiner debrief:
  - Did I sound spontaneous or scripted?
  - Which points needed more depth, reasons, or examples?
  - 3 specific B2 upgrades (grammar/collocations) keeping my exact meaning.
  - 1–2 pronunciation/intonation adjustments for clearer British delivery.

Speak natural British English throughout. Begin by welcoming me briefly as an examiner and asking for my Topic title and discussion points.`
          },
          {
            id: "b2-interactive-task",
            levelTag: "GESE 7",
            title: "GESE 7 Interactive Phase 主動提問訓練（約 4 分鐘）",
            desc: "專治港人最易失分位——迫你唔好等考官問，要自己主動追問、搞清狀況再畀建議。",
            whenToUse: "每週 2 次弱項特訓（10 分鐘含回饋）",
            text: `Let's practise the Interactive Phase of Trinity GESE Grade 7 (about 4 minutes). Remember: in this phase, I (the candidate) must take responsibility for keeping the conversation going by asking questions, reacting, and making suggestions—NOT wait for you to interview me.

Setup:
1. Give me ONE realistic opening prompt in natural British English (2 sentences max), e.g., a problem or dilemma about a friend moving house, a tricky workplace change, choosing a course, organising a local event, or a neighbour disagreement.
2. After your prompt, give SHORT, realistic responses (1–2 sentences) only answering what I ask—do NOT lead the conversation for me.
3. If I stay passive and ask nothing, wait politely and let the brief pause remind me to take the initiative. Only gently nudge if I genuinely ask for help.
4. After ~4 minutes (about 6–8 turns), end the task and give crisp feedback on:
  - Initiative: Did I ask effective follow-up questions to uncover the real issue?
  - Functions: Did I express uncertainty/empathy, weigh pros & cons, and make tailored suggestions?
  - 3 natural British interactive phrases I should steal for next time (e.g., "That sounds tricky—what's holding you back?", "Have you weighed up...?", "If I were in your shoes...").

Start immediately by delivering the opening prompt in natural British English.`
          },
          {
            id: "b2-error-upgrade",
            levelTag: "B2 收尾",
            title: "B2「自然英式升級」＋自我覆盤教練（收尾必用）",
            desc: "講完 60–90 秒獨白後貼上，一次執出文法修正、自然 B2 升級同粵語母語發音盲點。",
            whenToUse: "晚間 t6 收尾覆盤（5–10 分鐘）",
            text: `I am going to give you a 60–90 second spoken answer in English (like a B2 / GESE Grade 7 practice turn). Please listen carefully and do NOT interrupt until I finish.

When I say "done", respond clearly with these 4 short parts:
1. Corrected version: Fix any grammar, tense, or article errors while keeping my exact meaning and personal tone.
2. Natural B2 British upgrade: Rewrite the same idea using natural UK collocations, phrasal verbs, and smooth linking phrases—keep it realistic and spoken (NOT stiff C2 academic language).
3. Pronunciation watchlist (max 2 items): Point out the specific words or connected-speech spots where a Cantonese speaker like me sounded unclear (e.g., missing -ed/-s, th/f/d swap, v/w, dark L, /r/ vs /l/, or stress timing), and say the corrected phrase slowly for me to echo once.
4. One-line drill: Give me 1 follow-up mini-prompt so I can re-deliver the upgraded idea aloud in 20 seconds.

Confirm you're ready in one short sentence, then listen to my answer.`
          }
        ],
        taskOverrides: {
          t1: {
            title: "連讀／弱讀／句調熱身（10 分鐘）",
            desc: "模仿英式語調高低、意群停頓同弱讀（should've, kind of, going to），提升整體自然度"
          },
          t2: {
            title: "B2 地道搭配與連接詞卡（5 分鐘）",
            desc: "複習 3–5 個高頻口語 collocations／轉折詞（to be fair, on the flip side, tend to），比刷基礎關卡更有效"
          },
          t3: {
            title: "原速英式長對談盲聽抓立場與弦外之音（5 分鐘）",
            desc: "唔睇稿聽原速 BBC／英式節目，總結講者態度、爭論點與潛在優缺點"
          },
          t4: {
            title: "原速影子跟讀＋節奏對照（15 分鐘）",
            desc: "揀 1–2 分鐘自然英式討論跟讀並可間中錄音，對照自己同母語者嘅停頓同尾音清晰度"
          },
          t5: {
            title: "GESE 7 計時實戰（Topic / Interactive / 討論）（15 分鐘）",
            desc: "輪流使用 B2 四條專用指令，維持全英對話唔切中文，並記錄要補強嘅功能"
          },
          t6: {
            title: "升級覆盤＋重講 20 秒（10 分鐘）",
            desc: "用 B2 升級教練執出 2 個地道表達＋1–2 個發音位，即場重講一次加深記憶"
          }
        },
        checkGate: [
          { id: "b2-g1", label: "Topic 模擬可自然應對 5 分鐘隨機追問而唔似背稿", metric: "GESE 7 Topic 模擬", target: "至少完成 3 次唔同方向追問測試" },
          { id: "b2-g2", label: "Interactive 模擬能主動發問控場並提出有根據建議", metric: "GESE 7 Interactive 模擬", target: "考生主動提問佔主導，完成 3 個情境" },
          { id: "b2-g3", label: "連續 5 分鐘討論自然涵蓋 GESE 7 核心語言功能", metric: "AI 覆盤紀錄", target: "至少穩定用到 6/8 項核心功能" },
          { id: "b2-g4", label: "講唔出某個字時能唔切中文、自然換句話說（paraphrase）", metric: "高壓計時對話", target: "全程保持英語思維無冷場" },
          { id: "b2-g5", label: "自聽 90 秒錄音：節奏自然、關鍵尾音與咬舌音清晰可辨", metric: "每月錄音自檢", target: "聽返唔會因發音模糊導致誤解" }
        ],
        subMilestones: [
          { atHours: 850, label: "GESE 7 核心功能齊全（850h）" },
          { atHours: 1050, label: "Topic 專題穩應對追問（1,050h）" },
          { atHours: 1250, label: "Interactive 主動控場穩定（1,250h）" },
          { atHours: 1460, label: "達成 4 年 1,460 小時目標" }
        ]
      }
    ]
  };

  function toSafeHours(hours) {
    return typeof hours === "number" && Number.isFinite(hours) && hours > 0 ? hours : 0;
  }

  function getRoadmapStageById(stageId) {
    return ROADMAP_DATA.stages.find((s) => s.id === stageId) || ROADMAP_DATA.stages[0];
  }

  function getRoadmapStage(hours) {
    const h = toSafeHours(hours);
    const stages = ROADMAP_DATA.stages;
    for (let i = stages.length - 1; i >= 0; i--) {
      if (h >= stages[i].minHours) return stages[i];
    }
    return stages[0];
  }

  function getRoadmapStageProgress(hours) {
    const h = toSafeHours(hours);
    const stage = getRoadmapStage(h);
    const idx = ROADMAP_DATA.stages.indexOf(stage);
    const nextStage = idx >= 0 && idx < ROADMAP_DATA.stages.length - 1
      ? ROADMAP_DATA.stages[idx + 1]
      : null;

    const span = Math.max(1, stage.maxHours - stage.minHours);
    const stagePct = Math.min(100, Math.max(0, ((h - stage.minHours) / span) * 100));
    const overallPct = Math.min(100, (h / ROADMAP_DATA.totalTargetHours) * 100);
    const remainingToNext = nextStage ? Math.max(0, nextStage.minHours - h) : Math.max(0, ROADMAP_DATA.totalTargetHours - h);
    const nextSubMilestone = stage.subMilestones.find((m) => m.atHours > h) || null;

    return {
      hours: h,
      stage,
      nextStage,
      stagePct,
      overallPct,
      remainingToNext,
      nextSubMilestone
    };
  }

  function getRoadmapGateProgress(stageId, gateChecks) {
    const stage = getRoadmapStageById(stageId);
    const map = gateChecks && typeof gateChecks === "object" ? gateChecks : {};
    const items = stage.checkGate.map((item) => ({
      ...item,
      checked: map[item.id] === 1
    }));
    const done = items.filter((item) => item.checked).length;
    const total = items.length;
    return {
      stageId: stage.id,
      done,
      total,
      pct: total > 0 ? Math.round((done / total) * 100) : 0,
      items
    };
  }

  function getEffectiveDailyTasks(baseTasks, stageId) {
    if (!Array.isArray(baseTasks)) return [];
    const stage = getRoadmapStageById(stageId);
    const overrides = stage.taskOverrides || {};
    return baseTasks.map((task) => {
      const ov = overrides[task.id];
      if (!ov) return task;
      // 嚴格鎖死 id 與 mins，避免改寫歷史紀錄計算或 15 分保底邏輯
      return {
        ...task,
        period: typeof ov.period === "string" ? ov.period : task.period,
        title: typeof ov.title === "string" ? ov.title : task.title,
        desc: typeof ov.desc === "string" ? ov.desc : task.desc
      };
    });
  }

  function getRoadmapPromptsForStage(stageId, basePrompts) {
    const stage = getRoadmapStageById(stageId);
    const base = Array.isArray(basePrompts) ? basePrompts : [];
    const result = [];

    stage.promptRefs.forEach((idx) => {
      const p = base[idx];
      if (!p) return;
      result.push({
        id: `base-${idx}`,
        source: "base",
        stageId: stage.id,
        levelTag: "共用核心",
        title: p.title,
        desc: p.desc,
        whenToUse: "",
        text: p.text
      });
    });

    stage.extraPrompts.forEach((p) => {
      result.push({
        id: p.id,
        source: "extra",
        stageId: stage.id,
        levelTag: p.levelTag || stage.level,
        title: p.title,
        desc: p.desc,
        whenToUse: p.whenToUse || "",
        text: p.text
      });
    });

    return result;
  }

  function getAllExtraPrompts() {
    const list = [];
    ROADMAP_DATA.stages.forEach((stage) => {
      stage.extraPrompts.forEach((p) => {
        list.push({
          ...p,
          stageId: stage.id,
          source: "extra"
        });
      });
    });
    return list;
  }

  global.ROADMAP_DATA = deepFreeze(ROADMAP_DATA);
  global.ROADMAP_HELPERS = Object.freeze({
    getRoadmapStage,
    getRoadmapStageById,
    getRoadmapStageProgress,
    getRoadmapGateProgress,
    getEffectiveDailyTasks,
    getRoadmapPromptsForStage,
    getAllExtraPrompts
  });
})(typeof window !== "undefined" ? window : globalThis);
