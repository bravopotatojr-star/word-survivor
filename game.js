// WORD SURVIVOR — © 2026 Gamjas. All rights reserved. (LICENSE 참고)
// WORD SURVIVOR(워드 서바이버): 끝없는 도서관에서 몰려오는 괴물을 버티며 영단어로 강해진다.
// 구성: 그림/소리 → 학습 기록 → 입력 → 판 진행표 → 출제 → 화면(메뉴) → 갱신 → 그리기 → 자동 플레이 테스트
const cv = document.getElementById('c'), g = cv.getContext('2d');
const ui = document.getElementById('ui'), wrap = document.getElementById('wrap');
const GOAL = 360;        // 6분에 최종 보스 처치가 목표
const MAX_ENEMIES = 180;  // 휴대폰 성능을 위한 동시 적 상한
let W = 960, H = 540;    // 논리 해상도. 세로 화면(휴대폰)에서는 폭 540
let Q = 1;               // 논리 1px당 실제 캔버스 픽셀 수(선명도)
let S = null;            // 진행 중인 판

let LOW = 0, slowT = 0, frameMs = 16; // 느린 기기에서는 스스로 화질을 낮춘다
function sizeCanvas() {
  Q = clamp(Math.min(innerWidth / W, innerHeight / H) * (window.devicePixelRatio || 1), 1, LOW === 2 ? 1 : LOW === 1 ? 1.5 : 2);
  cv.width = Math.round(W * Q); cv.height = Math.round(H * Q); g.imageSmoothingEnabled = false;
}
function layout() { // 판 도중에는 해상도를 바꾸지 않고 배율만 맞춘다
  if (!S || S.over) {
    const pt = innerHeight > innerWidth;
    // 짧은 변을 540으로 두고, 긴 변은 화면 비율에 맞춰 늘려 검은 여백이 없게 한다
    const ratio = Math.max(innerWidth, innerHeight) / Math.min(innerWidth, innerHeight), long = Math.round(clamp(540 * ratio, 860, 1240) / 2) * 2;
    W = pt ? 540 : long; H = pt ? long : 540;
    sizeCanvas(); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    wrap.style.width = W + 'px'; wrap.style.height = H + 'px'; wrap.style.margin = `${-H / 2}px 0 0 ${-W / 2}px`;
    wrap.classList.toggle('pt', pt);
  }
  wrap.style.transform = `scale(${Math.min(innerWidth / W, innerHeight / H)})`;
}
addEventListener('resize', layout);
// 문제 제한 시간용 시계: 화면을 떠났거나 가로로 돌려 둔 동안은 멈춘다
let awayAt = 0, awayMs = 0, rotOn = false;
const qnow = () => (awayAt || performance.now()) - awayMs;
function setAway() {
  const on = document.hidden || rotOn;
  if (on && !awayAt) awayAt = performance.now();
  else if (!on && awayAt) { awayMs += performance.now() - awayAt; awayAt = 0; }
}
function rotateGuard() {
  rotOn = TOUCH && innerWidth > innerHeight && Math.min(innerWidth, innerHeight) < 520;
  document.getElementById('rot').style.display = rotOn ? 'flex' : 'none'; setAway();
  if (rotOn && S && !S.over && !S.paused) togglePause();
}
addEventListener('resize', rotateGuard);

const rnd = a => a[Math.floor(Math.random() * a.length)];
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// 터치 기기에서는 키보드 안내(숫자 표시, WASD 등)를 감춘다
const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
if (TOUCH) document.body.classList.add('touch');
function panel(html, low) { ui.className = low ? 'low' : ''; ui.innerHTML = html; }

// ---------- 그림 ----------
const IMG = {}, tintCache = {};
function loadImg(k, src) { return new Promise(res => { const i = new Image(); i.onload = () => { IMG[k] = i; res(); }; i.onerror = res; i.src = src; }); }
// 스프라이트에 한 가지 색을 입힌 실루엣(피격 번쩍임, 외곽선용)
function tinted(k, color) {
  const id = k + color;
  if (!tintCache[id]) {
    const i = IMG[k], c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
    const x = c.getContext('2d'); x.drawImage(i, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    tintCache[id] = c;
  }
  return tintCache[id];
}
// 어두운 바닥에서도 보이게 외곽선을 두른 스프라이트
function outlined(k, color) {
  const id = 'o' + k + color;
  if (!tintCache[id]) {
    const i = IMG[k], t = tinted(k, color), c = document.createElement('canvas'); c.width = i.width + 4; c.height = i.height + 4;
    const x = c.getContext('2d');
    for (const [dx, dy] of [[0, 2], [4, 2], [2, 0], [2, 4], [1, 1], [3, 1], [1, 3], [3, 3]]) x.drawImage(t, dx, dy); // 2픽셀 외곽선
    x.drawImage(i, 2, 2);
    tintCache[id] = c;
  }
  return tintCache[id];
}
// Day별 단어 묶음: 이 PC(또는 집 안 네트워크)에서 열었을 때만 local/days.js를 읽는다. 공개 주소에는 그 파일이 없고 요청도 하지 않는다.
let DAYS = null;
function loadDays() {
  if (!(location.protocol === 'file:' || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname))) return Promise.resolve();
  return new Promise(res => {
    const sc = document.createElement('script'); sc.src = 'local/days.js'; sc.onerror = res;
    sc.onload = () => {
      try {
        const own = {}; TIERS.forEach(t => t.words.forEach(w => { own[w.en.toLowerCase()] = w; }));
        const v = window.VOCA_DAYS; // 게임에 있는 단어는 게임의 단어(뜻·등급·기록)를 그대로 쓴다
        DAYS = { name: v.name, days: v.days.map(d => d.map(x => { const [en, ko, p, more] = x.split(':'); return own[en.toLowerCase()] || { en, ko, p: p || '', more: more ? more.split(';') : [], tier: 0 }; })) };
      } catch (e) { DAYS = null; }
      res();
    };
    document.head.appendChild(sc);
  });
}
const loading = Promise.all([
  ...['hero', 'slime', 'bat', 'imp', 'golem', 'bull', 'owl', 'boss', 'worm', 'knight', 'dragon', 'chest', 'it_bomb', 'it_magnet', 'it_heart', 'it_clock', 'w_drone', 'w_rocket', 'w_boom', 'sifu', ...[2, 3, 4, 5].flatMap(n => ['slime', 'bat', 'imp', 'b1', 'b2', 'b3'].map(k => `s${n}_${k}`)), 'hero_w1', 'hero_w2', ...['', 's2_', 's3_', 's4_', 's5_'].flatMap(p => ['slime', 'bat', 'imp'].map(k => p + k + '_w')), 'golem_w'].map(k => loadImg(k, `assets/sprites/${k}.png`)), /* _w = 걷기·날갯짓의 두 번째 동작 */
  loadImg('ground', 'assets/backgrounds/ws_ground.webp'), ...[2, 3, 4, 5].map(n => loadImg('ground' + n, `assets/backgrounds/ws_ground${n}.webp`)), loadImg('title', 'assets/backgrounds/ws_title.webp'),
  loadDays(),
]);

// ---------- 소리: 파일이 있으면 파일, 없으면 합성음 ----------
let muted = false, actx = null, curBgm = null;
const snd = {}, lastPlay = {};
// 효과음 한 벌. [음량, 최소 간격(ms), 성질] · 성질 1: 높낮이를 조금씩 바꾼다, 2: 소리가 몰리면 양보한다(잔소리), 3: 둘 다
// 음량은 파일마다 다른 크기를 재서 맞춘 값이다: 잔소리(쏘기·맞기·줍기)는 작게, 알림은 중간, 큰 사건만 크게.
const MIX = {
  shoot: [.15, 70, 3], kill: [.33, 70, 3], gem: [.26, 50, 3], hit: [.12, 140, 3], eshot: [.14, 160, 3], block: [.45, 120, 3], boom: [.15, 120, 3], whoosh: [.28, 260, 3],
  tick: [.36, 0, 0], click: [.42, 40, 0], open: [1, 200, 0], coin: [.5, 40, 1], pick: [.27, 0, 0], stamp: [.9, 0, 0], slip: [.9, 0, 0],
  heal: [.72, 0, 0], magnet: [.7, 0, 0], ice: [1, 0, 0], ready: [.46, 0, 0], evolve: [.8, 0, 0],
  correct: [.58, 0, 0], wrong: [.85, 0, 0], levelup: [.48, 0, 0], hurt: [.66, 0, 0], boss: [.55, 0, 0], warn: [.42, 0, 0], nova: [.72, 0, 0], chest: [.74, 0, 0], win: [.78, 0, 0], lose: [.8, 0, 0],
};
const SYN = { // 파일이 아직 안 왔을 때의 대역: [파형, 시작 Hz, 끝 Hz, 길이, 음량]
  shoot: ['square', 880, 440, .07, .04], kill: ['sawtooth', 300, 80, .12, .07], gem: ['sine', 1200, 1800, .08, .06],
  correct: ['triangle', 660, 1320, .25, .15], wrong: ['sawtooth', 220, 110, .35, .12], levelup: ['triangle', 440, 1760, .5, .14],
  hurt: ['square', 160, 60, .15, .14], boss: ['sawtooth', 90, 40, 1, .2], win: ['triangle', 523, 1568, .9, .18],
  lose: ['triangle', 440, 110, .9, .18], nova: ['sawtooth', 100, 1200, .5, .16], chest: ['triangle', 523, 2093, .7, .16], warn: ['square', 330, 330, .6, .12],
};
Object.keys(MIX).forEach(n => { const a = new Audio(); a.preload = 'auto'; a.addEventListener('canplaythrough', () => { snd[n] = a; }, { once: true }); a.src = `assets/sfx/sfx_${n}.mp3`; });
// 필살 주문 외침(단계 1~3). 파일이 없으면 소리 없이 넘어간다.
const shouts = [1, 2, 3].map(i => { const a = new Audio(`assets/voice/shout_${i}.mp3`); a.preload = 'auto'; return a; });
// 사부님의 음성: 0 등장 인용구, 1 떠날 때 인용구, 2 기합
const sifuVo = ['sifu_1', 'sifu_2', 'sifu_kiai'].map(n => { const a = new Audio(`assets/voice/${n}.mp3`); a.preload = 'auto'; return a; });
function sifuSay(i) { if (muted || (S && S.bot)) return; const a = sifuVo[i].cloneNode(); a.volume = 1; heard(a.play()); if (i < 2 && curBgm && !curBgm.paused) { const m = curBgm; m.volume = m.base * 0.3; clearTimeout(m.duck); m.duck = setTimeout(() => { m.volume = m.base; }, i ? 4000 : 6000); } }
function shout(lv) { if (muted || (S && S.bot)) return; const a = shouts[lv - 1].cloneNode(); a.volume = 1; heard(a.play()); }
let voices = 0; // 지금 울리고 있는 효과음 수
function sfx(n, gap = 0) {
  if (muted || (S && S.bot)) return;
  const [vol, g0, kind] = MIX[n], now = performance.now();
  if (now - (lastPlay[n] || 0) < (gap || g0)) return;
  if (kind & 2 && voices >= 5) return; // 화면이 붐빌수록 잔소리는 줄고 중요한 소리만 남는다
  lastPlay[n] = now;
  if (snd[n]) {
    const a = snd[n].cloneNode(); a.volume = vol; if (kind & 1) { a.preservesPitch = false; a.playbackRate = 0.9 + Math.random() * 0.25; }
    voices++; let open = true; const free = () => { if (open) { open = false; voices--; } }; a.addEventListener('ended', free); setTimeout(free, 2500);
    heard(a.play()); return;
  }
  if (!SYN[n]) return;
  try {
    actx = actx || new AudioContext();
    const [type, f0, f1, d, v] = SYN[n], o = actx.createOscillator(), ga = actx.createGain(), t = actx.currentTime;
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
    ga.gain.setValueAtTime(v, t); ga.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(ga).connect(actx.destination); o.start(t); o.stop(t + d);
  } catch (e) {}
}
addEventListener('click', e => { if (e.target.closest && e.target.closest('button')) sfx('click'); }, true); // 모든 단추가 눌리는 소리를 낸다
const bgm = {};
[['title', .4], ['battle', .26], ['boss', .3]].forEach(([k, v]) => { const a = new Audio(); a.preload = 'none'; a.src = `assets/bgm/bgm_${k}.mp3`; a.loop = true; a.volume = v; a.base = v; bgm[k] = a; }); // 곡은 처음 틀 때 내려받는다
function music(k) {
  const next = bgm[k];
  if (curBgm === next && !next.paused) return;
  Object.values(bgm).forEach(a => a && a !== next && a.pause());
  curBgm = next;
  if (next && !muted && !(S && S.bot)) heard(next.play());
}
function toggleMute() { muted = !muted; if (muted) try { speechSynthesis.cancel(); } catch (e) {} if (curBgm) muted ? curBgm.pause() : curBgm.play().catch(() => {}); const b = document.getElementById('pm'); if (b) b.textContent = '소리 ' + (muted ? '켜기' : '끄기'); const t = document.getElementById('snd'); if (t) t.textContent = muted ? '🔇 소리 꺼짐' : '🔊 소리 켜짐'; }
// ---------- 영어 음성 ----------
// 기기에 깔린 목소리 가운데 사람 말소리에 가까운 것을 고른다. 장난용 목소리(로봇, 속삭임, 노래 등)는 쓰지 않는다.
const VOICE_BAD = /albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|junior|organ|pipe|princess|ralph|superstar|trinoids|whisper|wobble|zarvox|fred|kathy|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|novelty|espeak/i;
const VOICE_GOOD = [/google us english/i, /samantha/i, /\b(ava|allison|evan|nicky|zoe)\b/i, /\b(aria|jenny|guy|michelle)\b/i, /\bzira\b/i, /google uk english female/i, /\b(daniel|karen|moira|tessa)\b/i, /\bdavid\b|\bmark\b/i];
let enVoice = null, voiceOK = false, listenOff = false; try { listenOff = localStorage.getItem('ws_nolisten') === '1'; } catch (e) {}
const setListenOff = v => { listenOff = v; try { v ? localStorage.setItem('ws_nolisten', '1') : localStorage.removeItem('ws_nolisten'); } catch (e) {} };
const badVoice = new Set(); // 말하기에 실패한 목소리는 다시 고르지 않는다 // voiceOK: 이 기기에서 말하기가 실제로 시작된 적이 있다 / listenOff: 플레이어가 "안 들려"를 눌렀다
const voiceScore = v => {
  const lang = (v.lang || '').replace('_', '-').toLowerCase(), i = VOICE_GOOD.findIndex(r => r.test(v.name));
  if (!lang.startsWith('en') || VOICE_BAD.test(v.name) || badVoice.has(v.name)) return -1;
  return (lang === 'en-us' ? 100 : lang === 'en-gb' ? 60 : 30) + (i >= 0 ? 40 - i * 4 : 0) + (/natural|enhanced|premium|neural/i.test(v.name) ? 60 : 0) + (v.localService ? 5 : 0);
};
const findVoice = () => { try { const vs = speechSynthesis.getVoices().map(v => [voiceScore(v), v]).filter(q => q[0] >= 0).sort((x, y) => y[0] - x[0]); enVoice = vs.length ? vs[0][1] : null; } catch (e) { enVoice = null; } };
try { findVoice(); speechSynthesis.addEventListener('voiceschanged', findVoice); } catch (e) {}
// 첫 터치에서 소리 없는 한 마디를 해 본다: iOS의 말하기 잠금이 풀리고, 말하기가 실제로 되는 기기인지도 알 수 있다
let probed = false;
const probeVoice = () => { if (probed) return; probed = true; try { const u = new SpeechSynthesisUtterance('a'); u.lang = 'en-US'; u.volume = 0; if (enVoice) u.voice = enVoice; u.onstart = u.onend = () => { voiceOK = true; }; speechSynthesis.speak(u); } catch (e) {} };
addEventListener('pointerdown', probeVoice); addEventListener('keydown', probeVoice);
let audioOK = false; // 효과음이나 음악이 실제로 재생된 적이 있다(브라우저가 소리를 막고 있지 않다)
const heard = p => { if (p && p.then) p.then(() => { audioOK = true; }, () => {}); };
// 듣기 문제를 내도 되는가: 소리를 껐거나, 목소리가 없거나, 소리가 재생된 적이 없거나, "안 들려"를 눌렀으면 내지 않는다
const canListen = () => !muted && !listenOff && !!enVoice && voiceOK && audioOK && !document.hidden;
// 말하기. 3초 안에 시작되지 않거나 오류가 나면 fail을 부른다. again을 주면 다 읽은 뒤 잠깐 쉬고 한 번 더 읽는다(again()이 참일 때만).
let speakSeq = 0;
function speak(text, fail, again) {
  if (muted) return fail && fail();
  const seq = ++speakSeq;
  try {
    const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 0.92; u.pitch = 1; u.volume = 1; if (enVoice) u.voice = enVoice;
    let started = false; const bad = () => { if (!started) { started = true; voiceOK = false; if (enVoice) { badVoice.add(enVoice.name); findVoice(); } fail && fail(); } };
    if (curBgm && !curBgm.paused) { const a = curBgm; a.volume = a.base * 0.3; clearTimeout(a.duck); a.duck = setTimeout(() => { a.volume = a.base; }, again ? 3200 : 1500); } // 읽는 동안 음악을 줄인다
    u.onstart = () => { started = true; voiceOK = true; };
    if (again) u.onend = () => setTimeout(() => { if (seq === speakSeq && again()) speak(text); }, 700);
    u.onerror = e => { if (seq === speakSeq && e.error !== 'interrupted' && e.error !== 'canceled') bad(); };
    speechSynthesis.cancel(); setTimeout(() => { if (seq !== speakSeq) return; try { speechSynthesis.speak(u); } catch (e) { bad(); } }, 50); // cancel 직후의 speak는 씹힐 수 있다
    setTimeout(() => { if (seq === speakSeq) bad(); }, 3000); // 그 사이 다른 말하기가 시작됐으면 이 말하기는 취소된 것이지 실패가 아니다
  } catch (e) { fail && fail(); }
}
// 소리만으로는 가릴 수 없거나 읽는 법이 둘인 단어: 듣기 문제로 내지 않는다
const NO_LISTEN = new Set('principal principle cell sell pray prey site sight cite soul sole affect effect peace piece sale sail meat meet weak week weight wait plain plane steal steel role roll scene seen desert dessert wound bow tear lead record refuse produce suspect live read wind close present object minute'.split(' '));

