'use strict';

const ADMIN_NUMERIC_ID = 9260106248;
const ADMIN_NUMERIC_ID_STR = "9260106248";
const BOT_1_USERNAME = 'Daily_Viral_ClipsBot';
const BOT_2_USERNAME = 'FileStoragebdbot';
const STORAGE_CHANNEL_ID = -1005626980298;
const DEFAULT_POST_CHANNEL_ID = -1005813043177;
const DEFAULT_POST_CHANNEL_LINK = 'https://t.me/videoboxx24';
const MINI_APP_URL = 'https://telegram-mini-app.kssaeid235.workers.dev';
const MINI_APP_DIRECT_LINK = 'https://t.me/Daily_Viral_ClipsBot/myapp';
const BOT_SERVER_URL = 'https://viral-video-bots-wjd9.onrender.com';

const DEFAULT_FAKE_USERS = '10,000+';
const DEFAULT_COINS_PER_AD = 10;
const DEFAULT_UNLOCK_COINS = 500;
const DEFAULT_AUTO_DELETE_MINUTES = 30;
const DEFAULT_AD_COUNT = 3;
const DEFAULT_INTER_AD_DELAY_SECONDS = 5;
const DEFAULT_EXPIRY_DAYS = 100;
const DEFAULT_IMGBB_API_KEY = '07beebdc2b5c76020dde2c70cc81835d';
const DEFAULT_IMGBB_API_URL = 'https://api.imgbb.com/1/upload';
const DEFAULT_AUTO_DELETE_NOTICE = '⏳ এই ভিডিওটি <b>{minutes} মিনিট</b> পরে স্বয়ংক্রিয়ভাবে মুছে যাবে।';
const DEFAULT_AUTO_DELETE_FOLLOWUP = '⏳ <b>{minutes} মিনিট</b> পার হয়ে যাওয়ায় ভিডিওটি স্বয়ংক্রিয়ভাবে মুছে ফেলা হয়েছে।\n\nপুনরায় ভিডিও দেখতে চাইলে নিচের বাটনে ক্লিক করুন 👇';

const STORAGE_KEY = 'vva_state_v11';
const COIN_STORE_KEY = 'vva_coins_v11';
const TOKEN_TTL_MS = 5 * 60 * 1000;

const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

let fbApp = null, fbDb = null, fbAuth = null, fbReady = false;

const DEFAULT_STATE = {
  videos: [],
  categories: ['সব', 'মজার', 'শিক্ষা', 'বিনোদন', 'টেক', 'গেমিং'],
  settings: {
    fakeUsers: DEFAULT_FAKE_USERS,
    coinsPerAd: DEFAULT_COINS_PER_AD,
    unlockCoins: DEFAULT_UNLOCK_COINS,
    autoDeleteMinutes: DEFAULT_AUTO_DELETE_MINUTES,
    autoDeleteEnabled: true,
    autoDeleteNoticeTemplate: DEFAULT_AUTO_DELETE_NOTICE,
    autoDeleteFollowupTemplate: DEFAULT_AUTO_DELETE_FOLLOWUP,
    defaultAdCount: DEFAULT_AD_COUNT,
    interAdDelaySeconds: DEFAULT_INTER_AD_DELAY_SECONDS,
    imgbbApiKey: DEFAULT_IMGBB_API_KEY,
    imgbbApiUrl: DEFAULT_IMGBB_API_URL,
    channelLink: DEFAULT_POST_CHANNEL_LINK,
    channelTitle: 'Viral Video Official',
    channelDesc: 'প্রতিদিন নতুন এক্সক্লুসিভ ভিডিও পেতে আমাদের চ্যানেলে জয়েন করুন।',
    postChannelId: DEFAULT_POST_CHANNEL_ID,
    postChannelLink: DEFAULT_POST_CHANNEL_LINK,
    additionalPostChannels: [],
    buttonPresets: [],
    noticeBanner: { enabled: false, text: '' },
    maintenanceMode: false,
    expiryDays: DEFAULT_EXPIRY_DAYS,
    lastRefreshAt: 0,
    autoPostToBot1: true,
    buttonLabels: {
      home: 'হোম', reward: 'রিওয়ার্ড', channel: 'চ্যানেল', settings: 'সেটিংস',
      watchAd: 'অ্যাড দেখুন', unlock: 'ভিডিও আনলক / ভিডিওটি দেখুন',
      unlockWithCoins: 'কয়েন দিয়ে আনলক', earnCoins: 'অ্যাড দেখে কয়েন আয় করুন',
      share: 'শেয়ার', copyLink: 'কপি লিংক',
      joinChannel: 'চ্যানেল জয়েন করুন',
      unlockReward: 'আনলক করুন', joinReward: 'জয়েন করুন'
    }
  },
  rewards: [],
  bannedUsers: [],
  analytics: { totalAdsWatched: 0, totalUnlocks: 0, totalVideosViewed: 0 },
  userStats: {}
};

let state = null;
let coinsMap = {};
let currentUser = null;
let currentTab = 'home';
let activeCategory = 'সব';
let localAdminPreview = false;
let activeAdSession = null;
let _banScreenActive = false;

const tg = window.Telegram ? window.Telegram.WebApp : null;

function normalizeId(v) {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

function readTelegramUserId() {
  try {
    const u = window.Telegram && window.Telegram.WebApp
      && window.Telegram.WebApp.initDataUnsafe
      && window.Telegram.WebApp.initDataUnsafe.user;
    if (!u) return '';
    if (u.id === null || u.id === undefined) return '';
    return String(u.id).trim();
  } catch (e) { return ''; }
}

function isAdminNow() {
  const tgId = readTelegramUserId();
  if (tgId === ADMIN_NUMERIC_ID_STR) return true;
  const cur = normalizeId(currentUser ? currentUser.id : '');
  if (cur === ADMIN_NUMERIC_ID_STR) return true;
  if (!isInTelegram() && localAdminPreview) return true;
  return false;
}

function isRealAdminUser() {
  const tgId = readTelegramUserId();
  if (tgId === ADMIN_NUMERIC_ID_STR) return true;
  const cur = normalizeId(currentUser ? currentUser.id : '');
  return cur === ADMIN_NUMERIC_ID_STR;
}

function isInTelegram() { return !!(currentUser && currentUser.inTelegram === true); }

function isBanned() {
  if (!state || !currentUser) return false;
  return state.bannedUsers.some(b => normalizeId(b) === normalizeId(currentUser.id));
}

function getUserCoins() { return Number(coinsMap[currentUser.id] || 0); }
function setUserCoins(v) { coinsMap[currentUser.id] = Math.max(0, Math.floor(v)); saveCoins(); }

function showBanScreen() {
  if (_banScreenActive) return;
  _banScreenActive = true;
  try {
    const hdr = document.getElementById('appHeader');
    const main = document.getElementById('mainContent');
    const nav = document.getElementById('bottomNav');
    if (hdr) hdr.style.display = 'none';
    if (main) main.style.display = 'none';
    if (nav) nav.style.display = 'none';
  } catch (e) {}
  const div = document.createElement('div');
  div.className = 'ban-screen';
  div.innerHTML = `<div class="ban-icon">🚫</div><h1 class="ban-title">আপনি নিষিদ্ধ হয়েছেন</h1><p class="ban-desc">এই অ্যাপ ব্যবহার থেকে আপনাকে নিষিদ্ধ করা হয়েছে। বিস্তারিত জানতে এডমিনের সাথে যোগাযোগ করুন।</p>`;
  document.body.appendChild(div);
}

function guardBan() {
  if (isBanned()) { showBanScreen(); return true; }
  return false;
}

function refreshUserFromTelegram() {
  if (!tg || !tg.initDataUnsafe || !tg.initDataUnsafe.user) return false;
  const u = tg.initDataUnsafe.user;
  if (!u || u.id === null || u.id === undefined) return false;
  const prevId = currentUser ? normalizeId(currentUser.id) : '';
  const newId = normalizeId(u.id);
  currentUser = {
    id: u.id, first_name: u.first_name || '', last_name: u.last_name || '',
    username: u.username || '', photo_url: u.photo_url || '', inTelegram: true
  };
  return prevId !== newId;
}

function ensureExpirySettings() {
  if (!state || !state.settings) return;
  const days = Number(state.settings.expiryDays);
  if (!Number.isFinite(days) || days <= 0) state.settings.expiryDays = DEFAULT_EXPIRY_DAYS;
  const last = Number(state.settings.lastRefreshAt);
  if (!Number.isFinite(last) || last <= 0) { state.settings.lastRefreshAt = Date.now(); saveState(); }
  if (!state.settings.postChannelId) state.settings.postChannelId = DEFAULT_POST_CHANNEL_ID;
  if (!state.settings.postChannelLink) state.settings.postChannelLink = DEFAULT_POST_CHANNEL_LINK;
  if (!Array.isArray(state.settings.additionalPostChannels)) state.settings.additionalPostChannels = [];
  if (!Array.isArray(state.settings.buttonPresets)) state.settings.buttonPresets = [];
  if (typeof state.settings.autoDeleteEnabled !== 'boolean') state.settings.autoDeleteEnabled = true;
  if (!state.settings.autoDeleteNoticeTemplate) state.settings.autoDeleteNoticeTemplate = DEFAULT_AUTO_DELETE_NOTICE;
  if (!state.settings.autoDeleteFollowupTemplate) state.settings.autoDeleteFollowupTemplate = DEFAULT_AUTO_DELETE_FOLLOWUP;
}

function isExpiredNow() {
  if (!state || !state.settings) return false;
  const days = Number(state.settings.expiryDays);
  const last = Number(state.settings.lastRefreshAt);
  if (!Number.isFinite(days) || days <= 0) return false;
  if (!Number.isFinite(last) || last <= 0) return false;
  return (Date.now() - last) > days * 86400000;
}

function getExpiryInfo() {
  const days = Number(state.settings.expiryDays) || DEFAULT_EXPIRY_DAYS;
  const last = Number(state.settings.lastRefreshAt) || 0;
  const elapsedMs = last > 0 ? (Date.now() - last) : 0;
  const elapsedDays = Math.floor(elapsedMs / 86400000);
  const remainingDays = Math.max(0, days - elapsedDays);
  const expired = last > 0 && elapsedMs > days * 86400000;
  return { days, last, elapsedDays, remainingDays, expired };
}

function parseVideoRef(raw) {
  if (raw === null || raw === undefined) return { type: 'none', value: null };
  const s = String(raw).trim();
  if (!s) return { type: 'none', value: null };
  if (/^[A-Za-z0-9_-]{40,}$/.test(s) && !/^https?:\/\//i.test(s)) return { type: 'file_id', value: s };
  const linkMatch = s.match(/t\.me\/(?:c\/)?[\w-]+\/(\d+)(?:\/)?$/);
  if (linkMatch) return { type: 'message_id', value: parseInt(linkMatch[1], 10) };
  const pairMatch = s.match(/^(-?\d+)\s*:\s*(\d+)$/);
  if (pairMatch) return { type: 'message_id', value: parseInt(pairMatch[2], 10) };
  if (/^-?\d+$/.test(s)) return { type: 'message_id', value: parseInt(s, 10) };
  return { type: 'invalid', value: s };
}

function ensureUserStatsRecord() {
  if (!currentUser) return null;
  const uid = normalizeId(currentUser.id);
  if (!uid) return null;
  if (!state.userStats) state.userStats = {};
  if (!state.userStats[uid]) {
    state.userStats[uid] = {
      id: uid, first_name: currentUser.first_name || '', last_name: currentUser.last_name || '',
      username: currentUser.username || '',
      totalAdsWatched: 0, totalVideosViewed: 0, totalUnlocks: 0,
      unlockedVideos: [], suspiciousAttempts: 0, suspiciousLog: [],
      firstSeen: Date.now(), lastSeen: Date.now()
    };
  }
  const us = state.userStats[uid];
  us.first_name = currentUser.first_name || us.first_name;
  us.last_name = currentUser.last_name || us.last_name;
  us.username = currentUser.username || us.username;
  us.lastSeen = Date.now();
  if (!Array.isArray(us.suspiciousLog)) us.suspiciousLog = [];
  return us;
}

function logSuspicious(reason, videoId) {
  if (isRealAdminUser()) return;
  const us = ensureUserStatsRecord();
  if (!us) return;
  us.suspiciousAttempts = (Number(us.suspiciousAttempts) || 0) + 1;
  if (!Array.isArray(us.suspiciousLog)) us.suspiciousLog = [];
  us.suspiciousLog.push({ ts: Date.now(), reason: String(reason || 'unknown'), videoId: String(videoId || '') });
  if (us.suspiciousLog.length > 30) us.suspiciousLog = us.suspiciousLog.slice(-30);
  saveState();
}

function trackUserEvent(kind, payload) {
  if (isRealAdminUser()) return;
  const us = ensureUserStatsRecord();
  if (!us) return;
  if (kind === 'ad') us.totalAdsWatched += 1;
  if (kind === 'view') us.totalVideosViewed += 1;
  if (kind === 'unlock') us.totalUnlocks += 1;
  if (kind === 'unlock' && payload) {
    us.unlockedVideos.push({ videoId: String(payload.videoId || ''), videoTitle: String(payload.videoTitle || ''), ts: Date.now() });
    if (us.unlockedVideos.length > 20) us.unlockedVideos = us.unlockedVideos.slice(-20);
  }
  if (kind === 'suspicious') { logSuspicious(payload && payload.reason, payload && payload.videoId); return; }
  if (!state.analytics) state.analytics = { totalAdsWatched: 0, totalUnlocks: 0, totalVideosViewed: 0 };
  if (kind === 'ad') state.analytics.totalAdsWatched += 1;
  if (kind === 'view') state.analytics.totalVideosViewed += 1;
  if (kind === 'unlock') state.analytics.totalUnlocks += 1;
  const uid = normalizeId(currentUser.id);
  const allIds = Object.keys(state.userStats);
  if (allIds.length > 500) {
    const sorted = allIds.filter(k => k !== uid).sort((a, b) => (state.userStats[a].lastSeen || 0) - (state.userStats[b].lastSeen || 0));
    while (Object.keys(state.userStats).length > 500 && sorted.length) delete state.userStats[sorted.shift()];
  }
  saveState();
}

function getRealUserCount() {
  if (!state || !state.userStats) return 0;
  return Object.keys(state.userStats).filter(k => k !== ADMIN_NUMERIC_ID_STR).length;
}

async function initFirebase() {
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId) return false;
  try {
    fbApp = firebase.initializeApp(firebaseConfig);
    fbDb = firebase.firestore();
    fbAuth = firebase.auth();
    try { await fbAuth.signInAnonymously(); } catch (e) { console.warn('Anon auth failed', e); }
    await fbDb.collection('state').doc('global').get({ source: 'server' });
    fbReady = true;
    return true;
  } catch (e) { console.warn('[Firebase] init failed', e); return false; }
}

function normalizeVideo(v) {
  const videoRefs = Array.isArray(v.videoRefs) && v.videoRefs.length > 0
    ? v.videoRefs.map(r => ({
        refType: r.refType || 'message_id',
        refValue: r.refValue,
        messageId: r.messageId || null,
        fileId: r.fileId || ''
      }))
    : (v.refType && v.refValue != null && v.refValue !== ''
        ? [{ refType: v.refType, refValue: v.refValue, messageId: v.messageId, fileId: v.fileId || '' }]
        : []);
  return {
    id: v.id || uid('v'),
    title: v.title || '',
    description: v.description || '',
    thumbnail: v.thumbnail || '',
    videoRefs,
    category: v.category || 'অন্যান্য',
    views: Number(v.views) || 0,
    adCount: v.adCount === null || v.adCount === undefined ? null : Number(v.adCount),
    adSteps: Number(v.adSteps) || 1,
    adsPerStep: Number(v.adsPerStep) || 1,
    freeNoAd: !!v.freeNoAd,
    published: !!v.published,
    featured: !!v.featured,
    hidden: !!v.hidden,
    posted: !!v.posted,
    createdAt: Number(v.createdAt) || Date.now()
  };
}

function mergeState(remote) {
  if (!remote || typeof remote !== 'object') return structuredClone(DEFAULT_STATE);
  const merged = { ...DEFAULT_STATE, ...remote };
  merged.settings = { ...DEFAULT_STATE.settings, ...(remote.settings || {}) };
  merged.settings.buttonLabels = { ...DEFAULT_STATE.settings.buttonLabels, ...((remote.settings && remote.settings.buttonLabels) || {}) };
  merged.settings.noticeBanner = { enabled: false, text: '', ...((remote.settings && remote.settings.noticeBanner) || {}) };
  merged.analytics = { ...DEFAULT_STATE.analytics, ...(remote.analytics || {}) };
  if (!Array.isArray(merged.videos)) merged.videos = [];
  if (!Array.isArray(merged.categories)) merged.categories = structuredClone(DEFAULT_STATE.categories);
  if (!Array.isArray(merged.rewards)) merged.rewards = [];
  if (!Array.isArray(merged.bannedUsers)) merged.bannedUsers = [];
  if (!Array.isArray(merged.settings.additionalPostChannels)) merged.settings.additionalPostChannels = [];
  if (!Array.isArray(merged.settings.buttonPresets)) merged.settings.buttonPresets = [];
  if (!merged.userStats || typeof merged.userStats !== 'object') merged.userStats = {};
  merged.videos = merged.videos.map(normalizeVideo);
  merged.rewards = merged.rewards.map(r => ({ refType: '', refValue: null, videoId: '', ...r }));
  return merged;
}

function loadStateLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? mergeState(JSON.parse(raw)) : structuredClone(DEFAULT_STATE);
  } catch (e) { return structuredClone(DEFAULT_STATE); }
}

