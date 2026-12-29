// 版本：v2026-12-29-b — Batch 1 (F03–F06) & Batch 2 (F07–F13) 獨立零入侵增強模組
// 無需改動既有 app.js 與 roadmap-data.js；100% 保留原有 localStorage 鍵名與舊 JSON 向下相容。
(function () {
  "use strict";

  function getAppVersion() {
  if (typeof window !== "undefined" && typeof window.BNO_APP_VERSION === "string" && window.BNO_APP_VERSION.trim()) {
    return window.BNO_APP_VERSION.trim();
  }
  var attr = document.documentElement && document.documentElement.getAttribute("data-app-version");
  if (attr && attr.trim()) return attr.trim();
  var el = document.getElementById("app-version");
  return (el && el.textContent && el.textContent.trim()) ? el.textContent.trim() : "";
}
var APP_VER = getAppVersion();

  var STATE_KEY = "bno_b2_english_state_v1";
  var UI_KEY = "bno_b2_ui_state_v1";
  var SNAPSHOT_KEY = "bno_b2_pre_restore_snapshot_v1";

  var PHRASE_CAT_LABELS = {
    supermarket: "超市採購",
    school: "學校接送",
    gp: "GP 診所",
    home: "居家快遞",
    polite: "萬用禮貌"
  };

  var MINIMAL_PAIRS = [
    { id: "mp_sheep_ship", a: "sheep", b: "ship", ipa: "/iː/ vs /ɪ/" },
    { id: "mp_three_free", a: "three", b: "free", ipa: "/θ/ vs /f/" },
    { id: "mp_bad_bed", a: "bad", b: "bed", ipa: "/æ/ vs /e/" },
    { id: "mp_light_right", a: "light", b: "right", ipa: "/l/ vs /r/" },
    { id: "mp_cap_cab", a: "cap", b: "cab", ipa: "/p/ vs /b/" },
    { id: "mp_thin_then", a: "thin", b: "then", ipa: "/θ/ vs /ð/" },
    { id: "mp_full_fool", a: "full", b: "fool", ipa: "/ʊ/ vs /uː/" },
    { id: "mp_coat_caught", a: "coat", b: "caught", ipa: "/əʊ/ vs /ɔː/" },
    { id: "mp_very_berry", a: "very", b: "berry", ipa: "/v/ vs /b/" },
    { id: "mp_rice_lice", a: "rice", b: "lice", ipa: "/r/ vs /l/" }
  ];

  var CVC_QUIZ_PAIRS = [
    { id: "cvc_cat_bat", a: "cat", b: "bat", ipa: "CVC -at" },
    { id: "cvc_pin_pen", a: "pin", b: "pen", ipa: "CVC /ɪ/ vs /e/" },
    { id: "cvc_dog_log", a: "dog", b: "log", ipa: "CVC -og" },
    { id: "cvc_sun_run", a: "sun", b: "run", ipa: "CVC -un" },
    { id: "cvc_red_bed", a: "red", b: "bed", ipa: "CVC -ed" },
    { id: "cvc_hat_hot", a: "hat", b: "hot", ipa: "CVC /æ/ vs /ɒ/" },
    { id: "cvc_cup_cap", a: "cup", b: "cap", ipa: "CVC /ʌ/ vs /æ/" },
    { id: "cvc_pig_big", a: "pig", b: "big", ipa: "CVC -ig" }
  ];

  var GESE7_INTERACTIVE_PROMPTS = [
    "Could you explain a bit more about what you mean by that?",
    "That sounds interesting — how did you decide to do it that way?",
    "What would you say are the main advantages and disadvantages?",
    "If you had the chance to change one thing, what would it be?"
  ];

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function csvSafeCell(val) {
    var s = String(val == null ? "" : val);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return (parsed && typeof parsed === "object") ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getState() {
    var st = readJson(STATE_KEY, {});
    if (!st || typeof st !== "object") st = {};
    if (!Array.isArray(st.customPhrases)) st.customPhrases = [];
    if (!Array.isArray(st.reviewNotes)) st.reviewNotes = [];
    if (!Array.isArray(st.listeningLogs)) st.listeningLogs = [];
    if (!st.geseTopicNotes || typeof st.geseTopicNotes !== "object") {
      st.geseTopicNotes = { topic: "", b1: "", b2: "", b3: "", b4: "" };
    }
    if (!st.blindQuizStats || typeof st.blindQuizStats !== "object") st.blindQuizStats = {};
    return st;
  }

  function saveStatePatch(mutator) {
    var st = getState();
    mutator(st);
    return writeJson(STATE_KEY, st);
  }

  function getLondonDateStr(offsetDays) {
    var d = new Date();
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    try {
      var parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit"
      }).formatToParts(d);
      var m = {};
      parts.forEach(function (p) { m[p.type] = p.value; });
      return m.year + "-" + m.month + "-" + m.day;
    } catch (e) {
      return d.toISOString().slice(0, 10);
    }
  }

  function getDayMins(entry) {
    if (!entry || typeof entry !== "object") return 0;
    var map = { t1: 10, t2: 5, t3: 5, t4: 15, t5: 15, t6: 10 };
    var sum = Number(entry.bonusMins) || 0;
    if (Array.isArray(entry.tasks)) {
      entry.tasks.forEach(function (id) { sum += (map[id] || 0); });
    }
    return sum;
  }

  function showMsg(text) {
    var toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = text;
    toast.classList.remove("hidden");
    clearTimeout(showMsg._t);
    showMsg._t = setTimeout(function () { toast.classList.add("hidden"); }, 2200);
  }

  function speakEnGB(text, rate) {
    if (!text) return;
    if (!("speechSynthesis" in window)) {
      showMsg("此瀏覽器不支援語音朗讀");
      return;
    }
    try {
      window.speechSynthesis.cancel();
      var utter = new SpeechSynthesisUtterance(String(text));
      utter.lang = "en-GB";
      utter.rate = Number(rate) || 0.9;
      var savedVoiceName = "";
      try { savedVoiceName = localStorage.getItem("bno_b2_uk_voice_v1") || ""; } catch (e) {}
      var voices = window.speechSynthesis.getVoices() || [];
      var chosen = null;
      if (savedVoiceName) {
        chosen = voices.find(function (v) { return v.name === savedVoiceName; }) || null;
      }
      if (!chosen) {
        chosen = voices.find(function (v) { return /^en[-_]GB$/i.test(v.lang); }) || null;
      }
      if (chosen) utter.voice = chosen;
      window.speechSynthesis.speak(utter);
    } catch (e) {
      showMsg("語音播放失敗，請再試一次");
    }
  }

  function copyText(text, okMsg) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () { showMsg(okMsg || "已複製"); },
        function () { fallbackCopy(text, okMsg); }
      );
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      showMsg(okMsg || "已複製");
    } catch (e) {
      showMsg("複製失敗，請長按手動選取");
    }
  }

  function triggerDownload(filename, content, mimeType) {
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  // -------------------------------------------------------
  // F02：鎖定顯示新版號（防止舊 app.js 內寫死的舊版號覆寫 DOM）
  // -------------------------------------------------------
  function enforceVersionBadge() {
    var ids = ["app-version", "backup-version", "hc-version"];
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (el && el.textContent !== APP_VER) el.textContent = APP_VER;
    });
  }

  function observeVersionNodes() {
    enforceVersionBadge();
    if ("MutationObserver" in window) {
      ["app-version", "backup-version"].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) return;
        var mo = new MutationObserver(function () { enforceVersionBadge(); });
        mo.observe(el, { childList: true, characterData: true, subtree: true });
      });
    }
    setTimeout(enforceVersionBadge, 200);
    setTimeout(enforceVersionBadge, 800);
  }

  // -------------------------------------------------------
  // F05：外觀主題與字級
  // -------------------------------------------------------
  function applyUiPrefs() {
    var ui = readJson(UI_KEY, {});
    var theme = ui.theme || "system";
    var fontSize = ui.fontSize || "normal";
    if (theme === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", theme);
    if (fontSize === "large") document.documentElement.setAttribute("data-font-size", "large");
    else document.documentElement.removeAttribute("data-font-size");
    var ts = document.getElementById("theme-select");
    var fs = document.getElementById("font-size-select");
    if (ts) ts.value = theme;
    if (fs) fs.value = fontSize;
  }

  // -------------------------------------------------------
  // F03：備份過期提醒 + 還原前自動快照
  // -------------------------------------------------------
  function updateBackupDot() {
    var dot = document.getElementById("backup-reminder-dot");
    if (!dot) return;
    var st = getState();
    var last = st.lastBackupAt ? Date.parse(st.lastBackupAt) : 0;
    var overdue = !last || (Date.now() - last > 14 * 86400 * 1000);
    dot.classList.toggle("hidden", !overdue);
  }

  function markBackupNow() {
    saveStatePatch(function (st) { st.lastBackupAt = new Date().toISOString(); });
    updateBackupDot();
  }

  function savePreRestoreSnapshot() {
    try {
      var raw = localStorage.getItem(STATE_KEY);
      if (raw) {
        localStorage.setItem(SNAPSHOT_KEY, raw);
        var undoBtn = document.getElementById("btn-undo-restore");
        if (undoBtn) undoBtn.classList.remove("hidden");
      }
    } catch (e) {}
  }

  // -------------------------------------------------------
  // F04：離線與快取健檢面板
  // -------------------------------------------------------
  async function refreshHealthCheck() {
    enforceVersionBadge();
    var swEl = document.getElementById("hc-sw-status");
    var mp3El = document.getElementById("hc-mp3-count");
    var kbEl = document.getElementById("hc-storage-kb");
    if (kbEl) {
      try {
        var bytes = 0;
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          bytes += (k ? k.length : 0) + ((localStorage.getItem(k) || "").length);
        }
        kbEl.textContent = ((bytes * 2) / 1024).toFixed(1) + " KB";
      } catch (e) {
        kbEl.textContent = "無法讀取";
      }
    }
    if (swEl) {
      if (!("serviceWorker" in navigator)) swEl.textContent = "不支援";
      else {
        try {
          var reg = await navigator.serviceWorker.getRegistration();
          if (!reg) swEl.textContent = "未註冊";
          else if (reg.waiting) swEl.textContent = "有新版本待啟用";
          else if (reg.active) swEl.textContent = "已啟用";
          else swEl.textContent = "註冊中";
        } catch (e) {
          swEl.textContent = "讀取失敗";
        }
      }
    }
    if (mp3El) {
      if (!("caches" in window)) mp3El.textContent = "不支援";
      else {
        try {
          var names = await caches.keys();
          var mp3Count = 0;
          for (var j = 0; j < names.length; j++) {
            if (names[j].indexOf("bno-b2-cache-") !== 0) continue;
            var cache = await caches.open(names[j]);
            var reqs = await cache.keys();
            reqs.forEach(function (r) {
              if (r.url.toLowerCase().indexOf(".mp3") !== -1) mp3Count++;
            });
          }
          mp3El.textContent = mp3Count + " 粒";
        } catch (e) {
          mp3El.textContent = "讀取失敗";
        }
      }
    }
  }

  // -------------------------------------------------------
  // F06：過去 28 日熱力圖 + 動態達標預測
  // -------------------------------------------------------
  function renderHeatmapAndForecast() {
    var grid = document.getElementById("heatmap-28-grid");
    var avgBadge = document.getElementById("avg-30d-badge");
    var forecastList = document.getElementById("forecast-list");
    if (!grid) return;
    var st = getState();
    var log = (st.dailyLog && typeof st.dailyLog === "object") ? st.dailyLog : {};
    var html = "";
    for (var i = 27; i >= 0; i--) {
      var dStr = getLondonDateStr(-i);
      var mins = getDayMins(log[dStr]);
      var cls = "hm-cell";
      if (mins >= 60) cls += " hm-gold";
      else if (mins >= 15) cls += " hm-ok";
      else if (mins > 0) cls += " hm-lt15";
      html += '<div class="' + cls + '" title="' + dStr + '：' + mins + ' 分鐘">' + dStr.slice(8) + '</div>';
    }
    grid.innerHTML = html;

    var total30 = 0;
    var activeDays = 0;
    for (var j = 0; j < 30; j++) {
      var ds = getLondonDateStr(-j);
      var m = getDayMins(log[ds]);
      total30 += m;
      if (m > 0) activeDays++;
    }
    var avgMins = activeDays >= 3 ? (total30 / 30) : 60;
    var usingDefault = activeDays < 3;
    if (avgBadge) {
      avgBadge.textContent = usingDefault ? "預設每日 60 分估算" : ("近 30 日均 " + avgMins.toFixed(1) + " 分");
    }
    if (forecastList) {
      var totalMins = Number(st.totalMins) || 0;
      var milestones = [
        { label: "A2 (50h)", mins: 50 * 60 },
        { label: "B1 (250h)", mins: 250 * 60 },
        { label: "B2 (700h)", mins: 700 * 60 },
        { label: "目標 (1,460h)", mins: 1460 * 60 }
      ];
      forecastList.innerHTML = milestones.map(function (ms) {
        var rem = ms.mins - totalMins;
        if (rem <= 0) return '<div class="forecast-item"><strong>' + ms.label + '</strong><br>✅ 已達標</div>';
        var days = Math.ceil(rem / Math.max(1, avgMins));
        var eta = new Date(Date.now() + days * 86400 * 1000).toISOString().slice(0, 10);
        return '<div class="forecast-item"><strong>' + ms.label + '</strong><br>尚需 ' + days + ' 天（' + eta + '）</div>';
      }).join("");
    }
  }

  // -------------------------------------------------------
  // F07：自訂句型（tab-phrases）
  // -------------------------------------------------------
  function initCustomPhrases() {
    var mount = document.getElementById("b2-custom-phrases-mount");
    if (!mount) return;
    var editingId = null;

    function render() {
      var st = getState();
      var list = st.customPhrases;
      var itemsHtml = list.length ? list.map(function (p) {
        var stars = Number(p.stars) || 0;
        var starTxt = stars === 2 ? "★★ 已熟練" : (stars === 1 ? "★ 練過" : "☆ 未實戰");
        var slotBtns = (Array.isArray(p.slots) && p.slots.length)
          ? '<div class="b2-row" style="margin-top:6px;">' + p.slots.map(function (sl) {
              return '<button type="button" class="btn-mini b2-cp-slot" data-text="' + escapeHtml(sl) + '">🔊 ' + escapeHtml(sl) + '</button>';
            }).join("") + '</div>'
          : "";
        return (
          '<div class="b2-item" data-cp-id="' + escapeHtml(p.id) + '">' +
            '<div class="b2-item-head">' +
              '<span class="b2-tag">' + escapeHtml(PHRASE_CAT_LABELS[p.cat] || "其他") + '</span>' +
              '<button type="button" class="btn-mini b2-cp-star" data-id="' + escapeHtml(p.id) + '">' + starTxt + '</button>' +
            '</div>' +
            '<p style="margin:8px 0 4px;font-weight:700;">' + escapeHtml(p.en) + '</p>' +
            (p.zh ? '<p class="b2-muted">' + escapeHtml(p.zh) + '</p>' : "") +
            slotBtns +
            '<div class="b2-row" style="margin-top:8px;">' +
              '<button type="button" class="btn-mini b2-cp-play" data-rate="0.75" data-text="' + escapeHtml(p.en) + '">🐢 0.75x</button>' +
              '<button type="button" class="btn-mini b2-cp-play" data-rate="1" data-text="' + escapeHtml(p.en) + '">🔊 1.0x</button>' +
              '<button type="button" class="btn-mini b2-cp-copy" data-text="' + escapeHtml(p.en) + '">📋 複製</button>' +
              '<button type="button" class="btn-mini b2-cp-edit" data-id="' + escapeHtml(p.id) + '">✏️ 編輯</button>' +
              '<button type="button" class="btn-mini b2-cp-del" data-id="' + escapeHtml(p.id) + '">🗑 刪除</button>' +
            '</div>' +
          '</div>'
        );
      }).join("") : '<p class="b2-muted">暫時未有自訂句型，喺上面新增你喺英國生活遇到嘅實用句子。</p>';

      mount.innerHTML =
        '<div class="card b2-card">' +
          '<details open>' +
            '<summary class="b2-summary"><span>➕ 自訂句型庫（' + list.length + ' 句）</span><span class="badge-blue">custom_</span></summary>' +
            '<div class="b2-form">' +
              '<select id="b2-cp-cat" class="b2-select" aria-label="自訂句型分類">' +
                '<option value="supermarket">超市採購</option>' +
                '<option value="school">學校接送</option>' +
                '<option value="gp">GP 診所</option>' +
                '<option value="home">居家快遞</option>' +
                '<option value="polite">萬用禮貌</option>' +
              '</select>' +
              '<input id="b2-cp-en" class="b2-input" type="text" placeholder="英文句型（例如：Could I book a check-up for next week?）">' +
              '<input id="b2-cp-zh" class="b2-input" type="text" placeholder="中文／粵語意思（選填）">' +
              '<input id="b2-cp-slots" class="b2-input" type="text" placeholder="替換詞，用逗號分隔（選填，例如：Monday, Tuesday）">' +
              '<div class="b2-row">' +
                '<button type="button" id="b2-cp-save" class="btn btn-primary">' + (editingId ? "✓ 更新句型" : "＋ 新增句型") + '</button>' +
                (editingId ? '<button type="button" id="b2-cp-cancel" class="btn btn-outline">取消編輯</button>' : "") +
              '</div>' +
            '</div>' +
            '<div style="margin-top:10px;">' + itemsHtml + '</div>' +
          '</details>' +
        '</div>';

      if (editingId) {
        var target = list.find(function (x) { return x.id === editingId; });
        if (target) {
          document.getElementById("b2-cp-cat").value = target.cat || "polite";
          document.getElementById("b2-cp-en").value = target.en || "";
          document.getElementById("b2-cp-zh").value = target.zh || "";
          document.getElementById("b2-cp-slots").value = Array.isArray(target.slots) ? target.slots.join(", ") : "";
        }
      }

      var saveBtn = document.getElementById("b2-cp-save");
      if (saveBtn) saveBtn.addEventListener("click", function () {
        var en = (document.getElementById("b2-cp-en").value || "").trim();
        if (!en) { showMsg("請先輸入英文句型"); return; }
        var zh = (document.getElementById("b2-cp-zh").value || "").trim();
        var cat = document.getElementById("b2-cp-cat").value || "polite";
        var slotsRaw = (document.getElementById("b2-cp-slots").value || "").trim();
        var slots = slotsRaw ? slotsRaw.split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 8) : [];
        saveStatePatch(function (s) {
          if (editingId) {
            var idx = s.customPhrases.findIndex(function (x) { return x.id === editingId; });
            if (idx >= 0) {
              s.customPhrases[idx].cat = cat;
              s.customPhrases[idx].en = en;
              s.customPhrases[idx].zh = zh;
              s.customPhrases[idx].slots = slots;
            }
          } else {
            s.customPhrases.unshift({
              id: "custom_" + Date.now(),
              cat: cat, en: en, zh: zh, slots: slots, stars: 0,
              createdAt: getLondonDateStr(0)
            });
          }
        });
        editingId = null;
        showMsg("已儲存自訂句型");
        render();
      });

      var cancelBtn = document.getElementById("b2-cp-cancel");
      if (cancelBtn) cancelBtn.addEventListener("click", function () { editingId = null; render(); });

      mount.querySelectorAll(".b2-cp-play, .b2-cp-slot").forEach(function (btn) {
        btn.addEventListener("click", function () {
          speakEnGB(btn.getAttribute("data-text"), Number(btn.getAttribute("data-rate")) || 0.9);
        });
      });
      mount.querySelectorAll(".b2-cp-copy").forEach(function (btn) {
        btn.addEventListener("click", function () { copyText(btn.getAttribute("data-text"), "已複製自訂句型"); });
      });
      mount.querySelectorAll(".b2-cp-star").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var id = btn.getAttribute("data-id");
          saveStatePatch(function (s) {
            var item = s.customPhrases.find(function (x) { return x.id === id; });
            if (item) item.stars = ((Number(item.stars) || 0) + 1) % 3;
          });
          render();
        });
      });
      mount.querySelectorAll(".b2-cp-edit").forEach(function (btn) {
        btn.addEventListener("click", function () {
          editingId = btn.getAttribute("data-id");
          render();
        });
      });
      mount.querySelectorAll(".b2-cp-del").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var id = btn.getAttribute("data-id");
          if (!confirm("確定刪除呢條自訂句型？")) return;
          saveStatePatch(function (s) {
            s.customPhrases = s.customPhrases.filter(function (x) { return x.id !== id; });
          });
          if (editingId === id) editingId = null;
          render();
        });
      });
    }

    render();
  }

  // -------------------------------------------------------
  // F08：B2 / Trinity GESE Grade 7 模擬中心（tab-ai）
  // -------------------------------------------------------
  function initGese7Mock() {
    var mount = document.getElementById("b2-gese7-mount");
    if (!mount) return;
    var timerSec = 15 * 60;
    var timerId = null;

    function fmt(s) {
      var m = Math.floor(s / 60);
      var r = s % 60;
      return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
    }
    function phaseLabel(s) {
      var elapsed = 15 * 60 - s;
      if (elapsed < 5 * 60) return "階段 1/3：Topic（自選主題，5 分鐘）";
      if (elapsed < 10 * 60) return "階段 2/3：Interactive（主動提問，5 分鐘）";
      return "階段 3/3：Conversation（雙向討論，5 分鐘）";
    }

    var notes = getState().geseTopicNotes;
    mount.innerHTML =
      '<div class="card b2-card">' +
        '<details>' +
          '<summary class="b2-summary"><span>🎓 Trinity GESE Grade 7 (B2) 模擬考官中心</span><span class="badge-blue">5+5+5m</span></summary>' +
          '<p class="b2-muted">※ 提示：報考前請先到 GOV.UK / Trinity College London 官方網站覆核最新考試與移民門檻規定。</p>' +
          '<div class="b2-form">' +
            '<input id="b2-g7-topic" class="b2-input" type="text" placeholder="Topic 主題（例如：Cooking in large batches in the UK）" value="' + escapeHtml(notes.topic || "") + '">' +
            '<div class="b2-mini-grid">' +
              '<input id="b2-g7-b1" class="b2-input" type="text" placeholder="分支 1" value="' + escapeHtml(notes.b1 || "") + '">' +
              '<input id="b2-g7-b2" class="b2-input" type="text" placeholder="分支 2" value="' + escapeHtml(notes.b2 || "") + '">' +
              '<input id="b2-g7-b3" class="b2-input" type="text" placeholder="分支 3" value="' + escapeHtml(notes.b3 || "") + '">' +
              '<input id="b2-g7-b4" class="b2-input" type="text" placeholder="分支 4" value="' + escapeHtml(notes.b4 || "") + '">' +
            '</div>' +
            '<div class="b2-row">' +
              '<button type="button" id="b2-g7-save" class="btn btn-outline">💾 儲存主題筆記</button>' +
              '<button type="button" id="b2-g7-copy-prompt" class="btn btn-primary">📋 複製考官模式指令</button>' +
            '</div>' +
          '</div>' +
          '<div class="b2-item" style="margin-top:10px;">' +
            '<div class="b2-item-head"><strong>5+5+5 分鐘模擬計時器</strong><span id="b2-g7-time" style="font-size:1.1rem;font-weight:800;">15:00</span></div>' +
            '<p id="b2-g7-phase" class="b2-muted">' + phaseLabel(timerSec) + '</p>' +
            '<div class="b2-row" style="margin-top:8px;">' +
              '<button type="button" id="b2-g7-toggle" class="btn btn-success">▶ 開始模擬</button>' +
              '<button type="button" id="b2-g7-reset" class="btn btn-outline">↺ 重設 15:00</button>' +
            '</div>' +
          '</div>' +
          '<div class="b2-item" style="margin-top:10px;">' +
            '<strong>Interactive 主動提問／澄清句型速查</strong>' +
            GESE7_INTERACTIVE_PROMPTS.map(function (q) {
              return '<div class="b2-row" style="margin-top:6px;justify-content:space-between;">' +
                '<span style="font-size:0.85rem;flex:1;">' + escapeHtml(q) + '</span>' +
                '<button type="button" class="btn-mini b2-g7-play" data-q="' + escapeHtml(q) + '">🔊</button>' +
                '<button type="button" class="btn-mini b2-g7-copyq" data-q="' + escapeHtml(q) + '">📋</button>' +
              '</div>';
            }).join("") +
          '</div>' +
        '</details>' +
      '</div>';

    document.getElementById("b2-g7-save").addEventListener("click", function () {
      saveStatePatch(function (s) {
        s.geseTopicNotes = {
          topic: (document.getElementById("b2-g7-topic").value || "").trim(),
          b1: (document.getElementById("b2-g7-b1").value || "").trim(),
          b2: (document.getElementById("b2-g7-b2").value || "").trim(),
          b3: (document.getElementById("b2-g7-b3").value || "").trim(),
          b4: (document.getElementById("b2-g7-b4").value || "").trim()
        };
      });
      showMsg("已儲存 GESE 7 主題 4 分支筆記");
    });

    document.getElementById("b2-g7-copy-prompt").addEventListener("click", function () {
      var t = (document.getElementById("b2-g7-topic").value || "").trim() || "Daily life in Derby, UK";
      var branches = ["b1", "b2", "b3", "b4"].map(function (id) {
        return (document.getElementById("b2-g7-" + id).value || "").trim();
      }).filter(Boolean).join(", ");
      var prompt =
        "Please act as a Trinity GESE Grade 7 (CEFR B2) examiner speaking British English.\n" +
        "We will do a 3-phase mock exam (5 min Topic, 5 min Interactive, 5 min Conversation).\n" +
        "My Topic: " + t + (branches ? " (4 branches: " + branches + ")" : "") + ".\n" +
        "Do NOT interrupt too early. At the end, list my top 3 deduction points (grammar, pronunciation, and interactive questioning) with model B2 British English sentences.";
      copyText(prompt, "已複製 GESE 7 考官模式指令");
    });

    var tEl = document.getElementById("b2-g7-time");
    var pEl = document.getElementById("b2-g7-phase");
    var tgBtn = document.getElementById("b2-g7-toggle");
    tgBtn.addEventListener("click", function () {
      if (timerId) {
        clearInterval(timerId); timerId = null; tgBtn.textContent = "▶ 繼續模擬";
      } else {
        tgBtn.textContent = "⏸ 暫停";
        timerId = setInterval(function () {
          if (timerSec <= 0) {
            clearInterval(timerId); timerId = null; tgBtn.textContent = "▶ 開始模擬";
            showMsg("15 分鐘模擬結束！");
            return;
          }
          timerSec--;
          tEl.textContent = fmt(timerSec);
          pEl.textContent = phaseLabel(timerSec);
        }, 1000);
      }
    });
    document.getElementById("b2-g7-reset").addEventListener("click", function () {
      if (timerId) { clearInterval(timerId); timerId = null; }
      timerSec = 15 * 60;
      tEl.textContent = fmt(timerSec);
      pEl.textContent = phaseLabel(timerSec);
      tgBtn.textContent = "▶ 開始模擬";
    });

    mount.querySelectorAll(".b2-g7-play").forEach(function (b) {
      b.addEventListener("click", function () { speakEnGB(b.getAttribute("data-q"), 0.9); });
    });
    mount.querySelectorAll(".b2-g7-copyq").forEach(function (b) {
      b.addEventListener("click", function () { copyText(b.getAttribute("data-q"), "已複製澄清句型"); });
    });
  }

  // -------------------------------------------------------
  // F09：睡前錯題與覆盤本（補齊 t6）+ 匯出 AnkiDroid CSV
  // -------------------------------------------------------
  function initReviewNotes() {
    var mount = document.getElementById("b2-review-notes-mount");
    if (!mount) return;

    function render() {
      var list = getState().reviewNotes;
      var itemsHtml = list.length ? list.map(function (r) {
        var doneCls = r.mastered ? " is-done" : "";
        var tagCls = r.mastered ? "b2-tag ok" : "b2-tag warn";
        return (
          '<div class="b2-item' + doneCls + '">' +
            '<div class="b2-item-head">' +
              '<span class="' + tagCls + '">' + escapeHtml(r.type || "文法") + ' · ' + escapeHtml(r.createdAt || "") + '</span>' +
              '<button type="button" class="btn-mini b2-rn-toggle" data-id="' + escapeHtml(r.id) + '">' + (r.mastered ? "✅ 已克服" : "○ 待溫習") + '</button>' +
            '</div>' +
            (r.wrong ? '<p class="b2-muted" style="text-decoration:line-through;margin-top:6px;">' + escapeHtml(r.wrong) + '</p>' : "") +
            '<p style="margin:4px 0;font-weight:700;">' + escapeHtml(r.correct) + '</p>' +
            '<div class="b2-row" style="margin-top:6px;">' +
              '<button type="button" class="btn-mini b2-rn-play" data-rate="0.75" data-text="' + escapeHtml(r.correct) + '">🐢 0.75x</button>' +
              '<button type="button" class="btn-mini b2-rn-play" data-rate="1" data-text="' + escapeHtml(r.correct) + '">🔊 1.0x</button>' +
              '<button type="button" class="btn-mini b2-rn-del" data-id="' + escapeHtml(r.id) + '">🗑</button>' +
            '</div>' +
          '</div>'
        );
      }).join("") : '<p class="b2-muted">未有錯題覆盤紀錄。每次練完 t6 可記低 1–3 句，日後一鍵匯出 AnkiDroid。</p>';

      mount.innerHTML =
        '<div class="card b2-card">' +
          '<details>' +
            '<summary class="b2-summary"><span>📝 睡前錯題與覆盤本（t6｜' + list.length + ' 條）</span><span class="badge-blue">Anki CSV</span></summary>' +
            '<div class="b2-form">' +
              '<select id="b2-rn-type" class="b2-select" aria-label="錯題類型">' +
                '<option value="發音">發音</option>' +
                '<option value="文法">文法</option>' +
                '<option value="詞彙">詞彙</option>' +
              '</select>' +
              '<input id="b2-rn-wrong" class="b2-input" type="text" placeholder="原錯句（例如：I go to shop yesterday）">' +
              '<input id="b2-rn-correct" class="b2-input" type="text" placeholder="正確英式句（例如：I went to the shop yesterday.）">' +
              '<div class="b2-row">' +
                '<button type="button" id="b2-rn-add" class="btn btn-primary">＋ 加入覆盤</button>' +
                '<button type="button" id="b2-rn-export" class="btn btn-outline">📥 匯出 AnkiDroid CSV</button>' +
              '</div>' +
            '</div>' +
            '<div style="margin-top:8px;">' + itemsHtml + '</div>' +
          '</details>' +
        '</div>';

      document.getElementById("b2-rn-add").addEventListener("click", function () {
        var correct = (document.getElementById("b2-rn-correct").value || "").trim();
        if (!correct) { showMsg("請先輸入正確英式句子"); return; }
        var wrong = (document.getElementById("b2-rn-wrong").value || "").trim();
        var type = document.getElementById("b2-rn-type").value || "文法";
        saveStatePatch(function (s) {
          s.reviewNotes.unshift({
            id: "rn_" + Date.now(),
            wrong: wrong, correct: correct, type: type,
            createdAt: getLondonDateStr(0), mastered: false
          });
        });
        showMsg("已新增覆盤筆記");
        render();
        renderDailyQueue();
      });

      document.getElementById("b2-rn-export").addEventListener("click", function () {
        var rows = getState().reviewNotes;
        if (!rows.length) { showMsg("暫無覆盤紀錄可匯出"); return; }
        var lines = [["Front (原錯句/類型)", "Back (正確英式句)", "Date", "Status"].map(csvSafeCell).join(",")];
        rows.forEach(function (r) {
          var front = "[" + (r.type || "文法") + "] " + (r.wrong || "請說出正確英式表達");
          lines.push([front, r.correct, r.createdAt || "", r.mastered ? "mastered" : "review"].map(csvSafeCell).join(","));
        });
        triggerDownload("bno-b2-anki-" + getLondonDateStr(0) + ".csv", "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8");
        showMsg("已下載 AnkiDroid CSV（含 UTF-8 BOM）");
      });

      mount.querySelectorAll(".b2-rn-play").forEach(function (b) {
        b.addEventListener("click", function () { speakEnGB(b.getAttribute("data-text"), Number(b.getAttribute("data-rate")) || 0.9); });
      });
      mount.querySelectorAll(".b2-rn-toggle").forEach(function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-id");
          saveStatePatch(function (s) {
            var it = s.reviewNotes.find(function (x) { return x.id === id; });
            if (it) it.mastered = !it.mastered;
          });
          render();
          renderDailyQueue();
        });
      });
      mount.querySelectorAll(".b2-rn-del").forEach(function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-id");
          saveStatePatch(function (s) {
            s.reviewNotes = s.reviewNotes.filter(function (x) { return x.id !== id; });
          });
          render();
          renderDailyQueue();
        });
      });
    }

    render();
  }

  // -------------------------------------------------------
  // F10：Listen A Minute 盲聽紀錄條（補齊 t3 / t4）
  // -------------------------------------------------------
  function initListeningLogs() {
    var mount = document.getElementById("b2-listening-log-mount");
    if (!mount) return;

    function render() {
      var list = getState().listeningLogs;
      var itemsHtml = list.length ? list.slice(0, 10).map(function (l) {
        return (
          '<div class="b2-item">' +
            '<div class="b2-item-head">' +
              '<strong>' + escapeHtml(l.title) + '</strong>' +
              '<button type="button" class="btn-mini b2-ll-shad" data-id="' + escapeHtml(l.id) + '">' + (l.shadowed ? "✅ 已跟讀" : "○ 未跟讀") + '</button>' +
            '</div>' +
            '<p class="b2-muted">' + escapeHtml(l.date || "") + (l.keywords ? "｜關鍵字：" + escapeHtml(l.keywords) : "") + '</p>' +
          '</div>'
        );
      }).join("") : '<p class="b2-muted">暫無盲聽紀錄，聽完 Listen A Minute 可記低篇名與 3–5 個關鍵字。</p>';

      mount.innerHTML =
        '<div class="card b2-card">' +
          '<details>' +
            '<summary class="b2-summary"><span>🎧 Listen A Minute 盲聽紀錄（t3/t4｜' + list.length + ' 篇）</span><span class="badge-blue">收合</span></summary>' +
            '<div class="b2-form">' +
              '<input id="b2-ll-title" class="b2-input" type="text" placeholder="短文篇名（例如：Supermarkets）">' +
              '<input id="b2-ll-kw" class="b2-input" type="text" placeholder="聽到的 3–5 個關鍵字（用逗號分隔）">' +
              '<label class="b2-row" style="font-size:0.88rem;"><input id="b2-ll-shad" type="checkbox"> 已完成逐字稿影子跟讀（Shadowing）</label>' +
              '<button type="button" id="b2-ll-add" class="btn btn-primary">＋ 記錄呢篇短文</button>' +
            '</div>' +
            '<div style="margin-top:8px;">' + itemsHtml + '</div>' +
          '</details>' +
        '</div>';

      document.getElementById("b2-ll-add").addEventListener("click", function () {
        var title = (document.getElementById("b2-ll-title").value || "").trim();
        if (!title) { showMsg("請先輸入短文篇名"); return; }
        var kw = (document.getElementById("b2-ll-kw").value || "").trim();
        var shadowed = document.getElementById("b2-ll-shad").checked;
        saveStatePatch(function (s) {
          s.listeningLogs.unshift({
            id: "ll_" + Date.now(), date: getLondonDateStr(0),
            title: title, keywords: kw, shadowed: shadowed
          });
        });
        showMsg("已記錄盲聽篇目");
        render();
      });

      mount.querySelectorAll(".b2-ll-shad").forEach(function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-id");
          saveStatePatch(function (s) {
            var it = s.listeningLogs.find(function (x) { return x.id === id; });
            if (it) it.shadowed = !it.shadowed;
          });
          render();
        });
      });
    }

    render();
  }

  // -------------------------------------------------------
  // F11：聽音盲測模式（tab-ipa / tab-phonics 共用模組）
  // -------------------------------------------------------
  function initBlindQuiz(mountId, title, pool) {
    var mount = document.getElementById(mountId);
    if (!mount) return;
    var current = null;
    var answerKey = "a";
    var answered = false;

    function pickQuestion() {
      current = pool[Math.floor(Math.random() * pool.length)];
      answerKey = Math.random() < 0.5 ? "a" : "b";
      answered = false;
    }

    function render(feedbackHtml) {
      var stats = getState().blindQuizStats;
      var errCount = current ? (Number(stats[current.id]) || 0) : 0;
      var badge = errCount > 0 ? '<span class="b2-tag err">曾錯 ' + errCount + ' 次</span>' : '<span class="b2-tag">隨機盲測</span>';
      mount.innerHTML =
        '<div class="card b2-card">' +
          '<details>' +
            '<summary class="b2-summary"><span>🎧 ' + escapeHtml(title) + '</span>' + badge + '</summary>' +
            '<p class="b2-muted">先按「播題目音」聽音，唔睇提示揀 A 或 B。答錯會自動標記易混次數。</p>' +
            '<div class="b2-row" style="margin-top:8px;">' +
              '<button type="button" class="btn btn-primary b2-qz-play">🔊 播題目音</button>' +
              '<button type="button" class="btn btn-outline b2-qz-next">↻ 下一題</button>' +
            '</div>' +
            (current
              ? '<div class="b2-quiz-opts">' +
                  '<button type="button" class="btn btn-outline b2-quiz-btn b2-qz-pick" data-k="a">' + escapeHtml(current.a) + '</button>' +
                  '<button type="button" class="btn btn-outline b2-quiz-btn b2-qz-pick" data-k="b">' + escapeHtml(current.b) + '</button>' +
                '</div>' +
                '<p class="b2-muted" style="margin-top:6px;">對比：' + escapeHtml(current.ipa) + '</p>'
              : "") +
            (feedbackHtml ? '<div style="margin-top:8px;font-weight:700;">' + feedbackHtml + '</div>' : "") +
          '</details>' +
        '</div>';

      mount.querySelector(".b2-qz-play").addEventListener("click", function () {
        if (!current) pickQuestion();
        speakEnGB(current[answerKey], 0.85);
      });
      mount.querySelector(".b2-qz-next").addEventListener("click", function () {
        pickQuestion();
        render("");
        speakEnGB(current[answerKey], 0.85);
      });
      mount.querySelectorAll(".b2-qz-pick").forEach(function (b) {
        b.addEventListener("click", function () {
          if (!current || answered) return;
          answered = true;
          var k = b.getAttribute("data-k");
          if (k === answerKey) {
            render('<span style="color:#065f46;">✅ 答啱咗！正確係「' + escapeHtml(current[answerKey]) + '」</span>');
          } else {
            saveStatePatch(function (s) {
              s.blindQuizStats[current.id] = (Number(s.blindQuizStats[current.id]) || 0) + 1;
            });
            render('<span style="color:#991b1b;">❌ 答錯咗，啱才讀嘅係「' + escapeHtml(current[answerKey]) + '」— 已標記高危組</span>');
            renderDailyQueue();
          }
        });
      });
    }

    pickQuestion();
    render("");
  }

  // -------------------------------------------------------
  // F12：即錄即聽對比錄音器（純記憶體 Blob URL，嚴禁寫入 localStorage）
  // -------------------------------------------------------
  function initRecorder() {
    var mount = document.getElementById("b2-recorder-mount");
    if (!mount) return;
    var mediaRecorder = null;
    var mediaStream = null;
    var chunks = [];
    var audioUrl = null;
    var stopTimer = null;

    function revokeAudio() {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        audioUrl = null;
      }
    }
    function stopTracks() {
      if (mediaStream) {
        mediaStream.getTracks().forEach(function (t) { t.stop(); });
        mediaStream = null;
      }
    }
    function cleanupAll() {
      clearTimeout(stopTimer);
      if (mediaRecorder && mediaRecorder.state === "recording") {
        try { mediaRecorder.stop(); } catch (e) {}
      }
      stopTracks();
      revokeAudio();
    }

    function pickMimeType() {
      if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return "";
      var types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
      for (var i = 0; i < types.length; i++) {
        if (MediaRecorder.isTypeSupported(types[i])) return types[i];
      }
      return "";
    }

    mount.innerHTML =
      '<div class="card b2-card">' +
        '<div class="card-header"><h2><span aria-hidden="true">🎙️</span> 即錄即聽對比錄音器</h2><span class="badge-blue">最多 10 秒</span></div>' +
        '<p class="b2-muted">錄音只存於本機記憶體，關頁或重錄即釋放，絕唔會寫入 localStorage。</p>' +
        '<div class="b2-row" style="margin-top:8px;">' +
          '<button type="button" id="b2-rec-start" class="btn btn-primary">⏺ 開始錄音（10s）</button>' +
          '<button type="button" id="b2-rec-stop" class="btn btn-outline hidden">⏹ 停止</button>' +
        '</div>' +
        '<p id="b2-rec-status" class="b2-muted"></p>' +
        '<audio id="b2-rec-player" class="b2-audio hidden" controls></audio>' +
      '</div>';

    var startBtn = document.getElementById("b2-rec-start");
    var stopBtn = document.getElementById("b2-rec-stop");
    var statusEl = document.getElementById("b2-rec-status");
    var player = document.getElementById("b2-rec-player");

    startBtn.addEventListener("click", async function () {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
        statusEl.textContent = "此瀏覽器不支援即時錄音功能。";
        return;
      }
      revokeAudio();
      player.classList.add("hidden");
      player.removeAttribute("src");
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        var mime = pickMimeType();
        mediaRecorder = mime ? new MediaRecorder(mediaStream, { mimeType: mime }) : new MediaRecorder(mediaStream);
        chunks = [];
        mediaRecorder.ondataavailable = function (ev) {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        mediaRecorder.onstop = function () {
          stopTracks();
          var blob = new Blob(chunks, { type: mime || "audio/webm" });
          audioUrl = URL.createObjectURL(blob);
          player.src = audioUrl;
          player.classList.remove("hidden");
          startBtn.classList.remove("hidden");
          stopBtn.classList.add("hidden");
          statusEl.textContent = "錄音完成，可即時回放對比發音。";
        };
        mediaRecorder.start();
        startBtn.classList.add("hidden");
        stopBtn.classList.remove("hidden");
        statusEl.textContent = "錄音中…（10 秒後自動停止）";
        stopTimer = setTimeout(function () {
          if (mediaRecorder && mediaRecorder.state === "recording") mediaRecorder.stop();
        }, 10000);
      } catch (e) {
        stopTracks();
        statusEl.textContent = "未取得麥克風權限或裝置忙線，請檢查瀏覽器權限。";
      }
    });

    stopBtn.addEventListener("click", function () {
      clearTimeout(stopTimer);
      if (mediaRecorder && mediaRecorder.state === "recording") mediaRecorder.stop();
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) cleanupAll();
    });
    window.addEventListener("pagehide", cleanupAll);
    window.addEventListener("beforeunload", cleanupAll);
  }

  // -------------------------------------------------------
  // F13：首頁「今日溫習」微隊列
  // -------------------------------------------------------
  function renderDailyQueue() {
    var mount = document.getElementById("b2-daily-review-queue");
    if (!mount) return;
    var st = getState();
    var unmasteredNotes = st.reviewNotes.filter(function (r) { return !r.mastered; });
    var phraseItems = [];
    unmasteredNotes.slice(0, 2).forEach(function (r) {
      phraseItems.push({ label: "覆盤：" + (r.type || "文法"), text: r.correct });
    });
    if (phraseItems.length < 2) {
      st.customPhrases.slice(0, 2 - phraseItems.length).forEach(function (p) {
        phraseItems.push({ label: "自訂句型", text: p.en });
      });
    }
    var fallbackDefaults = [
      { label: "生活句型", text: "Could I have a bag, please?" },
      { label: "生活句型", text: "Excuse me, where can I find the milk?" }
    ];
    while (phraseItems.length < 2) phraseItems.push(fallbackDefaults[phraseItems.length]);

    var stats = st.blindQuizStats || {};
    var sortedPairs = MINIMAL_PAIRS.slice().sort(function (x, y) {
      return (Number(stats[y.id]) || 0) - (Number(stats[x.id]) || 0);
    });
    var pairItems = sortedPairs.slice(0, 2);

    mount.innerHTML =
      '<div class="card b2-card" aria-label="今日溫習微隊列">' +
        '<div class="card-header"><h2><span aria-hidden="true">⚡</span> 今日溫習微隊列</h2><span class="badge-blue">點按即聽</span></div>' +
        '<div class="b2-mini-grid">' +
          phraseItems.map(function (it) {
            return '<div class="b2-queue-item"><span class="b2-tag">' + escapeHtml(it.label) + '</span>' +
              '<span style="font-size:0.84rem;font-weight:700;">' + escapeHtml(it.text) + '</span>' +
              '<button type="button" class="btn-mini b2-q-play" data-text="' + escapeHtml(it.text) + '">🔊 聽音</button></div>';
          }).join("") +
          pairItems.map(function (mp) {
            var errs = Number(stats[mp.id]) || 0;
            return '<div class="b2-queue-item"><span class="b2-tag ' + (errs > 0 ? "err" : "warn") + '">' + (errs > 0 ? "易混×" + errs : "音標對比") + '</span>' +
              '<span style="font-size:0.84rem;font-weight:700;">' + escapeHtml(mp.a) + ' / ' + escapeHtml(mp.b) + '</span>' +
              '<button type="button" class="btn-mini b2-q-play" data-text="' + escapeHtml(mp.a + ". " + mp.b) + '">🔊 連讀</button></div>';
          }).join("") +
        '</div>' +
      '</div>';

    mount.querySelectorAll(".b2-q-play").forEach(function (b) {
      b.addEventListener("click", function () { speakEnGB(b.getAttribute("data-text"), 0.85); });
    });
  }

  // -------------------------------------------------------
  // 初始化所有模組
  // -------------------------------------------------------
  document.addEventListener("DOMContentLoaded", function () {
    observeVersionNodes();
    applyUiPrefs();
    updateBackupDot();
    renderHeatmapAndForecast();
    renderDailyQueue();
    initCustomPhrases();
    initGese7Mock();
    initReviewNotes();
    initListeningLogs();
    initBlindQuiz("b2-ipa-quiz-mount", "最小對立組聽音盲測", MINIMAL_PAIRS);
    initBlindQuiz("b2-phonics-quiz-mount", "CVC 單字聽音盲測", CVC_QUIZ_PAIRS);
    initRecorder();

    if (localStorage.getItem(SNAPSHOT_KEY)) {
      var undoBtn = document.getElementById("btn-undo-restore");
      if (undoBtn) undoBtn.classList.remove("hidden");
    }

    var ts = document.getElementById("theme-select");
    if (ts) ts.addEventListener("change", function () {
      var ui = readJson(UI_KEY, {}); ui.theme = ts.value; writeJson(UI_KEY, ui); applyUiPrefs();
    });
    var fs = document.getElementById("font-size-select");
    if (fs) fs.addEventListener("change", function () {
      var ui = readJson(UI_KEY, {}); ui.fontSize = fs.value; writeJson(UI_KEY, ui); applyUiPrefs();
    });

    var openBackup = document.getElementById("btn-open-backup");
    if (openBackup) openBackup.addEventListener("click", function () { refreshHealthCheck(); });

    var expBtn = document.getElementById("btn-export-json");
    var dlBtn = document.getElementById("btn-download-json");
    if (expBtn) expBtn.addEventListener("click", markBackupNow);
    if (dlBtn) dlBtn.addEventListener("click", markBackupNow);

    var impBtn = document.getElementById("btn-import-json");
    var impFile = document.getElementById("backup-file-input");
    if (impBtn) impBtn.addEventListener("click", savePreRestoreSnapshot, true);
    if (impFile) impFile.addEventListener("change", savePreRestoreSnapshot, true);

    var undoBtn = document.getElementById("btn-undo-restore");
    if (undoBtn) undoBtn.addEventListener("click", function () {
      var snap = localStorage.getItem(SNAPSHOT_KEY);
      if (snap && confirm("確定要撤銷上次還原並回復到還原前嘅紀錄嗎？")) {
        localStorage.setItem(STATE_KEY, snap);
        localStorage.removeItem(SNAPSHOT_KEY);
        location.reload();
      }
    });

    var forceUpdateBtn = document.getElementById("btn-force-update");
    if (forceUpdateBtn) forceUpdateBtn.addEventListener("click", async function () {
      if (!("serviceWorker" in navigator)) return;
      try {
        var reg = await navigator.serviceWorker.getRegistration();
        if (reg) await reg.update();
        await refreshHealthCheck();
        showMsg("已完成更新檢查");
      } catch (e) {}
    });
  });
})();