// ---------- 학습 기록 ----------
// 간격 반복(라이트너 상자): 맞히면 상자가 올라가 다음 복습까지의 간격이 길어지고, 틀리면 0번 상자로 돌아간다.
let stats = {};
try { stats = JSON.parse(localStorage.getItem('ws_stats2') || '{}'); } catch (e) {}
const BOX_GAP = [0, 20 * 36e5, 864e5, 3 * 864e5, 7 * 864e5, 21 * 864e5, 60 * 864e5, 150 * 864e5]; // 20시간, 1일, 3일, 7일, 21일, 60일, 150일 (첫 칸이 짧으면 같은 날 두 칸을 오른다)
function store(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
function record(en, ok, soft, strong) { // strong: 직접 떠올려 맞힌 것(글자 조립, 빠른 한→영). 처음 본 단어라도 이미 아는 단어로 친다 // soft: 되새김 정답은 승급 없음, 조립 실수는 한 칸만 내린다
  const s = stats[en] || (stats[en] = { c: 0, w: 0, b: 0, d: 0 }), now = Date.now();
  if (ok) { // 복습 때가 되기 전에 맞힌 것은 상자도, 다음 복습 날짜도 그대로 둔다
    s.rc = (s.rc ?? (s.lc > (s.lw || 0) ? 2 : 0)) + (soft ? 0 : 1); s.c++; s.lc = now;
    /* 처음 본 단어를 한 번 맞힌 것은 아직 아는 것으로 치지 않는다 */ if (!soft && strong && s.c + s.w === 1) { s.b = strong === 2 ? 2 : 1; s.d = now + BOX_GAP[2]; } // 보기에서 빨리 고른 것은 한 칸, 철자까지 쓴 것은 두 칸
    else if (!soft && s.c + s.w > 1 && (!s.b || now >= s.d)) { s.b = Math.min(7, (s.b || 0) + (s.b && now - s.d >= BOX_GAP[s.b] ? 2 : 1)); s.d = now + BOX_GAP[s.b]; } // 한참 묵혔다가도 맞힌 단어는 두 칸 오른다
  } else if (soft === true) { s.b = Math.max(0, (s.b || 0) - 1); s.d = now; } // 연타의 되묻기에서 놓친 것은 한 칸만 내리고 리벤지 명단에는 올리지 않는다
  else { s.w++; s.lw = now; s.b = soft === 'build' ? Math.max(0, (s.b || 0) - 1) : s.b >= 3 ? Math.max(1, s.b - 2) : 0; s.d = now; s.rc = 0; } // 오래 안 단어를 한 번 놓쳤다고 처음부터 다시 하지는 않는다
  if (!(S && S.bot)) store('ws_stats2', stats);
}
const box = en => (stats[en] && stats[en].b) || 0;
const isMastered = w => box(w.en) >= 3; // 하루 이상 간격을 두고도 맞힌 단어
const isDue = w => { const s = stats[w.en]; return s && s.b > 0 && s.d <= Date.now(); };
const REVISIT = 0.12; // 복습 때가 아직 안 된, 이미 맞힌 단어를 다시 내는 비율
// 리벤지 목록: 놓친 뒤로 아직 다시 맞히지 못한 단어. 두 번 맞히면 목록에서 빠진다(정복은 상자 기준으로 따로 센다).
const owed = s => s && s.w > 0 && (s.rc ?? (s.lc > (s.lw || 0) ? 2 : 0)) < 2 && s.b < 3; // 놓친 뒤 두 번 맞혀야 갚은 것
const wrongNote = () => TIERS.flatMap(t => t.words).filter(w => owed(stats[w.en])).sort((a, b) => stats[b.en].w - stats[a.en].w);
// 품사를 뜻의 어미로 추정한다. 보기를 같은 품사로 맞춰 어미만 보고 찍는 것을 막는다.
const NOUN_N = new Set('합의 회의 논의 정의 동의 주의 강의 항의 결의 호의 성의 의의 심의 토의 편의 문의 건의 고의 유의 창의 예의 함의 제한 권한 기한 무한 극한 원한 행운 불운 기운 어른 소문 마은'.split(' '));
const ADJ_X = new Set('엄청난 뛰어난 어린 긴 찬 먼 흰 젊은 낡은 늙은 아주 큰 올바른 게으른 다른 빠른 이른 바른 마른 푸른 둥근 가난한 거친 드문 외딴 타고난 눈부신'.split(' '));
const ADV_KO = /(그럼에도|적으로|히|없이|같이|많이|멀리|빨리|널리|달리|별로|주로|서로|스스로|따로|바로|실제로|대개|오직|아마도|이미|일찍|특히|점차|대신에|결코|아마|거의|매우|자주|항상|종종|마침내|갑자기|곧|때때로|그러나|따라서|대체로|오히려|비록|즉시|이제|아직|다시|함께|훨씬|전혀|꽤|단지|여전히|불구하고|에는|게도|어쩌면|어쨌든|보통|결국|약간|다소|대략|게다가|가끔|나중에|최근에|그동안에|겉보기에|어떻게든|앞으로|위층으로|해외로|심지어|정말로|그러므로|어디에나|어딘가에|한 번|두 번|앞서|떨어져|소리 내어|큰 소리로|점점 더|요즘에는|마찬가지로|않으면)$/;
function pos(ko, en = '') {
  const last = ko.split(' ').pop();
  if (NOUN_N.has(ko) || NOUN_N.has(last) || /(주의|양난|무게|가게|날개|번개|지우개|베개|안개|조개)$/.test(ko)) return 'n';
  if (/다$/.test(ko)) return 'v';
  const adj = ADJ_X.has(ko) || /(혼자|사실| 중)인$/.test(ko) || (/(적인|한|운|는|은|된|될|른|픈|싼|쓴|짠|큰|쁜|난|의|린|긴|든|빈|진|힌|찬|먼)$/.test(ko) && !/(재난|가난|피난|비난|고난|수난|사진|지진|추진|승진|촉진|행진|기린|교수진)$/.test(ko));
  if (ADV_KO.test(ko) || (/ly$/.test(en) && !/(poly|maly)$/.test(en) && !adj) || (/게$/.test(ko) && !adj)) return 'd';
  return adj ? 'a' : 'n';
}

// 판 사이에 남는 것: 골드, 영구 강화, 난이도별 최고 기록, 연속 접속, 칭호
const SAVE_V = 3; // 점수 체계가 바뀌면 올린다: 옛 최고 기록은 새 기준과 비교할 수 없어 비운다
// 백화점. 층마다 역할이 다르다: 1층은 기초 체력(값싼 사다리), 2층은 버티는 힘, 3층은 고르는 힘(센 수치가 아니라 선택권),
// 4층은 들고 시작할 장비(하나만 착용), 5층은 운과 벌이. 위층은 스테이지를 깨야 열린다.
// 값: A는 5단계 기본, B는 3단계 고급, 숫자 하나는 한 번만 사는 것. 많이 살수록 회원 등급이 올라 전 품목이 싸지고, 날마다 한 품목이 30% 할인된다.
const COST_A = [70, 120, 180, 300, 470], COST_B = [180, 360, 600];
const FLOORS = [
  { n: '1F 기초', need: 0 }, { n: '2F 생존', need: 0 }, { n: '3F 전술', need: 1 }, { n: '4F 장비', need: 2 }, { n: '5F 행운', need: 3 },
];
const SHOP = [
  { k: 'hp', f: 0, n: '❤️ 튼튼한 로브', d: '최대 체력 +10', c: COST_A },
  { k: 'atk', f: 0, n: '🔥 날카로운 주문', d: '공격력 +10%', c: COST_A },
  { k: 'xp', f: 0, n: '📖 폭풍 성장', d: '경험치 +8%', c: COST_A },
  { k: 'spd', f: 0, n: '👟 가벼운 신발', d: '이동 속도 +3%', c: COST_A },
  { k: 'mag', f: 0, n: '🧲 끌림 반지', d: '보석을 끄는 범위 +10%', c: COST_A },
  { k: 'pot', f: 1, n: '🧪 진한 물약', d: '물약 회복량 +8', c: COST_B },
  { k: 'inv', f: 1, n: '🫧 잔상', d: '맞은 뒤 무적이 조금 더 길다', c: COST_B },
  { k: 'shield', f: 1, n: '🛡️ 결계', d: '보스전마다 첫 피해를 막는다', c: [720] },
  { k: 'revive', f: 1, n: '🪶 불사조 깃털', d: '판마다 한 번, 쓰러지면 체력 25%로 일어선다', c: [1080] },
  { k: 'reroll', f: 2, n: '🎲 다시 뽑기', d: '강화 선택지를 판마다 한 번 더 바꿀 수 있다', c: [240, 480, 840] },
  { k: 'pick4', f: 2, n: '🃏 넷째 선택지', d: '강화를 고를 때 선택지가 4개', c: [960] },
  { k: 'think', f: 2, n: '⏳ 느긋한 모래시계', d: '고민 시간 +1초', c: [140, 290, 480] },
  { k: 'head', f: 2, n: '🎒 준비된 가방', d: '강화 하나를 들고 시작한다', c: [600] },
  { k: 'w_orbit', f: 3, n: '📚 회전하는 책', d: '들고 시작 · 탄을 막아 준다', c: [480], eq: 'orbit' },
  { k: 'w_frost', f: 3, n: '❄️ 서리 장판', d: '들고 시작 · 독을 얼린다', c: [480], eq: 'frost' },
  { k: 'w_drone', f: 3, n: '🚀 로켓 드론', d: '들고 시작 · 갑옷을 깬다', c: [480], eq: 'drone' },
  { k: 'w_boom', f: 3, n: '🪃 부메랑', d: '들고 시작 · 탄을 벤다', c: [480], eq: 'boom' },
  { k: 'gold', f: 4, n: '💰 두둑한 주머니', d: '버는 골드 +8%', c: COST_A.map(x => Math.round(x * 1.5)) },
  { k: 'luck', f: 4, n: '🍀 네잎클로버', d: '아이템이 15% 더 자주 떨어진다', c: COST_B },
  { k: 'charge', f: 4, n: '⚡ 주문 축전지', d: '필살 게이지가 8% 빨리 찬다', c: COST_B },
];
let meta = { v: SAVE_V, gold: 0, up: { hp: 0, atk: 0, xp: 0 }, eq: '', spent: 0, best: {}, hi: {}, hg: {}, ach: {}, day: '', streak: 0, kings: {}, st: {} };
// 등급: 점수로 정하되, S는 끝까지 살아남아야 받는다
const GRADES = [[48000, 'S', '#ffd75e'], [34000, 'A', '#ff7b8a'], [19000, 'B', '#5ee0ff'], [8500, 'C', '#8ef0a0'], [0, 'D', '#cfd8ff']];
const COURSE_MULT = [1, 1.3, 1.6]; // 어려운 난이도일수록 단어 점수가 크다
const GRADE_MULT = [1, 1.75, 2.4]; // 어려운 단어는 기본 점수도 높아서, 등급 기준은 그보다 더 올린다
const gradeCut = (q, ci) => Math.round(q[0] * (GRADE_MULT[ci] || 1) / 100) * 100;
const gradeOf = (sc, win, ci) => GRADES.find(q => sc >= gradeCut(q, ci) && (win || q[1] !== 'S'));
const num = n => n.toLocaleString('en-US');
const PACK_WAIT = 3.5, needAt = l => { const q = Math.min(l, 15); return Math.round(6 + l * 6 + q * q * 0.45); }; // 레벨별 필요 경험치, 그리고 레벨업을 묶기 전에 기다리는 시간
const BOUNTY = 10, BOUNTY_MAX = 6, GOLDEN = 25; // 현상금(하루 여섯 건까지)과 황금 단어의 골드
const bountyLeft = () => BOUNTY_MAX - (meta.bd && meta.bd.day === dayStr(0) ? meta.bd.n || 0 : 0);
const dayStr = off => { const d = new Date(Date.now() + off * 864e5); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const streakNow = () => meta.day === dayStr(0) || meta.day === dayStr(-1) ? meta.streak || 0 : 0; // 하루를 건너뛰면 끊긴다
// 저장된 값은 믿지 않는다: 깨졌거나 옛 버전이면 항목별로 기본값을 쓴다
(() => {
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, n = (v, lo, hi) => clamp(Math.floor(+v) || 0, lo, hi);
  let m = {}; try { m = obj(JSON.parse(localStorage.getItem('ws_meta') || '{}')); } catch (e) {}
  const up = obj(m.up);
  const cur = m.v === SAVE_V;
  meta = { v: SAVE_V, gold: n(m.gold, 0, 1e6), up: Object.fromEntries(SHOP.map(it => [it.k, n(up[it.k], 0, it.c.length)])), eq: typeof m.eq === 'string' ? m.eq : '', spent: n(m.spent, 0, 1e7), best: cur ? obj(m.best) : {}, hi: cur ? obj(m.hi) : {}, hg: cur ? obj(m.hg) : {}, ach: obj(m.ach), day: typeof m.day === 'string' ? m.day : '', streak: n(m.streak, 0, 1e4), kings: obj(m.kings), st: obj(m.st), bd: obj(m.bd) };
  for (const k in meta.hi) meta.hi[k] = n(meta.hi[k], 0, 1e6);
  if (!meta.spent) meta.spent = SHOP.reduce((t, it) => t + it.c.slice(0, meta.up[it.k]).reduce((x, y) => x + y, 0), 0); // 백화점이 생기기 전에 산 것도 회원 실적으로 친다
  for (const k in meta.best) if (typeof meta.best[k] === 'string' && meta.best[k].startsWith('클리어') && !meta.st[k]) meta.st[k] = 1; // 스테이지가 생기기 전에 깬 기록은 1스테이지를 깬 것으로 친다
  for (const k in meta.st) meta.st[k] = n(meta.st[k], 0, 5);
  for (const k in meta.hg) if (!GRADES.some(q => q[1] === meta.hg[k])) delete meta.hg[k];
  if (!stats || typeof stats !== 'object' || Array.isArray(stats)) stats = {};
  for (const k in stats) { const s = stats[k]; if (!s || typeof s !== 'object') delete stats[k]; else { s.c = n(s.c, 0, 1e6); s.w = n(s.w, 0, 1e6); s.b = n(s.b, 0, 7); s.d = +s.d || 0; } }
})();
// 칭호: 한 번 따면 남는다. 가장 높은 칭호가 자랑 카드에 찍힌다.
const ACH = [
  { id: 'first', n: '도서관 신입', d: '1분 넘게 버티기', ok: (S, win) => S.time >= 60 },
  { id: 'combo', n: '콤보 장인', d: '15콤보 달성', ok: S => S.bestCombo >= 15 },
  { id: 'meteor', n: '메테오 술사', d: '한 판에 메테오 3번', ok: S => (S.meteors || 0) >= 3 },
  { id: 'evo', n: '진화의 목격자', d: '진화 강화 얻기', ok: S => S.p.storm || S.p.rain || S.p.lance },
  { id: 'revenge', n: '리벤지의 화신', d: '리벤지 매치 클리어', ok: (S, win) => win && S.only && !S.day },
  { id: 'w50', n: '책벌레', d: '단어 50개 정복', ok: () => masteredN() >= 50 },
  { id: 'easy', n: 'EASY 생존자', d: 'EASY 클리어', ok: (S, win) => win && !S.only && S.ci === 0 },
  { id: 'streak', n: '단골 마법사', d: '7일 연속 접속', ok: () => meta.streak >= 7 },
  { id: 'normal', n: 'NORMAL 정복자', d: 'NORMAL 클리어', ok: (S, win) => win && !S.only && S.ci === 1 },
  { id: 'w150', n: '서고지기', d: '단어 150개 정복', ok: () => masteredN() >= 150 },
  { id: 'evo3', n: '완전체', d: '한 판에 진화 3종', ok: S => S.p.storm && S.p.rain && S.p.lance },
  { id: 'perfect', n: '퍼펙트 클리어', d: '명중 90% 이상으로 클리어', ok: (S, win) => win && !S.only && S.right / Math.max(1, S.right + S.wrong) >= 0.9 },
  { id: 'sifu', n: '청출어람', d: '사부님을 쓰러뜨리다', ok: S => S.sifuWin },
  { id: 'w400', n: '대사서', d: '단어 400개 정복', ok: () => masteredN() >= 400 },
  { id: 'hard', n: 'HARD 지배자', d: 'HARD 클리어', ok: (S, win) => win && !S.only && S.ci === 2 },
  { id: 'w1000', n: '천 단어의 현자', d: '단어 1,000개 정복', ok: () => masteredN() >= 1000 },
  { id: 'wall', n: '도서관의 주인', d: '모든 단어 정복', ok: () => masteredN() >= TIERS.reduce((a, t) => a + t.words.length, 0) },
];
const masteredN = () => TIERS.reduce((a, t) => a + t.words.filter(isMastered).length, 0);
const topAch = () => { const a = ACH.filter(x => meta.ach[x.id]); return a.length ? a[a.length - 1].n : ''; };
const RANKS = [[7000, 'VIP', 0.15], [3000, 'GOLD', 0.10], [1000, 'SILVER', 0.05], [0, 'BRONZE', 0]];
const shopRank = () => RANKS.find(r => (meta.spent || 0) >= r[0]);
const cleared = () => Math.max(0, ...Object.values(meta.st).map(Number).filter(x => x > 0));
const saleK = () => { const t = dayStr(0); let h = 0; for (const ch of t) h = (h * 31 + ch.charCodeAt(0)) % 9973; for (let i = 0; i < SHOP.length; i++) { const it = SHOP[(h + i) % SHOP.length]; if ((meta.up[it.k] || 0) < it.c.length) return it.k; } return ''; }; // 다 산 품목은 건너뛴다
const shopPrice = it => { const lv = meta.up[it.k] || 0; if (lv >= it.c.length) return 0; return Math.max(10, Math.round(it.c[lv] * (1 - shopRank()[2]) * (saleK() === it.k ? 0.7 : 1) / 5) * 5); };
const canBuyAny = () => SHOP.some(it => FLOORS[it.f].need <= cleared() && (meta.up[it.k] || 0) < it.c.length && meta.gold >= shopPrice(it));

// ---------- 입력 ----------
const keys = {};
let onKey = null; // 퀴즈/메뉴가 떠 있을 때의 키 처리기
const wake = () => { if (curBgm && curBgm.paused && !muted) curBgm.play().catch(() => {}); };
addEventListener('keydown', e => {
  const k = e.key;
  keys[k.toLowerCase()] = true; wake();
  if (k.toLowerCase() === 'm' && !ui.querySelector('.tiles')) toggleMute(); // 글자 조립 중의 m은 답이다
  if (onKey) onKey(k);
  else if (S && !S.over) {
    if (k === ' ') castSpell();
    if (k === 'Escape' || k.toLowerCase() === 'p') togglePause();
  }
  if (k.startsWith('Arrow') || k === ' ') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
// 게임패드: 판에서는 스틱·십자키로 움직이고 A로 주문, 메뉴에서는 노란 테두리를 옮겨 A로 고른다
const pad = { dx: 0, dy: 0, on: false, prev: [], dir: -1, next: 0, root: null, key: '', hold: 0, at: null };
const padCenter = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.height]; };
const padTargets = () => [...ui.querySelectorAll('button')].filter(b => !b.disabled && b.offsetParent);
function padFocus(el) {
  const old = ui.querySelector('.gp'); if (old && old !== el) old.classList.remove('gp');
  if (!el) return;
  el.classList.add('gp'); el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' }); pad.at = padCenter(el);
}
function padNear() { const all = padTargets(); if (!pad.at) return all[0]; let best = null, bd = 1e9; for (const b of all) { const c = padCenter(b), d = Math.hypot(c[0] - pad.at[0], c[1] - pad.at[1]); if (d < bd) { bd = d; best = b; } } return best; }
function padStep(dir) { // 0 오른쪽, 1 아래, 2 왼쪽, 3 위: 그 방향에서 가장 가까운 버튼으로
  const all = padTargets(), cur = ui.querySelector('.gp'); if (!all.length) return;
  if (!cur || !all.includes(cur)) return padFocus(padNear());
  const c = padCenter(cur), hz = dir % 2 === 0, sg = dir < 2 ? 1 : -1; let best = null, bs = 1e9;
  for (const b of all) {
    if (b === cur) continue;
    const q = padCenter(b), main = ((hz ? q[0] - c[0] : q[1] - c[1])) * sg, side = Math.abs(hz ? q[1] - c[1] : q[0] - c[0]);
    if (main < 6 || (hz && side > Math.max(c[2], q[2]) * 0.6)) continue; /* 좌우는 같은 줄 안에서만 */
    const sc = main + side * 2.5; if (sc < bs) { bs = sc; best = b; }
  }
  if (best) padFocus(best);
}
addEventListener('pointerdown', () => { if (pad.on) { pad.on = false; padFocus(null); } }); // 손으로 누르면 테두리를 거둔다
function padPoll(now) {
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(x => x && x.connected) : null;
  if (!gp) { pad.dx = pad.dy = 0; return; }
  const dn = i => !!(gp.buttons[i] && gp.buttons[i].pressed), hit = i => dn(i) && !pad.prev[i];
  let x = gp.axes[0] || 0, y = gp.axes[1] || 0; if (Math.hypot(x, y) < 0.28) x = y = 0;
  x += (dn(15) ? 1 : 0) - (dn(14) ? 1 : 0); y += (dn(13) ? 1 : 0) - (dn(12) ? 1 : 0);
  if (x || y || gp.buttons.some(b => b.pressed)) { pad.on = true; wake(); }
  if (!ui.childElementCount) { // 판 진행 중
    pad.dx = x; pad.dy = y; pad.dir = -1; pad.root = null;
    if (S && !S.over) { if (hit(0) || hit(2) || hit(5) || hit(7)) castSpell(); if (hit(9)) togglePause(); }
  } else if (pad.on) { // 메뉴·퀴즈
    pad.dx = pad.dy = 0;
    const root = ui.firstElementChild, cur = ui.querySelector('.gp'), fresh = root !== pad.root;
    if (fresh) { // 새 화면: 같은 종류면 있던 자리 근처, 아니면 첫 버튼. 연타로 넘어온 A는 잠깐 받지 않는다
      const h = root.querySelector('h1,h2,h3'), key = root.className + '|' + (h ? h.textContent : '');
      pad.root = root; pad.hold = now + 350; padFocus(key === pad.key ? padNear() : ui.querySelector('#play') || padTargets()[0]); pad.key = key;
    } else if (!cur || cur.disabled || !cur.offsetParent) padFocus(padNear());
    const dir = Math.abs(x) > 0.55 || Math.abs(y) > 0.55 ? (Math.abs(x) > Math.abs(y) ? (x > 0 ? 0 : 2) : (y > 0 ? 1 : 3)) : -1;
    if (fresh) pad.dir = dir; /* 화면이 막 바뀐 순간의 입력은 테두리를 보여 주기만 한다 */
    else if (dir !== pad.dir) { pad.dir = dir; pad.next = now + 380; if (dir >= 0) padStep(dir); }
    else if (dir >= 0 && now > pad.next) { pad.next = now + 130; padStep(dir); }
    if (hit(0) && now > pad.hold) { const c = ui.querySelector('.gp'); if (c && !c.disabled) c.click(); }
    if (hit(1) && onKey) onKey('Escape');
    if (hit(3) && onKey && !ui.querySelector('.tiles')) onKey('r'); /* Y: 다시 듣기·다시 뽑기 */
    if (hit(4) && onKey) onKey('ArrowLeft');
    if (hit(5) && onKey) onKey('ArrowRight');
    if (hit(9)) { if (S && S.userPause) togglePause(); else if (onKey) onKey('Enter'); }
    const sy = gp.axes[3] || 0; // 오른쪽 스틱: 긴 목록 넘기기
    if (Math.abs(sy) > 0.3) { const sc = [...ui.querySelectorAll('*')].find(e => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)); if (sc) sc.scrollTop += sy * 14; }
  }
  pad.prev = gp.buttons.map(b => b.pressed);
}
addEventListener('pointerdown', wake);
addEventListener('contextmenu', e => e.preventDefault());
// 터치/마우스: 누른 곳이 조이스틱 중심이 되고, 끌면 그 방향으로 움직인다.
const touch = { id: null, ox: 0, oy: 0, dx: 0, dy: 0, cx: 0, cy: 0 };
const reanchor = () => { touch.ox = touch.cx; touch.oy = touch.cy; touch.dx = touch.dy = 0; }; // 지금 손가락 위치를 새 중심으로
const toLocal = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
const spellBtn = () => ({ x: W - 70, y: H - 92, r: 52 });
cv.addEventListener('pointerdown', e => {
  if (!S || S.over) return;
  const [x, y] = toLocal(e), b = spellBtn();
  if (S.userPause && x > W - 76 && y < 76) return togglePause();
  if (S.paused) return;
  if (Math.hypot(x - b.x, y - b.y) < b.r + 10 && S.charge >= S.chargeNeed) return castSpell(); // 덜 찼을 때는 그 자리에서도 이동 · 조종 중인 다른 손가락으로도 눌린다
  if (x > W - 76 && y < 76) return togglePause();
  // 새로 닿은 손가락이 언제나 조종을 넘겨받는다: 앞 손가락의 '뗌'을 놓쳤어도 한 방향으로 굳지 않는다
  touch.id = e.pointerId; touch.cx = x; touch.cy = y; reanchor();
  try { cv.setPointerCapture(e.pointerId); } catch (err) {}
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId !== touch.id) return;
  const [x, y] = toLocal(e); touch.cx = x; touch.cy = y; touch.dx = x - touch.ox; touch.dy = y - touch.oy;
  const l = Math.hypot(touch.dx, touch.dy);
  if (l > 60) { touch.ox += touch.dx / l * (l - 60); touch.oy += touch.dy / l * (l - 60); touch.dx *= 60 / l; touch.dy *= 60 / l; } // 중심이 손가락을 따라온다
});
const endTouch = e => { if (e.pointerId === touch.id) touch.id = null; };
const dropTouch = () => { touch.id = null; touch.dx = touch.dy = 0; };
// 캔버스가 '뗌'을 못 받는 경우(시스템 제스처, 알림창, 패널이 덮임, 캡처 풀림)의 안전망
addEventListener('pointerup', endTouch); addEventListener('pointercancel', endTouch); cv.addEventListener('lostpointercapture', endTouch);
const noFingers = e => { if (!e.touches.length) dropTouch(); };
addEventListener('touchend', noFingers, { passive: true }); addEventListener('touchcancel', noFingers, { passive: true });
addEventListener('blur', dropTouch);
document.addEventListener('visibilitychange', () => { setAway(); if (document.hidden && S && !S.over && !S.paused && !S.bot) togglePause(); }); // 다른 앱으로 넘어가면 멈춘다
cv.addEventListener('pointerup', endTouch); cv.addEventListener('pointercancel', endTouch);

// ---------- 판 진행표 ----------
const ENEMIES = {
  slime: { k: 'slime', r: 15, hp: 2, speed: 80, dmg: 8, size: 50, c: '#ff3fd0' },
  bat: { k: 'bat', r: 13, hp: 2, speed: 138, dmg: 9, size: 58, c: '#8a4fd8' },
  imp: { k: 'imp', r: 14, hp: 5, speed: 72, dmg: 5, size: 54, c: '#ff8a1e', ranged: true },   // 거리를 두고 잉크를 쏜다
  golem: { k: 'golem', r: 24, hp: 20, speed: 52, dmg: 17, size: 84, c: '#b0603a' },
};
// 스폰 줄: from~to 초 동안 분당 a마리에서 b마리로 늘어난다. n은 한 번에 나오는 무리 크기.
const SPAWN = [
  { k: 'slime', from: 0, to: 360, a: 140, b: 440, n: 1 },
  { k: 'bat', from: 36, to: 360, a: 42, b: 165, n: 5 },
  { k: 'imp', from: 120, to: 360, a: 8, b: 26, n: 1 },
  { k: 'golem', from: 180, to: 360, a: 6, b: 22, n: 1 },
];
const RINGS = [150, 255, 292];  // 포위 링이 나오는 시각(보스 사이 늘어지는 구간)
// 보스: 3초 예고 → 잡몹 정리 → 결계 안에서 싸움. 자리(1·2·최종)마다 둘 중 하나가 나오고, 마지막 보스를 잡으면 승리.
const BOSSES = [
  [{ at: 102, k: 'bull', name: '잉크 황소', r: 40, hp: 210, speed: 64, dmg: 15, size: 170, c: '#ff9a3c', tip: '돌진 선이 보이면 옆으로 피해' },
   { at: 102, k: 'worm', name: '책벌레 여왕', r: 40, hp: 230, speed: 50, dmg: 15, size: 170, c: '#b6f03c', tip: '두 줄로 터지는 원 · 사이 길은 안전' }],
  [{ at: 210, k: 'owl', name: '부엉이 사서', r: 38, hp: 720, speed: 80, dmg: 21, size: 160, c: '#3fe08a', tip: '탄막 사이 빈틈으로 빠져나가' },
   { at: 210, k: 'knight', name: '깃펜 기사', r: 38, hp: 760, speed: 84, dmg: 21, size: 170, c: '#6fd8ff', tip: '돌진이 두 번 온다 · 부채꼴 탄은 사이로' }],
  [{ at: 318, k: 'boss', name: '저주받은 마도서', r: 46, hp: 2200, speed: 58, dmg: 27, size: 170, c: '#c04cff', tip: '바닥의 붉은 원에서 벗어나', final: true },
   { at: 318, k: 'dragon', name: '먹물 용', r: 44, hp: 2200, speed: 56, dmg: 27, size: 180, c: '#ff4fd8', tip: '소용돌이는 돌며 피해 · 원이 둘러싸면 가운데로', final: true }],
];
// 첫 판은 늘 같은 셋으로 시작하고, 그 뒤로는 자리마다 무작위
const hasPlayed = () => Object.keys(meta.hi).length > 0 || Object.keys(meta.ach).length > 0 || meta.streak > 0 || meta.gold > 0;
// 손님: 「AMIGOS PARAÍSO」의 엘 드라곤 사부. 가끔 찾아와 60초 동안 한 수 겨루고 떠난다. 쓰러뜨리면 쌍절곤을 준다.
const SIFU = { at: 1, k: 'sifu', name: '🐉 엘 드라곤 사부', r: 26, hp: 520, speed: 120, dmg: 16, size: 118, c: '#ffd400', guest: true };
const SIFU_SEC = 45, SIFU_Q = ['Knowing is not enough; we must apply.', '아는 것만으로는 부족하다, 써먹어야 한다.', 'Willing is not enough; we must do.', '뜻만으로는 부족하다, 해내야 한다.'];
const pickBosses = () => BOSSES.map(pair => pair[hasPlayed() ? Math.floor(Math.random() * pair.length) : 0]);
// 강화가 모두 5단계에 이르면 고를 것이 없으므로, 그때를 위한 덤 보상
const SPARE = [
  { n: '❤️ 체력 회복', d: '체력을 40 회복한다', k: 'hp', c: '#ff7b8a', spare: true, f: p => p.hp = Math.min(p.maxHp, p.hp + 40) },
  { n: '⭐ 점수 +500', d: '바로 점수에 더한다', c: '#ffd75e', spare: true, f: () => S.score += 500 },
  { n: '⚡ 필살 충전', d: '필살 게이지를 가득 채운다', c: '#ffe45e', spare: true, f: () => S.charge = S.chargeNeed },
];
const MAX_UP = 5; // 모든 강화는 5단계까지
const UPGRADES = [
  { n: '🔥 공격력 +1', d: '마법탄과 책이 더 아프다', k: 'dmg', fn: '🔥 지옥불 마법탄', c: '#ff7b5e', f: p => p.dmg += 1, fin: p => p.dmg += 2, fd: '공격력이 추가로 +2' },
  { n: '⚡ 연사 속도 +25%', d: '마법탄을 더 자주 쏜다', k: 'rate', fn: '⚡ 기관총 지팡이', c: '#ffe45e', f: p => p.rate *= 0.8, fin: p => p.rate *= 0.8, fd: '연사가 한 단계 더 빨라진다' },
  { n: '✨ 발사 수 +1', d: '마법탄이 부채꼴로 나간다', k: 'shots', fn: '✨ 별빛 산탄', c: '#a8f0ff', f: p => p.shots++, fin: p => p.shots += 2, fd: '마법탄이 2발 더 나간다' },
  { n: '📚 회전하는 책 +1', d: '주위를 돌며 적을 때리고 탄을 막는다', k: 'orbit', fn: '📚 백과사전 방패', c: '#c9a0ff', f: p => p.orbit++, fin: p => { p.orbit++; p.orbitX = 1.6; }, fd: '책이 하나 더 늘고 1.6배로 아프다' },
  { n: '💥 폭발탄', d: '마법탄이 터져 주변 적도 맞는다', k: 'aoe', fn: '💥 대폭발탄', c: '#ff9a3c', f: p => p.aoe += 1, fin: p => { p.aoe += 2; p.aoeX = 1; }, fd: '폭발 범위 대폭↑ · 폭발도 풀 데미지' },
  { n: '🎯 관통 +1', d: '마법탄이 적을 뚫고 지나간다', k: 'pierce', fn: '🎯 저격 마탄', c: '#7fd0ff', f: p => p.pierce++, fin: p => p.pierce += 4, ok: p => !p.lance, fd: '관통 +4 · 한 줄로 서면 몰살' },
  { n: '👟 이동 속도 +12%', d: '더 빨리 피한다', k: 'speed', fn: '👟 잔상 질주', c: '#8ef0a0', f: p => p.speed *= 1.12, fin: p => { p.speed *= 1.1; p.dodge = 0.12; }, fd: '더 빨라지고 12% 확률로 피해를 흘린다' },
  { n: '❤️ 최대 체력 +20', d: '체력도 20 회복', k: 'hp', fn: '❤️ 불굴의 심장', c: '#ff7b8a', f: p => { p.maxHp += 20; p.hp = Math.min(p.maxHp, p.hp + 20); }, fin: p => { p.maxHp += 40; p.hp = p.maxHp; p.regen = 1; }, fd: '체력 +40, 전부 회복, 서서히 재생' },
  { n: '🧲 자석 범위 +40%', d: '멀리 있는 보석도 끌려온다', k: 'magnet', fn: '🧲 블랙홀', c: '#5ee0ff', f: p => p.magnet *= 1.4, fin: p => p.magnet = 3000, fd: '화면의 보석이 전부 끌려온다' },
  // 새 무기: 처음 고르면 생기고, 고를 때마다 강해진다
  { n: '❄️ 서리 장판', d: '발밑의 얼음이 적을 늦추고 독도 얼린다', k: 'frost', fn: '❄️ 절대영도', c: '#a8f0ff', f: p => p.frost++, fin: p => p.frostX = 1, fd: '훨씬 넓어지고 적이 거의 멈춘다' },
  { n: '🚀 로켓 드론', d: '곁을 떠다니며 유도 로켓을 쏜다', k: 'drone', fn: '🚀 폭격 편대', c: '#ffb84a', f: p => p.drone++, fin: p => p.droneX = 1, fd: '드론 세 대가 편대를 이뤄 화면을 가로지르며 융단폭격한다' },
  { n: '🪃 부메랑', d: '날아갔다 돌아오며 두 번 벤다', k: 'boom', fn: '🪃 삼단 부메랑', c: '#7f9bff', f: p => p.boom++, fin: p => p.boomX = 1, fd: '부메랑이 2개 더, 더 멀리 날아간다' },
  // 진화: 두 강화를 충분히 올리면 열린다
  { n: '🌪️ 진화: 책 폭풍', d: '책이 커지고 넓게 돌며 2배로 아프다', evo: true, f: p => p.storm = 1, ok: p => p.orbit >= 2 && p.dmg >= 4 && !p.storm },
  { n: '☄️ 진화: 유성우', d: '하늘에서 유성이 계속 떨어진다', evo: true, f: p => p.rain = 1, ok: p => p.aoe >= 1 && p.shots >= 3 && !p.rain },
  { n: '⚡ 진화: 번개 창', d: '마법탄 거대화 · 1.5배 · 전부 관통', evo: true, f: p => { p.lance = 1; p.pierce = 99; }, ok: p => p.pierce >= 1 && p.rate < 0.32 && !p.lance },
];

// 스테이지: 적 구성이 서로 다른 다섯 무대. rate는 종류별 등장 배수, floor는 잔챙이 떼, hp·dmg·size는 잡몹 배수,
// elite는 정예 확률, poison은 죽을 때 독 웅덩이를 남길 확률, gem은 보석 가치 배수, impFrom은 원거리 적이 나오기 시작하는 시각.
const STAGES = [
  { name: '잊힌 도서관', tag: '몸풀기 · 잡몹 러시', bg: 'ground', rate: {}, floor: 1, hp: 1, dmg: 1, size: 1, elite: 0.07, poison: 0, gem: 1, spd: 1, boss: 1 },
  { name: '잉크 궁수의 탑', tag: '멀리서 쏘는 적 · 책과 부메랑이 탄을 막는다', bg: 'ground2', rate: { slime: 0.4, bat: 0.4, imp: 4.5 }, impFrom: 25, floor: 0.4, hp: 1, dmg: 0.7, size: 1, elite: 0.07, poison: 0, gem: 1.3, spd: 1.03, boss: 1.1, dim: 0.22, oc: '#2a1600', skin: 's2_', mc: '#ffb84a', bossNames: ['궁수 대장', '쇠뇌 골렘', '잉크 궁수왕'] },
  { name: '독 늪 서고', tag: '죽으면 독을 남기는 적 · 서리가 독을 얼린다', bg: 'ground3', rate: {}, floor: 1, hp: 1.05, dmg: 1, size: 1, elite: 0.07, poison: 0.3, gem: 1.15, spd: 1.05, boss: 1.15, dim: 0.1, oc: '#e9b8ff', skin: 's3_', mc: '#7bd84a', bossNames: ['늪 두꺼비 대왕', '독버섯 마녀', '늪의 괴수'] },
  { name: '정예의 전당', tag: '적은 수, 강한 적 · 폭발이 갑옷을 깬다', bg: 'ground4', rate: { slime: 0.3, bat: 0.3, imp: 0.5, golem: 0.6 }, floor: 0.35, hp: 2.76, dmg: 1.27, size: 1.25, elite: 0.16, poison: 0, gem: 3, spd: 1.23, boss: 1.3, bossUp: [1.1, 1.15, 1.1], armor: true, dim: 0.08, oc: '#ffffff', skin: 's4_', mc: '#ff4a5c', bossNames: ['흑철 대장군', '쌍검 처형자', '핏빛 왕'] },
  { name: '별의 서고', tag: '전부 다 나온다 · 보석을 모으면 별똥별', bg: 'ground5', rate: { imp: 2, golem: 1 }, impFrom: 75, floor: 1, hp: 1.5, dmg: 1.2, size: 1, elite: 0.15, poison: 0.12, gem: 1.1, spd: 1.28, boss: 1.42, bossUp: [1.1, 1.15, 1.1], star: true, dim: 0.15, oc: '#8ff4ff', skin: 's5_', mc: '#b98aff', bossNames: ['별자리 거인', '혜성 마법사', '천구의 용'] },
];
function newGame(ci, only, day, stage = 0) { // only: 이 단어들만 낸다(리벤지 매치). day: 그 단어들이 Day 묶음이면 그 번호(1부터)
  S = {
    course: only ? { name: day ? `DAY ${day}` : '리벤지 매치' } : COURSES[ci], ci, only, day, stage, st: STAGES[stage], pools: [], sifuAt: only ? 0 : /[?&]sifu\b/.test(location.search) ? 20 : Math.random() < 0.15 ? 140 : 0, paused: false, over: false, time: 0, kills: 0,
    level: 1, xp: 0, need: 6, lvCd: 0, fireT: 0, combo: 0, bestCombo: 0, shake: 0, stop: 0, fever: 0, novaT: 0,
    right: 0, wrong: 0, tierStat: TIERS.map(() => ({ r: 0, w: 0 })), missed: [], review: [], recall: [], found: [], metNew: new Set(), bg: 0, asked: new Set(), qn: 0, recent: [],
    charge: 0, chargeNeed: 30 * (1 - meta.up.charge * 0.08), rerolls: meta.up.reroll, revive: meta.up.revive, newMastered: 0, chestsOpened: 0, ups: {}, revLog: [], bossKills: 0, score: 0, bossLog: [], missedAll: [],
    spawnAcc: SPAWN.map(() => 0), rings: RINGS.slice(), bosses: day ? [] : pickBosses().map((b, i) => STAGES[stage].skin ? { ...b, skin: STAGES[stage].skin + 'b' + (i + 1), name: STAGES[stage].bossNames[i] } : b), finalK: 'boss', warn: null, boss: null, arena: null,
    p: { x: 0, y: 0, r: 14, hp: 100 + meta.up.hp * 10, maxHp: 100 + meta.up.hp * 10, speed: 195 * (1 + meta.up.spd * 0.03), dmg: 2 * (1 + meta.up.atk * 0.1), rate: 0.42, shots: 1, pierce: 0, magnet: 125 * (1 + meta.up.mag * 0.1), inv: 0, orbit: 0, aoe: 0, frost: 0, drone: 0, boom: 0, nun: 0, face: 1, walk: 0 },
    enemies: [], bullets: [], rockets: [], booms: [], eb: [], zones: [], gems: [], chests: [], lockT: 50, items: [], itemT: 12, freeze: 0, texts: [], fx: [],
  };
  // 상점에서 산 것: 착용한 장비와 준비된 가방
  { const w = meta.eq && meta.up['w_' + meta.eq] ? UPGRADES.find(u => u.k === meta.eq) : null; if (w) applyUp(w); if (meta.up.head) applyUp(rnd(upgradeChoices(9).filter(u => !u.evo && !u.spare && u !== w))); }
  if (!only) S.texts.push({ hud: true, pop: true, y: H * 0.3 - 40, t: 2.6, t0: 2.6, s: 'STAGE ' + (stage + 1), c: '#ffd75e', big: true }, ...[STAGES[stage].name, ...STAGES[stage].tag.split(' · ')].map((x, i) => ({ hud: true, still: true, y: H * 0.3 + i * 30, t: 3.2, s: x, c: i ? '#cfd8ff' : '#fff' })));
  panel(''); onKey = null; touch.id = null; music('battle');
  // 이 스테이지에서 쓸 외곽선·번쩍임 그림을 미리 만들어 둔다(전투 중 처음 등장할 때 끊기지 않게)
  for (const k of ['slime', 'bat', 'imp', 'golem', 'bull', 'owl', 'worm', 'knight']) { const sk = IMG[(S.st.skin || '') + k] ? (S.st.skin || '') + k : k; for (const f of [sk, sk + '_w']) { if (!IMG[f]) continue; for (const c of [S.st.oc || '#cfe0ff', '#ffd75e', '#ff9a3c']) flipped(outlined(f, c)); flipped(tinted(f, '#ffffff')); } }
}