function loadCoinsLocal() {
  try { const raw = localStorage.getItem(COIN_STORE_KEY); return raw ? JSON.parse(raw) : {}; }
  catch (e) { return {}; }
}

async function loadStateRemote() {
  if (!fbReady) return null;
  try {
    const doc = await fbDb.collection('state').doc('global').get();
    return doc.exists ? doc.data() : null;
  } catch (e) { return null; }
}

async function loadCoinsRemote(userId) {
  if (!fbReady) return null;
  try {
    const doc = await fbDb.collection('users').doc(String(userId)).get();
    return doc.exists ? Number(doc.data().coins || 0) : 0;
  } catch (e) { return null; }
}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  if (fbReady) fbDb.collection('state').doc('global').set(state).catch(e => console.warn('FB save', e));
}

function saveCoins() {
  try { localStorage.setItem(COIN_STORE_KEY, JSON.stringify(coinsMap)); } catch (e) {}
  if (fbReady && currentUser) {
    fbDb.collection('users').doc(String(currentUser.id)).set({ coins: getUserCoins() }, { merge: true }).catch(e => console.warn('FB coin save', e));
  }
}

function initTelegram() {
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      if (tg.setHeaderColor) tg.setHeaderColor('#FFFFFF');
      if (tg.setBackgroundColor) tg.setBackgroundColor('#F8FAFC');
    } catch (e) {}
  }
  refreshUserFromTelegram();
  if (!currentUser) {
    currentUser = { id: 100000001, first_name: 'Preview', last_name: 'User', username: 'preview_user', photo_url: '', inTelegram: false };
  }
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function formatViews(n) {
  n = Number(n) || 0;
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(n);
}
function toBnDigits(n) {
  const bn = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(n).replace(/[0-9]/g, d => bn[Number(d)]);
}
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function uid(p) { return (p || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function formatWhen(ts) {
  try {
    const d = new Date(Number(ts) || Date.now());
    const now = new Date();
    const diffMs = now - d;
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'এইমাত্র';
    if (mins < 60) return mins + ' মিনিট আগে';
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return hrs + ' ঘন্টা আগে';
    const days = Math.floor(hrs / 24);
    if (days < 30) return days + ' দিন আগে';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return dd + '/' + mm + '/' + d.getFullYear();
  } catch (e) { return '—'; }
}

function generateSecureToken() {
  if (window.crypto && window.crypto.getRandomValues) {
    const arr = new Uint8Array(16);
    window.crypto.getRandomValues(arr);
    return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
}

function generateYmid() {
  const ts = Date.now().toString(36);
  let rnd = '';
  if (window.crypto && window.crypto.getRandomValues) {
    const arr = new Uint8Array(8);
    window.crypto.getRandomValues(arr);
    rnd = Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
  } else {
    rnd = Math.random().toString(36).slice(2, 14);
  }
  return 'S' + ts + rnd;
}

function toast(msg, type) {
  const root = document.getElementById('toastRoot');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast' + (type ? ' ' + type : '');
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .25s ease, transform .25s ease';
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    setTimeout(() => el.remove(), 260);
  }, 2400);
}

function attachRipple() {
  document.addEventListener('click', (e) => {
    const target = e.target.closest('.ripple, .btn-primary, .btn-secondary, .btn-ghost, .btn-unlock, .cat-pill, .video-card, .nav-btn, .admin-hub-btn, .admin-mini-btn, .utility-item, .overlay-back, .modal-close-x, .admin-entry-banner, .user-list-row');
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.2;
    const span = document.createElement('span');
    span.className = 'ripple-span';
    span.style.width = span.style.height = size + 'px';
    span.style.left = (e.clientX - rect.left - size / 2) + 'px';
    span.style.top = (e.clientY - rect.top - size / 2) + 'px';
    const cs = getComputedStyle(target);
    if (cs.position === 'static') target.style.position = 'relative';
    target.appendChild(span);
    setTimeout(() => span.remove(), 520);
  }, true);
}

function getVideoAdCount(v) {
  if (v && v.freeNoAd) return 0;
  const vc = Number(v && v.adCount);
  if (Number.isFinite(vc) && vc >= 0) return Math.floor(vc);
  const dc = Number(state.settings.defaultAdCount);
  if (Number.isFinite(dc) && dc > 0) return Math.floor(dc);
  return DEFAULT_AD_COUNT;
}

function getInterAdDelaySeconds() {
  const n = Number(state.settings.interAdDelaySeconds);
  if (Number.isFinite(n) && n > 0) return Math.floor(n);
  return DEFAULT_INTER_AD_DELAY_SECONDS;
}

function openTelegramLink(url) {
  if (!url) return toast('লিংক সেট করা নেই', 'error');
  if (tg && typeof tg.openTelegramLink === 'function') {
    try { tg.openTelegramLink(url); return; } catch (e) {}
  }
  window.open(url, '_blank');
}

async function uploadThumbnailToImgBB(file, apiKey, apiUrl) {
  if (!file) throw new Error('ফাইল নির্বাচন করা হয়নি');
  if (!file.type || !file.type.startsWith('image/')) throw new Error('শুধুমাত্র ইমেজ ফাইল দিন');
  if (file.size > 32 * 1024 * 1024) throw new Error('ফাইল ৩২MB এর বেশি');

  const key = (apiKey || '').trim() || DEFAULT_IMGBB_API_KEY;
  const baseUrl = (apiUrl || '').trim() || DEFAULT_IMGBB_API_URL;

  const base64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const result = String(reader.result || '');
        const parts = result.split(',');
        if (parts.length < 2) throw new Error('ফাইল পড়া যায়নি');
        resolve(parts[1]);
      } catch (e) { reject(e); }
    };
    reader.onerror = () => reject(new Error('ফাইল পড়া যায়নি'));
    reader.readAsDataURL(file);
  });

  const formData = new FormData();
  formData.append('image', base64);

  let res;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    res = await fetch(`${baseUrl}?key=${encodeURIComponent(key)}`, {
      method: 'POST', body: formData, signal: controller.signal
    });
    clearTimeout(timeout);
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('টাইমআউট — ইন্টারনেট চেক করুন');
    throw new Error('নেটওয়ার্ক সমস্যা: ' + (err.message || 'সংযোগ হয়নি'));
  }

  if (!res.ok) throw new Error('HTTP ' + res.status);

  let data = null;
  try { data = await res.json(); } catch (e) { throw new Error('সার্ভার রেসপন্স পড়া যায়নি'); }

  if (!data || !data.success || !data.data || !data.data.url) {
    const msg = (data && data.error && data.error.message) ? data.error.message : 'আপলোড ব্যর্থ';
    throw new Error(msg);
  }
  return data.data.url;
}

async function startAdSessionRemote(ymid, userId, videoId, requiredAds) {
  try {
    const res = await fetch(BOT_SERVER_URL + '/ad-session/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ymid, user_id: Number(userId), video_id: String(videoId), required_ads: Math.max(1, Number(requiredAds) || 1) })
    });
    if (!res.ok) return { ok: false, status: res.status };
    return await res.json();
  } catch (e) { return { ok: false, reason: 'network' }; }
}

async function notifyAdViewedRemote(ymid, adIndex) {
  try {
    const res = await fetch(BOT_SERVER_URL + '/ad-session/ad-viewed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ymid, ad_index: Number(adIndex) || 0 })
    });
    if (!res.ok) return { ok: false, status: res.status };
    return await res.json();
  } catch (e) { return { ok: false, reason: 'network' }; }
}

async function verifyAdSessionRemote(ymid) {
  try {
    const res = await fetch(BOT_SERVER_URL + '/ad-session/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ymid })
    });
    if (!res.ok) return { ok: false, reason: 'http_' + res.status };
    return await res.json();
  } catch (e) { return { ok: false, reason: 'network' }; }
}

async function createUnlockToken(userId, videoItem, ymid) {
  if (!videoItem || !Array.isArray(videoItem.videoRefs) || videoItem.videoRefs.length === 0) {
    return { token: '', stored: false, error: 'no_refs' };
  }
  const token = generateSecureToken();
  const refs = [];
  for (const vr of videoItem.videoRefs) {
    let refType = vr.refType;
    let refValue = vr.refValue;
    if (!refType || refValue === null || refValue === undefined || refValue === '' || refValue === 0) {
      if (vr.messageId) { refType = 'message_id'; refValue = vr.messageId; }
      else if (vr.fileId) { refType = 'file_id'; refValue = vr.fileId; }
    }
    if (!refType || refValue === null || refValue === undefined || refValue === '' || refValue === 0) continue;
    refs.push({
      video_id: videoItem.id,
      ref_type: refType,
      ref_value: refValue,
      file_id: vr.fileId || ''
    });
  }
  if (refs.length === 0) return { token: '', stored: false, error: 'no_valid_refs' };

  const expiresMs = Date.now() + TOKEN_TTL_MS;
  let stored = false;

  if (fbReady) {
    try {
      await fbDb.collection('unlock_tokens').doc(token).set({
        user_id: userId,
        video_id: videoItem.id,
        refs,
        ymid: ymid || '',
        used: false,
        created_at: firebase.firestore.FieldValue.serverTimestamp(),
        expires_at: firebase.firestore.Timestamp.fromDate(new Date(expiresMs))
      });
      stored = true;
    } catch (e) { console.warn('Firestore token create failed', e); }
  }

  if (!stored) {
    try {
      const res = await fetch(BOT_SERVER_URL + '/register-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token, user_id: Number(userId), video_id: videoItem.id,
          refs, ymid: ymid || '', expires_at_ms: expiresMs
        })
      });
      if (res.ok) stored = true;
      else console.warn('Bot /register-token responded', res.status);
    } catch (e) { console.warn('Bot /register-token failed', e); }
  }

  return { token, stored, videoId: videoItem.id, refs };
}

function switchTab(name) {
  if (guardBan()) return;
  if (!['home', 'reward', 'channel', 'settings'].includes(name)) return;
  currentTab = name;
  document.querySelectorAll('.tab-page').forEach(p => p.classList.toggle('active', p.dataset.tab === name));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.nav === name));
  if (name === 'settings') refreshUserFromTelegram();
  if (name === 'home') renderHome();
  if (name === 'reward') renderReward();
  if (name === 'channel') renderChannel();
  if (name === 'settings') renderSettings();
}

function renderHeader() {
  const name = [currentUser.first_name, currentUser.last_name].filter(Boolean).join(' ') || 'Guest';
  const nameEl = document.getElementById('headerName');
  if (nameEl) nameEl.textContent = name;
  const idEl = document.getElementById('headerId');
  if (idEl) idEl.textContent = '#' + currentUser.id;
  const avatar = document.getElementById('headerAvatar');
  if (avatar) {
    if (currentUser.photo_url) { avatar.src = currentUser.photo_url; avatar.style.display = ''; }
    else { avatar.style.display = 'none'; }
  }
  const L = state.settings.buttonLabels;
  const el1 = document.getElementById('navLabelHome'); if (el1) el1.textContent = L.home;
  const el2 = document.getElementById('navLabelReward'); if (el2) el2.textContent = L.reward;
  const el3 = document.getElementById('navLabelChannel'); if (el3) el3.textContent = L.channel;
  const el4 = document.getElementById('navLabelSettings'); if (el4) el4.textContent = L.settings;
}

function isMaintenanceBlocking() {
  if (!state || !state.settings) return false;
  if (!state.settings.maintenanceMode) return false;
  return !isRealAdminUser();
}

function isExpiryBlocking() {
  if (!isExpiredNow()) return false;
  return !isRealAdminUser();
}

function getBlockReason() {
  if (isExpiryBlocking()) return 'expiry';
  if (isMaintenanceBlocking()) return 'maintenance';
  return null;
}

function renderBlockedScreen(container, reason) {
  if (reason === 'expiry') {
    container.innerHTML = `<div class="maintenance-screen"><div class="maintenance-ico">🔒</div><h2 class="maintenance-title">সার্ভিস মেয়াদ শেষ</h2><p class="maintenance-desc">এই অ্যাপের সার্ভিস মেয়াদ শেষ হয়েছে। পুনরায় চালু করতে এডমিনের সাথে যোগাযোগ করুন।</p></div>`;
    return;
  }
  container.innerHTML = `<div class="maintenance-screen"><div class="maintenance-ico">🛠️</div><h2 class="maintenance-title">অ্যাপ আপডেট চলছে</h2><p class="maintenance-desc">আমরা কিছু উন্নয়নমূলক কাজ করছি। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।</p></div>`;
}

function renderHome() {
  if (guardBan()) return;
  const page = document.getElementById('page-home');
  if (!page) return;
  const reason = getBlockReason();
  if (reason) { renderBlockedScreen(page, reason); return; }

  const catsHTML = state.categories.map(c =>
    `<button class="cat-pill ${c === activeCategory ? 'active' : ''}" data-cat="${esc(c)}" type="button">${esc(c)}</button>`
  ).join('');

  const list = state.videos
    .filter(v => v.published === true)
    .filter(v => activeCategory === 'সব' || v.category === activeCategory)
    .sort((a, b) => {
      if (a.featured && !b.featured) return -1;
      if (!a.featured && b.featured) return 1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  const L = state.settings.buttonLabels;

  let bannerHTML = '';
  const banner = state.settings.noticeBanner || { enabled: false, text: '' };
  if (banner.enabled && banner.text) {
    bannerHTML += `<div class="notice-banner"><span class="notice-ico">📢</span><div class="notice-text">${esc(banner.text)}</div></div>`;
  }
  if (isRealAdminUser() && isExpiredNow()) {
    bannerHTML = `<div class="notice-banner" style="background:#FEF3C7;border-color:#FCD34D;color:#92400E;"><span class="notice-ico">⚠️</span><div class="notice-text">সার্ভিস মেয়াদ শেষ! Admin Hub → সিস্টেম কন্ট্রোল → রিফ্রেশ করুন।</div></div>` + bannerHTML;
  }

  const videosHTML = list.length === 0
    ? `<div class="empty-state"><div class="empty-ico">🎬</div><div>এই মুহূর্তে কোন ভিডিও নেই</div></div>`
    : list.map(v => {
      const thumb = v.thumbnail ? `<img src="${esc(v.thumbnail)}" alt="" loading="lazy" onerror="this.style.display='none'">` : '';
      const adTotal = getVideoAdCount(v);
      const adLabel = v.freeNoAd ? 'ফ্রি' : `${toBnDigits(adTotal)} অ্যাড`;
      const batchCount = Array.isArray(v.videoRefs) ? v.videoRefs.length : 0;
      const batchBadge = batchCount > 1 ? `<div class="video-badge-batch">📦 ${toBnDigits(batchCount)} ভিডিও</div>` : '';
      return `<div class="video-card ${v.featured ? 'featured' : ''}" data-video-id="${esc(v.id)}">
        <div class="video-thumb">
          <div class="thumb-fallback">🎬</div>${thumb}
          <div class="video-badge">${esc(v.category)}</div>
          <div class="video-badge-ad">🎬 ${adLabel}</div>
          ${v.featured ? '<div class="video-badge-featured">⭐ ফিচার্ড</div>' : ''}
          ${batchBadge}
          <div class="thumb-play"><div class="thumb-play-btn">▶</div></div>
        </div>
        <div class="video-info">
          <h3 class="video-title">${esc(v.title || 'শিরোনামহীন')}</h3>
          <div class="video-meta">
            <span class="video-cat">${esc(v.category)}</span>
            <span class="video-views">${formatViews(v.views)} views</span>
          </div>
          <button class="btn-unlock" type="button">${esc(v.freeNoAd ? 'দেখুন' : L.watchAd)}</button>
        </div>
      </div>`;
    }).join('');

  page.innerHTML = `
    <div class="page-title-bar"><h2 class="page-title">হোম ফিড</h2><p class="page-sub">প্রতিদিন নতুন এক্সক্লুসিভ ভিডিও</p></div>
    ${bannerHTML}
    <div class="category-strip" id="categoryStrip">${catsHTML}</div>
    <div class="video-feed">${videosHTML}</div>`;

  page.querySelectorAll('.cat-pill').forEach(btn => btn.addEventListener('click', () => {
    if (guardBan()) return;
    activeCategory = btn.dataset.cat;
    renderHome();
  }));
  page.querySelectorAll('.video-card').forEach(card => card.addEventListener('click', () => {
    if (guardBan()) return;
    openVideoModal(card.dataset.videoId);
  }));
}

function renderReward() {
  if (guardBan()) return;
  const page = document.getElementById('page-reward');
  if (!page) return;
  const reason = getBlockReason();
  if (reason) { renderBlockedScreen(page, reason); return; }
  const L = state.settings.buttonLabels;
  const coins = getUserCoins();
  const goal = state.settings.unlockCoins;
  const pct = Math.min(100, Math.round((coins / goal) * 100));
  const rewardsHTML = state.rewards.length === 0
    ? `<div class="empty-state"><div class="empty-ico">🎁</div><div>এখনো কোন রিওয়ার্ড নেই</div></div>`
    : state.rewards.map(r => {
      const canAfford = coins >= r.coinCost;
      return `<div class="reward-card" data-reward-id="${esc(r.id)}">
        <div class="reward-card-head">
          <div><h4 class="reward-card-title">${esc(r.title)}</h4>
          <p class="reward-card-desc">${esc(r.description || (r.type === 'channel' ? 'চ্যানেল রিওয়ার্ড' : 'ভিডিও রিওয়ার্ড'))}</p></div>
          <div class="reward-card-cost">🪙 ${r.coinCost}</div>
        </div>
        <div class="reward-card-actions">
          <button class="btn-primary" type="button" data-reward-action="unlock" data-reward-id="${esc(r.id)}" ${canAfford ? '' : 'disabled'}>
            ${esc(L.unlockReward)} ${canAfford ? '' : '(কয়েন কম)'}
          </button>
        </div>
      </div>`;
    }).join('');
  page.innerHTML = `
    <div class="page-title-bar"><h2 class="page-title">রিওয়ার্ড</h2><p class="page-sub">অ্যাড দেখে কয়েন আয় করুন</p></div>
    <div class="reward-hero card">
      <div class="reward-hero-top"><span class="reward-hero-label">YOUR BALANCE</span><span class="reward-hero-label">UNLOCK GOAL ${goal}</span></div>
      <div class="reward-coin-balance"><span class="coin-ico">🪙</span> ${coins}</div>
      <div class="reward-progress-wrap">
        <div class="reward-progress-label"><span>আনলক প্রোগ্রেস</span><span>${coins} / ${goal}</span></div>
        <div class="reward-progress-bar"><div class="reward-progress-fill" style="width:${pct}%"></div></div>
      </div>
      <button class="btn-primary" type="button" id="btnEarnCoins">${esc(L.earnCoins)}</button>
    </div>
    <div class="reward-section-title">রিওয়ার্ড আইটেম</div>
    <div class="reward-list">${rewardsHTML}</div>`;
  document.getElementById('btnEarnCoins').addEventListener('click', openEarnCoinsModal);
  page.querySelectorAll('[data-reward-action="unlock"]').forEach(btn => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (guardBan()) return;
    handleRewardUnlock(btn.dataset.rewardId);
  }));
}

