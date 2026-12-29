// 版本：v2026-12-29-d — Batch 4（F15）：Firebase Auth + Firestore 跨裝置自動同步外掛模組
// 原則：零 Build、離線優先、獨立同步元資料鍵（bno_b2_sync_meta_v1）、嚴禁整份 JSON 盲目覆蓋
// 支援欄位：原有 8 核心欄位 + Batch 1/2 選填欄位（lastBackupAt, customPhrases, reviewNotes, listeningLogs, geseTopicNotes, blindQuizStats）

// ==========================================
// 【用戶必填設定區】
// 請從 Firebase Console → 專案設定 → 一般 → 你的應用程式（Web App </>）→ CDN / ES Module 範例抄入
// 嚴禁在此放入任何 Admin SDK 私鑰或服務帳號 JSON
// ==========================================
const FIREBASE_VER = "__FIREBASE_SDK_VERSION__"; // 例：11.x.x（務必照 Firebase Console 顯示填寫，切勿留佔位符）
const firebaseConfig = {
  apiKey: "__YOUR_API_KEY__",
  authDomain: "__YOUR_PROJECT_ID__.firebaseapp.com",
  projectId: "__YOUR_PROJECT_ID__",
  storageBucket: "__YOUR_PROJECT_ID__.firebasestorage.app",
  messagingSenderId: "__YOUR_MESSAGING_SENDER_ID__",
  appId: "__YOUR_APP_ID__"
};

// ==========================================
// 常數與狀態
// ==========================================
const SYNC_META_KEY = "bno_b2_sync_meta_v1";
const UPLOAD_DEBOUNCE_MS = 1200;
const EXTERNAL_WATCH_MS = 3000;
const DOC_SIZE_WARN_BYTES = 900 * 1024; // 接近 Firestore 單文件 1 MiB 上限前提醒
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const CORE_MAP_FIELDS = ["phraseStars", "selectedSlots", "phonicsStars", "gateChecks"];
const ARRAY_EXTRA_FIELDS = ["customPhrases", "reviewNotes", "listeningLogs"];
const SCALAR_OR_OBJ_EXTRA_FIELDS = ["lastBackupAt", "geseTopicNotes", "blindQuizStats"];
const ALL_EXTRA_FIELDS = [...ARRAY_EXTRA_FIELDS, ...SCALAR_OR_OBJ_EXTRA_FIELDS];
const DAILY_TASK_MINS = { t1: 10, t2: 5, t3: 5, t4: 15, t5: 15, t6: 10 };

let fb = null; // { auth, db, authMod, fsMod }
let currentUser = null;
let unsubscribeSnap = null;
let uploadTimer = null;
let externalWatchTimer = null;
let externalCheckTimer = null;
let pendingUpload = false;
let isSyncingNow = false;
let lastObservedRawJson = "";
let lastObservedState = null;
let lastUploadedSig = "";
let initPromise = null;
let syncStateCode = "init"; // init | unconfigured | signed_out | syncing | synced | offline_pending | error | permission_denied

// ==========================================
// 通用工具（防原型污染、深拷貝、時區）
// ==========================================
function isPlainObject(val) {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function sanitizeValue(val) {
  if (Array.isArray(val)) return val.map(sanitizeValue);
  if (isPlainObject(val)) {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (UNSAFE_KEYS.has(k) || typeof v === "function" || v === undefined) continue;
      out[k] = sanitizeValue(v);
    }
    return out;
  }
  return val;
}

function safeClone(val) {
  if (val === undefined) return undefined;
  try {
    return sanitizeValue(JSON.parse(JSON.stringify(val)));
  } catch {
    return null;
  }
}

function stableStringify(val) {
  if (Array.isArray(val)) {
    return "[" + val.map(stableStringify).join(",") + "]";
  }
  if (isPlainObject(val)) {
    const keys = Object.keys(val).filter((k) => !UNSAFE_KEYS.has(k) && val[k] !== undefined).sort();
    return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(val[k])).join(",") + "}";
  }
  return JSON.stringify(val);
}

function estimateBytes(obj) {
  const s = JSON.stringify(obj);
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(s).length;
  }
  return unescape(encodeURIComponent(s)).length;
}

function getBridge() {
  return (typeof window !== "undefined" && window.BNOAppBridge) ? window.BNOAppBridge : null;
}

function getAppStorageKey() {
  const bridge = getBridge();
  return (bridge && bridge.storageKey) ? bridge.storageKey : "bno_b2_english_state_v1";
}

function toast(msg, ms = 2800) {
  const bridge = getBridge();
  if (bridge && typeof bridge.showToast === "function") {
    bridge.showToast(msg, ms);
    return;
  }
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add("hidden"), ms);
}

function getTodayStrLondon() {
  const bridge = getBridge();
  if (bridge && typeof bridge.getTodayStr === "function") return bridge.getTodayStr();
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
}

function addDaysToDateKey(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

function getRecordMinsLocal(rec) {
  const bridge = getBridge();
  if (bridge && typeof bridge.getRecordMins === "function") return bridge.getRecordMins(rec);
  if (!isPlainObject(rec)) return 0;
  const tasks = Array.isArray(rec.tasks) ? rec.tasks : [];
  const tMins = tasks.reduce((sum, id) => sum + (DAILY_TASK_MINS[id] || 0), 0);
  const bonus = (typeof rec.bonusMins === "number" && Number.isFinite(rec.bonusMins) && rec.bonusMins > 0) ? rec.bonusMins : 0;
  return tMins + bonus;
}

function recalcStatsFromDailyLog(dailyLog, fallbackState = null) {
  const log = isPlainObject(dailyLog) ? dailyLog : {};
  const keys = Object.keys(log).filter((k) => DATE_KEY_RE.test(k)).sort();
  if (keys.length === 0 && fallbackState) {
    return {
      totalMins: (typeof fallbackState.totalMins === "number" && Number.isFinite(fallbackState.totalMins) && fallbackState.totalMins >= 0) ? fallbackState.totalMins : 0,
      streak: (typeof fallbackState.streak === "number" && Number.isInteger(fallbackState.streak) && fallbackState.streak >= 0) ? fallbackState.streak : 0,
      lastLitDate: (typeof fallbackState.lastLitDate === "string" && (fallbackState.lastLitDate === "" || DATE_KEY_RE.test(fallbackState.lastLitDate))) ? fallbackState.lastLitDate : ""
    };
  }

  let totalMins = 0;
  const litSet = new Set();
  let lastLitDate = "";

  for (const dk of keys) {
    const mins = getRecordMinsLocal(log[dk]);
    totalMins += mins;
    if (mins >= 15) {
      litSet.add(dk);
      if (dk > lastLitDate) lastLitDate = dk;
    }
  }

  const today = getTodayStrLondon();
  const yesterday = addDaysToDateKey(today, -1);
  let streak = 0;
  if (litSet.has(today)) {
    let cursor = today;
    while (litSet.has(cursor)) {
      streak++;
      cursor = addDaysToDateKey(cursor, -1);
    }
  } else if (litSet.has(yesterday)) {
    let cursor = yesterday;
    while (litSet.has(cursor)) {
      streak++;
      cursor = addDaysToDateKey(cursor, -1);
    }
  }

  return { totalMins, streak, lastLitDate };
}

function formatClockHHMM(ts) {
  if (!ts || !Number.isFinite(ts)) return "";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(new Date(ts));
  } catch {
    return "";
  }
}