// ---------- 출제 ----------
function pickWord(noRev) {
  S.qn++;
  // 틀린 단어는 네 문제 뒤에 다시 나온다. 단, 최근 네 문제 중 둘이 리벤지였으면 한 번 쉰다(복습만 하다 판이 끝나지 않게).
  const again = noRev ? S.review.find(r => r.due <= S.qn) : S.revLog.slice(-4).filter(Boolean).length >= 2 ? null : S.review.find(r => r.due <= S.qn);
  S.revenge = !!again && !noRev; if (!noRev) S.revLog.push(S.revenge); S.flip = null; S.soft = false;
  if (again) { S.review.splice(S.review.indexOf(again), 1); return again.w; }
  if (noRev) { // 연타는 이번 판에 갓 맞힌 단어를 반대 방향으로 한 번 더 떠올리게 한다(승급은 없다). 처음 보는 단어를 찍는 일도 그만큼 줄어든다.
    const r = S.recall.find(r => r.qn <= S.qn - 4 && r.w !== S.lastW);
    if (r && !S.rushRec && Math.random() < 0.7) { S.rushRec = 1; S.recall.splice(S.recall.indexOf(r), 1); S.flip = r.mode === 'toEn' ? 'toKo' : 'toEn'; S.soft = true; return r.w; }
  }
  if (S.day) { // Day 판: 아직 안 나온 단어부터 낸다. 다 나온 뒤에는 아래 규칙(약한 단어부터)으로 돈다.
    const fresh = S.only.filter(w => !S.asked.has(w.en) && w !== S.lastW);
    if (fresh.length) return fresh[Math.floor(Math.random() * fresh.length)];
  }
  if (S.only) { // 오답 복습 판: 오답 노트의 단어만 낸다
    const c = S.only.filter(w => w !== S.lastW), sc = (c.length ? c : S.only).map(w => ({ w, s: box(w.en) + Math.random() * 2 })).sort((a, b) => a.s - b.s);
    return rnd(sc.slice(0, 5)).w;
  }
  if (!noRev && S.qn <= 3) { // 판을 여는 세 문제는 지난 판·지난날의 단어(같은 판 반복이 아니라 눈에 띄지 않는다)
    const old = TIERS.flatMap(T => T.words).filter(w => stats[w.en] && !S.asked.has(w.en) && (!stats[w.en].b || isDue(w))).sort((a, b) => stats[a.en].d - stats[b.en].d);
    if (old.length && meta.day && ![0, -1, -2].some(o => meta.day === dayStr(o))) return old.sort((a, b) => box(b.en) - box(a.en))[Math.floor(Math.random() * Math.min(3, old.length))]; // 사흘 넘게 쉬고 왔으면 잘 알던 단어로 몸을 푼다
    if (old.length) return old[Math.floor(Math.random() * Math.min(5, old.length))];
  }
  const k = Math.min(1, S.time / GOAL), c = S.course;
  const wts = c.start.map((s, i) => s + (c.end[i] - s) * k); // 코스의 단계 비율
  let r = Math.random() * wts.reduce((a, b) => a + b, 0), t = 0;
  while (t < wts.length - 1 && (r -= wts[t]) > 0) t++;
  let ws = TIERS[t].words.filter(w => !S.asked.has(w.en));
  if (!ws.length) ws = TIERS[t].words;
  // 단계 안에서: 틀린 채 남은 단어 > 복습 때가 된 단어 > 새 단어. 최근 정답률이 낮으면 복습을, 높으면 새 단어를 더 낸다.
  const weak = ws.filter(w => stats[w.en] && !stats[w.en].b), due = ws.filter(isDue), fresh = ws.filter(w => !stats[w.en]);
  const known = ws.filter(w => stats[w.en] && stats[w.en].b > 0 && !isDue(w));
  const backlog = TIERS.reduce((n, T) => n + T.words.filter(w => stats[w.en] && !S.asked.has(w.en) && (!stats[w.en].b || isDue(w))).length, 0); // 밀린 복습
  const mul = noRev ? 1.4 : 1, oldest = () => due.sort((a, b) => stats[a.en].d - stats[b.en].d)[Math.floor(Math.random() * Math.min(5, due.length))];
  const acc10 = S.recent.length >= 5 ? S.recent.filter(Boolean).length / S.recent.length : 0.8, newOk = () => (S.freshN || 0) < (acc10 >= 0.8 ? 24 : acc10 >= 0.65 ? 14 : 7) || backlog < 120; // 한 판의 단어 폭이 좁아지지 않게 새 단어 몫을 넉넉히
  if (due.length && Math.random() < 0.3 * mul) return oldest();
  if (weak.length && Math.random() < 0.25 * mul) return rnd(weak);
  const seenPick = () => { let tot = 0; const wt = known.map(w => (tot += 1 / (1 + stats[w.en].c * stats[w.en].b))); const y = Math.random() * tot; return known[wt.findIndex(v => v >= y)]; }; // 자주 맞힌 단어일수록 덜 나온다
  if (noRev && (due.length || weak.length || known.length)) return due.length ? oldest() : weak.length ? rnd(weak) : seenPick(); // 속도전에는 본 적 있는 단어만(처음 보는 단어는 찍기가 된다)
  if (fresh.length && newOk()) { S.freshN = (S.freshN || 0) + 1; return rnd(fresh); }
  if (known.length && Math.random() < REVISIT) return seenPick();
  if (due.length) return oldest();
  if (weak.length) return rnd(weak);
  if (fresh.length) return rnd(fresh);
  let tot = 0; const wt = ws.map(w => (tot += 1 / (1 + (stats[w.en] ? stats[w.en].c * stats[w.en].b : 0)))); // 다 본 단계: 덜 맞힌 단어 위주
  const y = Math.random() * tot; return ws[wt.findIndex(v => v >= y)];
}
const CONFUSE = 'understand realize|notice recognize|acknowledge comprehend|emerge reveal disclose|withdraw retreat resign|disparity inequality|inadvertently unconsciously|forest wood|fate fortune destiny|solely exclusively merely|prevalent ubiquitous widespread|demand request|proper appropriate suitable|harsh severe|award reward prize|criticize blame condemn|accomplish attain achieve|glory fame honor|deter hinder impede|cope endure|peaceful calm|steal rob|earth soil ground|shout scream|rescue save|avert evade|stare gaze|decline diminish|crop harvest|insurance policy|oxygen element|bet risk|ability genius instinct talent|species creature|suburb region|luckily happily|wage income salary|comfortable convenient|real true genuine|recently nowadays lately|constant steady|believe trust|sometimes usually often|nearly barely almost hardly|vital crucial essential|danger risk peril hazard|rich wealthy affluent|besides moreover furthermore|guess suppose speculate|power strength|space universe|area region|big large huge|small little tiny|fast quick rapid|begin start|end finish|happy glad|sad unhappy|angry mad|smart clever wise|choose select pick|buy purchase|answer reply respond|help assist aid|principal principle|desert dessert|job work occupation|trip journey travel|hard difficult tough|quiet silent calm|correct right|ill sick|aim goal target purpose|country nation|fix repair|maybe perhaps|shout yell|suggest offer|stupid foolish|afraid scared|kind friendly|strong powerful|excellent wonderful|person human|grade score|guest customer|joy pleasure|goal purpose|notice realize|decrease reduce|luckily fortunately|beach coast|final last|lift raise|increase rise|sight scene|personal private|forward ahead|keep protect defend|former previous|horror panic|basis foundation|approach access|spare extra additional|site location|instruct command|disappoint discourage|gradually increasingly|slightly somewhat|nearly approximately|gain obtain|factor element|cooperate collaborate|drag attract|region district|genuine actual|hence thus accordingly therefore|attribute trait|enormous tremendous|utterly altogether|ensure guarantee|implement enforce|inhibit suppress|prompt trigger|dedicate devote|alter modify|flaw defect drawback|adequate sufficient|distinct apparent definite|unify integrate merge|dominate govern|disclose reveal expose|modest humility|deduce infer|flourish thrive|complement supplement|differentiate discriminate|predominant prevail|apathy indifference|accountability liability|implication connotation|framework paradigm|obscure ambiguous|eminent renowned|contemplate ponder|speculate presume|mitigate alleviate|hinder impede hamper disrupt|aggravate deteriorate|condemn denounce|displace expel|adversity plight|affluent ample|initiate commence|induce elicit'.split('|').map(g => g.split(' ')); // 뜻이 너무 가까워 서로의 오답 보기로 내지 않는 묶음(낱말 단위로 맞춘다)
const confusable = (a, b) => CONFUSE.some(g => g.includes(a) && g.includes(b)) || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5)); // 같은 어족(infect·infection)도 함께 내지 않는다
const stem = m => m.replace(/\(.*?\)/g, '').replace(/[~\s]/g, '').replace(/(시키다|하다|되다|적인|하게|스러운|로운|이다|한|히|의)$/, ''); // 뜻의 어간
function distractors(w) {
  const P = o => (o.p || '')[0] === '부' ? 'd' : pos(o.ko, o.en), p = P(w), mine = means(w).map(stem), same = o => o !== w && !means(o).some(m => { const b = stem(m); return mine.some(a => a === b || (a.length >= 2 && b.length >= 2 && (a.includes(b) || b.includes(a))) || (a.length >= 3 && b.length >= 3 && a.slice(0, 2) === b.slice(0, 2))); }) && P(o) === p && !confusable(w.en, o.en); // 뜻이 하나라도 겹치는 단어는 보기에 넣지 않는다
  let pool = TIERS[w.tier].words.filter(same);
  if (pool.length < 3) pool = TIERS.flatMap(t => t.words).filter(same);
  if (pool.length < 3) pool = TIERS[w.tier].words.filter(o => o !== w);
  const near = pool.filter(o => Math.abs(o.ko.length - w.ko.length) <= 2 && Math.abs(o.en.length - w.en.length) <= 3); // 길이로 찍지 못하게
  const src = shuffle(near.length >= 6 ? near : pool), out = [];
  const clash = (a, b) => means(a).some(m => means(b).some(q => { const x = stem(m), y = stem(q); return x === y || (x.length >= 2 && y.length >= 2 && (x.includes(y) || y.includes(x))); })); // 오답끼리도 뜻이 겹치면 소거법으로 찍힌다
  for (const o of src) if (out.length < 3 && !out.some(q => clash(q, o))) out.push(o);
  for (const o of src) if (out.length < 3 && !out.includes(o)) out.push(o);
  return out;
}
// 정답/오답의 규칙 처리(화면과 분리해 자동 테스트에서도 같은 경로를 쓴다)
function applyAnswer(w, ok, fast) {
  const was = isMastered(w), firstTime = !S.asked.has(w.en), brandNew = !stats[w.en], soft = S.soft;
  record(w.en, ok, S.soft, S.strong); S.soft = false; S.strong = false;
  if (ok && !soft && box(w.en) <= 2) S.recall.push({ w, mode: S.qMode, qn: S.qn }); // 아직 덜 익은 단어는 연타에서 한 번 더 만난다
  if (brandNew) S.metNew.add(w.en); if (ok && S.metNew.has(w.en) && !S.found.includes(w)) S.found.push(w); // 이번 판에 처음 만나 손에 넣은 단어(리벤지로 되찾은 것도)
  // 맞힌 단어는 그 판에 다시 묻지 않는다(다음 복습은 다른 날의 몫)
  S.asked.add(w.en); S.lastW = w; S.recent.push(ok); if (S.recent.length > 10) S.recent.shift();
  const ts = S.tierStat[w.tier];
  if (ok) {
    S.right++; ts.r++; S.combo++; S.bestCombo = Math.max(S.bestCombo, S.combo);
    S.p.hp = Math.min(S.p.maxHp, S.p.hp + 5); // 정답은 곧 회복
    const pts = Math.round(((400 + w.tier * 200) * (1 + Math.min(S.combo, 10) * 0.1) + (fast ? 100 : 0)) * (S.only ? 1 : COURSE_MULT[S.ci])); S.score += pts; S.lastPts = pts; // 어려운 단어·연속 정답일수록 고득점
    S.missed = S.missed.filter(m => m !== w);
    if (!was && isMastered(w)) S.newMastered++;
    if (S.combo % 3 === 0) S.p.hp = Math.min(S.p.maxHp, S.p.hp + 10);
    if (S.combo % 5 === 0) S.fever = 8; // 5연속: 피버(연사 2배)
    if (fast) S.xp += 2;
  } else {
    S.wrong++; ts.w++; S.combo = 0;
    if (soft === true) return;
    if (!S.missed.includes(w)) S.missed.push(w);
    if (!S.missedAll.includes(w)) S.missedAll.push(w);
    if (!S.revenge && !(S.backed || (S.backed = new Set())).has(w.en)) { S.backed.add(w.en); S.review.push({ w, due: S.qn + 4 }); } // 놓친 단어는 한 판에 한 번만 돌아온다 // 리벤지에서 또 놓친 단어는 이번 판에는 다시 내지 않는다(리벤지 목록에 남는다)
  }
}