async function handleRewardUnlock(rewardId) {
  if (guardBan()) return;
  const r = state.rewards.find(x => x.id === rewardId);
  if (!r) return toast('রিওয়ার্ড পাওয়া যায়নি', 'error');
  const coins = getUserCoins();
  if (coins < r.coinCost) return toast('পর্যাপ্ত কয়েন নেই', 'error');
  setUserCoins(coins - r.coinCost);
  trackUserEvent('unlock', { videoId: r.id, videoTitle: r.title });
  if (r.type === 'channel') openRewardChannelModal(r);
  else if (r.type === 'video') openRewardVideoModal(r);
  renderReward();
  renderHeader();
}

function openRewardChannelModal(reward) {
  const L = state.settings.buttonLabels;
  pushModal({
    title: esc(reward.title),
    bodyHTML: `<p class="modal-sub">আপনি সফলভাবে এই রিওয়ার্ডটি আনলক করেছেন।</p>
      <div class="reward-unlocked-box"><span class="unlock-check">✅</span> রিওয়ার্ড আনলকড</div>
      <div class="modal-actions mt-3"><button class="btn-primary" type="button" id="btnRewardJoin">${esc(L.joinReward)}</button></div>`,
    onMount: (box) => { box.querySelector('#btnRewardJoin').addEventListener('click', () => openTelegramLink(reward.link)); }
  });
}

function openRewardVideoModal(reward) {
  const videoItem = state.videos.find(v => v.id === reward.videoId);
  let videoRefs = [];
  if (videoItem && videoItem.videoRefs) {
    videoRefs = videoItem.videoRefs;
  } else if (reward.refType && reward.refValue != null) {
    videoRefs = [{ refType: reward.refType, refValue: reward.refValue, messageId: null, fileId: '' }];
  }
  if (videoRefs.length === 0) {
    toast('রিওয়ার্ডে ভিডিও সেট করা নেই', 'error');
    return;
  }
  const fakeItem = {
    id: videoItem ? videoItem.id : ('rv_' + reward.id),
    videoRefs
  };
  pushModal({
    title: esc(reward.title),
    bodyHTML: `<p class="modal-sub">আপনি সফলভাবে এই ভিডিও রিওয়ার্ডটি আনলক করেছেন।</p>
      <div class="reward-unlocked-box"><span class="unlock-check">✅</span> রিওয়ার্ড আনলকড</div>
      <div class="modal-actions mt-3"><button class="btn-primary" type="button" id="btnRewardWatchVideo">ভিডিও দেখুন</button></div>`,
    onMount: (box, root) => {
      box.querySelector('#btnRewardWatchVideo').addEventListener('click', async () => {
        if (guardBan()) return;
        box.querySelector('#btnRewardWatchVideo').disabled = true;
        try {
          const result = await createUnlockToken(currentUser.id, fakeItem, '');
          if (!result.stored) { toast('টোকেন রেজিস্ট্রেশন ব্যর্থ', 'error'); return; }
          openTelegramLink(`https://t.me/${BOT_2_USERNAME}?start=${encodeURIComponent(result.token)}`);
          popModal(root);
        } catch (e) { console.error(e); toast('সমস্যা', 'error'); }
      });
    }
  });
}

function renderChannel() {
  if (guardBan()) return;
  const page = document.getElementById('page-channel');
  if (!page) return;
  const reason = getBlockReason();
  if (reason) { renderBlockedScreen(page, reason); return; }
  const L = state.settings.buttonLabels;
  const s = state.settings;
  page.innerHTML = `
    <div class="page-title-bar"><h2 class="page-title">আমাদের চ্যানেল</h2><p class="page-sub">এক্সক্লুসিভ কনটেন্ট ও আপডেট</p></div>
    <div class="channel-hero card">
      <div class="channel-ico-wrap">📢</div>
      <h3 class="channel-title">${esc(s.channelTitle)}</h3>
      <p class="channel-desc">${esc(s.channelDesc)}</p>
      <button class="btn-primary" type="button" id="btnJoinChannel">${esc(L.joinChannel)}</button>
    </div>`;
  document.getElementById('btnJoinChannel').addEventListener('click', () => openTelegramLink(s.channelLink));
}

function renderSettings() {
  if (guardBan()) return;
  refreshUserFromTelegram();
  const page = document.getElementById('page-settings');
  if (!page) return;
  const reason = getBlockReason();
  if (reason) { renderBlockedScreen(page, reason); return; }
  const L = state.settings.buttonLabels;
  const coins = getUserCoins();
  const fakeUsers = state.settings.fakeUsers;
  const showAdmin = isAdminNow();

  const adminBannerHTML = showAdmin ? `
    <button class="admin-entry-banner" type="button" id="btnOpenAdmin">
      <div class="admin-entry-icon">🛡️</div>
      <div class="admin-entry-text">
        <div class="admin-entry-title">Admin Panel</div>
        <div class="admin-entry-sub">সব কন্ট্রোল এখানে · ID: ${esc(normalizeId(currentUser.id))}</div>
      </div>
      <div class="admin-entry-chev">›</div>
    </button>` : '';

  const previewToggleHTML = (!isInTelegram() && !showAdmin) ? `
    <div class="utility-list mt-4">
      <button class="utility-item" type="button" id="btnTogglePreviewAdmin">
        <span class="util-left"><span class="util-ico">🧪</span><span>Enable Admin (Preview Only)</span></span>
        <span class="util-chev">${localAdminPreview ? '✅' : '⬜'}</span>
      </button>
    </div>` : '';

  const avatarHTML = currentUser.photo_url
    ? `<img class="profile-avatar" src="${esc(currentUser.photo_url)}" alt="">`
    : `<div class="profile-avatar" style="display:grid;place-items:center;font-size:22px;font-weight:800;color:#2563EB;">${esc((currentUser.first_name || 'U')[0].toUpperCase())}</div>`;

  page.innerHTML = `
    <div class="page-title-bar"><h2 class="page-title">সেটিংস</h2><p class="page-sub">আপনার প্রোফাইল ও অপশন</p></div>
    ${adminBannerHTML}
    <div class="profile-card card">
      <div class="profile-top">
        <div class="profile-avatar-wrap">${avatarHTML}</div>
        <div class="profile-info">
          <div class="profile-name">${esc([currentUser.first_name, currentUser.last_name].filter(Boolean).join(' ') || 'Guest')}</div>
          <div class="profile-username">${currentUser.username ? '@' + esc(currentUser.username) : '—'}</div>
          <span class="profile-id-badge">ID: ${esc(normalizeId(currentUser.id))}</span>
        </div>
      </div>
      <div class="profile-stats">
        <div class="stat-box"><span class="stat-label">কয়েন</span><span class="stat-value">🪙 ${coins}</span></div>
        <div class="stat-box"><span class="stat-label">ব্যবহারকারী</span><span class="stat-value">${esc(fakeUsers)}</span></div>
      </div>
      <button class="btn-primary" type="button" id="btnShare">${esc(L.share)}</button>
    </div>
    <div class="utility-list">
      <button class="utility-item" type="button" id="btnGoChannel"><span class="util-left"><span class="util-ico">📢</span><span>আমাদের চ্যানেল</span></span><span class="util-chev">›</span></button>
      <button class="utility-item" type="button" id="btnGoReward"><span class="util-left"><span class="util-ico">🎁</span><span>রিওয়ার্ড সেন্টার</span></span><span class="util-chev">›</span></button>
      <button class="utility-item" type="button" id="btnAbout"><span class="util-left"><span class="util-ico">ℹ️</span><span>অ্যাপ সম্পর্কে</span></span><span class="util-chev">›</span></button>
    </div>
    ${previewToggleHTML}`;

  document.getElementById('btnShare').addEventListener('click', openShareModal);
  document.getElementById('btnGoChannel').addEventListener('click', () => switchTab('channel'));
  document.getElementById('btnGoReward').addEventListener('click', () => switchTab('reward'));
  document.getElementById('btnAbout').addEventListener('click', () => toast('Viral Video · Premium', 'success'));

  const adminBtn = document.getElementById('btnOpenAdmin');
  if (adminBtn) adminBtn.addEventListener('click', openAdminHub);
  const previewBtn = document.getElementById('btnTogglePreviewAdmin');
  if (previewBtn) previewBtn.addEventListener('click', () => {
    localAdminPreview = !localAdminPreview;
    renderSettings();
    toast(`Admin preview ${localAdminPreview ? 'on' : 'off'}`, 'success');
  });
}

function openShareModal() {
  const L = state.settings.buttonLabels;
  const shareUrl = 'https://t.me/' + BOT_1_USERNAME;
  pushModal({
    title: 'শেয়ার করুন',
    bodyHTML: `<p class="modal-sub">আপনার বন্ধুদের সাথে শেয়ার করুন।</p>
      <div class="modal-actions">
        <button class="btn-primary" type="button" id="btnShareNative">${esc(L.share)} (Telegram)</button>
        <button class="btn-ghost" type="button" id="btnCopyLink">${esc(L.copyLink)}</button>
      </div>`,
    onMount: (box) => {
      box.querySelector('#btnShareNative').addEventListener('click', () => {
        const text = 'Viral Video · Premium Mini App — দেখুন!';
        openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(shareUrl) + '&text=' + encodeURIComponent(text));
      });
      box.querySelector('#btnCopyLink').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(shareUrl); toast('লিংক কপি', 'success'); }
        catch (e) { toast('কপি ব্যর্থ', 'error'); }
      });
    }
  });
}

const overlayStack = [];
const modalStack = [];

function pushOverlay(renderHTML, opts) {
  opts = opts || {};
  const el = document.createElement('div');
  el.className = 'overlay-screen';
  el.innerHTML = renderHTML;
  document.getElementById('overlayRoot').appendChild(el);
  overlayStack.push(el);
  if (opts.onMount) opts.onMount(el);
  requestAnimationFrame(() => el.classList.add('open'));
  const back = el.querySelector('[data-overlay-back]');
  if (back) back.addEventListener('click', popOverlay);
  return el;
}
function popOverlay() {
  const el = overlayStack.pop();
  if (!el) return;
  el.classList.remove('open');
  setTimeout(() => el.remove(), 240);
}
function overlayHeaderHTML(title) {
  return `<div class="overlay-header">
    <button class="overlay-back" type="button" data-overlay-back>‹</button>
    <h3 class="overlay-title">${esc(title)}</h3></div>`;
}
function pushModal(opts) {
  const el = document.createElement('div');
  el.className = 'modal-screen';
  el.innerHTML = `<div class="modal-box">
    <button class="modal-close-x" type="button" data-modal-close aria-label="close">✕</button>
    <h3 class="modal-title">${opts.title || ''}</h3>${opts.bodyHTML || ''}</div>`;
  document.getElementById('overlayRoot').appendChild(el);
  modalStack.push(el);
  if (opts.onMount) opts.onMount(el.querySelector('.modal-box'), el);
  requestAnimationFrame(() => el.classList.add('open'));
  const closeFn = () => popModal(el);
  el.querySelector('[data-modal-close]').addEventListener('click', closeFn);
  el.addEventListener('click', (e) => { if (e.target === el) closeFn(); });
  return el;
}
function popModal(el) {
  const idx = modalStack.indexOf(el);
  if (idx === -1) return;
  modalStack.splice(idx, 1);
  el.classList.remove('open');
  setTimeout(() => el.remove(), 200);
}

let adFlowToken = 0;

function openVideoModal(videoId) {
  if (guardBan()) return;
  const v = state.videos.find(x => x.id === videoId);
  if (!v) return toast('ভিডিও পাওয়া যায়নি', 'error');
  if (!v.published && !isRealAdminUser()) return toast('ভিডিওটি এখনো প্রকাশিত হয়নি', 'error');
  const reason = getBlockReason();
  if (reason) return toast(reason === 'expiry' ? 'সার্ভিস মেয়াদ শেষ' : 'মেইনটেন্যান্স চলছে', 'error');
  const L = state.settings.buttonLabels;
  const coins = getUserCoins();
  const canUseCoins = coins >= state.settings.unlockCoins;
  const adTotal = getVideoAdCount(v);
  const interDelay = getInterAdDelaySeconds();
  const batchCount = Array.isArray(v.videoRefs) ? v.videoRefs.length : 0;
  const batchInfo = batchCount > 1 ? `<p class="modal-sub" style="margin-top:-8px;">📦 এই প্যাকে <b>${toBnDigits(batchCount)}</b> টি ভিডিও আছে।</p>` : '';

  pushModal({
    title: esc(v.title || 'ভিডিও'),
    bodyHTML: `<p class="modal-sub"><span class="video-cat">${esc(v.category)}</span> &nbsp;·&nbsp; 👁 ${formatViews(v.views)} views</p>
      ${batchInfo}
      ${adTotal > 0 ? `<p class="modal-sub" style="margin-top:-8px;">🎬 <b>${toBnDigits(adTotal)}</b> টি অ্যাড দেখে আনলক করুন · প্রতি অ্যাডের মাঝে <b>${toBnDigits(interDelay)}</b> সেকেন্ড</p>` : `<p class="modal-sub" style="margin-top:-8px;color:#16A34A;">✅ সম্পূর্ণ ফ্রি — সরাসরি দেখুন!</p>`}
      <div id="videoAdArea"></div>
      <div class="modal-actions">
        <button class="btn-primary" type="button" id="btnStartAd">${esc(adTotal === 0 ? 'দেখুন' : L.watchAd)}</button>
        <button class="btn-ghost" type="button" id="btnCoinUnlock" ${canUseCoins ? '' : 'disabled'}>${esc(L.unlockWithCoins)} (🪙 ${state.settings.unlockCoins})</button>
      </div>`,
    onMount: (box, root) => {
      const adArea = box.querySelector('#videoAdArea');
      const btnStart = box.querySelector('#btnStartAd');
      const btnCoin = box.querySelector('#btnCoinUnlock');
      btnStart.addEventListener('click', () => runAdFlow(v, adArea, btnStart, btnCoin, root));
      btnCoin.addEventListener('click', async () => {
        if (guardBan()) return;
        const coinsNow = getUserCoins();
        if (coinsNow < state.settings.unlockCoins) return toast('পর্যাপ্ত কয়েন নেই', 'error');
        setUserCoins(coinsNow - state.settings.unlockCoins);
        trackUserEvent('unlock', { videoId: v.id, videoTitle: v.title });
        renderHeader();
        toast('কয়েন দিয়ে আনলক সফল', 'success');
        popModal(root);
        await deliverVideoItem(v, { viaCoins: true });
      });
    }
  });
}

async function runInterAdCountdown(countdownArea, seconds, token) {
  countdownArea.innerHTML = `<div class="inter-ad-countdown">
    <div class="countdown-label">পরবর্তী অ্যাড শুরু হবে</div>
    <div class="countdown-number" id="countNum">${toBnDigits(seconds)}</div>
    <div class="countdown-label">সেকেন্ডে</div>
  </div>`;
  const numEl = countdownArea.querySelector('#countNum');
  for (let s = seconds; s > 0; s--) {
    if (token !== adFlowToken) return false;
    if (numEl) numEl.textContent = toBnDigits(s);
    await sleep(1000);
  }
  if (token !== adFlowToken) return false;
  countdownArea.innerHTML = '';
  return true;
}

