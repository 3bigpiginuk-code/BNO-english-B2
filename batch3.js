// 版本：v2026-12-29-c（底稿：v2026-12-29-b）— Batch 3（F14）獨立零入侵增強模組
// 功能：
// 1. 支援 Android 桌面長按 PWA shortcuts（./index.html?tab=tab-daily / tab-phonics / 其他合法分頁）自動切換分頁並清乾淨網址列參數
// 2. 於 #backup-modal 內注入「📅 每日學習提醒（.ics）」匯出區（RFC 5545 + Europe/London GMT/BST VTIMEZONE + UTF-8 75-byte 安全折行 + CRLF）
// 3. 同步畫面顯示版本號至 v2026-12-29-c（不動既有 app.js / roadmap-data.js / batch2.js 與 localStorage 核心鍵名）
(function () {
  "use strict";

  var APP_VER = "v2026-12-29-c";
  var UI_STATE_KEY = "bno_b2_ui_state_v1";
  var VALID_TABS = {
    "tab-daily": true,
    "tab-phrases": true,
    "tab-phonics": true,
    "tab-ipa": true,
    "tab-ai": true,
    "tab-roadmap": true
  };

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

  function loadUiPrefs() {
    try {
      var raw = localStorage.getItem(UI_STATE_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return (parsed && typeof parsed === "object" && !Array.isArray(parsed)) ? parsed : {};
    } catch (err) {
      return {};
    }
  }

  function saveIcsPrefs(timeStr, minsNum, alarmVal) {
    try {
      var ui = loadUiPrefs();
      ui.icsReminderTime = timeStr;
      ui.icsReminderMins = minsNum;
      ui.icsReminderAlarm = alarmVal;
      localStorage.setItem(UI_STATE_KEY, JSON.stringify(ui));
    } catch (err) {
      // 無痕模式或儲存空間已滿時靜默略過，不阻斷 .ics 下載
    }
  }

  // ------------------------------------------
  // A. Android 桌面長按 PWA shortcuts 路由
  // ------------------------------------------
  function applyShortcutTabFromUrl() {
    var targetTab = "";
    try {
      var params = new URLSearchParams(window.location.search || "");
      var qTab = params.get("tab") || "";
      if (qTab && VALID_TABS[qTab]) {
        targetTab = qTab;
      } else if (window.location.hash) {
        var hTab = window.location.hash.replace(/^#/, "");
        if (VALID_TABS[hTab]) targetTab = hTab;
      }
    } catch (err) {
      return;
    }

    if (!targetTab) return;

    try {
      if (targetTab === "tab-roadmap") {
        var lvlBtn = document.getElementById("current-level-badge");
        if (lvlBtn) lvlBtn.click();
      } else {
        var navBtn = document.querySelector('.nav-btn[data-target="' + targetTab + '"]');
        if (navBtn) {
          navBtn.click();
        }
      }
    } catch (err) {
      // 忽略例外
    }

    // 清除網址列 ?tab=，避免之後手動重整被鎖死於捷徑分頁
    try {
      if (window.history && typeof window.history.replaceState === "function") {
        var cleanUrl = window.location.pathname + (window.location.search ? window.location.search.replace(/([?&])tab=[^&]*(&|$)/, function (_, p1, p2) {
          return p2 === "&" ? p1 : "";
        }).replace(/[?&]$/, "") : "");
        if (window.location.hash && !VALID_TABS[window.location.hash.replace(/^#/, "")]) {
          cleanUrl += window.location.hash;
        }
        window.history.replaceState(null, "", cleanUrl || "./index.html");
      }
    } catch (err) {
      // 忽略舊瀏覽器 history 例外
    }
  }

  // ------------------------------------------
  // B. RFC 5545 .ics 每日學習提醒生成與下載
  // ------------------------------------------
  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function escapeIcsText(str) {
    return String(str == null ? "" : str)
      .replace(/\\/g, "\\\\")
      .replace(/\r\n|\r|\n/g, "\\n")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,");
  }

  // UTF-8 安全折行：RFC 5545 規定單行不超過 75 個八位元組（octets），且不可切斷多位元組中文字元
  function foldIcsLine(line) {
    var maxBytes = 75;
    var encoder = (typeof TextEncoder !== "undefined") ? new TextEncoder() : null;

    function byteLen(s) {
      if (encoder) return encoder.encode(s).length;
      return unescape(encodeURIComponent(s)).length;
    }

    if (byteLen(line) <= maxBytes) return line;

    var parts = [];
    var current = "";
    var currentBytes = 0;

    // 按 Unicode code point 逐字元累加，避免切開 Emoji 或中文字
    var chars = Array.from ? Array.from(line) : line.split("");
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      var chBytes = byteLen(ch);
      var limit = parts.length === 0 ? maxBytes : maxBytes - 1; // 續行前面會有 1 個空白字元
      if (currentBytes + chBytes > limit && current.length > 0) {
        parts.push(current);
        current = ch;
        currentBytes = chBytes;
      } else {
        current += ch;
        currentBytes += chBytes;
      }
    }
    if (current.length > 0) parts.push(current);
    return parts.join("\r\n ");
  }

  function getLondonNowParts() {
    var now = new Date();
    var dateStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(now);
    var timeStr = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    }).format(now);

    var dParts = dateStr.split("-").map(Number);
    var tParts = timeStr.split(":").map(Number);
    return {
      year: dParts[0],
      month: dParts[1],
      day: dParts[2],
      hour: tParts[0] === 24 ? 0 : tParts[0],
      minute: tParts[1]
    };
  }

  function addMinutesToLocalDateTime(y, m, d, hh, mm, addMins) {
    var dt = new Date(Date.UTC(y, m - 1, d, hh, mm + addMins, 0));
    return (
      String(dt.getUTCFullYear()) +
      pad2(dt.getUTCMonth() + 1) +
      pad2(dt.getUTCDate()) +
      "T" +
      pad2(dt.getUTCHours()) +
      pad2(dt.getUTCMinutes()) +
      "00"
    );
  }

  function formatUtcTimestamp(dateObj) {
    return (
      String(dateObj.getUTCFullYear()) +
      pad2(dateObj.getUTCMonth() + 1) +
      pad2(dateObj.getUTCDate()) +
      "T" +
      pad2(dateObj.getUTCHours()) +
      pad2(dateObj.getUTCMinutes()) +
      pad2(dateObj.getUTCSeconds()) +
      "Z"
    );
  }

  function buildIcsContent(timeStr, durationMins, alarmVal) {
    var match = /^(\d{2}):(\d{2})$/.exec(timeStr || "");
    var hh = match ? Number(match[1]) : 20;
    var mm = match ? Number(match[2]) : 0;
    if (hh < 0 || hh > 23) hh = 20;
    if (mm < 0 || mm > 59) mm = 0;

    var dur = (durationMins === 15 || durationMins === 30 || durationMins === 60) ? durationMins : 60;
    var nowLondon = getLondonNowParts();

    // 若今日英國時間已過該提醒時刻，由明日開始提醒（避免剛匯入即彈過期通知）
    var startOffsetDays = (hh < nowLondon.hour || (hh === nowLondon.hour && mm <= nowLondon.minute)) ? 1 : 0;
    var startBase = new Date(Date.UTC(nowLondon.year, nowLondon.month - 1, nowLondon.day + startOffsetDays));
    var sy = startBase.getUTCFullYear();
    var sm = startBase.getUTCMonth() + 1;
    var sd = startBase.getUTCDate();

    var dtStart = addMinutesToLocalDateTime(sy, sm, sd, hh, mm, 0);
    var dtEnd = addMinutesToLocalDateTime(sy, sm, sd, hh, mm, dur);
    var dtStamp = formatUtcTimestamp(new Date());
    var uid = "bno-b2-daily-reminder-" + pad2(hh) + pad2(mm) + "-" + dur + "m@bno-english-local";

    var appUrl = "";
    try {
      if (window.location.protocol === "https:" || window.location.protocol === "http:") {
        appUrl = window.location.origin + window.location.pathname;
      }
    } catch (err) {
      appUrl = "";
    }

    var summary = "BNO 4年英語 B2 每日學習（" + dur + " 分鐘）";
    var descLines = [
      "🎯 今日目標：" + (dur === 15
        ? "15 分鐘保底包（鏡前口型發音 10m ＋ Super Duolingo 5m）"
        : dur === 30
          ? "30 分鐘精簡版（保底 15m ＋ 盲聽與跟讀／句型開口 15m）"
          : "60 分鐘標準流程（晨間 15m ＋ 磨耳朵 20m ＋ 晚間開口與覆盤 25m）"),
      "忙嗰日做 15 分鐘即可點亮今日火焰！",
      "提示：喺日曆編輯或刪除此循環活動即可更改／停止提醒。"
    ];
    if (appUrl) {
      descLines.push("App 入口：" + appUrl);
    }

    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//BNO B2 English//Daily Study Reminder " + APP_VER + "//ZH",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:" + escapeIcsText("BNO 4年英語 B2 每日提醒"),
      "X-WR-TIMEZONE:Europe/London",
      "BEGIN:VTIMEZONE",
      "TZID:Europe/London",
      "BEGIN:DAYLIGHT",
      "TZOFFSETFROM:+0000",
      "TZOFFSETTO:+0100",
      "TZNAME:BST",
      "DTSTART:19700329T010000",
      "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
      "END:DAYLIGHT",
      "BEGIN:STANDARD",
      "TZOFFSETFROM:+0100",
      "TZOFFSETTO:+0000",
      "TZNAME:GMT",
      "DTSTART:19701025T020000",
      "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
      "END:STANDARD",
      "END:VTIMEZONE",
      "BEGIN:VEVENT",
      "UID:" + uid,
      "DTSTAMP:" + dtStamp,
      "DTSTART;TZID=Europe/London:" + dtStart,
      "DTEND;TZID=Europe/London:" + dtEnd,
      "RRULE:FREQ=DAILY",
      "SUMMARY:" + escapeIcsText(summary),
      "DESCRIPTION:" + escapeIcsText(descLines.join("\n")),
      "STATUS:CONFIRMED",
      "TRANSP:TRANSPARENT"
    ];

    if (appUrl) {
      lines.push("URL:" + appUrl);
    }

    if (alarmVal && alarmVal !== "none") {
      lines.push("BEGIN:VALARM");
      lines.push("ACTION:DISPLAY");
      lines.push("TRIGGER:" + alarmVal);
      lines.push("DESCRIPTION:" + escapeIcsText("夠鐘學英式英語啦！今日最少 15 分鐘保底 💪"));
      lines.push("END:VALARM");
    }

    lines.push("END:VEVENT");
    lines.push("END:VCALENDAR");

    var folded = [];
    for (var i = 0; i < lines.length; i++) {
      folded.push(foldIcsLine(lines[i]));
    }
    return folded.join("\r\n") + "\r\n";
  }

  function downloadIcsFile(timeStr, durationMins, alarmVal) {
    var content = buildIcsContent(timeStr, durationMins, alarmVal);
    var safeTag = (timeStr || "20:00").replace(":", "");
    var filename = "bno-b2-daily-reminder-" + safeTag + ".ics";
    saveIcsPrefs(timeStr, durationMins, alarmVal);

    try {
      var blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () {
        try { URL.revokeObjectURL(url); } catch (e) {}
      }, 1500);
      showToastSafe("📅 已匯出 " + filename + "（英國時間 " + timeStr + " 每日重複）", 3800);
    } catch (err) {
      showToastSafe("⚠️ 無法直接下載 .ics 檔案，請改用 Chrome 開啟再試", 4200);
    }
  }

  function mountIcsReminderBox() {
    var modalCard = document.querySelector("#backup-modal .modal-card");
    if (!modalCard) return;
    if (document.getElementById("ics-reminder-box")) return;

    var ui = loadUiPrefs();
    var savedTime = (typeof ui.icsReminderTime === "string" && /^\d{2}:\d{2}$/.test(ui.icsReminderTime)) ? ui.icsReminderTime : "20:00";
    var savedMins = (ui.icsReminderMins === 15 || ui.icsReminderMins === 30 || ui.icsReminderMins === 60) ? ui.icsReminderMins : 60;
    var savedAlarm = (typeof ui.icsReminderAlarm === "string" && ["PT0M", "-PT5M", "-PT10M", "-PT15M", "none"].indexOf(ui.icsReminderAlarm) !== -1) ? ui.icsReminderAlarm : "-PT5M";

    var box = document.createElement("div");
    box.id = "ics-reminder-box";
    box.className = "appearance-box ics-box";
    box.setAttribute("aria-label", "匯出每日學習日曆提醒");

    box.innerHTML =
      '<h3><span aria-hidden="true">📅</span> 每日學習提醒（.ics 日曆）</h3>' +
      '<div class="pref-row">' +
        '<label for="ics-time-input">提醒時間（英國）</label>' +
        '<input type="time" id="ics-time-input" class="pref-select" value="' + savedTime + '">' +
      '</div>' +
      '<div class="pref-row">' +
        '<label for="ics-duration-select">每日時長</label>' +
        '<select id="ics-duration-select" class="pref-select">' +
          '<option value="15"' + (savedMins === 15 ? ' selected' : '') + '>15 分鐘（保底）</option>' +
          '<option value="30"' + (savedMins === 30 ? ' selected' : '') + '>30 分鐘（精簡）</option>' +
          '<option value="60"' + (savedMins === 60 ? ' selected' : '') + '>60 分鐘（標準）</option>' +
        '</select>' +
      '</div>' +
      '<div class="pref-row">' +
        '<label for="ics-alarm-select">提前通知</label>' +
        '<select id="ics-alarm-select" class="pref-select">' +
          '<option value="PT0M"' + (savedAlarm === "PT0M" ? ' selected' : '') + '>準時提醒</option>' +
          '<option value="-PT5M"' + (savedAlarm === "-PT5M" ? ' selected' : '') + '>提前 5 分鐘</option>' +
          '<option value="-PT10M"' + (savedAlarm === "-PT10M" ? ' selected' : '') + '>提前 10 分鐘</option>' +
          '<option value="-PT15M"' + (savedAlarm === "-PT15M" ? ' selected' : '') + '>提前 15 分鐘</option>' +
          '<option value="none"' + (savedAlarm === "none" ? ' selected' : '') + '>不加鬧鐘</option>' +
        '</select>' +
      '</div>' +
      '<button type="button" id="btn-export-ics" class="btn btn-outline" style="width:100%;margin-top:10px;min-height:44px;">📅 匯出每日學習提醒 (.ics)</button>' +
      '<p class="b2-muted" style="margin-top:6px;">純前端生成 RRULE 每日重複檔（已含英國夏令／冬令時區），下載後點開即可加入 Google 日曆或手機日曆，毋須伺服器推播。</p>';

    var footer = modalCard.querySelector(".version-footer");
    if (footer) {
      modalCard.insertBefore(box, footer);
    } else {
      modalCard.appendChild(box);
    }

    var timeInput = document.getElementById("ics-time-input");
    var durSelect = document.getElementById("ics-duration-select");
    var alarmSelect = document.getElementById("ics-alarm-select");
    var exportBtn = document.getElementById("btn-export-ics");

    if (exportBtn) {
      exportBtn.addEventListener("click", function () {
        var t = (timeInput && /^\d{2}:\d{2}$/.test(timeInput.value)) ? timeInput.value : "20:00";
        var d = durSelect ? Number(durSelect.value) : 60;
        var a = alarmSelect ? alarmSelect.value : "-PT5M";
        downloadIcsFile(t, d, a);
      });
    }
  }

  function initBatch3() {
    syncVersionBadges();
    mountIcsReminderBox();
    applyShortcutTabFromUrl();

    var openBackupBtn = document.getElementById("btn-open-backup");
    if (openBackupBtn) {
      openBackupBtn.addEventListener("click", function () {
        syncVersionBadges();
        mountIcsReminderBox();
      });
    }
    setTimeout(syncVersionBadges, 250);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initBatch3);
  } else {
    initBatch3();
  }
})();