let quizTimer = null;
// 품사와 뜻 표시. w.p는 '명', '동/명' 같은 약어, w.more는 대표 뜻 말고 더 있는 뜻들.
const POS_NAME = { 명: '명사', 동: '동사', 형: '형용사', 부: '부사', 전: '전치사', 접: '접속사', 대: '대명사', 감: '감탄사', 구: '숙어' };
const means = w => [w.ko, ...(w.more || [])];
const posTag = w => w.p ? `<i class="pos">${w.p.split('/').map(k => POS_NAME[k] || k).join('·')}</i>` : '';
const koFull = w => `${posTag(w)}${means(w).join(', ')}`; // 품사 + 모든 뜻
const qKo = w => `${w.ko}<span class="q2">${posTag(w)}${(w.more || []).join(', ')}</span>`; // 문제로 낼 때: 대표 뜻은 크게, 품사와 나머지 뜻은 작게
const qEn = w => `${w.en}<span class="q2">${posTag(w)}</span>`;
const optButtons = (opts, toEn) => `<div class="opts">${opts.map((o, i) => `<button><b>${i + 1}</b>${toEn ? o.en : means(o).slice(0, 2).join(', ')}</button>`).join('')}</div>`;
// 레벨업 문제: 한 문제를 맞히면 강화를 고른다. 틀리면 강화 없이 넘어가고, 그 단어는 곧 리벤지 찬스로 돌아온다.
function quiz() {
  S.paused = true; S.lvPack = S.lvOwe || 1; S.lvOwe = 0;
  const w = pickWord(), revenge = S.revenge, bounty = !revenge && isDue(w) && bountyLeft() > 0, golden = !revenge && !bounty && !!stats[w.en] && (Math.random() < 0.05 || ((S.lvQ || 0) === 11 && !S.goldSeen)); if (golden) S.goldSeen = 1; // 복습할 때가 된 단어는 현상수배범, 가끔은 황금 단어
  let limit = ((S.lvQ = (S.lvQ || 0) + 1) <= 1 ? 18 : 12) + meta.up.think; // 첫 문제는 여유 있게
  const r = Math.random(), b = box(w.en), lis = !stats[w.en] ? 0.08 : b >= 2 ? 0.18 : 0.12, ko = !stats[w.en] ? 0.75 : b >= 2 ? 0.35 : 0.5; // 처음 보는 단어는 읽고 고르기부터, 익을수록 떠올리기와 듣기로
  const mode = canListen() && r < lis && !NO_LISTEN.has(w.en) ? 'listen' : Math.random() < ko ? 'toKo' : 'toEn';
  S.qMode = mode;
  const opts = shuffle([w, ...distractors(w)]), tier = TIERS[w.tier];
  const qText = mode === 'listen' ? '<span id="rp" style="cursor:pointer">🔊<span style="display:block;font-size:.42em;line-height:1.3;font-weight:500">두 번 들려준다 · 누르면 다시</span></span><button id="nh" class="mini" style="display:block;margin:8px auto 0">🔇 안 들려 · 글자로 보기</button>' : mode === 'toKo' ? qEn(w) : qKo(w);
  panel(`<div class="panel${revenge ? ' revp' : bounty || golden ? ' goldp' : ''}">${revenge ? '<div class="revb">🔁 리벤지 찬스 · 보상 2배</div>' : bounty ? `<div class="revb">🎯 현상수배 · 현상금 ${BOUNTY}G</div>` : golden ? `<div class="revb">✨ 황금 단어 · 강화 하나 더 + ${GOLDEN}G</div>` : ''}<div class="tag">${S.lvPack > 1 ? `LEVEL ${S.level}! 두 레벨 한 방 · 맞히면 강화 2번` : `LEVEL ${S.level}! 맞히면 강화 선택`}</div>
    <div class="tier" style="color:${tier.color};border-color:${tier.color}">${tier.name}${S.combo >= 2 ? ` · 🔥 ${S.combo}콤보` : ''}</div>
    <div class="q">${qText}</div>${optButtons(opts, mode === 'toEn')}
    <div class="bar"><i id="tb"></i></div><div id="fb"></div></div>`, true);
  // 듣기 문제인데 소리가 안 나오면(말하기 실패, 또는 플레이어가 '안 들려'를 누름) 단어를 글자로 보여 준다
  const reveal = () => { const q = ui.querySelector('.q'); if (q && document.getElementById('rp')) q.textContent = w.en; };
  const twice = () => !done && !S.over && !!document.getElementById('rp'); // 듣기 문제는 두 번 읽어 준다
  if (mode === 'listen') { speak(w.en, reveal, twice); document.getElementById('rp').onclick = () => speak(w.en, reveal, twice); document.getElementById('nh').onclick = () => { setListenOff(true); reveal(); }; }
  else if (mode === 'toKo') speak(w.en);
  const btns = [...ui.querySelectorAll('.opts button')], tb = document.getElementById('tb'), t0 = qnow();
  let done = false;
  const choose = i => {
    const fb = document.getElementById('fb');
    if (done || !fb || (i >= 0 && qnow() - t0 < 350)) return; // 이동하던 손가락이 답을 누르지 않게
    done = true; clearInterval(quizTimer); onKey = null;
    const ok = opts[i] === w, fast = ok && qnow() - t0 < 3600 && S.combo >= 1; // 스피드 보너스는 연속 정답일 때만(빨리 찍기는 안 통한다)
    S.strong = ok && mode === 'toEn' && qnow() - t0 < 4000;
    applyAnswer(w, ok, fast);
    if (btns.length) btns[opts.indexOf(w)].classList.add('ok');
    if (mode === 'toEn' || (ok && mode === 'toKo')) speak(w.en); /* 맞힌 단어는 소리로 한 번 더 */
    if (ok) {
      S.got = w; S.gotNew = box(w.en) <= 2; /* 아직 덜 익은 단어일수록 크게 보여 준다 */ sfx('correct');
      if (bounty) { S.bg += BOUNTY; meta.bd = { day: dayStr(0), n: BOUNTY_MAX - bountyLeft() + 1 }; store('ws_meta', meta); sfx('coin'); }
      if (golden) { S.bg += GOLDEN; stats[w.en].g = 1; store('ws_stats2', stats); sfx('coin'); }
      fb.style.color = '#58e08f';
      fb.innerHTML = `명중! <b>${w.en}</b> ${koFull(w)} <b style="color:#ffd75e">+${num(S.lastPts)}</b>${fast ? ' · ⚡스피드 보너스' : ''}${bounty ? ` · 💰 현상금 +${BOUNTY}G` : golden ? ` · ✨ +${GOLDEN}G` : ''}${S.combo % 5 === 0 ? `<br>🔥 ${S.combo}콤보! 피버 발동` : S.combo % 3 === 0 ? `<br>${S.combo}콤보! 체력 +10` : ''}`;
      setTimeout(() => { if (S && !S.over) showUpgrades(revenge || (golden && 'gold')); }, 550);
    } else {
      sfx('wrong');
      if (btns[i]) btns[i].classList.add('no');
      fb.style.color = '#ff9aa5';
      const gu = grit(); if (S.lvPack > 1) grit();
      fb.innerHTML = `${i === -1 ? '타임 오버!' : '빗나갔다!'} <b>${w.en}</b> ${koFull(w)}${opts[i] ? `<br><span style="color:#b9c3e6;font-size:.8em">내가 고른 건 ${opts[i].en} = ${opts[i].ko}</span>` : ''}<br><span style="color:#b9c3e6;font-size:.75em">${gu ? '💪 근성 강화: ' + gu.n : '💪 경험치 ' + (S.ci ? 30 : 40) + '% 회수'}${revenge ? '' : ' · 곧 리벤지 찬스'}</span><button id="go" class="wide" disabled>계속</button>`;
      const go = document.getElementById('go');
      setTimeout(() => { if (!go.isConnected) return; go.disabled = false; go.onclick = resume; onKey = k => { if (k === 'Enter') resume(); }; }, 900); // 정답을 읽을 시간
    }
  };
  btns.forEach((b, i) => b.onclick = () => choose(i));
  onKey = k => { if (k >= '1' && k <= '4') choose(+k - 1); else if (k.toLowerCase() === 'r' && mode === 'listen') speak(w.en, null, twice); };
  clearInterval(quizTimer);
  let lastSec = 99; sfx('open');
  quizTimer = setInterval(() => {
    const left = 1 - (qnow() - t0) / 1000 / limit;
    tb.style.width = Math.max(0, left * 100) + '%';
    if (left < 0.3) tb.style.background = '#ff5c6f';
    const sec = Math.ceil(left * limit); if (sec <= 3 && sec > 0 && sec !== lastSec) sfx('tick'); lastSec = sec; /* 마지막 3초만 똑딱인다 */
    if (left <= 0) choose(-1);
  }, 50);
}
// 필살 주문 연타: 제한 시간 안에 단어를 연속으로 맞힌다. 하나라도 틀리거나 시간이 끝나면 거기서 멈추고, 맞힌 개수만큼 강한 주문이 나간다.
const RUSH_N = 3, RUSH_SEC = 12;
function spellRush() {
  S.paused = true;
  const t0 = qnow(); S.rushRec = 0;
  let hits = 0, lock = false, choose = () => {};
  const finish = () => { clearInterval(quizTimer); resume(); hits ? nova(hits) : spellFail(); };
  const stop = msg => { // 연타 종료: 놓친 단어의 뜻을 잠깐 보여 주고 주문을 쏜다
    lock = true; clearInterval(quizTimer); onKey = null;
    const fb = document.getElementById('fb'); if (fb) { fb.style.color = hits ? '#ffd75e' : '#ff9aa5'; fb.innerHTML = msg; }
    if (hits >= RUSH_N) setTimeout(() => { if (S && !S.over) finish(); }, 350);
    else { // 틀려서 끝났으면 뜻을 읽을 시간을 준다
      if (fb) fb.innerHTML += '<br><button id="rgo" class="wide" style="margin-top:10px">계속</button>';
      const go = () => { if (go.done || !S || S.over) return; go.done = true; finish(); }, t1 = performance.now();
      const b = document.getElementById('rgo'); if (b) b.onclick = () => { if (performance.now() - t1 > 500) go(); }; else setTimeout(go, 1100);
      onKey = k => { if ((k === ' ' || k === 'Enter') && performance.now() - t1 > 500) go(); };
      setTimeout(() => { if (!document.hidden) go(); }, 15000);
    }
  };
  const next = () => {
    const w = pickWord(true), toEn = S.flip ? S.flip === 'toEn' : Math.random() < 0.4; S.qMode = toEn ? 'toEn' : 'toKo'; const opts = shuffle([w, ...distractors(w)]), tq = qnow();
    panel(`<div class="panel rushp"><div class="tag">⚡ 필살 주문 ${hits + 1}/${RUSH_N} · 틀리면 거기서 발사</div>
      <div class="rush">${SPELLS.slice(1).map((sp, i) => `<i class="${i < hits ? 'on' : ''}" style="--c:${sp.c}">${sp.name}</i>`).join('')}</div>
      <div class="q">${S.flip ? '<span style="display:block;font-size:.4em;font-weight:500;color:#ffd75e">↩ 방금 그놈</span>' : ''}${toEn ? qKo(w) : qEn(w)}</div>${optButtons(opts, toEn)}
      <div class="bar"><i id="tb"></i></div><div id="fb"></div></div>`, true);
    const btns = [...ui.querySelectorAll('.opts button')];
    choose = i => {
      if (lock || (i >= 0 && qnow() - tq < 300)) return;
      if (i < 0 && qnow() - tq < 1500) return stop('타임 오버!'); // 막 뜬 단어는 틀린 것으로 치지 않는다
      lock = true;
      const ok = opts[i] === w;
      applyAnswer(w, ok, ok && qnow() - tq < 2500);
      btns[opts.indexOf(w)].classList.add('ok');
      if (!ok) { sfx('wrong'); if (btns[i]) btns[i].classList.add('no'); return stop(`${i < 0 ? '타임 오버!' : '빗나갔다!'} <b>${w.en}</b> ${koFull(w)}${hits ? `<br>${SPELLS[hits].name} 발동!` : '<br>주문 실패'}`); }
      sfx('correct'); hits++;
      const pip = ui.querySelectorAll('.rush i')[hits - 1]; if (pip) pip.classList.add('on');
      if (hits >= RUSH_N) return stop(`PERFECT! ${SPELLS[hits].name} 발동!`);
      setTimeout(() => { if (S && !S.over) { lock = false; next(); } }, 160);
    };
    btns.forEach((b, i) => b.onclick = () => choose(i));
  };
  onKey = k => { if (k >= '1' && k <= '4') choose(+k - 1); };
  clearInterval(quizTimer);
  quizTimer = setInterval(() => {
    const left = 1 - (qnow() - t0) / 1000 / RUSH_SEC, tb = document.getElementById('tb');
    if (tb) { tb.style.width = Math.max(0, left * 100) + '%'; if (left < 0.3) tb.style.background = '#ff5c6f'; }
    if (left <= 0 && !lock) choose(-1);
  }, 50);
  next();
}
function grit() { S.xp += Math.round(S.need * (S.ci ? 0.3 : 0.4)); return null; } // 틀렸는데 강화를 주던 것은 없앴다. 틀린 단어는 곧 리벤지 찬스로 돌아오니 거기서 두 배로 되찾는다.
// 강화 적용. 5단계째는 최종 진화: 그 강화의 fin이 한 번 더 붙는다. 돌려주는 값의 final로 연출이 갈린다.
const isFinal = u => !u.evo && !u.spare && (S.ups[u.n] || 0) + 1 === MAX_UP;
function applyUp(u) { const fin = isFinal(u); u.f(S.p); if (fin && u.fin) u.fin(S.p); S.ups[u.n] = (S.ups[u.n] || 0) + 1; return fin ? { ...u, final: true, n: u.fn || u.n } : u; }
// 진화(조건을 채운 강화)는 고를 수 있게 되는 즉시 첫 칸에 나온다
function upgradeChoices(n = 3) { const ok = UPGRADES.filter(u => (u.evo || (S.ups[u.n] || 0) < MAX_UP) && (!u.ok || u.ok(S.p))); const first = !Object.keys(S.ups).length, wp = u => first && ['orbit', 'frost', 'drone', 'boom'].includes(u.k); return [...ok.filter(u => u.evo), ...shuffle(ok.filter(wp)), ...shuffle(ok.filter(u => !u.evo && !wp(u))), ...SPARE].slice(0, n); }
const EVO_MAT = { orbit: 'storm', dmg: 'storm', aoe: 'rain', shots: 'rain', pierce: 'lance', rate: 'lance' }; // 어떤 강화가 어떤 진화의 재료인지
const EVO_NAME = { storm: '책 폭풍', rain: '유성우', lance: '번개 창' };
function showUpgrades(bonus, avoid) {
  const n = 3 + meta.up.pick4, all = upgradeChoices(14), fresh = all.filter(u => u.evo || !avoid || !avoid.includes(u.n)), picks = (fresh.length >= n ? fresh : all).slice(0, n); // 다시 뽑으면 방금 본 것은 빼고 준다
  const gw = S.got, lead = !gw || avoid ? 0 : S.gotNew ? 450 : 250, guard = Math.max(400, lead + 150); // lead: 단어만 보이는 시간(다시 뽑을 때는 없다). guard: 그동안의 입력은 받지 않는다
  panel(`<div class="panel${lead ? ' stage' : ''}" style="--d:${lead}ms">${gw ? `<div class="got${avoid ? ' still' : LOW || !S.gotNew ? ' lite' : ''}" style="--gap:${Math.min(25, Math.floor(280 / gw.en.length))}ms"><em>단어 획득</em><b>${[...gw.en].map((c, i) => `<i style="--i:${i}">${c}</i>`).join('')}</b><span>${koFull(gw)}</span></div>` : ''}<div class="tag">${bonus === 'lock' ? '🔓 한 번에 열었다! 하나 고르면 하나 더' : S.lvPack > 1 ? '강화를 골라라 · 하나 더 남았다' : avoid === 0 ? '하나 더 골라라' : '강화를 골라라'}</div>
    <div class="opts col" style="margin-top:12px">${picks.map((u, i) => `<button style="--i:${i}" class="${u.evo || isFinal(u) ? 'gold evo' : ''}"><b>${i + 1}</b>${isFinal(u) && u.fn ? u.fn : u.n}${u.evo || u.spare ? '' : ` <i class="ulv">${isFinal(u) ? '최종 진화' : 'Lv.' + ((S.ups[u.n] || 0) + 1)}</i>`} <small>${isFinal(u) ? u.fd : u.d}${EVO_MAT[u.k] && !S.p[EVO_MAT[u.k]] ? ' · 🔗 ' + EVO_NAME[EVO_MAT[u.k]] + ' 재료' : ''}</small></button>`).join('')}</div>${S.rerolls > 0 && picks.some(u => !u.spare) ? `<button id="rr" class="wide" style="margin-top:10px">🎲 다시 뽑기 (${S.rerolls})</button>` : ''}</div>`, true);
  const t0 = performance.now();
  const take = i => { if (!picks[i] || performance.now() - t0 < guard) return; const got = applyUp(picks[i]); if (bonus) { const u = applyUp(rnd(upgradeChoices())); S.texts.push({ hud: true, still: true, y: H * 0.36, t: 2.2, s: bonus === 'lock' ? '🔓 한 번에 열었다 · 보너스' : bonus === 'gold' ? '✨ 황금 보너스' : '🔁 리벤지 보너스', c: '#ffd75e', big: true }, { hud: true, still: true, y: H * 0.36 + 30, t: 2.2, s: u.n + (u.final ? ' · 최종 진화' : ''), c: '#ffd75e', big: true }); } if (S.got) { S.gotShow = { w: S.got, t0: performance.now(), full: S.gotNew }; S.got = null; } /* 방금 맞힌 단어가 화면 위쪽에 한 번 더 찍힌다 */ if (S.gotShow) setTimeout(() => sfx('stamp'), 140); if (S.lvPack > 1) { S.lvPack = 0; powerUp(got); return showUpgrades(false, 0); } /* 묶인 레벨업: 이어서 하나 더 고른다 */ resume(); burst(); powerUp(got); };
  [...ui.querySelectorAll('.opts button')].forEach((b, i) => b.onclick = () => take(i));
  const rr = document.getElementById('rr'); if (rr) rr.onclick = () => { if (performance.now() - t0 < guard) return; S.rerolls--; sfx('gem'); showUpgrades(bonus, picks.map(u => u.n)); };
  onKey = k => { if (k >= '1' && k <= '4') take(+k - 1); else if (k === 'r' && rr) rr.onclick(); };
}
function resume() { clearInterval(quizTimer); panel(''); onKey = null; S.paused = false; S.lvPack = 0; S.lastQ = S.time; S.texts = S.texts.filter(t => !String(t.s).startsWith('LEVEL UP!')); touch.dx = touch.cx - touch.ox; touch.dy = touch.cy - touch.oy; S.p.inv = Math.max(S.p.inv, 1.5); }
// 새 무기 셋의 동작. nearest는 가장 가까운 적(없으면 null).
const onScreen = e => Math.abs(e.x - S.p.x) < W / 2 + 10 && Math.abs(e.y - S.p.y) < H / 2 + 10;
// 폭격 편대(최종 진화): 드론은 세 대(왼쪽, 오른쪽, 머리 위). 주기마다 편대가 화면을 가로지르며 폭탄을 줄지어 떨어뜨린다.
const wing = i => { const p = S.p, d = S.drone || p; return i === 1 ? { x: p.x * 2 - d.x, y: d.y } : i === 2 ? { x: p.x, y: d.y - 40 } : d; };
const RAID = { wait: 7, lead: 0.55, v: 1050, half: 760, step: 58, lane: 62, r: 92 }; // 간격, 활주로 예고, 속도, 진입 거리, 폭탄 간격, 줄 간격, 폭발 반경
function launchRocket(tg, a, i = 0) { const d = wing(i); S.rockets.push({ x: d.x, y: d.y, tg, a, v: 140, t: 3, big: S.p.droneX }); }
function startRaid(pool) { // 적이 가장 많이 겹치는 줄을 고른다. 보스는 여럿으로 친다.
  const p = S.p; let best = { n: -1, x: p.x, y: p.y - 60, a: -1.2 };
  for (let i = 0; i < 6 && pool.length; i++) { const c = rnd(pool); for (let k = 0; k < 5; k++) { const a = H > W ? -0.97 - k * 0.3 : (k - 2) * 0.3, nx = -Math.sin(a), ny = Math.cos(a); if (Math.abs((p.x - c.x) * nx + (p.y - c.y) * ny) > 170) continue; let n = 0; for (const e of pool) if (Math.abs((e.x - c.x) * nx + (e.y - c.y) * ny) < 110) n += e.boss ? 8 : 1; if (n > best.n) best = { n, x: c.x, y: c.y, a }; } }
  const ux = Math.cos(best.a), uy = Math.sin(best.a), m = (p.x - best.x) * ux + (p.y - best.y) * uy; best.x += ux * m; best.y += uy * m; // 줄의 가운데를 플레이어 곁으로 옮겨 화면 끝에서 끝까지 훑는다
  S.raid = { x: best.x, y: best.y, a: best.a, t: -RAID.lead, d: -RAID.half, next: -RAID.half, k: 0 }; sfx('warn');
}
function stepRaid(dt) {
  const r = S.raid, p = S.p, dx = Math.cos(r.a), dy = Math.sin(r.a);
  if (r.t < 0 && r.t + dt >= 0) sfx('whoosh');
  r.t += dt; if (r.t < 0) return;
  r.d += RAID.v * dt;
  while (r.next < r.d - 40 && r.next < RAID.half) { // 지나간 자리에 세 줄로 번갈아 떨어진다
    const l = ((r.k++ * 2) % 3 - 1) * RAID.lane, x = r.x + dx * r.next - dy * l, y = r.y + dy * r.next + dx * l; r.next += RAID.step;
    if (Math.abs(x - p.x) > W / 2 + 60 || Math.abs(y - p.y) > H / 2 + 60) continue;
    for (const o of S.enemies) if (o.hp > 0 && Math.hypot(x - o.x, y - o.y) < RAID.r + o.r) { crack(o); hit(o, p.dmg * 2 + 7); if (!o.boss) o.kb = 200; }
    S.fx.push({ x, y, ring: RAID.r, t: 0.38, c: '#ff8a3c' }, { x, y, ring: RAID.r * 0.6, t: 0.28, c: '#fff3c4' }, { x, y, flash: RAID.r * 0.8, fire: 0.42, t: 0.42 });
    for (let i = 0; i < (LOW ? 3 : 7); i++) { const a = Math.random() * 7, v = 130 + Math.random() * 240; S.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0.5, c: i % 3 ? '#ffb84a' : '#ff5c3c' }); }
    S.shake = Math.max(S.shake, 0.12); sfx('boom');
  }
  if (r.d >= RAID.half) { S.raid = null; S.raidT = RAID.wait; if (S.drone) { S.drone.x = p.x - p.face * 38; S.drone.y = p.y - 420; } } // 편대는 하늘에서 내려와 다시 곁에 붙는다
}
function throwBoom(a) { sfx('whoosh'); S.booms.push({ x: S.p.x, y: S.p.y, a, t: 0, rot: 0, back: false, hit: new Set() }); }
function weapons(dt, nearest) {
  const p = S.p, es = S.enemies;
  if (p.frost) { // 서리 장판: 안에 든 적은 느려지고 0.5초마다 피해
    const R = frostSize(p); S.frostT = (S.frostT || 0) - dt; const tick = S.frostT <= 0; if (tick) S.frostT = 0.5;
    for (const e of es) if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < R + e.r) { e.chill = 0.3; if (tick) hit(e, (0.5 + p.frost * 0.5 + p.dmg * 0.22) * (p.frostX ? 1.6 : 1)); }
  }
  if (p.drone) { // 로켓 드론: 주인공 어깨 옆을 따라다니며 화면 안의 적에게 유도 로켓을 쏜다
    const tx = p.x - p.face * 38, ty = p.y - 44 + Math.sin(S.time * 3) * 6, d = S.drone || (S.drone = { x: tx, y: ty });
    d.x += (tx - d.x) * Math.min(1, dt * 6); d.y += (ty - d.y) * Math.min(1, dt * 6);
    S.droneT = (S.droneT || 0) - dt;
    if (p.droneX && !S.raid && (S.raidT = (S.raidT || 0) - dt) <= 0) { const pool = es.filter(e => e.hp > 0 && onScreen(e)); if (pool.length || !S.raidN) { S.raidN = 1; startRaid(pool); } } // 진화한 순간 첫 폭격이 바로 온다
    if (S.raid) stepRaid(dt);
    else if (S.droneT <= 0) {
      const pool = es.filter(e => e.hp > 0 && onScreen(e));
      if (pool.length) { S.droneT = Math.max(0.9, 2.3 - p.drone * 0.28); const n = 1 + (p.drone >= 3) + (p.drone >= 5) + (p.droneX ? 2 : 0); for (let k = 0; k < n; k++) launchRocket(S.boss && onScreen(S.boss) && Math.random() < 0.5 ? S.boss : rnd(pool), -1.57 + (k - (n - 1) / 2) * 0.7, p.droneX ? k % 3 : 0); sfx('shoot', 70); }
    }
  }
  for (const r of S.rockets) {
    r.t -= dt; if (!r.tg || r.tg.hp <= 0) r.tg = nearest && nearest.hp > 0 ? nearest : null;
    if (r.tg) { let da = Math.atan2(r.tg.y - r.y, r.tg.x - r.x) - r.a; da = Math.atan2(Math.sin(da), Math.cos(da)); r.a += clamp(da, -7 * dt, 7 * dt); }
    r.v = Math.min(540, r.v + 800 * dt); r.x += Math.cos(r.a) * r.v * dt; r.y += Math.sin(r.a) * r.v * dt;
    if (Math.random() < 0.6) S.fx.push({ x: r.x - Math.cos(r.a) * 12, y: r.y - Math.sin(r.a) * 12, vx: 0, vy: 0, t: 0.25, c: r.star ? '#ffe98a' : '#ffb84a' });
    if ((r.tg && Math.hypot(r.x - r.tg.x, r.y - r.tg.y) < r.tg.r + 12) || r.t <= 0) { // 폭발
      const R = r.star ? 54 : 60 + p.drone * 7 + (p.droneX ? 30 : 0); r.dead = true;
      for (const o of es) if (o.hp > 0 && Math.hypot(r.x - o.x, r.y - o.y) < R + o.r) { crack(o); hit(o, r.star ? p.dmg + 2 : p.dmg * 1.5 + 2 + p.drone); if (!o.boss) o.kb = 160; }
      S.fx.push({ x: r.x, y: r.y, ring: R, t: 0.3, c: '#ffb84a' }, { x: r.x, y: r.y, flash: R * 0.7, t: 0.08 }); S.shake = Math.max(S.shake, 0.04); sfx('boom');
    }
  }
  S.rockets = S.rockets.filter(r => !r.dead);
  if (p.boom) { // 부메랑: 가장 가까운 적 쪽으로 던진다
    S.boomT = (S.boomT || 0) - dt;
    if (S.boomT <= 0 && nearest) { S.boomT = Math.max(1.3, 2.6 - p.boom * 0.22); const n = 1 + (p.boom >= 3) + (p.boom >= 5) + (p.boomX ? 2 : 0), a = Math.atan2(nearest.y - p.y, nearest.x - p.x); for (let k = 0; k < n; k++) throwBoom(a + (k - (n - 1) / 2) * 0.55); }
  }
  for (const b of S.booms) {
    b.t += dt; b.rot += dt * 20;
    if (!b.back) { const v = (p.boomX ? 760 : 560) * Math.max(0.12, 1 - b.t / 0.6); b.x += Math.cos(b.a) * v * dt; b.y += Math.sin(b.a) * v * dt; if (b.t >= 0.6) { b.back = true; b.hit = new Set(); } } // 돌아올 때 한 번 더 벤다
    else { const d = Math.hypot(p.x - b.x, p.y - b.y) || 1, v = 560 * Math.min(1, (b.t - 0.6) * 3 + 0.15); b.x += (p.x - b.x) / d * v * dt; b.y += (p.y - b.y) / d * v * dt; if (d < 26 || b.t > 4) b.dead = true; }
    for (const q of S.eb) if (q.t > 0 && Math.hypot(b.x - q.x, b.y - q.y) < q.r + 22) { q.t = 0; S.fx.push({ x: q.x, y: q.y, ring: 18, t: 0.2, c: '#7f9bff' }); } // 부메랑은 적의 탄을 베어 낸다
    for (const e of es) if (e.hp > 0 && !b.hit.has(e) && Math.hypot(b.x - e.x, b.y - e.y) < e.r + 18 + p.boom * 2) { b.hit.add(e); hit(e, p.dmg * 1.2 + p.boom * 0.8); if (!e.boss) e.kb = 130; }
  }
  S.booms = S.booms.filter(b => !b.dead);
}
// 드롭 아이템: 적이 가끔 떨어뜨린다. 닿으면 바로 터진다.
const ITEMS = {
  bomb: { c: '#ff9a3c', s: '💣 대폭발!' }, magnet: { c: '#5ee0ff', s: '🧲 보석 싹쓸이!' }, heart: { c: '#ff7b8a', s: '♥' }, clock: { c: '#a8f0ff', s: '⏳ 시간 정지!' },
};
function dropItem(e) {
  const p = S.p, pool = ['bomb', 'bomb', 'magnet', 'magnet', 'clock', 'heart', ...(p.hp < p.maxHp * 0.5 ? ['heart'] : [])]; // 체력이 낮으면 물약이 잘 나온다
  S.items.push({ k: rnd(pool), x: e.x, y: e.y, t: 18 }); S.itemT = S.time + 9;
}
function useItem(it) {
  const p = S.p, d = ITEMS[it.k];
  S.texts.push({ hud: true, up: true, pop: true, y: H * 0.3, t: 1.4, t0: 1.4, s: it.k === 'heart' ? '+' + (20 + meta.up.pot * 8) + ' ♥' : d.s, c: d.c, big: true });
  S.fx.push({ x: p.x, y: p.y, ring: 150, t: 0.4, c: d.c }); puff({ x: it.x, y: it.y, c: d.c }, 14);
  if (it.k === 'bomb') { // 화면 안의 적을 전부 날린다. 보스는 크게 한 방.
    for (const o of S.enemies) if (onScreen(o)) crack(o);
    const R = Math.hypot(W, H) * 0.6;
    for (const e of S.enemies) if (Math.hypot(e.x - p.x, e.y - p.y) < R) { if (!e.boss) e.kb = 300; hit(e, e.boss ? p.dmg * 6 : p.dmg * 12 + 20); }
    S.fx.push({ x: p.x, y: p.y, ring: R, t: 0.6, c: '#ffd75e' }, { x: p.x, y: p.y, ring: R * 0.6, t: 0.45, c: '#fff' }, { x: p.x, y: p.y, flash: R * 0.7, t: 0.14 });
    S.shake = Math.max(S.shake, 0.45); S.stop = 0.12; S.eb.length = 0; sfx('nova');
  } else if (it.k === 'magnet') { for (const m of S.gems) m.pull = true; sfx('magnet'); }
  else if (it.k === 'heart') { p.hp = Math.min(p.maxHp, p.hp + 20 + meta.up.pot * 8); sfx('heal'); }
  else { S.freeze = 4; if (S.boss) S.boss.stun = Math.max(S.boss.stun || 0, 1.5); sfx('ice'); }
}
// 강화를 얻는 순간: 강화 색의 빛기둥·고리·파편, 이름이 튀어나오고, 그 강화가 뭔지 한 번 보여 준다. 진화는 화면이 멈칫하고 주변을 쓸어버린다.
function powerUp(u) {
  const big = u.evo || u.final, p = S.p, c = u.evo ? '#ffd75e' : u.c || '#ffd75e', T = big ? 1.6 : 1;
  S.upFx = { t: T, t0: T, c, evo: !!big }; S.surge = big ? 4 : 2.2; S.surgeC = c;
  for (let i = 0, n = big ? 64 : 28; i < n; i++) { const a = i / n * 6.283, v = 150 + Math.random() * (big ? 420 : 240); S.fx.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0.5 + Math.random() * 0.4, c: i % 3 ? c : '#fff' }); }
  S.texts = S.texts.filter(x => !x.up);
  if (big) S.texts.push({ hud: true, up: true, pop: true, y: H * 0.3 - 40, t: 2, t0: 2, s: u.final ? '최종 진화!' : 'EVOLUTION!', c: '#fff3c4', big: true });
  S.texts.push({ hud: true, up: true, pop: true, y: H * 0.3, t: big ? 2 : 1.4, t0: big ? 2 : 1.4, s: u.n, c, big: true });
  const near = S.enemies.reduce((m, e) => { const d = Math.hypot(e.x - p.x, e.y - p.y); return d < m[0] ? [d, e] : m; }, [1e9, null])[1], a0 = near ? Math.atan2(near.y - p.y, near.x - p.x) : -1.57;
  const shot = (a, v, pierce) => S.bullets.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, pierce, hit: new Set(), t: 1.1 });
  const blast = (R, mul) => { for (const e of S.enemies) if (!e.boss && Math.hypot(e.x - p.x, e.y - p.y) < R) { e.kb = 380; hit(e, p.dmg * mul); } S.fx.push({ x: p.x, y: p.y, ring: R, t: 0.45, c }, { x: p.x, y: p.y, flash: R * 0.6, t: 0.12 }); };
  if (big) { S.stop = 0.3; S.shake = 0.5; sfx('evolve'); blast(Math.hypot(W, H) * 0.55, 6); }
  if (!u.evo) {
    if (!big) sfx('pick');
    if (u.k === 'shots') for (let i = 0; i < 16; i++) shot(i / 16 * 6.283, 440, p.pierce);            // 사방으로 한 번 뿌린다
    else if (u.k === 'rate') for (let i = 0; i < 9; i++) shot(a0 + (i - 4) * 0.09, 380 + i % 3 * 70, p.pierce); // 앞으로 쏟아붓는다
    else if (u.k === 'pierce') for (let i = 0; i < 8; i++) shot(i / 8 * 6.283, 560, 99);                   // 여덟 방향 관통탄
    else if (u.k === 'aoe') blast(230, 3);                                                                 // 큰 폭발
    else if (u.k === 'dmg') { blast(170, 2); S.stop = 0.07; }
    else if (u.k === 'orbit') S.spinT = 2.5;                                                               // 책이 빠르게 돈다
    else if (u.k === 'speed') S.trailT = 4;                                                                // 잔상
    else if (u.k === 'magnet') for (const m of S.gems) m.pull = true;                                      // 보이는 보석을 전부 끌어온다
    else if (u.k === 'frost') { S.freeze = Math.max(S.freeze, 1.5); S.fx.push({ x: p.x, y: p.y, ring: 260, t: 0.5, c }); }               // 주변이 잠깐 얼어붙는다
    else if (u.k === 'drone') { S.drone = S.drone || { x: p.x, y: p.y - 44 }; for (let i = 0; i < 5; i++) launchRocket(null, -1.57 + (i - 2) * 0.6); } // 로켓 다섯 발
    else if (u.k === 'boom') for (let i = 0; i < 4; i++) throwBoom(a0 + i * 1.571);                         // 네 방향으로 던진다
    else if (u.k === 'hp') S.texts.push({ x: p.x, y: p.y - 40, t: 1, s: '+' + (u.spare ? 40 : 20) + ' ♥', c: '#58e08f' });
  }
}
// 레벨업 충격파: 주변 적을 밀어내 숨 돌릴 틈을 준다
function burst() { S.burstT = 0.35; for (const e of S.enemies) { const d = Math.hypot(e.x - S.p.x, e.y - S.p.y); if (d < 220 && !e.boss) { e.kb = 420; hit(e, S.p.dmg); } } }
function togglePause() {
  if ((S.paused && !S.userPause) || S.won || S.dying) return;
  S.userPause = !S.userPause; S.paused = S.userPause; touch.id = null;
  panel(S.userPause ? `<div class="panel"><h1>일시정지</h1><div class="opts col"><button id="pc">계속하기</button><button id="pm">소리 ${muted ? '켜기' : '끄기'}</button><button id="pl">듣기 문제 ${listenOff ? '켜기' : '끄기'}</button><button id="pq" style="margin-top:22px">그만두기</button></div></div>` : '');
  if (!S.userPause) { onKey = null; return; }
  document.getElementById('pc').onclick = togglePause;
  document.getElementById('pm').onclick = toggleMute;
  document.getElementById('pl').onclick = e => { setListenOff(!listenOff); e.currentTarget.textContent = '듣기 문제 ' + (listenOff ? '켜기' : '끄기'); };
  const pq = document.getElementById('pq'); let sure = 0;
  pq.onclick = () => { if (sure) return end(false, true); sure = 1; pq.textContent = '진짜 나가? 한 번 더 누르면 끝'; pq.style.background = '#7a2230'; };
  onKey = k => { if (k === 'Escape' || k.toLowerCase() === 'p') togglePause(); };
}

// 필살 주문: 처치로 게이지를 채워 발동한다. 연타에서 맞힌 개수(1~3)가 주문 단계가 되어 위력·범위·연출이 달라진다.
const SPELLS = [null,
  { name: '스파크', c: '#8cdcff', mul: 0.7, range: 300, stun: 0.6, shake: 0.15, stopT: 0.03, dur: 0.45 },
  { name: '썬더', c: '#b48cff', mul: 1.4, range: 520, stun: 1.2, shake: 0.3, stopT: 0.06, dur: 0.65 },
  { name: '메테오', c: '#ffd75e', mul: 2.6, range: 1e4, stun: 2.2, shake: 0.6, stopT: 0.12, dur: 1 },
];
function chargeDing() { const full = S.charge >= S.chargeNeed; if (full && !S.wasFull) sfx('ready'); S.wasFull = full; } // 필살 게이지가 다 찬 순간 한 번 울린다
function castSpell() { if (!S.paused && !S.won && !S.dying && S.p.hp > 0 && !(S.quizIn > 0) && S.time - (S.lastQ ?? -9) > 3 && S.charge >= S.chargeNeed) { S.lvCd = Math.max(S.lvCd, 4); /* 주문 바로 뒤에 레벨업 문제가 붙지 않게 */ S.charge = 0; S.casts = (S.casts || 0) + 1; if (S.autoQuiz) S.autoQuiz('spell'); else spellRush(); } }
function spellFail() { S.chargeNeed = Math.min(210, S.chargeNeed + 8); S.charge = S.chargeNeed * 0.35; } // 하나도 못 맞힘: 게이지 일부가 남고, 다음 게이지는 조금만 길어진다
function nova(lv) {
  const p = S.p, sp = SPELLS[lv], mul = sp.mul * (1 + Math.min(S.combo, 6) * 0.1);
  S.novaAt = null;
  if (lv >= 3) S.meteors = (S.meteors || 0) + 1;
  sfx('nova'); shout(lv); S.shake = sp.shake; S.stop = sp.stopT; S.novaT = sp.dur; S.novaLv = lv;
  if (lv >= 2) S.eb.length = 0;                        // 썬더부터 적의 탄을 지운다
  if (lv >= 3) { for (const m of S.gems) m.pull = true; S.p.inv = Math.max(S.p.inv, 2); } // 메테오: 보석을 모두 끌어오고 잠깐 무적
  for (const e of S.enemies) {
    if (Math.hypot(e.x - p.x, e.y - p.y) > sp.range) continue;
    hit(e, e.boss ? e.maxHp * 0.07 * mul + 10 : (8 + p.dmg * 4) * mul);
    if (e.boss) e.stun = sp.stun; else e.kb = 200 + lv * 120;
  }
  S.texts.push({ hud: true, y: H * 0.36, t: 1.2 + lv * 0.3, s: '⚡'.repeat(lv) + ' ' + sp.name + (lv >= 3 ? '!!' : '!'), c: sp.c, big: true });
  S.chargeNeed = Math.min(210, S.chargeNeed + 30); // 무리가 커지는 만큼 게이지도 길어진다(한 판에 열 번 남짓)
  S.lvCd = Math.max(S.lvCd, 5); // 주문 직후에는 레벨업 문제가 바로 이어지지 않게
  S.charge = 0; // 주문으로 잡은 적은 게이지를 채우지 않는다
}