async function runAdFlow(v, adArea, btnStart, btnCoin, modalRoot) {
  if (guardBan()) return;
  const token = ++adFlowToken;
  const adCount = getVideoAdCount(v);
  const interDelay = getInterAdDelaySeconds();

  if (adCount === 0) {
    popModal(modalRoot);
    await deliverVideoItem(v, { viaFree: true });
    return;
  }

  const ymid = generateYmid();
  activeAdSession = {
    videoId: v.id, ymid, startedAt: Date.now(),
    adsCompleted: 0, adsRequired: adCount, completed: false, backendVerified: false
  };

  const startResp = await startAdSessionRemote(ymid, currentUser.id, v.id, adCount);
  if (!startResp || !startResp.ok) {
    logSuspicious('ad_session_start_failed', v.id);
    toast('অ্যাড সেশন শুরু হয়নি — আবার চেষ্টা করুন', 'error');
    activeAdSession = null;
    return;
  }

  btnStart.disabled = true;
  btnCoin.disabled = true;

  adArea.innerHTML = `<div class="ad-flow-wrap">
    <div class="ad-flow-head"><span id="adSlotLabel">Ad 1/${adCount}</span><span class="ad-flow-badge">Rewarded</span></div>
    <div class="ad-flow-bar"><div class="ad-flow-fill" id="adFill"></div></div>
    <div class="ad-flow-status" id="adStatus">অ্যাড লোড হচ্ছে…</div>
    <div class="ad-slot-indicator" id="adDots"></div>
    <div id="adCountdownArea"></div>
  </div>`;

  const slotLabel = adArea.querySelector('#adSlotLabel');
  const fill = adArea.querySelector('#adFill');
  const status = adArea.querySelector('#adStatus');
  const dotsEl = adArea.querySelector('#adDots');
  const countdownArea = adArea.querySelector('#adCountdownArea');

  const renderDots = (currentIdx, doneCount) => {
    let html = '';
    for (let i = 0; i < adCount; i++) {
      let cls = 'ad-slot-dot';
      if (i < doneCount) cls += ' done';
      else if (i === currentIdx) cls += ' active';
      html += `<span class="${cls}"></span>`;
    }
    dotsEl.innerHTML = html;
  };

  for (let i = 1; i <= adCount; i++) {
    if (token !== adFlowToken) return;
    slotLabel.textContent = `Ad ${i}/${adCount}`;
    status.textContent = 'বিজ্ঞাপন লোড হচ্ছে…';
    countdownArea.innerHTML = '';
    fill.style.width = '0%';
    renderDots(i - 1, i - 1);

    let monetagOk = false;
    if (typeof window.show_12384297 === 'function') {
      try { await window.show_12384297(); monetagOk = true; }
      catch (e) { console.warn('[Monetag] fail:', e); }
    }
    if (token !== adFlowToken) return;

    status.textContent = monetagOk ? 'বিজ্ঞাপন সম্পন্ন…' : 'অ্যাড চলছে…';
    const duration = monetagOk ? 450 : (1600 + Math.random() * 400);
    const startTime = performance.now();
    await new Promise((resolve) => {
      const tick = () => {
        if (token !== adFlowToken) return resolve();
        const t = Math.min(1, (performance.now() - startTime) / duration);
        fill.style.width = (t * 100).toFixed(2) + '%';
        if (t >= 1) return resolve();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    if (token !== adFlowToken) return;

    if (document.hidden && Math.random() < 0.25) {
      status.textContent = 'সন্দেহজনক আচরণ — আবার চেষ্টা করুন';
      toast('সন্দেহজনক আচরণ', 'error');
      logSuspicious('tab_switch_during_ad', v.id);
      adFlowToken++;
      return;
    }

    await notifyAdViewedRemote(ymid, i);
    trackUserEvent('ad', { videoId: v.id });
    if (activeAdSession) activeAdSession.adsCompleted++;
    renderDots(-1, i);

    if (i < adCount) {
      status.textContent = 'অ্যাড সম্পন্ন · অপেক্ষা করুন…';
      const ok = await runInterAdCountdown(countdownArea, interDelay, token);
      if (!ok || token !== adFlowToken) return;
    }
  }

  if (token !== adFlowToken) return;
  status.textContent = 'যাচাই করা হচ্ছে…';
  const verifyResp = await verifyAdSessionRemote(ymid);
  if (!verifyResp || !verifyResp.ok || !verifyResp.verified) {
    logSuspicious('ad_session_verify_failed', v.id);
    toast('অ্যাড যাচাই ব্যর্থ', 'error');
    activeAdSession = null;
    return;
  }

  if (activeAdSession) { activeAdSession.completed = true; activeAdSession.backendVerified = true; }
  trackUserEvent('unlock', { videoId: v.id, videoTitle: v.title });

  adArea.innerHTML = `<div class="reward-unlocked-box mt-2"><span class="unlock-check">✅</span> আনলক হয়েছে</div>
    <div class="modal-actions">
      <button class="btn-primary" type="button" id="btnDeliverVideo">${esc(state.settings.buttonLabels.unlock)}</button>
    </div>`;

  adArea.querySelector('#btnDeliverVideo').addEventListener('click', async () => {
    if (guardBan()) return;
    popModal(modalRoot);
    await deliverVideoItem(v, { viaAds: true, ymid });
  });
}

async function deliverVideoItem(videoItem, options) {
  if (guardBan()) return;
  options = options || {};
  if (!videoItem) return toast('ভিডিও পাওয়া যায়নি', 'error');

  if (options.viaAds) {
    if (!activeAdSession
        || activeAdSession.videoId !== videoItem.id
        || !activeAdSession.completed
        || !activeAdSession.backendVerified
        || activeAdSession.adsCompleted < activeAdSession.adsRequired) {
      logSuspicious('bypass_ad_unlock', videoItem.id);
      toast('সব অ্যাড সম্পূর্ণ করুন', 'error');
      return;
    }
  }

  const ymid = options.ymid || '';
  const result = await createUnlockToken(currentUser.id, videoItem, ymid);
  if (!result.stored) {
    return toast('টোকেন রেজিস্ট্রেশন ব্যর্থ — বট সার্ভার চালু করুন', 'error');
  }
  openTelegramLink(`https://t.me/${BOT_2_USERNAME}?start=${encodeURIComponent(result.token)}`);

  videoItem.views = (Number(videoItem.views) || 0) + 1;
  trackUserEvent('view', { videoId: videoItem.id });
  toast('বট ২-এ পাঠানো হচ্ছে…', 'success');
  if (options.viaAds) activeAdSession = null;
}

function openEarnCoinsModal() {
  if (guardBan()) return;
  pushModal({
    title: 'কয়েন আয় করুন',
    bodyHTML: `<p class="modal-sub">একটি অ্যাড দেখে <b>${state.settings.coinsPerAd}</b> কয়েন আয় করুন।</p>
      <div id="earnAdArea"></div>
      <div class="modal-actions"><button class="btn-primary" type="button" id="btnEarnStart">অ্যাড দেখুন</button></div>`,
    onMount: (box) => {
      const area = box.querySelector('#earnAdArea');
      const btn = box.querySelector('#btnEarnStart');
      btn.addEventListener('click', async () => {
        if (guardBan()) return;
        btn.disabled = true;
        const token = ++adFlowToken;
        let monetagOk = false;
        if (typeof window.show_12384297 === 'function') {
          area.innerHTML = `<div class="ad-flow-wrap"><div class="ad-flow-head"><span>Ad</span><span class="ad-flow-badge">Rewarded</span></div><div class="ad-flow-status">লোড হচ্ছে…</div></div>`;
          try { await window.show_12384297(); monetagOk = true; }
          catch (e) { console.warn('[Monetag] fail:', e); }
        }
        if (token !== adFlowToken) return;
        area.innerHTML = `<div class="ad-flow-wrap"><div class="ad-flow-head"><span>Ad</span><span class="ad-flow-badge">Rewarded</span></div><div class="ad-flow-bar"><div class="ad-flow-fill" id="earnFill"></div></div><div class="ad-flow-status">${monetagOk ? 'সম্পন্ন…' : 'চলছে…'}</div></div>`;
        const fill = area.querySelector('#earnFill');
        const start = performance.now();
        const dur = monetagOk ? 450 : 1500;
        await new Promise(resolve => {
          const tick = () => {
            if (token !== adFlowToken) return resolve();
            const t = Math.min(1, (performance.now() - start) / dur);
            fill.style.width = (t * 100) + '%';
            if (t >= 1) return resolve();
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        if (token !== adFlowToken) return;
        const reward = Number(state.settings.coinsPerAd) || 0;
        setUserCoins(getUserCoins() + reward);
        trackUserEvent('ad', { source: 'earn' });
        renderHeader();
        if (currentTab === 'reward') renderReward();
        if (currentTab === 'settings') renderSettings();
        toast(`+${reward} কয়েন`, 'success');
        btn.disabled = false;
        area.innerHTML = `<div class="reward-unlocked-box"><span class="unlock-check">✅</span> +${reward} কয়েন যোগ হয়েছে</div>`;
      });
    }
  });
}

function openAdminHub() {
  if (!isAdminNow()) return;
  const pendingCount = state.videos.filter(v => !v.published).length;
  const opts = [
    { key: 'dashboard', ico: '📊', label: 'ড্যাশবোর্ড' },
    { key: 'upload', ico: '⬆️', label: 'ভিডিও আপলোড' },
    { key: 'pending', ico: '📝', label: `পেন্ডিং ভিডিও (${pendingCount})` },
    { key: 'manage', ico: '🎬', label: 'ভিডিও ম্যানেজ' },
    { key: 'channelMgmt', ico: '📡', label: 'চ্যানেল ও ব্যাকআপ' },
    { key: 'channelPost', ico: '📤', label: 'চ্যানেল পোস্ট ও বাটন' },
    { key: 'rewards', ico: '🎁', label: 'রিওয়ার্ড সেটিংস' },
    { key: 'coinsAds', ico: '⚙️', label: 'কয়েন ও অ্যাড' },
    { key: 'autoDelete', ico: '🕒', label: 'অটো-ডিলিট ও সুরক্ষা' },
    { key: 'userDetail', ico: '👤', label: 'ইউজার ডিটেইল' },
    { key: 'bans', ico: '🛡️', label: 'ব্যান ম্যানেজমেন্ট' },
    { key: 'fakeUsers', ico: '👥', label: 'ফেক ইউজার ও ভিউ' },
    { key: 'categories', ico: '🏷️', label: 'ক্যাটাগরি' },
    { key: 'labels', ico: '🔤', label: 'বাটন নাম' },
    { key: 'system', ico: '🛠️', label: 'সিস্টেম কন্ট্রোল' }
  ];
  const gridHTML = opts.map(o => `<button class="admin-hub-btn" type="button" data-admin-page="${o.key}">
    <span class="admin-hub-ico">${o.ico}</span><span class="admin-hub-label">${o.label}</span></button>`).join('');
  const el = pushOverlay(`${overlayHeaderHTML('Admin Hub')}<div class="admin-hub-grid">${gridHTML}</div>`);
  el.querySelectorAll('[data-admin-page]').forEach(btn => btn.addEventListener('click', () => openAdminPage(btn.dataset.adminPage)));
}

function openAdminPage(key) {
  if (!isAdminNow()) return;
  switch (key) {
    case 'dashboard': return adminDashboard();
    case 'upload': return adminUpload();
    case 'pending': return adminPending();
    case 'manage': return adminManage();
    case 'channelMgmt': return adminChannelMgmt();
    case 'channelPost': return adminChannelPost();
    case 'rewards': return adminRewards();
    case 'coinsAds': return adminCoinsAds();
    case 'autoDelete': return adminAutoDelete();
    case 'userDetail': return adminUserDetail();
    case 'bans': return adminBans();
    case 'fakeUsers': return adminFake();
    case 'categories': return adminCategories();
    case 'labels': return adminLabels();
    case 'system': return adminSystemControl();
  }
}

function adminDashboard() {
  const a = state.analytics;
  const realUsers = getRealUserCount();
  const revenue = a.totalAdsWatched * 0.02;
  const stats = state.userStats || {};
  const totalUnlocked = Object.values(stats).reduce((s, u) => s + (Array.isArray(u.unlockedVideos) ? u.unlockedVideos.length : 0), 0);
  const totalSusp = Object.values(stats).reduce((s, u) => s + (Number(u.suspiciousAttempts) || 0), 0);
  const publishedCount = state.videos.filter(v => v.published).length;
  const draftCount = state.videos.filter(v => !v.published).length;
  const totalVideoRefs = state.videos.reduce((s, v) => s + (Array.isArray(v.videoRefs) ? v.videoRefs.length : 0), 0);

  pushOverlay(`${overlayHeaderHTML('ড্যাশবোর্ড')}
    <div class="admin-stats-grid">
      <div class="admin-stat"><span class="as-label">রিয়েল ইউজার</span><span class="as-value">${realUsers}</span></div>
      <div class="admin-stat"><span class="as-label">আইটেম</span><span class="as-value">${state.videos.length}</span></div>
      <div class="admin-stat"><span class="as-label">প্রকাশিত</span><span class="as-value">${publishedCount}</span></div>
      <div class="admin-stat"><span class="as-label">ড্রাফট</span><span class="as-value">${draftCount}</span></div>
      <div class="admin-stat"><span class="as-label">মোট ভিডিও ফাইল</span><span class="as-value">${totalVideoRefs}</span></div>
      <div class="admin-stat"><span class="as-label">অ্যাড দেখা</span><span class="as-value">${a.totalAdsWatched}</span></div>
      <div class="admin-stat"><span class="as-label">মোট আনলক</span><span class="as-value">${a.totalUnlocks}</span></div>
      <div class="admin-stat"><span class="as-label">ভিডিও ভিউ</span><span class="as-value">${a.totalVideosViewed}</span></div>
      <div class="admin-stat"><span class="as-label">আনুমানিক আয়</span><span class="as-value">$${revenue.toFixed(2)}</span></div>
    </div>
    <div class="admin-card mt-3">
      <h4 class="admin-section-title">সারসংক্ষেপ</h4>
      <p class="modal-sub" style="margin:0">ক্যাটাগরি: <b>${state.categories.length}</b> · রিওয়ার্ড: <b>${state.rewards.length}</b> · ব্যান: <b>${state.bannedUsers.length}</b></p>
    </div>
    <div class="admin-card mt-3">
      <h4 class="admin-section-title">নিরাপত্তা</h4>
      <p class="modal-sub" style="margin:0 0 6px">আনলকড ভিডিও রেকর্ড: <b>${totalUnlocked}</b></p>
      <p class="modal-sub" style="margin:0">সন্দেহজনক: <b style="color:${totalSusp>0?'#DC2626':'#16A34A'}">${totalSusp}</b></p>
    </div>`);
}

function adminUpload() {
  const catOpts = state.categories.filter(c => c !== 'সব').map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  const apiKeyVal = esc(state.settings.imgbbApiKey || DEFAULT_IMGBB_API_KEY);

  pushOverlay(`${overlayHeaderHTML('ভিডিও আপলোড')}
    <div class="admin-card" style="background:#EFF6FF;border-color:#BFDBFE;">
      <h4 class="admin-section-title">💡 বাল্ক আপলোডের জন্য</h4>
      <p class="modal-sub" style="margin:0 0 8px;font-size:12px;line-height:1.5;">
        <b>Bot 2 (@FileStoragebdbot)</b> এ ভিডিও পাঠান (একটা বা একাধিক ভিডিও একসাথে/মিডিয়া গ্রুপ)। সব ভিডিও স্বয়ংক্রিয়ভাবে সেভ হয়ে <b>পেন্ডিং ভিডিও</b> তে চলে যাবে। তারপর এখানে টাইটেল/থাম্বনেইল/সেটিংস দিয়ে প্রকাশ করুন।
      </p>
    </div>
    <div class="admin-card">
      <h4 class="admin-section-title">ম্যানুয়ালি ভিডিও যোগ করুন</h4>
      <div class="admin-field"><label>শিরোনাম</label><input type="text" id="upTitle" placeholder="ভিডিওর শিরোনাম"></div>
      <div class="admin-field"><label>বর্ণনা (ঐচ্ছিক)</label><input type="text" id="upDesc" placeholder="সংক্ষিপ্ত বর্ণনা"></div>
      <div class="admin-field">
        <label>থাম্বনেইল</label>
        <div class="imgbb-block">
          <div class="imgbb-actions">
            <button type="button" class="btn-secondary" id="btnPickGallery">🖼️ গ্যালারি থেকে</button>
            <input type="file" id="upGalleryInput" accept="image/*" style="display:none">
          </div>
          <div class="imgbb-status" id="upUploadStatus"></div>
          <div class="imgbb-preview" id="upThumbPreview"></div>
          <details class="imgbb-config-details">
            <summary>ImgBB কনফিগ / সরাসরি URL</summary>
            <label class="config-label">ImgBB API Key</label>
            <input type="text" id="upImgbbApiKey" value="${apiKeyVal}">
            <label class="config-label">অথবা সরাসরি থাম্বনেইল URL</label>
            <input type="url" id="upThumb" placeholder="https://...">
          </details>
        </div>
      </div>
      <div class="admin-field">
        <label>প্রাইভেট চ্যানেল মেসেজ লিংক / ID / file_id</label>
        <input type="text" id="upMsg" placeholder="BAAC... অথবা https://t.me/c/.../123 অথবা 123">
      </div>
      <div class="admin-field"><label>ক্যাটাগরি</label><select id="upCat">${catOpts}</select></div>
      <div class="admin-field"><label>ম্যানুয়াল ভিউ</label><input type="number" id="upViews" min="0" value="0"></div>
      <div class="admin-field"><label>অ্যাড সংখ্যা (খালি = ডিফল্ট, 1-12)</label><input type="number" id="upAdCount" min="0" max="12" placeholder="ডিফল্ট"></div>
      <div class="admin-field"><label><input type="checkbox" id="upFreeNoAd" style="width:auto;margin-right:6px;"> Ad ছাড়া ফ্রি</label></div>
      <div class="admin-field"><label><input type="checkbox" id="upFeatured" style="width:auto;margin-right:6px;"> বিশেষ ভিডিও (সবার ওপরে)</label></div>
      <div class="admin-field"><label><input type="checkbox" id="upPublished" style="width:auto;margin-right:6px;"> প্রকাশিত (ইউজাররা দেখবে)</label></div>
      <div class="admin-field"><label><input type="checkbox" id="upAutoPost" ${state.settings.autoPostToBot1 ? 'checked' : ''} style="width:auto;margin-right:6px;"> চ্যানেলে অটো পোস্ট</label></div>
      <button class="btn-primary" type="button" id="btnUpload">ভিডিও আপলোড করুন</button>
      <div class="admin-status-msg" id="upStatus"></div>
    </div>`, {
    onMount: (root) => {
      const btnPick = root.querySelector('#btnPickGallery');
      const fileInput = root.querySelector('#upGalleryInput');
      const uploadStatus = root.querySelector('#upUploadStatus');
      const previewEl = root.querySelector('#upThumbPreview');
      const apiKeyInput = root.querySelector('#upImgbbApiKey');
      const thumbInput = root.querySelector('#upThumb');

      btnPick.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        uploadStatus.textContent = '⏳ আপলোড হচ্ছে…';
        uploadStatus.className = 'imgbb-status uploading';
        previewEl.innerHTML = '';
        try {
          const url = await uploadThumbnailToImgBB(file, apiKeyInput.value, state.settings.imgbbApiUrl);
          thumbInput.value = url;
          previewEl.innerHTML = `<img src="${esc(url)}" alt="Thumbnail">`;
          uploadStatus.textContent = '✅ সফল';
          uploadStatus.className = 'imgbb-status success';
        } catch (err) {
          uploadStatus.textContent = '❌ ' + (err && err.message ? err.message : 'ব্যর্থ');
          uploadStatus.className = 'imgbb-status error';
        }
      });
      thumbInput.addEventListener('input', () => {
        const url = thumbInput.value.trim();
        if (url && /^https?:\/\//i.test(url)) previewEl.innerHTML = `<img src="${esc(url)}" alt="Thumbnail">`;
        else previewEl.innerHTML = '';
      });

      root.querySelector('#btnUpload').addEventListener('click', async () => {
        const status = root.querySelector('#upStatus');
        status.className = 'admin-status-msg';
        const title = root.querySelector('#upTitle').value.trim();
        const desc = root.querySelector('#upDesc').value.trim();
        const thumb = root.querySelector('#upThumb').value.trim();
        const msgRaw = root.querySelector('#upMsg').value.trim();
        const cat = root.querySelector('#upCat').value;
        const views = parseInt(root.querySelector('#upViews').value, 10) || 0;
        const adCountRaw = root.querySelector('#upAdCount').value.trim();
        const adCountParsed = adCountRaw ? parseInt(adCountRaw, 10) : null;
        const adCount = (Number.isFinite(adCountParsed) && adCountParsed >= 0) ? adCountParsed : null;
        const freeNoAd = !!root.querySelector('#upFreeNoAd').checked;
        const featured = !!root.querySelector('#upFeatured').checked;
        const published = !!root.querySelector('#upPublished').checked;
        const autoPost = !!root.querySelector('#upAutoPost').checked;

        if (!title) { status.textContent = 'শিরোনাম দিন'; status.classList.add('err'); return; }
        if (!msgRaw) { status.textContent = 'মেসেজ লিংক দিন'; status.classList.add('err'); return; }
        const parsed = parseVideoRef(msgRaw);
        if (parsed.type === 'none' || parsed.type === 'invalid') {
          status.textContent = 'অবৈধ ভিডিও রেফারেন্স'; status.classList.add('err'); return;
        }

        const newV = normalizeVideo({
          id: uid('v'), title, description: desc, thumbnail: thumb,
          videoRefs: [{ refType: parsed.type, refValue: parsed.value, messageId: parsed.type === 'message_id' ? parsed.value : null, fileId: parsed.type === 'file_id' ? parsed.value : '' }],
          category: cat, views, adCount, freeNoAd, featured, published, posted: false,
          createdAt: Date.now()
        });
        state.videos.unshift(newV);
        saveState();
        status.textContent = published ? '✅ প্রকাশিত!' : '✅ ড্রাফট হিসেবে সেভ হয়েছে';
        status.classList.add('ok');

        if (autoPost && published) {
          try { await postVideoToBot1(newV, {}); newV.posted = true; saveState(); }
          catch (err) { status.textContent = '⚠️ পোস্ট ব্যর্থ: ' + (err.message || ''); status.classList.remove('ok'); status.classList.add('err'); }
        }

        root.querySelector('#upTitle').value = '';
        root.querySelector('#upDesc').value = '';
        root.querySelector('#upThumb').value = '';
        root.querySelector('#upMsg').value = '';
        root.querySelector('#upViews').value = '0';
        root.querySelector('#upAdCount').value = '';
        root.querySelector('#upFreeNoAd').checked = false;
        root.querySelector('#upFeatured').checked = false;
        root.querySelector('#upPublished').checked = false;
        root.querySelector('#upThumbPreview').innerHTML = '';
        root.querySelector('#upUploadStatus').textContent = '';
        root.querySelector('#upGalleryInput').value = '';
        if (currentTab === 'home') renderHome();
      });
    }
  });
}

async function postVideoToBot1(video, options) {
  options = options || {};
  if (!video) throw new Error('Video required');
  const photoUrl = (options.photoUrl || video.thumbnail || '').trim();
  if (!photoUrl) throw new Error('থাম্বনেইল নেই');

  const caption = (options.caption !== undefined && options.caption !== null) ? String(options.caption) : '🎬 ' + String(video.title || '');
  const buttons = [];
  buttons.push({ text: '🎬 ভিডিও দেখুন', url: `${MINI_APP_DIRECT_LINK}?startapp=vid_${video.id}` });
  buttons.push({ text: '🚀 অ্যাপ খুলুন', url: `${MINI_APP_DIRECT_LINK}?startapp=home` });

  if (Array.isArray(options.customButtons)) {
    options.customButtons.forEach(cb => {
      const t = String((cb && cb.text) || '').trim();
      const u = String((cb && cb.url) || '').trim();
      if (t && u && /^https?:\/\//i.test(u)) buttons.push({ text: t, url: u });
    });
  }

  const chatIds = [];
  if (state.settings.postChannelId) chatIds.push(Number(state.settings.postChannelId));
  if (Array.isArray(state.settings.additionalPostChannels)) {
    state.settings.additionalPostChannels.forEach(c => {
      if (c && c.id) {
        const n = Number(c.id);
        if (Number.isFinite(n) && !chatIds.includes(n)) chatIds.push(n);
      }
    });
  }
  if (chatIds.length === 0) chatIds.push(DEFAULT_POST_CHANNEL_ID);

  const res = await fetch(BOT_SERVER_URL + '/send-post', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      photo_url: photoUrl, caption, buttons, chat_ids: chatIds
    })
  });
  let payload = null;
  try { payload = await res.json(); } catch (e) { payload = null; }
  if (!res.ok || !payload || !payload.ok) {
    throw new Error((payload && payload.error) || ('HTTP ' + res.status));
  }
  return payload;
}

function adminPending() {
  const pending = state.videos.filter(v => !v.published);
  const renderList = () => pending.length === 0
    ? `<div class="empty-state"><div class="empty-ico">📝</div><div>কোন ড্রাফট নেই</div></div>`
    : pending.map(v => {
        const count = Array.isArray(v.videoRefs) ? v.videoRefs.length : 0;
        return `<div class="pending-item" data-vid="${esc(v.id)}">
          <div class="pending-thumb">${v.thumbnail ? `<img src="${esc(v.thumbnail)}" alt="">` : '🎬'}</div>
          <div class="pending-info">
            <div class="pending-title">${esc(v.title || 'শিরোনামহীন')}</div>
            <div class="pending-sub">${esc(v.category)} · <span class="batch-count-badge">📦 ${toBnDigits(count)} ভিডিও</span></div>
            <div class="pending-sub">${formatWhen(v.createdAt)}</div>
          </div>
          <div class="pending-actions">
            <button class="admin-mini-btn primary" type="button" data-edit-pending="${esc(v.id)}">✏️ এডিট</button>
            <button class="admin-mini-btn danger" type="button" data-del-pending="${esc(v.id)}">🗑️</button>
          </div>
        </div>`;
      }).join('');

  pushOverlay(`${overlayHeaderHTML('পেন্ডিং ভিডিও')}
    <div class="admin-card">
      <p class="modal-sub" style="margin:0 0 10px">Bot 2 তে পাঠানো ভিডিও এখানে ড্রাফট হিসেবে দেখা যাবে। এডিট করে প্রকাশ করুন।</p>
      <div id="pendingList">${renderList()}</div>
    </div>`, {
    onMount: (root) => {
      const listEl = root.querySelector('#pendingList');
      listEl.addEventListener('click', (e) => {
        const editBtn = e.target.closest('[data-edit-pending]');
        if (editBtn) { openPendingEditor(editBtn.dataset.editPending); return; }
        const delBtn = e.target.closest('[data-del-pending]');
        if (delBtn) {
          if (!confirm('ডিলিট?')) return;
          state.videos = state.videos.filter(x => x.id !== delBtn.dataset.delPending);
          saveState();
          listEl.innerHTML = renderList();
          toast('ডিলিট', 'success');
        }
      });
    }
  });
}

function openPendingEditor(videoId) {
  const v = state.videos.find(x => x.id === videoId);
  if (!v) return toast('পাওয়া যায়নি', 'error');
  const catOpts = state.categories.filter(c => c !== 'সব').map(c => `<option value="${esc(c)}" ${c === v.category ? 'selected' : ''}>${esc(c)}</option>`).join('');
  const count = Array.isArray(v.videoRefs) ? v.videoRefs.length : 0;
  const apiKeyVal = esc(state.settings.imgbbApiKey || DEFAULT_IMGBB_API_KEY);

  pushOverlay(`${overlayHeaderHTML('ভিডিও এডিট')}
    <div class="admin-card">
      <p class="modal-sub" style="margin:0 0 10px"><span class="batch-count-badge">📦 ${toBnDigits(count)} ভিডিও</span></p>
      <div class="admin-field"><label>শিরোনাম</label><input type="text" id="peTitle" value="${esc(v.title)}"></div>
      <div class="admin-field"><label>বর্ণনা</label><input type="text" id="peDesc" value="${esc(v.description || '')}"></div>
      <div class="admin-field">
        <label>থাম্বনেইল</label>
        <div class="imgbb-block">
          <div class="imgbb-actions">
            <button type="button" class="btn-secondary" id="peBtnPick">🖼️ গ্যালারি</button>
            <input type="file" id="peGalleryInput" accept="image/*" style="display:none">
          </div>
          <div class="imgbb-status" id="peUploadStatus"></div>
          <div class="imgbb-preview" id="peThumbPreview">${v.thumbnail ? `<img src="${esc(v.thumbnail)}" alt="">` : ''}</div>
          <details class="imgbb-config-details">
            <summary>ImgBB কনফিগ / URL</summary>
            <label class="config-label">ImgBB API Key</label>
            <input type="text" id="peImgbbApiKey" value="${apiKeyVal}">
            <label class="config-label">অথবা URL</label>
            <input type="url" id="peThumb" value="${esc(v.thumbnail)}">
          </details>
        </div>
      </div>
      <div class="admin-field"><label>ক্যাটাগরি</label><select id="peCat">${catOpts}</select></div>
      <div class="admin-field"><label>ম্যানুয়াল ভিউ</label><input type="number" id="peViews" min="0" value="${Number(v.views) || 0}"></div>
      <div class="admin-field"><label>অ্যাড সংখ্যা (1-12)</label><input type="number" id="peAdCount" min="0" max="12" value="${v.adCount === null ? '' : v.adCount}" placeholder="ডিফল্ট"></div>
      <div class="admin-field"><label><input type="checkbox" id="peFree" ${v.freeNoAd ? 'checked' : ''} style="width:auto;margin-right:6px;"> Ad ছাড়া ফ্রি</label></div>
      <div class="admin-field"><label><input type="checkbox" id="peFeatured" ${v.featured ? 'checked' : ''} style="width:auto;margin-right:6px;"> ফিচার্ড</label></div>
      <div class="admin-field"><label><input type="checkbox" id="peAutoPost" style="width:auto;margin-right:6px;"> প্রকাশের পর চ্যানেলে পোস্ট</label></div>
      <button class="btn-primary" type="button" id="btnSavePublish">✅ প্রকাশ করুন</button>
      <button class="btn-secondary mt-2" type="button" id="btnSaveDraft">💾 ড্রাফট সেভ</button>
      <button class="btn-danger mt-2" type="button" id="btnDeleteItem" style="padding:11px;border-radius:10px;border:none;cursor:pointer;font-size:13px;font-weight:700;color:#fff;width:100%;">🗑️ ডিলিট</button>
      <div class="admin-status-msg" id="peStatus"></div>
    </div>`, {
    onMount: (root) => {
      const btnPick = root.querySelector('#peBtnPick');
      const fileInput = root.querySelector('#peGalleryInput');
      const uploadStatus = root.querySelector('#peUploadStatus');
      const previewEl = root.querySelector('#peThumbPreview');
      const apiKeyInput = root.querySelector('#peImgbbApiKey');
      const thumbInput = root.querySelector('#peThumb');
      const status = root.querySelector('#peStatus');

      btnPick.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        uploadStatus.textContent = '⏳ আপলোড…';
        uploadStatus.className = 'imgbb-status uploading';
        try {
          const url = await uploadThumbnailToImgBB(file, apiKeyInput.value, state.settings.imgbbApiUrl);
          thumbInput.value = url;
          previewEl.innerHTML = `<img src="${esc(url)}" alt="">`;
          uploadStatus.textContent = '✅ সফল';
          uploadStatus.className = 'imgbb-status success';
        } catch (err) {
          uploadStatus.textContent = '❌ ' + (err.message || 'ব্যর্থ');
          uploadStatus.className = 'imgbb-status error';
        }
      });
      thumbInput.addEventListener('input', () => {
        const u = thumbInput.value.trim();
        if (u && /^https?:\/\//i.test(u)) previewEl.innerHTML = `<img src="${esc(u)}" alt="">`;
        else previewEl.innerHTML = '';
      });

      const save = (published) => {
        status.className = 'admin-status-msg';
        const title = root.querySelector('#peTitle').value.trim();
        if (!title) { status.textContent = 'শিরোনাম দিন'; status.classList.add('err'); return; }
        const desc = root.querySelector('#peDesc').value.trim();
        const thumb = root.querySelector('#peThumb').value.trim();
        const cat = root.querySelector('#peCat').value;
        const views = parseInt(root.querySelector('#peViews').value, 10) || 0;
        const acRaw = root.querySelector('#peAdCount').value.trim();
        const acP = acRaw ? parseInt(acRaw, 10) : null;
        const ac = (Number.isFinite(acP) && acP >= 0 && acP <= 12) ? acP : null;
        const free = !!root.querySelector('#peFree').checked;
        const feat = !!root.querySelector('#peFeatured').checked;
        const autoPost = !!root.querySelector('#peAutoPost').checked;

        v.title = title; v.description = desc; v.thumbnail = thumb;
        v.category = cat; v.views = views; v.adCount = ac;
        v.freeNoAd = free; v.featured = feat;
        v.published = published;
        saveState();
        status.textContent = published ? '✅ প্রকাশিত!' : '✅ ড্রাফট';
        status.classList.add('ok');

        if (autoPost && published && !v.posted) {
          postVideoToBot1(v, {}).then(() => { v.posted = true; saveState(); }).catch(err => console.warn('post failed', err));
        }
        if (currentTab === 'home') renderHome();
        setTimeout(() => { popOverlay(); }, 500);
      };

      root.querySelector('#btnSavePublish').addEventListener('click', () => save(true));
      root.querySelector('#btnSaveDraft').addEventListener('click', () => save(false));
      root.querySelector('#btnDeleteItem').addEventListener('click', () => {
        if (!confirm('ডিলিট করবেন?')) return;
        state.videos = state.videos.filter(x => x.id !== v.id);
        saveState();
        popOverlay();
        popOverlay();
        adminPending();
        if (currentTab === 'home') renderHome();
      });
    }
  });
}

function adminManage() {
  const render = () => state.videos.filter(v => v.published).map(v => `<div class="admin-list-row stacked">
    <div class="row-main">
      <span class="row-title">${esc(v.title)}</span>
      <span class="row-sub">${esc(v.category)} · ${v.featured ? '⭐' : ''} · ${(v.videoRefs || []).length} ভিডিও · ${v.freeNoAd ? '🆓 ফ্রি' : '🎬 ' + getVideoAdCount(v) + ' অ্যাড'}</span>
    </div>
    <div class="row-edit-actions">
      <button class="admin-mini-btn ${v.featured ? 'active' : ''}" type="button" data-pin="${esc(v.id)}">${v.featured ? '⭐' : '☆'}</button>
      <button class="admin-mini-btn" type="button" data-unpub="${esc(v.id)}">📝 আনপাবলিশ</button>
      <button class="admin-mini-btn danger" type="button" data-del="${esc(v.id)}">ডিলিট</button>
    </div>
  </div>`).join('') || `<div class="empty-state">কোন প্রকাশিত ভিডিও নেই</div>`;

  pushOverlay(`${overlayHeaderHTML('ভিডিও ম্যানেজ')}
    <div class="admin-card"><div id="manageList">${render()}</div></div>`, {
    onMount: (root) => {
      const listEl = root.querySelector('#manageList');
      listEl.addEventListener('click', (e) => {
        const pinBtn = e.target.closest('[data-pin]');
        if (pinBtn) { const v = state.videos.find(x => x.id === pinBtn.dataset.pin); if (v) { v.featured = !v.featured; saveState(); listEl.innerHTML = render(); if (currentTab === 'home') renderHome(); } return; }
        const unpubBtn = e.target.closest('[data-unpub]');
        if (unpubBtn) { const v = state.videos.find(x => x.id === unpubBtn.dataset.unpub); if (v) { v.published = false; saveState(); listEl.innerHTML = render(); if (currentTab === 'home') renderHome(); } return; }
        const delBtn = e.target.closest('[data-del]');
        if (delBtn) { if (!confirm('ডিলিট?')) return; state.videos = state.videos.filter(x => x.id !== delBtn.dataset.del); saveState(); listEl.innerHTML = render(); if (currentTab === 'home') renderHome(); }
      });
    }
  });
}

function adminChannelMgmt() {
  const s = state.settings;
  const renderAdditional = () => (s.additionalPostChannels || []).map((c, idx) => `
    <div class="channel-backup-row">
      <div class="cb-main">
        <div class="cb-id">ID: ${esc(String(c.id))}</div>
        <div class="cb-link">${esc(c.link || '—')}</div>
      </div>
      <button class="admin-mini-btn danger" type="button" data-remove-channel="${idx}">✕</button>
    </div>`).join('') || `<div class="empty-state" style="padding:16px;font-size:12px;">কোন ব্যাকআপ চ্যানেল নেই</div>`;

  pushOverlay(`${overlayHeaderHTML('চ্যানেল ও ব্যাকআপ')}
    <div class="admin-card">
      <h4 class="admin-section-title">প্রাইমারি পোস্ট চ্যানেল</h4>
      <div class="admin-field"><label>Channel ID</label><input type="text" id="chPrimaryId" value="${esc(String(s.postChannelId || DEFAULT_POST_CHANNEL_ID))}"></div>
      <div class="admin-field"><label>Channel Link</label><input type="url" id="chPrimaryLink" value="${esc(s.postChannelLink || DEFAULT_POST_CHANNEL_LINK)}"></div>
      <p class="modal-sub" style="margin:0 0 10px;font-size:11px;">💡 চ্যানেল ব্যান হলে: নতুন চ্যানেল + @Daily_Viral_ClipsBot কে অ্যাডমিন → এখানে নতুন ID সেভ।</p>
      <button class="btn-primary" type="button" id="btnSavePrimary">সেভ</button>
      <div class="admin-status-msg" id="chPrimaryStatus"></div>
    </div>
    <div class="admin-card mt-3">
      <h4 class="admin-section-title">ব্যাকআপ চ্যানেল (একসাথে পোস্ট হবে)</h4>
      <div id="additionalList">${renderAdditional()}</div>
      <div class="admin-field mt-2"><label>নতুন চ্যানেল ID</label><input type="text" id="newChId" placeholder="-100xxxxxxxxx"></div>
      <div class="admin-field"><label>নতুন চ্যানেল লিংক</label><input type="url" id="newChLink" placeholder="https://t.me/..."></div>
      <button class="btn-secondary" type="button" id="btnAddChannel">➕ যোগ করুন</button>
      <div class="admin-status-msg" id="addChStatus"></div>
    </div>
    <div class="admin-card mt-3">
      <h4 class="admin-section-title">চ্যানেল টেস্ট ও রিপোস্ট</h4>
      <button class="btn-secondary" type="button" id="btnTestChannel" style="margin-bottom:8px">🔍 চ্যানেল কানেকশন টেস্ট</button>
      <button class="btn-secondary" type="button" id="btnRepostAll">🔁 নতুন চ্যানেলে সব ভিডিও রিপোস্ট</button>
      <div class="admin-status-msg" id="chanTestStatus"></div>
    </div>`, {
    onMount: (root) => {
      const priStatus = root.querySelector('#chPrimaryStatus');
      const addStatus = root.querySelector('#addChStatus');
      const testStatus = root.querySelector('#chanTestStatus');
      const listEl = root.querySelector('#additionalList');

      root.querySelector('#btnSavePrimary').addEventListener('click', () => {
        const idRaw = root.querySelector('#chPrimaryId').value.trim();
        const linkRaw = root.querySelector('#chPrimaryLink').value.trim();
        priStatus.className = 'admin-status-msg';
        if (!idRaw) { priStatus.textContent = 'Channel ID দিন'; priStatus.classList.add('err'); return; }
        const n = Number(idRaw);
        if (!Number.isFinite(n)) { priStatus.textContent = 'সঠিক নিউমেরিক ID'; priStatus.classList.add('err'); return; }
        s.postChannelId = n;
        if (linkRaw) s.postChannelLink = linkRaw;
        saveState();
        priStatus.textContent = 'সেভ'; priStatus.classList.add('ok');
        toast('সেভ', 'success');
      });

      root.querySelector('#btnAddChannel').addEventListener('click', () => {
        const idRaw = root.querySelector('#newChId').value.trim();
        const linkRaw = root.querySelector('#newChLink').value.trim();
        addStatus.className = 'admin-status-msg';
        if (!idRaw) { addStatus.textContent = 'ID দিন'; addStatus.classList.add('err'); return; }
        const n = Number(idRaw);
        if (!Number.isFinite(n)) { addStatus.textContent = 'সঠিক ID'; addStatus.classList.add('err'); return; }
        if (!Array.isArray(s.additionalPostChannels)) s.additionalPostChannels = [];
        if (s.additionalPostChannels.some(c => Number(c.id) === n)) { addStatus.textContent = 'আগে থেকেই আছে'; addStatus.classList.add('err'); return; }
        s.additionalPostChannels.push({ id: n, link: linkRaw || '', label: '' });
        saveState();
        root.querySelector('#newChId').value = '';
        root.querySelector('#newChLink').value = '';
        addStatus.textContent = 'যোগ হয়েছে'; addStatus.classList.add('ok');
        listEl.innerHTML = renderAdditional();
        if (currentTab === 'settings') renderSettings();
      });

      listEl.addEventListener('click', (e) => {
        const rm = e.target.closest('[data-remove-channel]');
        if (!rm) return;
        const idx = parseInt(rm.dataset.removeChannel, 10);
        if (!Number.isFinite(idx)) return;
        s.additionalPostChannels.splice(idx, 1);
        saveState();
        listEl.innerHTML = renderAdditional();
      });

      root.querySelector('#btnTestChannel').addEventListener('click', async () => {
        testStatus.className = 'admin-status-msg';
        testStatus.textContent = '⏳ টেস্ট চলছে…';
        testStatus.classList.add('ok');
        try {
          const res = await fetch(BOT_SERVER_URL + '/test-channel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ channel_id: Number(s.postChannelId || DEFAULT_POST_CHANNEL_ID) })
          });
          let payload = null;
          try { payload = await res.json(); } catch (e) { payload = null; }
          if (res.ok && payload && payload.ok) {
            testStatus.textContent = '✅ কানেকশন সফল';
            testStatus.className = 'admin-status-msg ok';
          } else {
            testStatus.textContent = '❌ ' + ((payload && payload.error) || ('HTTP ' + res.status));
            testStatus.className = 'admin-status-msg err';
          }
        } catch (e) {
          testStatus.textContent = '❌ ' + (e.message || 'ব্যর্থ');
          testStatus.className = 'admin-status-msg err';
        }
      });

      root.querySelector('#btnRepostAll').addEventListener('click', async () => {
        const published = state.videos.filter(v => v.published && v.thumbnail);
        if (published.length === 0) { testStatus.textContent = '⚠️ কোন প্রকাশিত ভিডিও নেই (থাম্বনেইল সহ)'; testStatus.className = 'admin-status-msg err'; return; }
        if (!confirm(`${published.length} টি ভিডিও নতুন চ্যানেলে পোস্ট করবেন?`)) return;
        testStatus.className = 'admin-status-msg ok';
        let success = 0, failed = 0;
        for (let i = 0; i < published.length; i++) {
          testStatus.textContent = `⏳ ${i + 1}/${published.length} পোস্ট হচ্ছে…`;
          try { await postVideoToBot1(published[i], {}); success++; }
          catch (err) { failed++; }
          await sleep(400);
        }
        testStatus.textContent = `✅ সফল: ${success}, ❌ ব্যর্থ: ${failed}`;
        testStatus.className = failed === 0 ? 'admin-status-msg ok' : 'admin-status-msg err';
        toast('রিপোস্ট সম্পন্ন', 'success');
      });
    }
  });
}

function adminChannelPost() {
  const videoOpts = state.videos.filter(v => v.published).map(v => `<option value="${esc(v.id)}">${esc(v.title)}</option>`).join('');
  const apiKeyVal = esc(state.settings.imgbbApiKey || DEFAULT_IMGBB_API_KEY);
  const customRowHTML = (label, url) => `
    <div class="custom-btn-row">
      <input type="text" placeholder="লেবেল" class="custom-btn-label" value="${esc(label || '')}">
      <input type="text" placeholder="https://..." class="custom-btn-url" value="${esc(url || '')}">
      <button type="button" class="admin-mini-btn danger" data-remove-custom>✕</button>
    </div>`;

  const presetsHTML = () => (state.settings.buttonPresets || []).map((p, idx) => `
    <div class="preset-item">
      <span>${esc(p.name)} (${(p.buttons || []).length} বাটন)</span>
      <div style="display:flex;gap:4px;">
        <button class="admin-mini-btn" type="button" data-load-preset="${idx}">📥 লোড</button>
        <button class="admin-mini-btn danger" type="button" data-del-preset="${idx}">✕</button>
      </div>
    </div>`).join('') || `<div class="empty-state" style="padding:16px;font-size:12px;">কোন প্রিসেট নেই</div>`;

  pushOverlay(`${overlayHeaderHTML('চ্যানেল পোস্ট ও বাটন')}
    <div class="admin-card">
      <div class="admin-field">
        <label>ছবি (থাম্বনেইল)</label>
        <div class="imgbb-block">
          <div class="imgbb-actions">
            <button type="button" class="btn-secondary" id="cpPick">🖼️ গ্যালারি</button>
            <input type="file" id="cpGalleryInput" accept="image/*" style="display:none">
          </div>
          <div class="imgbb-status" id="cpUploadStatus"></div>
          <div class="imgbb-preview" id="cpPreview"></div>
          <details class="imgbb-config-details">
            <summary>ImgBB কনফিগ / URL</summary>
            <label class="config-label">ImgBB API Key</label>
            <input type="text" id="cpApiKey" value="${apiKeyVal}">
            <label class="config-label">অথবা URL</label>
            <input type="url" id="cpPhotoUrl" placeholder="https://...">
          </details>
        </div>
      </div>
      <div class="admin-field"><label>ক্যাপশন</label><textarea id="cpCaption" rows="4" placeholder="পোস্টের টেক্সট..."></textarea></div>
      <div class="admin-field"><label>ভিডিও সিলেক্ট (ঐচ্ছিক)</label><select id="cpVideoSelect"><option value="">— কোনটি না —</option>${videoOpts}</select></div>
    </div>

    <div class="admin-card mt-3">
      <h4 class="admin-section-title">কাস্টম বাটন (ঐচ্ছিক, সর্বোচ্চ ১২)</h4>
      <p class="modal-sub" style="margin:0 0 8px;font-size:11px;">"সব ভিডিও দেখুন" + "ভিডিও দেখুন" বাটন স্বয়ংক্রিয়ভাবে যুক্ত হবে।</p>
      <div id="cpCustomList"></div>
      <button type="button" class="btn-secondary" id="cpAddCustom">➕ আরও বাটন যোগ করুন</button>
    </div>

    <div class="admin-card mt-3">
      <h4 class="admin-section-title">বাটন প্রিসেট</h4>
      <div class="admin-field"><label>প্রিসেট নাম</label><input type="text" id="cpPresetName" placeholder="যেমন: VIP লিংক"></div>
      <button type="button" class="btn-secondary" id="cpSavePreset" style="margin-bottom:8px">💾 বর্তমান বাটন প্রিসেট সেভ</button>
      <div id="cpPresetList">${presetsHTML()}</div>
    </div>

    <div class="admin-card mt-3">
      <button type="button" class="btn-primary" id="cpSendPost">📤 পোস্ট পাঠান</button>
      <div class="admin-status-msg" id="cpStatus"></div>
    </div>`, {
    onMount: (root) => {
      const btnPick = root.querySelector('#cpPick');
      const fileInput = root.querySelector('#cpGalleryInput');
      const uploadStatus = root.querySelector('#cpUploadStatus');
      const previewEl = root.querySelector('#cpPreview');
      const apiKeyInput = root.querySelector('#cpApiKey');
      const photoUrlInput = root.querySelector('#cpPhotoUrl');
      const customList = root.querySelector('#cpCustomList');
      const status = root.querySelector('#cpStatus');
      const presetListEl = root.querySelector('#cpPresetList');

      btnPick.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        uploadStatus.textContent = '⏳ আপলোড…';
        uploadStatus.className = 'imgbb-status uploading';
        try {
          const url = await uploadThumbnailToImgBB(file, apiKeyInput.value, state.settings.imgbbApiUrl);
          photoUrlInput.value = url;
          previewEl.innerHTML = `<img src="${esc(url)}" alt="">`;
          uploadStatus.textContent = '✅ সফল';
          uploadStatus.className = 'imgbb-status success';
        } catch (err) {
          uploadStatus.textContent = '❌ ' + (err.message || 'ব্যর্থ');
          uploadStatus.className = 'imgbb-status error';
        }
      });
      photoUrlInput.addEventListener('input', () => {
        const u = photoUrlInput.value.trim();
        if (u && /^https?:\/\//i.test(u)) previewEl.innerHTML = `<img src="${esc(u)}" alt="">`;
        else previewEl.innerHTML = '';
      });

      const collectCustomButtons = () => {
        const arr = [];
        customList.querySelectorAll('.custom-btn-row').forEach(row => {
          const label = (row.querySelector('.custom-btn-label').value || '').trim();
          const url = (row.querySelector('.custom-btn-url').value || '').trim();
          if (label && url && /^https?:\/\//i.test(url)) arr.push({ text: label, url });
        });
        return arr;
      };

      const addCustomRow = (label, url) => {
        const wrap = document.createElement('div');
        wrap.innerHTML = customRowHTML(label, url);
        customList.appendChild(wrap.firstElementChild);
      };

      root.querySelector('#cpAddCustom').addEventListener('click', () => {
        if (customList.querySelectorAll('.custom-btn-row').length >= 12) { toast('সর্বোচ্চ ১২টি', 'error'); return; }
        addCustomRow('', '');
      });

      customList.addEventListener('click', (e) => {
        const rm = e.target.closest('[data-remove-custom]');
        if (!rm) return;
        const row = rm.closest('.custom-btn-row');
        if (row) row.remove();
      });

      presetListEl.addEventListener('click', (e) => {
        const load = e.target.closest('[data-load-preset]');
        if (load) {
          const idx = parseInt(load.dataset.loadPreset, 10);
          const p = state.settings.buttonPresets[idx];
          if (!p) return;
          customList.innerHTML = '';
          (p.buttons || []).slice(0, 12).forEach(b => addCustomRow(b.text, b.url));
          toast('প্রিসেট লোড হয়েছে', 'success');
          return;
        }
        const del = e.target.closest('[data-del-preset]');
        if (del) {
          if (!confirm('প্রিসেট ডিলিট?')) return;
          const idx = parseInt(del.dataset.delPreset, 10);
          state.settings.buttonPresets.splice(idx, 1);
          saveState();
          presetListEl.innerHTML = presetsHTML();
        }
      });

      root.querySelector('#cpSavePreset').addEventListener('click', () => {
        const name = root.querySelector('#cpPresetName').value.trim();
        if (!name) { toast('প্রিসেট নাম দিন', 'error'); return; }
        const buttons = collectCustomButtons();
        if (buttons.length === 0) { toast('কোন বাটন নেই', 'error'); return; }
        if (!Array.isArray(state.settings.buttonPresets)) state.settings.buttonPresets = [];
        state.settings.buttonPresets.push({ name, buttons });
        saveState();
        root.querySelector('#cpPresetName').value = '';
        presetListEl.innerHTML = presetsHTML();
        toast('প্রিসেট সেভ', 'success');
      });

      root.querySelector('#cpSendPost').addEventListener('click', async () => {
        status.className = 'admin-status-msg';
        const photoUrl = photoUrlInput.value.trim();
        const caption = root.querySelector('#cpCaption').value.trim();
        const videoId = root.querySelector('#cpVideoSelect').value;
        const customBtns = collectCustomButtons();

        if (!photoUrl) { status.textContent = 'ছবি দিন'; status.classList.add('err'); return; }

        const buttons = [];
        if (videoId) buttons.push({ text: '🎬 ভিডিও দেখুন', url: `${MINI_APP_DIRECT_LINK}?startapp=vid_${videoId}` });
        buttons.push({ text: '🚀 অ্যাপ খুলুন', url: `${MINI_APP_DIRECT_LINK}?startapp=home` });
        customBtns.forEach(b => buttons.push(b));

        const chatIds = [];
        if (state.settings.postChannelId) chatIds.push(Number(state.settings.postChannelId));
        (state.settings.additionalPostChannels || []).forEach(c => {
          if (c && c.id) {
            const n = Number(c.id);
            if (Number.isFinite(n) && !chatIds.includes(n)) chatIds.push(n);
          }
        });
        if (chatIds.length === 0) chatIds.push(DEFAULT_POST_CHANNEL_ID);

        status.textContent = '⏳ পাঠানো হচ্ছে…';
        status.classList.add('ok');

        try {
          const res = await fetch(BOT_SERVER_URL + '/send-post', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ photo_url: photoUrl, caption, buttons, chat_ids: chatIds })
          });
          let payload = null;
          try { payload = await res.json(); } catch (e) { payload = null; }
          if (res.ok && payload && payload.ok) {
            status.textContent = '✅ পোস্ট সফল!';
            status.className = 'admin-status-msg ok';
            toast('পোস্ট পাঠানো হয়েছে', 'success');
            if (videoId) {
              const v = state.videos.find(x => x.id === videoId);
              if (v) { v.posted = true; saveState(); }
            }
          } else {
            status.textContent = '❌ ' + ((payload && payload.error) || ('HTTP ' + res.status));
            status.className = 'admin-status-msg err';
          }
        } catch (err) {
          status.textContent = '❌ ' + (err.message || 'নেটওয়ার্ক');
          status.className = 'admin-status-msg err';
        }
      });
    }
  });
}