// ==========================================
// 設定檢查與 UI 狀態顯示
// ==========================================
function isConfigReady() {
  if (typeof FIREBASE_VER !== "string" || !/^\d+\.\d+\.\d+$/.test(FIREBASE_VER.trim())) return false;
  if (!isPlainObject(firebaseConfig)) return false;
  const required = ["apiKey", "authDomain", "projectId", "appId"];
  for (const key of required) {
    const val = String(firebaseConfig[key] || "").trim();
    if (!val || val.includes("__") || val.toUpperCase().includes("YOUR_")) return false;
  }
  return true;
}

function updateSyncUI(message, code = syncStateCode) {
  syncStateCode = code;
  const statusEl = document.getElementById("sync-status-text");
  const hcEl = document.getElementById("hc-sync-status");
  const signInBtn = document.getElementById("btn-sync-signin");
  const syncNowBtn = document.getElementById("btn-sync-now");
  const signOutBtn = document.getElementById("btn-sync-signout");

  if (statusEl && message) statusEl.textContent = message;

  const isSignedIn = Boolean(currentUser);
  if (signInBtn) signInBtn.classList.toggle("hidden", isSignedIn);
  if (syncNowBtn) syncNowBtn.classList.toggle("hidden", !isSignedIn);
  if (signOutBtn) signOutBtn.classList.toggle("hidden", !isSignedIn);

  if (hcEl) {
    const meta = loadSyncMeta();
    const hhmm = formatClockHHMM(meta.lastSyncedAt);
    const labelMap = {
      unconfigured: "未設定（純本機）",
      signed_out: "未登入（純本機）",
      syncing: "同步中…",
      synced: hhmm ? `已同步 ${hhmm}` : "已同步",
      offline_pending: "離線待傳",
      permission_denied: "權限被拒",
      error: "同步異常（已存本機）",
      init: "檢查中…"
    };
    hcEl.textContent = labelMap[code] || "純本機";
  }
}

// ==========================================
// 同步元資料管理（獨立鍵 bno_b2_sync_meta_v1）
// ==========================================
function createDefaultMeta() {
  return {
    taskUpdatedAt: {},
    dayBonusUpdatedAt: {},
    fieldUpdatedAt: {
      phraseStars: {},
      selectedSlots: {},
      phonicsStars: {},
      gateChecks: {},
      lastBackupAt: 0,
      customPhrases: 0,
      reviewNotes: 0,
      listeningLogs: 0,
      geseTopicNotes: 0,
      blindQuizStats: 0
    },
    itemMeta: {
      customPhrases: {},
      reviewNotes: {},
      listeningLogs: {}
    },
    lastSyncedAt: 0
  };
}

function normalizeMeta(raw) {
  const base = createDefaultMeta();
  if (!isPlainObject(raw)) return base;

  if (isPlainObject(raw.taskUpdatedAt)) {
    for (const [dk, map] of Object.entries(raw.taskUpdatedAt)) {
      if (UNSAFE_KEYS.has(dk) || !DATE_KEY_RE.test(dk) || !isPlainObject(map)) continue;
      base.taskUpdatedAt[dk] = {};
      for (const [tid, ts] of Object.entries(map)) {
        if (UNSAFE_KEYS.has(tid)) continue;
        if (typeof ts === "number" && Number.isFinite(ts) && ts > 0) base.taskUpdatedAt[dk][tid] = ts;
      }
    }
  }

  if (isPlainObject(raw.dayBonusUpdatedAt)) {
    for (const [dk, ts] of Object.entries(raw.dayBonusUpdatedAt)) {
      if (UNSAFE_KEYS.has(dk) || !DATE_KEY_RE.test(dk)) continue;
      if (typeof ts === "number" && Number.isFinite(ts) && ts > 0) base.dayBonusUpdatedAt[dk] = ts;
    }
  }

  if (isPlainObject(raw.fieldUpdatedAt)) {
    for (const f of CORE_MAP_FIELDS) {
      const m = raw.fieldUpdatedAt[f];
      if (!isPlainObject(m)) continue;
      for (const [k, ts] of Object.entries(m)) {
        if (UNSAFE_KEYS.has(k)) continue;
        if (typeof ts === "number" && Number.isFinite(ts) && ts > 0) base.fieldUpdatedAt[f][k] = ts;
      }
    }
    for (const f of ALL_EXTRA_FIELDS) {
      const ts = raw.fieldUpdatedAt[f];
      if (typeof ts === "number" && Number.isFinite(ts) && ts > 0) base.fieldUpdatedAt[f] = ts;
    }
  }

  if (isPlainObject(raw.itemMeta)) {
    for (const f of ARRAY_EXTRA_FIELDS) {
      const m = raw.itemMeta[f];
      if (!isPlainObject(m)) continue;
      for (const [id, entry] of Object.entries(m)) {
        if (UNSAFE_KEYS.has(id) || !isPlainObject(entry)) continue;
        if (typeof entry.at === "number" && Number.isFinite(entry.at) && entry.at > 0) {
          base.itemMeta[f][id] = { at: entry.at, del: Boolean(entry.del) };
        }
      }
    }
  }

  if (typeof raw.lastSyncedAt === "number" && Number.isFinite(raw.lastSyncedAt) && raw.lastSyncedAt > 0) {
    base.lastSyncedAt = raw.lastSyncedAt;
  }

  return base;
}

