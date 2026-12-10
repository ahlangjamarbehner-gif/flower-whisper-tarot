// 大宝专属的塔罗世界 v2.0 — 主交互逻辑
// 涵盖：双视角（主理人高人秘镜 / 对外沙龙访客）、实体牌快捷录入、三叠切牌、AI 双轨流式解牌、双版玫瑰金报告图
(() => {
  'use strict';

  const STORAGE_JOURNAL = 'dabao_tarot_journal_v1';
  const STORAGE_DAILY = 'dabao_tarot_daily_v1';
  const STORAGE_PREFS = 'dabao_tarot_prefs_v2';
  const STORAGE_SETTINGS = 'dabao_tarot_settings_v2';

  const DEFAULT_SETTINGS = {
    salonName: '花之密语 · 塔罗沙龙',
    salonSeal: '花之密语 · 塔罗手记',
    masterPin: '',
    showCover: true,
    lastBackupCount: 0,
    ai: {
      provider: 'flower_proxy',
      protocol: 'proxy',
      baseUrl: 'https://flower-whisper-tarot.netlify.app/.netlify/functions/tarot-ai',
      model: 'deepseek-chat',
      apiKey: ''
    }
  };

  const state = {
    mode: 'master', // 'master' | 'salon'
    theme: 'light', // 'light' (默认晨光浅色) | 'dark'
    view: 'reading',
    deckStyle: 'rosegold',
    allowReversals: true,
    soundEnabled: true,
    aiTone: 'gentle', // 'gentle' | 'direct' | 'mystic'

    readingFor: 'self', // 'self' | 'friend'
    sitterName: '',
    selectedSpreadId: 'timeflow',
    question: '',
    choiceA: '',
    choiceB: '',
    shuffledDeck: [],
    fanPool: [],
    fanOffset: 0,
    pickedCards: [], // [{ card, reversed, revealed, isClarifier?, posTitle?, posHint? }]
    savedCurrentReading: false,
    currentJournalId: null,
    currentMasterAnalysis: null,
    aiSecretText: '',
    aiFollowups: [], // [{ q, a }]
    aiPromptCtx: null, // { systemPrompt, initialUserPrompt }
    salonNoteText: '',
    aiAbortController: null,
    previewFanCardId: null,
    modalBrowseList: null,
    modalBrowseIdx: -1,
    backupNudgeDismissed: false,

    // 实体牌录入状态
    physFor: 'self', // 'self' | 'friend'
    physSpreadId: 'timeflow',
    physSlots: [], // [null | { card, reversed }]
    physActiveIdx: 0,
    physSuit: 'all',
    physQuery: '',

    // 朋友抽牌闭环状态（面对面交接 / 微信异地邀请）
    handoffDrawing: false,
    inviteSession: null, // { s, q, n } when opened via ?invite=
    pendingPinAction: null,
    recommendedSpreadId: null,
    libraryMode: 'deck', // 'deck' | 'guide'

    // 图鉴
    librarySuit: 'all',
    libraryQuery: '',

    // 每日 & 日记 & 设置
    dailyRecord: null,
    journal: [],
    settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),

    // 海报当前上下文
    posterCtx: null,
    posterMode: 'salon' // 'salon' | 'personal'
  };

  // ==================== 花之密语 · 玫瑰金烫箔牌背 SVG (独立 Data URI) ====================
  const CARD_BACK_SVG_RAW = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 360">
      <defs>
        <linearGradient id="rgFoilBack" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#b97b6d"/>
          <stop offset="28%" stop-color="#fae2d8"/>
          <stop offset="52%" stop-color="#d89587"/>
          <stop offset="78%" stop-color="#fce8df"/>
          <stop offset="100%" stop-color="#a26559"/>
        </linearGradient>
        <radialGradient id="backBg" cx="50%" cy="50%" r="72%">
          <stop offset="0%" stop-color="#21161f"/>
          <stop offset="65%" stop-color="#120c13"/>
          <stop offset="100%" stop-color="#0b080d"/>
        </radialGradient>
      </defs>
      <rect width="210" height="360" fill="url(#backBg)"/>
      <rect x="8" y="8" width="194" height="344" rx="8" fill="none" stroke="url(#rgFoilBack)" stroke-width="1.5"/>
      <rect x="14" y="14" width="182" height="332" rx="5" fill="none" stroke="url(#rgFoilBack)" stroke-width="0.7" opacity="0.78"/>
      <g stroke="url(#rgFoilBack)" fill="none" stroke-width="0.9" opacity="0.88">
        <path d="M18 36 C18 22 22 18 36 18 M23 30 C23 24 24 23 30 23"/>
        <path d="M192 36 C192 22 188 18 174 18 M187 30 C187 24 186 23 180 23"/>
        <path d="M18 324 C18 338 22 342 36 342 M23 330 C23 336 24 337 30 337"/>
        <path d="M192 324 C192 338 188 342 174 342 M187 330 C187 336 186 337 180 337"/>
        <circle cx="24" cy="24" r="2" fill="url(#rgFoilBack)"/>
        <circle cx="186" cy="24" r="2" fill="url(#rgFoilBack)"/>
        <circle cx="24" cy="336" r="2" fill="url(#rgFoilBack)"/>
        <circle cx="186" cy="336" r="2" fill="url(#rgFoilBack)"/>
      </g>
      <g stroke="url(#rgFoilBack)" fill="none" stroke-width="0.85" opacity="0.9">
        <path d="M105 32 L105 112 M105 248 L105 328" opacity="0.5"/>
        <path d="M92 58 A16 16 0 1 0 118 58 A12 12 0 1 1 92 58 Z" fill="url(#rgFoilBack)" opacity="0.85"/>
        <path d="M92 302 A16 16 0 1 1 118 302 A12 12 0 1 0 92 302 Z" fill="url(#rgFoilBack)" opacity="0.85"/>
        <path d="M36 94 Q105 56 174 94 M36 266 Q105 304 174 266" opacity="0.72"/>
        <path d="M48 106 Q105 74 162 106 M48 254 Q105 286 162 254" stroke-dasharray="2.5 3" opacity="0.55"/>
        <path d="M32 180 C48 156 58 148 72 140 M32 180 C48 204 58 212 72 220" opacity="0.65"/>
        <path d="M178 180 C162 156 152 148 138 140 M178 180 C162 204 152 212 138 220" opacity="0.65"/>
      </g>
      <g transform="translate(105, 180)">
        <circle r="56" fill="none" stroke="url(#rgFoilBack)" stroke-width="1.15" opacity="0.9"/>
        <circle r="49" fill="none" stroke="url(#rgFoilBack)" stroke-width="0.6" stroke-dasharray="2 3" opacity="0.75"/>
        <circle r="34" fill="none" stroke="url(#rgFoilBack)" stroke-width="0.8" opacity="0.7"/>
        <path d="M0 -46 L6 -11 L33 -33 L11 -6 L46 0 L11 6 L33 33 L6 11 L0 46 L-6 11 L-33 33 L-11 6 L-46 0 L-11 -6 L-33 -33 L-6 -11 Z" fill="none" stroke="url(#rgFoilBack)" stroke-width="0.95"/>
        <path d="M0 -24 C10 -18 14 -8 0 0 C-14 -8 -10 -18 0 -24 Z" fill="url(#rgFoilBack)" opacity="0.32"/>
        <path d="M0 24 C10 18 14 8 0 0 C-14 8 -10 18 0 24 Z" fill="url(#rgFoilBack)" opacity="0.32"/>
        <path d="M-24 0 C-18 -10 -8 -14 0 0 C-8 14 -18 10 -24 0 Z" fill="url(#rgFoilBack)" opacity="0.32"/>
        <path d="M24 0 C18 -10 8 -14 0 0 C8 14 18 10 24 0 Z" fill="url(#rgFoilBack)" opacity="0.32"/>
        <circle r="7" fill="#120c13" stroke="url(#rgFoilBack)" stroke-width="1.2"/>
        <circle r="2.6" fill="url(#rgFoilBack)"/>
      </g>
      <g fill="url(#rgFoilBack)" opacity="0.78">
        <circle cx="52" cy="52" r="1.4"/><circle cx="158" cy="52" r="1.4"/>
        <circle cx="52" cy="308" r="1.4"/><circle cx="158" cy="308" r="1.4"/>
        <circle cx="105" cy="24" r="1.6"/><circle cx="105" cy="336" r="1.6"/>
        <circle cx="28" cy="180" r="1.6"/><circle cx="182" cy="180" r="1.6"/>
      </g>
    </svg>`;

  const CARD_BACK_SVG = `<img class="card-back-art" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(CARD_BACK_SVG_RAW)}" alt="花之密语玫瑰金牌背" draggable="false" />`;

  // ==================== 轻柔风铃音效 ====================
  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration = 0.25, gainVal = 0.045, type = 'sine', delay = 0) {
    if (!state.soundEnabled) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (_) {}
  }

  const sfx = {
    shuffle() {
      [392, 440, 493.88, 587.33, 659.25].forEach((f, i) => playTone(f, 0.22, 0.028, 'triangle', i * 0.075));
    },
    cut() {
      playTone(440, 0.2, 0.03, 'triangle', 0);
      playTone(554.37, 0.24, 0.028, 'sine', 0.09);
    },
    pick() {
      playTone(587.33, 0.22, 0.042, 'sine', 0);
      playTone(880, 0.28, 0.028, 'sine', 0.05);
    },
    flip() {
      playTone(523.25, 0.28, 0.04, 'sine', 0);
      playTone(659.25, 0.34, 0.035, 'sine', 0.06);
      playTone(783.99, 0.42, 0.028, 'sine', 0.12);
    },
    complete() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playTone(f, 0.52, 0.03, 'sine', i * 0.09));
    }
  };

  // ==================== 工具函数 ====================
  function getCardImg(card, overrideStyle) {
    const mode = overrideStyle || state.deckStyle;
    return mode === 'color' ? card.imgColor : card.imgRoseGold;
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatDateCN(date = new Date()) {
    const weeks = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 · ${weeks[date.getDay()]}`;
  }

  function formatDateTime(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function showToast(msg) {
    const container = document.getElementById('toast-container');
    container.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.3s ease';
      setTimeout(() => el.remove(), 320);
    }, 2200);
  }

  function getSpreadById(id) {
    return TAROT_SPREADS.find(s => s.id === id) || TAROT_SPREADS[1];
  }

  function getCardById(id) {
    return TAROT_DECK.find(c => c.id === id);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // 安全地把 AI 文本中的 Markdown（#/##/### 标题、**加粗**、*斜体*、- 列表、--- 分割线、【小节】）美化为杂志级玫瑰金排版
  function formatProseHtml(raw) {
    const lines = String(raw || '').replace(/\r\n/g, '\n').split('\n');
    const out = lines.map(line => {
      const trimmed = line.trim();
      if (/^[-*_]{3,}$/.test(trimmed)) {
        return '<hr class="ai-md-hr" />';
      }
      // 去掉 Markdown 标题前缀 # / ## / ###
      const hMatch = trimmed.match(/^#{1,4}\s*(.+)$/);
      if (hMatch) {
        let txt = escapeHtml(hMatch[1].replace(/\*\*/g, '').trim());
        txt = txt.replace(/^·\s*|\s*·$/g, '');
        return `<div class="ai-md-h">${txt}</div>`;
      }
      let safe = escapeHtml(line);
      // 列表项前缀 - / * / • 变为优雅菱点
      safe = safe.replace(/^\s*[-*•]\s+/, '<span class="ai-md-bullet">✧</span> ');
      safe = safe.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
      safe = safe.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
      safe = safe.replace(/(【[^】\n]{2,28}】)/g, '<span class="ai-sec-tag">$1</span>');
      return safe;
    });
    return out.join('\n').replace(/(<\/div>)\n+/g, '$1\n');
  }

  function syncSetupForUI() {
    document.querySelectorAll('.sitter-pill[data-for]').forEach(b => {
      b.classList.toggle('active', b.dataset.for === state.readingFor);
    });
    const showFriendExtras = state.readingFor === 'friend';
    const nameWrap = document.getElementById('sitter-name-wrap');
    const friendActions = document.getElementById('friend-draw-actions');
    if (nameWrap && !isSalonMode()) nameWrap.hidden = !showFriendExtras;
    if (friendActions) friendActions.hidden = !showFriendExtras;
  }

  function isSalonMode() {
    return state.mode === 'salon';
  }

  function getAdviceHeading() {
    if (isSalonMode()) {
      return state.sitterName ? `✧ 给${state.sitterName}的小建议：` : '✧ 给你的小建议：';
    }
    if (state.readingFor === 'friend') {
      return state.sitterName ? `✧ 给${state.sitterName}的小建议：` : '✧ 给朋友的小建议：';
    }
    return '✧ 给大宝的小建议：';
  }

  // UTF-8 安全 Base64URL 编解码（用于微信异地邀请链接 & 朋友抽牌回执）
  function encodeSharePayload(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeSharePayload(code) {
    const b64 = String(code || '').trim().replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const bin = atob(b64 + pad);
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function getCleanBasePageUrl() {
    return `${location.origin}${location.pathname}`;
  }

  // 兼容微信内置浏览器 / 非 HTTPS 局域网的安全剪贴板复制
  async function copyTextSafe(text) {
    const str = String(text || '');
    if (!str) return false;
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(str);
        return true;
      } catch (_) {}
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, str.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (_) {
      return false;
    }
  }

  // 中文塔罗常见别名映射（解决新手搜“愚者/钱币十/宝剑A/魔鬼/倒吊人”搜不到的痛点）
  const TAROT_ALIAS_PAIRS = [
    ['愚者', '愚人'], ['女教皇', '女祭司'], ['高阶女祭司', '女祭司'], ['女皇', '皇后'],
    ['教宗', '教皇'], ['情侣', '恋人'], ['隐者', '隐士'], ['命运轮', '命运之轮'],
    ['倒吊人', '吊人'], ['悬吊者', '吊人'], ['死亡', '死神'], ['魔鬼', '恶魔'],
    ['撒旦', '恶魔'], ['星辰', '星星'], ['审讯', '审判'],
    ['钱币', '星币'], ['金币', '星币'], ['五角星', '星币'],
    ['魔杖', '权杖'], ['法杖', '权杖'], ['木杖', '权杖'],
    ['水杯', '圣杯'], ['利剑', '宝剑'],
    ['侍卫', '侍从'], ['随从', '侍从'], ['王后', '皇后'],
    ['10', '十'], ['9', '九'], ['8', '八'], ['7', '七'], ['6', '六'],
    ['5', '五'], ['4', '四'], ['3', '三'], ['2', '二']
  ];

  function normalizeTarotSearch(raw) {
    let s = String(raw || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!s) return '';
    // 先把 A / ace / 1 / 一 尾缀或花色+A 归一为 王牌
    s = s.replace(/(权杖|圣杯|宝剑|星币|钱币|金币|魔杖)(ace|a|1|一)$/i, '$1王牌');
    s = s.replace(/^(ace|a|1|一)(权杖|圣杯|宝剑|星币|钱币|金币|魔杖)$/i, '$2王牌');
    for (const [from, to] of TAROT_ALIAS_PAIRS) {
      if (s.includes(from)) s = s.split(from).join(to);
    }
    return s;
  }

  function matchCardSearch(card, rawQuery, includeKeywords = false) {
    const qRaw = String(rawQuery || '').trim().toLowerCase();
    if (!qRaw) return true;
    const qNorm = normalizeTarotSearch(qRaw);
    const parts = [card.name, card.en, card.numeral, card.suitLabel, card.element, card.astro];
    if (includeKeywords) parts.push(...card.up.kw, ...card.rev.kw);
    const hay = parts.join(' ').toLowerCase();
    const hayNoSpace = hay.replace(/\s+/g, '');
    if (hay.includes(qRaw) || hayNoSpace.includes(qRaw)) return true;
    if (qNorm && (hay.includes(qNorm) || hayNoSpace.includes(qNorm))) return true;
    // 兼容把“王牌”当“一/1/a”或单搜“ace”
    if ((qRaw === 'ace' || qRaw === 'a') && card.name.includes('王牌')) return true;
    return false;
  }

  // 解析牌位标题与说明（自动代入「二选一」真实选项名与「补抽指引牌」标注）
  function getPositionInfo(spread, idx, pickedItem, choiceA = state.choiceA, choiceB = state.choiceB) {
    if (pickedItem && pickedItem.isClarifier) {
      return {
        title: pickedItem.posTitle || '补充指引',
        hint: pickedItem.posHint || '针对当前牌阵的细节补充与深层显化'
      };
    }
    const base = spread.positions[idx] || { title: `第${idx + 1}张`, hint: '' };
    if (spread.id === 'choice5') {
      const a = (choiceA || '').trim();
      const b = (choiceB || '').trim();
      if (idx === 1 && a) return { title: `A·${a}（过程）`, hint: `选择「${a}」会经历的过程与体验` };
      if (idx === 2 && a) return { title: `A·${a}（结果）`, hint: `选择「${a}」带来的阶段走向` };
      if (idx === 3 && b) return { title: `B·${b}（过程）`, hint: `选择「${b}」会经历的过程与体验` };
      if (idx === 4 && b) return { title: `B·${b}（结果）`, hint: `选择「${b}」带来的阶段走向` };
    }
    return base;
  }

  function getItemsWithPositions(spread) {
    return state.pickedCards.map((p, i) => {
      const pos = getPositionInfo(spread, i, p);
      return { ...p, posTitle: pos.title, posHint: pos.hint };
    });
  }

  function syncChoiceOptionsUI() {
    const bar = document.getElementById('choice-options-bar');
    if (bar) bar.hidden = state.selectedSpreadId !== 'choice5' || Boolean(state.inviteSession);
    const physBar = document.getElementById('phys-choice-options-bar');
    if (physBar) physBar.hidden = state.physSpreadId !== 'choice5';
  }

  function syncAiToneUI() {
    document.querySelectorAll('#ai-tone-row .tone-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tone === state.aiTone);
    });
  }

  // ==================== 本地存储 ====================
  function loadLocalData() {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS) || '{}');
      if (prefs.mode === 'salon' || prefs.mode === 'master') state.mode = prefs.mode;
      if (prefs.theme === 'light' || prefs.theme === 'dark') state.theme = prefs.theme;
      if (prefs.deckStyle === 'color' || prefs.deckStyle === 'rosegold') state.deckStyle = prefs.deckStyle;
      if (typeof prefs.allowReversals === 'boolean') state.allowReversals = prefs.allowReversals;
      if (typeof prefs.soundEnabled === 'boolean') state.soundEnabled = prefs.soundEnabled;
      if (prefs.aiTone === 'gentle' || prefs.aiTone === 'direct' || prefs.aiTone === 'mystic') state.aiTone = prefs.aiTone;
    } catch (_) {}

    try {
      const savedSet = JSON.parse(localStorage.getItem(STORAGE_SETTINGS) || 'null');
      if (savedSet) {
        const rawAi = savedSet.ai || {};
        const oldKey = String(rawAi.apiKey || '').trim();
        const isLegacyRevoked = oldKey.endsWith('5d899b78');
        const needsAutoMigrate =
          isLegacyRevoked ||
          (!rawAi.provider) ||
          (rawAi.provider === 'deepseek' && !oldKey);
        const mergedAi = needsAutoMigrate
          ? { ...DEFAULT_SETTINGS.ai }
          : { ...DEFAULT_SETTINGS.ai, ...rawAi };
        state.settings = {
          ...DEFAULT_SETTINGS,
          ...savedSet,
          ai: mergedAi
        };
        if (needsAutoMigrate) {
          localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(state.settings));
        }
      }
    } catch (_) {}

    try {
      const j = JSON.parse(localStorage.getItem(STORAGE_JOURNAL) || '[]');
      if (Array.isArray(j)) state.journal = j;
    } catch (_) {}

    try {
      const daily = JSON.parse(localStorage.getItem(STORAGE_DAILY) || 'null');
      if (daily && daily.dateKey === getTodayKey() && getCardById(daily.cardId)) {
        state.dailyRecord = daily;
      }
    } catch (_) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_PREFS, JSON.stringify({
        mode: state.mode,
        theme: state.theme,
        deckStyle: state.deckStyle,
        allowReversals: state.allowReversals,
        soundEnabled: state.soundEnabled,
        aiTone: state.aiTone
      }));
    } catch (_) {}
  }

  function applyThemeUI() {
    const isLight = state.theme === 'light';
    document.documentElement.classList.remove('boot-light');
    document.body.classList.toggle('theme-light', isLight);
    const icon = document.getElementById('theme-icon');
    const btn = document.getElementById('toggle-theme');
    if (icon) icon.textContent = isLight ? '☾' : '☀';
    if (btn) {
      btn.title = isLight ? '切换回暗夜黑绒深色主题' : '切换至晨光象牙白浅色主题';
      btn.classList.toggle('active', isLight);
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isLight ? '#faf3ef' : '#0b080d');
  }

  function saveSettingsStorage() {
    try {
      localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(state.settings));
    } catch (_) {}
  }

  function saveJournalStorage() {
    try {
      localStorage.setItem(STORAGE_JOURNAL, JSON.stringify(state.journal));
    } catch (_) {}
    updateJournalBadge();
  }

  function saveDailyStorage() {
    try {
      localStorage.setItem(STORAGE_DAILY, JSON.stringify(state.dailyRecord));
    } catch (_) {}
  }

  // ==================== 双视角切换（主理人高人视角 ↔ 对外沙龙访客） ====================
  function applyModeUI() {
    const salon = isSalonMode();
    document.documentElement.classList.remove('boot-salon');
    document.body.classList.toggle('mode-salon', salon);
    document.body.classList.toggle('mode-master', !salon);

    const salonName = (state.inviteSession && state.inviteSession.n) || state.settings.salonName || DEFAULT_SETTINGS.salonName;
    document.getElementById('brand-title').textContent = salon ? salonName : '大宝专属的塔罗世界';
    document.getElementById('brand-sub').textContent = salon
      ? 'WHISPER OF ROSES · RIDER-WAITE TAROT SALON'
      : "DABAO'S TAROT SANCTUARY · 花之密语玫瑰金韦特";
    document.title = salon ? `${salonName} · 玫瑰金韦特塔罗` : '大宝专属的塔罗世界 · 花之密语玫瑰金韦特';

    document.getElementById('footer-brand-line').textContent = salon
      ? `✦ ${salonName} · 经典莱德-韦特 78 张玫瑰金蚀刻珍藏版 ✦`
      : '✦ 大宝专属的塔罗世界 · 经典莱德-韦特 78 张玫瑰金蚀刻珍藏版 ✦';

    document.getElementById('daily-heading').textContent = salon ? '今日守护指引牌' : '大宝的今日守护牌';

    // 同步入场封面文案（访客模式绝不露“大宝”）
    const wTitle = document.getElementById('welcome-title');
    const wEn = document.getElementById('welcome-en');
    const wQuote = document.getElementById('welcome-quote');
    if (wTitle) wTitle.textContent = salon ? salonName : '大宝专属的塔罗世界';
    if (wEn) wEn.textContent = salon ? 'WHISPER OF ROSES · TAROT SALON' : "DABAO'S TAROT SANCTUARY";
    if (wQuote) wQuote.textContent = salon ? '静心落座，聆听玫瑰金箔间的温柔指引' : '静心片刻，聆听玫瑰金箔间的温柔低语';

    const modeBtn = document.getElementById('toggle-salon-mode');
    const modeIcon = document.getElementById('mode-switch-icon');
    const modeLabel = document.getElementById('mode-switch-label');
    const sitterLabelEl = document.querySelector('#sitter-name-wrap label');
    if (salon) {
      modeBtn.classList.remove('active');
      modeIcon.textContent = '🔒';
      modeLabel.textContent = '主理人解锁';
      // 访客模式下自动显示称呼输入框，文案改为亲切的「你的称呼」，并确保图鉴切回78张牌面
      document.getElementById('sitter-name-wrap').hidden = false;
      if (sitterLabelEl) sitterLabelEl.textContent = '你的称呼：';
      state.libraryMode = 'deck';
      const ldh = document.getElementById('library-deck-header');
      const lg = document.getElementById('library-grid');
      const dgp = document.getElementById('dabao-guide-panel');
      if (ldh) ldh.hidden = false;
      if (lg) lg.hidden = false;
      if (dgp) dgp.hidden = true;
      if (state.view === 'physical' || state.view === 'journal') {
        switchView('reading');
      }
    } else {
      modeBtn.classList.add('active');
      modeIcon.textContent = '👁';
      modeLabel.textContent = '切至沙龙访客';
      document.getElementById('sitter-name-wrap').hidden = state.readingFor !== 'friend';
      if (sitterLabelEl) sitterLabelEl.textContent = '对方称呼：';
    }

    // 如果当前正在展示解牌结果，实时刷新可见区块（切访客立刻隐藏高人秘镜与私密昵称）
    if (!document.getElementById('reading-results').hidden && state.pickedCards.length > 0) {
      renderReadingResults(false);
    }
    if (state.view === 'daily') {
      renderDailyView();
    }
  }

  function handleModeToggleClick() {
    if (!isSalonMode()) {
      // 从主理人 → 切入沙龙访客模式（一键隐身并持久化，刷新也不会穿帮）
      state.mode = 'salon';
      savePrefs();
      applyModeUI();
      sfx.pick();
      showToast(`已切入「${state.settings.salonName}」访客模式，私密内容已隐藏`);
      return;
    }

    // 从沙龙访客 → 解锁主理人高人视角
    const pin = (state.settings.masterPin || '').trim();
    if (pin && pin.length === 4) {
      openPinModal();
    } else {
      state.mode = 'master';
      savePrefs();
      applyModeUI();
      sfx.flip();
      showToast('已回到「大宝高人秘镜」主理人视角 ✦');
    }
  }

  // ==================== 4 位暗码解锁弹窗 ====================
  let pinInputBuf = '';
  function openPinModal() {
    pinInputBuf = '';
    updatePinDots();
    document.getElementById('pin-error').hidden = true;
    document.getElementById('pin-modal').hidden = false;
  }

  function updatePinDots() {
    const dots = document.querySelectorAll('#pin-dots span');
    dots.forEach((dot, i) => dot.classList.toggle('filled', i < pinInputBuf.length));
  }

  function handlePinKey(k) {
    if (k === 'clear') {
      pinInputBuf = '';
      updatePinDots();
      document.getElementById('pin-error').hidden = true;
      return;
    }
    if (k === 'del') {
      pinInputBuf = pinInputBuf.slice(0, -1);
      updatePinDots();
      return;
    }
    if (pinInputBuf.length >= 4) return;
    pinInputBuf += k;
    updatePinDots();
    sfx.pick();

    if (pinInputBuf.length === 4) {
      if (pinInputBuf === state.settings.masterPin) {
        document.getElementById('pin-modal').hidden = true;
        state.mode = 'master';
        savePrefs();
        applyModeUI();
        sfx.complete();
        if (typeof state.pendingPinAction === 'function') {
          const fn = state.pendingPinAction;
          state.pendingPinAction = null;
          fn();
        } else {
          showToast('暗码验证通过，欢迎回到大宝高人秘镜 ✦');
        }
      } else {
        document.getElementById('pin-error').hidden = false;
        setTimeout(() => {
          pinInputBuf = '';
          updatePinDots();
        }, 420);
      }
    }
  }

  // ==================== 星尘背景动画 ====================
  function initStardust() {
    const canvas = document.getElementById('stardust-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0;
    let particles = [];

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
      const count = Math.min(68, Math.floor((w * h) / 22000));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 1.6 + 0.4,
        vx: (Math.random() - 0.5) * 0.16,
        vy: -Math.random() * 0.22 - 0.04,
        alpha: Math.random() * 0.65 + 0.2,
        phase: Math.random() * Math.PI * 2
      }));
    }

    function tick() {
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.phase += 0.02;
        if (p.y < -8) { p.y = h + 8; p.x = Math.random() * w; }
        if (p.x < -8) p.x = w + 8;
        if (p.x > w + 8) p.x = -8;
        const a = p.alpha * (0.65 + 0.35 * Math.sin(p.phase));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = state.theme === 'light'
          ? `rgba(186, 114, 102, ${(a * 0.55).toFixed(3)})`
          : `rgba(244, 206, 192, ${a.toFixed(3)})`;
        ctx.fill();
      }
      requestAnimationFrame(tick);
    }

    resize();
    window.addEventListener('resize', resize);
    tick();
  }

  function attachGlare(el) {
    if (!el || el.dataset.glareBound) return;
    el.dataset.glareBound = '1';
    el.addEventListener('mousemove', e => {
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${(((e.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(((e.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
    });
  }

  // ==================== 顶部开关 & 导航 ====================
  function syncHeaderToggles() {
    const styleBtn = document.getElementById('toggle-deck-style');
    styleBtn.classList.toggle('active', state.deckStyle === 'rosegold');
    document.getElementById('deck-style-label').textContent = state.deckStyle === 'rosegold' ? '玫瑰金蚀刻' : '经典原版彩图';

    const revBtn = document.getElementById('toggle-reversals');
    revBtn.classList.toggle('active', state.allowReversals);
    document.getElementById('reversals-label').textContent = state.allowReversals ? '含逆位' : '仅正位';

    document.getElementById('toggle-sound').classList.toggle('active', state.soundEnabled);
  }

  function refreshAllCardImages() {
    document.querySelectorAll('img[data-card-id]').forEach(img => {
      const card = getCardById(img.dataset.cardId);
      if (card) img.src = getCardImg(card);
    });
  }

  function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll('.nav-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.view === viewName);
    });
    document.querySelectorAll('.view-section').forEach(sec => {
      const active = sec.id === `view-${viewName}`;
      sec.hidden = !active;
      sec.classList.toggle('active', active);
    });
    if (viewName === 'physical') renderPhysicalView();
    if (viewName === 'daily') renderDailyView();
    if (viewName === 'library') renderLibraryGrid();
    if (viewName === 'journal') renderJournal();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateJournalBadge() {
    const badge = document.getElementById('journal-badge');
    if (state.journal.length > 0) {
      badge.hidden = false;
      badge.textContent = state.journal.length;
    } else {
      badge.hidden = true;
    }
  }

  // ==================== Setup 阶段 ====================
  function renderSetupView() {
    const chipsWrap = document.getElementById('prompt-chips');
    chipsWrap.innerHTML = QUICK_PROMPTS.map(q =>
      `<button type="button" class="prompt-chip" data-q="${escapeHtml(q)}">${escapeHtml(q)}</button>`
    ).join('');

    chipsWrap.querySelectorAll('.prompt-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const input = document.getElementById('question-input');
        input.value = btn.dataset.q;
        state.question = btn.dataset.q;
        document.getElementById('clear-question').hidden = false;
        input.dispatchEvent(new Event('input'));
        sfx.pick();
      });
    });

    const grid = document.getElementById('spread-grid');
    grid.innerHTML = TAROT_SPREADS.map(sp => {
      const icons = Array.from({ length: sp.count }, () => '<i></i>').join('');
      const selected = sp.id === state.selectedSpreadId ? 'selected' : '';
      return `
        <button type="button" class="spread-card ${selected}" data-spread="${sp.id}">
          <div class="spread-top">
            <div class="spread-mini-icons">${icons}</div>
            <span class="spread-tag">${sp.tag}</span>
          </div>
          <div class="spread-name">${sp.name} · ${sp.count}张</div>
          <div class="spread-en">${sp.en}</div>
          <div class="spread-desc">${sp.desc}</div>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('.spread-card').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedSpreadId = btn.dataset.spread;
        grid.querySelectorAll('.spread-card').forEach(b => b.classList.toggle('selected', b === btn));
        syncChoiceOptionsUI();
        sfx.pick();
      });
    });
    syncChoiceOptionsUI();
  }

  // ==================== 洗牌、三叠切牌与扇面抽牌（带定时器防竞态管理） ====================
  let activeTimers = [];
  function scheduleTimer(fn, ms) {
    const id = setTimeout(() => {
      activeTimers = activeTimers.filter(t => t !== id);
      fn();
    }, ms);
    activeTimers.push(id);
    return id;
  }

  function clearAllFlowTimers() {
    activeTimers.forEach(id => clearTimeout(id));
    activeTimers = [];
    if (state.aiAbortController) {
      state.aiAbortController.abort();
      state.aiAbortController = null;
    }
  }

  function startReading(quickDraw = false) {
    clearAllFlowTimers();
    state.question = document.getElementById('question-input').value.trim();
    state.choiceA = state.selectedSpreadId === 'choice5'
      ? (document.getElementById('choice-opt-a')?.value.trim() || '')
      : '';
    state.choiceB = state.selectedSpreadId === 'choice5'
      ? (document.getElementById('choice-opt-b')?.value.trim() || '')
      : '';
    state.sitterName = (isSalonMode() || state.readingFor === 'friend')
      ? document.getElementById('sitter-name-input').value.trim()
      : '';

    state.shuffledDeck = shuffleArray(TAROT_DECK);
    state.fanOffset = 0;
    state.pickedCards = [];
    state.savedCurrentReading = false;
    state.currentJournalId = null;
    state.aiSecretText = '';
    state.aiFollowups = [];
    state.aiPromptCtx = null;
    state.salonNoteText = '';
    state.currentMasterAnalysis = null;
    state.previewFanCardId = null;

    const spread = getSpreadById(state.selectedSpreadId);

    document.getElementById('stage-setup').hidden = true;
    document.getElementById('stage-draw').hidden = false;
    document.getElementById('reading-results').hidden = true;
    document.getElementById('handoff-complete-card').hidden = true;
    document.getElementById('invite-receipt-card').hidden = true;
    document.getElementById('btn-reshuffle').hidden = false;
    document.getElementById('btn-auto-pick').hidden = false;

    const sitterTag = state.sitterName ? ` · 致 ${state.sitterName}` : '';
    document.getElementById('draw-spread-name').textContent = `${spread.name} · ${spread.count}张${sitterTag}`;
    document.getElementById('draw-question-echo').textContent = state.question
      ? `「${state.question}」`
      : '静心感受此刻的能量指引';
    document.getElementById('target-count').textContent = spread.count;
    document.getElementById('picked-count').textContent = '0';

    const saveBtn = document.getElementById('btn-save-journal');
    saveBtn.disabled = false;
    saveBtn.innerHTML = '<span>☾ 保存到日记</span>';

    renderSpreadSlots();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (quickDraw) {
      document.getElementById('shuffle-arena').hidden = true;
      document.getElementById('fan-container').hidden = true;
      document.getElementById('ritual-prompt').textContent = '已为你从 78 张洗匀牌组中感应抽好，正在依次揭晓…';
      autoPickRemaining(true);
    } else {
      runShuffleAnimation();
    }
  }

  function runShuffleAnimation() {
    clearAllFlowTimers();
    const arena = document.getElementById('shuffle-arena');
    const deckEl = document.getElementById('shuffle-deck');
    const fanContainer = document.getElementById('fan-container');
    const prompt = document.getElementById('ritual-prompt');

    arena.hidden = false;
    fanContainer.hidden = true;
    prompt.textContent = '第一步 · 正在轻柔洗牌，请深呼吸并聚焦心中的问题…';

    state.shuffledDeck = shuffleArray(TAROT_DECK);
    state.fanOffset = 0;

    deckEl.innerHTML = Array.from({ length: 9 }, (_, i) => `
      <div class="shuffle-card" style="z-index:${i}; transform: translateY(${-i * 1.4}px);">${CARD_BACK_SVG}</div>
    `).join('');

    const cards = Array.from(deckEl.querySelectorAll('.shuffle-card'));
    sfx.shuffle();

    // 1. 交错洗牌
    scheduleTimer(() => {
      cards.forEach((c, idx) => c.classList.add(idx % 2 === 0 ? 'shuffling-left' : 'shuffling-right'));
    }, 90);

    // 2. 聚拢后进行三叠切牌
    scheduleTimer(() => {
      prompt.textContent = '第二步 · 三叠切牌定气场，静待直觉落位…';
      sfx.cut();
      cards.forEach((c, idx) => {
        c.classList.remove('shuffling-left', 'shuffling-right');
        if (idx < 3) c.classList.add('cut-left');
        else if (idx < 6) c.classList.add('cut-mid');
        else c.classList.add('cut-right');
      });
    }, 560);

    // 3. 重新合牌归位
    scheduleTimer(() => {
      cards.forEach((c, idx) => {
        c.classList.remove('cut-left', 'cut-mid', 'cut-right');
        c.style.transform = `translateY(${-idx * 1.2}px)`;
      });
    }, 1080);

    // 4. 展开玫瑰金扇面
    scheduleTimer(() => {
      arena.hidden = true;
      fanContainer.hidden = false;
      buildFanCards();
      const spread = getSpreadById(state.selectedSpreadId);
      const remain = spread.count - state.pickedCards.length;
      prompt.textContent = remain > 0
        ? `请凭第一直觉，从玫瑰金扇面中轻点抽取 ${remain} 张牌`
        : '所有牌已就位，轻点牌背揭晓结果吧';
    }, 1440);
  }

  function buildFanCards() {
    const fanArc = document.getElementById('fan-arc');
    const isMobile = window.innerWidth <= 780;
    const fanSize = isMobile ? 13 : 25;

    const pickedIds = new Set(state.pickedCards.map(p => p.card.id));
    const available = state.shuffledDeck.filter(c => !pickedIds.has(c.id));

    const start = state.fanOffset % Math.max(1, available.length);
    const slice = [];
    for (let i = 0; i < Math.min(fanSize, available.length); i++) {
      slice.push(available[(start + i) % available.length]);
    }
    state.fanPool = slice;

    const total = slice.length;
    const maxSpreadX = isMobile ? Math.min(window.innerWidth * 0.31, 112) : 370;
    const maxAngle = isMobile ? 22 : 34;

    fanArc.innerHTML = slice.map((card, i) => {
      const t = total > 1 ? (i / (total - 1)) * 2 - 1 : 0;
      const tx = t * maxSpreadX;
      const ty = Math.pow(t, 2) * (isMobile ? 28 : 42);
      const rot = t * maxAngle;
      return `
        <div class="fan-card" data-card-id="${card.id}"
             style="--tx:${tx.toFixed(1)}px; --ty:${ty.toFixed(1)}px; --rot:${rot.toFixed(1)}deg; z-index:${i + 1};">
          ${CARD_BACK_SVG}
        </div>
      `;
    }).join('');

    fanArc.querySelectorAll('.fan-card').forEach(el => {
      el.addEventListener('click', () => handlePickFromFan(el));
    });
    state.previewFanCardId = null;
  }

  function handlePickFromFan(cardEl) {
    const spread = getSpreadById(state.selectedSpreadId);
    if (state.pickedCards.length >= spread.count || cardEl.classList.contains('picked')) return;
    const cardId = cardEl.dataset.cardId;
    const card = getCardById(cardId);
    if (!card) return;

    // 手机 / 触屏端采用「两步直觉选牌」：首点玫瑰金浮起预选 + 轻震，再点抽出（防止手指误触）
    const isTouchUI = window.innerWidth <= 780 || window.matchMedia('(hover: none)').matches;
    if (isTouchUI && state.previewFanCardId !== cardId) {
      document.querySelectorAll('.fan-card.selected-preview').forEach(c => c.classList.remove('selected-preview'));
      cardEl.classList.add('selected-preview');
      state.previewFanCardId = cardId;
      if (navigator.vibrate) navigator.vibrate(12);
      sfx.pick();
      document.getElementById('ritual-prompt').textContent = '✦ 已浮起这张直觉牌 · 再点一次即可抽出，或轻点其他牌换选';
      return;
    }

    state.previewFanCardId = null;
    cardEl.classList.remove('selected-preview');
    cardEl.classList.add('picked');
    if (navigator.vibrate) navigator.vibrate([10, 26, 12]);
    sfx.pick();

    const reversed = state.allowReversals ? Math.random() < 0.34 : false;
    state.pickedCards.push({ card, reversed, revealed: false });

    document.getElementById('picked-count').textContent = state.pickedCards.length;
    renderSpreadSlots();

    const remain = spread.count - state.pickedCards.length;
    if (remain > 0) {
      document.getElementById('ritual-prompt').textContent = `已感应第 ${state.pickedCards.length} 张 · 还需要抽取 ${remain} 张`;
    } else {
      document.getElementById('fan-container').hidden = true;
      document.getElementById('btn-auto-pick').hidden = true;
      document.getElementById('btn-reshuffle').hidden = true;
      if (state.inviteSession) {
        // 微信异地朋友抽牌完成：生成专属抽牌回执发回给大宝
        showInviteReceiptCard();
      } else if (state.handoffDrawing) {
        // 面对面递给朋友抽牌完成：优雅封存，交还主理人揭晓
        document.getElementById('ritual-prompt').textContent = '✦ 牌阵已安静封存，请将手机交还主理人';
        document.getElementById('reveal-bar').hidden = true;
        document.getElementById('handoff-complete-card').hidden = false;
      } else {
        document.getElementById('ritual-prompt').textContent = '✦ 牌阵已就位！点击每张牌背亲自翻开，或一键全部翻开';
        document.getElementById('reveal-bar').hidden = false;
      }
    }
  }

  function showInviteReceiptCard() {
    const spread = getSpreadById(state.selectedSpreadId);
    const payload = {
      sp: spread.id,
      q: state.question || '',
      sn: state.sitterName || '',
      c: state.pickedCards.map(p => [p.card.id, p.reversed ? 1 : 0])
    };
    const code = encodeSharePayload(payload);
    const url = `${getCleanBasePageUrl()}?receipt=${code}`;
    const msg = `我已完成「${spread.name}」玫瑰金塔罗抽牌啦 ✦ 点开链接就能看到我亲手抽的牌：\n${url}`;

    document.getElementById('ritual-prompt').textContent = '✦ 感应完成！请复制下方回执发回微信给塔罗师';
    document.getElementById('reveal-bar').hidden = true;
    document.getElementById('invite-receipt-text').value = msg;
    document.getElementById('invite-receipt-card').hidden = false;
    sfx.complete();
  }

  function startFriendHandoffDraw() {
    state.readingFor = 'friend';
    state.handoffDrawing = true;
    state.mode = 'salon';
    savePrefs();
    applyModeUI();
    startReading(false);
    showToast('已进入纯粹沙龙视角，现在可以把手机递给朋友亲自抽牌啦 ✦');
  }

  function finishHandoffUnlock() {
    const unlockNow = () => {
      state.handoffDrawing = false;
      state.readingFor = 'friend';
      document.getElementById('handoff-complete-card').hidden = true;
      document.getElementById('ritual-prompt').textContent = '✦ 欢迎主理人接手！轻点牌背或一键全部翻开，高人秘镜已就绪';
      document.getElementById('reveal-bar').hidden = false;
      renderSpreadSlots();
      showToast('已接手朋友抽出的牌阵，点击翻开即刻开启高人秘镜 ✦');
    };

    const pin = (state.settings.masterPin || '').trim();
    if (pin && pin.length === 4 && isSalonMode()) {
      state.pendingPinAction = unlockNow;
      openPinModal();
    } else {
      state.mode = 'master';
      savePrefs();
      applyModeUI();
      unlockNow();
    }
  }

  function openInviteSendModal() {
    const spread = getSpreadById(state.selectedSpreadId);
    const q = document.getElementById('question-input').value.trim();
    const payload = {
      s: spread.id,
      q,
      n: state.settings.salonName || DEFAULT_SETTINGS.salonName
    };
    const code = encodeSharePayload(payload);
    const link = `${getCleanBasePageUrl()}?invite=${code}`;
    const text = `我为你布好了「${spread.name}（${spread.count}张）」玫瑰金塔罗阵 ✦\n点开链接静心默念问题、亲手抽出你的牌，抽完把回执发回我就好：\n${link}`;

    document.getElementById('invite-modal-title').textContent = '💌 微信异地邀请朋友抽牌';
    const isLocalHost = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
    document.getElementById('invite-modal-sub').textContent = isLocalHost
      ? '提示：当前为本机测试链接；拖包上线成 https:// 网址后，异地微信朋友点开就能直接抽牌并把回执发回给你'
      : '复制下面这段温柔邀请发给朋友；对方在自己微信点开抽完发回回执即可 1:1 还原';
    document.getElementById('invite-share-text').value = text;
    document.getElementById('invite-send-panel').hidden = false;
    document.getElementById('invite-receive-panel').hidden = true;
    document.getElementById('invite-modal').hidden = false;
  }

  function openReceiptReceiveModal() {
    document.getElementById('invite-modal-title').textContent = '📥 还原朋友的抽牌回执';
    document.getElementById('invite-modal-sub').textContent = '把朋友发回给你的整段微信消息（含 ?receipt=... 链接）直接粘进来即可';
    document.getElementById('receipt-paste-input').value = '';
    document.getElementById('invite-send-panel').hidden = true;
    document.getElementById('invite-receive-panel').hidden = false;
    document.getElementById('invite-modal').hidden = false;
  }

  function restoreFromReceiptCode(rawInput) {
    const str = String(rawInput || '').trim();
    const match = str.match(/receipt=([A-Za-z0-9_-]+)/);
    const code = match ? match[1] : str;
    try {
      const data = decodeSharePayload(code);
      if (!data || !Array.isArray(data.c) || data.c.length === 0) {
        throw new Error('回执内容不完整');
      }
      const spread = getSpreadById(data.sp);
      const cards = data.c.map(([cid, rev]) => {
        const card = getCardById(cid);
        return card ? { card, reversed: !!rev, revealed: true } : null;
      }).filter(Boolean);
      if (cards.length === 0) throw new Error('未能识别牌面信息');

      // 切回主理人视角 + 为朋友解牌，直接展示还原牌阵与高人秘镜
      state.inviteSession = null;
      state.handoffDrawing = false;
      document.body.classList.remove('mode-invite-guest');
      state.mode = 'master';
      savePrefs();
      applyModeUI();

      state.selectedSpreadId = spread.id;
      state.readingFor = 'friend';
      state.sitterName = data.sn || '';
      state.question = data.q || '';
      state.pickedCards = cards;
      state.savedCurrentReading = false;
      state.currentJournalId = null;
      state.aiSecretText = '';
      state.aiFollowups = [];
      state.aiPromptCtx = null;
      state.salonNoteText = '';

      switchView('reading');
      document.getElementById('stage-setup').hidden = true;
      document.getElementById('stage-draw').hidden = false;
      document.getElementById('shuffle-arena').hidden = true;
      document.getElementById('fan-container').hidden = true;
      document.getElementById('reveal-bar').hidden = true;
      document.getElementById('handoff-complete-card').hidden = true;
      document.getElementById('invite-receipt-card').hidden = true;
      document.getElementById('btn-auto-pick').hidden = true;
      document.getElementById('btn-reshuffle').hidden = true;

      const sitterTag = state.sitterName ? ` · 致 ${state.sitterName}` : ' · 朋友亲抽回执';
      document.getElementById('draw-spread-name').textContent = `${spread.name}${sitterTag}`;
      document.getElementById('draw-question-echo').textContent = state.question ? `「${state.question}」` : '朋友已通过微信亲自感应抽牌';
      document.getElementById('ritual-prompt').textContent = '✦ 已 1:1 还原朋友亲手抽出的牌阵，高人秘镜已就绪';

      const saveBtn = document.getElementById('btn-save-journal');
      saveBtn.disabled = false;
      saveBtn.innerHTML = '<span>☾ 保存到日记</span>';

      renderSpreadSlots();
      renderReadingResults(true);
      document.getElementById('invite-modal').hidden = true;
      sfx.complete();
      showToast('已成功还原朋友亲手抽出的牌阵 ✦');
      return true;
    } catch (err) {
      console.error(err);
      showToast('未能识别回执，请确认完整复制了朋友发回的链接');
      return false;
    }
  }

  function handleStartupUrlParams() {
    const params = new URLSearchParams(location.search);
    const inviteCode = params.get('invite');
    const receiptCode = params.get('receipt');

    if (inviteCode) {
      try {
        const data = decodeSharePayload(inviteCode);
        state.inviteSession = data;
        state.mode = 'salon';
        state.selectedSpreadId = getSpreadById(data.s).id;
        document.body.classList.add('mode-invite-guest');
        applyModeUI();

        const spread = getSpreadById(state.selectedSpreadId);
        document.getElementById('setup-hero-heading').textContent = `专属抽牌间 · ${spread.name}（${spread.count}张）`;
        document.getElementById('setup-hero-desc').textContent = '静心写下你想问的事，亲手从玫瑰金扇面抽出属于你的牌，抽完把回执发回微信即可';
        if (data.q) {
          document.getElementById('question-input').value = data.q;
          document.getElementById('clear-question').hidden = false;
        }
        renderSetupView();
        // 异地邀请模式下锁定已布好的牌阵，隐藏牌阵切换区与速抽按钮，让朋友专注写问题与抽牌
        document.getElementById('spread-grid').closest('.setup-block').hidden = true;
        document.getElementById('btn-quick-draw').hidden = true;
      } catch (_) {}
      return true;
    }

    if (receiptCode) {
      // 清除 URL 参数并直接还原朋友抽牌结果
      try { history.replaceState(null, '', location.pathname); } catch (_) {}
      const cover = document.getElementById('welcome-cover');
      if (cover) cover.hidden = true;
      restoreFromReceiptCode(receiptCode);
      return true;
    }
    return false;
  }

  function autoPickRemaining(alsoReveal = false) {
    clearAllFlowTimers();
    const spread = getSpreadById(state.selectedSpreadId);
    const pickedIds = new Set(state.pickedCards.map(p => p.card.id));
    const pool = state.shuffledDeck.filter(c => !pickedIds.has(c.id));

    let idx = 0;
    while (state.pickedCards.length < spread.count && idx < pool.length) {
      const card = pool[idx++];
      const reversed = state.allowReversals ? Math.random() < 0.34 : false;
      state.pickedCards.push({ card, reversed, revealed: false });
    }
    sfx.pick();

    document.getElementById('picked-count').textContent = state.pickedCards.length;
    document.getElementById('shuffle-arena').hidden = true;
    document.getElementById('fan-container').hidden = true;
    document.getElementById('btn-auto-pick').hidden = true;
    renderSpreadSlots();

    if (alsoReveal) {
      document.getElementById('reveal-bar').hidden = true;
      scheduleTimer(() => revealAllCards(), 240);
    } else if (state.inviteSession) {
      document.getElementById('btn-reshuffle').hidden = true;
      showInviteReceiptCard();
    } else if (state.handoffDrawing) {
      document.getElementById('btn-reshuffle').hidden = true;
      document.getElementById('ritual-prompt').textContent = '✦ 牌阵已安静封存，请将手机交还主理人';
      document.getElementById('reveal-bar').hidden = true;
      document.getElementById('handoff-complete-card').hidden = false;
    } else {
      document.getElementById('ritual-prompt').textContent = '✦ 牌阵已就位！点击每张牌背亲自翻开，或一键全部翻开';
      document.getElementById('reveal-bar').hidden = false;
    }
  }

  function renderSpreadSlots() {
    const spread = getSpreadById(state.selectedSpreadId);
    const row = document.getElementById('slots-row');
    const totalCount = Math.max(spread.count, state.pickedCards.length);
    row.dataset.count = String(totalCount);

    const slotIndices = Array.from({ length: totalCount }, (_, i) => i);
    row.innerHTML = slotIndices.map(idx => {
      const picked = state.pickedCards[idx];
      const pos = getPositionInfo(spread, idx, picked);
      if (!picked) {
        const isNext = idx === state.pickedCards.length;
        return `
          <div class="slot-item">
            <div class="slot-label">${idx + 1}. ${escapeHtml(pos.title)}</div>
            <div class="slot-subhint">${escapeHtml(pos.hint)}</div>
            <div class="slot-empty-frame ${isNext ? 'next-slot' : ''}">
              <span class="slot-empty-num">✦</span>
              <span>${isNext ? '等待抽取' : '待落位'}</span>
            </div>
            <div class="slot-card-caption"></div>
          </div>
        `;
      }

      const flippedClass = picked.revealed ? 'flipped' : '';
      const revClass = picked.reversed ? 'reversed' : '';
      const clarClass = picked.isClarifier ? 'clarifier-slot' : '';
      const orientBadge = picked.revealed
        ? `<div class="slot-card-name">${picked.card.name}</div>
           <span class="orientation-pill ${picked.reversed ? 'reversed' : 'upright'}">${picked.reversed ? '逆位 · Reversed' : '正位 · Upright'}</span>`
        : `<span class="orientation-pill upright" style="opacity:.7">点击翻开</span>`;

      return `
        <div class="slot-item ${clarClass}">
          <div class="slot-label">${idx + 1}. ${escapeHtml(pos.title)}</div>
          <div class="slot-subhint">${escapeHtml(pos.hint)}</div>
          <div class="tarot-card-shell ${flippedClass} ${revClass}" data-slot-idx="${idx}">
            <div class="card-3d-inner">
              <div class="card-face card-back">${CARD_BACK_SVG}</div>
              <div class="card-face card-front">
                <div class="card-front-inner">
                  <img class="card-front-img" data-card-id="${picked.card.id}" src="${getCardImg(picked.card)}" alt="${picked.card.name}" />
                </div>
              </div>
            </div>
            <div class="card-foil-glare"></div>
          </div>
          <div class="slot-card-caption">${orientBadge}</div>
        </div>
      `;
    }).join('');

    row.querySelectorAll('.tarot-card-shell').forEach(shell => {
      attachGlare(shell);
      shell.addEventListener('click', () => {
        if (state.handoffDrawing || state.inviteSession) return; // 交接/异地模式封存牌背，防止提前翻开
        const idx = Number(shell.dataset.slotIdx);
        const item = state.pickedCards[idx];
        if (!item) return;
        if (!item.revealed) revealSingleCard(idx);
        else openCardModal(item.card.id, item.reversed ? 'reversed' : 'upright');
      });
    });
  }

  function revealSingleCard(idx) {
    const item = state.pickedCards[idx];
    if (!item || item.revealed) return;
    item.revealed = true;
    sfx.flip();

    const shell = document.querySelector(`.tarot-card-shell[data-slot-idx="${idx}"]`);
    if (shell) {
      shell.classList.add('flipped');
      const caption = shell.parentElement.querySelector('.slot-card-caption');
      if (caption) {
        caption.innerHTML = `
          <div class="slot-card-name">${item.card.name}</div>
          <span class="orientation-pill ${item.reversed ? 'reversed' : 'upright'}">${item.reversed ? '逆位 · Reversed' : '正位 · Upright'}</span>
        `;
      }
    }
    checkAllRevealed();
  }

  function revealAllCards() {
    state.pickedCards
      .map((item, idx) => ({ item, idx }))
      .filter(x => !x.item.revealed)
      .forEach((x, order) => scheduleTimer(() => revealSingleCard(x.idx), order * 240));
  }

  function checkAllRevealed() {
    const spread = getSpreadById(state.selectedSpreadId);
    if (state.pickedCards.length === spread.count && state.pickedCards.every(c => c.revealed)) {
      document.getElementById('reveal-bar').hidden = true;
      document.getElementById('btn-auto-pick').hidden = true;
      document.getElementById('btn-reshuffle').hidden = true;
      document.getElementById('ritual-prompt').textContent = '✦ 牌面已全部揭晓，点击任意牌面可放大查看细节与彩图对照';
      scheduleTimer(() => {
        sfx.complete();
        renderReadingResults(true);
      }, 400);
    }
  }

  // ==================== 解牌结果 + 大宝高人秘镜 ====================
  function buildSynthesis(items, spread) {
    const elemCount = { '火': 0, '水': 0, '风': 0, '土': 0 };
    let majorCount = 0;
    let revCount = 0;

    items.forEach(({ card, reversed }) => {
      if (elemCount[card.element] !== undefined) elemCount[card.element]++;
      if (card.arcana === 'major') majorCount++;
      if (reversed) revCount++;
    });

    const dominant = Object.entries(elemCount).sort((a, b) => b[1] - a[1])[0];
    const elemTone = {
      '火': '火元素能量鲜明，代表热情、主动推进与突破的冲劲，适合相信直觉、果断迈步。',
      '水': '水元素流动细腻，重心落在情感、内心感受与人际共鸣上，倾听真实情绪就是最好的答案。',
      '风': '风元素清晰锐利，此刻特别需要理智梳理、坦诚沟通与跳脱情绪看本质，清醒能帮你省下很多内耗。',
      '土': '土元素踏实稳重，提醒把目光落在具体可行的日常积累、现实保障与照顾好自己上。'
    };

    const parts = [];
    if (dominant && dominant[1] > 0) parts.push(elemTone[dominant[0]]);

    if (items.length > 1) {
      if (majorCount >= Math.ceil(items.length / 2)) {
        parts.push(`本次「${spread.name}」出现了 ${majorCount} 张大阿卡纳，说明这件事对你当下的人生阶段很有分量，值得认真倾听内心的声音。`);
      } else if (majorCount === 0) {
        parts.push('本次全为小阿卡纳，说明事情的主动权牢牢握在自己手里，通过日常的小调整和行动就能轻松扭转节奏。');
      }
      if (revCount === 0) {
        parts.push('全正位展开，能量流动顺畅坦荡，放心顺着这股明朗的势头去体验就好。');
      } else if (revCount === items.length) {
        parts.push('逆位能量偏多并非坏事，它更像一盏温柔的提醒灯：放慢脚步、向内觉察与微调心态，反而能帮你绕开弯路。');
      } else {
        parts.push(`正位与逆位交织（正位 ${items.length - revCount} 张、逆位 ${revCount} 张），顺势推进的同时留意逆位牌给出的温柔避坑提示，就能稳稳走好这一程。`);
      }
    } else {
      const only = items[0];
      const d = only.reversed ? only.card.rev : only.card.up;
      parts.push(`此刻「${only.card.name}（${only.reversed ? '逆位' : '正位'}）」的核心提醒：${d.advice}`);
    }

    return { elemCount, majorCount, revCount, text: parts.join('') };
  }

  function renderMasterConsole(spread) {
    const isSelf = state.readingFor !== 'friend';
    const analysis = window.MasterTarotEngine.analyzeMasterPatterns(
      state.pickedCards, spread, state.question, state.sitterName, state.readingFor
    );
    state.currentMasterAnalysis = analysis;

    // 根据「为自己占卜」vs「为朋友解牌」切换高人秘镜的视角文案
    const tabAi = document.getElementById('mc-tab-ai-label');
    const tabNote = document.getElementById('mc-tab-note-label');
    const genBtn = document.getElementById('btn-gen-ai-secret');
    const noteTip = document.getElementById('salon-note-tip');
    const exportBtn = document.getElementById('btn-export-salon-poster');

    if (isSelf) {
      if (tabAi) tabAi.textContent = '✨ AI 深度解牌';
      if (tabNote) tabNote.textContent = '💌 专属手记';
      if (genBtn && !genBtn.disabled) genBtn.textContent = state.aiSecretText ? '↻ 重新生成深度解读' : '✦ 生成 AI 高维解读';
      if (noteTip) noteTip.textContent = '可留存给自己的温柔手记，也可以导出「纯净沙龙版」发朋友圈（不露私密昵称）';
      if (exportBtn) exportBtn.textContent = '✦ 生成手记分享图';
    } else {
      if (tabAi) tabAi.textContent = '✨ AI 秘参';
      if (tabNote) tabNote.textContent = '💌 沙龙手记';
      if (genBtn && !genBtn.disabled) genBtn.textContent = state.aiSecretText ? '↻ 重新生成幕后秘参' : '✦ 生成高人幕后秘参';
      if (noteTip) noteTip.textContent = '发给朋友的专属手记（未填称呼默认以「你」开头，绝不出现私密昵称）';
      if (exportBtn) exportBtn.textContent = '✦ 导出对外沙龙图';
    }

    // 1. 高阶牌阵联动密码卡片
    document.getElementById('master-patterns-grid').innerHTML = analysis.insights.map(ins => `
      <div class="pattern-card">
        <div class="pattern-card-title"><span>${ins.icon}</span><span>${escapeHtml(ins.title)}</span></div>
        <p class="pattern-card-body">${escapeHtml(ins.body)}</p>
      </div>
    `).join('');

    // 2. 给自己的灵魂深省 vs 给朋友的高人破冰反问
    const hooksTitle = isSelf
      ? '✦ 给自己的灵魂深省 2 问（静心想一想，常常瞬间通透）'
      : '🎙️ 高人开场破冰反问（顺嘴问一句，瞬间拉满“你好懂我”的通透感）';
    document.getElementById('master-hooks-box').innerHTML = `
      <div class="master-hooks-title">${hooksTitle}</div>
      ${analysis.hooks.map((h, i) => `
        <div class="hook-item">
          <span>${i + 1}. ${escapeHtml(h)}</span>
          ${isSelf ? '' : `<button type="button" class="btn-mini subtle" data-copy-hook="${escapeHtml(h)}">复制</button>`}
        </div>
      `).join('')}
    `;

    document.querySelectorAll('[data-copy-hook]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const ok = await copyTextSafe(btn.dataset.copyHook);
        showToast(ok ? '已复制破冰话术 ✦' : '请长按文字手动复制');
      });
    });

    // 3. 更新 AI 引擎当前状态提示、语气开关 & 未填问题补录引导
    syncAiToneUI();
    updateAIStatusLine();
    const lateQBar = document.getElementById('ai-late-question-bar');
    const lateQInput = document.getElementById('ai-late-question-input');
    if (lateQBar && lateQInput) {
      const hasQuestion = Boolean(state.question && state.question.trim());
      lateQBar.hidden = hasQuestion;
      if (hasQuestion) lateQInput.value = '';
    }

    // 4. 同步已生成的 AI 秘参与多轮追问区
    const secretOut = document.getElementById('ai-secret-output');
    if (state.aiSecretText) {
      secretOut.innerHTML = formatProseHtml(state.aiSecretText);
    } else if (!state.question) {
      secretOut.innerHTML = isSelf
        ? `<p class="ai-placeholder">当前未写具体问题，你可以先在上方补一句想问的事再开解；也可以直接点击「生成 AI 高维解读」，展开本次牌阵的整体能量剖析。</p>`
        : `<p class="ai-placeholder">当前未写具体问题，你可以先在上方补录朋友关心的话题再生成秘参；也可直接点击按钮推演整体暗线与破冰反问。</p>`;
    } else {
      secretOut.innerHTML = isSelf
        ? `<p class="ai-placeholder">点击「生成 AI 高维解读」，AI 会紧扣你的问题把这组牌的底层情绪、牌间暗线和清醒建议娓娓道来。</p>`
        : `<p class="ai-placeholder">点击「生成高人幕后秘参」，AI 会紧扣对方问题悄悄为你拆解底层卡点、牌间联动、2 句现场灵魂反问与控场建议。</p>`;
    }
    renderFollowupThread();
    document.getElementById('salon-note-editor').value = state.salonNoteText || '';
  }

  function applyLateQuestion(silent = false) {
    const input = document.getElementById('ai-late-question-input');
    if (!input) return false;
    const val = input.value.trim();
    if (!val) {
      if (!silent) {
        showToast('请先输入你想补充的问题 ✦');
        input.focus();
      }
      return false;
    }
    state.question = val;
    const setupInput = document.getElementById('question-input');
    const clearBtn = document.getElementById('clear-question');
    if (setupInput) setupInput.value = val;
    if (clearBtn) clearBtn.hidden = false;
    const echo = document.getElementById('draw-question-echo');
    if (echo) echo.textContent = `「${val}」`;
    input.value = '';
    renderReadingResults(false);
    syncCurrentJournalEntry();
    if (!silent) {
      sfx.pick();
      showToast('已补录问题，解牌焦点已同步更新 ✦');
    }
    return true;
  }

  function renderFollowupThread() {
    const area = document.getElementById('ai-followup-area');
    const thread = document.getElementById('ai-followup-thread');
    if (!area || !thread) return;
    if (!state.aiSecretText) {
      area.hidden = true;
      thread.innerHTML = '';
      return;
    }
    area.hidden = false;
    thread.innerHTML = state.aiFollowups.map(turn => `
      <div class="followup-q">${escapeHtml(turn.q)}</div>
      <div class="followup-a">${formatProseHtml(turn.a)}</div>
    `).join('');
  }

  function updateAIStatusLine() {
    const el = document.getElementById('ai-status-secret');
    if (!el) return;
    const q = state.question ? `「${state.question}」` : '本次牌阵';
    el.textContent = state.readingFor === 'friend'
      ? `紧扣 ${q} · 点击按钮生成高人幕后秘参（含破冰反问与控场建议）`
      : `紧扣 ${q} · 点击按钮展开一对一高维深度解读，支持多轮追问`;
  }

  function renderReadingResults(shouldScroll = true) {
    const spread = getSpreadById(state.selectedSpreadId);
    const wrap = document.getElementById('reading-results');
    wrap.hidden = false;

    const salon = isSalonMode();
    document.getElementById('results-title').textContent = salon ? '✦ 牌阵意象概览' : '✦ 牌阵能量解读';
    const sitterBit = state.sitterName ? ` · 致 ${state.sitterName}` : '';
    document.getElementById('results-sub-info').textContent =
      `${spread.name}${sitterBit} · ${formatDateCN()}${state.question ? ` · 问题：「${state.question}」` : ''}`;

    // 迷你牌面速览条（下滑读长文时随时对照所有牌面正逆位，点开可放大）
    const enrichedItems = getItemsWithPositions(spread);
    const miniStrip = document.getElementById('reading-mini-strip');
    if (miniStrip) {
      miniStrip.innerHTML = enrichedItems.map(({ card, reversed, posTitle, isClarifier }, idx) => `
          <div class="mini-strip-chip ${reversed ? 'reversed' : ''} ${isClarifier ? 'clarifier' : ''}" data-open-card="${card.id}" data-open-orient="${reversed ? 'reversed' : 'upright'}" title="点击放大查看与彩图对照">
            <img data-card-id="${card.id}" src="${getCardImg(card)}" alt="${card.name}" />
            <span class="ms-text">
              <span class="ms-pos">${idx + 1}. ${escapeHtml(posTitle)}</span>
              <span class="ms-name">${card.name} · ${reversed ? '逆位' : '正位'}</span>
            </span>
          </div>
        `).join('');
      miniStrip.querySelectorAll('[data-open-card]').forEach(el => {
        el.addEventListener('click', () => openCardModal(el.dataset.openCard, el.dataset.openOrient));
      });
    }

    // 补抽细节指引牌按钮状态（最多补 2 张）
    const clarBtn = document.getElementById('btn-draw-clarifier');
    const clarTip = document.getElementById('clarifier-tip');
    if (clarBtn && clarTip) {
      const clarCount = state.pickedCards.filter(p => p.isClarifier).length;
      if (clarCount >= 2) {
        clarBtn.disabled = true;
        clarBtn.textContent = '✓ 已补抽 2 张指引牌';
        clarTip.textContent = '当前牌阵已补充 2 张细节指引牌，能量信息已足够饱满';
      } else {
        clarBtn.disabled = false;
        clarBtn.textContent = clarCount === 0 ? '✦ 补抽 1 张指引牌' : '✦ 再补抽第 2 张指引牌';
        clarTip.textContent = clarCount === 0
          ? '觉得某张牌意象还不够透？可像真人牌桌一样再补抽细节指引牌'
          : '已补抽 1 张指引牌并同步融入解读，还可再补抽 1 张细看';
      }
    }

    // 主理人高人秘镜
    renderMasterConsole(spread);

    // 访客模式下的手记展示框
    const guestNoteCard = document.getElementById('guest-salon-note-card');
    if (salon && state.salonNoteText.trim()) {
      guestNoteCard.hidden = false;
      document.getElementById('guest-note-heading').textContent = state.sitterName
        ? `✧ 致 ${state.sitterName} 的专属解牌手记`
        : '✧ 专属解牌手记';
      document.getElementById('guest-note-body').textContent = state.salonNoteText.trim();
    } else {
      guestNoteCard.hidden = true;
    }

    const topic = window.MasterTarotEngine.detectQuestionTopic(state.question, spread.id);
    const syn = window.MasterTarotEngine.buildQuestionFocusedSynthesis({
      items: enrichedItems,
      spread,
      question: state.question,
      topic,
      readingFor: state.readingFor,
      sitterName: state.sitterName,
      choiceA: state.choiceA,
      choiceB: state.choiceB
    });
    const elemIcons = { '火': '🔥', '水': '💧', '风': '🌬️', '土': '🌿' };
    document.getElementById('synthesis-card').innerHTML = `
      <div class="synthesis-header">
        <div class="synthesis-title">✧ 针对你问题的综合速览 · ${escapeHtml(syn.topicLabel)}</div>
        <div class="element-badges">
          ${Object.entries(syn.elemCount).filter(([, v]) => v > 0)
            .map(([k, v]) => `<span class="elem-chip">${elemIcons[k]} ${k}元素 × ${v}</span>`).join('')}
          ${syn.majorCount > 0 ? `<span class="elem-chip">✦ 大阿卡纳 × ${syn.majorCount}</span>` : ''}
        </div>
      </div>
      <p class="synthesis-text">${escapeHtml(syn.text)}</p>
    `;

    const adviceHead = getAdviceHeading();
    const listEl = document.getElementById('cards-reading-list');
    listEl.innerHTML = enrichedItems.map(({ card, reversed, posTitle, posHint, isClarifier }, idx) => {
      const info = reversed ? card.rev : card.up;
      let aspectsHtml = '';
      if (salon) {
        aspectsHtml = `<div class="imagery-box" style="margin-bottom:0;"><strong>牌面意象：</strong>${escapeHtml(card.imagery)}</div>`;
      } else if (topic === 'love') {
        aspectsHtml = `
          <div class="reading-aspects">
            <div class="aspect-box focused" style="grid-column:1/-1;">
              <strong>♡ 紧扣此问 · 感情与关系启示</strong>
              <p>${escapeHtml(info.love)}</p>
            </div>
          </div>
          <p class="reading-summary" style="margin-top:10px; margin-bottom:8px;">${escapeHtml(info.summary)}</p>
          <details class="other-aspect-fold">
            <summary>展开其他参考（事业与学业）</summary>
            <p>${escapeHtml(info.career)}</p>
          </details>
          <div class="advice-ribbon"><strong>${escapeHtml(adviceHead)}</strong>${escapeHtml(info.advice)}</div>
        `;
      } else if (topic === 'career') {
        aspectsHtml = `
          <div class="reading-aspects">
            <div class="aspect-box focused" style="grid-column:1/-1;">
              <strong>✦ 紧扣此问 · 事业学业与财运启示</strong>
              <p>${escapeHtml(info.career)}</p>
            </div>
          </div>
          <p class="reading-summary" style="margin-top:10px; margin-bottom:8px;">${escapeHtml(info.summary)}</p>
          <details class="other-aspect-fold">
            <summary>展开其他参考（感情与人际）</summary>
            <p>${escapeHtml(info.love)}</p>
          </details>
          <div class="advice-ribbon"><strong>${escapeHtml(adviceHead)}</strong>${escapeHtml(info.advice)}</div>
        `;
      } else {
        aspectsHtml = `
          <p class="reading-summary">${escapeHtml(info.summary)}</p>
          <div class="reading-aspects">
            <div class="aspect-box"><strong>♡ 感情与人际</strong><p>${escapeHtml(info.love)}</p></div>
            <div class="aspect-box"><strong>✦ 事业与学业</strong><p>${escapeHtml(info.career)}</p></div>
          </div>
          <div class="advice-ribbon"><strong>${escapeHtml(adviceHead)}</strong>${escapeHtml(info.advice)}</div>
        `;
      }

      return `
        <article class="reading-item-card ${isClarifier ? 'clarifier-card' : ''}">
          <div class="reading-item-thumb">
            <div class="thumb-frame ${reversed ? 'reversed' : ''}" data-open-card="${card.id}" data-open-orient="${reversed ? 'reversed' : 'upright'}" title="点击放大查看与彩图对照">
              <img data-card-id="${card.id}" src="${getCardImg(card)}" alt="${card.name}" />
            </div>
            <button class="btn-mini" data-open-card="${card.id}" data-open-orient="${reversed ? 'reversed' : 'upright'}">大图 / 彩图对照</button>
          </div>
          <div class="reading-item-body">
            <div class="reading-item-pos">${isClarifier ? '✦ ' : `位置 ${idx + 1} · `}${escapeHtml(posTitle)}${posHint ? `（${escapeHtml(posHint)}）` : ''}</div>
            <div class="reading-item-head">
              <h4 class="reading-item-name">${card.name}</h4>
              <span class="reading-item-en">${card.numeral} · ${card.en}</span>
              <span class="orientation-pill ${reversed ? 'reversed' : 'upright'}">${reversed ? '逆位 · Reversed' : '正位 · Upright'}</span>
              <span class="elem-chip">${card.suitLabel} · ${card.astro}</span>
            </div>
            <div class="kw-list">
              ${info.kw.map(k => `<span class="kw-pill">${k}</span>`).join('')}
            </div>
            ${aspectsHtml}
          </div>
        </article>
      `;
    }).join('');

    listEl.querySelectorAll('[data-open-card]').forEach(el => {
      el.addEventListener('click', () => openCardModal(el.dataset.openCard, el.dataset.openOrient));
    });

    if (shouldScroll) {
      wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // ==================== 补抽细节指引牌（Clarifier · 最多 2 张） ====================
  function drawClarifierCard() {
    const clarCount = state.pickedCards.filter(p => p.isClarifier).length;
    if (clarCount >= 2) {
      showToast('本局已补抽 2 张细节指引牌，信息已经很饱满啦 ✦');
      return;
    }
    const usedIds = new Set(state.pickedCards.map(p => p.card.id));
    const pool = TAROT_DECK.filter(c => !usedIds.has(c.id));
    if (!pool.length) return;
    const card = pool[Math.floor(Math.random() * pool.length)];
    const reversed = state.allowReversals ? Math.random() < 0.34 : false;
    const nextNum = clarCount + 1;

    state.pickedCards.push({
      card,
      reversed,
      revealed: true,
      isClarifier: true,
      posTitle: `补充指引 ${nextNum}`,
      posHint: '针对当前牌阵的细节补充与深层显化'
    });
    // 清空旧上下文缓存，让后续追问也能看见这张新补牌
    state.aiPromptCtx = null;
    if (navigator.vibrate) navigator.vibrate([12, 24, 14]);
    sfx.flip();
    renderSpreadSlots();
    renderReadingResults(false);
    syncCurrentJournalEntry();

    const orientTxt = reversed ? '逆位' : '正位';
    showToast(state.aiSecretText
      ? `已补抽【${card.name}·${orientTxt}】，可重新生成 AI 解读或直接追问这张补牌 ✦`
      : `已补抽细节指引牌【${card.name}·${orientTxt}】，已融入牌阵解读 ✦`);
  }

  // ==================== AI 双轨流式解牌 ====================
  function isAIConfigured() {
    const ai = state.settings?.ai || {};
    if (ai.protocol === 'proxy' || ai.provider === 'flower_proxy') return true;
    return Boolean(ai.apiKey && ai.apiKey.trim());
  }

  async function runAIReading(mode) {
    if (!isAIConfigured()) {
      showToast('请先在设置中填入 AI API Key（或切回默认免密通道）');
      openSettingsModal();
      return;
    }
    if (!state.question) {
      const lateInput = document.getElementById('ai-late-question-input');
      if (lateInput && lateInput.value.trim()) {
        applyLateQuestion(true);
      }
    }
    if (state.aiAbortController) {
      state.aiAbortController.abort();
    }
    state.aiAbortController = new AbortController();

    const spread = getSpreadById(state.selectedSpreadId);
    const enrichedItems = getItemsWithPositions(spread);
    const analysis = state.currentMasterAnalysis || window.MasterTarotEngine.analyzeMasterPatterns(
      enrichedItems, spread, state.question, state.sitterName, state.readingFor
    );
    const { systemPrompt, userPrompt } = window.MasterTarotEngine.buildReadingPrompt({
      mode,
      readingFor: state.readingFor,
      spread,
      question: state.question,
      sitterName: state.sitterName,
      items: enrichedItems,
      masterAnalysis: analysis,
      aiTone: state.aiTone,
      choiceA: state.choiceA,
      choiceB: state.choiceB
    });

    if (mode === 'secret') {
      const isSelf = state.readingFor !== 'friend';
      const btn = document.getElementById('btn-gen-ai-secret');
      const out = document.getElementById('ai-secret-output');
      state.aiFollowups = [];
      state.aiPromptCtx = { systemPrompt, initialUserPrompt: userPrompt };
      renderFollowupThread();
      btn.disabled = true;
      btn.textContent = isSelf ? '✦ 正在展开深度解读…' : '✦ 正在推演秘参…';
      out.textContent = isSelf ? '正在静心串联整组牌面的深层脉络…' : '正在串联牌阵暗线与潜台词…';
      try {
        const res = await window.MasterTarotEngine.callAIStream({
          config: state.settings.ai,
          systemPrompt,
          userPrompt,
          signal: state.aiAbortController.signal,
          onDelta: text => {
            state.aiSecretText = text;
            out.innerHTML = formatProseHtml(text);
          }
        });
        state.aiSecretText = res;
        out.innerHTML = formatProseHtml(res);
        renderFollowupThread();
        syncCurrentJournalEntry();
        sfx.complete();
        showToast(isSelf ? '高维深度解读已生成，可在下方继续追问 ✦' : '高人幕后秘参已生成，可在下方继续追问 ✦');
      } catch (err) {
        if (err.name !== 'AbortError') {
          out.innerHTML = `<p class="ai-error-msg">⚠ ${escapeHtml(err.message || '请求失败，请检查网络或 API Key')}</p>`;
        }
      } finally {
        btn.disabled = false;
        btn.textContent = isSelf ? '↻ 重新生成深度解读' : '↻ 重新生成幕后秘参';
      }
    } else {
      const btn = document.getElementById('btn-gen-ai-client');
      const editor = document.getElementById('salon-note-editor');
      btn.disabled = true;
      btn.textContent = '✨ 正在润色手记…';
      editor.value = '正在为你润色一份克制高级的专属解牌手记…';
      try {
        const res = await window.MasterTarotEngine.callAIStream({
          config: state.settings.ai,
          systemPrompt,
          userPrompt,
          signal: state.aiAbortController.signal,
          onDelta: text => {
            state.salonNoteText = text;
            editor.value = text;
          }
        });
        state.salonNoteText = res;
        editor.value = res;
        syncCurrentJournalEntry();
        sfx.complete();
        showToast('专属手记已润色好，可微调后直接导出分享图 ✦');
      } catch (err) {
        if (err.name !== 'AbortError') {
          editor.value = '';
          showToast(`生成失败：${err.message}`);
        }
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ AI 润色专属手记';
      }
    }
  }

  async function sendFollowupQuestion() {
    const input = document.getElementById('ai-followup-input');
    const btn = document.getElementById('btn-send-followup');
    const q = input.value.trim();
    if (!q || !state.aiSecretText) return;
    if (!isAIConfigured()) {
      showToast('请先在设置中配置 AI API Key（或切回默认免密通道）');
      openSettingsModal();
      return;
    }
    if (state.aiFollowups.length >= 6) {
      showToast('本组牌已追问 6 轮，建议重新起一局新牌阵哦 ✦');
      return;
    }

    if (state.aiAbortController) state.aiAbortController.abort();
    state.aiAbortController = new AbortController();

    const spread = getSpreadById(state.selectedSpreadId);
    const analysis = state.currentMasterAnalysis || window.MasterTarotEngine.analyzeMasterPatterns(
      state.pickedCards, spread, state.question, state.sitterName, state.readingFor
    );
    const ctx = state.aiPromptCtx || (() => {
      const enrichedItems = getItemsWithPositions(spread);
      const p = window.MasterTarotEngine.buildReadingPrompt({
        mode: 'secret',
        readingFor: state.readingFor,
        spread,
        question: state.question,
        sitterName: state.sitterName,
        items: enrichedItems,
        masterAnalysis: analysis,
        aiTone: state.aiTone,
        choiceA: state.choiceA,
        choiceB: state.choiceB
      });
      return { systemPrompt: p.systemPrompt, initialUserPrompt: p.userPrompt };
    })();

    const messages = [
      { role: 'user', content: ctx.initialUserPrompt },
      { role: 'assistant', content: state.aiSecretText }
    ];
    state.aiFollowups.forEach(t => {
      messages.push({ role: 'user', content: t.q });
      messages.push({ role: 'assistant', content: t.a });
    });
    messages.push({
      role: 'user',
      content: `围绕刚刚抽出的这组牌继续追问：${q}\n（请结合这组牌面直接、温柔、精准地回应，控制在 160～240 字，不要重复前面讲过的套话。）`
    });

    const turn = { q, a: '正在结合牌面细看你的追问…' };
    state.aiFollowups.push(turn);
    input.value = '';
    btn.disabled = true;
    renderFollowupThread();

    try {
      const reply = await window.MasterTarotEngine.callAIChatStream({
        config: state.settings.ai,
        systemPrompt: ctx.systemPrompt,
        messages,
        signal: state.aiAbortController.signal,
        onDelta: txt => {
          turn.a = txt;
          renderFollowupThread();
        }
      });
      turn.a = reply;
      renderFollowupThread();
      syncCurrentJournalEntry();
      sfx.pick();
    } catch (err) {
      if (err.name !== 'AbortError') {
        turn.a = `⚠ ${err.message || '追问失败，请稍后重试'}`;
        renderFollowupThread();
      }
    } finally {
      btn.disabled = false;
    }
  }

  // ==================== 实体牌快捷录入台 ====================
  function initPhysicalSlots(spreadId) {
    state.physSpreadId = spreadId;
    const spread = getSpreadById(spreadId);
    state.physSlots = Array.from({ length: spread.count }, () => null);
    state.physActiveIdx = 0;
  }

  function renderPhysicalView() {
    const sel = document.getElementById('phys-spread-select');
    if (!sel.options.length) {
      sel.innerHTML = TAROT_SPREADS.map(sp =>
        `<option value="${sp.id}">${sp.name}（${sp.count}张）</option>`
      ).join('');
      sel.value = state.physSpreadId;
    }
    if (state.physSlots.length !== getSpreadById(state.physSpreadId).count) {
      initPhysicalSlots(state.physSpreadId);
    }
    syncChoiceOptionsUI();
    renderPhysicalSlots();
    renderPhysicalPicker();
  }

  function renderPhysicalSlots() {
    const spread = getSpreadById(state.physSpreadId);
    const row = document.getElementById('phys-slots-row');

    row.innerHTML = spread.positions.map((pos, idx) => {
      const slot = state.physSlots[idx];
      const active = idx === state.physActiveIdx ? 'active-slot' : '';
      if (!slot) {
        return `
          <div class="phys-slot ${active}" data-pslot="${idx}">
            <div style="font-size:0.78rem; color:var(--rg-light); text-align:center;">${idx + 1}. ${pos.title}</div>
            <div class="phys-slot-thumb">点下方选牌</div>
            <div style="font-size:0.71rem; color:var(--text-muted); text-align:center; line-height:1.35;">${escapeHtml(pos.hint)}</div>
          </div>
        `;
      }
      return `
        <div class="phys-slot ${active}" data-pslot="${idx}">
          <div style="font-size:0.78rem; color:var(--rg-light);">${idx + 1}. ${pos.title}</div>
          <div class="phys-slot-thumb filled ${slot.reversed ? 'reversed' : ''}">
            <img data-card-id="${slot.card.id}" src="${getCardImg(slot.card)}" alt="${slot.card.name}" />
          </div>
          <div style="font-size:0.8rem; color:var(--rg-bright);">${slot.card.name}</div>
          <div class="phys-slot-actions">
            <button type="button" class="btn-mini" style="padding:2px 8px; font-size:0.7rem;" data-pflip="${idx}">${slot.reversed ? '逆位↻' : '正位↻'}</button>
            <button type="button" class="btn-mini danger-subtle" style="padding:2px 7px; font-size:0.7rem;" data-pdel="${idx}">×</button>
          </div>
        </div>
      `;
    }).join('');

    row.querySelectorAll('.phys-slot').forEach(el => {
      el.addEventListener('click', e => {
        if (e.target.closest('button')) return;
        state.physActiveIdx = Number(el.dataset.pslot);
        renderPhysicalSlots();
      });
    });

    row.querySelectorAll('[data-pflip]').forEach(btn => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.pflip);
        if (state.physSlots[i]) {
          state.physSlots[i].reversed = !state.physSlots[i].reversed;
          sfx.pick();
          renderPhysicalSlots();
        }
      });
    });

    row.querySelectorAll('[data-pdel]').forEach(btn => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.pdel);
        state.physSlots[i] = null;
        state.physActiveIdx = i;
        renderPhysicalSlots();
        renderPhysicalPicker();
      });
    });

    const filledCount = state.physSlots.filter(Boolean).length;
    const launchBtn = document.getElementById('btn-phys-launch');
    launchBtn.disabled = filledCount < spread.count;
    launchBtn.innerHTML = filledCount < spread.count
      ? `<span>已录入 ${filledCount} / ${spread.count} 张 · 请继续选牌</span>`
      : `<span>✦ 开启高人深度解牌与电子报告</span>`;
  }

  function renderPhysicalPicker() {
    const grid = document.getElementById('phys-picker-grid');
    const q = state.physQuery.trim().toLowerCase();
    const usedIds = new Set(state.physSlots.filter(Boolean).map(s => s.card.id));

    const list = TAROT_DECK.filter(c => {
      if (state.physSuit !== 'all' && c.suit !== state.physSuit) return false;
      return matchCardSearch(c, q, false);
    });

    grid.innerHTML = list.map(c => `
      <button type="button" class="phys-pick-item ${usedIds.has(c.id) ? 'used' : ''}" data-ppick="${c.id}">
        <img loading="lazy" data-card-id="${c.id}" src="${getCardImg(c)}" alt="${c.name}" />
        <span>${c.name}</span>
      </button>
    `).join('');

    grid.querySelectorAll('[data-ppick]').forEach(btn => {
      btn.addEventListener('click', () => {
        const card = getCardById(btn.dataset.ppick);
        if (!card) return;
        state.physSlots[state.physActiveIdx] = { card, reversed: false };
        sfx.pick();
        // 自动跳到下一个空槽；如果全部录满，顺滑滚到开启按钮处提醒点击
        const nextEmpty = state.physSlots.findIndex(s => !s);
        if (nextEmpty !== -1) {
          state.physActiveIdx = nextEmpty;
        }
        renderPhysicalSlots();
        renderPhysicalPicker();
        if (nextEmpty === -1) {
          document.getElementById('btn-phys-launch')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          showToast('已录满全部实体牌，点击上方按钮即可开启解牌 ✦');
        }
      });
    });
  }

  function launchPhysicalReading() {
    const spread = getSpreadById(state.physSpreadId);
    if (state.physSlots.some(s => !s)) return;

    state.selectedSpreadId = spread.id;
    state.readingFor = state.physFor;
    state.choiceA = spread.id === 'choice5'
      ? (document.getElementById('phys-choice-a')?.value.trim() || '')
      : '';
    state.choiceB = spread.id === 'choice5'
      ? (document.getElementById('phys-choice-b')?.value.trim() || '')
      : '';
    state.sitterName = state.physFor === 'friend'
      ? document.getElementById('phys-sitter-input').value.trim()
      : '';
    state.question = document.getElementById('phys-question-input').value.trim();
    state.pickedCards = state.physSlots.map(s => ({ card: s.card, reversed: s.reversed, revealed: true }));
    state.savedCurrentReading = false;
    state.currentJournalId = null;
    state.aiSecretText = '';
    state.aiFollowups = [];
    state.aiPromptCtx = null;
    state.salonNoteText = '';

    // 切到占卜结果页并直接展示已翻开的牌阵 + 大宝高人秘镜
    switchView('reading');
    document.getElementById('stage-setup').hidden = true;
    document.getElementById('stage-draw').hidden = false;
    document.getElementById('shuffle-arena').hidden = true;
    document.getElementById('fan-container').hidden = true;
    document.getElementById('reveal-bar').hidden = true;
    document.getElementById('btn-auto-pick').hidden = true;
    document.getElementById('btn-reshuffle').hidden = true;

    const sitterTag = state.sitterName ? ` · 致 ${state.sitterName}` : '';
    document.getElementById('draw-spread-name').textContent = `${spread.name} · 实体牌录入${sitterTag}`;
    document.getElementById('draw-question-echo').textContent = state.question ? `「${state.question}」` : '实体玫瑰金韦特 · 实时同步';
    document.getElementById('ritual-prompt').textContent = '✦ 已同步你的实体牌面，下方已开启高人秘镜与电子报告';

    const saveBtn = document.getElementById('btn-save-journal');
    saveBtn.disabled = false;
    saveBtn.innerHTML = '<span>☾ 保存到日记</span>';

    renderSpreadSlots();
    sfx.complete();
    renderReadingResults(true);
  }

  // ==================== 每日指引（晨间仪式 · 宜忌微签 + 心境日记 + 可选 AI 叮嘱） ====================
  function getDailyAlmanac(card, reversed) {
    const elemMap = {
      '火': reversed
        ? { yi: '先稳住节奏再出手、留出午休放空', ji: '三分钟热度、赌气急躁下结论' }
        : { yi: '主动迈出第一步、先推进最想做的小事', ji: '原地观望犹豫、过度在意他人眼光' },
      '水': reversed
        ? { yi: '给情绪留白、早睡听歌抱抱自己', ji: '闷在心里反复猜疑、过度共情消耗自己' }
        : { yi: '真诚表达喜欢与感受、联系让你安心的人', ji: '压抑真实念头、用理智硬抗情绪' },
      '风': reversed
        ? { yi: '把烦心事写下来、少刷消耗信息', ji: '深夜反复复盘内耗、嘴硬说反话' }
        : { yi: '坦诚把话说开、果断清理待办清单', ji: '含糊拖延、被琐碎杂念牵着走' },
      '土': reversed
        ? { yi: '精简今天的目标、给自己一点松弛感', ji: '死磕完美主义、为了面子硬撑疲惫' }
        : { yi: '踏实落地一件实事、好好吃一顿美食', ji: '贪多求快、忽略身体发出的小信号' }
    };
    const base = elemMap[card.element] || elemMap['土'];
    const anchor = card.arcana === 'major'
      ? `大阿卡纳主调 · ${card.astro}能量护持`
      : `${card.element}元素日常流 · 留意「${(reversed ? card.rev : card.up).kw[0]}」`;
    return { ...base, anchor };
  }

  function renderDailyView() {
    document.getElementById('daily-date-label').textContent = formatDateCN();
    const unflipped = document.getElementById('daily-unflipped');
    const revealed = document.getElementById('daily-revealed');

    const triggerBack = document.querySelector('#daily-card-trigger .card-back');
    if (triggerBack && !triggerBack.innerHTML.trim()) {
      triggerBack.innerHTML = CARD_BACK_SVG;
    }
    attachGlare(document.getElementById('daily-card-trigger'));

    if (!state.dailyRecord || state.dailyRecord.dateKey !== getTodayKey()) {
      unflipped.hidden = false;
      revealed.hidden = true;
      return;
    }

    unflipped.hidden = true;
    revealed.hidden = false;

    const card = getCardById(state.dailyRecord.cardId);
    const reversed = !!state.dailyRecord.reversed;
    const info = reversed ? card.rev : card.up;
    const almanac = getDailyAlmanac(card, reversed);

    const cardBox = document.getElementById('daily-result-card');
    cardBox.className = `tarot-card-shell large flipped ${reversed ? 'reversed' : ''}`;
    cardBox.innerHTML = `
      <div class="card-3d-inner">
        <div class="card-face card-back">${CARD_BACK_SVG}</div>
        <div class="card-face card-front">
          <div class="card-front-inner">
            <img class="card-front-img" data-card-id="${card.id}" src="${getCardImg(card)}" alt="${card.name}" />
          </div>
        </div>
      </div>
      <div class="card-foil-glare"></div>
    `;
    attachGlare(cardBox);
    cardBox.onclick = () => openCardModal(card.id, reversed ? 'reversed' : 'upright');

    const dailyAdviceTitle = isSalonMode() ? '✧ 今日寄语：' : '✧ 给大宝的今日寄语：';
    document.getElementById('daily-detail-content').innerHTML = `
      <div class="reading-item-pos">☀ 今日守护能量 · ${card.suitLabel} · ${card.astro}</div>
      <div class="reading-item-head">
        <h3 class="reading-item-name">${card.name}</h3>
        <span class="reading-item-en">${card.numeral} · ${card.en}</span>
        <span class="orientation-pill ${reversed ? 'reversed' : 'upright'}">${reversed ? '逆位 · Reversed' : '正位 · Upright'}</span>
      </div>
      <div class="kw-list">
        ${info.kw.map(k => `<span class="kw-pill">${k}</span>`).join('')}
      </div>
      <div class="daily-almanac-grid">
        <div class="almanac-pill yi"><strong>✦ 今日宜</strong><span>${escapeHtml(almanac.yi)}</span></div>
        <div class="almanac-pill ji"><strong>☾ 今日忌</strong><span>${escapeHtml(almanac.ji)}</span></div>
      </div>
      <div class="imagery-box"><strong>牌面意象：</strong>${escapeHtml(card.imagery)}</div>
      <p class="reading-summary">${escapeHtml(info.summary)}</p>
      <div class="reading-aspects">
        <div class="aspect-box"><strong>♡ 今日感情运</strong><p>${escapeHtml(info.love)}</p></div>
        <div class="aspect-box"><strong>✦ 今日工作/学业</strong><p>${escapeHtml(info.career)}</p></div>
      </div>
      <div class="advice-ribbon"><strong>${dailyAdviceTitle}</strong>${escapeHtml(info.advice)}</div>
    `;

    // 同步今日心境与 AI 晨间叮嘱
    const moodInput = document.getElementById('daily-mood-input');
    const focusInput = document.getElementById('daily-ai-focus-input');
    const aiOut = document.getElementById('daily-ai-output');
    const saveDailyBtn = document.getElementById('btn-save-daily-journal');
    if (moodInput) moodInput.value = state.dailyRecord.moodNote || '';
    if (focusInput && state.dailyRecord.focusNote) focusInput.value = state.dailyRecord.focusNote;
    if (aiOut) {
      if (state.dailyRecord.aiTip) {
        aiOut.hidden = false;
        aiOut.innerHTML = formatProseHtml(state.dailyRecord.aiTip);
      } else {
        aiOut.hidden = true;
        aiOut.innerHTML = '';
      }
    }
    if (saveDailyBtn) {
      saveDailyBtn.textContent = state.dailyRecord.journalId ? '✓ 同步到占卜日记' : '☾ 存入占卜日记';
    }
  }

  let dailyDrawingLock = false;
  function drawDailyCard() {
    if (dailyDrawingLock) return;
    dailyDrawingLock = true;
    const heroCard = document.getElementById('daily-card-trigger');
    const resCard = document.getElementById('daily-result-card');
    if (heroCard && !document.getElementById('daily-unflipped').hidden) {
      heroCard.classList.add('daily-drawing');
    } else if (resCard) {
      resCard.classList.add('daily-drawing');
    }
    if (navigator.vibrate) navigator.vibrate(14);
    sfx.shuffle();

    setTimeout(() => {
      dailyDrawingLock = false;
      heroCard?.classList.remove('daily-drawing');
      resCard?.classList.remove('daily-drawing');

      const prevId = state.dailyRecord?.cardId;
      const pool = prevId ? TAROT_DECK.filter(c => c.id !== prevId) : TAROT_DECK;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const reversed = state.allowReversals ? Math.random() < 0.3 : false;
      state.dailyRecord = {
        dateKey: getTodayKey(),
        cardId: pick.id,
        reversed,
        ts: Date.now(),
        moodNote: '',
        focusNote: '',
        aiTip: '',
        journalId: null
      };
      saveDailyStorage();
      sfx.flip();
      renderDailyView();
      showToast(`今日守护牌：${pick.name}（${reversed ? '逆位' : '正位'}）✦`);
    }, 420);
  }

  async function runDailyAITip() {
    if (!state.dailyRecord) return;
    const card = getCardById(state.dailyRecord.cardId);
    if (!card) return;
    if (!isAIConfigured()) {
      showToast('请先在设置中配置 AI API Key（或切回默认免密通道）');
      return;
    }
    const focusInput = document.getElementById('daily-ai-focus-input');
    const btn = document.getElementById('btn-gen-daily-ai');
    const out = document.getElementById('daily-ai-output');
    const focusNote = focusInput ? focusInput.value.trim() : '';
    state.dailyRecord.focusNote = focusNote;
    saveDailyStorage();

    const { systemPrompt, userPrompt } = window.MasterTarotEngine.buildDailyTipPrompt({
      card,
      reversed: !!state.dailyRecord.reversed,
      focusNote
    });

    btn.disabled = true;
    btn.textContent = '✨ 正在写今日叮嘱…';
    out.hidden = false;
    out.textContent = '正在结合今天的守护牌为你轻声整理小叮嘱…';
    try {
      const res = await window.MasterTarotEngine.callAIStream({
        config: state.settings.ai,
        systemPrompt,
        userPrompt,
        onDelta: txt => {
          state.dailyRecord.aiTip = txt;
          out.innerHTML = formatProseHtml(txt);
        }
      });
      state.dailyRecord.aiTip = res;
      out.innerHTML = formatProseHtml(res);
      saveDailyStorage();
      sfx.complete();
      showToast('今日专属小叮嘱已写好 ✦');
    } catch (err) {
      out.innerHTML = `<p class="ai-error-msg">⚠ ${escapeHtml(err.message || '生成失败，请稍后重试')}</p>`;
    } finally {
      btn.disabled = false;
      btn.textContent = '↻ 重新生成叮嘱';
    }
  }

  function saveDailyToJournal() {
    if (!state.dailyRecord) return;
    const card = getCardById(state.dailyRecord.cardId);
    if (!card) return;
    const mood = document.getElementById('daily-mood-input')?.value.trim() || '';
    state.dailyRecord.moodNote = mood;
    const qText = state.dailyRecord.focusNote
      ? `今日守护指引 · ${state.dailyRecord.focusNote}`
      : `${formatDateCN()} · 每日守护指引`;

    const existing = state.dailyRecord.journalId
      ? state.journal.find(x => x.id === state.dailyRecord.journalId)
      : null;

    if (existing) {
      existing.question = qText;
      existing.note = mood;
      existing.aiArchive = state.dailyRecord.aiTip || existing.aiArchive || '';
      saveJournalStorage();
      saveDailyStorage();
      showToast('已同步今日心境与叮嘱到占卜日记 ☾');
      return;
    }

    const id = `j_daily_${Date.now()}`;
    state.journal.unshift({
      id,
      ts: Date.now(),
      spreadId: 'daily',
      spreadName: '每日指引',
      sitterName: '',
      question: qText,
      cards: [{ cardId: card.id, reversed: !!state.dailyRecord.reversed, posTitle: '今日守护牌' }],
      salonNote: '',
      aiArchive: state.dailyRecord.aiTip || '',
      accuracy: '',
      note: mood
    });
    state.dailyRecord.journalId = id;
    saveJournalStorage();
    saveDailyStorage();
    const saveDailyBtn = document.getElementById('btn-save-daily-journal');
    if (saveDailyBtn) saveDailyBtn.textContent = '✓ 同步到占卜日记';
    sfx.pick();
    showToast('已将今日守护牌与心境珍藏到占卜日记 ☾');
  }

  // ==================== 78张牌义图鉴 ====================
  function renderLibraryGrid() {
    const grid = document.getElementById('library-grid');
    const q = state.libraryQuery.trim().toLowerCase();

    const filtered = TAROT_DECK.filter(card => {
      if (state.librarySuit !== 'all' && card.suit !== state.librarySuit) return false;
      return matchCardSearch(card, q, true);
    });

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="journal-empty" style="grid-column:1/-1;">没有找到匹配的塔罗牌，试试别的关键词吧～</div>`;
      return;
    }

    grid.innerHTML = filtered.map(card => `
      <div class="lib-card" data-lib-id="${card.id}">
        <div class="lib-card-frame">
          <img loading="lazy" data-card-id="${card.id}" src="${getCardImg(card)}" alt="${card.name}" />
        </div>
        <div class="lib-card-title">${card.name}</div>
        <div class="lib-card-sub">${card.numeral} · ${card.element}元素</div>
      </div>
    `).join('');

    const filteredIds = filtered.map(c => c.id);
    grid.querySelectorAll('.lib-card').forEach(el => {
      el.addEventListener('click', () => {
        sfx.pick();
        openCardModal(el.dataset.libId, 'upright', filteredIds);
      });
    });
  }

  // ==================== 牌面详情弹窗（支持图鉴连续上下翻阅） ====================
  function openCardModal(cardId, defaultOrient = 'upright', browseList = null) {
    state.modalBrowseList = Array.isArray(browseList) && browseList.length > 1 ? browseList : null;
    state.modalBrowseIdx = state.modalBrowseList ? state.modalBrowseList.indexOf(cardId) : -1;

    let currentCardId = cardId;
    let currentOrient = defaultOrient;
    let modalStyle = state.deckStyle;
    let straighten = false;

    const modal = document.getElementById('card-modal');
    const body = document.getElementById('modal-card-body');

    function paint() {
      const card = getCardById(currentCardId);
      if (!card) return;
      const info = currentOrient === 'reversed' ? card.rev : card.up;
      const isRevImg = currentOrient === 'reversed' && !straighten;

      let navFooterHtml = '';
      if (state.modalBrowseList && state.modalBrowseIdx >= 0) {
        const len = state.modalBrowseList.length;
        const prevIdx = (state.modalBrowseIdx - 1 + len) % len;
        const nextIdx = (state.modalBrowseIdx + 1) % len;
        const prevCard = getCardById(state.modalBrowseList[prevIdx]);
        const nextCard = getCardById(state.modalBrowseList[nextIdx]);
        navFooterHtml = `
          <div class="modal-nav-footer">
            <button type="button" class="btn-mini" id="modal-prev-card">← ${prevCard ? prevCard.name : '上一张'}</button>
            <span class="modal-nav-counter">${state.modalBrowseIdx + 1} / ${len}</span>
            <button type="button" class="btn-mini" id="modal-next-card">${nextCard ? nextCard.name : '下一张'} →</button>
          </div>
        `;
      }

      body.innerHTML = `
        <div class="modal-card-visual">
          <div class="modal-img-wrap ${isRevImg ? 'reversed' : ''}">
            <img src="${getCardImg(card, modalStyle)}" alt="${card.name}" />
          </div>
          <div class="daily-card-tools">
            <button class="btn-mini accent" id="modal-toggle-style">
              ${modalStyle === 'rosegold' ? '切至经典彩图对照' : '切回玫瑰金蚀刻'}
            </button>
            ${currentOrient === 'reversed' ? `
              <button class="btn-mini" id="modal-toggle-straight">
                ${straighten ? '恢复逆位方向' : '摆正欣赏画面'}
              </button>
            ` : ''}
          </div>
        </div>
        <div class="modal-card-info">
          <div class="reading-item-pos">${card.suitLabel} · ${card.element}元素 · ${card.astro}</div>
          <div class="reading-item-head">
            <h3 class="reading-item-name">${card.name}</h3>
            <span class="reading-item-en">${card.numeral} · ${card.en}</span>
          </div>
          <div class="imagery-box"><strong>经典韦特意象：</strong>${escapeHtml(card.imagery)}</div>
          <div class="orient-tabs">
            <button class="orient-tab ${currentOrient === 'upright' ? 'active' : ''}" data-orient="upright">正位解读</button>
            <button class="orient-tab ${currentOrient === 'reversed' ? 'active' : ''}" data-orient="reversed">逆位解读</button>
          </div>
          <div class="kw-list">
            ${info.kw.map(k => `<span class="kw-pill">${k}</span>`).join('')}
          </div>
          <p class="reading-summary">${escapeHtml(info.summary)}</p>
          <div class="reading-aspects">
            <div class="aspect-box"><strong>♡ 感情与人际</strong><p>${escapeHtml(info.love)}</p></div>
            <div class="aspect-box"><strong>✦ 事业与学业</strong><p>${escapeHtml(info.career)}</p></div>
          </div>
          <div class="advice-ribbon"><strong>✧ 温柔建议：</strong>${escapeHtml(info.advice)}</div>
          ${navFooterHtml}
        </div>
      `;

      body.querySelectorAll('.orient-tab').forEach(btn => {
        btn.addEventListener('click', () => { currentOrient = btn.dataset.orient; straighten = false; paint(); });
      });
      document.getElementById('modal-toggle-style')?.addEventListener('click', () => {
        modalStyle = modalStyle === 'rosegold' ? 'color' : 'rosegold'; paint();
      });
      document.getElementById('modal-toggle-straight')?.addEventListener('click', () => {
        straighten = !straighten; paint();
      });
      document.getElementById('modal-prev-card')?.addEventListener('click', () => {
        const len = state.modalBrowseList.length;
        state.modalBrowseIdx = (state.modalBrowseIdx - 1 + len) % len;
        currentCardId = state.modalBrowseList[state.modalBrowseIdx];
        straighten = false;
        sfx.pick();
        paint();
      });
      document.getElementById('modal-next-card')?.addEventListener('click', () => {
        const len = state.modalBrowseList.length;
        state.modalBrowseIdx = (state.modalBrowseIdx + 1) % len;
        currentCardId = state.modalBrowseList[state.modalBrowseIdx];
        straighten = false;
        sfx.pick();
        paint();
      });
    }

    paint();
    modal.hidden = false;
  }

  // ==================== 占卜日记（完整珍藏 AI 深度解读 + 应验打卡） ====================
  function buildJournalAiArchive() {
    if (!state.aiSecretText) return '';
    let text = state.aiSecretText.trim();
    if (state.aiFollowups.length > 0) {
      text += '\n\n' + state.aiFollowups.map((t, i) => `【追问 ${i + 1}】${t.q}\n${t.a}`).join('\n\n');
    }
    return text;
  }

  function syncCurrentJournalEntry() {
    if (!state.currentJournalId) return;
    const entry = state.journal.find(x => x.id === state.currentJournalId);
    if (!entry) return;
    const spread = getSpreadById(state.selectedSpreadId);
    const enriched = getItemsWithPositions(spread);
    entry.question = state.question || entry.question || '静心自由指引';
    entry.cards = enriched.map(p => ({
      cardId: p.card.id,
      reversed: p.reversed,
      posTitle: p.posTitle
    }));
    entry.salonNote = state.salonNoteText || '';
    entry.aiArchive = buildJournalAiArchive();
    saveJournalStorage();
  }

  function saveCurrentReadingToJournal() {
    if (state.savedCurrentReading) {
      syncCurrentJournalEntry();
      showToast('已同步最新的牌面、AI 解读与手记到日记 ☾');
      return;
    }
    const spread = getSpreadById(state.selectedSpreadId);
    const enriched = getItemsWithPositions(spread);
    const id = `j_${Date.now()}`;
    const entry = {
      id,
      ts: Date.now(),
      spreadId: spread.id,
      spreadName: spread.name,
      sitterName: state.sitterName || '',
      question: state.question || '静心自由指引',
      cards: enriched.map(p => ({
        cardId: p.card.id,
        reversed: p.reversed,
        posTitle: p.posTitle
      })),
      salonNote: state.salonNoteText || '',
      aiArchive: buildJournalAiArchive(),
      accuracy: '', // '' | 'spot_on' | 'partial' | 'watching'
      note: ''
    };
    state.journal.unshift(entry);
    state.savedCurrentReading = true;
    state.currentJournalId = id;
    saveJournalStorage();

    const saveBtn = document.getElementById('btn-save-journal');
    saveBtn.disabled = false;
    saveBtn.innerHTML = '<span>✓ 已珍藏到日记</span>';
    showToast('已珍藏到「大宝的占卜日记」（含 AI 解读）☾');
  }

  const ACCURACY_TAGS = [
    { key: 'spot_on', label: '✨ 超准' },
    { key: 'partial', label: '🌿 应验中' },
    { key: 'watching', label: '⏳ 观察中' }
  ];

  function renderJournalEnergyProfile() {
    const profileEl = document.getElementById('journal-energy-profile');
    const nudgeEl = document.getElementById('journal-backup-nudge');
    const nudgeTxt = document.getElementById('journal-backup-nudge-text');

    if (nudgeEl && nudgeTxt) {
      const unsaved = state.journal.length - (state.settings.lastBackupCount || 0);
      const shouldNudge = !state.backupNudgeDismissed && state.journal.length >= 5 && unsaved >= 5;
      nudgeEl.hidden = !shouldNudge;
      if (shouldNudge) {
        nudgeTxt.textContent = `✦ 你已珍藏 ${state.journal.length} 条占卜日记（新增 ${unsaved} 条尚未备份），建议一键导出防清理缓存丢失`;
      }
    }

    if (!profileEl) return;
    if (state.journal.length < 2) {
      profileEl.hidden = true;
      return;
    }

    const sample = state.journal.slice(0, 15);
    const elems = { '火': 0, '水': 0, '风': 0, '土': 0 };
    const cardFreq = {};
    let totalCards = 0;
    let revCards = 0;
    let spotOnCount = 0;

    sample.forEach(entry => {
      if (entry.accuracy === 'spot_on') spotOnCount++;
      (entry.cards || []).forEach(c => {
        const card = getCardById(c.cardId);
        if (!card) return;
        totalCards++;
        if (c.reversed) revCards++;
        if (elems[card.element] !== undefined) elems[card.element]++;
        cardFreq[card.id] = (cardFreq[card.id] || 0) + 1;
      });
    });

    if (totalCards === 0) {
      profileEl.hidden = true;
      return;
    }

    const sortedElems = Object.entries(elems).sort((a, b) => b[1] - a[1]);
    const [topElem, topElemCount] = sortedElems[0];
    const topPct = Math.round((topElemCount / totalCards) * 100);
    const revPct = Math.round((revCards / totalCards) * 100);

    const topCardEntry = Object.entries(cardFreq).sort((a, b) => b[1] - a[1])[0];
    const soulCard = topCardEntry && topCardEntry[1] >= 2 ? getCardById(topCardEntry[0]) : null;

    const elemInsightMap = {
      '火': '近期「火元素」最活跃，说明行动力、热情与想推进变化的冲劲是你这段时间的主旋律。',
      '水': '近期「水元素」最浓，说明情绪感受、人际关系与内在安全感是你这段时间最牵挂的主题。',
      '风': '近期「风元素」占主导，说明你在频繁思考、权衡或做决定，记得偶尔让脑袋歇一歇。',
      '土': '近期「土元素」最厚实，说明现实落地、工作财务与踏实稳步积累是你眼下最看重的底气。'
    };
    const elemMeta = [
      { key: '火', icon: '🔥', cls: 'fire' },
      { key: '水', icon: '💧', cls: 'water' },
      { key: '风', icon: '🌬️', cls: 'air' },
      { key: '土', icon: '🌿', cls: 'earth' }
    ];

    profileEl.hidden = false;
    profileEl.innerHTML = `
      <div class="energy-profile-head">
        <div>
          <div class="energy-profile-title">✦ 大宝近期能量小画像</div>
          <div class="energy-profile-sub">基于最近 ${sample.length} 次记录 · 共 ${totalCards} 张牌面（逆位占比 ${revPct}%${spotOnCount > 0 ? ` · ✨ 超准 ${spotOnCount} 次` : ''}）</div>
        </div>
        ${soulCard ? `<button type="button" class="soul-card-badge" data-open-card="${soulCard.id}" data-open-orient="upright">✦ 最高频守护牌：${soulCard.name} × ${topCardEntry[1]}</button>` : ''}
      </div>
      <div class="energy-bars-grid">
        ${elemMeta.map(m => {
          const pct = Math.round((elems[m.key] / totalCards) * 100);
          return `
            <div class="energy-bar-item">
              <div class="eb-top"><span>${m.icon} ${m.key}元素</span><strong>${pct}%</strong></div>
              <div class="eb-track"><div class="eb-fill ${m.cls}" style="width:${pct}%"></div></div>
            </div>
          `;
        }).join('')}
      </div>
      <p class="energy-profile-note">${elemInsightMap[topElem] || ''}（主导占比 ${topPct}%）</p>
    `;
    profileEl.querySelectorAll('[data-open-card]').forEach(el => {
      el.addEventListener('click', () => openCardModal(el.dataset.openCard, el.dataset.openOrient));
    });
  }

  function renderJournal() {
    const list = document.getElementById('journal-list');
    document.getElementById('btn-clear-journal').hidden = state.journal.length === 0;
    renderJournalEnergyProfile();

    if (state.journal.length === 0) {
      list.innerHTML = `
        <div class="journal-empty">
          <p style="font-size:1.1rem; color: var(--rg-light); margin-bottom:8px;">☾ 日记本还空着呢</p>
          <p>每次占卜或实体牌录入完成后点击「保存到日记」，就能把牌面、AI 深度解读与复盘心情一起珍藏在这里。</p>
        </div>
      `;
      return;
    }

    list.innerHTML = state.journal.map(entry => `
      <article class="journal-entry" data-entry-id="${entry.id}">
        <div class="journal-entry-top">
          <div>
            <div class="journal-date">${formatDateTime(entry.ts)} · ${escapeHtml(entry.spreadName)}${entry.sitterName ? ` · 致 ${escapeHtml(entry.sitterName)}` : ''}</div>
            <div class="journal-q">「${escapeHtml(entry.question)}」</div>
          </div>
          <div style="display:flex; gap:8px;">
            <button class="btn-mini" data-j-poster="${entry.id}">生成分享图</button>
            <button class="btn-mini danger-subtle" data-j-del="${entry.id}">删除</button>
          </div>
        </div>
        <div class="journal-cards-strip">
          ${entry.cards.map(c => {
            const card = getCardById(c.cardId);
            if (!card) return '';
            return `
              <div class="journal-mini-card ${c.reversed ? 'reversed' : ''}" data-open-card="${card.id}" data-open-orient="${c.reversed ? 'reversed' : 'upright'}">
                <img data-card-id="${card.id}" src="${getCardImg(card)}" alt="${card.name}" />
                <div>
                  <div style="font-size:0.72rem; color:var(--text-muted);">${escapeHtml(c.posTitle)}</div>
                  <div style="font-size:0.88rem; color:var(--rg-bright);">${card.name}</div>
                  <div style="font-size:0.72rem; color:${c.reversed ? '#e4cef0' : 'var(--rg-light)'};">${c.reversed ? '逆位' : '正位'}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="journal-accuracy-row">
          <span class="acc-label">应验打卡：</span>
          ${ACCURACY_TAGS.map(t => `
            <button type="button" class="acc-pill ${entry.accuracy === t.key ? 'active' : ''}" data-j-acc="${entry.id}" data-acc-key="${t.key}">${t.label}</button>
          `).join('')}
        </div>
        ${entry.aiArchive ? `
          <details class="journal-ai-fold">
            <summary>✦ 展开珍藏的 AI 深度解读与追问</summary>
            <div class="journal-ai-saved-body">${formatProseHtml(entry.aiArchive)}</div>
          </details>
        ` : ''}
        <textarea class="journal-note-box" data-j-note="${entry.id}" placeholder="写下当时的直觉感悟，或过几天回来看看应验了多少…">${escapeHtml(entry.note || '')}</textarea>
      </article>
    `).join('');

    list.querySelectorAll('[data-open-card]').forEach(el => {
      el.addEventListener('click', () => openCardModal(el.dataset.openCard, el.dataset.openOrient));
    });
    list.querySelectorAll('[data-j-acc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = state.journal.find(x => x.id === btn.dataset.jAcc);
        if (!item) return;
        item.accuracy = item.accuracy === btn.dataset.accKey ? '' : btn.dataset.accKey;
        saveJournalStorage();
        renderJournal();
        sfx.pick();
      });
    });
    list.querySelectorAll('[data-j-note]').forEach(ta => {
      ta.addEventListener('input', () => {
        const item = state.journal.find(x => x.id === ta.dataset.jNote);
        if (item) { item.note = ta.value; saveJournalStorage(); }
      });
    });
    list.querySelectorAll('[data-j-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.journal = state.journal.filter(x => x.id !== btn.dataset.jDel);
        saveJournalStorage();
        renderJournal();
        showToast('已删除该条占卜记录');
      });
    });
    list.querySelectorAll('[data-j-poster]').forEach(btn => {
      btn.addEventListener('click', () => {
        const entry = state.journal.find(x => x.id === btn.dataset.jPoster);
        if (!entry) return;
        const items = entry.cards.map(c => ({
          card: getCardById(c.cardId),
          reversed: c.reversed,
          posTitle: c.posTitle
        })).filter(x => x.card);
        openPosterModal({
          title: entry.spreadName,
          sitterName: entry.sitterName || '',
          question: entry.question,
          dateStr: formatDateTime(entry.ts),
          salonNote: entry.salonNote || '',
          items
        }, entry.sitterName ? 'salon' : 'personal');
      });
    });
  }

  // ==================== 双版精美玫瑰金分享图 (对外沙龙签发版 / 自留珍藏版) ====================
  function loadImagePromise(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function wrapCanvasLines(ctx, text, maxWidth) {
    const paragraphs = String(text || '').split(/\n+/);
    const lines = [];
    for (const para of paragraphs) {
      let line = '';
      for (const ch of Array.from(para.trim())) {
        if (ctx.measureText(line + ch).width > maxWidth && line) {
          lines.push(line);
          line = ch;
        } else {
          line += ch;
        }
      }
      if (line) lines.push(line);
      lines.push(''); // paragraph spacer
    }
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    return lines;
  }

  let lastPosterDataUrl = '';

  function openPosterModal(ctx, defaultMode) {
    state.posterCtx = ctx;
    state.posterMode = isSalonMode() ? 'salon' : (defaultMode || (ctx.sitterName || ctx.salonNote ? 'salon' : 'personal'));

    document.querySelectorAll('#poster-style-tabs .orient-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.posterMode === state.posterMode);
    });
    document.getElementById('poster-modal-tip').textContent = state.posterMode === 'salon'
      ? '对外沙龙签发版已隐去私密昵称 · 手机/微信请长按图片保存，电脑点下方按钮下载'
      : '大宝自留珍藏版 · 手机/微信请长按图片保存，电脑点下方按钮下载';

    const copyNoteBtn = document.getElementById('btn-copy-poster-note');
    if (copyNoteBtn) copyNoteBtn.hidden = !(ctx.salonNote && ctx.salonNote.trim());

    document.getElementById('poster-modal').hidden = false;
    renderPosterCanvas();
  }

  async function renderPosterCanvas() {
    const ctxData = state.posterCtx;
    if (!ctxData) return;

    const isSalonPoster = state.posterMode === 'salon';
    const { title, sitterName, question, dateStr, salonNote, items } = ctxData;
    const salonName = state.settings.salonName || DEFAULT_SETTINGS.salonName;
    const salonSeal = state.settings.salonSeal || DEFAULT_SETTINGS.salonSeal;

    try {
      const W = 900;
      const FONT_SERIF = '"Songti SC", "STSong", "Noto Serif SC", "PingFang SC", Georgia, serif';
      const count = items.length;
      const cw = count === 1 ? 188 : (count <= 3 ? 168 : (count === 4 ? 154 : (count <= 6 ? 144 : 132)));
      const ch = Math.round(cw * (720 / 420));
      const cardRowHeight = count <= 3 ? (ch + 68) : (2 * ch + 136);

      // 预先测算底部正文高度
      const measureCanvas = document.createElement('canvas');
      const mctx = measureCanvas.getContext('2d');
      mctx.font = `400 20px ${FONT_SERIF}`;

      const useCustomSalonNote = isSalonPoster && salonNote && salonNote.trim().length > 0;
      const noteLines = useCustomSalonNote ? wrapCanvasLines(mctx, salonNote.trim(), W - 180) : [];
      const bodyHeight = useCustomSalonNote
        ? Math.max(180, noteLines.length * 32 + 110)
        : count * 114 + 20;

      const H = 370 + cardRowHeight + bodyHeight + 135;

      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      // 背景渐变
      const bgGrad = ctx.createRadialGradient(W / 2, 160, 40, W / 2, H / 2, H * 0.85);
      bgGrad.addColorStop(0, '#221521');
      bgGrad.addColorStop(0.5, '#110b13');
      bgGrad.addColorStop(1, '#08060a');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      const foil = ctx.createLinearGradient(0, 0, W, H);
      foil.addColorStop(0, '#b8776a');
      foil.addColorStop(0.28, '#fae3d9');
      foil.addColorStop(0.54, '#d99688');
      foil.addColorStop(0.8, '#fbe8df');
      foil.addColorStop(1, '#9f6358');

      // 双层烫箔框
      ctx.strokeStyle = foil;
      ctx.lineWidth = 3;
      ctx.strokeRect(24, 24, W - 48, H - 48);
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.55;
      ctx.strokeRect(36, 36, W - 72, H - 72);
      ctx.globalAlpha = 1;

      // 顶部主标（对外版绝对不出现“大宝”）
      ctx.textAlign = 'center';
      ctx.fillStyle = foil;
      ctx.font = `600 36px ${FONT_SERIF}`;
      ctx.fillText(isSalonPoster ? `✦ ${salonName} ✦` : '✦ 大宝专属的塔罗世界 ✦', W / 2, 106);

      ctx.fillStyle = '#cbb6ae';
      ctx.font = `400 20px ${FONT_SERIF}`;
      const subMeta = sitterName ? `致 ${sitterName}  ·  ${title}  ·  ${dateStr}` : `${title}  ·  ${dateStr}`;
      ctx.fillText(subMeta, W / 2, 146);

      if (question) {
        ctx.fillStyle = 'rgba(223, 160, 144, 0.1)';
        ctx.fillRect(88, 174, W - 176, 54);
        ctx.strokeStyle = 'rgba(223, 160, 144, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(88, 174, W - 176, 54);
        ctx.fillStyle = '#fae3d9';
        ctx.font = `400 21px ${FONT_SERIF}`;
        const qText = question.length > 29 ? question.slice(0, 29) + '…' : question;
        ctx.fillText(`「${qText}」`, W / 2, 209);
      }

      // 绘制牌面（4 张牌对称 2×2 四宫格，告别 3+1 落单；最多兼容 7 张牌阵+补牌）
      const loadedImgs = await Promise.all(items.map(it => loadImagePromise(getCardImg(it.card))));
      const startY = 266;

      items.forEach((it, i) => {
        let cx, cy;
        if (count <= 3) {
          const gap = 36;
          const totalW = count * cw + (count - 1) * gap;
          cx = (W - totalW) / 2 + i * (cw + gap);
          cy = startY;
        } else if (count === 4) {
          const row = i < 2 ? 0 : 1;
          const col = i % 2;
          const gap = 54;
          const totalW = 2 * cw + gap;
          cx = (W - totalW) / 2 + col * (cw + gap);
          cy = startY + row * (ch + 66);
        } else {
          const firstRowMax = count >= 7 ? 4 : 3;
          const row = i < firstRowMax ? 0 : 1;
          const rowCount = row === 0 ? firstRowMax : count - firstRowMax;
          const col = row === 0 ? i : i - firstRowMax;
          const gap = count >= 7 ? 24 : 34;
          const totalW = rowCount * cw + (rowCount - 1) * gap;
          cx = (W - totalW) / 2 + col * (cw + gap);
          cy = startY + row * (ch + 66);
        }

        ctx.fillStyle = foil;
        ctx.fillRect(cx - 5, cy - 5, cw + 10, ch + 10);

        ctx.save();
        if (it.reversed) {
          ctx.translate(cx + cw / 2, cy + ch / 2);
          ctx.rotate(Math.PI);
          ctx.drawImage(loadedImgs[i], -cw / 2, -ch / 2, cw, ch);
        } else {
          ctx.drawImage(loadedImgs[i], cx, cy, cw, ch);
        }
        ctx.restore();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#f6ebe6';
        ctx.font = '600 18px "Noto Serif SC", serif';
        ctx.fillText(it.card.name, cx + cw / 2, cy + ch + 28);
        ctx.fillStyle = it.reversed ? '#e4cef0' : '#dfa090';
        ctx.font = '400 15px "Noto Serif SC", serif';
        ctx.fillText(`${it.posTitle} · ${it.reversed ? '逆位' : '正位'}`, cx + cw / 2, cy + ch + 49);
      });

      // 绘制正文区域
      let textY = startY + cardRowHeight + 24;
      if (useCustomSalonNote) {
        // 沙龙手记精致信笺框
        const boxH = bodyHeight - 16;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
        ctx.fillRect(66, textY, W - 132, boxH);
        ctx.strokeStyle = 'rgba(223, 160, 144, 0.36)';
        ctx.lineWidth = 1;
        ctx.strokeRect(66, textY, W - 132, boxH);
        ctx.fillStyle = foil;
        ctx.fillRect(66, textY, 4, boxH);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#fae3d9';
        ctx.font = '600 22px "Noto Serif SC", serif';
        ctx.fillText(sitterName ? `✧ 致 ${sitterName} 的专属解牌手记` : '✧ 专属解牌手记', 92, textY + 42);

        ctx.fillStyle = '#e7d5ce';
        ctx.font = '400 20px "Noto Serif SC", serif';
        let ly = textY + 82;
        for (const line of noteLines) {
          if (line === '') {
            ly += 14;
          } else {
            ctx.fillText(line, 92, ly);
            ly += 31;
          }
        }
      } else {
        ctx.textAlign = 'left';
        items.forEach(it => {
          const info = it.reversed ? it.card.rev : it.card.up;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
          ctx.fillRect(68, textY, W - 136, 98);
          ctx.fillStyle = foil;
          ctx.fillRect(68, textY, 4, 98);

          ctx.fillStyle = '#fae3d9';
          ctx.font = '600 20px "Noto Serif SC", serif';
          ctx.fillText(`${it.posTitle} · ${it.card.name}（${it.reversed ? '逆位' : '正位'}）`, 90, textY + 32);

          const kwStr = info.kw.join(' · ');
          ctx.fillStyle = '#d9a99c';
          ctx.font = '400 16px "Noto Serif SC", serif';
          ctx.fillText(kwStr, W - 90 - ctx.measureText(kwStr).width, textY + 32);

          ctx.fillStyle = '#cbb6ae';
          ctx.font = '400 17px "Noto Serif SC", serif';
          const advLines = wrapCanvasLines(ctx, `✧ ${info.advice}`, W - 180).slice(0, 2);
          advLines.forEach((l, li) => ctx.fillText(l, 90, textY + 62 + li * 23));

          textY += 112;
        });
      }

      // 落款与优雅圆章
      ctx.textAlign = 'center';
      ctx.fillStyle = '#b99c95';
      ctx.font = '400 16px "Noto Serif SC", serif';
      ctx.fillText(
        isSalonPoster
          ? `${salonSeal}  ·  经典莱德-韦特玫瑰金蚀刻版`
          : '花之密语玫瑰金韦特 · 愿每一张牌都带给你清醒、勇气与偏爱',
        W / 2,
        H - 58
      );

      if (isSalonPoster) {
        // 右下角精致玫瑰金圆章
        const sx = W - 118, sy = H - 82;
        ctx.save();
        ctx.strokeStyle = foil;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(sx, sy, 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        ctx.arc(sx, sy, 25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = foil;
        ctx.font = '600 12px "Noto Serif SC", serif';
        ctx.fillText('✦ 签发 ✦', sx, sy + 4);
        ctx.restore();
      }

      lastPosterDataUrl = canvas.toDataURL('image/png');
      document.getElementById('poster-preview-img').src = lastPosterDataUrl;
    } catch (err) {
      console.error(err);
      showToast('图片绘制受限于当前打开方式，建议通过网址或本地服务打开后导出');
    }
  }

  // ==================== 设置弹窗（沙龙名片 + 国内外 AI 引擎） ====================
  function openSettingsModal() {
    const sel = document.getElementById('set-ai-provider');
    const presets = window.MasterTarotEngine.AI_PRESETS;
    if (!sel.options.length) {
      sel.innerHTML = Object.values(presets).map(p =>
        `<option value="${p.id}">${escapeHtml(p.name)}</option>`
      ).join('');
    }

    document.getElementById('set-salon-name').value = state.settings.salonName || '';
    document.getElementById('set-salon-seal').value = state.settings.salonSeal || '';
    document.getElementById('set-master-pin').value = state.settings.masterPin || '';
    const coverCheck = document.getElementById('set-show-cover');
    if (coverCheck) coverCheck.checked = state.settings.showCover !== false;

    sel.value = state.settings.ai.provider || 'flower_proxy';
    document.getElementById('set-ai-baseurl').value = state.settings.ai.baseUrl || '';
    document.getElementById('set-ai-model').value = state.settings.ai.model || '';
    document.getElementById('set-ai-key').value = state.settings.ai.apiKey || '';
    document.getElementById('test-ai-result').textContent = '';

    renderProviderMeta(sel.value, false);
    // 每次打开设置默认切到清爽第一页「沙龙与暗码」，隐藏维护页签
    const hiddenAiTab = document.getElementById('hidden-ai-tab');
    const tabsWrap = document.getElementById('settings-tabs');
    if (hiddenAiTab) hiddenAiTab.hidden = true;
    if (tabsWrap) {
      tabsWrap.classList.add('two-tabs');
      tabsWrap.classList.remove('three-tabs');
    }
    document.querySelectorAll('#settings-tabs .set-tab').forEach(t => t.classList.toggle('active', t.dataset.stab === 'salon'));
    document.querySelectorAll('.settings-tab-panel').forEach(p => {
      const on = p.id === 'stab-panel-salon';
      p.hidden = !on;
      p.classList.toggle('active', on);
    });
    document.getElementById('settings-modal').hidden = false;
  }

  function renderProviderMeta(providerId, overwriteFields = true) {
    const preset = window.MasterTarotEngine.AI_PRESETS[providerId] || window.MasterTarotEngine.AI_PRESETS.custom;
    document.getElementById('set-ai-hint').textContent = preset.hint;

    if (overwriteFields) {
      document.getElementById('set-ai-baseurl').value = preset.baseUrl;
      document.getElementById('set-ai-model').value = preset.model;
    }

    const chips = document.getElementById('model-quick-chips');
    chips.innerHTML = (preset.models || []).map(m =>
      `<button type="button" class="model-chip" data-mchip="${escapeHtml(m)}">${escapeHtml(m)}</button>`
    ).join('');
    chips.querySelectorAll('.model-chip').forEach(b => {
      b.addEventListener('click', () => {
        document.getElementById('set-ai-model').value = b.dataset.mchip;
      });
    });
  }

  function collectSettingsFromModal() {
    const provider = document.getElementById('set-ai-provider').value;
    const preset = window.MasterTarotEngine.AI_PRESETS[provider] || window.MasterTarotEngine.AI_PRESETS.custom;
    const rawPin = document.getElementById('set-master-pin').value.replace(/\D/g, '').slice(0, 4);
    const coverCheck = document.getElementById('set-show-cover');
    return {
      salonName: document.getElementById('set-salon-name').value.trim() || DEFAULT_SETTINGS.salonName,
      salonSeal: document.getElementById('set-salon-seal').value.trim() || DEFAULT_SETTINGS.salonSeal,
      masterPin: rawPin.length === 4 ? rawPin : '',
      showCover: coverCheck ? coverCheck.checked : true,
      ai: {
        provider,
        protocol: preset.protocol,
        baseUrl: document.getElementById('set-ai-baseurl').value.trim() || preset.baseUrl,
        model: document.getElementById('set-ai-model').value.trim() || preset.model,
        apiKey: document.getElementById('set-ai-key').value.trim()
      }
    };
  }

  // ==================== PWA 安装、离线缓存 & 微信环境适配 ====================
  let deferredInstallPrompt = null;
  const isWeChat = /MicroMessenger/i.test(navigator.userAgent || '');
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  const isStandaloneApp = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  function initPWA() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    const installBtn = document.getElementById('btn-install-app');
    if (isStandaloneApp && installBtn) {
      installBtn.hidden = true;
    }

    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (installBtn) {
        installBtn.hidden = false;
        installBtn.classList.add('active');
      }
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      if (installBtn) installBtn.hidden = true;
      document.getElementById('install-modal').hidden = true;
      showToast('已安装到桌面，下次直接点玫瑰金图标打开 ✦');
    });

    // 微信/iOS 首次轻触解锁 Web Audio 音效
    const unlockAudio = () => {
      getAudioCtx();
      document.removeEventListener('touchstart', unlockAudio);
      document.removeEventListener('click', unlockAudio);
    };
    document.addEventListener('touchstart', unlockAudio, { passive: true });
    document.addEventListener('click', unlockAudio, { passive: true });
  }

  function openInstallModal() {
    const box = document.getElementById('install-steps-box');
    const nativeWrap = document.getElementById('install-native-wrap');
    nativeWrap.hidden = !deferredInstallPrompt;

    let steps = [];
    if (deferredInstallPrompt) {
      steps = [
        '当前浏览器已支持一键安装！直接点击下方「立即安装到桌面」即可生成独立 App 图标。',
        '安装后支持全屏无地址栏体验，并且 78 张牌面支持离线秒开。'
      ];
    } else if (isWeChat) {
      steps = [
        '点击微信右上角的 <strong>「···」</strong> 菜单按钮；',
        '选择 <strong>「在默认浏览器打开」</strong>（苹果选 Safari，安卓选系统浏览器 / Chrome / Edge）；',
        '在浏览器里点击底部 <strong>「分享 ⎋ → 添加到主屏幕」</strong>（苹果）或右上角菜单 <strong>「安装应用 / 添加到桌面」</strong>（安卓），桌面就会出现玫瑰金星月 App 图标啦！'
      ];
    } else if (isIOS) {
      steps = [
        '请确认当前在苹果自带的 <strong>Safari 浏览器</strong> 中打开本页；',
        '点击屏幕底部正中的 <strong>「分享 ⎋」</strong> 图标；',
        '向上滑动菜单，点击 <strong>「添加到主屏幕」</strong> → 点右上角「添加」，即可像独立 App 一样全屏打开！'
      ];
    } else {
      steps = [
        '在手机 Chrome / Edge / 系统浏览器中点击右上角菜单（⋮ 或 ≡），选择 <strong>「安装应用」</strong> 或 <strong>「添加到主屏幕」</strong>；',
        '电脑端 Chrome / Edge 也可以点击地址栏右侧的 <strong>「安装图标 ⊕」</strong>，装成独立桌面小应用；',
        '安装完成后支持离线秒开，体验与原生 App 无异。'
      ];
    }

    box.innerHTML = steps.map((txt, idx) => `
      <div class="install-step-item">
        <span class="install-step-num">${idx + 1}</span>
        <span>${txt}</span>
      </div>
    `).join('');

    document.getElementById('install-modal').hidden = false;
  }

  async function triggerNativeInstall() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try {
      const res = await deferredInstallPrompt.userChoice;
      if (res.outcome === 'accepted') {
        showToast('正在添加到桌面…');
      }
    } catch (_) {}
    deferredInstallPrompt = null;
    document.getElementById('install-native-wrap').hidden = true;
  }

  // ==================== 日记与配置一键导出 / 导入备份 ====================
  function exportBackupFile() {
    const payload = {
      app: 'dabao-tarot-world',
      version: '2.2',
      exportedAt: new Date().toISOString(),
      journal: state.journal,
      settings: state.settings,
      dailyRecord: state.dailyRecord
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `塔罗日记备份_${getTodayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    state.settings.lastBackupCount = state.journal.length;
    saveSettingsStorage();
    const nudgeEl = document.getElementById('journal-backup-nudge');
    if (nudgeEl) nudgeEl.hidden = true;
    showToast(`已导出备份（含 ${state.journal.length} 条占卜日记）✦`);
  }

  function importBackupFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || '{}'));
        if (!data || data.app !== 'dabao-tarot-world') {
          showToast('文件格式不对，请选择本应用导出的 .json 备份文件');
          return;
        }
        let added = 0;
        if (Array.isArray(data.journal)) {
          const existingIds = new Set(state.journal.map(x => x.id));
          const incoming = data.journal.filter(x => x && x.id && !existingIds.has(x.id));
          state.journal = [...incoming, ...state.journal].sort((a, b) => (b.ts || 0) - (a.ts || 0));
          added = incoming.length;
          saveJournalStorage();
        }
        if (data.settings && typeof data.settings === 'object') {
          state.settings = {
            ...DEFAULT_SETTINGS,
            ...data.settings,
            ai: { ...DEFAULT_SETTINGS.ai, ...(data.settings.ai || {}) }
          };
          saveSettingsStorage();
          applyModeUI();
          updateAIStatusLine();
        }
        if (data.dailyRecord && data.dailyRecord.dateKey === getTodayKey()) {
          state.dailyRecord = data.dailyRecord;
          saveDailyStorage();
        }
        renderJournal();
        showToast(`恢复成功！已合并 ${added} 条新日记并同步沙龙配置 ✦`);
      } catch (err) {
        console.error(err);
        showToast('备份文件解析失败，请确认文件完整');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  // ==================== 全部事件绑定 ====================
  function bindEvents() {
    document.getElementById('brand-home').addEventListener('click', () => {
      clearAllFlowTimers();
      state.handoffDrawing = false;
      switchView('reading');
      document.getElementById('stage-setup').hidden = false;
      document.getElementById('stage-draw').hidden = true;
      document.getElementById('reading-results').hidden = true;
    });

    document.querySelectorAll('.nav-tab').forEach(tab => {
      tab.addEventListener('click', () => { sfx.pick(); switchView(tab.dataset.view); });
    });

    document.getElementById('toggle-deck-style').addEventListener('click', () => {
      state.deckStyle = state.deckStyle === 'rosegold' ? 'color' : 'rosegold';
      savePrefs();
      syncHeaderToggles();
      refreshAllCardImages();
      sfx.pick();
      showToast(state.deckStyle === 'rosegold' ? '已切换为：玫瑰金蚀刻暗调版 ✦' : '已切换为：1909 经典原版彩图');
    });

    document.getElementById('toggle-reversals').addEventListener('click', () => {
      state.allowReversals = !state.allowReversals;
      savePrefs();
      syncHeaderToggles();
      sfx.pick();
      showToast(state.allowReversals ? '已开启正逆位抽牌（经典完整模式）' : '已切换为仅正位抽牌');
    });

    document.getElementById('toggle-salon-mode').addEventListener('click', handleModeToggleClick);
    document.getElementById('toggle-theme').addEventListener('click', () => {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
      savePrefs();
      applyThemeUI();
      sfx.pick();
      showToast(state.theme === 'light' ? '已切换为：晨光象牙白浅色主题 ☀' : '已切换为：暗夜黑绒深色主题 ☾');
    });
    document.getElementById('btn-install-app').addEventListener('click', () => {
      document.getElementById('settings-modal').hidden = true;
      openInstallModal();
    });
    document.getElementById('btn-trigger-native-install').addEventListener('click', triggerNativeInstall);
    document.getElementById('btn-open-settings').addEventListener('click', openSettingsModal);

    // 设置弹窗标签切换 + 标题连点 5 次唤出隐藏引擎维护面板（给管理员换 Key 用）
    document.getElementById('settings-tabs').querySelectorAll('.set-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.stab;
        document.querySelectorAll('#settings-tabs .set-tab').forEach(t => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.settings-tab-panel').forEach(p => {
          const on = p.id === `stab-panel-${target}`;
          p.hidden = !on;
          p.classList.toggle('active', on);
        });
      });
    });

    let titleTapCount = 0;
    let titleTapTimer = null;
    document.getElementById('settings-title-trigger')?.addEventListener('click', () => {
      titleTapCount++;
      clearTimeout(titleTapTimer);
      titleTapTimer = setTimeout(() => { titleTapCount = 0; }, 1600);
      if (titleTapCount >= 5) {
        titleTapCount = 0;
        const hiddenAiTab = document.getElementById('hidden-ai-tab');
        const tabsWrap = document.getElementById('settings-tabs');
        if (hiddenAiTab && tabsWrap) {
          hiddenAiTab.hidden = false;
          tabsWrap.classList.remove('two-tabs');
          tabsWrap.classList.add('three-tabs');
          hiddenAiTab.click();
          showToast('已打开隐藏 AI 引擎维护面板 ✦');
        }
      }
    });

    // 备份导出 / 导入恢复
    const backupInput = document.getElementById('backup-file-input');
    document.getElementById('btn-export-backup').addEventListener('click', exportBackupFile);
    document.getElementById('btn-settings-export').addEventListener('click', exportBackupFile);
    document.getElementById('btn-import-backup').addEventListener('click', () => backupInput.click());
    document.getElementById('btn-settings-import').addEventListener('click', () => backupInput.click());
    backupInput.addEventListener('change', e => {
      const f = e.target.files?.[0];
      if (f) importBackupFile(f);
      backupInput.value = '';
    });

    document.getElementById('toggle-sound').addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      savePrefs();
      syncHeaderToggles();
      if (state.soundEnabled) sfx.pick();
      showToast(state.soundEnabled ? '已开启轻柔风铃音效' : '已静音');
    });

    // 为自己 / 为朋友切换（开始占卜）
    document.querySelectorAll('.sitter-pill[data-for]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.readingFor = btn.dataset.for;
        document.querySelectorAll('.sitter-pill[data-for]').forEach(b => b.classList.toggle('active', b === btn));
        document.getElementById('sitter-name-wrap').hidden = state.readingFor !== 'friend';
        document.getElementById('friend-draw-actions').hidden = state.readingFor !== 'friend';
        sfx.pick();
      });
    });

    // 朋友亲自抽牌（面对面递手机 / 微信发链接 / 粘贴回执还原）
    document.getElementById('btn-handoff-friend').addEventListener('click', startFriendHandoffDraw);
    document.getElementById('btn-handoff-unlock').addEventListener('click', finishHandoffUnlock);
    document.getElementById('btn-invite-friend').addEventListener('click', openInviteSendModal);
    document.getElementById('btn-open-receipt').addEventListener('click', openReceiptReceiveModal);
    document.getElementById('btn-copy-invite').addEventListener('click', async () => {
      const txt = document.getElementById('invite-share-text').value;
      const ok = await copyTextSafe(txt);
      showToast(ok ? '已复制邀请文案，直接去微信发给朋友吧 💌' : '请长按上方文本框全选复制发给朋友');
    });
    document.getElementById('btn-copy-receipt').addEventListener('click', async () => {
      const txt = document.getElementById('invite-receipt-text').value;
      const ok = await copyTextSafe(txt);
      showToast(ok ? '已复制抽牌回执，快发回微信给塔罗师吧 ✦' : '请长按上方文本框全选复制发回微信');
    });
    document.getElementById('btn-parse-receipt').addEventListener('click', () => {
      restoreFromReceiptCode(document.getElementById('receipt-paste-input').value);
    });

    // 牌义图鉴 / 大宝速成手记切换
    document.getElementById('library-mode-switch')?.querySelectorAll('.lib-mode-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.libraryMode = btn.dataset.lmode;
        document.querySelectorAll('#library-mode-switch .lib-mode-pill').forEach(b => b.classList.toggle('active', b === btn));
        const showGuide = state.libraryMode === 'guide';
        document.getElementById('library-deck-header').hidden = showGuide;
        document.getElementById('library-grid').hidden = showGuide;
        document.getElementById('dabao-guide-panel').hidden = !showGuide;
        sfx.pick();
      });
    });

    // 为自己复盘 / 为朋友解牌切换（实体牌录入）
    document.querySelectorAll('.phys-for-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.physFor = btn.dataset.physFor;
        document.querySelectorAll('.phys-for-pill').forEach(b => b.classList.toggle('active', b === btn));
        document.getElementById('phys-sitter-wrap').hidden = state.physFor !== 'friend';
        sfx.pick();
      });
    });

    // 问题输入框 + 智能推荐贴题牌阵
    const qInput = document.getElementById('question-input');
    const clearBtn = document.getElementById('clear-question');
    const recBar = document.getElementById('spread-recommend-bar');
    const recText = document.getElementById('spread-recommend-text');
    const checkSpreadRecommend = () => {
      const rec = !state.inviteSession ? window.MasterTarotEngine.getRecommendedSpreadId(qInput.value) : null;
      if (rec && rec.id !== state.selectedSpreadId) {
        state.recommendedSpreadId = rec.id;
        recText.textContent = `✧ 针对你的问题，推荐牌阵：${rec.label}`;
        recBar.hidden = false;
      } else {
        recBar.hidden = true;
      }
    };
    qInput.addEventListener('input', () => {
      clearBtn.hidden = !qInput.value;
      checkSpreadRecommend();
    });
    clearBtn.addEventListener('click', () => {
      qInput.value = '';
      clearBtn.hidden = true;
      recBar.hidden = true;
      qInput.focus();
    });
    document.getElementById('btn-apply-recommend').addEventListener('click', () => {
      if (!state.recommendedSpreadId) return;
      state.selectedSpreadId = state.recommendedSpreadId;
      document.querySelectorAll('.spread-card').forEach(b => b.classList.toggle('selected', b.dataset.spread === state.selectedSpreadId));
      syncChoiceOptionsUI();
      recBar.hidden = true;
      sfx.pick();
      showToast(`已为你切至推荐牌阵：${getSpreadById(state.selectedSpreadId).name} ✦`);
    });

    // 开始占卜 & 抽牌操作
    document.getElementById('btn-start-ritual').addEventListener('click', () => { state.handoffDrawing = false; startReading(false); });
    document.getElementById('btn-quick-draw').addEventListener('click', () => { state.handoffDrawing = false; startReading(true); });
    document.getElementById('btn-back-setup').addEventListener('click', () => {
      clearAllFlowTimers();
      state.handoffDrawing = false;
      syncSetupForUI();
      document.getElementById('stage-setup').hidden = false;
      document.getElementById('stage-draw').hidden = true;
      document.getElementById('reading-results').hidden = true;
    });
    document.getElementById('btn-reshuffle').addEventListener('click', () => {
      clearAllFlowTimers();
      state.pickedCards = [];
      state.previewFanCardId = null;
      document.getElementById('picked-count').textContent = '0';
      document.getElementById('reveal-bar').hidden = true;
      document.getElementById('reading-results').hidden = true;
      document.getElementById('btn-auto-pick').hidden = false;
      document.getElementById('btn-reshuffle').hidden = false;
      renderSpreadSlots();
      runShuffleAnimation();
    });
    document.getElementById('btn-auto-pick').addEventListener('click', () => autoPickRemaining(false));
    document.getElementById('btn-swap-fan').addEventListener('click', () => {
      state.fanOffset += 15; sfx.shuffle(); buildFanCards();
    });
    // 手机扇面手指左右滑动翻阅整副 78 张牌
    const fanArcEl = document.getElementById('fan-arc');
    if (fanArcEl) {
      let fanTouchX = 0;
      let fanTouchY = 0;
      fanArcEl.addEventListener('touchstart', e => {
        if (!e.touches.length) return;
        fanTouchX = e.touches[0].clientX;
        fanTouchY = e.touches[0].clientY;
      }, { passive: true });
      fanArcEl.addEventListener('touchend', e => {
        if (!e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - fanTouchX;
        const dy = e.changedTouches[0].clientY - fanTouchY;
        if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          state.fanOffset = (state.fanOffset + (dx < 0 ? 7 : -7) + 78) % 78;
          if (navigator.vibrate) navigator.vibrate(8);
          sfx.pick();
          buildFanCards();
        }
      }, { passive: true });
    }
    document.getElementById('btn-reveal-all').addEventListener('click', revealAllCards);
    document.getElementById('btn-draw-clarifier')?.addEventListener('click', drawClarifierCard);

    // AI 解牌 3 种风格语气切换
    document.querySelectorAll('#ai-tone-row .tone-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.aiTone = btn.dataset.tone;
        savePrefs();
        syncAiToneUI();
        sfx.pick();
        const label = window.MasterTarotEngine.AI_TONE_SPECS?.[state.aiTone]?.label || '';
        showToast(`已切换 AI 语气：${label} ✦`);
      });
    });

    // 高人秘镜内部 Tab
    document.querySelectorAll('.mc-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.mc;
        document.querySelectorAll('.mc-tab').forEach(t => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.mc-panel').forEach(p => {
          const on = p.id === `mc-panel-${target}`;
          p.hidden = !on;
          p.classList.toggle('active', on);
        });
      });
    });

    document.querySelectorAll('[data-open-settings]').forEach(btn => {
      btn.addEventListener('click', openSettingsModal);
    });
    document.getElementById('btn-gen-ai-secret').addEventListener('click', () => runAIReading('secret'));
    document.getElementById('btn-gen-ai-client').addEventListener('click', () => runAIReading('client'));
    const lateQBtn = document.getElementById('btn-apply-late-question');
    const lateQInputEl = document.getElementById('ai-late-question-input');
    if (lateQBtn) lateQBtn.addEventListener('click', () => applyLateQuestion(false));
    if (lateQInputEl) {
      lateQInputEl.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyLateQuestion(false);
        }
      });
    }
    document.getElementById('btn-send-followup').addEventListener('click', sendFollowupQuestion);
    document.getElementById('ai-followup-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendFollowupQuestion();
      }
    });
    document.getElementById('salon-note-editor').addEventListener('input', e => {
      state.salonNoteText = e.target.value;
      syncCurrentJournalEntry();
    });
    document.getElementById('btn-export-salon-poster').addEventListener('click', () => {
      const spread = getSpreadById(state.selectedSpreadId);
      const enriched = getItemsWithPositions(spread);
      openPosterModal({
        title: spread.name,
        sitterName: state.sitterName,
        question: state.question || '静心自由指引',
        dateStr: formatDateCN(),
        salonNote: state.salonNoteText,
        items: enriched.map(p => ({
          card: p.card, reversed: p.reversed, posTitle: p.posTitle
        }))
      }, 'salon');
    });

    // 结果区操作
    document.getElementById('btn-save-journal').addEventListener('click', saveCurrentReadingToJournal);
    document.getElementById('btn-new-reading').addEventListener('click', () => {
      clearAllFlowTimers();
      state.handoffDrawing = false;
      syncSetupForUI();
      document.getElementById('stage-setup').hidden = false;
      document.getElementById('stage-draw').hidden = true;
      document.getElementById('reading-results').hidden = true;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    document.getElementById('btn-share-poster').addEventListener('click', () => {
      const spread = getSpreadById(state.selectedSpreadId);
      const enriched = getItemsWithPositions(spread);
      openPosterModal({
        title: spread.name,
        sitterName: state.sitterName,
        question: state.question || '静心自由指引',
        dateStr: formatDateCN(),
        salonNote: state.salonNoteText,
        items: enriched.map(p => ({
          card: p.card, reversed: p.reversed, posTitle: p.posTitle
        }))
      }, (isSalonMode() || state.readingFor === 'friend' || state.salonNoteText.trim()) ? 'salon' : 'personal');
    });

    // 实体牌录入台事件
    document.getElementById('phys-spread-select').addEventListener('change', e => {
      initPhysicalSlots(e.target.value);
      syncChoiceOptionsUI();
      renderPhysicalSlots();
      renderPhysicalPicker();
    });
    document.getElementById('btn-phys-clear').addEventListener('click', () => {
      initPhysicalSlots(state.physSpreadId);
      renderPhysicalSlots();
      renderPhysicalPicker();
    });
    document.getElementById('btn-phys-launch').addEventListener('click', launchPhysicalReading);
    document.getElementById('phys-suit-filters').querySelectorAll('.filter-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.physSuit = btn.dataset.suit;
        document.querySelectorAll('#phys-suit-filters .filter-pill').forEach(b => b.classList.toggle('active', b === btn));
        renderPhysicalPicker();
      });
    });
    const physSearch = document.getElementById('phys-card-search');
    const clearPhysSearch = document.getElementById('clear-phys-search');
    physSearch.addEventListener('input', e => {
      state.physQuery = e.target.value;
      clearPhysSearch.hidden = !state.physQuery;
      renderPhysicalPicker();
    });
    clearPhysSearch.addEventListener('click', () => {
      physSearch.value = '';
      state.physQuery = '';
      clearPhysSearch.hidden = true;
      renderPhysicalPicker();
      physSearch.focus();
    });

    // 每日指引事件（含晨间 AI 小叮嘱与心境存日记）
    document.getElementById('btn-draw-daily').addEventListener('click', drawDailyCard);
    document.getElementById('daily-card-trigger').addEventListener('click', drawDailyCard);
    document.getElementById('btn-daily-redraw').addEventListener('click', drawDailyCard);
    document.getElementById('btn-daily-compare').addEventListener('click', () => document.getElementById('toggle-deck-style').click());
    document.getElementById('btn-gen-daily-ai')?.addEventListener('click', runDailyAITip);
    document.getElementById('daily-ai-focus-input')?.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runDailyAITip();
      }
    });
    document.getElementById('daily-mood-input')?.addEventListener('input', e => {
      if (state.dailyRecord) {
        state.dailyRecord.moodNote = e.target.value;
        saveDailyStorage();
      }
    });
    document.getElementById('btn-save-daily-journal')?.addEventListener('click', saveDailyToJournal);

    // 日记备份轻提醒按钮
    document.getElementById('btn-nudge-export')?.addEventListener('click', exportBackupFile);
    document.getElementById('btn-nudge-dismiss')?.addEventListener('click', () => {
      state.backupNudgeDismissed = true;
      const n = document.getElementById('journal-backup-nudge');
      if (n) n.hidden = true;
    });
    document.getElementById('btn-daily-share').addEventListener('click', () => {
      if (!state.dailyRecord) return;
      const card = getCardById(state.dailyRecord.cardId);
      if (!card) return;
      openPosterModal({
        title: '每日守护指引',
        sitterName: '',
        question: isSalonMode() ? '今日能量指引签' : '今日宇宙给大宝的小纸条',
        dateStr: formatDateCN(),
        salonNote: '',
        items: [{ card, reversed: !!state.dailyRecord.reversed, posTitle: '今日守护牌' }]
      }, isSalonMode() ? 'salon' : 'personal');
    });

    // 图鉴筛选与搜索
    document.getElementById('suit-filters').querySelectorAll('.filter-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.librarySuit = btn.dataset.suit;
        document.querySelectorAll('#suit-filters .filter-pill').forEach(b => b.classList.toggle('active', b === btn));
        renderLibraryGrid();
      });
    });
    const libSearch = document.getElementById('library-search');
    const clearLibSearch = document.getElementById('clear-library-search');
    libSearch.addEventListener('input', e => {
      state.libraryQuery = e.target.value;
      clearLibSearch.hidden = !state.libraryQuery;
      renderLibraryGrid();
    });
    clearLibSearch.addEventListener('click', () => {
      libSearch.value = '';
      state.libraryQuery = '';
      clearLibSearch.hidden = true;
      renderLibraryGrid();
      libSearch.focus();
    });

    document.getElementById('btn-copy-poster-note')?.addEventListener('click', async () => {
      const txt = state.posterCtx?.salonNote?.trim();
      if (!txt) return;
      const ok = await copyTextSafe(txt);
      showToast(ok ? '已复制手记配文，可直接发朋友圈或微信 ✦' : '请在「专属手记」中长按手动复制');
    });

    // 日记清空
    document.getElementById('btn-clear-journal').addEventListener('click', () => {
      if (confirm('确定要清空所有占卜日记吗？')) {
        state.journal = [];
        saveJournalStorage();
        renderJournal();
        showToast('占卜日记已清空');
      }
    });

    // 海报模式切换 & 下载
    document.querySelectorAll('#poster-style-tabs .orient-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        state.posterMode = btn.dataset.posterMode;
        document.querySelectorAll('#poster-style-tabs .orient-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.getElementById('poster-modal-tip').textContent = state.posterMode === 'salon'
          ? '对外沙龙签发版已隐去私密昵称 · 手机/微信请长按图片保存，电脑点下方按钮下载'
          : '大宝自留珍藏版 · 手机/微信请长按图片保存，电脑点下方按钮下载';
        renderPosterCanvas();
      });
    });
    document.getElementById('btn-download-poster').addEventListener('click', () => {
      if (!lastPosterDataUrl) return;
      const isWeChat = /MicroMessenger/i.test(navigator.userAgent);
      if (isWeChat) {
        const wrap = document.getElementById('poster-preview-wrap');
        if (wrap) {
          wrap.classList.remove('pulse-guide');
          void wrap.offsetWidth;
          wrap.classList.add('pulse-guide');
        }
        showToast('微信内请直接长按上方图片，即可保存到相册或转发给朋友 ✦');
        return;
      }
      const prefix = state.posterMode === 'salon' ? (state.settings.salonName || '花之密语塔罗') : '大宝专属塔罗指引';
      const a = document.createElement('a');
      a.href = lastPosterDataUrl;
      a.download = `${prefix}_${getTodayKey()}.png`;
      a.click();
      showToast('已开始保存高清结果卡（手机端也可长按图片保存）✦');
    });

    // 设置弹窗事件
    document.getElementById('set-ai-provider').addEventListener('change', e => renderProviderMeta(e.target.value, true));
    document.getElementById('btn-toggle-key-vis').addEventListener('click', () => {
      const inp = document.getElementById('set-ai-key');
      const btn = document.getElementById('btn-toggle-key-vis');
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      btn.textContent = show ? '隐藏' : '显示';
    });
    document.getElementById('btn-test-ai').addEventListener('click', async () => {
      const tempSettings = collectSettingsFromModal();
      const resEl = document.getElementById('test-ai-result');
      resEl.style.color = 'var(--rg-light)';
      resEl.textContent = '正在测试连通性…';
      try {
        const reply = await window.MasterTarotEngine.testAIConnection(tempSettings.ai);
        resEl.style.color = '#a6e3b9';
        resEl.textContent = `✓ 连接成功：${reply.trim().slice(0, 36)}`;
      } catch (err) {
        resEl.style.color = '#f4a4a4';
        resEl.textContent = `✗ ${err.message}`;
      }
    });
    document.getElementById('btn-save-settings').addEventListener('click', () => {
      state.settings = collectSettingsFromModal();
      saveSettingsStorage();
      applyModeUI();
      updateAIStatusLine();
      document.getElementById('settings-modal').hidden = true;
      showToast('沙龙身份与 AI 设置已保存 ✦');
    });

    // 4 位暗码键盘
    document.getElementById('pin-keypad').querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => handlePinKey(btn.dataset.k));
    });

    // 统一关闭所有弹窗
    const modals = [
      ['card-modal', 'close-card-modal'],
      ['poster-modal', 'close-poster-modal'],
      ['settings-modal', 'close-settings-modal'],
      ['pin-modal', 'close-pin-modal'],
      ['install-modal', 'close-install-modal'],
      ['invite-modal', 'close-invite-modal']
    ];
    modals.forEach(([mId, cId]) => {
      const m = document.getElementById(mId);
      document.getElementById(cId).addEventListener('click', () => { m.hidden = true; });
      m.addEventListener('click', e => { if (e.target === m) m.hidden = true; });
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        modals.forEach(([mId]) => { document.getElementById(mId).hidden = true; });
        return;
      }
      if (!document.getElementById('pin-modal').hidden) {
        if (/^[0-9]$/.test(e.key)) handlePinKey(e.key);
        else if (e.key === 'Backspace') handlePinKey('del');
        return;
      }
      if (!document.getElementById('card-modal').hidden && state.modalBrowseList) {
        if (e.key === 'ArrowLeft') document.getElementById('modal-prev-card')?.click();
        else if (e.key === 'ArrowRight') document.getElementById('modal-next-card')?.click();
      }
    });

    window.addEventListener('resize', () => {
      if (!document.getElementById('fan-container').hidden) buildFanCards();
    });
  }

  // ==================== 仪式感入场封面（每次新打开优雅亮相 1 次） ====================
  function initWelcomeCover() {
    const cover = document.getElementById('welcome-cover');
    if (!cover) return;
    const seen = sessionStorage.getItem('dabao_cover_seen_v1');
    if (state.settings.showCover === false || seen === '1') {
      cover.hidden = true;
      return;
    }
    cover.hidden = false;

    const dismiss = () => {
      if (cover.classList.contains('leaving')) return;
      sessionStorage.setItem('dabao_cover_seen_v1', '1');
      sfx.flip();
      cover.classList.add('leaving');
      setTimeout(() => { cover.hidden = true; }, 480);
    };

    document.getElementById('btn-enter-sanctuary')?.addEventListener('click', e => {
      e.stopPropagation();
      dismiss();
    });
    cover.addEventListener('click', dismiss);
  }

  // ==================== 初始化 ====================
  function init() {
    loadLocalData();
    initPWA();
    applyThemeUI();
    initStardust();
    syncHeaderToggles();
    applyModeUI();
    updateJournalBadge();
    renderSetupView();
    bindEvents();
    const handledUrl = handleStartupUrlParams();
    if (!handledUrl) {
      initWelcomeCover();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