function adminRewards() {
  const renderList = () => state.rewards.map(r => {
    const sub = r.type === 'channel' ? `চ্যানেল · 🪙 ${r.coinCost}` : `ভিডিও · 🪙 ${r.coinCost}`;
    return `<div class="admin-list-row">
      <div class="row-main"><span class="row-title">${esc(r.title)}</span><span class="row-sub">${esc(sub)}</span></div>
      <div class="admin-row-actions"><button class="admin-mini-btn danger" type="button" data-del-reward="${esc(r.id)}">ডিলিট</button></div>
    </div>`;
  }).join('') || `<div class="empty-state">কোন রিওয়ার্ড নেই</div>`;

  pushOverlay(`${overlayHeaderHTML('রিওয়ার্ড সেটিংস')}
    <div class="admin-card">
      <h4 class="admin-section-title">নতুন রিওয়ার্ড</h4>
      <div class="admin-field"><label>টাইটেল</label><input type="text" id="rwTitle"></div>
      <div class="admin-field"><label>বর্ণনা</label><input type="text" id="rwDesc"></div>
      <div class="admin-field"><label>টাইপ</label><select id="rwType"><option value="channel">চ্যানেল</option><option value="video">ভিডিও</option></select></div>
      <div class="admin-field"><label>কয়েন কস্ট</label><input type="number" id="rwCost" min="1" value="300"></div>
      <div class="admin-field"><label>চ্যানেল লিংক</label><input type="url" id="rwLink"></div>
      <div class="admin-field"><label>ভিডিও রেফারেন্স</label><input type="text" id="rwVideoRef" placeholder="BAAC... অথবা https://t.me/... অথবা 123"></div>
      <button class="btn-primary" type="button" id="btnAddReward">যোগ</button>
      <div class="admin-status-msg" id="rwStatus"></div>
    </div>
    <div class="admin-card mt-3">
      <h4 class="admin-section-title">রিওয়ার্ড লিস্ট</h4>
      <div id="rewardList">${renderList()}</div>
    </div>`, {
    onMount: (root) => {
      const rwStatus = root.querySelector('#rwStatus');
      root.querySelector('#btnAddReward').addEventListener('click', () => {
        const title = root.querySelector('#rwTitle').value.trim();
        const desc = root.querySelector('#rwDesc').value.trim();
        const type = root.querySelector('#rwType').value;
        const cost = parseInt(root.querySelector('#rwCost').value, 10);
        const link = root.querySelector('#rwLink').value.trim();
        const videoRefRaw = root.querySelector('#rwVideoRef').value.trim();
        rwStatus.className = 'admin-status-msg';
        if (!title) { rwStatus.textContent = 'টাইটেল দিন'; rwStatus.classList.add('err'); return; }
        if (!Number.isFinite(cost) || cost < 1) { rwStatus.textContent = 'সঠিক কয়েন'; rwStatus.classList.add('err'); return; }
        let refType = '', refValue = null;
        if (type === 'channel') {
          if (!link) { rwStatus.textContent = 'লিংক দিন'; rwStatus.classList.add('err'); return; }
        } else if (type === 'video') {
          if (!videoRefRaw) { rwStatus.textContent = 'রেফারেন্স দিন'; rwStatus.classList.add('err'); return; }
          const parsed = parseVideoRef(videoRefRaw);
          if (parsed.type === 'none' || parsed.type === 'invalid') { rwStatus.textContent = 'অবৈধ'; rwStatus.classList.add('err'); return; }
          refType = parsed.type; refValue = parsed.value;
        }
        state.rewards.push({ id: uid('r'), title, description: desc, type, coinCost: cost, link, refType, refValue, videoId: '' });
        saveState();
        root.querySelector('#rwTitle').value = '';
        root.querySelector('#rwDesc').value = '';
        root.querySelector('#rwLink').value = '';
        root.querySelector('#rwVideoRef').value = '';
        root.querySelector('#rewardList').innerHTML = renderList();
        rwStatus.textContent = 'যোগ হয়েছে'; rwStatus.classList.add('ok');
        if (currentTab === 'reward') renderReward();
      });
      root.querySelector('#rewardList').addEventListener('click', (e) => {
        const del = e.target.closest('[data-del-reward]');
        if (!del) return;
        if (!confirm('ডিলিট?')) return;
        state.rewards = state.rewards.filter(r => r.id !== del.dataset.delReward);
        saveState();
        root.querySelector('#rewardList').innerHTML = renderList();
        if (currentTab === 'reward') renderReward();
      });
    }
  });
}