function loadSyncMeta() {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (!raw) return createDefaultMeta();
    return normalizeMeta(JSON.parse(raw));
  } catch {
    return createDefaultMeta();
  }
}

function saveSyncMeta(meta) {
  try {
    localStorage.setItem(SYNC_META_KEY, JSON.stringify(meta));
    return true;
  } catch {
    return false;
  }
}

function hasAnyTimestamp(meta) {
  if (Object.keys(meta.taskUpdatedAt).length > 0) return true;
  if (Object.keys(meta.dayBonusUpdatedAt).length > 0) return true;
  for (const f of CORE_MAP_FIELDS) {
    if (Object.keys(meta.fieldUpdatedAt[f] || {}).length > 0) return true;
  }
  for (const f of ALL_EXTRA_FIELDS) {
    if ((meta.fieldUpdatedAt[f] || 0) > 0) return true;
  }
  for (const f of ARRAY_EXTRA_FIELDS) {
    if (Object.keys(meta.itemMeta[f] || {}).length > 0) return true;
  }
  return false;
}

function arrayHasStableIds(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return true;
  return arr.every((item) => isPlainObject(item) && typeof item.id === "string" && item.id.trim().length > 0 && !UNSAFE_KEYS.has(item.id));
}

function seedMetaFromState(st, meta, now) {
  const log = isPlainObject(st.dailyLog) ? st.dailyLog : {};
  for (const [dk, rec] of Object.entries(log)) {
    if (!DATE_KEY_RE.test(dk) || !isPlainObject(rec)) continue;
    const tasks = Array.isArray(rec.tasks) ? rec.tasks : [];
    if (tasks.length > 0) {
      if (!meta.taskUpdatedAt[dk]) meta.taskUpdatedAt[dk] = {};
      for (const tid of tasks) {
        if (!meta.taskUpdatedAt[dk][tid]) meta.taskUpdatedAt[dk][tid] = now;
      }
    }
    if ((rec.bonusMins || 0) > 0 && !meta.dayBonusUpdatedAt[dk]) {
      meta.dayBonusUpdatedAt[dk] = now;
    }
  }

  for (const f of CORE_MAP_FIELDS) {
    const obj = isPlainObject(st[f]) ? st[f] : {};
    for (const k of Object.keys(obj)) {
      if (UNSAFE_KEYS.has(k)) continue;
      if (!meta.fieldUpdatedAt[f][k]) meta.fieldUpdatedAt[f][k] = now;
    }
  }

  for (const f of ALL_EXTRA_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(st, f) && st[f] !== undefined) {
      const val = st[f];
      const nonEmpty = Array.isArray(val) ? val.length > 0 : isPlainObject(val) ? Object.keys(val).length > 0 : Boolean(val);
      if (nonEmpty && !meta.fieldUpdatedAt[f]) meta.fieldUpdatedAt[f] = now;
      if (ARRAY_EXTRA_FIELDS.includes(f) && Array.isArray(val) && arrayHasStableIds(val)) {
        for (const item of val) {
          if (!meta.itemMeta[f][item.id]) meta.itemMeta[f][item.id] = { at: now, del: false };
        }
      }
    }
  }
  return meta;
}

// ==========================================
// 差異偵測：紀錄逐項時間戳
// ==========================================
function diffAndUpdateMeta(prevState, nextState, meta, now) {
  let changed = false;
  const prevLog = isPlainObject(prevState && prevState.dailyLog) ? prevState.dailyLog : {};
  const nextLog = isPlainObject(nextState && nextState.dailyLog) ? nextState.dailyLog : {};
  const allDates = new Set([...Object.keys(prevLog), ...Object.keys(nextLog)]);

  for (const dk of allDates) {
    if (!DATE_KEY_RE.test(dk)) continue;
    const pRec = isPlainObject(prevLog[dk]) ? prevLog[dk] : { tasks: [], bonusMins: 0 };
    const nRec = isPlainObject(nextLog[dk]) ? nextLog[dk] : { tasks: [], bonusMins: 0 };
    const pTasks = new Set(Array.isArray(pRec.tasks) ? pRec.tasks : []);
    const nTasks = new Set(Array.isArray(nRec.tasks) ? nRec.tasks : []);
    const allTasks = new Set([...pTasks, ...nTasks]);

    for (const tid of allTasks) {
      if (UNSAFE_KEYS.has(tid)) continue;
      if (pTasks.has(tid) !== nTasks.has(tid)) {
        if (!meta.taskUpdatedAt[dk]) meta.taskUpdatedAt[dk] = {};
        meta.taskUpdatedAt[dk][tid] = now;
        changed = true;
      }
    }

    const pBonus = (typeof pRec.bonusMins === "number" && Number.isFinite(pRec.bonusMins)) ? pRec.bonusMins : 0;
    const nBonus = (typeof nRec.bonusMins === "number" && Number.isFinite(nRec.bonusMins)) ? nRec.bonusMins : 0;
    if (pBonus !== nBonus) {
      meta.dayBonusUpdatedAt[dk] = now;
      changed = true;
    }
  }

  for (const f of CORE_MAP_FIELDS) {
    const pObj = isPlainObject(prevState && prevState[f]) ? prevState[f] : {};
    const nObj = isPlainObject(nextState && nextState[f]) ? nextState[f] : {};
    const keys = new Set([...Object.keys(pObj), ...Object.keys(nObj)]);
    for (const k of keys) {
      if (UNSAFE_KEYS.has(k)) continue;
      if (stableStringify(pObj[k]) !== stableStringify(nObj[k])) {
        meta.fieldUpdatedAt[f][k] = now;
        changed = true;
      }
    }
  }

  for (const f of ARRAY_EXTRA_FIELDS) {
    const hasP = prevState && Object.prototype.hasOwnProperty.call(prevState, f) && prevState[f] !== undefined;
    const hasN = nextState && Object.prototype.hasOwnProperty.call(nextState, f) && nextState[f] !== undefined;
    if (!hasP && !hasN) continue;
    const pArr = Array.isArray(hasP ? prevState[f] : null) ? prevState[f] : [];
    const nArr = Array.isArray(hasN ? nextState[f] : null) ? nextState[f] : [];
    if (stableStringify(pArr) === stableStringify(nArr)) continue;

    meta.fieldUpdatedAt[f] = now;
    changed = true;

    if (arrayHasStableIds(pArr) && arrayHasStableIds(nArr)) {
      const pMap = new Map(pArr.map((it) => [it.id, it]));
      const nMap = new Map(nArr.map((it) => [it.id, it]));
      const allIds = new Set([...pMap.keys(), ...nMap.keys()]);
      for (const id of allIds) {
        const hadP = pMap.has(id);
        const hadN = nMap.has(id);
        if (hadP && !hadN) {
          meta.itemMeta[f][id] = { at: now, del: true };
        } else if (!hadP && hadN) {
          meta.itemMeta[f][id] = { at: now, del: false };
        } else if (stableStringify(pMap.get(id)) !== stableStringify(nMap.get(id))) {
          meta.itemMeta[f][id] = { at: now, del: false };
        }
      }
    }
  }

  for (const f of SCALAR_OR_OBJ_EXTRA_FIELDS) {
    const hasP = prevState && Object.prototype.hasOwnProperty.call(prevState, f);
    const hasN = nextState && Object.prototype.hasOwnProperty.call(nextState, f);
    if (!hasP && !hasN) continue;
    const pVal = hasP ? prevState[f] : undefined;
    const nVal = hasN ? nextState[f] : undefined;
    if (stableStringify(pVal) !== stableStringify(nVal)) {
      meta.fieldUpdatedAt[f] = now;
      changed = true;
    }
  }

  return changed;
}