// ---------- 화면: 시작 / 단어장 / 상점 / 상자 / 결과 ----------
const COURSE_TAG = ['가볍게 한 판', '진검승부 · 단어 점수 ×1.3', '고인물 전용 · 단어 점수 ×1.6']; // 난이도는 단어만 바꾼다(괴물은 같다)
function title() {
  S = null; layout(); music('title');
  const m = TIERS.reduce((a, t) => a + t.words.filter(isMastered).length, 0), all = TIERS.reduce((a, t) => a + t.words.length, 0);
  const seen = TIERS.reduce((a, t) => a + t.words.filter(w => stats[w.en]).length, 0), owe = wrongNote().length, played = hasPlayed(), st = streakNow();
  const canBuy = canBuyAny(), got = ACH.filter(a => meta.ach[a.id]).length, dueN = TIERS.reduce((a, t) => a + t.words.filter(isDue).length, 0);
  const hook = !played ? `<p>${TOUCH ? '<b>화면을 끌어서</b> 이동' : '<b>드래그</b> 또는 WASD로 이동'} · 공격은 자동<br>게이지가 차면 <b>⚡필살 주문</b>으로 쓸어버려</p>`
    : `<p class="hook">${st ? `🔥 <b>${st}일 연속</b>${meta.day === dayStr(0) ? ' · 내일도 오면 보너스' : ' · 오늘 한 판이면 이어진다'}` : '오늘 첫 판에 연속 보너스'}${topAch() ? `<br>🏅 ${topAch()}` : ''}${dueN && bountyLeft() > 0 ? `<br>🎯 현상수배 <b>${dueN > 99 ? '99+' : dueN}마리</b> · 오늘 현상금 ${bountyLeft() * BOUNTY}G` : ''}</p>`;
  const pc = Math.max(0, [0, 1, 2].filter(i => meta.hi[i]).pop() ?? 0), ps = Math.min(STAGES.length - 1, meta.st[pc] || 0); // PLAY: 하던 코스의 다음 스테이지
  const best = i => { const h = meta.hi[i]; if (!h) return ''; const q = GRADES.find(x => x[1] === meta.hg[i]); return ` · 최고 ${q ? `<b style="color:${q[2]}">${q[1]}</b> ` : ''}${num(h)}`; };
  panel(`<div class="panel"><h1 class="logo">WORD SURVIVOR</h1><p>끝없는 도서관, 몰려오는 괴물. 보스 셋을 쓰러뜨려라.</p>${hook}
    <button id="play" class="wide gold" style="font-size:1.5em;padding:16px 10px;margin-top:8px">▶ PLAY<small style="display:block;font-size:.5em;font-weight:500">${COURSES[pc].name} · STAGE ${ps + 1} ${STAGES[ps].name}</small></button>
    <div class="opts col" style="margin-top:10px">${COURSES.map((c, i) => `<button><b>${i + 1}</b>${c.name}<small>${COURSE_TAG[i]}${best(i)}</small></button>`).join('')}${DAYS ? '<button id="dayb"><b>D</b>DAY<small>하루치 단어만 골라서</small></button>' : ''}</div>
    <div class="row"><button id="tb1">📖 도감<small>${seen ? `${seen}/${all} 발견` : '단어 수집'}</small></button><button id="tb2">🔁 리벤지<small>${owe ? owe + '개 대기' : '깨끗함'}</small></button><button id="tb3" class="gold">💰 상점${canBuy ? ' <i class="dot">!</i>' : ''}<small>${meta.gold ? num(meta.gold) + ' 골드' : '영구 강화'}</small></button></div>
    <div class="row"><button id="ach" class="mini">🏅 칭호 ${got}/${ACH.length}</button><button id="snd" class="mini">${muted ? '🔇 소리 꺼짐' : '🔊 소리 켜짐'}</button><button id="lis" class="mini">🎧 듣기 ${listenOff ? '꺼짐' : '켜짐'}</button></div>
    <p class="copy">© 2026 Gamjas${m ? ` · 정복한 단어 ${m}개` : ''}</p></div>`);
  document.getElementById('play').onclick = () => newGame(pc, null, null, ps);
  document.getElementById('snd').onclick = toggleMute;
  document.getElementById('ach').onclick = titles;
  if (DAYS) document.getElementById('dayb').onclick = dayPick;
  document.getElementById('lis').onclick = e => { setListenOff(!listenOff); e.currentTarget.textContent = '🎧 듣기 ' + (listenOff ? '꺼짐' : '켜짐'); };
  const NT = TIERS.length;
  [...ui.querySelectorAll('.opts button')].slice(0, COURSES.length).forEach((b, i) => b.onclick = () => (meta.st[i] ? stagePick(i) : newGame(i))); // 스테이지를 하나라도 깼으면 고르게 한다
  document.getElementById('tb1').onclick = () => wordbook(0);
  document.getElementById('tb2').onclick = () => wordbook(NT);
  document.getElementById('tb3').onclick = () => shop();
  onKey = k => { const l = k.toLowerCase(); if (k === 'Enter' || k === ' ') newGame(pc, null, null, ps); else if (k >= '1' && k <= String(COURSES.length)) (meta.st[+k - 1] ? stagePick(+k - 1) : newGame(+k - 1)); else if (l === 'b') wordbook(0); else if (l === 'n') wordbook(NT); else if (l === 's') shop(); };
}
// Day 고르기: 그날 단어만 나오는 판을 시작한다. 숫자 밑은 그 Day에서 정복한 단어 수.
function dayPick() {
  panel(`<div class="panel"><h1>📅 DAY</h1><p>${DAYS.name} · 전부 쓰러뜨리면 왕 등판</p>
    <div class="days">${DAYS.days.map((d, i) => { const m = d.filter(isMastered).length, seen = d.filter(w => stats[w.en]).length; return `<button class="${meta.kings[i + 1] ? 'ok' : seen ? 'on' : ''}">${meta.kings[i + 1] ? '👑' : ''}${i + 1}<small>${m}/${d.length}</small></button>`; }).join('')}</div>
    <button id="bk" class="wide">닫기</button></div>`);
  [...ui.querySelectorAll('.days button')].forEach((b, i) => b.onclick = () => newGame(0, DAYS.days[i], i + 1));
  document.getElementById('bk').onclick = title;
  onKey = k => { if (k === 'Escape') title(); };
}
// 스테이지 고르기: 깬 다음 스테이지까지 열려 있다
function stagePick(ci) {
  const open = Math.min(STAGES.length - 1, meta.st[ci] || 0);
  panel(`<div class="panel"><h1>${COURSES[ci].name}</h1><p>스테이지를 깨면 다음 무대가 열린다</p>
    <div class="opts col">${STAGES.map((st, i) => `<button${i > open ? ' disabled' : ''}><b>${i + 1}</b>${i > open ? '🔒 ' : (meta.st[ci] || 0) > i ? '✓ ' : ''}${st.name}<small>${st.tag}</small></button>`).join('')}</div>
    <button id="bk" class="wide">뒤로</button></div>`);
  [...ui.querySelectorAll('.opts button')].forEach((b, i) => b.onclick = () => { if (i <= open) newGame(ci, null, null, i); });
  document.getElementById('bk').onclick = title;
  onKey = k => { if (k === 'Escape') title(); else if (k >= '1' && k <= '5' && +k - 1 <= open) newGame(ci, null, null, +k - 1); };
}
// 칭호 목록
function titles() {
  panel(`<div class="panel"><h1>🏅 칭호</h1><p>가장 높은 칭호가 자랑 카드에 찍힌다</p>
    <div class="achs">${ACH.map(a => `<div class="${meta.ach[a.id] ? 'on' : ''}"><b>${meta.ach[a.id] ? a.n : '???'}</b><small>${a.d}</small></div>`).join('')}</div>
    <button id="bk" class="wide">닫기</button></div>`);
  document.getElementById('bk').onclick = title;
  onKey = k => { if (k === 'Escape') title(); };
}
// 단어장. 마지막 탭은 오답 노트(틀린 단어 모음)이며, 그 단어만으로 복습 판을 시작할 수 있다.
function wordbook(ti) {
  const NT = TIERS.length, note = ti === NT, words = note ? wrongNote() : TIERS[ti].words;
  const row = w => { const s = stats[w.en]; if (!s) return ''; return `<div class="${isMastered(w) ? 'm' : s && s.w > s.c ? 'x' : s ? '' : 'u'}" data-en="${w.en}"><b>${isMastered(w) ? (s.b >= 7 ? '★★★ ' : s.b >= 5 ? '★★ ' : '★ ') : s && s.w > s.c ? '✗ ' : ''}${w.en}${s.g ? ' <span style="color:#ffd75e">✦</span>' : ''}</b> ${s ? koFull(w) : '???'}${s ? ` <i>${note ? '놓침 ' + s.w : s.c + '/' + (s.c + s.w)}</i>` : ''}</div>`; };
  const seen = words.filter(w => stats[w.en]).length, won = words.filter(isMastered).length;
  panel(`<div class="panel wide"><div class="tabs">${TIERS.map((x, i) => `<button class="${i === ti ? 'on' : ''}" style="color:${x.color}">${x.name}</button>`).join('')}<button class="${note ? 'on' : ''}" style="color:#ff9aa5">리벤지</button><button>닫기</button></div>
    ${note ? npcBox('rev', words.length ? rnd(NPC_SAY.rev) : '리벤지할 놈이 없군. 깔끔하네.') : npcBox('lib', seen ? rnd(NPC_SAY.lib) : '아직 빈 책장이에요. 만난 단어가 여기 꽂혀요.')}
    ${note ? '' : `<div class="prog"><i style="width:${seen / words.length * 100}%"></i><i class="w" style="width:${won / words.length * 100}%"></i><span>발견 ${seen} · 정복 ${won} / ${words.length}</span></div>`}
    <div class="book">${words.length ? words.map(row).join('') : ''}</div>
    <p>${note ? `리벤지 ${words.length}개 · 두 번 이기면 끝` : `★ 정복 · ✗ 자꾸 놓침 · 못 만난 놈 ${words.length - seen}`} · 탭하면 소리</p>
    ${note ? (words.length >= 4 ? '<button id="rev" class="wide">이 단어들로 리벤지 매치</button>' : `<button class="wide" disabled>리벤지 매치는 4개부터 (지금 ${words.length}개)</button>`) : ''}
    <button id="bk" class="wide">닫기</button></div>`);
  document.getElementById('bk').onclick = title;

  const bs = [...ui.querySelectorAll('.tabs button')];
  bs.forEach((b, i) => b.onclick = () => i <= NT ? wordbook(i) : title());
  ui.querySelectorAll('.book div').forEach(d => d.onclick = () => speak(d.dataset.en));
  const rev = document.getElementById('rev'), start = () => newGame(0, words);
  if (rev) rev.onclick = start;
  onKey = k => { if (k === 'Escape') title(); else if (k === 'Enter' && rev) start(); };
}
const NPC_SAY = {
  goblin: {
    hi: ['크크… 어서 와. 주머니는 두둑하겠지?', '킁킁, 골드 냄새가 나는데.', '구경은 공짜야. 구경만은.', '오늘 세일? 내가 손해 보는 장사야… 아마도.'],
    poor: ['골드도 없으면서… 쯧.', '외상은 안 돼. 우리 할머니한테도 안 줬어.', '빈 주머니로 뭘 보겠다고. 가서 좀 벌어 와.'],
    buy: ['크크, 탁월한 선택! 환불은 없어.', '거래 성사! 역시 뭘 좀 아네.', '좋아 좋아, 또 와. 꼭 또 와.', '그거 원가가… 아니다, 잘 샀어.'],
    eq: ['그건 이미 네 거잖아. 잘 써 봐.', '바꿔 끼는 건 공짜야. 그것만 공짜야.'],
    lock: ['거긴 아직 못 들어가. 더 센 놈이 돼서 와.', '위층? 스테이지부터 깨고 와. 크크.'],
    max: ['다 샀네? 크크… 다른 층도 보고 가.'],
  },
  lib: ['★ 붙은 건 이제 완전히 손에 넣은 거예요.', '톡 누르면 소리 나요. 몰래 따라 해 봐요.', '아직 못 만난 녀석도 많아요. 곧 마주쳐요.', '빨간 녀석들, 자꾸 도망가죠? 리벤지에서 잡아 와요.', '오늘도 책장이 조금 더 찼네요.'],
  rev: ['도망간 놈은 끝까지 쫓는다. 그게 리벤지다.', '두 번 이겨야 끝. 한 번은 찍은 걸 수도 있잖아?', '같은 놈한테 두 번 지지 마라.', '아는 것만으로는 부족하다고, 노란 옷 입은 양반이 그러더군.'],
};
const npcBox = (k, line) => `<div class="npc"><img src="assets/sprites/npc_${k}.png" alt=""><p>${line}</p></div>`;
function shop(fl = shop.fl || 0, say) {
  shop.fl = fl;
  const cl = cleared(), F0 = FLOORS[fl], open = F0.need <= cl, rank = shopRank(), ri = RANKS.indexOf(rank), next = ri > 0 ? RANKS[ri - 1] : null, sale = SHOP.find(it => it.k === saleK());
  const items = SHOP.filter(it => it.f === fl);
  const G = NPC_SAY.goblin, line = say || rnd(!open ? G.lock : items.every(it => (meta.up[it.k] || 0) >= it.c.length) ? G.max : !canBuyAny() ? G.poor : G.hi);
  panel(`<div class="panel"><h1>💰 상점</h1>${npcBox('goblin', line)}
    <p>💰 ${num(meta.gold)} 골드 · 회원 <b style="color:#ffd75e">${rank[1]}</b>${rank[2] ? ' ' + rank[2] * 100 + '% 할인' : ''}${next ? ` · <span style="white-space:nowrap">${num(next[0] - (meta.spent || 0))} 골드 더 쓰면 ${next[1]}</span>` : ''}</p>
    ${sale ? `<p class="goal">오늘의 세일 · ${sale.n} 30% 할인 (${FLOORS[sale.f].n})</p>` : '<p class="goal">전부 사 버렸군. 더 팔 게 없어… 크크.</p>'}
    <div class="tabs">${FLOORS.map((f, i) => `<button class="${i === fl ? 'on' : ''}">${f.need > cl ? '🔒' : ''}${f.n}</button>`).join('')}</div>
    ${open ? `<div class="opts col">${items.map(it => { const lv = meta.up[it.k] || 0, mx = it.c.length, max = lv >= mx, cost = shopPrice(it), on = it.eq && meta.eq === it.eq, off = cost < it.c[Math.min(lv, mx - 1)];
      const right = it.eq && max ? (on ? '착용 중 · 누르면 벗는다' : '보유 · 누르면 착용') : max ? 'MAX' : meta.gold < cost ? `${cost} 골드 (${cost - meta.gold} 부족)` : cost + ' 골드' + (off ? ' ↓' : '');
      return `<button class="${on ? 'gold' : ''}" ${(max && !it.eq) || (!max && meta.gold < cost) ? 'disabled' : ''}>${it.n}${mx > 1 ? ` <span class="pips">${'●'.repeat(lv)}${'○'.repeat(mx - lv)}</span>` : ''}<small>${it.d} · ${right}</small></button>`; }).join('')}</div>`
      : `<p style="padding:26px 0">🔒 STAGE ${F0.need} 깨면 열림</p>`}
    <button id="shx" class="wide" style="margin-top:10px">닫기</button></div>`);
  [...ui.querySelectorAll('.tabs button')].forEach((b, i) => b.onclick = () => shop(i));
  const t0 = performance.now();
  const buy = it => {
    if (performance.now() - t0 < 350) return; // 연달아 눌러 두 번 사지 않게
    const lv = meta.up[it.k] || 0;
    if (lv >= it.c.length) { if (!it.eq) return; meta.eq = meta.eq === it.eq ? '' : it.eq; store('ws_meta', meta); sfx('gem'); return shop(fl, meta.eq ? rnd(NPC_SAY.goblin.eq) : '벗어 두게? 뭐, 맨손도 멋이지. 크크.'); } // 가진 장비는 착용·해제
    const cost = shopPrice(it); if (meta.gold < cost) return;
    meta.gold -= cost; meta.spent = (meta.spent || 0) + cost; meta.up[it.k] = lv + 1; if (it.eq) meta.eq = it.eq; store('ws_meta', meta); sfx('coin'); shop(fl, rnd(NPC_SAY.goblin.buy));
  };
  if (open) [...ui.querySelectorAll('.opts button')].forEach((b, i) => b.onclick = () => buy(items[i]));
  document.getElementById('shx').onclick = title;
  onKey = k => { if (k === 'Escape') title(); else if (k === 'ArrowRight') shop((fl + 1) % FLOORS.length); else if (k === 'ArrowLeft') shop((fl + FLOORS.length - 1) % FLOORS.length); };
}
// 보물 상자: 보스를 잡으면 나온다. 강화 1/3/5개가 하나씩 드러난다(첫 상자는 3개 고정).
function chestLoot(lock) { // lock: 봇이 연 잠긴 상자(강화 1개)
  const x = Math.random(), n = lock ? 1 : S.chestsOpened++ === 0 ? 3 : x < 0.55 ? 2 : x < 0.9 ? 3 : 5, loot = [];
  for (let i = 0; i < n; i++) { loot.push(applyUp(rnd(upgradeChoices(9)))); } // 적용한 결과를 담아야 최종 진화가 제 이름으로 보인다
  S.p.hp = Math.min(S.p.maxHp, S.p.hp + (lock ? 10 : 25));
  return loot;
}
function openChest() {
  S.paused = true;
  const loot = chestLoot();
  panel(`<div class="panel"><h1>🎁 보물 상자!</h1><p>강화 ${loot.length}개 + 체력 25 회복</p>${loot.map(u => `<div class="loot"${u.evo || u.final ? ' style="color:#ffd75e;font-weight:900"' : ''}>${u.n}${u.final ? ' · 최종 진화' : ''}</div>`).join('')}<button id="go" class="wide" disabled>좋아!</button></div>`, true);
  sfx('chest');
  const els = [...ui.querySelectorAll('.loot')];
  els.forEach((el, i) => setTimeout(() => { el.classList.add('on'); sfx('coin'); }, 350 + i * 320));
  setTimeout(() => { const go = document.getElementById('go'); if (!go) return; go.disabled = false; const best = loot.find(u => u.evo || u.final) || loot[loot.length - 1], done = () => { resume(); burst(); powerUp(best); }; go.onclick = done; onKey = k => { if (k === 'Enter' || k === ' ') done(); }; }, 500 + els.length * 320);
}
// 잠긴 상자: 스테이지에 가끔 나타난다. 이번 판에 본 단어의 철자를 순서대로 눌러야 열린다(필요 없는 글자는 없다).
function lockWord() { // 없으면 null: 그때는 상자가 나오지 않는다
  const fit = w => /^[a-z]{5,10}$/.test(w.en) && w !== S.lastLock;
  if (S.only) { const a = S.only.filter(w => fit(w) && S.asked.has(w.en)); return a.length ? rnd(a) : null; } // 고른 묶음 판: 이미 나온 단어만
  const all = TIERS.flatMap(t => t.words), wts = S.course.end;
  const olds = all.filter(w => fit(w) && wts[w.tier] > 0 && !S.asked.has(w.en) && box(w.en) >= 1 && box(w.en) <= 3), ripe = olds.filter(w => isDue(w) || Date.now() - (stats[w.en].lc || 0) > 12 * 36e5), old = ripe.length ? ripe : olds; // 지난 판에 익힌 단어를 떠올려 쓰기(써내면 한 칸 오를 만큼 묵은 단어부터)
  const seen = all.filter(w => fit(w) && S.asked.has(w.en));
  if (old.length && (!seen.length || Math.random() < 0.5)) return rnd(old);
  return seen.length ? rnd(seen) : null;
}
function openLock(w) {
  S.paused = true; S.lastLock = w;
  const limit = 8 + w.en.length * 1.6 + meta.up.think, tiles = shuffle([...w.en.slice(1)]);
  panel(`<div class="panel"><div class="tag">🔒 잠긴 상자 · 글자를 맞춰 자물쇠를 따라!</div>
    <div class="q">${qKo(w)}<span style="display:block;font-size:.42em;line-height:1.3;font-weight:500">글자 순서대로 탭! <b id="sl">❤️❤️</b></span></div>
    <div class="slots">${[...w.en].map((c, k) => k ? '<i></i>' : '<i class="on">' + c + '</i>').join('')}</div><div class="tiles">${tiles.map(c => `<button>${c}</button>`).join('')}</div>
    <div class="bar"><i id="tb"></i></div><div id="fb"></div></div>`, true);
  const tb = document.getElementById('tb'), t0 = qnow(), slots = [...ui.querySelectorAll('.slots i')], btns = [...ui.querySelectorAll('.tiles button')];
  let done = false, got = 1, slips = 0; // 첫 글자는 이미 채워져 있다
  const finish = (ok, late) => {
    const fb = document.getElementById('fb'); if (done || !fb) return;
    done = true; clearInterval(quizTimer); onKey = null;
    const st = stats[w.en]; if (ok && st && st.b && Date.now() - (st.lc || 0) > 12 * 36e5) st.d = 0; // 반나절 넘게 지난 단어를 써냈으면 한 칸 올려 준다
    record(w.en, ok, ok ? false : 'build', ok ? 2 : false); speak(w.en); S.lvCd = Math.max(S.lvCd, 5); // 상자 바로 뒤에 레벨업 문제가 겹치지 않게
    slots.forEach((el, k) => { el.textContent = w.en[k]; el.className = ok || k < got ? 'on' : 'miss'; }); btns.forEach(b => b.disabled = true);
    if (ok) {
      S.asked.add(w.en); S.right++; S.tierStat[w.tier].r++; S.p.hp = Math.min(S.p.maxHp, S.p.hp + (slips ? 15 : 25)); sfx('correct'); fb.style.color = '#58e08f';
      S.got = w; S.gotNew = true; fb.innerHTML = `철컥! <b>${w.en}</b> ${koFull(w)}`;
      setTimeout(() => { if (S && !S.over) { sfx('chest'); showUpgrades(slips ? false : 'lock'); } }, 650); // 한 번도 안 틀리면 보상 2배
    } else {
      S.wrong++; S.tierStat[w.tier].w++; if (!S.missedAll.includes(w)) S.missedAll.push(w);
      if (!S.only && !(S.backed || (S.backed = new Set())).has(w.en)) { S.backed.add(w.en); S.review.push({ w, due: S.qn + 3 }); } // 놓친 단어는 문제로 한 번 돌아온다
      sfx('wrong'); fb.style.color = '#ff9aa5';
      fb.innerHTML = `${late ? '시간 초과! 자물쇠가 굳었다…' : '자물쇠가 망가졌다…'} <b>${w.en}</b> ${koFull(w)}<button id="go" class="wide" disabled>계속</button>`;
      const go = document.getElementById('go');
      setTimeout(() => { if (!go.isConnected) return; go.disabled = false; go.onclick = resume; onKey = k => { if (k === 'Enter') resume(); }; }, 900);
    }
  };
  const slip = b => { slips++; document.getElementById('sl').textContent = slips < 2 ? '❤️🖤' : '🖤🖤'; if (b) { b.classList.add('no'); setTimeout(() => b.classList.remove('no'), 300); } sfx('slip'); if (slips >= 2) finish(false); };
  const tap = b => {
    if (done || b.disabled || qnow() - t0 < 350) return; // 이동하던 손가락이 누르지 않게
    if (b.textContent === w.en[got]) { b.disabled = true; slots[got].textContent = w.en[got]; slots[got].className = 'on'; got++; sfx('gem'); if (got === w.en.length) finish(true); }
    else slip(b);
  };
  btns.forEach(b => b.onclick = () => tap(b));
  onKey = k => { if (done || !/^[a-z]$/i.test(k)) return; const c = k.toLowerCase(), b = btns.find(x => !x.disabled && x.textContent === c); if (b) tap(b); else if (qnow() - t0 >= 350) slip(null); }; // 없는 글자도 실수다
  clearInterval(quizTimer);
  quizTimer = setInterval(() => {
    const left = 1 - (qnow() - t0) / 1000 / limit;
    tb.style.width = Math.max(0, left * 100) + '%';
    if (left < 0.3) tb.style.background = '#ff5c6f';
    if (left <= 0) finish(false, true);
  }, 50);
}
// 자랑용 기록 카드: 이미지 한 장으로 만들어 공유(안 되면 저장)한다
function shareCard(c) {
  const k = document.createElement('canvas'); k.width = 1080; k.height = 1350; const x = k.getContext('2d'); x.imageSmoothingEnabled = false;
  const bgI = IMG.title;
  if (bgI) { const sc = Math.max(1080 / bgI.width, 1350 / bgI.height); x.drawImage(bgI, (1080 - bgI.width * sc) / 2, (1350 - bgI.height * sc) / 2, bgI.width * sc, bgI.height * sc); }
  const gd = x.createLinearGradient(0, 0, 0, 1350); gd.addColorStop(0, 'rgba(8,10,28,.72)'); gd.addColorStop(0.5, 'rgba(8,10,28,.86)'); gd.addColorStop(1, 'rgba(8,10,28,.95)'); x.fillStyle = gd; x.fillRect(0, 0, 1080, 1350);
  x.strokeStyle = c.gr[2]; x.lineWidth = 8; x.strokeRect(36, 36, 1008, 1278);
  const T = (s, px, y, col, font, al) => { x.font = font; x.textAlign = al || 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(s, px, y); };
  T('WORD SURVIVOR', 540, 130, '#ffd75e', F(96));
  T(`${c.course} · ${c.win ? 'CLEAR!' : c.time + ' 생존'}${c.ach ? ' · 🏅 ' + c.ach : ''}`, 540, 215, '#dfe6ff', F(40));
  if (IMG.hero) x.drawImage(IMG.hero, 90, 300, 256, 256);
  const bi = IMG[c.bossK] || IMG.boss; if (bi) x.drawImage(bi, 710, 280, 288, 288);
  x.beginPath(); x.arc(540, 430, 150, 0, 7); x.fillStyle = 'rgba(8,10,28,.85)'; x.fill(); x.lineWidth = 12; x.strokeStyle = c.gr[2]; x.stroke();
  T(c.gr[1], 540, 440, c.gr[2], F(220));
  T(num(c.score), 540, 715, '#fff', F(180));
  T(c.isNew ? '🏆 신기록!' : 'SCORE', 540, 825, c.isNew ? '#ffd75e' : '#9fb0e8', F(44));
  // 자랑할 만한 것만 고른다: 낮은 명중률, 0콤보, 보스 0마리 같은 건 싣지 않는다
  const cells = [c.acc >= 60 && [`${c.acc}%`, '명중률'], c.combo >= 3 && [c.combo + '콤보', '최고 콤보'], [num(c.kills), '처치한 괴물'], c.boss >= 1 && [c.boss + '/3', '보스 격파'], [c.time, '생존 시간'], ['Lv.' + c.level, '도달 레벨']].filter(Boolean).slice(0, 3);
  cells.forEach((q, i) => { const cx = 540 + (i - (cells.length - 1) / 2) * 340, cy = 985; x.fillStyle = 'rgba(40,50,100,.7)'; x.fillRect(cx - 155, cy - 85, 310, 170); T(q[0], cx, cy - 22, '#fff', F(66)); T(q[1], cx, cy + 46, '#b9c6f5', F(32)); });
  T(c.win ? `${c.gr[1]}등급 클리어 · 너는 깰 수 있어?` : `${c.gr[1]}등급 · 너는 몇 점?`, 540, 1150, '#ffd75e', F(46));
  T(SHARE_URL.replace(/^https?:\/\//, '').replace(/\/$/, ''), 540, 1240, '#dfe6ff', F(34));
  k.toBlob(async b => {
    const f = new File([b], 'word-survivor-score.png', { type: 'image/png' }), text = `WORD SURVIVOR ${c.course} ${num(c.score)}점 (${c.gr[1]}등급)! 너는 몇 점?`;
    try { if (navigator.canShare && navigator.canShare({ files: [f] })) return await navigator.share({ files: [f], title: 'WORD SURVIVOR', text: text + ' ' + SHARE_URL, url: SHARE_URL }); } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f.name; a.click();
  });
  return k;
}
const SHARE_URL = /^https?:/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname) ? location.origin + location.pathname : 'https://bravopotatojr-star.github.io/word-survivor/';
function end(win, quit) {
  if (S.over) return; // 한 판의 결과(골드·기록)는 한 번만 매긴다
  S.over = true; S.won = 0; S.dying = 0; S.paused = true; clearInterval(quizTimer);
  Object.values(bgm).forEach(a => a && a.pause());
  if (quit && S.time < 30) return title(); // 막 시작한 판은 그냥 나간다. 그 뒤로는 그만둬도 결과와 골드를 받는다.
  sfx(win ? 'win' : quit ? 'chest' : 'lose');
  const total = S.right + S.wrong, acc = total ? Math.round(S.right / total * 100) : 0;
  const mm = Math.floor(S.time / 60), ss = String(Math.floor(S.time % 60)).padStart(2, '0');
  const gold = Math.round((Math.floor(S.kills / 20) + S.right * 3 + S.bossKills * 15 + (win ? 40 + (S.only ? 0 : S.stage * 25) : 0)) * (1 + meta.up.gold * 0.08)) + (S.bg || 0); // 뒤 스테이지를 깰수록 더 번다
  if (win) S.score += 3000 + Math.round(S.p.hp) * 10;
  if (S.day && win && !S.bot) meta.kings[S.day] = 1;
  const stage = S.stage, nextSt = win && !S.only && stage < STAGES.length - 1; // 이기면 다음 스테이지가 열린다
  const c0 = cleared(), st0 = meta.st[S.ci] || 0;
  if (win && !S.only && !S.bot) meta.st[S.ci] = Math.max(meta.st[S.ci] || 0, stage + 1);
  const opened = FLOORS.filter(f => f.need > c0 && f.need <= cleared()).map(f => '상점 ' + f.n); // 이번 클리어로 새로 열린 것
  const score = S.score, gr = gradeOf(score, win, S.only ? 0 : S.ci);
  const prevHi = meta.hi[S.ci] || 0, beat = !S.bot && !S.only && score > prevHi, isNew = beat && prevHi > 0; // 첫 기록은 저장하되 신기록이라 부르지 않는다
  let daily = 0; const fresh = [];
  if (!S.bot) {
    if (beat) { meta.hi[S.ci] = score; meta.hg[S.ci] = gr[1]; }
    if (meta.day !== dayStr(0) && (S.time >= 60 || total >= 5)) { meta.streak = streakNow() + 1; meta.day = dayStr(0); daily = 20 * Math.min(meta.streak, 7); }
    meta.gold += gold + daily;
    if (!S.only) { const rec = win ? `클리어 ${mm}:${ss}` : `${mm}:${ss}`, old = meta.best[S.ci]; if (typeof old !== 'string' || (win && !old.startsWith('클리어')) || (win === old.startsWith('클리어') && (win ? rec < old : rec > old))) meta.best[S.ci] = rec; }
    for (const a of ACH) if (!meta.ach[a.id] && a.ok(S, win)) { meta.ach[a.id] = 1; fresh.push(a.n); }
    store('ws_meta', meta);
  }
  // 다음 목표 한 줄: 등급까지 남은 점수, 다음 난이도, 살 수 있는 강화 가운데 가장 가까운 것
  const gi = GRADES.findIndex(q => q[1] === gr[1]), nextG = gi > 0 ? GRADES[gi - 1] : null, canBuy = canBuyAny();
  const gap = nextG ? gradeCut(nextG, S.ci) - score : 0;
  const goal = S.only ? '' : nextG && gap > 0 ? `${nextG[1]}등급까지 <b>${num(gap)}점</b>${!win && nextG[1] === 'S' ? ' · 최종 보스를 잡아야 S' : ''}` : nextG ? `점수는 충분하다 · <b>최종 보스를 잡으면 S</b>` : S.ci < 2 && !meta.hi[S.ci + 1] ? `다음은 <b>${COURSES[S.ci + 1].name}</b> · 단어 점수 ×${COURSE_MULT[S.ci + 1]}` : !win ? '' : '최고 기록 갈아치워 봐';
  const tiers = TIERS.map((t, i) => { const s = S.tierStat[i]; return s.r + s.w ? `<span style="color:${t.color};white-space:nowrap">${t.name} ${s.r}/${s.r + s.w}</span>` : ''; }).filter(Boolean).join(' · ');
  panel(`<div class="panel"><h1>${win ? '🎉 CLEAR!' : quit ? '🚪 여기까지!' : '💀 GAME OVER'}</h1>
    <div class="score"><span class="grade" style="color:${gr[2]};border-color:${gr[2]}">${gr[1]}</span><div><b>${num(score)}</b><small>${S.only ? S.course.name : (isNew ? '🏆 신기록!' : '최고 ' + num(meta.hi[S.ci] || score)) + ' · ' + S.course.name}</small></div></div>
    ${goal || canBuy ? `<p class="goal">${goal}${goal && canBuy ? ' · ' : ''}${canBuy ? '💰 상점에서 살 수 있는 게 있다' : ''}</p>` : ''}
    ${!win && !quit ? `<p class="goal" style="color:#ff9aa5">${S.boss ? `${S.boss.name}에게 쓰러졌다 · 보스 체력 ${Math.max(1, Math.round(S.boss.hp / S.boss.maxHp * 100))}% 남음` : S.bosses.length ? `괴물 떼에 쓰러졌다 · 다음 보스까지 ${Math.max(1, Math.ceil(S.bosses[0].at - S.time))}초` : '괴물 떼에 쓰러졌다'}</p>` : ''}
    ${win && !S.only && (opened.length || (stage + 1 < STAGES.length && st0 < stage + 1)) ? `<p class="goal" style="color:#ffd75e">🔓 ${[stage + 1 < STAGES.length && st0 < stage + 1 ? 'STAGE ' + (stage + 2) : '', ...opened].filter(Boolean).join(' · ')} 열림</p>` : ''}
    ${fresh.length ? `<p class="goal" style="color:#8ef0a0">🏅 새 칭호: ${fresh.join(', ')}</p>` : ''}
    <div class="cells"><div><b>${S.right}/${total}</b>명중 ${acc}%</div><div><b>${S.bestCombo}</b>최고 콤보</div><div><b>${num(S.kills)}</b>처치</div><div><b>${S.bossKills}/${S.day ? 1 : 3}</b>보스</div><div><b>${mm}:${ss}</b>${win ? '클리어' : '생존'}</div><div><b style="color:#ffd75e">+${gold + daily}</b>골드</div></div>
    ${daily ? `<p style="color:#ffd75e">🔥 ${meta.streak}일 연속! 보너스 +${daily} 골드 · 내일은 +${20 * Math.min(meta.streak + 1, 7)}</p>` : ''}
    <p>${tiers}${S.newMastered ? ` · <span style="color:#8ef0a0">새로 정복 +${S.newMastered}</span>` : ''}</p>
    ${(S.found = S.found.filter(w => !S.missed.includes(w))).length ? `<p>🃏 새 단어 ${S.found.length}장 획득</p><div class="wrong-list found">${S.found.map(w => `<div data-en="${w.en}"><b>${w.en}</b> ${koFull(w)}</div>`).join('')}</div>` : ''}
    ${S.missedAll.length ? `<p>🎯 놓친 놈 ${S.missedAll.length} · 리벤지 명단 등록</p><div class="wrong-list">${S.missedAll.map(w => `<div data-en="${w.en}"><b>${w.en}</b> ${koFull(w)}</div>`).join('')}</div>` : total ? '<p>퍼펙트! 하나도 안 놓쳤다</p>' : ''}
    <button id="again" class="wide gold big">${S.day && win ? '👑 다른 DAY 고르기' : nextSt ? `▶ STAGE ${stage + 2} · ${STAGES[stage + 1].name}` : '한 판 더!'}</button>
    <div class="row"><button id="share">📸 자랑하기</button><button id="home">처음으로</button></div></div>`);
  const card = { win, score, gr, isNew, course: S.only ? S.course.name : `${S.course.name} · STAGE ${S.stage + 1}`, acc, combo: S.bestCombo, kills: S.kills, boss: S.bossKills, time: mm + ':' + ss, level: S.level, ach: topAch(), bossK: S.finalK };
  document.getElementById('share').onclick = e => { const b = e.currentTarget; if (b.disabled) return; b.disabled = true; b.textContent = '만드는 중…'; setTimeout(() => { shareCard(card); setTimeout(() => { b.disabled = false; b.textContent = '📸 자랑하기'; }, 1500); }, 30); };
  ui.querySelectorAll('.wrong-list div').forEach(d => d.onclick = () => speak(d.dataset.en));
  const ci = S.ci, only = S.only, day = S.day, again = () => { if (day) return win ? (title(), dayPick()) : newGame(0, only, day); const n = only && wrongNote(); only ? (n.length >= 4 ? newGame(0, n) : title()) : newGame(ci, null, null, nextSt ? stage + 1 : stage); };
  document.getElementById('again').onclick = again; document.getElementById('home').onclick = title;
  onKey = null;
  const me = S;
  setTimeout(() => { if (S === me && document.getElementById('again')) onKey = k => { if (k === 'Enter') again(); else if (k === 'Escape') title(); }; }, 600);
}

// ---------- 갱신 ----------
const viewR = () => Math.hypot(W, H) / 2 + 50; // 화면 바로 바깥까지의 거리
function spawnAt(t, x, y, mul = 1, elite) {
  const st = S.st, mob = !t.at; // 보스가 아닌 적에게만 스테이지 배수를 건다
  const hp = Math.ceil(t.hp * mul * (elite ? 5 : 1) * (mob ? st.hp : 1));
  const e = { ...t, x, y, hp, maxHp: hp, flash: 0, kb: 0, oc: 0, ph: Math.random() * 6, cd: 1 + Math.random() * 2, elite, t: 0, stun: 0 };
  if (elite) { e.size *= 1.35; e.r *= 1.3; e.dmg *= 1.3; }
  if (mob && st.skin && IMG[st.skin + t.k]) { e.skin = st.skin + t.k; e.c = st.mc; }
  if (mob) { e.dmg *= st.dmg; e.size *= st.size; e.r *= st.size; e.speed *= st.spd; }
  if (!t.at) e.dmg *= (1.1 + S.time / 240) * Math.min(1, 0.42 + S.time / 70) * (S.stage ? 1 : 0.45 + 0.55 * Math.min(1, (meta.spent || 0) / 1500)); // 첫 스테이지는 상점 강화가 적을수록 순하다 // 잡몹은 뒤로 갈수록 아프다(보스는 제외)
  S.enemies.push(e); return e;
}
// 화면 테두리를 따라 한 바퀴: 어느 방향이든 화면 바로 바깥에서 나타난다
function edgeDist(a, pad) { return Math.min((W / 2 + pad) / Math.abs(Math.cos(a) || 1e-6), (H / 2 + pad) / Math.abs(Math.sin(a) || 1e-6)); }
function spawnRing(t, n, mul) { for (let i = 0; i < n; i++) { const a = i / n * 6.283, d = edgeDist(a, 40); spawnAt(t, S.p.x + Math.cos(a) * d, S.p.y + Math.sin(a) * d, mul); } }
const hpMul = () => 1 + S.time / 60 * 0.55 + (S.time / 180) ** 2 * 0.9 + Math.max(0, S.time - 220) / 60 * 0.7; // 뒤로 갈수록 가파르게: 길어진 판에서 빌드가 적을 앞지르지 않게
function director(dt) {
  const t = S.day ? Math.min(S.time, GOAL - 20) : S.time, p = S.p; // Day 판은 시간이 아니라 단어로 끝나므로, 오래 걸려도 적 구성이 끊기지 않게 한다
  // 긴장-이완 파도(50초 주기). 보스전 중에는 잡몹을 줄인다.
  const wave = (1 + 0.45 * Math.sin(t / 50 * 6.283 - 1.2)) * (S.boss ? 0.18 : 1) * (S.warn ? 0 : 1) * (S.calm > 0 ? 0.2 : 1);
  SPAWN.forEach((ln, i) => {
    const from = ln.k === 'imp' && S.st.impFrom != null ? S.st.impFrom : ln.from;
    if (t < from || t > ln.to) return;
    const perMin = (ln.a + (ln.b - ln.a) * (t - from) / (ln.to - from)) * (S.st.rate[ln.k] ?? 1);
    S.spawnAcc[i] += perMin / 60 * dt * wave / ln.n;
    while (S.spawnAcc[i] >= 1) {
      S.spawnAcc[i]--;
      if (S.enemies.length >= MAX_ENEMIES) continue; // 상한 초과분은 버린다
      const a = Math.random() * 6.283, d = edgeDist(a, 45);
      for (let j = 0; j < ln.n; j++) spawnAt(ENEMIES[ln.k], p.x + Math.cos(a) * d + (Math.random() - .5) * 60, p.y + Math.sin(a) * d + (Math.random() - .5) * 60, hpMul(), ln.n === 1 && t > 40 && Math.random() < S.st.elite);
    }
  });
  // 무리 바닥: 화면이 비지 않게 한 방짜리 잔챙이 떼로 채운다(시간이 갈수록 바닥이 올라간다)
  const floor = S.boss || S.warn || S.calm > 0 ? 0 : Math.min(84, 16 + t * 0.25) * S.st.floor; // 화면 안에 보이는 수 기준
  S.floorT = (S.floorT || 0) - dt;
  if (S.floorT <= 0 && S.enemies.length < MAX_ENEMIES - 8 && S.enemies.reduce((n, e) => n + (Math.abs(e.x - p.x) < W / 2 && Math.abs(e.y - p.y) < H / 2 ? 1 : 0), 0) < floor) {
    S.floorT = 0.35; const a = Math.random() * 6.283, d = edgeDist(a, 45);
    for (let j = 0; j < 8; j++) spawnAt(ENEMIES.slime, p.x + Math.cos(a) * d + (Math.random() - .5) * 110, p.y + Math.sin(a) * d + (Math.random() - .5) * 110, hpMul() * 0.5).fodder = true;
  }
  if (S.rings.length && t >= S.rings[0] && !S.boss && !S.warn && !(S.calm > 0)) {
    const late = S.rings.length <= 2; S.rings.shift(); spawnRing(late ? ENEMIES.bat : ENEMIES.slime, 26, hpMul() * (late ? 1.5 : 1)); sfx('warn');
    S.texts.push({ hud: true, y: H * 0.3, t: 2.2, s: '⚠ 포위다! 뚫어!', c: '#ff7b8a', big: true });
  }
  if (S.sifuAt && t >= S.sifuAt && !S.bot && !S.boss && !S.warn && !(S.calm > 0) && t >= (S.bossFree || 0)) {
    S.sifuAt = 0; S.warn = { b: SIFU, t: 5.5 }; sfx('warn'); sifuSay(0);
  }
  // Day 판의 왕: 그날 단어가 모두 한 번씩 나온 뒤에 등장한다
  if (S.day && !S.king && !S.boss && !S.warn && S.only.every(w => S.asked.has(w.en))) {
    S.king = true; const pair = BOSSES[BOSSES.length - 1], b = pair[Math.floor(Math.random() * pair.length)];
    S.warn = { b: { ...b, name: `DAY ${S.day}의 왕` }, t: 3 }; sfx('warn'); music('boss');
  }
  // 보스: 예고 3초 → 잡몹 정리 → 결계
  if (S.bosses.length && t >= S.bosses[0].at - 3 && t >= (S.bossFree || 0) && !S.warn && !S.boss) { S.warn = { b: S.bosses.shift(), t: 3 }; sfx('warn'); music('boss'); }
  if (S.warn) {
    S.warn.t -= dt;
    if (S.warn.t <= 0) {
      const b = S.warn.b; S.warn = null; if (!b.guest) S.finalK = b.k; else { S.guestT = SIFU_SEC; sifuSay(2); }
      for (const e of S.enemies) { e.hp = 0; S.gems.push({ x: e.x, y: e.y, v: 1 }); puff(e, 5); } // 잡몹은 보석이 되어 사라진다
      S.enemies = [];
      const dps = p.dmg * p.shots / p.rate * (p.lance ? 1.5 : 1) + p.orbit * 3 * (p.storm ? 2.5 : 1) + (p.rain ? p.dmg * 2 : 0) + p.frost * 2 + p.drone * (p.dmg * 0.8 + 2) + p.boom * (p.dmg * 0.5 + 1), tough = clamp(dps * (b.final ? 30 : 18) / b.hp, 0.7, b.final ? 1.35 : 1.2); // 센 빌드에는 더 단단하게: 몇 초 만에 녹지 않도록
      const a = Math.random() * 6.283, e = spawnAt(b, p.x + Math.cos(a) * 280, p.y + Math.sin(a) * 280, tough);
      e.boss = true; e.cd = 2.5; e.cd2 = 5; e.state = 'chase'; e.hp = e.maxHp = Math.round(e.hp * 1.25 * (1 + S.stage * 0.2) * newbie()); if (b.guest) { e.cd = 1.2; e.hp = e.maxHp = Math.round((220 + S.level * 45) * (1 + S.stage * 0.2) * Math.min(2, tough)); } e.dmg = Math.round(e.dmg * 1.15 * newbie() * (!S.stage && S.bossKills === 0 && !b.guest ? 0.9 : 1)); // 보스 체력 +25%, 피해 +15%
      if (S.st.bossUp) { const [bs, bh, bd] = S.st.bossUp; e.speed *= bs; e.hp = e.maxHp = Math.round(e.hp * bh); e.dmg = Math.round(e.dmg * bd); } // 뒤 스테이지 보스: 속도·체력·피해 배율
      S.ward = !!meta.up.shield; S.boss = e; S.arena = { x: p.x, y: p.y, r: H > W ? W / 2 - 8 : H / 2 - 46 }; S.bossT0 = S.time; S.shake = 0.3; sfx('boss');
    }
  }
}
function puff(e, n) { if (LOW) n = Math.ceil(n / 2); if (S.fx.length > (LOW ? 120 : 260)) return; for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 60 + Math.random() * 170; S.fx.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0.5, c: e.c }); } }
// 사부님과의 겨루기가 끝난다. won이면 쓰러뜨린 것(쌍절곤), 아니면 버틴 것(강화 하나).
function sifuDone(e, won) {
  const p = S.p; e.hp = 0; e.gone = true; S.boss = null; S.arena = null; S.eb.length = 0; S.zones.length = 0; S.calm = 4; S.bossFree = S.time + 24; S.guestT = 0;
  puff(e, 30); S.fx.push({ x: e.x, y: e.y, ring: 220, t: 0.6, c: '#ffd400' }); sifuSay(1);
  S.texts = S.texts.filter(x => !x.up);
  S.texts.push({ hud: true, up: true, y: H * 0.3 - 44, t: 4, s: SIFU_Q[2], c: '#ffd400', big: false }, { hud: true, up: true, y: H * 0.3 - 18, t: 4, s: SIFU_Q[3], c: '#fff' });
  if (won) { S.sifuWin = true; S.score += 2000; p.nun = 1; S.ups['🥢 쌍절곤'] = 1; S.shake = 0.5; S.stop = 0.25; S.texts.push({ hud: true, up: true, pop: true, y: H * 0.3 + 20, t: 4, t0: 4, s: '🥢 사부님의 쌍절곤 획득!', c: '#ffd75e', big: true }); S.upFx = { t: 1.6, t0: 1.6, c: '#ffd400', evo: true }; }
  else { const u = applyUp(rnd(upgradeChoices(9))); S.texts.push({ hud: true, up: true, pop: true, y: H * 0.3 + 20, t: 4, t0: 4, s: '잘 버텼다 · ' + u.n, c: '#ffd75e', big: true }); S.upFx = { t: 1, t0: 1, c: u.c || '#ffd75e' }; }
  for (const m of S.gems) m.pull = true; music('battle');
}
function crack(e) { // 갑옷 파괴
  if (!S.st.armor || e.boss || e.broken || e.hp <= 0) return;
  e.broken = true; if (S.texts.length < 40 && S.time - (S.crackT || -9) > 0.3 && (S.crackT = S.time)) S.texts.push({ x: e.x, y: e.y - e.r - 14, t: 0.7, s: '갑옷 파괴', c: '#ff9a3c' });
  for (let i = 0; i < 5; i++) { const a = Math.random() * 7; S.fx.push({ x: e.x, y: e.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, t: 0.35, c: '#9aa4b8' }); }
}
const newbie = () => S.stage ? 1 : 0.7 + 0.3 * Math.min(1, (meta.spent || 0) / 1500); // 첫 스테이지의 보스는 상점 강화가 적을수록 순하다
const frostSize = p => 96 + p.frost * 20 + (p.frostX ? 50 : 0); // 서리 장판 반지름: 강화마다 한 뼘씩 넓어진다
function hit(e, dmg) {
  if (e.hp <= 0) return;
  if (e.broken) dmg *= 1.5;
  e.hp -= dmg; if (e.hp > 0 && !e.fodder) sfx('hit'); if (!e.boss) e.flash = 0.09; else if (e.flash < -0.22) e.flash = 0.05;
  if (!e.fodder && S.texts.length < 26) S.texts.push({ x: e.x + (Math.random() - .5) * 16, y: e.y - e.r, t: 0.5, s: String(Math.max(1, Math.round(dmg))), c: dmg >= 10 ? '#ffd75e' : '#fff' });
  if (e.boss) S.charge = Math.min(S.chargeNeed, S.charge + dmg / e.maxHp * 22); chargeDing(); // 보스를 때려도 주문이 찬다
  if (e.hp > 0) return;
  S.kills++; S.score += e.guest ? 0 : e.boss ? (e.final ? 3000 : 1500) : e.elite ? 10 : e.fodder ? 1 : 2; S.charge = Math.min(S.chargeNeed, S.charge + (e.elite ? 3 : e.fodder ? 0.3 : 1)); chargeDing();
  if (e.guest) return sifuDone(e, true);
  sfx('kill', 70); puff(e, e.boss ? 46 : e.elite ? 14 : 6);
  if (!e.boss && S.st.poison && S.pools.length < 36 && Math.random() < S.st.poison * (e.fodder ? 0.2 : 1)) S.pools.push({ x: e.x, y: e.y, r: 30, t: 3.5, t0: 3.5 }); // 죽은 자리에 독이 남는다
  if (!e.boss && S.time >= S.itemT && S.items.length < 3 && Math.random() < (e.elite ? 0.35 : e.fodder ? 0.006 : 0.02) * (1 + meta.up.luck * 0.15)) dropItem(e);
  if (e.boss) {
    S.bossKills++; S.shake = 0.6; S.stop = 0.28; S.boss = null; S.bossFree = S.time + 30;
    sfx('boss'); S.novaT = 1; S.novaLv = 3; S.novaAt = { x: e.x, y: e.y };
    S.texts.push({ hud: true, y: H * 0.3, t: 2.4, s: e.final ? '🏆 VICTORY!' : `${e.name} 격파!`, c: '#ffd75e', big: true });
    S.texts.push({ hud: true, y: H * 0.3 + 40, t: 2.4, s: `+${num(e.final ? 3000 : 1500)}`, c: '#fff', big: true }); S.arena = null; S.eb.length = 0; S.zones.length = 0; S.calm = 5;
    S.bossLog.push(Math.round(S.time - S.bossT0));
    if (!e.final) S.chests.push({ x: e.x, y: e.y });
    for (const m of S.gems) m.pull = true; // 흩어진 보석이 모두 끌려온다
    for (let i = 0; i < 10; i++) S.gems.push({ x: e.x + Math.random() * 100 - 50, y: e.y + Math.random() * 100 - 50, v: 3 });
    if (e.final) { S.won = 2.4; S.bullets.length = 0; for (const o of S.enemies) if (o !== e) { o.hp = 0; puff(o, 6); S.gems.push({ x: o.x, y: o.y, v: 1, pull: true }); } } else music('battle');
  } else if (!e.fodder || Math.random() < 0.3) S.gems.push({ x: e.x, y: e.y, v: (e.elite ? 6 : e.maxHp >= 12 * S.st.hp ? 3 : 1) * S.st.gem }); // 잔챙이 떼는 보석을 가끔만 준다
}
function hurt(d) {
  const p = S.p;
  if (p.inv > 0) return;
  if (S.ward && S.boss) { S.ward = false; p.inv = 1; S.fx.push({ x: p.x, y: p.y, ring: 60, t: 0.4, c: '#8fd0ff' }); S.texts.push({ x: p.x, y: p.y - 40, t: 0.9, s: '🛡️ 결계!', c: '#8fd0ff' }); sfx('gem'); return; } // 상점: 보스전의 첫 피해를 막는다
  if (p.dodge && Math.random() < p.dodge) { p.inv = 0.5; S.texts.push({ x: p.x, y: p.y - 40, t: 0.7, s: '회피!', c: '#8ef0a0' }); return; } // 이동 속도 최종 진화
  p.hp = S.boss && S.boss.guest ? Math.max(1, p.hp - d) : p.hp - d; p.inv = 0.7 + meta.up.inv * 0.08; S.shake = Math.max(S.shake, 0.22); S.stop = Math.max(S.stop || 0, 0.04); sfx('hurt'); if (!S.bot && navigator.vibrate) navigator.vibrate(25);
  S.texts.push({ x: p.x, y: p.y - 34, t: 0.7, s: '-' + Math.round(d), c: '#ff7b8a' });
}
function shootAt(e, speed, dmg, ang) { if (!e.boss) sfx('eshot'); S.eb.push({ x: e.x, y: e.y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: 7, dmg, t: 6, c: e.c }); }
function radial(e, n, speed, off = 0) { for (let i = 0; i < n; i++) shootAt(e, speed, e.dmg * 0.7, off + i / n * 6.283); }
// 보스 패턴. 모든 공격은 예고(선, 번쩍임, 바닥 원) 뒤에 나온다.
function bossAI(e, dt) {
  const p = S.p, d = Math.hypot(p.x - e.x, p.y - e.y) || 1, ux = (p.x - e.x) / d, uy = (p.y - e.y) / d;
  const rage = e.final && e.hp < e.maxHp * 0.5 ? 1 : 0; // 최종 보스 2페이즈
  if (rage && !e.raged) { e.raged = true; S.shake = 0.5; sfx('boss'); S.texts.push({ hud: true, y: H * 0.3, t: 1.8, s: `💢 ${e.name} 분노!`, c: '#ff5c6f', big: true }); }
  if (e.stun > 0) { e.stun -= dt; return; }
  e.cd -= dt * S.st.boss; e.cd2 -= dt * S.st.boss; // 뒤 스테이지일수록 보스가 기술을 자주 쓴다
  if (e.state === 'aim') { // 돌진 예고: 방향을 고정하고 선을 보여 준다
    e.st -= dt; if (e.st <= 0) { e.state = 'dash'; e.st = 0.55; }
    return;
  }
  const dash = (wait = 0.9) => { e.state = 'aim'; e.st = wait; e.ang = Math.atan2(p.y - e.y, p.x - e.x); };
  const cast = (n, kind) => { e.state = 'cast'; e.st = 0.8; e.castN = n; e.castKind = kind; };
  if (e.state === 'dash') {
    e.x += Math.cos(e.ang) * 640 * dt; e.y += Math.sin(e.ang) * 640 * dt; e.st -= dt;
    if (e.st <= 0) { if (e.dashes > 0) { e.dashes--; dash(0.55); } else e.state = 'chase'; } // 연속 돌진은 다시 조준한다
    return;
  }
  if (e.state === 'cast') {
    e.st -= dt; if (e.st > 0) return;
    e.state = 'chase'; sfx('shoot');
    if (e.castKind === 'fan') { const a = Math.atan2(p.y - e.y, p.x - e.x); for (let i = 0; i < e.castN; i++) shootAt(e, 160, e.dmg * 0.7, a + (i - (e.castN - 1) / 2) * 0.24); } // 플레이어 쪽 부채꼴
    else if (e.castKind === 'spiral') { e.spin = rage ? 3 : 2.2; e.spinA = Math.random() * 6.283; e.spinT = 0; } // 소용돌이 시작
    else { const off = Math.random() * 6; radial(e, e.castN, 150 + rage * 30, off); if (e.castKind === 'echo') { e.echoT = 0.45; e.echoOff = off + 3.1416 / e.castN; } }
    return;
  }
  const zone = (x, y, r, t, dmg) => S.zones.push({ x, y, r, t, t0: t, dmg });
  const walk = k => { e.x += ux * e.speed * k * dt; e.y += uy * e.speed * k * dt; };
  if (e.k === 'sifu') { // 비룡권 3연타(짧은 돌진 셋) → 쌍절곤 회오리(자기 둘레 큰 원) → 날아차기(멀리서 한 번에)
    walk(d > 120 ? 1 : 0.3);
    if (e.cd <= 0) {
      e.mv = ((e.mv || 0) + 1) % 3;
      if (e.mv === 1) { e.cd = 3.4; e.dashes = 2; dash(0.5); }
      else if (e.mv === 2) { e.cd = 3; zone(e.x, e.y, 150, 0.9, e.dmg); zone(e.x, e.y, 235, 1.5, e.dmg); }
      else { e.cd = 3.6; const a = Math.atan2(p.y - e.y, p.x - e.x) + 3.1416, ar = S.arena; if (ar) { e.x = clamp(p.x + Math.cos(a) * 260, ar.x - ar.r + e.r, ar.x + ar.r - e.r); e.y = clamp(p.y + Math.sin(a) * 260, ar.y - ar.r + e.r, ar.y + ar.r - e.r); } puff(e, 10); dash(0.8); sifuSay(2); }
    }
  } else if (e.k === 'bull') {
    walk(1);
    if (e.cd <= 0) { e.cd = 2.5; dash(); }
  } else if (e.k === 'worm') { // 책벌레 여왕: 플레이어 양옆을 조이는 두 줄의 원, 가끔 잔챙이를 낳는다
    walk(1);
    if (e.cd <= 0) { e.cd = 3.2; const a0 = Math.atan2(uy, ux); for (const da of [-0.45, 0.45]) for (let i = 0; i < 4; i++) zone(e.x + Math.cos(a0 + da) * (90 + i * 95), e.y + Math.sin(a0 + da) * (90 + i * 95), 54, 0.75 + i * 0.15, 12); sfx('warn'); }
    if (e.cd2 <= 0) { e.cd2 = 8; for (let i = 0; i < 6; i++) spawnAt(ENEMIES.slime, e.x + Math.cos(i * 1.05) * 70, e.y + Math.sin(i * 1.05) * 70, hpMul() * 0.5).fodder = true; }
  } else if (e.k === 'owl') {
    const want = d > 230 ? 1 : d < 160 ? -1 : 0; // 거리를 두고 맴돈다
    e.x += (ux * want - uy * 0.5) * e.speed * dt; e.y += (uy * want + ux * 0.5) * e.speed * dt;
    if (e.echoT > 0) { e.echoT -= dt; if (e.echoT <= 0) { radial(e, 12, 150, e.echoOff); sfx('shoot'); } } // 탄막은 반 칸 어긋난 둘째 겹이 뒤따른다
    if (e.cd <= 0) { e.cd = 3.4; cast(12, 'echo'); }
    if (e.cd2 <= 0) { e.cd2 = 9; for (let i = 0; i < 4; i++) spawnAt(ENEMIES.bat, e.x + Math.cos(i * 1.57) * 60, e.y + Math.sin(i * 1.57) * 60, hpMul()); }
  } else if (e.k === 'knight') { // 깃펜 기사: 두 번 이어지는 돌진과 부채꼴 탄을 번갈아 쓴다. 코앞에서는 부채꼴을 쏘지 않는다(피할 틈이 없다).
    walk(1);
    if (e.cd <= 0) { e.cd = 3.4; e.alt = !e.alt; if (e.alt || d < 110) { e.dashes = 1; dash(); } else cast(7, 'fan'); }
  } else if (e.k === 'dragon') { // 먹물 용: 소용돌이 탄막과 플레이어를 둘러싸는 원. 분노하면 돌진이 섞인다
    if (e.hold > 0) e.hold -= dt; else walk(e.spin > 0 ? 0.35 : 1); // 원을 깔아 둔 동안은 다가오지 않는다(가운데가 안전지대)
    if (e.spin > 0) {
      e.spin -= dt; e.spinT -= dt;
      if (e.spinT <= 0) { e.spinT = 0.16; e.spinA += 0.36; const arms = rage ? 3 : 2; for (let i = 0; i < arms; i++) shootAt(e, 135, e.dmg * 0.45, e.spinA + i / arms * 6.283); }
    } else if (e.cd <= 0) { e.cd = rage ? 4.6 : 5.2; if (rage && !(e.hold > 0) && Math.random() < 0.35) dash(); else cast(0, 'spiral'); }
    if (e.cd2 <= 0 && d > 150) { e.cd2 = rage ? 3.4 : 5.5; e.hold = 1.2; const n = 5, off = Math.random() * 6.283; for (let i = 0; i < n; i++) zone(p.x + Math.cos(off + i / n * 6.283) * 150, p.y + Math.sin(off + i / n * 6.283) * 150, 62, 1.15, 16); } // 가운데는 안전하다
  } else {
    walk(1);
    if (e.cd <= 0) { e.cd = rage ? 2.6 : 3.4; if (Math.random() < 0.4) dash(); else cast(rage ? 16 : 12); }
    if (e.cd2 <= 0) { e.cd2 = rage ? 2.2 : 4.5; for (let i = 0; i < (rage ? 3 : 1); i++) zone(p.x + (i ? (Math.random() - .5) * 260 : 0), p.y + (i ? (Math.random() - .5) * 260 : 0), 74, 1.1, 16); }
  }
}

