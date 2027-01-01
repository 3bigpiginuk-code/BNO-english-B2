// 版本：v2027-01-01-b（底稿：v2027-01-01-a）— 每日任務獨立倒數計時器模組（t1–t6 全數啟用，與頂部 5 分鐘熱身操共用 t1 打卡防重複）
// 特色：
// 1. 零入侵架構：不動 app.js / roadmap-data.js / batch2.js / batch3.js / style.css 及既有 JSON 備份結構
// 2. 獨立儲存鍵 bno_b2_task_timers_v1（相容舊版 T2–T6 紀錄），Europe/London 跨日自動重設，保留音效偏好
// 3. 單一活躍計時器（開新自動暫停舊），採用 Date.now() 差值計時，背景切換／鎖屏／重開皆唔甩秒
// 4. 倒數歸零自動播放溫和提示音＋震動，並嚴格防呆自動勾選打卡（已勾選絕唔反取消、跨日絕唔誤勾）
// 5. MutationObserver 監聽 #checklist-container 重繪自動補掛，所有點擊皆 stopPropagation 防誤觸打卡
// 6. 執行中頂部迷你狀態列（in-flow，唔擋底部導航與 toast），切去生活句型 / AI 教練仍睇到倒數
(function () {
  "use strict";

  if (window.__BNO_TASK_TIMERS_ACTIVE__) return;
  window.__BNO_TASK_TIMERS_ACTIVE__ = true;

  var APP_VER = "v2027-01-01-b";
  var TIMER_STORE_KEY = "bno_b2_task_timers_v1";
  var ALLOWED_IDS = ["t1", "t2", "t3", "t4", "t5", "t6"];
  var DEFAULT_MINS = { t1: 10, t2: 5, t3: 5, t4: 15, t5: 15, t6: 10 };
  var FALLBACK_LABELS = {
    t1: "鏡前口型 + 發音跟讀",
    t2: "Super Duolingo",
    t3: "Listen A Minute 盲聽",
    t4: "逐字稿影子跟讀",
    t5: "Gemini Live 造句",
    t6: "睡前覆盤與朗讀"
  };

  var tickInterval = null;
  var observer = null;
  var isMounting = false;
  var audioCtx = null;

  // ------------------------------------------
  // 工具函數：英國日期、時間格式、安全存取與版本同步
  // ------------------------------------------
  function isAllowedId(id) {
    return ALLOWED_IDS.indexOf(id) !== -1;
  }

  function getLondonDateStr() {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/London"
      }).format(new Date());
    } catch (err) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function getTaskMins(id) {
    try {
      if (typeof DAILY_TASKS !== "undefined" && Array.isArray(DAILY_TASKS)) {
        for (var i = 0; i < DAILY_TASKS.length; i++) {
          var t = DAILY_TASKS[i];
          if (t && t.id === id && typeof t.mins === "number" && t.mins > 0) {
            return t.mins;
          }
        }
      }
    } catch (err) {
      // 略過並使用預設值
    }
    return DEFAULT_MINS[id] || 5;
  }

  function getTaskTotalSec(id) {
    return Math.round(getTaskMins(id) * 60);
  }

  function getTaskShortLabel(id) {
    var card = document.querySelector('#checklist-container .task-item[data-id="' + id + '"]');
    if (card) {
      var titleEl = card.querySelector(".task-title");
      if (titleEl && titleEl.textContent) {
        var clean = titleEl.textContent
          .replace(/（\s*\d+\s*分鐘\s*）/g, "")
          .replace(/\(\s*\d+\s*分鐘\s*\)/g, "")
          .trim();
        if (clean) return clean.length > 18 ? clean.slice(0, 18) + "…" : clean;
      }
    }
    return FALLBACK_LABELS[id] || id.toUpperCase();
  }

  function formatMMSS(sec) {
    var safe = Math.max(0, Math.ceil(Number(sec) || 0));
    var m = Math.floor(safe / 60);
    var s = safe % 60;
    return (m < 10 ? "0" + m : String(m)) + ":" + (s < 10 ? "0" + s : String(s));
  }

  function showToastSafe(msg, ms) {
    var toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.remove("hidden");
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(function () {
      toast.classList.add("hidden");
    }, ms || 2800);
  }

  function syncVersionBadges() {
    var ids = ["app-version", "backup-version", "hc-version"];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el && el.textContent !== APP_VER) {
        el.textContent = APP_VER;
      }
    }
  }

  // ------------------------------------------
  // 提示音（Web Audio API 純前端合成，免外載音檔）與震動
  // ------------------------------------------
  function unlockAudioContext() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended" && typeof audioCtx.resume === "function") {
        audioCtx.resume().catch(function () {});
      }
    } catch (err) {
      // 靜默略過
    }
  }

  function playCompletionChime() {
    if (!store.sound) return;
    try {
      if (navigator.vibrate) {
        navigator.vibrate([120, 80, 120]);
      }
    } catch (err) {}

    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended" && typeof audioCtx.resume === "function") {
        audioCtx.resume().catch(function () {});
      }
      var now = audioCtx.currentTime;
      var notes = [
        { freq: 587.33, start: 0.0, dur: 0.22 },  // D5
        { freq: 880.0, start: 0.2, dur: 0.42 }    // A5
      ];
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.001, now + n.start);
        gain.gain.exponentialRampToValueAtTime(0.18, now + n.start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      }
    } catch (err) {
      // 瀏覽器封鎖自動播放或裝置不支援時靜默退回 toast
    }
  }

  // ------------------------------------------
  // 持久化狀態（獨立於學習紀錄備份 JSON）
  // ------------------------------------------
  function createDefaultTimerEntry(id) {
    return {
      remainingSec: getTaskTotalSec(id),
      endAt: null,
      finished: false
    };
  }

  function createDefaultStore(soundPref) {
    var timers = {};
    for (var i = 0; i < ALLOWED_IDS.length; i++) {
      var id = ALLOWED_IDS[i];
      timers[id] = createDefaultTimerEntry(id);
    }
    return {
      version: 1,
      date: getLondonDateStr(),
      sound: typeof soundPref === "boolean" ? soundPref : true,
      activeId: null,
      timers: timers
    };
  }

  function loadStore() {
    var today = getLondonDateStr();
    var fallback = createDefaultStore(true);
    var raw = null;
    try {
      raw = localStorage.getItem(TIMER_STORE_KEY);
    } catch (err) {
      return fallback;
    }
    if (!raw) return fallback;

    try {
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fallback;
      var soundPref = typeof parsed.sound === "boolean" ? parsed.sound : true;
      if (parsed.date !== today) {
        return createDefaultStore(soundPref);
      }

      var clean = createDefaultStore(soundPref);
      if (parsed.timers && typeof parsed.timers === "object" && !Array.isArray(parsed.timers)) {
        for (var i = 0; i < ALLOWED_IDS.length; i++) {
          var id = ALLOWED_IDS[i];
          var total = getTaskTotalSec(id);
          var src = parsed.timers[id];
          if (!src || typeof src !== "object") continue;
          var rem = (typeof src.remainingSec === "number" && isFinite(src.remainingSec) && src.remainingSec >= 0)
            ? Math.min(total, src.remainingSec)
            : total;
          var endAt = (typeof src.endAt === "number" && isFinite(src.endAt) && src.endAt > 0)
            ? src.endAt
            : null;
          var fin = Boolean(src.finished);
          var entry = { remainingSec: rem, endAt: endAt, finished: fin };
          if (endAt !== null && src.allowWhileChecked === true) {
            entry.allowWhileChecked = true;
          }
          clean.timers[id] = entry;
        }
      }

      // 確保單一活躍計時器一致性
      var act = (typeof parsed.activeId === "string" && isAllowedId(parsed.activeId)) ? parsed.activeId : null;
      if (act && clean.timers[act].endAt !== null) {
        clean.activeId = act;
        for (var j = 0; j < ALLOWED_IDS.length; j++) {
          var otherId = ALLOWED_IDS[j];
          if (otherId !== act) {
            clean.timers[otherId].endAt = null;
            delete clean.timers[otherId].allowWhileChecked;
          }
        }
      } else {
        clean.activeId = null;
        for (var k = 0; k < ALLOWED_IDS.length; k++) {
          var tid = ALLOWED_IDS[k];
          clean.timers[tid].endAt = null;
          delete clean.timers[tid].allowWhileChecked;
        }
      }
      return clean;
    } catch (err) {
      return fallback;
    }
  }

  var store = loadStore();

  function saveStore() {
    try {
      localStorage.setItem(TIMER_STORE_KEY, JSON.stringify(store));
      return true;
    } catch (err) {
      return false;
    }
  }

  function ensureStoreDateCurrent() {
    var today = getLondonDateStr();
    if (store.date !== today) {
      stopTickLoop();
      store = createDefaultStore(store.sound);
      saveStore();
      return true;
    }
    return false;
  }

  function getLiveRemainingSec(id) {
    var entry = store.timers[id];
    if (!entry) return getTaskTotalSec(id);
    if (store.activeId === id && entry.endAt !== null) {
      return Math.max(0, Math.ceil((entry.endAt - Date.now()) / 1000));
    }
    return Math.max(0, Math.ceil(entry.remainingSec));
  }

  // ------------------------------------------
  // 樣式注入（全面沿用深淺色 CSS 變數與 >=44px 觸控高度）
  // ------------------------------------------
  function injectStyles() {
    if (document.getElementById("task-timers-style")) return;
    var style = document.createElement("style");
    style.id = "task-timers-style";
    style.textContent = [
      ".task-timer-bar {",
      "  margin-top: 10px;",
      "  padding: 8px 10px 9px;",
      "  border-radius: 10px;",
      "  background: var(--surface-subtle, #f8fafc);",
      "  border: 1px solid var(--border, #e2e8f0);",
      "  cursor: default;",
      "}",
      ".task-item.checked .task-timer-bar {",
      "  background: rgba(4, 120, 87, 0.08);",
      "  border-color: var(--checked-border, #86efac);",
      "}",
      ".task-timer-bar.is-running {",
      "  border-color: var(--primary-light, #3b82f6);",
      "  background: var(--soft-blue, #eff6ff);",
      "}",
      ".tt-progress {",
      "  height: 4px;",
      "  width: 100%;",
      "  border-radius: 999px;",
      "  background: var(--border, #e2e8f0);",
      "  overflow: hidden;",
      "  margin-bottom: 8px;",
      "}",
      ".tt-progress-fill {",
      "  height: 100%;",
      "  width: 0%;",
      "  border-radius: 999px;",
      "  background: var(--primary-light, #3b82f6);",
      "  transition: width 0.25s linear;",
      "}",
      ".task-timer-bar.is-finished .tt-progress-fill {",
      "  background: var(--success, #047857);",
      "}",
      ".tt-row {",
      "  display: flex;",
      "  align-items: center;",
      "  justify-content: space-between;",
      "  gap: 8px;",
      "  flex-wrap: wrap;",
      "}",
      ".tt-clock-wrap {",
      "  display: flex;",
      "  align-items: baseline;",
      "  gap: 6px;",
      "  min-width: 0;",
      "}",
      ".tt-status {",
      "  font-size: 0.75rem;",
      "  font-weight: 600;",
      "  color: var(--muted, #475569);",
      "  white-space: nowrap;",
      "}",
      ".task-timer-bar.is-running .tt-status {",
      "  color: var(--soft-blue-text, #1e40af);",
      "}",
      ".tt-clock {",
      "  font-size: 1.05rem;",
      "  font-weight: 800;",
      "  font-variant-numeric: tabular-nums;",
      "  letter-spacing: 0.02em;",
      "  color: var(--text, #0f172a);",
      "}",
      ".tt-actions {",
      "  display: flex;",
      "  align-items: center;",
      "  gap: 6px;",
      "}",
      ".tt-btn {",
      "  min-height: 44px;",
      "  min-width: 44px;",
      "  padding: 0 12px;",
      "  border-radius: 10px;",
      "  border: 1px solid var(--border-strong, #cbd5e1);",
      "  background: var(--card, #ffffff);",
      "  color: var(--text, #0f172a);",
      "  font-size: 0.85rem;",
      "  font-weight: 700;",
      "  line-height: 1;",
      "  display: inline-flex;",
      "  align-items: center;",
      "  justify-content: center;",
      "  gap: 4px;",
      "  cursor: pointer;",
      "  white-space: nowrap;",
      "}",
      ".tt-btn-primary {",
      "  background: var(--primary-solid, #1e3a8a);",
      "  border-color: transparent;",
      "  color: var(--primary-solid-text, #ffffff);",
      "}",
      ".tt-btn-icon {",
      "  padding: 0 10px;",
      "  font-size: 1rem;",
      "}",
      ".tt-btn:active {",
      "  transform: scale(0.97);",
      "}",
      ".tt-active-banner {",
      "  margin: 0 0 12px;",
      "  padding: 8px 12px;",
      "  border-radius: 12px;",
      "  background: var(--soft-blue, #eff6ff);",
      "  border: 1px solid var(--soft-blue-border, #bfdbfe);",
      "  color: var(--soft-blue-text, #1e40af);",
      "  display: flex;",
      "  align-items: center;",
      "  justify-content: space-between;",
      "  gap: 8px;",
      "  flex-wrap: wrap;",
      "  box-shadow: var(--shadow-card, 0 2px 8px rgba(15, 23, 42, 0.05));",
      "}",
      ".tt-active-banner.hidden {",
      "  display: none !important;",
      "}",
      ".tt-banner-info {",
      "  display: flex;",
      "  align-items: center;",
      "  gap: 8px;",
      "  min-width: 0;",
      "  flex: 1 1 140px;",
      "  font-size: 0.85rem;",
      "  font-weight: 700;",
      "}",
      ".tt-banner-label {",
      "  overflow: hidden;",
      "  text-overflow: ellipsis;",
      "  white-space: nowrap;",
      "}",
      ".tt-banner-clock {",
      "  font-size: 1rem;",
      "  font-weight: 800;",
      "  font-variant-numeric: tabular-nums;",
      "  white-space: nowrap;",
      "}",
      ".tt-banner-actions {",
      "  display: flex;",
      "  align-items: center;",
      "  gap: 6px;",
      "}",
      ".tt-banner-btn {",
      "  min-height: 44px;",
      "  min-width: 44px;",
      "  padding: 0 10px;",
      "  border-radius: 10px;",
      "  border: 1px solid var(--soft-blue-border, #bfdbfe);",
      "  background: var(--card, #ffffff);",
      "  color: var(--text, #0f172a);",
      "  font-size: 0.8rem;",
      "  font-weight: 700;",
      "  display: inline-flex;",
      "  align-items: center;",
      "  justify-content: center;",
      "  cursor: pointer;",
      "  white-space: nowrap;",
      "}",
      "@media (prefers-reduced-motion: reduce) {",
      "  .tt-progress-fill { transition: none; }",
      "  .tt-btn:active { transform: none; }",
      "}"
    ].join("\n");
    document.head.appendChild(style);
  }

  // ------------------------------------------
  // 頂部執行中狀態條（跨分頁可見，停止時自動隱藏）
  // ------------------------------------------
  function ensureActiveBanner() {
    var existing = document.getElementById("task-timer-active-bar");
    if (existing) return existing;

    var mainEl = document.querySelector(".app-main");
    if (!mainEl) return null;

    var banner = document.createElement("div");
    banner.id = "task-timer-active-bar";
    banner.className = "tt-active-banner hidden";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "進行中的任務倒數計時");
    banner.innerHTML =
      '<div class="tt-banner-info">' +
        '<span aria-hidden="true">⏱</span>' +
        '<span class="tt-banner-label" id="tt-banner-label"></span>' +
        '<span class="tt-banner-clock" id="tt-banner-clock">00:00</span>' +
      '</div>' +
      '<div class="tt-banner-actions">' +
        '<button type="button" class="tt-banner-btn" id="tt-banner-pause" aria-label="暫停目前計時">⏸ 暫停</button>' +
        '<button type="button" class="tt-banner-btn" id="tt-banner-sound" aria-label="關閉計時提示音">🔔</button>' +
        '<button type="button" class="tt-banner-btn" id="tt-banner-goto" aria-label="前往計時任務">定位</button>' +
      '</div>';

    var offlineBanner = document.getElementById("offline-banner");
    if (offlineBanner && offlineBanner.parentNode === mainEl) {
      offlineBanner.insertAdjacentElement("afterend", banner);
    } else {
      mainEl.insertBefore(banner, mainEl.firstChild);
    }

    var pauseBtn = document.getElementById("tt-banner-pause");
    if (pauseBtn) {
      pauseBtn.addEventListener("click", function () {
        if (store.activeId) pauseTimer(store.activeId, true);
      });
    }

    var soundBtn = document.getElementById("tt-banner-sound");
    if (soundBtn) {
      soundBtn.addEventListener("click", function () {
        store.sound = !store.sound;
        saveStore();
        updateActiveBanner();
        showToastSafe(store.sound ? "🔔 已開啟計時提示音" : "🔕 已靜音計時提示音", 1800);
      });
    }

    var gotoBtn = document.getElementById("tt-banner-goto");
    if (gotoBtn) {
      gotoBtn.addEventListener("click", function () {
        var targetId = store.activeId;
        if (!targetId) return;
        var dailyNav = document.querySelector('.nav-btn[data-target="tab-daily"]');
        if (dailyNav && !dailyNav.classList.contains("active")) {
          dailyNav.click();
        }
        setTimeout(function () {
          var card = document.querySelector('#checklist-container .task-item[data-id="' + targetId + '"]');
          if (card) {
            var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
          }
        }, 60);
      });
    }

    return banner;
  }

  function updateActiveBanner() {
    var banner = ensureActiveBanner();
    if (!banner) return;
    var actId = store.activeId;
    if (!actId || !store.timers[actId] || store.timers[actId].endAt === null) {
      banner.classList.add("hidden");
      return;
    }

    var labelEl = document.getElementById("tt-banner-label");
    var clockEl = document.getElementById("tt-banner-clock");
    var soundBtn = document.getElementById("tt-banner-sound");
    var rem = getLiveRemainingSec(actId);

    if (labelEl) labelEl.textContent = actId.toUpperCase() + "・" + getTaskShortLabel(actId);
    if (clockEl) clockEl.textContent = formatMMSS(rem);
    if (soundBtn) {
      soundBtn.textContent = store.sound ? "🔔" : "🔕";
      soundBtn.setAttribute("aria-pressed", store.sound ? "true" : "false");
      soundBtn.setAttribute("aria-label", store.sound ? "關閉計時提示音" : "開啟計時提示音");
      soundBtn.title = store.sound ? "提示音已開啟（撳一下靜音）" : "已靜音（撳一下開啟提示音）";
    }
    banner.classList.remove("hidden");
  }

  // ------------------------------------------
  // 卡片內計時列 DOM 掛載與更新
  // ------------------------------------------
  function stopEventBubble(e) {
    e.stopPropagation();
  }

  function createTimerBarElement(id) {
    var bar = document.createElement("div");
    bar.className = "task-timer-bar";
    bar.setAttribute("data-timer-for", id);
    bar.innerHTML =
      '<div class="tt-progress" aria-hidden="true"><div class="tt-progress-fill"></div></div>' +
      '<div class="tt-row">' +
        '<div class="tt-clock-wrap">' +
          '<span class="tt-status"></span>' +
          '<span class="tt-clock" role="timer" aria-live="off">00:00</span>' +
        '</div>' +
        '<div class="tt-actions">' +
          '<button type="button" class="tt-btn tt-btn-primary" data-tt-action="toggle"></button>' +
          '<button type="button" class="tt-btn tt-btn-icon" data-tt-action="reset" aria-label="重設 ' + id + ' 計時">↺</button>' +
        '</div>' +
      '</div>';

    // 防止點擊計時條內任何位置（含空白處）誤觸父層 .task-item 勾選打卡
    bar.addEventListener("click", stopEventBubble);
    bar.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") e.stopPropagation();
    });

    var toggleBtn = bar.querySelector('[data-tt-action="toggle"]');
    var resetBtn = bar.querySelector('[data-tt-action="reset"]');

    if (toggleBtn) {
      toggleBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        toggleTimer(id);
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        resetTimer(id, true);
      });
    }
    return bar;
  }

  function updateSingleBarUI(id) {
    var card = document.querySelector('#checklist-container .task-item[data-id="' + id + '"]');
    if (!card) return;
    var bar = card.querySelector('.task-timer-bar[data-timer-for="' + id + '"]');
    if (!bar) return;

    var entry = store.timers[id];
    var total = getTaskTotalSec(id);
    var rem = getLiveRemainingSec(id);
    var isRunning = store.activeId === id && entry.endAt !== null;
    var isChecked = card.classList.contains("checked");
    var isStarted = rem < total && rem > 0;
    var isFinished = Boolean(entry.finished && rem === 0);

    var pct = total > 0 ? Math.min(100, Math.max(0, ((total - rem) / total) * 100)) : 0;

    bar.classList.toggle("is-running", isRunning);
    bar.classList.toggle("is-finished", isFinished);

    var fillEl = bar.querySelector(".tt-progress-fill");
    var statusEl = bar.querySelector(".tt-status");
    var clockEl = bar.querySelector(".tt-clock");
    var toggleBtn = bar.querySelector('[data-tt-action="toggle"]');
    var resetBtn = bar.querySelector('[data-tt-action="reset"]');

    if (fillEl) fillEl.style.width = pct.toFixed(1) + "%";
    if (clockEl) clockEl.textContent = formatMMSS(rem);

    if (statusEl) {
      if (isRunning) {
        statusEl.textContent = isChecked ? "加練中" : "計時中";
      } else if (isChecked && !isStarted) {
        statusEl.textContent = "已打卡";
      } else if (isFinished) {
        statusEl.textContent = "已完成";
      } else if (isStarted) {
        statusEl.textContent = "已暫停";
      } else {
        statusEl.textContent = "倒數";
      }
    }

    if (toggleBtn) {
      if (isRunning) {
        toggleBtn.textContent = "⏸ 暫停";
        toggleBtn.setAttribute("aria-label", "暫停 " + id + " 計時");
      } else if (isStarted) {
        toggleBtn.textContent = "▶ 繼續";
        toggleBtn.setAttribute("aria-label", "繼續 " + id + " 計時");
      } else if (isFinished || isChecked) {
        toggleBtn.textContent = "▶ 再練";
        toggleBtn.setAttribute("aria-label", "重新計時練習 " + id);
      } else {
        toggleBtn.textContent = "▶ 開始";
        toggleBtn.setAttribute("aria-label", "開始 " + id + " 計時");
      }
    }

    if (resetBtn) {
      var canReset = isRunning || isStarted || isFinished;
      resetBtn.disabled = !canReset;
      resetBtn.style.opacity = canReset ? "1" : "0.45";
    }
  }

  function updateAllBarsUI() {
    for (var i = 0; i < ALLOWED_IDS.length; i++) {
      updateSingleBarUI(ALLOWED_IDS[i]);
    }
    updateActiveBanner();
  }

  function mountTimerBars() {
    if (isMounting) return;
    var container = document.getElementById("checklist-container");
    if (!container) return;

    isMounting = true;
    try {
      if (observer) observer.disconnect();

      // 如某項任務於計時中被人手勾選完成（包括頂部熱身操完成觸發 t1 打卡），自動暫停保留剩餘秒數，避免背景無謂倒數
      if (store.activeId) {
        var activeCard = container.querySelector('.task-item[data-id="' + store.activeId + '"]');
        var actEntry = store.timers[store.activeId];
        if (activeCard && activeCard.classList.contains("checked") && actEntry && actEntry.endAt !== null) {
          if (!actEntry.allowWhileChecked) {
            pauseTimer(store.activeId, false);
          }
        }
      }

      for (var i = 0; i < ALLOWED_IDS.length; i++) {
        var id = ALLOWED_IDS[i];
        var card = container.querySelector('.task-item[data-id="' + id + '"]');
        if (!card) continue;
        if (card.querySelector('.task-timer-bar[data-timer-for="' + id + '"]')) continue;
        var body = card.querySelector(".task-body") || card;
        body.appendChild(createTimerBarElement(id));
      }

      updateAllBarsUI();
    } finally {
      if (observer && container) {
        observer.observe(container, { childList: true });
      }
      isMounting = false;
    }
  }

  // ------------------------------------------
  // 計時控制：啟動 / 暫停 / 重設 / 歸零自動打卡
  // ------------------------------------------
  function stopTickLoop() {
    if (tickInterval !== null) {
      clearInterval(tickInterval);
      tickInterval = null;
    }
  }

  function ensureTickLoop() {
    if (store.activeId && store.timers[store.activeId] && store.timers[store.activeId].endAt !== null) {
      if (tickInterval === null) {
        tickInterval = setInterval(syncFromClock, 500);
      }
    } else {
      stopTickLoop();
    }
  }

  function freezeTimerInternal(id) {
    var entry = store.timers[id];
    if (!entry) return;
    if (store.activeId === id && entry.endAt !== null) {
      entry.remainingSec = Math.max(0, Math.ceil((entry.endAt - Date.now()) / 1000));
    }
    entry.endAt = null;
    delete entry.allowWhileChecked;
    if (store.activeId === id) {
      store.activeId = null;
    }
  }

  function startTimer(id) {
    if (!isAllowedId(id)) return;
    ensureStoreDateCurrent();
    unlockAudioContext();

    var pausedOther = null;
    if (store.activeId && store.activeId !== id) {
      pausedOther = store.activeId;
      freezeTimerInternal(pausedOther);
    }

    var entry = store.timers[id];
    var total = getTaskTotalSec(id);
    if (entry.remainingSec <= 0 || entry.finished) {
      entry.remainingSec = total;
      entry.finished = false;
    }

    var card = document.querySelector('#checklist-container .task-item[data-id="' + id + '"]');
    if (card && card.classList.contains("checked")) {
      entry.allowWhileChecked = true;
    } else {
      delete entry.allowWhileChecked;
    }

    entry.endAt = Date.now() + entry.remainingSec * 1000;
    store.activeId = id;
    saveStore();
    ensureTickLoop();
    updateAllBarsUI();

    if (pausedOther) {
      showToastSafe("⏸ 已自動暫停 " + pausedOther.toUpperCase() + "，改為計時 " + id.toUpperCase(), 2200);
    }
  }

  function pauseTimer(id, notify) {
    if (!isAllowedId(id)) return;
    if (store.activeId !== id) return;
    freezeTimerInternal(id);
    saveStore();
    stopTickLoop();
    updateAllBarsUI();
    if (notify) {
      showToastSafe("⏸ 已暫停 " + id.toUpperCase() + " 計時（剩餘 " + formatMMSS(store.timers[id].remainingSec) + "）", 1800);
    }
  }

  function resetTimer(id, notify) {
    if (!isAllowedId(id)) return;
    ensureStoreDateCurrent();
    if (store.activeId === id) {
      stopTickLoop();
      store.activeId = null;
    }
    store.timers[id] = createDefaultTimerEntry(id);
    saveStore();
    updateAllBarsUI();
    if (notify) {
      showToastSafe("↺ 已重設 " + id.toUpperCase() + " 計時為 " + formatMMSS(getTaskTotalSec(id)), 1600);
    }
  }

  function toggleTimer(id) {
    if (!isAllowedId(id)) return;
    ensureStoreDateCurrent();
    var entry = store.timers[id];
    if (store.activeId === id && entry.endAt !== null) {
      pauseTimer(id, false);
    } else {
      startTimer(id);
    }
  }

  function completeTimer(id) {
    var entry = store.timers[id];
    if (!entry) return;
    stopTickLoop();
    entry.remainingSec = 0;
    entry.endAt = null;
    entry.finished = true;
    delete entry.allowWhileChecked;
    store.activeId = null;
    saveStore();

    playCompletionChime();

    var card = document.querySelector('#checklist-container .task-item[data-id="' + id + '"]');
    var shortLabel = getTaskShortLabel(id);
    var mins = getTaskMins(id);

    if (card && !card.classList.contains("checked")) {
      card.click();
      // 再次查驗 DOM 是否已完成打卡（避免剛巧跨日或儲存空間已滿中止）
      var refreshed = document.querySelector('#checklist-container .task-item[data-id="' + id + '"]');
      if (refreshed && refreshed.classList.contains("checked")) {
        showToastSafe("⏰ " + shortLabel + " 時間到！已自動打卡 +" + mins + " 分鐘", 4200);
      } else {
        showToastSafe("⏰ " + shortLabel + " 時間到！請手動確認打卡狀態", 4200);
      }
    } else {
      showToastSafe("⏰ " + shortLabel + " 練習計時完成（任務已打卡，未重複計時）", 3800);
    }

    updateAllBarsUI();
  }

  function syncFromClock() {
    if (ensureStoreDateCurrent()) {
      updateAllBarsUI();
      return;
    }
    var actId = store.activeId;
    if (!actId) {
      stopTickLoop();
      return;
    }
    var entry = store.timers[actId];
    if (!entry || entry.endAt === null) {
      store.activeId = null;
      saveStore();
      stopTickLoop();
      updateAllBarsUI();
      return;
    }

    var rem = Math.ceil((entry.endAt - Date.now()) / 1000);
    if (rem <= 0) {
      completeTimer(actId);
    } else {
      entry.remainingSec = rem;
      updateSingleBarUI(actId);
      updateActiveBanner();
    }
  }

  // ------------------------------------------
  // 初始化
  // ------------------------------------------
  function initTaskTimers() {
    injectStyles();
    syncVersionBadges();
    ensureActiveBanner();

    var container = document.getElementById("checklist-container");
    if (container && typeof MutationObserver !== "undefined") {
      observer = new MutationObserver(function () {
        mountTimerBars();
      });
      observer.observe(container, { childList: true });
    }

    mountTimerBars();
    syncFromClock();
    ensureTickLoop();

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") {
        syncFromClock();
        mountTimerBars();
      }
    });
    window.addEventListener("pageshow", function () {
      syncFromClock();
      mountTimerBars();
    });
    window.addEventListener("focus", syncFromClock);

    // 同步版本徽章（壓過 batch3.js 內寫死的舊 APP_VER，避免顯示跳返舊版號）
    setTimeout(syncVersionBadges, 320);
    var openBackupBtn = document.getElementById("btn-open-backup");
    if (openBackupBtn) {
      openBackupBtn.addEventListener("click", function () {
        setTimeout(syncVersionBadges, 0);
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initTaskTimers);
  } else {
    initTaskTimers();
  }
})();