// ==========================================
// 逐項合併引擎（嚴禁整份 JSON 覆蓋）
// ==========================================
function mergeNumericDeep(a, b) {
  if (typeof a === "number" && typeof b === "number" && Number.isFinite(a) && Number.isFinite(b)) {
    return Math.max(a, b);
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const out = {};
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      if (UNSAFE_KEYS.has(k)) continue;
      if (Object.prototype.hasOwnProperty.call(a, k) && Object.prototype.hasOwnProperty.call(b, k)) {
        out[k] = mergeNumericDeep(a[k], b[k]);
      } else if (Object.prototype.hasOwnProperty.call(a, k)) {
        out[k] = safeClone(a[k]);
      } else {
        out[k] = safeClone(b[k]);
      }
    }
    return out;
  }
  return safeClone(b !== undefined ? b : a);
}

function mergeArrayField(field, lArr, rArr, lMeta, rMeta, outMeta) {
  const localList = Array.isArray(lArr) ? lArr : [];
  const remoteList = Array.isArray(rArr) ? rArr : [];

  if (arrayHasStableIds(localList) && arrayHasStableIds(remoteList)) {
    const lMap = new Map(localList.map((it) => [it.id, it]));
    const rMap = new Map(remoteList.map((it) => [it.id, it]));
    const lIm = (lMeta.itemMeta && lMeta.itemMeta[field]) || {};
    const rIm = (rMeta.itemMeta && rMeta.itemMeta[field]) || {};
    const allIds = new Set([...lMap.keys(), ...rMap.keys(), ...Object.keys(lIm), ...Object.keys(rIm)]);
    const mergedList = [];
    const mergedIm = {};

    for (const id of allIds) {
      if (UNSAFE_KEYS.has(id)) continue;
      const inL = lMap.has(id);
      const inR = rMap.has(id);
      const lm = lIm[id] || { at: inL ? (lMeta.fieldUpdatedAt[field] || 0) : 0, del: false };
      const rm = rIm[id] || { at: inR ? (rMeta.fieldUpdatedAt[field] || 0) : 0, del: false };

      if (lm.at > rm.at) {
        mergedIm[id] = { at: lm.at, del: Boolean(lm.del || !inL) };
        if (inL && !lm.del) mergedList.push(safeClone(lMap.get(id)));
      } else if (rm.at > lm.at) {
        mergedIm[id] = { at: rm.at, del: Boolean(rm.del || !inR) };
        if (inR && !rm.del) mergedList.push(safeClone(rMap.get(id)));
      } else {
        // 時間戳相同：優先保留存在項目（聯集不漏資料）
        const ts = Math.max(lm.at || 0, rm.at || 0);
        if (inL && !lm.del) {
          mergedList.push(safeClone(lMap.get(id)));
          if (ts > 0) mergedIm[id] = { at: ts, del: false };
        } else if (inR && !rm.del) {
          mergedList.push(safeClone(rMap.get(id)));
          if (ts > 0) mergedIm[id] = { at: ts, del: false };
        } else if (ts > 0) {
          mergedIm[id] = { at: ts, del: true };
        }
      }
    }

    outMeta.itemMeta[field] = mergedIm;
    outMeta.fieldUpdatedAt[field] = Math.max(lMeta.fieldUpdatedAt[field] || 0, rMeta.fieldUpdatedAt[field] || 0);
    return mergedList;
  }

  // Fallback：若項目無穩定 id，按欄位時間戳 LWW，相同時間保留非空一方
  const lt = lMeta.fieldUpdatedAt[field] || 0;
  const rt = rMeta.fieldUpdatedAt[field] || 0;
  outMeta.fieldUpdatedAt[field] = Math.max(lt, rt);
  if (lt > rt) return safeClone(localList);
  if (rt > lt) return safeClone(remoteList);
  if (remoteList.length > localList.length) return safeClone(remoteList);
  return safeClone(localList);
}