// 체력이 바닥났으면 쓰러지는 연출을 시작한다(1초 뒤 결과 화면). 이긴 것으로 치던 것도 취소한다.
function fallen() {
  const p = S.p; if (p.hp > 0) return false;
  if (S.revive) { // 상점: 불사조 깃털
    S.revive = 0; p.hp = Math.round(p.maxHp * 0.25); p.inv = 2; S.eb.length = 0; S.shake = 0.5; S.stop = 0.25; sfx('levelup');
    for (const o of S.enemies) if (!o.boss && Math.hypot(o.x - p.x, o.y - p.y) < 260) { o.kb = 420; hit(o, p.dmg * 4 + 10); }
    S.fx.push({ x: p.x, y: p.y, ring: 260, t: 0.5, c: '#ffb84a' }); S.upFx = { t: 1.4, t0: 1.4, c: '#ffb84a', evo: true };
    S.texts.push({ hud: true, pop: true, y: H * 0.3, t: 2, t0: 2, s: '🪶 불사조 깃털!', c: '#ffb84a', big: true }); return false;
  }
  p.hp = 0; S.won = 0; S.quizIn = 0; if (S.bot) { end(false); return true; }
  S.dying = 1; S.shake = 0.4; S.stop = 0.2; sfx('hurt'); puff({ x: p.x, y: p.y, c: '#e8f0ff' }, 16); S.eb.length = 0; S.zones.length = 0;
  S.texts.push({ hud: true, y: H * 0.3, t: 1, s: '쓰러졌다…', c: '#ff7b8a', big: true }); return true;
}
function update(dt) {
  const p = S.p;
  if (S.over) return;
  if (S.dying) { S.dying -= dt; stepFx(dt * 0.5); if (S.dying <= 0) end(false); return; }
  if (S.won) { // 승리 연출: 보석이 모두 날아와 쌓인다
    S.won -= dt; S.enemies = S.enemies.filter(e => e.hp > 0); stepFx(dt);
    for (const m of S.gems) { const d = Math.hypot(p.x - m.x, p.y - m.y) || 1, v = 900 * dt; if (d < v + 16) { m.dead = true; S.score += 1; sfx('gem', 50); } else { m.x += (p.x - m.x) / d * v; m.y += (p.y - m.y) / d * v; } }
    S.gems = S.gems.filter(m => !m.dead);
    if (S.won <= 0) end(true); return;
  }
  S.time += dt; if (S.calm > 0) S.calm -= dt;
  director(dt);

  let dx, dy;
  if (S.bot) [dx, dy] = S.bot();
  else {
    dx = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
    dy = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
    if (touch.id !== null && Math.hypot(touch.dx, touch.dy) > 8) { dx = touch.dx; dy = touch.dy; }
    else if (pad.dx || pad.dy) { dx = pad.dx; dy = pad.dy; }
  }
  if ((dx || dy) && !S.bot) S.movedT = (S.movedT || 0) + dt;
  p.moving = !!(dx || dy);
  if (dx || dy) { const l = Math.hypot(dx, dy); p.x += dx / l * p.speed * dt; p.y += dy / l * p.speed * dt; p.walk += dt * 12; if (Math.abs(dx) > 0.01) p.face = dx > 0 ? 1 : -1; }
  if (S.arena) { const a = S.arena, d = Math.hypot(p.x - a.x, p.y - a.y); if (d > a.r - p.r) { p.x = a.x + (p.x - a.x) / d * (a.r - p.r); p.y = a.y + (p.y - a.y) / d * (a.r - p.r); } }
  p.inv -= dt; if (S.fever > 0) S.fever -= dt;
  if (S.surge > 0) S.surge -= dt;
  if (S.freeze > 0) S.freeze -= dt;
  if (p.regen && p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + dt * 0.6); // 체력 최종 진화: 초당 0.6 재생
  if (S.spinT > 0) { S.spinT -= dt; S.spinA = (S.spinA || 0) + dt * 9; }
  if (S.trailT > 0) { S.trailT -= dt; if (dx || dy) S.fx.push({ x: p.x + (Math.random() - .5) * 14, y: p.y + 10 + (Math.random() - .5) * 20, vx: 0, vy: 0, t: 0.35, c: '#8ef0a0' }); }

  let nearest = null, nd = 1e9;
  const es = S.enemies, far = viewR() + 260;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    let d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    if (e.boss) {
      bossAI(e, dt);
      const a = S.arena, bd = a ? Math.hypot(e.x - a.x, e.y - a.y) : 0;
      if (a && bd > a.r - e.r) { e.x = a.x + (e.x - a.x) / bd * (a.r - e.r); e.y = a.y + (e.y - a.y) / bd * (a.r - e.r); if (e.state === 'dash') e.st = 0; }
    } else {
      if (d > far) { const a = Math.random() * 6.283; e.x = p.x + Math.cos(a) * viewR(); e.y = p.y + Math.sin(a) * viewR(); d = viewR(); } // 멀어진 적은 화면 밖 근처로 다시 온다
      let sp = S.freeze > 0 ? Math.min(0, -e.kb) : e.speed - e.kb; if (e.chill > 0) { e.chill -= dt; if (sp > 0) sp *= S.p.frostX ? 0.2 : 0.5; } e.kb = Math.max(0, e.kb - 700 * dt);
      if (e.ranged && sp > 0) { // 거리를 유지하며 쏜다
        if (d < 230) sp = -sp * 0.6; else if (d < 290) sp = 0;
        e.cd -= dt;
        if (e.cd <= 0 && d < 360) { e.cd = 2.8; shootAt(e, 165, e.dmg + S.time / 60, Math.atan2(p.y - e.y, p.x - e.x)); }
      }
      e.x += (p.x - e.x) / d * sp * dt; e.y += (p.y - e.y) / d * sp * dt;
    }
    for (let j = i + 1; j < es.length; j++) { // 서로 겹치지 않게 밀어낸다
      const o = es[j], ox = o.x - e.x, oy = o.y - e.y, min = (e.r + o.r) * 0.8, q = ox * ox + oy * oy;
      if (q < min * min) { const od = Math.sqrt(q) || 1, push = (min - od) / 2, a = e.boss ? 0 : 1, b = o.boss ? 0 : 1; e.x -= ox / od * push * a; e.y -= oy / od * push * a; o.x += ox / od * push * b; o.y += oy / od * push * b; }
    }
    e.flash -= dt; e.oc -= dt;
    d = Math.hypot(p.x - e.x, p.y - e.y);
    if (d < nd) { nd = d; nearest = e; }
    if (d < p.r + e.r) hurt(e.dmg);
    if (p.orbit && e.oc <= 0) for (let k = 0; k < p.orbit; k++) { // 회전하는 책
      const R = p.storm ? 132 : 76, a = S.time * 3.2 + (S.spinA || 0) + k * 6.283 / p.orbit, bx = p.x + Math.cos(a) * R, by = p.y + Math.sin(a) * R;
      if (Math.hypot(bx - e.x, by - e.y) < e.r + (p.storm ? 26 : 14)) { hit(e, (p.dmg + 1) * (p.storm ? 2 : 1) * (p.orbitX || 1)); e.oc = 0.35; if (!e.boss) e.kb = 140; break; }
    }
  }
  if (fallen()) return;

  if (p.rain) { // 진화: 유성우. 화면에 보이는 적을 골라 떨어뜨린다. 피해는 유성이 땅에 닿는 순간 들어간다(stepFx).
    S.rainT = (S.rainT || 0) - dt;
    if (S.rainT <= 0) {
      const cx = S.camX == null ? p.x : S.camX, cy = S.camY == null ? p.y : S.camY, sb = spellBtn();
      const seen = es.filter(o => o.hp > 0 && Math.abs(o.x - cx) < W / 2 - 50 && o.y - cy > -H / 2 + 150 && o.y - cy < H / 2 - 120 && Math.hypot(o.x - cx + W / 2 - sb.x, o.y - cy + H / 2 - sb.y) > sb.r + 70);
      if (seen.length) {
        S.rainT = 0.8;
        const mobs = seen.filter(o => !o.boss), pool = mobs.length ? mobs : seen; // 잡몹이 있으면 잡몹에게, 보스에게는 한 번에 한 발만
        for (let k = 0; k < (mobs.length ? 3 : 1); k++) { const tg = pool[Math.floor(Math.random() * pool.length)]; S.fx.push({ x: tg.x, y: tg.y, met: 1, t: 0.3 + k * 0.08, t0: 0.3 + k * 0.08, c: '#ffd75e' }); }
      }
    }
  }
  S.fireT -= dt;
  if (S.fireT <= 0 && nearest && nd < Math.min(W, H) * 0.62 + 120) {
    S.fireT = p.rate * (S.fever > 0 ? 0.5 : 1); sfx('shoot', 70);
    const bs = S.boss, tg = bs && Math.hypot(bs.x - p.x, bs.y - p.y) < 420 && nd > 90 ? bs : nearest; // 코앞의 적이 아니면 보스를 먼저 노린다
    const a = Math.atan2(tg.y - p.y, tg.x - p.x);
    for (let i = 0; i < p.shots; i++) {
      const b = a + (i - (p.shots - 1) / 2) * 0.2;
      S.bullets.push({ x: p.x, y: p.y, vx: Math.cos(b) * 480, vy: Math.sin(b) * 480, pierce: p.pierce, hit: new Set(), t: 1.3 });
    }
  }
  for (const b of S.bullets) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.t -= dt;
    if (b.t <= 0) b.dead = true;
    for (const e of es) {
      if (b.dead) break;
      const bx = b.x - e.x, by = b.y - e.y, br = e.r + (p.lance ? 13 : 7);
      if (bx * bx + by * by < br * br && e.hp > 0 && !b.hit.has(e)) {
        hit(e, p.lance ? p.dmg * 1.5 : p.dmg); b.hit.add(e); if (!e.boss) e.kb = 90;
        if (p.aoe) { // 폭발탄
          crack(e); const R = 34 + p.aoe * 16; S.fx.push({ x: b.x, y: b.y, ring: R, t: 0.22, c: '#ffe27a' });
          for (const o of es) if (o !== e && o.hp > 0 && Math.hypot(b.x - o.x, b.y - o.y) < R + o.r) { crack(o); hit(o, p.dmg * (p.aoeX || 0.6)); }
        }
        if (b.pierce-- <= 0) b.dead = true;
      }
    }
  }
  S.bullets = S.bullets.filter(b => !b.dead);
  weapons(dt, nearest);
  if (S.boss && S.boss.guest) { S.guestT -= dt; if (S.guestT <= 0) sifuDone(S.boss, false); }
  if (p.nun) { // 쌍절곤: 1.5초마다 몸 둘레를 휩쓴다
    S.nunT = (S.nunT || 0) - dt;
    if (S.nunT <= 0 && nearest && nd < 150) { S.nunT = 1.5; S.nunFx = 0.3; for (const o of S.enemies) if (o.hp > 0 && Math.hypot(o.x - p.x, o.y - p.y) < 125 + o.r) { hit(o, p.dmg * 2.5 + 3); if (!o.boss) o.kb = 260; } }
  }
  S.enemies = es.filter(e => e.hp > 0);

  for (const b of S.eb) { // 적의 탄
    if (p.orbit && b.t > 0) for (let k = 0; k < p.orbit; k++) { // 회전하는 책이 탄을 막아 낸다
      const R = p.storm ? 132 : 76, a = S.time * 3.2 + (S.spinA || 0) + k * 6.283 / p.orbit, bx = p.x + Math.cos(a) * R, by = p.y + Math.sin(a) * R;
      if (Math.hypot(bx - b.x, by - b.y) < b.r + (p.storm ? 30 : 18)) { b.t = 0; if (S.fx.length < 200) for (let i = 0; i < 4; i++) { const q = Math.random() * 7; S.fx.push({ x: b.x, y: b.y, vx: Math.cos(q) * 90, vy: Math.sin(q) * 90, t: 0.3, c: '#c9a0ff' }); } S.fx.push({ x: b.x, y: b.y, ring: 22, t: 0.25, c: '#c9a0ff' }); sfx('block'); break; }
    }
    if (b.t <= 0) continue;
    b.x += b.vx * dt; b.y += b.vy * dt; b.t -= dt;
    if (Math.hypot(b.x - p.x, b.y - p.y) < b.r + p.r - 3) { hurt(b.dmg); b.t = 0; }
  }
  S.eb = S.eb.filter(b => b.t > 0);
  for (const z of S.zones) { // 바닥 장판: 예고 뒤 폭발
    z.t -= dt;
    if (z.t <= 0) { if (Math.hypot(z.x - p.x, z.y - p.y) < z.r + p.r) hurt(z.dmg); S.fx.push({ x: z.x, y: z.y, ring: z.r, t: 0.3, c: '#ff5c6f' }); }
  }
  S.zones = S.zones.filter(z => z.t > 0);
  const frostR = p.frost ? frostSize(p) : 0;
  for (const q of S.pools) {
    const pd = Math.hypot(q.x - p.x, q.y - p.y);
    // 서리 장판에 닿은 독은 서서히 얼어붙다가 부서져 사라진다(1.6초). 반쯤 얼면 더는 아프지 않다.
    if (frostR && pd < frostR + q.r) { q.ice = (q.ice || 0) + dt / 1.6; q.t = Math.max(q.t, 0.6); if (q.ice >= 1) { q.t = 0; for (let i = 0; i < 7; i++) { const a = Math.random() * 7, v = 50 + Math.random() * 90; S.fx.push({ x: q.x, y: q.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0.4, c: '#c8f4ff' }); } S.fx.push({ x: q.x, y: q.y, ring: q.r, t: 0.3, c: '#a8f0ff' }); continue; } }
    else q.t -= dt;
    if (!(q.ice > 0.5) && q.t0 - q.t > 0.5 && pd < q.r + p.r * 0.5) hurt(4 + S.time / 90); // 생긴 지 0.5초 뒤부터 아프다
  }
  S.pools = S.pools.filter(q => q.t > 0);
  if (fallen()) return; // 탄이나 장판에 맞아 쓰러졌으면 상자·레벨업으로 넘어가지 않는다

  const xpMul = (1 + meta.up.xp * 0.08) * 0.72; // 적이 많아진 만큼 보석 하나의 경험치는 줄였다
  for (const m of S.gems) {
    const d = Math.hypot(p.x - m.x, p.y - m.y);
    if ((d < p.magnet || m.pull) && d > 1) { m.pull = true; m.x += (p.x - m.x) / d * 420 * dt; m.y += (p.y - m.y) / d * 420 * dt; }
    if (d < p.r + 12) { m.dead = true; S.xp += m.v * xpMul; sfx('gem', 50); if (S.st.star && (S.starN = (S.starN || 0) + 1) % 5 === 0 && S.rockets.length < 14) S.rockets.push({ x: p.x, y: p.y - 20, tg: null, a: -1.57 + (Math.random() - 0.5) * 2, v: 200, t: 2.5, star: true }); }
    else if (d > 1500) m.dead = true;
  }
  S.gems = S.gems.filter(m => !m.dead);
  for (const it of S.items) { it.t -= dt; if (Math.hypot(p.x - it.x, p.y - it.y) < 38) { it.t = 0; useItem(it); } }
  S.items = S.items.filter(it => it.t > 0);
  if (S.time >= S.lockT && !S.boss && !S.warn && !S.won && S.time > (S.bossFree || 0) - 15 && S.xp < S.need && !S.chests.some(c => c.lock)) { // 잠긴 상자는 가끔, 한 번에 하나만. 보스 직후와 레벨업 직전은 피한다
    const w = S.autoQuiz ? S : lockWord();
    if (w) { const a = Math.random() * 7, d = Math.min(W, H) * 0.42; S.chests.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, lock: true, t: 45, w }); S.texts.push({ hud: true, up: true, y: H * 0.3, t: 1.6, t0: 1.6, s: '🔒 잠긴 상자 등장!', c: '#7df0ff', big: true }); S.lockT = S.time + 70 + Math.random() * 25; }
    else S.lockT = S.time + 15; // 쓸 단어가 아직 없다: 조금 뒤에 다시 본다
  }
  for (const c of S.chests) {
    if (c.lock && !S.boss && (c.t -= dt) <= 0) c.dead = true; // 오래 두면 사라진다(보스전 동안은 기다려 준다)
    if (!c.dead && Math.hypot(p.x - c.x, p.y - c.y) < 40) { c.dead = true; if (c.lock) { if (!S.autoQuiz) openLock(c.w); else if (Math.random() < 0.75) chestLoot(true); } else if (S.autoQuiz) chestLoot(); else openChest(); }
  }
  S.chests = S.chests.filter(c => !c.dead);
  stepFx(dt);

  S.lvCd -= dt;
  if (S.xp >= S.need && S.lvCd <= 0 && !S.paused && !S.over && !S.won && !S.warn && !S.boss) { // 보스전과 예고 중에는 미룬다
    if (!S.lvHold && S.xp >= S.need + needAt(S.level + 1)) { S.lvHold = 1; S.lvCd = PACK_WAIT; } // 두 레벨치가 밀렸으면 잠깐 기다렸다가 한 문제로 묶는다(첫 강화는 조금 늦게, 둘째는 조금 일찍: 평균 시점은 따로 받을 때와 같다)
    else {
      const up = () => { S.xp -= S.need; S.level++; S.need = needAt(S.level); };
      up(); S.lvCd = S.time < 120 ? 10 : 8; /* 초반에는 퀴즈가 덜 끼어든다 */ S.lvOwe = 1; sfx('levelup');
      if (S.lvHold && S.xp >= S.need) { up(); S.lvOwe = 2; S.lvCd += PACK_WAIT; }
      S.lvHold = 0;
      burst(); S.texts.push({ hud: true, y: H * 0.36, t: 0.9, s: S.lvOwe > 1 ? 'LEVEL UP! ×2' : 'LEVEL UP!', c: '#ffd75e', big: true });
      if (S.xp >= S.need) S.lvCd = Math.max(S.lvCd, 7); // 그래도 남은 레벨업은 숨 돌릴 틈을 준다
      if (S.autoQuiz) S.autoQuiz('level'); else S.quizIn = 0.4; // 충격파가 터지는 걸 보고 나서 문제가 뜬다
    }
  }
  if (S.quizIn > 0 && !S.paused && !S.over && !S.won && !S.warn) { S.quizIn -= dt; if (S.quizIn <= 0) quiz(); }
}
function stepFx(dt) {
  for (const t of S.texts) { t.t -= dt; if (!t.big && !t.still) t.y -= 34 * dt; }
  S.texts = S.texts.filter(t => t.t > 0);
  for (const f of S.fx) if (f.met && f.t - dt <= 0 && !f.done && !S.dying) { // 유성 착지: 폭발과 피해
    f.done = 1; const p = S.p; S.shake = Math.max(S.shake, 0.05); sfx('boom');
    S.fx.push({ x: f.x, y: f.y, ring: 110, t: 0.4, c: '#ffd75e' }, { x: f.x, y: f.y, ring: 64, t: 0.3, c: '#fff3c4' }, { x: f.x, y: f.y, flash: 96, t: 0.1 });
    for (let i = 0; i < 8; i++) { const a = Math.random() * 7, v = 120 + Math.random() * 220; S.fx.push({ x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0.45, c: i % 2 ? '#ffd75e' : '#ff7b3c' }); }
    for (const o of S.enemies) if (o.hp > 0 && Math.hypot(f.x - o.x, f.y - o.y) < 96 + o.r) hit(o, o.boss ? p.dmg * 1.5 : p.dmg * 3);
  }
  for (const f of S.fx) { f.t -= dt; if (!f.ring && !f.met && !f.flash) { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.92; f.vy *= 0.92; } }
  S.fx = S.fx.filter(f => f.t > 0);
  if (S.upFx && (S.upFx.t -= dt) <= 0) S.upFx = null;
  if (S.nunFx > 0) S.nunFx -= dt;
  S.shake = Math.max(0, S.shake - dt); S.novaT = Math.max(0, S.novaT - dt); S.burstT = Math.max(0, (S.burstT || 0) - dt);
}