function adminCoinsAds() {
  const s = state.settings;
  pushOverlay(`${overlayHeaderHTML('কয়েন ও অ্যাড')}
    <div class="admin-card">
      <div class="admin-field"><label>কয়েন প্রতি অ্যাড</label><input type="number" id="caCoins" min="1" value="${s.coinsPerAd}"></div>
      <div class="admin-field"><label>আনলক কয়েন</label><input type="number" id="caUnlock" min="1" value="${s.unlockCoins}"></div>
      <div class="admin-field"><label>ডিফল্ট অ্যাড সংখ্যা (1-12)</label><input type="number" id="caDefault" min="1" max="12" value="${s.defaultAdCount}"></div>
      <div class="admin-field"><label>ইন্টার-অ্যাড ডিলে (সেকেন্ড)</label><input type="number" id="caDelay" min="1" value="${s.interAdDelaySeconds}"></div>
      <button class="btn-primary" type="button" id="btnSaveCA">সেভ</button>
      <div class="admin-status-msg" id="caStatus"></div>
    </div>`, {
    onMount: (root) => {
      const status = root.querySelector('#caStatus');
      root.querySelector('#btnSaveCA').addEventListener('click', () => {
        const coins = parseInt(root.querySelector('#caCoins').value, 10);
        const unlock = parseInt(root.querySelector('#caUnlock').value, 10);
        const def = parseInt(root.querySelector('#caDefault').value, 10);
        const delay = parseInt(root.querySelector('#caDelay').value, 10);
        status.className = 'admin-status-msg';
        if (![coins, unlock, def, delay].every(n => Number.isFinite(n) && n > 0)) { status.textContent = 'সব ফিল্ডে ১+'; status.classList.add('err'); return; }
        if (def > 12) { status.textContent = 'সর্বোচ্চ ১২'; status.classList.add('err'); return; }
        state.settings.coinsPerAd = coins;
        state.settings.unlockCoins = unlock;
        state.settings.defaultAdCount = def;
        state.settings.interAdDelaySeconds = delay;
        saveState();
        status.textContent = 'সেভ'; status.classList.add('ok');
        if (currentTab === 'reward') renderReward();
      });
    }
  });
}