function mergeProgress(localState, localMetaRaw, remoteState, remoteMetaRaw) {
  const lState = isPlainObject(localState) ? localState : {};
  const rState = isPlainObject(remoteState) ? remoteState : {};
  const lMeta = normalizeMeta(localMetaRaw);
  const rMeta = normalizeMeta(remoteMetaRaw);
  const outMeta = createDefaultMeta();

  const merged = {
    totalMins: 0,
    streak: 0,
    lastLitDate: "",
    dailyLog: {},
    phraseStars: {},
    selectedSlots: {},
    phonicsStars: {},
    gateChecks: {}
  };

  // 1. 合併 dailyLog（逐日逐任務 LWW + 相同時間戳聯集 / bonusMins 取大）
  const lLog = isPlainObject(lState.dailyLog) ? lState.dailyLog : {};
  const rLog = isPlainObject(rState.dailyLog) ? rState.dailyLog : {};
  const allDates = new Set([
    ...Object.keys(lLog),
    ...Object.keys(rLog),
    ...Object.keys(lMeta.taskUpdatedAt),
    ...Object.keys(rMeta.taskUpdatedAt),
    ...Object.keys(lMeta.dayBonusUpdatedAt),
    ...Object.keys(rMeta.dayBonusUpdatedAt)
  ]);

  for (const dk of allDates) {
    if (!DATE_KEY_RE.test(dk)) continue;
    const lRec = isPlainObject(lLog[dk]) ? lLog[dk] : { tasks: [], bonusMins: 0 };
    const rRec = isPlainObject(rLog[dk]) ? rLog[dk] : { tasks: [], bonusMins: 0 };
    const lTasks = new Set(Array.isArray(lRec.tasks) ? lRec.tasks : []);
    const rTasks = new Set(Array.isArray(rRec.tasks) ? rRec.tasks : []);
    const lTm = lMeta.taskUpdatedAt[dk] || {};
    const rTm = rMeta.taskUpdatedAt[dk] || {};
    const allTasks = new Set([...lTasks, ...rTasks, ...Object.keys(lTm), ...Object.keys(rTm)]);

    const finalTasks = [];
    const finalTm = {};

    for (const tid of allTasks) {
      if (UNSAFE_KEYS.has(tid)) continue;
      const lt = lTm[tid] || 0;
      const rt = rTm[tid] || 0;
      let keep = false;
      if (lt > rt) {
        keep = lTasks.has(tid);
        if (lt > 0) finalTm[tid] = lt;
      } else if (rt > lt) {
        keep = rTasks.has(tid);
        if (rt > 0) finalTm[tid] = rt;
      } else {
        keep = lTasks.has(tid) || rTasks.has(tid);
        if (lt > 0 || rt > 0) finalTm[tid] = Math.max(lt, rt);
      }
      if (keep) finalTasks.push(tid);
    }

    if (Object.keys(finalTm).length > 0) outMeta.taskUpdatedAt[dk] = finalTm;

    const lb = (typeof lRec.bonusMins === "number" && Number.isFinite(lRec.bonusMins) && lRec.bonusMins >= 0) ? lRec.bonusMins : 0;
    const rb = (typeof rRec.bonusMins === "number" && Number.isFinite(rRec.bonusMins) && rRec.bonusMins >= 0) ? rRec.bonusMins : 0;
    const lbt = lMeta.dayBonusUpdatedAt[dk] || 0;
    const rbt = rMeta.dayBonusUpdatedAt[dk] || 0;
    let finalBonus = 0;
    if (lbt > rbt) {
      finalBonus = lb;
      if (lbt > 0) outMeta.dayBonusUpdatedAt[dk] = lbt;
    } else if (rbt > lbt) {
      finalBonus = rb;
      if (rbt > 0) outMeta.dayBonusUpdatedAt[dk] = rbt;
    } else {
      finalBonus = Math.max(lb, rb);
      if (lbt > 0 || rbt > 0) outMeta.dayBonusUpdatedAt[dk] = Math.max(lbt, rbt);
    }

    if (finalTasks.length > 0 || finalBonus > 0 || Object.prototype.hasOwnProperty.call(lLog, dk) || Object.prototype.hasOwnProperty.call(rLog, dk)) {
      merged.dailyLog[dk] = { tasks: finalTasks.sort(), bonusMins: finalBonus };
    }
  }

  // 2. 合併 phraseStars / selectedSlots / phonicsStars / gateChecks
  for (const f of CORE_MAP_FIELDS) {
    const lObj = isPlainObject(lState[f]) ? lState[f] : {};
    const rObj = isPlainObject(rState[f]) ? rState[f] : {};
    const lFm = lMeta.fieldUpdatedAt[f] || {};
    const rFm = rMeta.fieldUpdatedAt[f] || {};
    const keys = new Set([...Object.keys(lObj), ...Object.keys(rObj), ...Object.keys(lFm), ...Object.keys(rFm)]);

    for (const k of keys) {
      if (UNSAFE_KEYS.has(k)) continue;
      const inL = Object.prototype.hasOwnProperty.call(lObj, k);
      const inR = Object.prototype.hasOwnProperty.call(rObj, k);
      const lt = lFm[k] || 0;
      const rt = rFm[k] || 0;

      if (lt > rt) {
        if (inL) merged[f][k] = safeClone(lObj[k]);
        if (lt > 0) outMeta.fieldUpdatedAt[f][k] = lt;
      } else if (rt > lt) {
        if (inR) merged[f][k] = safeClone(rObj[k]);
        if (rt > 0) outMeta.fieldUpdatedAt[f][k] = rt;
      } else {
        const ts = Math.max(lt, rt);
        if (ts > 0) outMeta.fieldUpdatedAt[f][k] = ts;
        if (f === "selectedSlots") {
          const lv = inL && typeof lObj[k] === "string" ? lObj[k] : "";
          const rv = inR && typeof rObj[k] === "string" ? rObj[k] : "";
          if (lv || rv) merged[f][k] = lv || rv;
        } else if (inL || inR) {
          const lv = inL && typeof lObj[k] === "number" ? lObj[k] : 0;
          const rv = inR && typeof rObj[k] === "number" ? rObj[k] : 0;
          merged[f][k] = Math.max(lv, rv);
        }
      }
    }
  }

  // 3. 合併 Batch 1/2 選填陣列欄位（customPhrases / reviewNotes / listeningLogs）
  for (const f of ARRAY_EXTRA_FIELDS) {
    const hasL = Object.prototype.hasOwnProperty.call(lState, f) && lState[f] !== undefined;
    const hasR = Object.prototype.hasOwnProperty.call(rState, f) && rState[f] !== undefined;
    if (!hasL && !hasR) continue;
    merged[f] = mergeArrayField(f, lState[f], rState[f], lMeta, rMeta, outMeta);
  }

  // 4. 合併 lastBackupAt（取較新 ISO 時間戳）
  if (Object.prototype.hasOwnProperty.call(lState, "lastBackupAt") || Object.prototype.hasOwnProperty.call(rState, "lastBackupAt")) {
    const lv = typeof lState.lastBackupAt === "string" ? lState.lastBackupAt : "";
    const rv = typeof rState.lastBackupAt === "string" ? rState.lastBackupAt : "";
    const lMs = lv ? (Date.parse(lv) || 0) : 0;
    const rMs = rv ? (Date.parse(rv) || 0) : 0;
    if (lMs >= rMs && lv) merged.lastBackupAt = lv;
    else if (rv) merged.lastBackupAt = rv;
    else merged.lastBackupAt = null;
    outMeta.fieldUpdatedAt.lastBackupAt = Math.max(lMeta.fieldUpdatedAt.lastBackupAt || 0, rMeta.fieldUpdatedAt.lastBackupAt || 0);
  }

  // 5. 合併 geseTopicNotes 與 blindQuizStats
  for (const f of ["geseTopicNotes", "blindQuizStats"]) {
    const hasL = Object.prototype.hasOwnProperty.call(lState, f) && lState[f] !== undefined;
    const hasR = Object.prototype.hasOwnProperty.call(rState, f) && rState[f] !== undefined;
    if (!hasL && !hasR) continue;
    const lt = lMeta.fieldUpdatedAt[f] || 0;
    const rt = rMeta.fieldUpdatedAt[f] || 0;
    outMeta.fieldUpdatedAt[f] = Math.max(lt, rt);

    if (lt > rt && hasL) {
      merged[f] = safeClone(lState[f]);
    } else if (rt > lt && hasR) {
      merged[f] = safeClone(rState[f]);
    } else if (hasL && hasR) {
      if (f === "blindQuizStats" && isPlainObject(lState[f]) && isPlainObject(rState[f])) {
        merged[f] = mergeNumericDeep(lState[f], rState[f]);
      } else if (f === "geseTopicNotes" && isPlainObject(lState[f]) && isPlainObject(rState[f])) {
        const out = safeClone(rState[f]);
        for (const [k, v] of Object.entries(lState[f])) {
          if (UNSAFE_KEYS.has(k)) continue;
          const hasNonEmpty = Array.isArray(v) ? v.length > 0 : isPlainObject(v) ? Object.keys(v).length > 0 : Boolean(String(v || "").trim());
          if (hasNonEmpty || !Object.prototype.hasOwnProperty.call(out, k)) {
            out[k] = safeClone(v);
          }
        }
        merged[f] = out;
      } else {
        merged[f] = safeClone(lState[f]);
      }
    } else {
      merged[f] = safeClone(hasL ? lState[f] : rState[f]);
    }
  }

  // 6. 統一由合併後之 dailyLog 按 Europe/London 時區重算 totalMins / streak / lastLitDate
  const stats = recalcStatsFromDailyLog(merged.dailyLog, {
    totalMins: Math.max(lState.totalMins || 0, rState.totalMins || 0),
    streak: Math.max(lState.streak || 0, rState.streak || 0),
    lastLitDate: (lState.lastLitDate || "") >= (rState.lastLitDate || "") ? (lState.lastLitDate || "") : (rState.lastLitDate || "")
  });
  merged.totalMins = stats.totalMins;
  merged.streak = stats.streak;
  merged.lastLitDate = stats.lastLitDate;

  outMeta.lastSyncedAt = Math.max(lMeta.lastSyncedAt || 0, rMeta.lastSyncedAt || 0);
  return { data: merged, meta: outMeta };
}