// ---------- 그리기 ----------
function raidDraw() { // 활주로 예고 → 편대 통과
  const r = S.raid, dx = Math.cos(r.a), dy = Math.sin(r.a), L = RAID.half, w = RAID.lane + 46;
  g.save(); g.lineCap = 'round';
  if (r.t < 0) { // 화살표가 진행 방향으로 달린다
    const k = 1 + r.t / RAID.lead; g.translate(r.x, r.y); g.rotate(r.a);
    g.globalAlpha = 0.16 * Math.min(1, k * 3); g.fillStyle = '#ffb84a'; g.fillRect(-L, -w, L * 2, w * 2);
    g.globalAlpha = 0.75 * Math.min(1, k * 3); g.strokeStyle = '#ffd75e'; g.lineWidth = 4; g.beginPath(); g.moveTo(-L, -w); g.lineTo(L, -w); g.moveTo(-L, w); g.lineTo(L, w); g.stroke();
    g.lineWidth = 9; g.beginPath(); for (let x = -L + (k * 240) % 120; x < L; x += 120) { g.moveTo(x - 22, -30); g.lineTo(x, 0); g.lineTo(x - 22, 30); } g.stroke();
  } else for (const [b, l] of [[95, -RAID.lane], [95, RAID.lane], [0, 0]]) { // 앞에 한 대, 뒤에 두 대
    const x = r.x + dx * (r.d - b) - dy * l, y = r.y + dy * (r.d - b) + dx * l - 46;
    shadow(x, y + 92, 24);
    for (const [len, lw, c, al] of [[210, 22, '#ff7b3c', 0.35], [150, 12, '#ffd75e', 0.7], [80, 5, '#ffffff', 0.95]]) { g.globalAlpha = al; g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x - dx * len, y - dy * len); g.lineTo(x, y); g.stroke(); }
    g.globalAlpha = 1; glow(x, y, 46, '#ffb84a', 0.35); sprite('w_drone', x, y, 92, dx < 0);
  }
  g.restore();
}
function sprite(k, x, y, size, flip, flash, outline, pose) { // pose: [가로 배율, 세로 배율, 기울기] — 발을 축으로 늘이고 기울인다
  const base = IMG[k];
  if (!base) { g.fillStyle = '#f0f'; g.fillRect(x - 10, y - 10, 20, 20); return; }
  let im = flash ? tinted(k, '#ffffff') : outline ? outlined(k, outline) : base; const s = size * im.width / base.width;
  if (flip) im = flipped(im);
  if (!pose) { g.drawImage(im, Math.round(x) - s / 2, Math.round(y) - s / 2, s, s); return; }
  if (!pose[2]) { const w = s * pose[0], h = s * pose[1], fy0 = size * 0.4; g.drawImage(im, Math.round(x) - w / 2, Math.round(y) + fy0 - (s / 2 + fy0) * pose[1], w, h); return; } // 기울기가 없으면 변환 없이 늘여 그린다
  const fy = size * 0.4, c = Math.cos(pose[2]), n = Math.sin(pose[2]); // 발 높이를 축으로
  g.setTransform(DPR_T[0] * c * pose[0], DPR_T[0] * n * pose[0], -DPR_T[3] * n * pose[1], DPR_T[3] * c * pose[1], DPR_T[0] * Math.round(x) + DPR_T[4], DPR_T[3] * (Math.round(y) + fy) + DPR_T[5]);
  g.drawImage(im, -s / 2, -s / 2 - fy, s, s);
  g.setTransform(DPR_T[0], 0, 0, DPR_T[3], DPR_T[4], DPR_T[5]);
}
const DPR_T = [1, 0, 0, 1, 0, 0]; // 그리기 시작할 때의 변환(화면 배율과 카메라)을 적어 둔다
function keepT() { const m = g.getTransform(); DPR_T[0] = m.a; DPR_T[3] = m.d; DPR_T[4] = m.e; DPR_T[5] = m.f; }
// 걷는 움직임: 발을 번갈아 내딛는 그림을 바꿔 끼우고, 살짝 튀기고 기울인다
function heroDraw(now) {
  const p = S.p, a = p.walk, mv = p.moving && !S.paused;
  const pose = mv ? [1, 1, p.face * 0.05] : [1 + Math.sin(now / 320) * 0.02, 1 - Math.sin(now / 320) * 0.03, 0], st = Math.sin(a * 0.5);
  sprite(mv && st > 0.3 && IMG.hero_w1 ? 'hero_w1' : mv && st < -0.3 && IMG.hero_w2 ? 'hero_w2' : 'hero', p.x, p.y - 4 - (mv ? Math.abs(st) * 5 : 0), 80, p.face < 0, false, '#5ee0ff', pose);
}
const FLYER = { bat: 1, owl: 1, boss: 1, dragon: 1 };
const POSE = [1, 1, 0], POSE_R = [0, POSE, false], STILL = [0, null, false]; // 매 프레임 새 배열을 만들지 않는다(받는 쪽은 곧바로 꺼내 쓴다)
function mobPose(e, t) {
  if (e.stun > 0 || S.freeze > 0) return STILL; // 얼거나 기절하면 굳는다
  const lean = LOW || S.enemies.length > 110 ? 0 : 1; // 화면이 꽉 차면 기울임은 뺀다
  if (FLYER[e.k]) { const a = t * 6 + e.ph, f = Math.sin(a * 2.4); POSE[0] = 1 + f * (e.boss ? 0.03 : 0.09); POSE[1] = 1 - f * (e.boss ? 0.02 : 0.05); POSE[2] = Math.sin(a * 0.5) * 0.06 * lean; POSE_R[0] = Math.sin(a) * 5 - 8; POSE_R[2] = f < 0; return POSE_R; }
  const a = t * (e.k === 'slime' ? 6 : 8) + e.ph, q = Math.sin(a * 2), k = e.boss ? 0.5 : 1; POSE_R[0] = -Math.abs(Math.sin(a)) * 5 * k; POSE_R[2] = e.k === 'slime' ? q < 0 : Math.sin(a) > 0;
  if (e.k === 'slime' || e.k === 'worm') { POSE[0] = 1 - q * 0.13 * k; POSE[1] = 1 + q * 0.16 * k; POSE[2] = 0; } // 말랑하게 눌렸다 늘어난다
  else { POSE[0] = 1 - q * 0.05 * k; POSE[1] = 1 + q * 0.07 * k; POSE[2] = Math.sin(a) * 0.09 * k * lean; } // 뒤뚱뒤뚱
  return POSE_R;
}
// 좌우로 뒤집은 그림은 한 번만 만든다
const flipCache = new Map();
function flipped(im) {
  let c = flipCache.get(im);
  if (!c) { c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.translate(im.width, 0); x.scale(-1, 1); x.drawImage(im, 0, 0); flipCache.set(im, c); }
  return c;
}
// 그림자: 타원을 매번 그리지 않고 미리 그린 한 장을 늘려 찍는다
let shadowIm;
function shadow(x, y, w) {
  if (!shadowIm) { shadowIm = document.createElement('canvas'); shadowIm.width = 64; shadowIm.height = 24; const c = shadowIm.getContext('2d'); c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(32, 12, 32, 12, 0, 0, 7); c.fill(); }
  g.drawImage(shadowIm, x - w, y - w * 0.35, w * 2, w * 0.7);
}
function cover(im, a) { const s = Math.max(W / im.width, H / im.height), w = im.width * s, h = im.height * s; g.globalAlpha = a; g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); g.globalAlpha = 1; }
function ground(cx, cy) { // 좌우·상하로 뒤집어 가며 이어 붙여 끝없는 바닥을 만든다
  const raw = IMG[S.st.bg] || IMG.ground;
  if (!raw) { g.fillStyle = '#16213a'; g.fillRect(0, 0, W, H); return; }
  const key = (S.st.bg || 'ground') + (S.st.dim || 0);
  if (ground.key !== key) { // 화려한 바닥은 눌러서 적이 묻히지 않게, 그리고 전체를 살짝 밝게
    const c = document.createElement('canvas'); c.width = raw.width; c.height = raw.height; const x = c.getContext('2d'); x.drawImage(raw, 0, 0);
    if (S.st.dim) { x.fillStyle = 'rgba(6,8,20,' + S.st.dim + ')'; x.fillRect(0, 0, c.width, c.height); }
    x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgb(22,26,40)'; x.fillRect(0, 0, c.width, c.height);
    ground.im = c; ground.key = key;
  }
  const im = ground.im, tw = im.width, th = im.height;
  for (let i = Math.floor(cx / tw); i * tw < cx + W; i++) for (let j = Math.floor(cy / th); j * th < cy + H; j++) {
    g.save(); g.translate(Math.round(i * tw - cx) + (i & 1 ? tw : 0), Math.round(j * th - cy) + (j & 1 ? th : 0)); g.scale(i & 1 ? -1 : 1, j & 1 ? -1 : 1); g.drawImage(im, 0, 0, tw + 1, th + 1); g.restore();
  }
}
function glow(x, y, r, color, a) { if (LOW) return; g.globalAlpha = a; g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1; }
const BODY_FONT = '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', DISP_FONT = '"Black Han Sans", ' + BODY_FONT;
function F(px) { return px >= 24 ? px + 'px ' + DISP_FONT : '700 ' + px + 'px ' + BODY_FONT; }
const stampCache = new Map();
function stamp(s, x, y, color, px) {
  const id = s + color + px + '@' + Q;
  let c = stampCache.get(id);
  if (!c) {
    if (stampCache.size > 400) stampCache.clear();
    const font = F(px); g.font = font; const w = Math.ceil(g.measureText(s).width) + 10, h = px + 12;
    c = document.createElement('canvas'); c.width = Math.ceil(w * Q); c.height = Math.ceil(h * Q); c.w = w; c.h = h;
    const x2 = c.getContext('2d'); x2.scale(Q, Q); x2.font = font; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.lineWidth = 4; x2.strokeStyle = 'rgba(0,0,0,.85)'; x2.strokeText(s, w / 2, h / 2); x2.fillStyle = color; x2.fillText(s, w / 2, h / 2);
    stampCache.set(id, c);
  }
  g.drawImage(c, x - c.w / 2, y - c.h / 2, c.w, c.h);
}
// 방금 맞힌 단어를 화면 위쪽 고정 자리에 크게 찍는다: 글자가 차례로 떨어지며 흰빛으로 번쩍 → 금색, 한 박자 뒤에 뜻
function gotDraw(now) {
  const q = S.gotShow; if (!q || S.dying) return;
  const full = q.full && !LOW, dur = q.full ? 2000 : 1100, t = now - q.t0; if (t > dur || t < 0) { S.gotShow = null; return; }
  const en = q.w.en, y0 = H * 0.22, out = Math.max(0, (t - (dur - 400)) / 400), rise = -out * 10;
  let px = 34; g.font = F(px); const maxW = W * 0.8, w0 = g.measureText(en).width; if (w0 > maxW) { px = Math.max(20, Math.floor(px * maxW / w0)); g.font = F(px); }
  g.textAlign = 'left'; g.globalAlpha = 1 - out;
  const tw = g.measureText(en).width, back = k => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2); // easeOutBack
  const sc = 1 + 0.8 * (1 - back(Math.min(1, t / 180))), gap = full ? Math.min(30, 240 / en.length) : 0;
  const fill = t < 180 ? '#ffffff' : t < 260 ? '#fff6cf' : '#ffd75e';
  g.save(); g.translate(W / 2, y0 + rise); g.scale(sc, sc); g.lineJoin = 'round';
  let x = -tw / 2;
  for (let i = 0; i < en.length; i++) {
    const c = en[i], k = full ? Math.min(1, Math.max(0, (t - i * gap) / 150)) : 1, cw = g.measureText(c).width;
    if (k > 0) { const dy = -12 * (1 - k); g.globalAlpha = (1 - out) * k; g.lineWidth = 9; g.strokeStyle = 'rgba(255,123,60,.6)'; g.strokeText(c, x, dy); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.9)'; g.strokeText(c, x, dy); g.fillStyle = fill; g.fillText(c, x, dy); }
    x += cw;
  }
  g.restore(); g.textAlign = 'center';
  if (full && t > 180 && t < 520) { const k = (t - 180) / 340; g.globalAlpha = (1 - k) * (1 - out); g.fillStyle = '#fff3a8'; for (let i = 0; i < 8; i++) { const sd = i < 4 ? -1 : 1, a = (i % 4 - 1.5) * 0.5; g.fillRect(W / 2 + sd * (tw / 2 + 6 + k * 34 * Math.cos(a)) - 2, y0 - px * 0.35 + Math.sin(a) * k * 34 - 2, 4, 4); } } // 양 끝에서 튀는 불티
  if (t > 350) { const k = Math.min(1, (t - 350) / 150); g.globalAlpha = k * (1 - out); label(q.w.ko, W / 2, y0 + rise + 28 + 8 * (1 - k), '#fff', F(19)); } // 뜻은 한 박자 늦게: 그 사이에 먼저 떠올리게
  g.globalAlpha = 1;
}
function label(s, x, y, color, font) { g.font = font; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y); }
function arrow(tx, ty, color, mark) { // 화면 밖 목표를 가리키는 화살표
  const p = S.p, a = Math.atan2(ty - p.y, tx - p.x), m = 46, x = clamp(W / 2 + Math.cos(a) * 1e4, m, W - m), y = clamp(H / 2 + Math.sin(a) * 1e4, m + 70, H - m - 60);
  const k = Math.min((x - W / 2) / (Math.cos(a) * 1e4 || 1), (y - H / 2) / (Math.sin(a) * 1e4 || 1));
  const ax = W / 2 + Math.cos(a) * 1e4 * Math.abs(k), ay = H / 2 + Math.sin(a) * 1e4 * Math.abs(k);
  g.save(); g.translate(clamp(ax, m, W - m), clamp(ay, m + 70, H - m - 60)); g.rotate(a); g.fillStyle = color; g.beginPath(); g.moveTo(16, 0); g.lineTo(-10, -11); g.lineTo(-10, 11); g.fill(); g.restore();
  g.font = F(18); g.fillStyle = '#fff'; g.fillText(mark, clamp(ax, m, W - m) - Math.cos(a) * 26, clamp(ay, m + 70, H - m - 60) - Math.sin(a) * 26);
}