function adminAutoDelete() {
  const s = state.settings;
  pushOverlay(`${overlayHeaderHTML('অটো-ডিলিট ও সুরক্ষা')}
    <div class="admin-card">
      <h4 class="admin-section-title">অটো-ডিলিট</h4>
      <div class="admin-field">
        <label><input type="checkbox" id="adEnabled" ${s.autoDeleteEnabled ? 'checked' : ''} style="width:auto;margin-right:6px;"> অটো-ডিলিট চালু করুন (চালু না থাকলে ভিডিও মুছে যাবে না)</label>
      </div>
      <div class="admin-field"><label>মিনিট সংখ্যা</label><input type="number" id="adMinutes" min="1" value="${s.autoDeleteMinutes}"></div>
      <div class="admin-field">
        <label>অ্যাক্টিভ নোটিশ টেম্পলেট ({minutes} প্লেসহোল্ডার)</label>
        <textarea id="adNoticeTpl" rows="3">${esc(s.autoDeleteNoticeTemplate)}</textarea>
      </div>
      <div class="admin-field">
        <label>পোস্ট-ডিলিট ফলোআপ টেম্পলেট ({minutes} প্লেসহোল্ডার)</label>
        <textarea id="adFollowupTpl" rows="3">${esc(s.autoDeleteFollowupTemplate)}</textarea>
      </div>
      <button class="btn-primary" type="button" id="btnSaveAD">সেভ</button>
      <div class="admin-status-msg" id="adStatus"></div>
    </div>
    <div class="admin-card mt-3">
      <h4 class="admin-section-title">সুরক্ষা</h4>
      <p class="modal-sub" style="margin:0;font-size:12px;line-height:1.5;">
        ✅ <b>protect_content</b> সর্বদা চালু থাকে — ইউজাররা ভিডিও forward/save করতে পারবে না।<br>
        ✅ প্রতি watch-এ সব অ্যাড কমপ্লিট করতে হবে (কোন bypass অনুমতি নেই)।<br>
        ✅ সন্দেহজনক আচরণ স্বয়ংক্রিয়ভাবে লগ হয়।
      </p>
    </div>`, {
    onMount: (root) => {
      const status = root.querySelector('#adStatus');
      root.querySelector('#btnSaveAD').addEventListener('click', () => {
        const enabled = !!root.querySelector('#adEnabled').checked;
        const mins = parseInt(root.querySelector('#adMinutes').value, 10);
        const noticeTpl = root.querySelector('#adNoticeTpl').value.trim() || DEFAULT_AUTO_DELETE_NOTICE;
        const followupTpl = root.querySelector('#adFollowupTpl').value.trim() || DEFAULT_AUTO_DELETE_FOLLOWUP;
        status.className = 'admin-status-msg';
        if (!Number.isFinite(mins) || mins < 1) { status.textContent = 'মিনিট ১+'; status.classList.add('err'); return; }
        if (!noticeTpl.includes('{minutes}')) { status.textContent = 'নোটিশে {minutes} প্লেসহোল্ডার দিন'; status.classList.add('err'); return; }
        state.settings.autoDeleteEnabled = enabled;
        state.settings.autoDeleteMinutes = mins;
        state.settings.autoDeleteNoticeTemplate = noticeTpl;
        state.settings.autoDeleteFollowupTemplate = followupTpl;
        saveState();
        status.textContent = 'সেভ'; status.classList.add('ok');
      });
    }
  });
}

function adminUserDetail() {
  const allUsers = Object.values(state.userStats || {})
    .filter(u => normalizeId(u.id) !== ADMIN_NUMERIC_ID_STR)
    .sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));

  const renderList = (users) => {
    if (users.length === 0) return `<div class="empty-state"><div class="empty-ico">👤</div><div>কোন ইউজার নেই</div></div>`;
    return users.map(u => {
      const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || ('User #' + u.id);
      const uname = u.username ? '@' + u.username : '—';
      const isB = state.bannedUsers.some(b => normalizeId(b) === normalizeId(u.id));
      const susp = Number(u.suspiciousAttempts) > 0;
      let badges = '';
      if (isB) badges += '<span class="user-list-badge banned">BANNED</span>';
      if (susp) badges += ' <span class="user-list-badge suspicious">⚠️ ' + (Number(u.suspiciousAttempts) || 0) + '</span>';
      const initial = (u.first_name || 'U')[0].toUpperCase();
      return `<div class="user-list-row ${susp ? 'suspicious' : ''}" data-user-id="${esc(u.id)}">
        <div class="user-list-avatar">${esc(initial)}</div>
        <div class="user-list-info">
          <span class="user-list-name">${esc(name)}</span>
          <span class="user-list-sub">${esc(uname)} · ID: ${esc(u.id)} · ${formatWhen(u.lastSeen)}</span>
        </div>
        ${badges}
      </div>`;
    }).join('');
  };

  pushOverlay(`${overlayHeaderHTML('ইউজার ডিটেইল')}
    <div class="admin-card">
      <div class="admin-field"><label>সার্চ</label><input type="text" id="udSearch" placeholder="খুঁজুন..."></div>
      <div class="admin-field"><label><input type="checkbox" id="udOnlySuspicious" style="width:auto;margin-right:6px;"> ⚠️ শুধু সন্দেহজনক</label></div>
      <h4 class="admin-section-title">মোট: <b>${allUsers.length}</b></h4>
      <div id="udList">${renderList(allUsers)}</div>
    </div>`, {
    onMount: (root) => {
      const searchEl = root.querySelector('#udSearch');
      const filterEl = root.querySelector('#udOnlySuspicious');
      const listEl = root.querySelector('#udList');
      const applyFilters = () => {
        const q = (searchEl.value || '').trim().toLowerCase();
        const onlySusp = !!filterEl.checked;
        let filtered = allUsers;
        if (onlySusp) filtered = filtered.filter(u => (Number(u.suspiciousAttempts) || 0) > 0);
        if (q) filtered = filtered.filter(u => (u.first_name + ' ' + u.last_name + ' ' + (u.username || '') + ' ' + u.id).toLowerCase().includes(q));
        listEl.innerHTML = renderList(filtered);
      };
      searchEl.addEventListener('input', applyFilters);
      filterEl.addEventListener('change', applyFilters);
      listEl.addEventListener('click', (e) => {
        const row = e.target.closest('[data-user-id]');
        if (!row) return;
        openUserInspectPopup(row.dataset.userId);
      });
    }
  });
}

function openUserInspectPopup(userId) {
  const uid = normalizeId(userId);
  const u = (state.userStats || {})[uid];
  if (!u) return toast('পাওয়া যায়নি', 'error');
  const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || ('User #' + uid);
  const uname = u.username ? '@' + u.username : '—';
  const isB = state.bannedUsers.some(b => normalizeId(b) === normalizeId(uid));
  const unlocked = Array.isArray(u.unlockedVideos) ? u.unlockedVideos.slice().reverse() : [];
  const suspLog = Array.isArray(u.suspiciousLog) ? u.suspiciousLog.slice().reverse() : [];
  const currentCoins = Number(coinsMap[uid] || 0);
  const unlockedHTML = unlocked.length === 0
    ? `<p class="modal-sub" style="margin:0">কিছু নেই</p>`
    : unlocked.map(item => `<div class="user-unlock-item"><span class="unlock-title">${esc(item.videoTitle || item.videoId || '—')}</span><span class="unlock-when">${esc(formatWhen(item.ts))}</span></div>`).join('');
  const suspHTML = suspLog.length === 0
    ? `<p class="modal-sub" style="margin:0">কোন সন্দেহজনক আচরণ নেই</p>`
    : suspLog.map(s => `<div class="suspicious-log-item"><strong>${esc(s.reason || 'unknown')}</strong>${s.videoId ? ' · ' + esc(s.videoId) : ''}<br>${esc(formatWhen(s.ts))}</div>`).join('');

  pushModal({
    title: 'ইউজার ইনফো',
    bodyHTML: `
      <div class="user-detail-section"><div class="user-detail-label">নাম</div><div class="user-detail-value">${esc(name)}</div></div>
      <div class="user-detail-section"><div class="user-detail-label">ইউজারনেম</div><div class="user-detail-value">${esc(uname)}</div></div>
      <div class="user-detail-section"><div class="user-detail-label">ID</div><div class="user-detail-value">${esc(uid)}</div><button class="btn-secondary" type="button" id="btnCopyUserId" style="margin-top:8px">📋 Copy</button></div>
      <div class="user-detail-grid">
        <div class="user-detail-section"><div class="user-detail-label">ভিডিও</div><div class="user-detail-value">${Number(u.totalVideosViewed) || 0}</div></div>
        <div class="user-detail-section"><div class="user-detail-label">অ্যাড</div><div class="user-detail-value">${Number(u.totalAdsWatched) || 0}</div></div>
        <div class="user-detail-section"><div class="user-detail-label">আনলক</div><div class="user-detail-value">${Number(u.totalUnlocks) || 0}</div></div>
      </div>
      <div class="user-detail-section">
        <div class="user-detail-label">কয়েন</div>
        <div class="user-detail-value" id="userCoinsDisplay">🪙 ${currentCoins}</div>
        <div style="display:flex;gap:6px;margin-top:8px;">
          <input type="number" id="coinAdjInput" placeholder="পরিবর্তন" style="flex:1;padding:8px;border-radius:8px;border:1px solid #CBD5E1;">
          <button class="admin-mini-btn" type="button" id="btnApplyCoinAdj">প্রয়োগ</button>
        </div>
      </div>
      <div class="user-detail-section"><div class="user-detail-label">সন্দেহজনক (${Number(u.suspiciousAttempts) || 0})</div>${suspHTML}</div>
      <div class="user-detail-section"><div class="user-detail-label">আনলকড</div>${unlockedHTML}</div>
      <div class="modal-actions"><button class="btn-primary ${isB ? 'btn-ghost' : 'btn-danger'}" type="button" id="btnInspectBan">${isB ? 'আনব্যান' : 'ব্যান'}</button></div>
    `,
    onMount: (box, root) => {
      box.querySelector('#btnCopyUserId').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(uid); toast('ID কপি', 'success'); } catch (e) { toast('ব্যর্থ', 'error'); }
      });
      box.querySelector('#btnApplyCoinAdj').addEventListener('click', () => {
        const delta = parseInt(box.querySelector('#coinAdjInput').value, 10);
        if (!Number.isFinite(delta) || delta === 0) { toast('সঠিক সংখ্যা', 'error'); return; }
        const nc = Math.max(0, (Number(coinsMap[uid]) || 0) + delta);
        coinsMap[uid] = nc; saveCoins();
        box.querySelector('#userCoinsDisplay').textContent = '🪙 ' + nc;
        box.querySelector('#coinAdjInput').value = '';
      });
      box.querySelector('#btnInspectBan').addEventListener('click', () => {
        const nowB = state.bannedUsers.some(b => normalizeId(b) === normalizeId(uid));
        if (nowB) { state.bannedUsers = state.bannedUsers.filter(b => normalizeId(b) !== normalizeId(uid)); toast('আনব্যান', 'success'); }
        else { state.bannedUsers.push(uid); toast('ব্যান', 'success'); }
        saveState(); popModal(root); popOverlay(); adminUserDetail();
      });
    }
  });
}

