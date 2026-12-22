// 版本：v2026-12-21-n 配套學習路線圖資料（A1–B2 / Trinity GESE Grade 7）
window.ROADMAP_DATA = {
  version: "v2026-12-21-n",
  totalTargetHours: 1460,
  stages: [
    {
      id: "a1",
      level: "CEFR A1",
      badgeText: "A1 破冰起步期",
      title: "破冰起步期",
      minHours: 0,
      maxHours: 50,
      goal: "建立「敢開口」習慣與正確口腔肌肉記憶，能用慢速完整短句應付日常問候與求助。",
      minPlan: {
        title: "保底版",
        mins: "15 分鐘",
        steps: "5 分鐘鏡前熱身（t1）＋ 1 篇盲聽或 1 組音標跟讀"
      },
      gates: [
        { id: "a1-ipa-15", label: "15 個粵語易錯音標在慢速對比下能分清口型與氣流" },
        { id: "a1-phrases-half", label: "15 句生活句型至少一半升格為「已熟練」或實際開口" },
        { id: "a1-listen-keywords", label: "聽慢速短句時不用逐字翻譯能抓到 3–5 個關鍵字" }
      ],
      extraPrompts: [
        {
          title: "A1 進階：30 秒自我介紹與日常問答",
          desc: "訓練用完整英式短句回答居住地區、家庭與作息。",
          text: "Let's do a very slow CEFR A1 warm-up. Ask me one simple question about my daily routine in the UK, give me a starter frame, and gently fix any pronunciation or grammar mistake."
        }
      ]
    },
    {
      id: "a2",
      level: "CEFR A2",
      badgeText: "A2 生活溝通期",
      title: "生活溝通期",
      minHours: 50,
      maxHours: 250,
      goal: "由「背單句」升級至「辦妥日常事」，能在無劇本生活場景進行多句問答。",
      minPlan: {
        title: "保底版",
        mins: "20 分鐘",
        steps: "熱身＋1 個生活情境替換造句（超市／學校／GP）"
      },
      gates: [
        { id: "a2-errands", label: "超市、學校接送、GP 預約及鄰里問候能連續用完整短句應對" },
        { id: "a2-listening", label: "不看逐字稿能聽懂慢速生活對話大意" },
        { id: "a2-minimal-pairs", label: "最小對立組（sheep/ship、bad/bed、three/free）辨識穩定" }
      ],
      extraPrompts: [
        {
          title: "A2 進階：學校請假與藥房買成藥模擬",
          desc: "練習過去式與症狀表達，不使用中文逐字翻譯。",
          text: "Role-play a UK GP receptionist or school attendance office at A2 speed. Ask me two follow-up questions after my first answer and keep corrections concise."
        }
      ]
    },
    {
      id: "b1",
      level: "CEFR B1",
      badgeText: "B1 敘事進階期",
      title: "敘事進階期",
      minHours: 250,
      maxHours: 700,
      goal: "擺脫一問一答短句，能連貫講述個人經歷、說明原因並開始表達觀點。",
      minPlan: {
        title: "保底版",
        mins: "25 分鐘",
        steps: "背景 → 經過 → 結果 3 句口頭複述＋1 輪追問"
      },
      gates: [
        { id: "b1-reason-example", label: "回答問題不再只答 1 句，能主動補充「原因＋例子」" },
        { id: "b1-3min-chat", label: "能與母語者就家庭、飲食、週末活動連續聊 3–5 分鐘" },
        { id: "b1-interruption", label: "聽到對方臨時插話或簡單轉題時能自然接話" }
      ],
      extraPrompts: [
        {
          title: "B1 進階：Why? / What happened next? 連續追問",
          desc: "訓練連接詞（because, although, when）串聯長句。",
          text: "Act as a British conversation partner at CEFR B1 level. After each of my answers, ask 'Why?' or 'What happened next?' and summarize my top 2 grammar improvements at the end."
        }
      ]
    },
    {
      id: "b2",
      level: "CEFR B2 / GESE 7",
      badgeText: "B2 GESE 7 衝刺",
      title: "B2 GESE 7 衝刺",
      minHours: 700,
      maxHours: 1460,
      goal: "自然流暢議論較廣泛生活與社會話題，並穩定應對 Trinity GESE Grade 7 全卷 15 分鐘考核。",
      minPlan: {
        title: "保底版",
        mins: "30 分鐘",
        steps: "1 題觀點對比或 GESE 7 單段模擬＋收尾 3 大扣分點"
      },
      gates: [
        { id: "b2-follow-up", label: "面對突發追問（Why? / What if?）能即時邏輯接話不冷場" },
        { id: "b2-topic-5m", label: "能圍繞自選主題自然對談 5 分鐘並主動引導互動" },
        { id: "b2-mock-15m", label: "連續完成 15 分鐘（Topic＋Interactive＋Conversation）計時模擬" }
      ],
      extraPrompts: [
        {
          title: "B2 / GESE 7 考官模式：觀點辯論與反駁",
          desc: "使用常速英式口音，練習 In my opinion / On the other hand 與假設推論。",
          text: "Act as a Trinity GESE Grade 7 (CEFR B2) examiner using natural British English. Challenge my opinion politely with 'What if...?' and 'On the other hand...', then list my top 3 accuracy or fluency deductions at the end."
        }
      ]
    }
  ]
};

window.ROADMAP_HELPERS = {
  getRoadmapStage(hours) {
    const h = typeof hours === "number" && Number.isFinite(hours) ? Math.max(0, hours) : 0;
    const stages = window.ROADMAP_DATA.stages;
    return (
      stages.find(s => h >= s.minHours && h < s.maxHours) ||
      stages[stages.length - 1]
    );
  },
  getRoadmapStageProgress(hours) {
    const h = typeof hours === "number" && Number.isFinite(hours) ? Math.max(0, hours) : 0;
    const stages = window.ROADMAP_DATA.stages;
    const idx = stages.findIndex(s => h >= s.minHours && h < s.maxHours);
    const activeIdx = idx >= 0 ? idx : stages.length - 1;
    const stage = stages[activeIdx];
    const nextStage = activeIdx < stages.length - 1 ? stages[activeIdx + 1] : null;
    const remainingToNext = nextStage ? Math.max(0, nextStage.minHours - h) : 0;
    return { stage, nextStage, remainingToNext };
  },
  getEffectiveDailyTasks(baseTasks, stageId) {
    const overrides = (window.ROADMAP_DATA.taskOverrides && window.ROADMAP_DATA.taskOverrides[stageId]) || {};
    return baseTasks.map(t => {
      const ov = overrides[t.id];
      if (!ov) return t;
      return {
        ...t,
        title: typeof ov.title === "string" && ov.title.trim() ? ov.title : t.title,
        desc: typeof ov.desc === "string" && ov.desc.trim() ? ov.desc : t.desc
      };
    });
  }
};