const byY = (a, b) => a.y - b.y;
function draw(now) {
  g.setTransform(Q, 0, 0, Q, 0, 0);
  if (!S) { // 타이틀 배경
    if (IMG.title) cover(IMG.title, 1); else { g.fillStyle = '#16213a'; g.fillRect(0, 0, W, H); }
    g.fillStyle = 'rgba(6,8,20,.5)'; g.fillRect(0, 0, W, H);
    return;
  }
  const p = S.p, t = S.time;
  const sh = Math.min(S.shake, 0.3) * 20, ar = S.arena, tx = ar ? ar.x : p.x, ty = (ar ? (H > W ? clamp(p.y, ar.y - 150, ar.y + 150) : ar.y - 38) : p.y) + (S.paused && H > W && ui.className === 'low' ? H * 0.24 : 0);
  if (S.camX == null || Math.hypot(tx - S.camX, ty - S.camY) > 900) { S.camX = tx; S.camY = ty; }
  S.camX += (tx - S.camX) * (ar ? 0.1 : 0.35); S.camY += (ty - S.camY) * (ar ? 0.1 : 0.35);
  const cx = S.camX - W / 2 + (Math.random() - .5) * sh, cy = S.camY - H / 2 + (Math.random() - .5) * sh;
  ground(cx, cy);
  g.translate(-Math.round(cx), -Math.round(cy)); keepT();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const inView = (o, m) => o.x > cx - m && o.x < cx + W + m && o.y > cy - m && o.y < cy + H + m;

  if (S.arena) { // 보스 결계
    const a = S.arena; g.strokeStyle = `rgba(190,90,255,${0.55 + Math.sin(now / 200) * 0.2})`; g.lineWidth = 6; g.beginPath(); g.arc(a.x, a.y, a.r, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(190,90,255,.18)'; g.lineWidth = 22; g.beginPath(); g.arc(a.x, a.y, a.r + 10, 0, 7); g.stroke();
  }
  for (const z of S.zones) { // 장판 예고: 붉은 원이 차오른다
    const k = clamp(1 - z.t / (z.t0 || 1.1), 0, 1); g.fillStyle = 'rgba(255,60,80,.18)'; g.beginPath(); g.arc(z.x, z.y, z.r, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,60,80,.4)'; g.beginPath(); g.arc(z.x, z.y, z.r * k, 0, 7); g.fill();
    g.strokeStyle = '#ff5c6f'; g.lineWidth = 3; g.beginPath(); g.arc(z.x, z.y, z.r, 0, 7); g.stroke();
  }
  for (const e of S.enemies) if (e.boss && e.state === 'aim') { // 돌진 예고 선
    g.strokeStyle = `rgba(255,80,80,${0.35 + (0.8 - e.st) * 0.6})`; g.lineWidth = e.r * 1.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(e.x + Math.cos(e.ang) * 352, e.y + Math.sin(e.ang) * 352); g.stroke(); g.lineCap = 'butt';
  }
  for (const m of S.gems) { // 보석
    if (!inView(m, 20)) continue;
    const y = m.y + Math.sin(t * 5 + m.x) * 2, big = m.v > 1, s = big ? 9 : 6, c = big ? (S.st.star ? '#7dffb0' : '#ffd75e') : '#5ee0ff';
    glow(m.x, y, s + 5, c, 0.22);
    g.fillStyle = c; g.beginPath(); g.moveTo(m.x, y - s); g.lineTo(m.x + s * 0.7, y); g.lineTo(m.x, y + s); g.lineTo(m.x - s * 0.7, y); g.fill();
    g.fillStyle = '#fff'; g.fillRect(m.x - 2, y - s * 0.5, 2, 2);
  }
  if (p.frost) { // 서리 장판
    const R = frostSize(p), gr = g.createRadialGradient(p.x, p.y + 10, R * 0.2, p.x, p.y + 10, R);
    gr.addColorStop(0, 'rgba(168,240,255,0.05)'); gr.addColorStop(0.8, 'rgba(168,240,255,0.2)'); gr.addColorStop(1, 'rgba(168,240,255,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(p.x, p.y + 10, R, R * 0.92, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(210,250,255,0.55)'; g.lineWidth = 2; g.setLineDash([6, 10]); g.lineDashOffset = -now / 60; g.beginPath(); g.ellipse(p.x, p.y + 10, R * 0.94, R * 0.86, 0, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 6 + p.frost * 2; i++) { const a = i * 2.4 + now / 900, rr = R * (0.25 + (i * 0.37 + now / 2600) % 0.7); g.fillRect(p.x + Math.cos(a) * rr - 1.5, p.y + 10 + Math.sin(a) * rr * 0.9 - 1.5, 3, 3); }
  }
  for (const q of S.pools) { // 독 웅덩이: 보글거리는 보라색
    if (q.ice) { // 얼어 가는 독: 보라색이 얼음빛으로 바뀌고 가장자리부터 하얗게 언다
      const c = Math.min(1, q.ice);
      g.globalAlpha = 0.55 * (1 - c); g.fillStyle = '#7b2fd0'; g.beginPath(); g.ellipse(q.x, q.y, q.r, q.r * 0.8, 0, 0, 7); g.fill();
      g.globalAlpha = 0.15 + c * 0.35; g.fillStyle = '#bfefff'; g.beginPath(); g.ellipse(q.x, q.y, q.r, q.r * 0.8, 0, 0, 7); g.fill();
      g.globalAlpha = 0.6 + c * 0.4; g.strokeStyle = '#fff'; g.lineWidth = 1 + c * 2; g.stroke();
      g.beginPath(); for (let i = 0; i < 3; i++) { const a = i * 2.09 + q.x; g.moveTo(q.x, q.y); g.lineTo(q.x + Math.cos(a) * q.r * c, q.y + Math.sin(a) * q.r * 0.8 * c); } g.lineWidth = 1.5; g.stroke(); // 금
      g.globalAlpha = 1; continue;
    }
    const k = Math.min(1, (q.t0 - q.t) * 2) * Math.min(1, q.t), wob = 1 + Math.sin(now / 160 + q.x) * 0.06;
    g.globalAlpha = 0.55 * k; g.fillStyle = '#7b2fd0'; g.beginPath(); g.ellipse(q.x, q.y, q.r * wob, q.r * 0.8 * wob, 0, 0, 7); g.fill();
    g.globalAlpha = 0.9 * k; g.strokeStyle = '#d58cff'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#e9c4ff'; for (let i = 0; i < 3; i++) { const bt = (now / 700 + i * 0.37 + q.y * 0.01) % 1; g.globalAlpha = (1 - bt) * k; g.beginPath(); g.arc(q.x + Math.sin(i * 2.1 + q.x) * q.r * 0.5, q.y - bt * 14 + Math.cos(i * 1.7) * q.r * 0.3, 3, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }
  for (const it of S.items) if (it.t > 4 || Math.floor(now / 120) % 2) { glow(it.x, it.y, 30 + Math.sin(now / 130) * 5, ITEMS[it.k].c, 0.35); sprite('it_' + it.k, it.x, it.y + Math.sin(now / 180 + it.x) * 4, 54); } // 사라지기 직전에는 깜빡인다
  for (const c of S.chests) { glow(c.x, c.y, (c.lock ? 54 : 40) + Math.sin(now / 150) * 6, c.lock ? '#5ee0ff' : '#ffd75e', c.lock ? 0.4 : 0.25); sprite('chest', c.x, c.y + Math.sin(now / 200) * 3, 56); if (c.lock) { g.textAlign = 'center'; g.globalAlpha = c.t < 8 ? 0.5 + Math.sin(now / 90) * 0.5 : 1; label('🔒', c.x, c.y - 40 + Math.sin(now / 200) * 3, '#fff', F(32)); g.globalAlpha = 1; } }

  const fev = S.fever > 0;
  const lance = S.p.lance, dmgT = Math.min(3, Math.floor((S.p.dmg - 2) / 2)); // 공격력이 오르면 탄이 커지고 색이 진해진다
  const bc = lance ? '#9fe8ff' : ['#fff6c8', '#ffe27a', '#ffb347', '#ff7b3c'][dmgT], br = (fev ? 6 : 5) + dmgT * 1.5 + (lance ? 3 : 0), tail = lance ? 0.11 : 0.04;
  for (const b of S.bullets) {
    g.strokeStyle = lance ? 'rgba(140,220,255,.7)' : fev ? 'rgba(255,240,150,.6)' : 'rgba(255,200,100,.5)'; g.lineWidth = br + (lance ? 1 : 0); g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * tail, b.y - b.vy * tail); g.stroke();
    glow(b.x, b.y, br * 2, lance ? '#5ec8ff' : '#ffb300', lance ? 0.15 : 0.3); g.fillStyle = bc; g.beginPath(); g.arc(b.x, b.y, br, 0, 7); g.fill();
  }
  const list = draw.list || (draw.list = []); list.length = 0; for (const e of S.enemies) if (inView(e, 120)) list.push(e); list.push(p); list.sort(byY); // 아래쪽이 앞에 오도록
  for (const e of list) if (e !== p) shadow(e.x, e.y + e.size * 0.36, e.r * 0.95);
  for (const e of list) {
    if (e === p) {
      shadow(p.x, p.y + 28, 16);
      g.globalAlpha = 0.75 + Math.sin(now / 220) * 0.2; g.strokeStyle = '#5ee0ff'; g.lineWidth = 4; g.beginPath(); g.ellipse(p.x, p.y + 28, 24, 9, 0, 0, 7); g.stroke(); g.globalAlpha = 1; // 내 위치 고리
      if (S.fever > 0) glow(p.x, p.y, 34 + Math.sin(now / 80) * 4, '#ffd75e', 0.3);
      if (S.surge > 0) glow(p.x, p.y, 40 + Math.sin(now / 60) * 6, S.surgeC, Math.min(0.5, S.surge * 0.3)); // 방금 얻은 강화의 색으로 빛난다
      g.globalAlpha = S.dying ? 0 : p.inv > 0 && Math.floor(p.inv * 14) % 2 ? 0.7 : 1;
      heroDraw(now);
      g.globalAlpha = 1;
      continue;
    }
    const [bob, pose, alt] = mobPose(e, t), sk0 = e.skin || e.k, sk = alt && IMG[sk0 + '_w'] ? sk0 + '_w' : sk0;
    if (e.state === 'cast') { // 탄막 예고: 붉은 고리가 조여 든다
      const k = e.st / 0.8; glow(e.x, e.y, e.r + 40, '#ff4040', 0.25 + (1 - k) * 0.25);
      g.strokeStyle = '#ff5c6f'; g.lineWidth = 5; g.beginPath(); g.arc(e.x, e.y, e.r + 20 + k * 90, 0, 7); g.stroke();
      label('!', e.x, e.y - e.size / 2 - 14, '#ff5c6f', F(34));
    }
    sprite(sk, e.x, e.y + bob, e.size, e.x > p.x, e.flash > 0, e.boss ? '#ff5060' : e.broken ? '#ff9a3c' : e.elite ? '#ffd75e' : S.st.oc || '#cfe0ff', pose);
    if (e.stun > 0) label('💫', e.x, e.y - e.size / 2 - 10, '#fff', F(22));
    if (!e.boss && e.hp < e.maxHp) { const w = e.r * 2, y = e.y + bob - e.size / 2 - 6; g.fillStyle = '#000'; g.fillRect(e.x - w / 2 - 1, y - 1, w + 2, 6); g.fillStyle = e.elite ? '#ffd75e' : '#ff5c6f'; g.fillRect(e.x - w / 2, y, w * Math.max(0, e.hp) / e.maxHp, 4); }
  }
  const spin = (k, x, y, rot, size) => { const im = IMG[k]; if (!im) return; g.save(); g.translate(Math.round(x), Math.round(y)); g.rotate(rot); g.drawImage(im, -size / 2, -size / 2, size, size); g.restore(); };
  for (const b of S.booms) { glow(b.x, b.y, 22, '#7f9bff', 0.3); spin('w_boom', b.x, b.y, b.rot, 40 + p.boom * 3); }
  for (const r of S.rockets) { if (r.star) { glow(r.x, r.y, 16, '#ffffff', 0.5); stamp('⭐', r.x, r.y, '#fff', 24); } else { glow(r.x, r.y, 16, '#ffb84a', 0.4); spin('w_rocket', r.x, r.y, r.a, r.big ? 44 : 34); } }
  if (p.drone && S.drone && !(S.raid && S.raid.t >= 0)) for (let i = 0; i < (p.droneX ? 3 : 1); i++) { const d = wing(i); shadow(d.x, p.y + 30, 10); glow(d.x, d.y, p.droneX ? 26 : 20, p.droneX ? '#ffb84a' : '#5ee0ff', 0.25); sprite('w_drone', d.x, d.y, p.droneX ? 50 : 46, i === 1 ? p.face > 0 : p.face < 0); }
  if (S.raid) raidDraw();
  for (let k = 0; k < p.orbit; k++) { // 회전하는 책
    const R = p.storm ? 132 : 76, a = t * 3.2 + (S.spinA || 0) + k * 6.283 / p.orbit, bx = p.x + Math.cos(a) * R, by = p.y + Math.sin(a) * R;
    glow(bx, by, p.storm ? 34 : 17, p.storm ? '#ffb84a' : '#7fd4ff', p.storm ? 0.45 : 0.3);
    g.save(); g.translate(bx, by); g.rotate(a * 2); if (p.storm) g.scale(1.8, 1.8);
    g.fillStyle = '#2c4fb8'; g.fillRect(-11, -9, 22, 18); g.fillStyle = '#f4ecd0'; g.fillRect(-8, -7, 16, 14); g.fillStyle = '#2c4fb8'; g.fillRect(-1, -9, 2, 18);
    g.restore();
  }
  for (const f of S.fx) {
    if (f.met) { // 유성: 위에서 비스듬히 내리꽂히는 빛줄기와 번쩍임
      const k = Math.max(0, f.t / f.t0), hx = f.x + k * 150, hy = f.y - k * 420;
      g.globalAlpha = 1; g.strokeStyle = '#fff3c4'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(hx + 60, hy - 170); g.lineTo(hx, hy); g.stroke();
      g.strokeStyle = '#ff9a3c'; g.lineWidth = 4; g.beginPath(); g.moveTo(hx + 95, hy - 270); g.lineTo(hx, hy); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(hx, hy, 13, 0, 7); g.fill();
    } else if (f.fire) { // 불덩이: 하얗게 터져 주황으로 부풀었다가 붉게 꺼진다
      const k = 1 - f.t / f.fire, R = f.flash * (0.55 + 0.45 * Math.min(1, k * 4));
      for (const [q, c, a] of [[1, '#c8361e', 0.55], [0.76, '#ff8a2c', 0.8], [0.5, '#ffe27a', 0.95], [0.28, '#ffffff', 1]]) { const rr = R * q * (1 - k * (1.15 - q)); if (rr <= 0) continue; g.globalAlpha = a * (1 - k); g.fillStyle = c; g.beginPath(); g.arc(f.x, f.y, rr, 0, 7); g.fill(); }
    } else if (f.flash) { g.globalAlpha = 0.35; g.fillStyle = '#ffe9a6'; g.beginPath(); g.arc(f.x, f.y, f.flash, 0, 7); g.fill();
    } else if (f.ring) { g.strokeStyle = f.c; g.globalAlpha = Math.min(1, f.t * 4); g.lineWidth = 4; g.beginPath(); g.arc(f.x, f.y, f.ring * (1 - f.t * 1.5), 0, 7); g.stroke(); }
    else { g.globalAlpha = Math.min(1, f.t * 3); g.fillStyle = f.c; g.fillRect(f.x - 2, f.y - 2, 5, 5); }
  }
  g.globalAlpha = 1;
  // 효과에 묻히면 안 되는 것들을 맨 위에 다시: 주인공, 보스의 시전 표시, 경고 원 테두리, 적 탄
  g.globalAlpha = S.dying ? Math.max(0, S.dying) : p.inv > 0 && Math.floor(p.inv * 14) % 2 ? 0.4 : 1; heroDraw(now); g.globalAlpha = 1;
  for (const z of S.zones) { g.strokeStyle = '#ff5c6f'; g.lineWidth = 4; g.beginPath(); g.arc(z.x, z.y, z.r, 0, 7); g.stroke(); }
  for (const b of S.eb) { glow(b.x, b.y, b.r + 7, '#ff3030', 0.4); g.fillStyle = '#ff4040'; g.beginPath(); g.arc(b.x, b.y, b.r + 1, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x, b.y, b.r - 4, 0, 7); g.fill(); }
  if (S.upFx) { // 강화 획득: 빛기둥과 번갈아 퍼지는 고리
    const f = S.upFx, k = 1 - f.t / f.t0, w = (f.evo ? 96 : 56) * (1 - k * 0.6), gr = g.createLinearGradient(0, p.y - 460, 0, p.y + 24);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, f.c);
    g.save(); g.globalAlpha = (1 - k) * 0.6; g.fillStyle = gr; g.fillRect(p.x - w / 2, p.y - 460, w, 484);
    for (let i = 0; i < (f.evo ? 5 : 3); i++) { const q = k * 1.7 - i * 0.16; if (q <= 0 || q >= 1) continue; g.globalAlpha = 1 - q; g.strokeStyle = i % 2 ? '#fff' : f.c; g.lineWidth = 12 * (1 - q) + 2; g.beginPath(); g.arc(p.x, p.y, q * (f.evo ? 560 : 300), 0, 7); g.stroke(); }
    g.restore();
  }
  if (S.nunFx > 0) { // 쌍절곤 휩쓸기: 두 줄의 호가 반 바퀴 돈다
    const k = 1 - S.nunFx / 0.3; g.save(); g.lineCap = 'round';
    for (let i = 0; i < 2; i++) { const a = k * 6.283 + i * 3.1416; g.globalAlpha = 1 - k * 0.7; g.strokeStyle = i ? '#fff' : '#ffd400'; g.lineWidth = 9 - i * 4; g.beginPath(); g.arc(p.x, p.y, 110 - i * 14, a - 1.6, a); g.stroke(); }
    g.restore();
  }
  if (S.burstT > 0) { // 레벨업 충격파
    const k = 1 - S.burstT / 0.35;
    g.strokeStyle = `rgba(255,215,94,${1 - k})`; g.lineWidth = 16 * (1 - k) + 2; g.beginPath(); g.arc(p.x, p.y, k * 220, 0, 7); g.stroke();
  }
  if (S.novaT > 0) { // 필살 주문: 단계가 높을수록 고리가 많고 넓고, 메테오는 빛줄기와 화면 섬광까지
    const nc = S.novaAt || p, lv = S.novaLv || 1, sp = SPELLS[lv], k = 1 - S.novaT / sp.dur, R = Math.min(sp.range, Math.hypot(W, H) * 0.6);
    g.strokeStyle = sp.c;
    for (let i = 0; i < lv; i++) {
      const kk = clamp(k * 1.25 - i * 0.14, 0, 1); if (kk <= 0 || kk >= 1) continue;
      g.globalAlpha = 1 - kk; g.lineWidth = (10 + lv * 8) * (1 - kk) + 2; g.beginPath(); g.arc(nc.x, nc.y, kk * R, 0, 7); g.stroke();
    }
    if (lv >= 3) {
      g.globalAlpha = (1 - k) * 0.8; g.lineWidth = 7;
      for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + k * 0.6; g.beginPath(); g.moveTo(nc.x + Math.cos(a) * 50, nc.y + Math.sin(a) * 50); g.lineTo(nc.x + Math.cos(a) * (50 + k * R), nc.y + Math.sin(a) * (50 + k * R)); g.stroke(); }
    }
    g.globalAlpha = [0, 0.12, 0.3, 0.65][lv] * (1 - k) * (1 - k); g.fillStyle = lv >= 3 ? '#fff6d0' : sp.c; g.fillRect(cx - 20, cy - 20, W + 40, H + 40);
    g.globalAlpha = 1;
  }
  for (const x of S.texts) if (!x.hud) { g.globalAlpha = Math.min(1, x.t * 3); stamp(x.s, x.x, x.y, x.c, x.big ? 24 : 18); }
  g.globalAlpha = 1;

  // ----- 화면 고정 요소 -----
  g.setTransform(Q, 0, 0, Q, 0, 0);
  if (!draw.vg || draw.vgK !== W + 'x' + H) { draw.vgK = W + 'x' + H; draw.vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.72); draw.vg.addColorStop(0, 'rgba(0,0,0,0)'); draw.vg.addColorStop(1, 'rgba(0,0,10,.36)'); }
  const vg = draw.vg;
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  if (p.hp / p.maxHp < 0.3) { g.fillStyle = `rgba(255,0,30,${0.1 + Math.sin(now / 150) * 0.05})`; g.fillRect(0, 0, W, H); }
  if (fev) { g.strokeStyle = `rgba(255,215,94,${0.5 + Math.sin(now / 90) * 0.25})`; g.lineWidth = 10; g.strokeRect(0, 0, W, H); }
  if (S.boss && !inView(S.boss, -30)) arrow(S.boss.x, S.boss.y, '#ff5060', '👿');
  for (const c of S.chests) if (!inView(c, -30)) arrow(c.x, c.y, c.lock ? '#5ee0ff' : '#ffd75e', c.lock ? '🔒' : '🎁');
  if (S.over) return; // 결과 화면 뒤로 HUD가 비치지 않게

  // 상단: 체력, 시간, 일시정지 / 레벨, 단어, 콤보 / 경험치
  g.fillStyle = 'rgba(5,8,20,.8)'; g.fillRect(0, 0, W, 72);
  const hw = Math.min(230, W * 0.38);
  g.fillStyle = '#40161c'; g.fillRect(10, 8, hw, 26); g.fillStyle = '#ff5c6f'; g.fillRect(10, 8, hw * Math.max(0, p.hp) / p.maxHp, 26);
  label(`${Math.ceil(p.hp)} / ${p.maxHp}`, 10 + hw / 2, 22, '#fff', F(18));
  g.font = F(28);
  const left = Math.max(0, GOAL - t);
  g.fillStyle = S.boss ? '#ff7b8a' : '#fff'; g.fillText(S.won ? 'CLEAR' : S.boss ? (S.boss.guest ? Math.ceil(S.guestT) + '초' : S.day ? 'KING' : 'BOSS') : S.day ? `${S.only.filter(w => S.asked.has(w.en)).length}/${S.only.length}` : `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`, W / 2 + 20, 22);
  g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(W - 36, 36, 24, 0, 7); g.fill();
  g.fillStyle = '#eef2ff'; g.fillRect(W - 44, 26, 6, 20); g.fillRect(W - 34, 26, 6, 20);
  g.font = F(19); g.textAlign = 'left'; g.fillStyle = '#ffd75e'; g.fillText(`Lv.${S.level}`, 10, 54); g.fillStyle = '#fff'; g.fillText(`★ ${num(S.score)}`, 78, 54);
  g.textAlign = 'right'; g.fillStyle = '#dfe6ff'; g.fillText(`${S.combo >= 2 ? '🔥' + S.combo + '콤보  ' : ''}명중 ${S.right}/${S.right + S.wrong}${W > 700 ? '  처치 ' + S.kills : ''}${muted ? ' 🔇' : ''}`, W - 70, 54); // 오른쪽 끝은 일시정지 버튼 자리
  { // 경험치 바. 다 찼는데 레벨업이 잠깐 미뤄지는 동안은 금색으로 바뀌고 남은 초를 보여 준다
    const full = S.xp >= S.need, wait = full && S.lvCd > 0 && !S.boss && !S.warn;
    g.fillStyle = '#1c2748'; g.fillRect(0, 72, W, 8); g.fillStyle = full ? (!S.boss && Math.floor(now / 200) % 2 ? '#ffe9a6' : '#ffd75e') : '#5ee0ff'; g.fillRect(0, 72, W * Math.min(1, S.xp / S.need), 8);
    if (wait) { g.textAlign = 'center'; label('LEVEL UP ' + Math.ceil(S.lvCd), W / 2, 92, '#ffd75e', F(16)); }
    else if (full && (S.boss || S.warn)) { g.textAlign = 'center'; label('LEVEL UP 대기 · 보스부터!', W / 2, S.boss ? 140 : 92, '#ffd75e', F(15)); }
  }
  g.textAlign = 'center';
  if (S.boss) { // 보스 체력
    const b = S.boss, bw = W - 60;
    g.fillStyle = 'rgba(5,8,20,.8)'; g.fillRect(26, 88, bw + 8, 34); g.fillStyle = '#3a1450'; g.fillRect(30, 92, bw, 26); g.fillStyle = b.c; g.fillRect(30, 92, bw * Math.max(0, b.hp) / b.maxHp, 26);
    label(b.name, W / 2, 106, '#fff', F(19));
  }
  if (S.warn) { // 보스 예고
    const b = S.warn.b, a = 0.5 + Math.sin(now / 90) * 0.3;
    g.fillStyle = `rgba(160,0,30,${a * 0.5})`; g.fillRect(0, H * 0.3 - 54, W, 108);
    if (b.guest) { // 사부님은 인용구를 읊으며 나타난다
      label(b.name, W / 2, H * 0.3 - 30, '#ffd400', F(28)); label(SIFU_Q[0], W / 2, H * 0.3 + 4, '#fff', F(W < 700 ? 19 : 22)); label(SIFU_Q[1], W / 2, H * 0.3 + 34, '#ffd75e', F(18));
    } else {
      label('⚠ WARNING ⚠', W / 2, H * 0.3 - 28, '#ff7b8a', F(30));
      label(b.name + ' 등장!', W / 2, H * 0.3 + 6, '#fff', F(24));
      label(b.tip, W / 2, H * 0.3 + 38, '#ffd75e', F(20));
    }
  }
  if (S.freeze > 0) { g.globalAlpha = 1; g.fillStyle = 'rgba(120,220,255,' + Math.min(0.14, S.freeze * 0.1) + ')'; g.fillRect(0, 0, W, H); } // 시간 정지 중에는 화면이 푸르스름하다
  gotDraw(now);
  const rows = []; // 큰 글씨가 같은 높이에 겹치면 아래로 민다
  for (const x of S.texts) if (x.hud) { let y = x.y; while (rows.some(r => Math.abs(r - y) < 40)) y += 42; rows.push(y); g.globalAlpha = Math.min(1, x.t * 2); label(x.s, W / 2, y, x.c, F(Math.round((x.big ? 32 : 24) * (x.pop ? 1 + Math.max(0, 1 - (x.t0 - x.t) / 0.22) * 0.7 : 1)))); } // pop: 튀어나오며 커졌다 줄어든다
  g.globalAlpha = 1;
  if ((S.movedT || 0) < 0.8 && !S.paused) { // 아직 움직여 보지 않았다: 조작 안내
    g.globalAlpha = 0.65 + Math.sin(now / 200) * 0.35; label(pad.on ? '🎮 스틱으로 이동!' : TOUCH ? '👆 화면을 끌어서 이동!' : '드래그 · WASD로 이동!', W / 2, H * 0.74, '#fff', F(26));
    label('가만히 있으면 잡힌다', W / 2, H * 0.74 + 36, '#ffd75e', F(18)); g.globalAlpha = 1;
  }
  if (fev) label(`🔥 FEVER ${Math.ceil(S.fever)}`, W / 2, 150, '#ffd75e', F(24));

  // 단어 주문 버튼(오른쪽 아래, 엄지 위치)
  const sb = spellBtn(), full = S.charge >= S.chargeNeed, k = S.charge / S.chargeNeed, pulse = full ? Math.sin(now / 120) * 4 : 0;
  g.fillStyle = 'rgba(5,8,20,.7)'; g.beginPath(); g.arc(sb.x, sb.y, sb.r + 6 + pulse, 0, 7); g.fill();
  g.fillStyle = full ? '#ffd75e' : '#2a2f5c'; g.beginPath(); g.arc(sb.x, sb.y, sb.r - 4 + pulse, 0, 7); g.fill();
  g.strokeStyle = full ? '#fff6c8' : '#8f7bff'; g.lineWidth = 8; g.beginPath(); g.arc(sb.x, sb.y, sb.r + pulse, -1.571, -1.571 + k * 6.283); g.stroke();
  g.fillStyle = full ? '#201400' : '#cfd3ff'; g.font = F(26); g.fillText('⚡', sb.x, sb.y - 10);
  g.font = F(16); g.fillText(full ? (pad.on ? 'Ⓐ 발동!' : '주문 발동!') : `${Math.floor(k * 100)}%`, sb.x, sb.y + 22);

  if (touch.id !== null) { // 조이스틱
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.beginPath(); g.arc(touch.ox, touch.oy, 60, 0, 7); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.arc(touch.ox + touch.dx, touch.oy + touch.dy, 24, 0, 7); g.fill();
  }
}

let last = performance.now();
function loop(now) {
  const raw = now - last, dt = Math.min(0.05, raw / 1000); last = now;
  requestAnimationFrame(loop);
  padPoll(now);
  // 판 도중 프레임이 계속 느리면(약 42fps 미만이 3초) 화질을 한 단계 낮춘다. 한 번 낮추면 그 기기에서는 그대로 둔다.
  if (S && !S.over && !S.paused && raw < 250) {
    frameMs += (raw - frameMs) * 0.05;
    if (frameMs > 40 && LOW < 2) { slowT += dt; if (slowT > 3) { LOW++; slowT = 0; frameMs = 16; sizeCanvas(); stampCache.clear(); } } else slowT = Math.max(0, slowT - dt);
  } // 먼저 예약한다: 한 프레임이 실패해도 게임이 멈추지 않는다
  if (S && !S.paused) { if (S.stop > 0) S.stop -= dt; else update(dt); } // stop: 큰 타격 순간의 짧은 멈춤
  draw(now);
}
layout();
loading.then(() => {
  for (const k of Object.keys(ENEMIES)) if (IMG[k]) for (const c of ['#cfe0ff', '#ffd75e', '#c77bff']) flipped(outlined(k, c)), flipped(tinted(k, '#ffffff'));
  for (const k of ['bull', 'owl', 'boss', 'worm', 'knight', 'dragon', 'sifu']) if (IMG[k]) flipped(outlined(k, '#ff5060')), flipped(tinted(k, '#ffffff'));
  for (const k of ['hero', 'hero_w1', 'hero_w2']) if (IMG[k]) flipped(outlined(k, '#5ee0ff'));
  title(); rotateGuard(); requestAnimationFrame(loop); });

// ---------- 자동 플레이 테스트 (콘솔에서 __sim(정답률, 코스) 호출) ----------
// 화면 없이 한 판을 끝까지 돌려 난이도와 출제 분포를 확인한다. 실제 플레이와 같은 update/applyAnswer를 쓰고, 학습 기록과 골드는 건드리지 않는다.
if (/^(localhost|127\.)/.test(location.hostname) || /[?&]debug\b/.test(location.search)) window.__sim = (accuracy = 0.7, ci = 0, useSpell = true, stage = 0) => {
  const save = stats, m = muted; stats = {}; muted = true;
  try {
  newGame(ci, null, null, stage); S.bot = true;
  const tiers = TIERS.map(() => 0), log = [];
  S.autoQuiz = kind => {
    if (kind === 'spell') { // 연타: 틀릴 때까지 최대 RUSH_N개
      let hits = 0;
      S.rushRec = 0; while (hits < RUSH_N) { const w = pickWord(true); tiers[w.tier]++; const ok = Math.random() < accuracy; applyAnswer(w, ok, false); if (!ok) break; hits++; }
      return hits ? nova(hits) : spellFail();
    }
    const w = pickWord(), revenge = S.revenge, pack = S.lvOwe || 1; S.lvOwe = 0; tiers[w.tier]++;
    const ok = Math.random() < (revenge ? Math.min(1, accuracy + 0.3) : accuracy); applyAnswer(w, ok, false); // 방금 정답을 본 단어는 더 잘 맞힌다
    if (ok) { for (let i = 0; i < pack + (revenge ? 1 : 0); i++) applyUp(rnd(upgradeChoices())); burst(); } else for (let i = 0; i < pack; i++) grit();
  };
  let hold = 0, dir = [0, 0];
  const think = () => { // 위험에서 멀어지고 보석·상자를 줍는 단순한 조종
    const p = S.p; let x = 0, y = 0;
    const away = (ox, oy, R, k) => { const d = Math.hypot(p.x - ox, p.y - oy) || 1; if (d < R) { x += (p.x - ox) / d * (R - d) / R * k; y += (p.y - oy) / d * (R - d) / R * k; } };
    for (const e of S.enemies) away(e.x, e.y, e.boss ? 240 : 150, e.boss ? 4 : 2.4);
    for (const b of S.eb) away(b.x, b.y, 80, 3);
    const bs = S.boss;
    if (bs && (bs.state === 'aim' || bs.state === 'dash')) { const side = Math.sin(Math.atan2(p.y - bs.y, p.x - bs.x) - bs.ang) >= 0 ? 1 : -1; x += -Math.sin(bs.ang) * side * 6; y += Math.cos(bs.ang) * side * 6; }
    for (const z of S.zones) away(z.x, z.y, z.r + 40, 5);
    if (S.arena) { const a = S.arena, d = Math.hypot(p.x - a.x, p.y - a.y); if (d > a.r - 120) { x += (a.x - p.x) / d * 2; y += (a.y - p.y) / d * 2; } }
    let gm = null, gd = 260; for (const q of S.gems.concat(S.chests)) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < gd) { gd = d; gm = q; } }
    if (gm && gd > 1) { x += (gm.x - p.x) / gd * 0.9; y += (gm.y - p.y) / gd * 0.9; }
    return Math.hypot(x, y) < 0.05 ? [0, 0] : [x, y];
  };
  // 사람처럼: 0.3초마다만 방향을 바꾸고, 방향이 조금씩 어긋나며, 가끔 멈칫한다
  S.bot = () => {
    if (--hold <= 0) {
      hold = 9; const [x, y] = think(), a = Math.atan2(y, x) + (Math.random() - 0.5) * 1.0;
      dir = (!x && !y) || Math.random() < 0.08 ? [0, 0] : [Math.cos(a), Math.sin(a)];
    }
    return dir;
  };
  let n = 0, maxE = 0, lows = 0, wasLow = false;
  while (!S.over && n++ < 16000) {
    if (useSpell) castSpell();
    update(1 / 30); maxE = Math.max(maxE, S.enemies.length);
    const low = S.p.hp < S.p.maxHp * 0.25; if (low && !wasLow) lows++; wasLow = low;
    if (n % 900 === 0 && !S.over) log.push({ t: Math.round(S.time), hp: Math.round(S.p.hp), lv: S.level, enemies: S.enemies.length, boss: S.boss ? Math.round(S.boss.hp) : 0 });
  }
  const r = { win: S.bossKills === 3, time: Math.round(S.time), level: S.level, kills: S.kills, bossKills: S.bossKills, quizzes: S.right + S.wrong, right: S.right, tiers, maxEnemies: maxE, lowHpMoments: lows, hp: Math.round(S.p.hp), score: S.score, bossSec: S.bossLog, casts: S.casts || 0, log };
  S.over = true; return r;
  } finally { stats = save; muted = m; title(); }
};