function adminBans() {
  const renderList = () => state.bannedUsers.length === 0
    ? `<div class="empty-state">কোন ব্যান নেই</div>`
    : state.bannedUsers.map(id => `<div class="admin-list-row">
      <div class="row-main"><span class="row-title">#${esc(id)}</span></div>
      <div class="admin-row-actions"><button class="admin-mini-btn" type="button" data-unban="${esc(id)}">আনব্যান</button></div>
    </div>`).join('');

  pushOverlay(`${overlayHeaderHTML('ব্যান ম্যানেজমেন্ট')}
    <div class="admin-card">
      <div class="admin-field"><label>Telegram ID</label><input type="number" id="banId" placeholder="123456789"></div>
      <button class="btn-primary btn-danger" type="button" id="btnBan">ব্যান</button>
      <div class="admin-status-msg" id="bnStatus"></div>
    </div>
    <div class="admin-card mt-3">
      <h4 class="admin-section-title">ব্যানকৃত</h4>
      <div id="banList">${renderList()}</div>
    </div>`, {
    onMount: (root) => {
      const status = root.querySelector('#bnStatus');
      const list = root.querySelector('#banList');
      root.querySelector('#btnBan').addEventListener('click', () => {
        const id = parseInt(root.querySelector('#banId').value, 10);
        status.className = 'admin-status-msg';
        if (!Number.isFinite(id) || id <= 0) { status.textContent = 'সঠিক ID'; status.classList.add('err'); return; }
        if (state.bannedUsers.some(x => normalizeId(x) === normalizeId(id))) { status.textContent = 'আগে থেকেই'; status.classList.add('err'); return; }
        state.bannedUsers.push(id); saveState();
        root.querySelector('#banId').value = '';
        list.innerHTML = renderList();
        status.textContent = 'ব্যান সফল'; status.classList.add('ok');
      });
      list.addEventListener('click', (e) => {
        const u = e.target.closest('[data-unban]');
        if (!u) return;
        state.bannedUsers = state.bannedUsers.filter(x => normalizeId(x) !== normalizeId(u.dataset.unban));
        saveState(); list.innerHTML = renderList();
      });
    }
  });
}

function adminFake() {
  pushOverlay(`${overlayHeaderHTML('ফেক ইউজার ও ভিউ')}
    <div class="admin-card">
      <div class="admin-field"><label>ফেক ইউজার কাউন্ট</label><input type="text" id="fkUsers" value="${esc(state.settings.fakeUsers)}"></div>
      <button class="btn-primary" type="button" id="btnSaveFk">সেভ</button>
      <div class="admin-status-msg" id="fkStatus"></div>
    </div>
    <div class="admin-card mt-3">
      <h4 class="admin-section-title">ভিডিও ভিউ এডিট</h4>
      <div id="fkViewsList">
        ${state.videos.map(v => `<div class="admin-list-row">
          <div class="row-main"><span class="row-title">${esc(v.title || 'শিরোনামহীন')}</span><span class="row-sub">${formatViews(v.views)}</span></div>
          <div class="admin-row-actions">
            <button class="admin-mini-btn" type="button" data-add-views="${esc(v.id)}">+ ভিউ</button>
            <button class="admin-mini-btn" type="button" data-set-views="${esc(v.id)}">সেট</button>
          </div></div>`).join('') || '<div class="empty-state">কোন ভিডিও নেই</div>'}
      </div>
    </div>`, {
    onMount: (root) => {
      const status = root.querySelector('#fkStatus');
      root.querySelector('#btnSaveFk').addEventListener('click', () => {
        state.settings.fakeUsers = root.querySelector('#fkUsers').value.trim() || DEFAULT_FAKE_USERS;
        saveState(); status.textContent = 'সেভ'; status.className = 'admin-status-msg ok';
        if (currentTab === 'settings') renderSettings();
      });
      root.addEventListener('click', (e) => {
        const add = e.target.closest('[data-add-views]');
        const set = e.target.closest('[data-set-views]');
        if (add) {
          const v = state.videos.find(x => x.id === add.dataset.addViews);
          if (v) { const d = parseInt(prompt('কত ভিউ?', '100'), 10); if (Number.isFinite(d) && d !== 0) { v.views = Math.max(0, v.views + d); saveState(); popOverlay(); adminFake(); } }
        }
        if (set) {
          const v = state.videos.find(x => x.id === set.dataset.setViews);
          if (v) { const t = parseInt(prompt('নতুন ভিউ', String(v.views)), 10); if (Number.isFinite(t) && t >= 0) { v.views = t; saveState(); popOverlay(); adminFake(); } }
        }
      });
    }
  });
}

function adminCategories() {
  const renderList = () => state.categories.map(c => {
    const locked = c === 'সব';
    return `<div class="admin-list-row">
      <div class="row-main"><span class="row-title">${esc(c)}</span></div>
      <div class="admin-row-actions">
        ${locked ? '<span class="row-sub">default</span>' : `<button class="admin-mini-btn" type="button" data-rename="${esc(c)}">রিনেম</button><button class="admin-mini-btn danger" type="button" data-remove="${esc(c)}">ডিলিট</button>`}
      </div></div>`;
  }).join('');
  pushOverlay(`${overlayHeaderHTML('ক্যাটাগরি')}
    <div class="admin-card">
      <div class="admin-field"><label>নতুন ক্যাটাগরি</label><input type="text" id="catNew" placeholder="নাম"></div>
      <button class="btn-primary" type="button" id="btnAddCat">যোগ</button>
      <div class="admin-status-msg" id="catStatus"></div>
    </div>
    <div class="admin-card mt-3">
      <h4 class="admin-section-title">লিস্ট</h4>
      <div id="catList">${renderList()}</div>
    </div>`, {
    onMount: (root) => {
      const status = root.querySelector('#catStatus');
      const list = root.querySelector('#catList');
      root.querySelector('#btnAddCat').addEventListener('click', () => {
        const v = root.querySelector('#catNew').value.trim();
        status.className = 'admin-status-msg';
        if (!v) { status.textContent = 'নাম দিন'; status.classList.add('err'); return; }
        if (state.categories.includes(v)) { status.textContent = 'আগে থেকেই'; status.classList.add('err'); return; }
        state.categories.push(v); saveState();
        root.querySelector('#catNew').value = '';
        status.textContent = 'যোগ'; status.classList.add('ok');
        list.innerHTML = renderList();
        if (currentTab === 'home') renderHome();
      });
      list.addEventListener('click', (e) => {
        const rn = e.target.closest('[data-rename]');
        const rm = e.target.closest('[data-remove]');
        if (rn) {
          const old = rn.dataset.rename;
          const nv = prompt('নতুন নাম', old);
          if (!nv || nv.trim() === old) return;
          state.categories = state.categories.map(c => c === old ? nv.trim() : c);
          state.videos.forEach(v => { if (v.category === old) v.category = nv.trim(); });
          saveState(); list.innerHTML = renderList(); if (currentTab === 'home') renderHome();
        }
        if (rm) {
          const c = rm.dataset.remove;
          if (!confirm(`"${c}" ডিলিট?`)) return;
          state.categories = state.categories.filter(x => x !== c);
          state.videos = state.videos.map(v => v.category === c ? { ...v, category: state.categories[1] || 'অন্যান্য' } : v);
          saveState(); list.innerHTML = renderList(); if (currentTab === 'home') renderHome();
        }
      });
    }
  });
}

function adminLabels() {
  const L = state.settings.buttonLabels;
  const fields = [
    ['home', 'হোম'], ['reward', 'রিওয়ার্ড'], ['channel', 'চ্যানেল'], ['settings', 'সেটিংস'],
    ['watchAd', 'অ্যাড দেখুন'], ['unlock', 'আনলক'], ['unlockWithCoins', 'কয়েন আনলক'],
    ['earnCoins', 'কয়েন আয়'], ['share', 'শেয়ার'], ['copyLink', 'কপি'],
    ['joinChannel', 'চ্যানেল জয়েন'], ['unlockReward', 'রিওয়ার্ড আনলক'], ['joinReward', 'জয়েন']
  ];
  const fieldHTML = fields.map(([k, l]) => `<div class="admin-field"><label>${esc(l)}</label><input type="text" data-label-key="${k}" value="${esc(L[k] || '')}"></div>`).join('');
  pushOverlay(`${overlayHeaderHTML('বাটন নাম')}
    <div class="admin-card">${fieldHTML}
      <button class="btn-primary" type="button" id="btnSaveLabels">সেভ</button>
      <div class="admin-status-msg" id="lbStatus"></div>
    </div>`, {
    onMount: (root) => {
      const status = root.querySelector('#lbStatus');
      root.querySelector('#btnSaveLabels').addEventListener('click', () => {
        root.querySelectorAll('[data-label-key]').forEach(inp => { const k = inp.dataset.labelKey; const v = inp.value.trim(); if (v) L[k] = v; });
        saveState();
        status.textContent = 'সেভ'; status.className = 'admin-status-msg ok';
        renderHeader();
      });
    }
  });
}

function adminSystemControl() {
  const notice = state.settings.noticeBanner || { enabled: false, text: '' };
  const maintenance = !!state.settings.maintenanceMode;
  const exp = getExpiryInfo();

  pushOverlay(`${overlayHeaderHTML('সিস্টেম কন্ট্রোল')}
    <div class="admin-card">
      <h4 class="admin-section-title">সার্ভিস মেয়াদ</h4>
      <div class="admin-field"><label>মেয়াদ (দিন)</label><input type="number" id="sysExpiryDays" min="1" value="${exp.days}"></div>
      <div class="admin-field"><label>শেষ রিফ্রেশ</label><input type="text" value="${exp.last > 0 ? new Date(exp.last).toLocaleString() : '—'}" disabled></div>
      <div class="admin-field"><label>ব্যয়িত</label><input type="text" value="${exp.elapsedDays} দিন (বাকি ${exp.remainingDays})" disabled></div>
      <div class="admin-status-msg ${exp.expired ? 'err' : 'ok'}" style="display:block">${exp.expired ? '⚠️ মেয়াদ শেষ!' : '✅ সক্রিয়'}</div>
      <button class="btn-primary" type="button" id="btnSaveExpiry" style="margin-top:8px">সেভ</button>
      <button class="btn-secondary" type="button" id="btnRefreshExpiry" style="margin-top:8px">🔄 রিফ্রেশ (০ দিন)</button>
    </div>
    <div class="admin-card mt-3">
      <h4 class="admin-section-title">নোটিশ ব্যানার</h4>
      <div class="admin-field"><label><input type="checkbox" id="sysNoticeEnable" ${notice.enabled ? 'checked' : ''} style="width:auto;margin-right:6px;"> চালু</label></div>
      <div class="admin-field"><label>টেক্সট</label><textarea id="sysNoticeText" rows="3">${esc(notice.text || '')}</textarea></div>
      <button class="btn-primary" type="button" id="btnSaveNotice">সেভ</button>
    </div>
    <div class="admin-card mt-3">
      <h4 class="admin-section-title">মেইনটেন্যান্স</h4>
      <div class="admin-field"><label><input type="checkbox" id="sysMaintenanceToggle" ${maintenance ? 'checked' : ''} style="width:auto;margin-right:6px;"> চালু</label></div>
      <button class="btn-primary" type="button" id="btnSaveMaintenance">সেভ</button>
    </div>
    <div class="admin-card mt-3">
      <h4 class="admin-section-title">ডেটা</h4>
      <button class="btn-secondary" type="button" id="btnExportData" style="margin-bottom:8px">📥 এক্সপোর্ট</button>
      <button class="btn-ghost" type="button" id="btnResetAnalytics">🧹 রিসেট</button>
    </div>`, {
    onMount: (root) => {
      root.querySelector('#btnSaveExpiry').addEventListener('click', () => {
        const v = parseInt(root.querySelector('#sysExpiryDays').value, 10);
        if (!Number.isFinite(v) || v < 1) return;
        state.settings.expiryDays = v; saveState();
        toast('সেভ', 'success');
      });
      root.querySelector('#btnRefreshExpiry').addEventListener('click', () => {
        state.settings.lastRefreshAt = Date.now(); saveState();
        toast('রিফ্রেশ', 'success');
        popOverlay(); adminSystemControl();
        if (currentTab === 'home') renderHome();
      });
      root.querySelector('#btnSaveNotice').addEventListener('click', () => {
        state.settings.noticeBanner = { enabled: root.querySelector('#sysNoticeEnable').checked, text: root.querySelector('#sysNoticeText').value.trim() };
        saveState();
        if (currentTab === 'home') renderHome();
        toast('সেভ', 'success');
      });
      root.querySelector('#btnSaveMaintenance').addEventListener('click', () => {
        state.settings.maintenanceMode = root.querySelector('#sysMaintenanceToggle').checked;
        saveState();
        if (currentTab === 'home') renderHome();
        toast('সেভ', 'success');
      });
      root.querySelector('#btnExportData').addEventListener('click', () => {
        try {
          const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url; a.download = 'viral-backup-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
          URL.revokeObjectURL(url);
          toast('এক্সপোর্ট', 'success');
        } catch (e) { toast('ব্যর্থ', 'error'); }
      });
      root.querySelector('#btnResetAnalytics').addEventListener('click', () => {
        if (!confirm('রিসেট?')) return;
        state.analytics = { totalAdsWatched: 0, totalUnlocks: 0, totalVideosViewed: 0 };
        state.userStats = {};
        saveState();
        toast('রিসেট', 'success');
      });
    }
  });
}

function getStartParam() {
  let sp = '';
  if (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) sp = String(tg.initDataUnsafe.start_param || '').trim();
  if (!sp) {
    try {
      const url = new URL(window.location.href);
      sp = (url.searchParams.get('startapp') || url.searchParams.get('tgWebAppStartParam') || '').trim();
    } catch (e) {}
  }
  return sp;
}

function handleStartParam() {
  const sp = getStartParam();
  if (!sp) return;
  if (sp === 'home') { activeCategory = 'সব'; switchTab('home'); return; }
  if (sp.startsWith('vid_')) {
    const videoId = sp.slice(4);
    activeCategory = 'সব';
    switchTab('home');
    setTimeout(() => scrollToVideoCard(videoId), 500);
  }
}

function scrollToVideoCard(videoId) {
  if (!videoId) return;
  let card = null;
  try { card = document.querySelector('.video-card[data-video-id="' + String(videoId).replace(/"/g, '\\"') + '"]'); }
  catch (e) { card = null; }
  if (!card) return;
  try { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  catch (e) { try { card.scrollIntoView(); } catch (e2) {} }
  card.classList.add('highlighted');
  setTimeout(() => card.classList.remove('highlighted'), 2500);
}

async function boot() {
  state = loadStateLocal();
  coinsMap = loadCoinsLocal();
  initTelegram();
  ensureExpirySettings();
  if (isBanned()) { showBanScreen(); return; }
  renderHeader();
  renderHome();
  attachRipple();

  document.querySelectorAll('.nav-btn').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.nav)));
  const hu = document.getElementById('headerUser');
  if (hu) hu.addEventListener('click', () => switchTab('settings'));

  window.addEventListener('popstate', () => {
    if (modalStack.length) { popModal(modalStack[modalStack.length - 1]); return; }
    if (overlayStack.length) { popOverlay(); }
  });

  handleStartParam();

  const ok = await initFirebase();
  if (ok) {
    const remote = await loadStateRemote();
    if (remote) {
      state = mergeState(remote);
      ensureExpirySettings();
      if (isBanned()) { showBanScreen(); return; }
      renderHeader();
      renderHome();
      if (currentTab === 'reward') renderReward();
      if (currentTab === 'channel') renderChannel();
      if (currentTab === 'settings') { refreshUserFromTelegram(); renderSettings(); }
      handleStartParam();
    }
    const remoteCoins = await loadCoinsRemote(currentUser.id);
    if (remoteCoins !== null) {
      coinsMap[currentUser.id] = remoteCoins;
      if (currentTab === 'reward') renderReward();
      if (currentTab === 'settings') renderSettings();
    }
  }

  let attempts = 0;
  const pollUser = setInterval(() => {
    attempts++;
    const wasInTg = currentUser ? currentUser.inTelegram : false;
    const prevId = currentUser ? normalizeId(currentUser.id) : '';
    const changed = refreshUserFromTelegram();
    const nowInTg = currentUser ? currentUser.inTelegram : false;
    const newId = currentUser ? normalizeId(currentUser.id) : '';
    if (changed || (!wasInTg && nowInTg) || prevId !== newId) {
      if (isBanned()) { showBanScreen(); clearInterval(pollUser); return; }
      renderHeader();
      if (currentTab === 'settings') renderSettings();
    }
    if (attempts >= 40) clearInterval(pollUser);
  }, 500);
}

document.addEventListener('DOMContentLoaded', boot);