function getLatestDiskState() {
  const bridge = getBridge();
  if (bridge && typeof bridge.getDiskState === "function") {
    return bridge.getDiskState();
  }
  try {
    const raw = localStorage.getItem(getAppStorageKey());
    if (!raw) return bridge ? bridge.createDefaultState() : null;
    const parsed = JSON.parse(raw);
    if (bridge && typeof bridge.validateState === "function") {
      const res = bridge.validateState(parsed);
      if (res.ok) return res.data;
    }
    return sanitizeValue(parsed);
  } catch {
    return bridge ? bridge.getState() : null;
  }
}

function syncObservedSnapshot(st) {
  lastObservedState = safeClone(st);
  try {
    lastObservedRawJson = localStorage.getItem(getAppStorageKey()) || "";
  } catch {
    lastObservedRawJson = "";
  }
}

// ==========================================
// Firebase 初始化與雲端讀寫
// ==========================================
async function ensureFirebase() {
  if (fb) return fb;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VER.trim()}`;
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`${base}/firebase-app.js`),
      import(`${base}/firebase-auth.js`),
      import(`${base}/firebase-firestore.js`)
    ]);

    const fbApp = appMod.initializeApp(firebaseConfig);
    const auth = authMod.getAuth(fbApp);

    let db;
    try {
      db = fsMod.initializeFirestore(fbApp, {
        localCache: fsMod.persistentLocalCache({
          tabManager: fsMod.persistentMultipleTabManager()
        })
      });
    } catch (err) {
      // 無痕模式、舊瀏覽器或已初始化時安全退回記憶體模式
      db = fsMod.getFirestore(fbApp);
    }

    fb = { auth, db, authMod, fsMod };
    return fb;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

function getUserProgressRef(uid) {
  return fb.fsMod.doc(fb.db, "users", uid, "sync", "progress");
}

function buildPayload(data, meta) {
  const cleanMeta = safeClone(meta);
  delete cleanMeta.lastSyncedAt; // lastSyncedAt 屬本機顯示狀態，不需無謂寫入觸發其他裝置差異
  return {
    data: sanitizeValue(safeClone(data)),
    meta: cleanMeta,
    serverUpdatedAt: fb.fsMod.serverTimestamp()
  };
}

function handleCloudError(err, actionLabel = "同步") {
  const code = (err && err.code) ? String(err.code) : "";
  console.warn(`[BNOSync] ${actionLabel} error:`, code, err);
  if (code === "permission-denied" || code === "firestore/permission-denied") {
    pendingUpload = false;
    updateSyncUI("⚠️ 雲端權限被拒（permission-denied）：請確認 Google 登入電郵已通過驗證並與 firestore.rules 一致。", "permission_denied");
    toast("⚠️ 雲端權限被拒，已保留本機紀錄", 4200);
    return;
  }
  if (navigator.onLine === false || code === "unavailable" || code === "auth/network-request-failed") {
    pendingUpload = true;
    updateSyncUI("📡 目前離線：變更已存本機，連網後會自動補傳。", "offline_pending");
    return;
  }
  pendingUpload = true;
  updateSyncUI(`⚠️ ${actionLabel}暫時失敗（已妥善存本機）：${code || (err && err.message) || "未知錯誤"}`, "error");
}

async function uploadStateNow(reason = "auto") {
  if (!fb || !currentUser || isSyncingNow) return false;
  if (navigator.onLine === false) {
    pendingUpload = true;
    updateSyncUI("📡 目前離線：變更已存本機，連網後會自動補傳。", "offline_pending");
    return false;
  }

  const latest = getLatestDiskState();
  if (!latest) return false;
  const meta = loadSyncMeta();
  const now = Date.now();
  if (!hasAnyTimestamp(meta)) {
    seedMetaFromState(latest, meta, now);
    saveSyncMeta(meta);
  }

  const payload = buildPayload(latest, meta);
  const approxPayload = { data: payload.data, meta: payload.meta };
  const sig = stableStringify(approxPayload);
  if (reason !== "manual" && reason !== "init_create" && sig === lastUploadedSig && !pendingUpload) {
    return true;
  }

  const bytes = estimateBytes(approxPayload);
  if (bytes > DOC_SIZE_WARN_BYTES) {
    toast(`⚠️ 同步資料達 ${(bytes / 1024).toFixed(0)} KB（接近 Firestore 1 MiB 上限），建議定期清理舊覆盤紀錄`, 5000);
  }

  isSyncingNow = true;
  updateSyncUI("🔄 正在同步至雲端…", "syncing");
  try {
    await fb.fsMod.setDoc(getUserProgressRef(currentUser.uid), payload);
    const syncedAt = Date.now();
    meta.lastSyncedAt = syncedAt;
    saveSyncMeta(meta);
    lastUploadedSig = sig;
    pendingUpload = false;
    syncObservedSnapshot(latest);
    const hhmm = formatClockHHMM(syncedAt);
    updateSyncUI(`✅ 已同步（${currentUser.email || "已登入"}｜${hhmm || "剛剛"}）`, "synced");
    return true;
  } catch (err) {
    handleCloudError(err, "上傳");
    return false;
  } finally {
    isSyncingNow = false;
  }
}

function scheduleUpload(reason = "debounce") {
  if (!currentUser) return;
  pendingUpload = true;
  if (navigator.onLine === false) {
    updateSyncUI("📡 目前離線：變更已存本機，連網後會自動補傳。", "offline_pending");
    return;
  }
  clearTimeout(uploadTimer);
  uploadTimer = setTimeout(() => {
    uploadTimer = null;
    uploadStateNow(reason);
  }, UPLOAD_DEBOUNCE_MS);
}

function stopCloudListener() {
  if (typeof unsubscribeSnap === "function") {
    try { unsubscribeSnap(); } catch {}
    unsubscribeSnap = null;
  }
  clearTimeout(uploadTimer);
  uploadTimer = null;
  clearInterval(externalWatchTimer);
  externalWatchTimer = null;
}

function startExternalDiskWatcher() {
  clearInterval(externalWatchTimer);
  externalWatchTimer = setInterval(() => {
    if (document.visibilityState === "visible") checkExternalLocalChanges();
  }, EXTERNAL_WATCH_MS);
}

function checkExternalLocalChanges() {
  const key = getAppStorageKey();
  let raw = "";
  try {
    raw = localStorage.getItem(key) || "";
  } catch {
    return;
  }
  if (!raw || raw === lastObservedRawJson) return;

  const latest = getLatestDiskState();
  if (!latest) return;

  const meta = loadSyncMeta();
  const prev = lastObservedState || getBridge()?.createDefaultState() || {};
  const changed = diffAndUpdateMeta(prev, latest, meta, Date.now());
  syncObservedSnapshot(latest);
  if (changed) {
    saveSyncMeta(meta);
    if (currentUser) scheduleUpload("batch2_external");
  }
}

function startCloudListener(user) {
  stopCloudListener();
  const ref = getUserProgressRef(user.uid);
  updateSyncUI(`🔄 已登入（${user.email || ""}），連線同步中…`, "syncing");
  startExternalDiskWatcher();

  unsubscribeSnap = fb.fsMod.onSnapshot(
    ref,
    (snap) => {
      if (snap.metadata && snap.metadata.hasPendingWrites) return;

      const localState = getLatestDiskState();
      const localMeta = loadSyncMeta();

      if (!snap.exists()) {
        // 雲端尚無主文件：自動上傳現有本機紀錄作為第一份雲端備份
        seedMetaFromState(localState || {}, localMeta, Date.now());
        saveSyncMeta(localMeta);
        syncObservedSnapshot(localState || {});
        uploadStateNow("init_create");
        return;
      }

      const remoteDoc = snap.data();
      if (!isPlainObject(remoteDoc) || !isPlainObject(remoteDoc.data)) return;
      const remoteMeta = normalizeMeta(remoteDoc.meta);
      const { data: mergedState, meta: mergedMeta } = mergeProgress(
        localState || {},
        localMeta,
        remoteDoc.data,
        remoteMeta
      );

      const bridge = getBridge();
      const localSig = stableStringify(localState || {});
      const mergedSig = stableStringify(mergedState);
      const remoteDataSig = stableStringify(sanitizeValue(remoteDoc.data));
      const cleanRemoteMeta = safeClone(remoteMeta);
      delete cleanRemoteMeta.lastSyncedAt;
      const cleanMergedMeta = safeClone(mergedMeta);
      delete cleanMergedMeta.lastSyncedAt;
      const remoteFullSig = stableStringify({ data: sanitizeValue(remoteDoc.data), meta: cleanRemoteMeta });
      const mergedFullSig = stableStringify({ data: mergedState, meta: cleanMergedMeta });

      mergedMeta.lastSyncedAt = Date.now();
      saveSyncMeta(mergedMeta);

      if (mergedSig !== localSig && bridge && typeof bridge.applyRemoteState === "function") {
        const applied = bridge.applyRemoteState(mergedState);
        if (applied) {
          syncObservedSnapshot(mergedState);
        }
      } else {
        syncObservedSnapshot(localState || mergedState);
      }

      if (mergedFullSig !== remoteFullSig || mergedSig !== remoteDataSig) {
        // 本機有較新變更（例如離線勾選）：補上傳合併結果
        scheduleUpload("merge_back");
      } else {
        pendingUpload = false;
        lastUploadedSig = mergedFullSig;
        const hhmm = formatClockHHMM(mergedMeta.lastSyncedAt);
        updateSyncUI(`✅ 已同步（${user.email || "已登入"}｜${hhmm || "剛剛"}）`, "synced");
      }
    },
    (err) => {
      handleCloudError(err, "監聽雲端");
    }
  );
}

// ==========================================
// 外部通知入口（由 app.js saveState() 呼叫）
// ==========================================
function notifyLocalSave(prevState, nextState) {
  try {
    const meta = loadSyncMeta();
    const prev = isPlainObject(prevState) ? prevState : (lastObservedState || {});
    const next = isPlainObject(nextState) ? nextState : getLatestDiskState();
    if (!next) return;

    const changed = diffAndUpdateMeta(prev, next, meta, Date.now());
    syncObservedSnapshot(next);
    if (changed) {
      saveSyncMeta(meta);
      if (currentUser) scheduleUpload("local_save");
    }
  } catch (err) {
    console.warn("[BNOSync] notifyLocalSave skipped:", err);
  }
}

window.BNOCloudSync = {
  notifyLocalSave,
  triggerManualSync: () => {
    checkExternalLocalChanges();
    return uploadStateNow("manual");
  },
  getStatus: () => syncStateCode
};

// ==========================================
// 登入／登出／手動同步按鈕綁定
// ==========================================
function bindSyncControls() {
  const signInBtn = document.getElementById("btn-sync-signin");
  const syncNowBtn = document.getElementById("btn-sync-now");
  const signOutBtn = document.getElementById("btn-sync-signout");

  if (signInBtn) {
    signInBtn.addEventListener("click", async () => {
      if (!isConfigReady()) {
        toast("請先喺 sync.js 填入 FIREBASE_VER 同 firebaseConfig 再登入", 4500);
        updateSyncUI("☁️ 尚未填入 Firebase 設定（請先編輯 sync.js 頂部佔位符；目前純本機運作）。", "unconfigured");
        return;
      }
      if (navigator.onLine === false) {
        toast("📡 目前離線，請連線後再登入 Google 同步", 3500);
        return;
      }
      try {
        updateSyncUI("🔄 正在開啟 Google 登入…", "syncing");
        const instance = await ensureFirebase();
        const provider = new instance.authMod.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        await instance.authMod.signInWithPopup(instance.auth, provider);
      } catch (err) {
        const code = (err && err.code) ? String(err.code) : "";
        if (code === "auth/popup-blocked") {
          updateSyncUI("⚠️ 登入彈窗被瀏覽器封鎖：請於 Chrome 允許彈出式視窗，並避免喺其他 App 內建瀏覽器開啟。", "error");
          toast("⚠️ 登入彈窗被封鎖，請改用 Chrome 並允許彈窗", 4800);
        } else if (code === "auth/unauthorized-domain") {
          const host = window.location.hostname || "此網域";
          updateSyncUI(`⚠️ 網域「${host}」未授權：請去 Firebase Console → Authentication → Settings → Authorized domains 加入。`, "error");
          toast(`⚠️ 請先授權網域：${host}`, 5000);
        } else if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
          updateSyncUI("未登入（已取消 Google 登入；純本機紀錄照常使用）。", "signed_out");
          toast("已取消登入", 1800);
        } else {
          handleCloudError(err, "登入");
        }
      }
    });
  }

  if (syncNowBtn) {
    syncNowBtn.addEventListener("click", async () => {
      checkExternalLocalChanges();
      const ok = await uploadStateNow("manual");
      if (ok) toast("✅ 已完成雲端同步！", 2000);
    });
  }

  if (signOutBtn) {
    signOutBtn.addEventListener("click", async () => {
      stopCloudListener();
      if (fb && fb.auth) {
        try { await fb.authMod.signOut(fb.auth); } catch {}
      }
      currentUser = null;
      pendingUpload = false;
      lastUploadedSig = "";
      updateSyncUI("已登出雲端同步（所有本機學習紀錄已完整保留）。", "signed_out");
      toast("已登出雲端，本機紀錄照常保留", 2600);
    });
  }
}

// ==========================================
// 啟動流程（未填設定或載入失敗時靜默降級為純本機）
// ==========================================
async function initCloudSync() {
  bindSyncControls();
  const initial = getLatestDiskState();
  if (initial) syncObservedSnapshot(initial);

  // 偵測 batch2.js 直接寫入 localStorage 後，在點擊／變更結束時輕量掃描差異
  const scheduleExternalCheck = () => {
    clearTimeout(externalCheckTimer);
    externalCheckTimer = setTimeout(checkExternalLocalChanges, 350);
  };
  document.addEventListener("click", scheduleExternalCheck, true);
  document.addEventListener("change", scheduleExternalCheck, true);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      checkExternalLocalChanges();
      if (currentUser && pendingUpload && navigator.onLine !== false) {
        uploadStateNow("visibility_retry");
      }
    }
  });

  window.addEventListener("online", () => {
    checkExternalLocalChanges();
    if (currentUser && pendingUpload) {
      uploadStateNow("online_retry");
    }
  });

  window.addEventListener("pagehide", () => {
    checkExternalLocalChanges();
  });

  if (!isConfigReady()) {
    updateSyncUI("☁️ 尚未填入 Firebase 設定（純本機模式運作中，打卡與 JSON 備份不受影響）。", "unconfigured");
    return;
  }

  try {
    const instance = await ensureFirebase();
    instance.authMod.onAuthStateChanged(instance.auth, (user) => {
      if (user) {
        currentUser = user;
        startCloudListener(user);
      } else {
        stopCloudListener();
        currentUser = null;
        pendingUpload = false;
        lastUploadedSig = "";
        updateSyncUI("未登入（目前純本機模式；登入後自動跨裝置雙向同步）。", "signed_out");
      }
    });
  } catch (err) {
    console.warn("[BNOSync] Firebase init degraded to local-only:", err);
    updateSyncUI("📡 雲端模組暫時未能載入（離線或 CDN 受限），已靜默切回純本機模式。", "offline_pending");
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initCloudSync);
} else {
  initCloudSync();
}
