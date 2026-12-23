// 워드 서바이버: 몰려오는 몬스터를 버티며 영단어로 강해진다.
const cv = document.getElementById('c'), g = cv.getContext('2d');
const ui = document.getElementById('ui'), wrap = document.getElementById('wrap');
const GOAL = 300; // 5분 생존이 목표
let W = 960, H = 540; // 논리 해상도. 세로 화면(휴대폰)에서는 540x960이 된다

// 화면 방향에 맞춰 캔버스를 다시 잡는다. 판 도중에는 크기를 바꾸지 않고 배율만 맞춘다.
function layout() {
  if (!S || S.over) {
    const pt = innerHeight > innerWidth;
    W = pt ? 540 : 960; H = pt ? 960 : 540;
    cv.width = W; cv.height = H; g.imageSmoothingEnabled = false;
    wrap.style.width = W + 'px'; wrap.style.height = H + 'px'; wrap.style.margin = `${-H / 2}px 0 0 ${-W / 2}px`;
    wrap.classList.toggle('pt', pt);
  }
  wrap.style.transform = `scale(${Math.min(innerWidth / W, innerHeight / H)})`;
}
addEventListener('resize', () => layout());

const rnd = a => a[Math.floor(Math.random() * a.length)];
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- 그림 ----------
const IMG = {}, FLASH = {};
function loadImg(k, src) {
  return new Promise(res => {
    const i = new Image();
    i.onload = () => {
      IMG[k] = i;
      const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; // 피격 시 쓰는 흰 실루엣
      const x = c.getContext('2d'); x.drawImage(i, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      FLASH[k] = c; res();
    };
    i.onerror = res; i.src = src;
  });
}
const loading = Promise.all([
  ...['hero', 'slime', 'bat', 'golem', 'boss'].map(k => loadImg(k, `assets/sprites/${k}.png`)),
  loadImg('ground', 'assets/backgrounds/ws_ground.png'), loadImg('title', 'assets/backgrounds/ws_title.png'),
]);

// ---------- 소리: 파일이 있으면 파일, 없으면 합성음 ----------
let muted = false, actx = null, curBgm = null;
const snd = {}, lastPlay = {};
const SYN = { // [파형, 시작 Hz, 끝 Hz, 길이, 음량]
  shoot: ['square', 880, 440, .07, .04], kill: ['sawtooth', 300, 80, .12, .07], gem: ['sine', 1200, 1800, .08, .06],
  correct: ['triangle', 660, 1320, .25, .15], wrong: ['sawtooth', 220, 110, .35, .12], levelup: ['triangle', 440, 1760, .5, .14],
  hurt: ['square', 160, 60, .15, .14], boss: ['sawtooth', 90, 40, 1, .2], win: ['triangle', 523, 1568, .9, .18],
  lose: ['triangle', 440, 110, .9, .18], nova: ['sawtooth', 100, 1200, .5, .16],
};
const VOL = { shoot: .22, kill: .4, gem: .35, hurt: .7 };
Object.keys(SYN).forEach(n => { const a = new Audio(); a.preload = 'auto'; a.addEventListener('canplaythrough', () => { snd[n] = a; }, { once: true }); a.src = `assets/sfx/sfx_${n}.mp3`; });
function sfx(n, gap = 0) {
  if (muted) return;
  const now = performance.now();
  if (gap && now - (lastPlay[n] || 0) < gap) return;
  lastPlay[n] = now;
  if (snd[n]) { const a = snd[n].cloneNode(); a.volume = VOL[n] || .8; a.play().catch(() => {}); return; }
  try {
    actx = actx || new AudioContext();
    const [type, f0, f1, d, v] = SYN[n], o = actx.createOscillator(), ga = actx.createGain(), t = actx.currentTime;
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
    ga.gain.setValueAtTime(v, t); ga.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(ga).connect(actx.destination); o.start(t); o.stop(t + d);
  } catch (e) {}
}
const bgm = {};
['title', 'battle'].forEach(k => { const a = new Audio(`assets/bgm/bgm_${k}.mp3`); a.loop = true; a.volume = k === 'title' ? .4 : .28; a.addEventListener('error', () => { bgm[k] = null; }); bgm[k] = a; });
function music(k) {
  const next = bgm[k] || bgm.battle;
  if (curBgm === next && !next.paused) return;
  Object.values(bgm).forEach(a => a && a !== next && a.pause());
  curBgm = next;
  if (next && !muted) next.play().catch(() => {});
}
function toggleMute() { muted = !muted; if (muted) curBgm && curBgm.pause(); else curBgm && curBgm.play().catch(() => {}); }
const hasVoice = () => { try { return speechSynthesis.getVoices().some(v => v.lang.startsWith('en')); } catch (e) { return false; } };
function speak(text) {
  try { const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
}

// ---------- 학습 기록 (단어별 정답/오답 횟수) ----------
let stats = {};
try { stats = JSON.parse(localStorage.getItem('ws_stats2') || '{}'); } catch (e) {}
// 간격 반복(라이트너 상자): 맞히면 상자가 올라가며 다음 복습까지의 간격이 길어지고, 틀리면 0번 상자로 돌아간다.
const BOX_GAP = [0, 10 * 60e3, 864e5, 3 * 864e5, 7 * 864e5, 21 * 864e5]; // 10분, 1일, 3일, 7일, 21일
function record(en, ok) {
  const s = stats[en] || (stats[en] = { c: 0, w: 0, b: 0, d: 0 }), now = Date.now();
  if (ok) { s.c++; if (!s.b || now >= s.d) s.b = Math.min(5, (s.b || 0) + 1); } // 복습 때가 되기 전에 맞힌 것은 상자를 올리지 않는다
  else { s.w++; s.b = 0; }
  s.d = now + BOX_GAP[s.b];
  try { localStorage.setItem('ws_stats2', JSON.stringify(stats)); } catch (e) {}
}
const box = en => (stats[en] && stats[en].b) || 0;
const isMastered = w => box(w.en) >= 3; // 하루 이상 간격을 두고도 맞힌 단어
const isDue = w => { const s = stats[w.en]; return s && s.b > 0 && s.d <= Date.now(); };
const REVISIT = 0.12; // 복습 때가 아직 안 된, 이미 맞힌 단어를 다시 내는 비율
// 오답 노트: 틀린 적이 있고 아직 익히지 못한 단어. 판이 바뀌어도 남는다.
const wrongNote = () => TIERS.flatMap(t => t.words).filter(w => stats[w.en] && stats[w.en].w > 0 && !isMastered(w)).sort((a, b) => stats[b.en].w - stats[a.en].w);
// 품사를 뜻의 어미로 추정한다. 보기를 같은 품사로 맞춰 어미만 보고 찍는 것을 막는다.
function pos(ko) {
  if (ko === '합의') return 'n';
  if (/다$/.test(ko)) return 'v';
  if (/(적인|한|운|는|은|의|된|쁜)$/.test(ko)) return 'a';
  if (/(히|게|점차)$/.test(ko)) return 'd';
  return 'n';
}

// ---------- 입력 ----------
const keys = {};
let onKey = null; // 퀴즈/메뉴가 떠 있을 때의 키 처리기
addEventListener('keydown', e => {
  const k = e.key;
  keys[k.toLowerCase()] = true;
  if (curBgm && curBgm.paused && !muted) curBgm.play().catch(() => {});
  if (k.toLowerCase() === 'm') toggleMute();
  if (onKey) onKey(k);
  else if (S && !S.over) {
    if (k === ' ') castSpell();
    if (k === 'Escape' || k.toLowerCase() === 'p') togglePause();
  }
  if (k.startsWith('Arrow') || k === ' ') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
addEventListener('pointerdown', () => { if (curBgm && curBgm.paused && !muted) curBgm.play().catch(() => {}); });
// 터치/마우스: 화면을 누른 곳이 조이스틱 중심이 되고, 끌면 그 방향으로 움직인다.
const touch = { id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
const toLocal = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
const spellBtn = () => ({ x: W - 62, y: H - 78, r: 46 });
cv.addEventListener('pointerdown', e => {
  if (!S || S.over || S.paused) return;
  const [x, y] = toLocal(e), b = spellBtn();
  if (Math.hypot(x - b.x, y - b.y) < b.r + 8) return castSpell();
  if (x > W - 56 && y < 50) return togglePause();
  touch.id = e.pointerId; touch.ox = x; touch.oy = y; touch.dx = touch.dy = 0;
  try { cv.setPointerCapture(e.pointerId); } catch (err) {}
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId !== touch.id) return;
  const [x, y] = toLocal(e); touch.dx = x - touch.ox; touch.dy = y - touch.oy;
  const l = Math.hypot(touch.dx, touch.dy);
  if (l > 60) { touch.ox += touch.dx / l * (l - 60); touch.oy += touch.dy / l * (l - 60); touch.dx *= 60 / l; touch.dy *= 60 / l; } // 중심이 손가락을 따라온다
});
const endTouch = e => { if (e.pointerId === touch.id) touch.id = null; };
cv.addEventListener('pointerup', endTouch); cv.addEventListener('pointercancel', endTouch);

// ---------- 게임 상태 ----------
let S = null;
const ENEMIES = [
  { k: 'slime', r: 15, hp: 3, speed: 55, dmg: 5, size: 50, from: 0, c: '#ff3fd0' },
  { k: 'bat', r: 13, hp: 2, speed: 105, dmg: 6, size: 58, from: 40, c: '#8a4fd8' },
  { k: 'golem', r: 24, hp: 16, speed: 40, dmg: 14, size: 84, from: 110, c: '#b0603a' },
];
const BOSS = { k: 'boss', r: 46, hp: 260, speed: 46, dmg: 22, size: 150, c: '#c04cff', boss: true };
const UPGRADES = [
  { n: '🔥 공격력 +1', d: '마법탄과 책이 더 아프다', f: p => p.dmg++ },
  { n: '⚡ 연사 속도 +20%', d: '마법탄을 더 자주 쏜다', f: p => p.rate *= 0.8 },
  { n: '✨ 발사 수 +1', d: '마법탄이 부채꼴로 나간다', f: p => p.shots++, ok: p => p.shots < 5 },
  { n: '📚 회전하는 책 +1', d: '주위를 돌며 닿은 적을 때린다', f: p => p.orbit++, ok: p => p.orbit < 4 },
  { n: '👟 이동 속도 +12%', d: '더 빨리 피한다', f: p => p.speed *= 1.12 },
  { n: '❤️ 최대 체력 +20', d: '체력도 40 회복', f: p => { p.maxHp += 20; p.hp = Math.min(p.maxHp, p.hp + 40); } },
  { n: '🎯 관통 +1', d: '마법탄이 적을 뚫고 지나간다', f: p => p.pierce++ },
  { n: '🧲 자석 범위 +50%', d: '멀리 있는 보석도 끌려온다', f: p => p.magnet *= 1.5 },
];

function newGame(ci, only) {
  S = {
    course: only ? { name: '오답 복습' } : COURSES[ci], ci, only, paused: false, over: false, time: 0, kills: 0,
    level: 1, xp: 0, need: 3, spawnT: 0, fireT: 0, combo: 0, bestCombo: 0, shake: 0,
    right: 0, wrong: 0, tierStat: TIERS.map(() => ({ r: 0, w: 0 })), missed: [], review: [], asked: new Set(), qn: 0,
    charge: 0, chargeNeed: 14, bossAt: [120, 240], newMastered: 0,
    p: { x: W / 2, y: H / 2, r: 14, hp: 100, maxHp: 100, speed: 190, dmg: 1, rate: 0.55, shots: 1, pierce: 0, magnet: 90, inv: 0, orbit: 0, face: 1, walk: 0 },
    enemies: [], bullets: [], gems: [], texts: [], fx: [],
  };
  ui.innerHTML = ''; onKey = null; music('battle');
}

// ---------- 출제 ----------
function pickWord(hard) {
  S.qn++;
  const again = S.review.find(r => r.due <= S.qn); // 틀린 단어는 두세 문제 뒤에 다시 나온다
  if (again) { S.review.splice(S.review.indexOf(again), 1); return again.w; }
  if (S.only) { // 오답 복습 판: 오답 노트의 단어만 낸다
    const c = S.only.filter(w => w !== S.lastW), sc = (c.length ? c : S.only).map(w => ({ w, s: box(w.en) + Math.random() * 2 })).sort((a, b) => a.s - b.s);
    return rnd(sc.slice(0, 5)).w;
  }
  const k = Math.min(1, S.time / GOAL), c = S.course;
  const wts = c.start.map((s, i) => s + (c.end[i] - s) * k);
  let r = Math.random() * wts.reduce((a, b) => a + b, 0), t = 0;
  while (t < wts.length - 1 && (r -= wts[t]) > 0) t++;
  // 단계 안에서의 우선순위: 틀린 채 남은 단어 > 복습 때가 된 단어 > 새 단어. 맞힌 단어도 가끔 섞는다.
  let ws = TIERS[t].words.filter(w => !S.asked.has(w.en));
  if (!ws.length) ws = TIERS[t].words;
  const weak = ws.filter(w => stats[w.en] && !stats[w.en].b), due = ws.filter(isDue), fresh = ws.filter(w => !stats[w.en]);
  const known = ws.filter(w => stats[w.en] && stats[w.en].b > 0 && !isDue(w)), x = Math.random();
  if (weak.length && x < 0.3) return rnd(weak);
  if (due.length && x < 0.7) return due.sort((a, b) => stats[a.en].d - stats[b.en].d)[Math.floor(Math.random() * Math.min(5, due.length))];
  if (known.length && x > 1 - REVISIT) return rnd(known);
  return rnd(fresh.length ? fresh : weak.length ? weak : due.length ? due : ws);
}
function distractors(w) {
  const p = pos(w.ko), same = o => o !== w && o.ko !== w.ko && pos(o.ko) === p;
  let pool = TIERS[w.tier].words.filter(same);
  if (pool.length < 3) pool = TIERS.flatMap(t => t.words).filter(same);
  if (pool.length < 3) pool = TIERS[w.tier].words.filter(o => o !== w);
  return shuffle(pool).slice(0, 3);
}
// 정답/오답의 규칙 처리(화면과 분리해 자동 테스트에서도 같은 경로를 쓴다)
function applyAnswer(w, ok, fast) {
  const was = isMastered(w);
  record(w.en, ok);
  S.asked.add(w.en); S.lastW = w;
  const ts = S.tierStat[w.tier];
  if (ok) {
    S.right++; ts.r++; S.combo++; S.bestCombo = Math.max(S.bestCombo, S.combo);
    S.missed = S.missed.filter(m => m !== w);
    if (!was && isMastered(w)) S.newMastered++;
    if (S.combo % 3 === 0) S.p.hp = Math.min(S.p.maxHp, S.p.hp + 15);
    if (fast) S.xp += 2;
  } else {
    S.wrong++; ts.w++; S.combo = 0;
    if (!S.missed.includes(w)) S.missed.push(w);
    S.review.push({ w, due: S.qn + 2 });
  }
}

let quizTimer = null;
function quiz(kind) {
  S.paused = true;
  const w = pickWord(kind === 'spell');
  const r = Math.random(), mode = hasVoice() && r < 0.15 ? 'listen' : r < 0.6 ? 'toKo' : 'toEn';
  const opts = shuffle([w, ...distractors(w)]), tier = TIERS[w.tier], limit = kind === 'spell' ? 8 : 10;
  const head = kind === 'spell' ? '단어 주문! 맞히면 화면 전체 공격' : `LEVEL ${S.level}! 맞히면 강화를 얻어요`;
  const qText = mode === 'listen' ? '<span id="rp" style="cursor:pointer">🔊 <span style="font-size:22px">듣고 뜻을 고르세요 (눌러서 다시 듣기)</span></span>' : mode === 'toKo' ? w.en : w.ko;
  ui.innerHTML = `<div class="panel"><div class="tag">${head}</div>
    <div class="tier" style="color:${tier.color};border-color:${tier.color}">${tier.name}</div>
    <div class="q">${qText}</div>
    <div class="opts">${opts.map((o, i) => `<button><b>${i + 1}</b>${mode === 'toEn' ? o.en : o.ko}</button>`).join('')}</div>
    <div class="bar"><i id="tb"></i></div><div id="fb"></div></div>`;
  if (mode !== 'toEn') speak(w.en);
  const rp = document.getElementById('rp'); if (rp) rp.onclick = () => speak(w.en);
  const btns = [...ui.querySelectorAll('.opts button')], tb = document.getElementById('tb'), t0 = performance.now();
  let done = false;
  const choose = i => {
    if (done) return;
    done = true; clearInterval(quizTimer);
    const ok = opts[i] === w, fast = ok && performance.now() - t0 < 3000;
    applyAnswer(w, ok, fast);
    btns[opts.indexOf(w)].classList.add('ok');
    if (mode === 'toEn') speak(w.en);
    const fb = document.getElementById('fb');
    if (ok) {
      sfx('correct');
      let msg = `정답! <b>${w.en}</b> = ${w.ko}`;
      if (fast) msg += ' · 빠른 정답 XP +2';
      if (S.combo % 3 === 0) msg += ` · ${S.combo}연속! 체력 +15`;
      fb.innerHTML = msg; fb.style.color = '#58e08f';
      onKey = null;
      setTimeout(kind === 'spell' ? () => { resume(); nova(); } : showUpgrades, 800);
    } else {
      sfx('wrong');
      if (btns[i]) btns[i].classList.add('no');
      fb.style.color = '#ff9aa5';
      fb.innerHTML = `${i < 0 ? '시간 초과!' : '아쉬워요.'} <b>${w.en}</b> = ${w.ko} <span style="color:#b9c3e6;font-size:14px">(곧 다시 나옵니다${kind === 'spell' ? '' : ' · 강화는 무작위로 1개'})</span><br><button id="go" disabled style="margin-top:8px;font-size:15px;padding:6px 14px">계속 (Enter)</button>`;
      const go = document.getElementById('go'), cont = () => { if (kind === 'spell') { S.charge = S.chargeNeed * 0.4; resume(); } else consolation(); };
      onKey = null;
      setTimeout(() => { go.disabled = false; go.onclick = cont; onKey = k => { if (k === 'Enter' || k === ' ') cont(); }; }, 1000); // 정답을 읽을 시간
    }
  };
  btns.forEach((b, i) => b.onclick = () => choose(i));
  onKey = k => { if (k >= '1' && k <= '4') choose(+k - 1); else if (k.toLowerCase() === 'r' && mode === 'listen') speak(w.en); };
  clearInterval(quizTimer);
  quizTimer = setInterval(() => {
    const left = 1 - (performance.now() - t0) / 1000 / limit;
    tb.style.width = Math.max(0, left * 100) + '%';
    if (left < 0.3) tb.style.background = '#ff5c6f';
    if (left <= 0) choose(-1);
  }, 50);
}

function upgradeChoices() { return shuffle(UPGRADES.filter(u => !u.ok || u.ok(S.p))).slice(0, 3); }
function showUpgrades() {
  const picks = upgradeChoices();
  ui.innerHTML = `<div class="panel"><div class="tag">강화를 고르세요</div>
    <div class="opts col" style="margin-top:14px">${picks.map((u, i) => `<button><b>${i + 1}</b>${u.n} <small>${u.d}</small></button>`).join('')}</div></div>`;
  const take = i => { if (!picks[i]) return; picks[i].f(S.p); resume(); };
  [...ui.querySelectorAll('button')].forEach((b, i) => b.onclick = () => take(i));
  onKey = k => { if (k >= '1' && k <= '3') take(+k - 1); };
}
// 오답이어도 성장은 멈추지 않는다: 고를 수는 없지만 강화 하나를 받는다.
function consolation() {
  const u = rnd(upgradeChoices()); u.f(S.p);
  S.texts.push({ x: S.p.x, y: S.p.y - 50, t: 1.6, s: u.n, c: '#cfd8ff' });
  resume();
}
function resume() { clearInterval(quizTimer); ui.innerHTML = ''; onKey = null; S.paused = false; touch.id = null; S.p.inv = Math.max(S.p.inv, 1); }
function togglePause() {
  if (S.paused && !S.userPause) return;
  S.userPause = !S.userPause; S.paused = S.userPause;
  touch.id = null;
  ui.innerHTML = S.userPause ? `<div class="panel"><h1>일시정지</h1><div class="opts col"><button id="pc">계속하기 (Esc)</button><button id="pm">소리 ${muted ? '켜기' : '끄기'} (M)</button><button id="pq">그만두기</button></div></div>` : '';
  if (S.userPause) {
    document.getElementById('pc').onclick = togglePause;
    document.getElementById('pm').onclick = () => { toggleMute(); S.userPause = false; togglePause(); };
    document.getElementById('pq').onclick = () => { S.over = true; title(); };
  }
}

// 단어 주문: 처치로 게이지를 채우고, 문제를 맞히면 화면 전체 공격
function castSpell() { if (!S.paused && S.charge >= S.chargeNeed) { S.charge = 0; quiz('spell'); } }
function nova() {
  sfx('nova'); S.shake = 0.5; S.novaT = 0.5;
  for (const e of S.enemies) { hit(e, e.boss ? e.maxHp * 0.2 : 8 + S.p.dmg * 4); e.kb = 260; }
  S.chargeNeed = Math.min(30, S.chargeNeed + 3);
}

// ---------- 화면: 시작 / 단어장 / 결과 ----------
function title() {
  S = null; layout(); music('title');
  const prog = TIERS.map(t => `<span style="color:${t.color}">${t.name} ${t.words.filter(isMastered).length}/${t.words.length}</span>`).join(' · ');
  ui.innerHTML = `<div class="panel"><h1>워드 서바이버</h1><p>몰려오는 잉크 괴물을 영단어의 힘으로 5분 동안 버텨라!</p>
    <p>화면을 <b>드래그</b>하거나 <b>WASD/방향키</b>로 이동 · 공격은 자동<br>처치로 게이지를 채워 <b>단어 주문</b>(버튼/Space)을 쓰세요</p>
    <div class="opts col" style="margin-top:12px">${COURSES.map((c, i) => `<button><b>${i + 1}</b>${c.name} <small>${c.desc}</small></button>`).join('')}
    <div class="row"><button><b>B</b>단어장 <small>익힌 단어: ${prog}</small></button><button><b>N</b>오답 노트 <small>틀린 단어 ${wrongNote().length}개</small></button></div></div></div>`;
  const bs = [...ui.querySelectorAll('button')], NT = TIERS.length;
  bs.forEach((b, i) => b.onclick = () => i < COURSES.length ? newGame(i) : wordbook(i === COURSES.length ? 0 : NT));
  onKey = k => { if (k >= '1' && k <= String(COURSES.length)) newGame(+k - 1); else if (k.toLowerCase() === 'b') wordbook(0); else if (k.toLowerCase() === 'n') wordbook(NT); };
}
// 단어장. 마지막 탭은 오답 노트(틀린 단어 모음)이며, 그 단어만으로 복습 판을 시작할 수 있다.
function wordbook(ti) {
  const NT = TIERS.length, note = ti === NT, words = note ? wrongNote() : TIERS[ti].words;
  const row = w => { const s = stats[w.en]; return `<div class="${isMastered(w) ? 'm' : s && s.w > s.c ? 'x' : ''}" data-en="${w.en}"><b>${w.en}</b> ${w.ko}${s ? ` <i>${note ? '틀림 ' + s.w : s.c + '/' + (s.c + s.w)}</i>` : ''}</div>`; };
  ui.innerHTML = `<div class="panel wide"><div class="tabs">${TIERS.map((x, i) => `<button class="${i === ti ? 'on' : ''}" style="color:${x.color}">${x.name}</button>`).join('')}<button class="${note ? 'on' : ''}" style="color:#ff9aa5">오답 노트</button><button>닫기 (Esc)</button></div>
    <div class="book">${words.length ? words.map(row).join('') : '<p>아직 틀린 단어가 없습니다.</p>'}</div>
    <p>${note ? `틀린 적이 있고 아직 익히지 못한 단어 ${words.length}개 · 간격을 두고 계속 맞히면 빠집니다` : `${words.length}개 · 초록: 익힘 · 빨강: 자주 틀림`} · 단어를 누르면 발음</p>
    ${note && words.length >= 4 ? '<button id="rev">이 단어들로 복습 판 시작 (Enter)</button>' : ''}</div>`;
  const bs = [...ui.querySelectorAll('.tabs button')];
  bs.forEach((b, i) => b.onclick = () => i <= NT ? wordbook(i) : title());
  ui.querySelectorAll('.book div').forEach(d => d.onclick = () => speak(d.dataset.en));
  const rev = document.getElementById('rev'), start = () => newGame(0, words);
  if (rev) rev.onclick = start;
  onKey = k => { if (k === 'Escape') title(); else if (k === 'Enter' && rev) start(); };
}
function end(win) {
  S.over = true; S.paused = true; clearInterval(quizTimer);
  Object.values(bgm).forEach(a => a && a.pause()); sfx(win ? 'win' : 'lose');
  const total = S.right + S.wrong, acc = total ? Math.round(S.right / total * 100) : 0;
  const mm = Math.floor(S.time / 60), ss = String(Math.floor(S.time % 60)).padStart(2, '0');
  const tiers = TIERS.map((t, i) => { const s = S.tierStat[i]; return s.r + s.w ? `<span style="color:${t.color}">${t.name} ${s.r}/${s.r + s.w}</span>` : ''; }).filter(Boolean).join(' · ');
  ui.innerHTML = `<div class="panel"><h1>${win ? '🎉 생존 성공!' : '💀 쓰러졌습니다'}</h1>
    <p class="stat">${S.course.name} · 생존 ${mm}:${ss} · 처치 ${S.kills} · 레벨 ${S.level}</p>
    <p class="stat">단어 정답 ${S.right}/${total} (${acc}%) · 최고 ${S.bestCombo}연속 · 새로 익힌 단어 ${S.newMastered}개</p>
    <p>${tiers}</p>
    ${S.missed.length ? `<p>다시 볼 단어 (누르면 발음)</p><div class="wrong-list">${S.missed.map(w => `<div data-en="${w.en}"><b>${w.en}</b> ${w.ko}</div>`).join('')}</div>` : total ? '<p>틀린 단어 없이 마쳤어요!</p>' : ''}
    <button id="again">다시 하기 (Enter)</button></div>`;
  ui.querySelectorAll('.wrong-list div').forEach(d => d.onclick = () => speak(d.dataset.en));
  document.getElementById('again').onclick = title;
  onKey = null;
  setTimeout(() => { onKey = k => { if (k === 'Enter') title(); }; }, 600);
}

// ---------- 갱신 ----------
function spawnAt(t, hpMul) {
  const side = Math.floor(Math.random() * 4), m = 40;
  const x = side === 0 ? -m : side === 1 ? W + m : Math.random() * W;
  const y = side === 2 ? -m : side === 3 ? H + m : Math.random() * H;
  const hp = Math.ceil(t.hp * hpMul);
  const e = { ...t, x, y, hp, maxHp: hp, flash: 0, kb: 0, oc: 0, ph: Math.random() * 6 };
  S.enemies.push(e); return e;
}
function spawn() { spawnAt(rnd(ENEMIES.filter(t => S.time >= t.from)), 1 + S.time / 100); }
function hit(e, dmg) {
  if (e.hp <= 0) return;
  e.hp -= dmg; e.flash = 0.09;
  S.texts.push({ x: e.x, y: e.y - e.r, t: 0.5, s: String(Math.round(dmg)), c: '#fff' });
  if (e.hp <= 0) {
    S.kills++; S.charge = Math.min(S.chargeNeed, S.charge + (e.boss ? 6 : 1));
    sfx('kill', 70);
    for (let i = 0; i < (e.boss ? 40 : 7); i++) { const a = Math.random() * 7, v = 60 + Math.random() * 160; S.fx.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0.5, c: e.c }); }
    if (e.boss) { S.shake = 0.6; S.p.hp = Math.min(S.p.maxHp, S.p.hp + 30); for (let i = 0; i < 8; i++) S.gems.push({ x: e.x + Math.random() * 80 - 40, y: e.y + Math.random() * 80 - 40, v: 3 }); }
    else S.gems.push({ x: e.x, y: e.y, v: e.maxHp >= 12 ? 3 : 1 });
  }
}

function update(dt) {
  const p = S.p;
  S.time += dt;
  if (S.time >= GOAL) return end(true);

  let dx, dy;
  if (S.bot) [dx, dy] = S.bot();
  else {
    dx = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
    dy = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
    if (touch.id !== null && Math.hypot(touch.dx, touch.dy) > 8) { dx = touch.dx; dy = touch.dy; }
  }
  if (dx || dy) { const l = Math.hypot(dx, dy); p.x += dx / l * p.speed * dt; p.y += dy / l * p.speed * dt; p.walk += dt * 12; if (dx) p.face = dx > 0 ? 1 : -1; }
  p.x = Math.max(p.r, Math.min(W - p.r, p.x)); p.y = Math.max(p.r + 62, Math.min(H - p.r, p.y));
  p.inv -= dt;

  S.spawnT -= dt;
  if (S.spawnT <= 0) { S.spawnT = Math.max(0.28, 1.15 - S.time / GOAL * 0.85); spawn(); if (S.time > 180 && Math.random() < 0.3) spawn(); }
  if (S.bossAt.length && S.time >= S.bossAt[0]) {
    S.bossAt.shift(); spawnAt(BOSS, S.time < 200 ? 1 : 2.2); sfx('boss'); S.shake = 0.4;
    S.texts.push({ x: W / 2, y: H / 2 - 90, t: 2.8, s: '⚠ 저주받은 마도서 출현!', c: '#ff7b8a', big: true });
    S.texts.push({ x: W / 2, y: H / 2 - 60, t: 2.8, s: '단어 주문이 큰 피해를 줍니다', c: '#ffd75e', big: true });
  }

  let nearest = null, nd = 1e9;
  const es = S.enemies;
  for (let i = 0; i < es.length; i++) {
    const e = es[i], d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    const sp = e.speed - e.kb; e.kb = Math.max(0, e.kb - 600 * dt);
    e.x += (p.x - e.x) / d * sp * dt; e.y += (p.y - e.y) / d * sp * dt;
    for (let j = i + 1; j < es.length; j++) { // 서로 겹치지 않게 밀어낸다
      const o = es[j], ox = o.x - e.x, oy = o.y - e.y, od = Math.hypot(ox, oy) || 1, min = (e.r + o.r) * 0.8;
      if (od < min) { const push = (min - od) / 2; e.x -= ox / od * push; e.y -= oy / od * push; o.x += ox / od * push; o.y += oy / od * push; }
    }
    e.flash -= dt; e.oc -= dt;
    if (d < nd) { nd = d; nearest = e; }
    if (d < p.r + e.r && p.inv <= 0) { p.hp -= e.dmg; p.inv = 0.6; S.shake = 0.2; sfx('hurt'); S.texts.push({ x: p.x, y: p.y - 30, t: 0.7, s: '-' + e.dmg, c: '#ff7b8a' }); }
    if (p.orbit) for (let k = 0; k < p.orbit; k++) { // 회전하는 책
      const a = S.time * 3 + k * 6.283 / p.orbit, bx = p.x + Math.cos(a) * 72, by = p.y + Math.sin(a) * 72;
      if (e.oc <= 0 && Math.hypot(bx - e.x, by - e.y) < e.r + 12) { hit(e, p.dmg + 1); e.oc = 0.4; e.kb = 120; }
    }
  }
  if (p.hp <= 0) { p.hp = 0; return end(false); }

  S.fireT -= dt;
  if (S.fireT <= 0 && nearest && nd < 520) {
    S.fireT = p.rate; sfx('shoot', 60);
    const a = Math.atan2(nearest.y - p.y, nearest.x - p.x);
    for (let i = 0; i < p.shots; i++) {
      const b = a + (i - (p.shots - 1) / 2) * 0.2;
      S.bullets.push({ x: p.x, y: p.y, vx: Math.cos(b) * 460, vy: Math.sin(b) * 460, pierce: p.pierce, hit: new Set() });
    }
  }
  for (const b of S.bullets) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) b.dead = true;
    for (const e of es) {
      if (b.dead || e.hp <= 0 || b.hit.has(e)) continue;
      if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + 6) { hit(e, p.dmg); b.hit.add(e); if (!e.boss) e.kb = 90; if (b.pierce-- <= 0) b.dead = true; }
    }
  }
  S.bullets = S.bullets.filter(b => !b.dead);
  S.enemies = es.filter(e => e.hp > 0);

  for (const m of S.gems) {
    const d = Math.hypot(p.x - m.x, p.y - m.y);
    if (d < p.magnet && d > 1) { m.x += (p.x - m.x) / d * 380 * dt; m.y += (p.y - m.y) / d * 380 * dt; }
    if (d < p.r + 10) { m.dead = true; S.xp += m.v; sfx('gem', 50); }
  }
  S.gems = S.gems.filter(m => !m.dead);
  for (const t of S.texts) { t.t -= dt; if (!t.big) t.y -= 34 * dt; }
  S.texts = S.texts.filter(t => t.t > 0);
  for (const f of S.fx) { f.t -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.92; f.vy *= 0.92; }
  S.fx = S.fx.filter(f => f.t > 0);
  S.shake = Math.max(0, S.shake - dt); if (S.novaT) S.novaT = Math.max(0, S.novaT - dt);

  S.lvCd = (S.lvCd || 0) - dt;
  if (S.xp >= S.need && S.lvCd <= 0) { S.lvCd = 4; S.xp -= S.need; S.level++; S.need = 4 + S.level * 3; sfx('levelup'); if (S.autoQuiz) S.autoQuiz('level'); else quiz('level'); }
}

// ---------- 그리기 ----------
function sprite(k, x, y, size, flip, flash) {
  const im = flash ? FLASH[k] : IMG[k];
  if (!im) { g.fillStyle = '#f0f'; g.fillRect(x - 10, y - 10, 20, 20); return; }
  g.save(); g.translate(Math.round(x), Math.round(y)); if (flip) g.scale(-1, 1);
  g.drawImage(im, -size / 2, -size / 2, size, size); g.restore();
}
function shadow(x, y, w) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x, y, w, w * 0.35, 0, 0, 7); g.fill(); }

function draw(now) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (!S) { // 타이틀 배경
    if (IMG.title) g.drawImage(IMG.title, 0, 0, W, H); else { g.fillStyle = '#16213a'; g.fillRect(0, 0, W, H); }
    g.fillStyle = 'rgba(6,8,20,.45)'; g.fillRect(0, 0, W, H);
    return;
  }
  const p = S.p, t = S.time;
  if (S.shake > 0) g.translate((Math.random() - 0.5) * S.shake * 22, (Math.random() - 0.5) * S.shake * 22);
  if (IMG.ground) g.drawImage(IMG.ground, -12, -12, W + 24, H + 24); else { g.fillStyle = '#16213a'; g.fillRect(0, 0, W, H); }
  g.textAlign = 'center'; g.textBaseline = 'middle';

  for (const m of S.gems) { // 보석
    const y = m.y + Math.sin(t * 5 + m.x) * 2, big = m.v > 1, s = big ? 8 : 6;
    g.shadowColor = big ? '#ffd75e' : '#5ee0ff'; g.shadowBlur = 10; g.fillStyle = big ? '#ffd75e' : '#5ee0ff';
    g.beginPath(); g.moveTo(m.x, y - s); g.lineTo(m.x + s * 0.7, y); g.lineTo(m.x, y + s); g.lineTo(m.x - s * 0.7, y); g.fill();
    g.shadowBlur = 0; g.fillStyle = '#fff'; g.fillRect(m.x - 2, y - s * 0.5, 2, 2);
  }
  const list = [...S.enemies, p].sort((a, b) => a.y - b.y); // 아래쪽이 앞에 오도록
  for (const e of list) {
    if (e === p) {
      shadow(p.x, p.y + 26, 15);
      g.globalAlpha = p.inv > 0 && Math.floor(p.inv * 14) % 2 ? 0.45 : 1;
      sprite('hero', p.x, p.y - 4 + Math.abs(Math.sin(p.walk)) * -3, 76, p.face < 0);
      g.globalAlpha = 1;
      continue;
    }
    const bob = e.k === 'bat' ? Math.sin(t * 9 + e.ph) * 5 - 8 : Math.abs(Math.sin(t * 5 + e.ph)) * -3;
    shadow(e.x, e.y + e.size * 0.36, e.r * 0.95);
    sprite(e.k, e.x, e.y + bob, e.size, e.x > p.x, e.flash > 0);
    if (e.boss || e.hp < e.maxHp) {
      const w = e.boss ? 120 : e.r * 2, y = e.y - e.size / 2 - 6;
      g.fillStyle = '#000'; g.fillRect(e.x - w / 2 - 1, y - 1, w + 2, e.boss ? 9 : 6); g.fillStyle = e.boss ? '#c04cff' : '#ff5c6f'; g.fillRect(e.x - w / 2, y, w * Math.max(0, e.hp) / e.maxHp, e.boss ? 7 : 4);
    }
  }
  for (let k = 0; k < p.orbit; k++) { // 회전하는 책
    const a = t * 3 + k * 6.283 / p.orbit, bx = p.x + Math.cos(a) * 72, by = p.y + Math.sin(a) * 72;
    g.save(); g.translate(bx, by); g.rotate(a * 2); g.shadowColor = '#7fd4ff'; g.shadowBlur = 12;
    g.fillStyle = '#2c4fb8'; g.fillRect(-10, -8, 20, 16); g.fillStyle = '#f4ecd0'; g.fillRect(-7, -6, 14, 12); g.fillStyle = '#2c4fb8'; g.fillRect(-1, -8, 2, 16);
    g.restore();
  }
  g.shadowColor = '#ffb300'; g.shadowBlur = 12;
  for (const b of S.bullets) {
    g.strokeStyle = 'rgba(255,220,120,.5)'; g.lineWidth = 4; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * 0.035, b.y - b.vy * 0.035); g.stroke();
    g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(b.x, b.y, 5, 0, 7); g.fill();
  }
  g.shadowBlur = 0;
  for (const f of S.fx) { g.globalAlpha = Math.min(1, f.t * 3); g.fillStyle = f.c; g.fillRect(f.x - 2, f.y - 2, 5, 5); }
  g.globalAlpha = 1;
  if (S.novaT > 0) { // 단어 주문 충격파
    const k = 1 - S.novaT / 0.5;
    g.strokeStyle = `rgba(140,220,255,${1 - k})`; g.lineWidth = 14 * (1 - k) + 2; g.beginPath(); g.arc(p.x, p.y, k * 700, 0, 7); g.stroke();
    g.fillStyle = `rgba(200,240,255,${0.35 * (1 - k)})`; g.fillRect(-20, -20, W + 40, H + 40);
  }
  for (const x of S.texts) {
    g.font = x.big ? 'bold 24px sans-serif' : 'bold 15px sans-serif'; g.globalAlpha = Math.min(1, x.t * 3);
    g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(x.s, x.x, x.y); g.fillStyle = x.c; g.fillText(x.s, x.x, x.y);
  }
  g.globalAlpha = 1;
  const vg = g.createRadialGradient(W / 2, H / 2, 240, W / 2, H / 2, 620); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,10,.6)');
  g.fillStyle = vg; g.fillRect(-20, -20, W + 40, H + 40);
  if (p.hp / p.maxHp < 0.3) { g.fillStyle = `rgba(255,0,30,${0.12 + Math.sin(now / 150) * 0.06})`; g.fillRect(-20, -20, W + 40, H + 40); }

  // HUD
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = 'rgba(5,8,20,.72)'; g.fillRect(0, 0, W, 32);
  g.fillStyle = '#1c2748'; g.fillRect(0, 32, W, 6); g.fillStyle = '#5ee0ff'; g.fillRect(0, 32, W * Math.min(1, S.xp / S.need), 6);
  g.fillStyle = '#40161c'; g.fillRect(10, 8, 180, 16); g.fillStyle = '#ff5c6f'; g.fillRect(10, 8, 180 * p.hp / p.maxHp, 16);
  g.font = 'bold 12px sans-serif'; g.fillStyle = '#fff'; g.fillText(`${Math.ceil(p.hp)} / ${p.maxHp}`, 100, 17);
  g.font = 'bold 15px sans-serif';
  const left = Math.max(0, GOAL - t);
  g.fillText(`⏱ ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`, W / 2, 17);
  g.textAlign = 'left'; g.fillText(`Lv.${S.level}  ${S.course.name}`, 202, 17);
  g.textAlign = 'right'; g.fillText(`단어 ${S.right}/${S.right + S.wrong}   연속 ${S.combo}   처치 ${S.kills}${muted ? '   🔇' : ''}`, W - 12, 17);
  // 단어 주문 게이지
  const full = S.charge >= S.chargeNeed, gw = 260, gx = W / 2 - gw / 2, gy = H - 26;
  g.fillStyle = 'rgba(5,8,20,.75)'; g.fillRect(gx - 3, gy - 3, gw + 6, 20);
  g.fillStyle = full ? (Math.floor(now / 250) % 2 ? '#fff3b0' : '#ffd75e') : '#7f6bff'; g.fillRect(gx, gy, gw * S.charge / S.chargeNeed, 14);
  g.textAlign = 'center'; g.font = 'bold 12px sans-serif'; g.fillStyle = full ? '#201400' : '#dfe6ff';
  g.fillText(full ? 'SPACE: 단어 주문 발동!' : `단어 주문 ${Math.floor(S.charge)}/${S.chargeNeed}`, W / 2, gy + 8);
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (S && !S.paused) update(dt);
  draw(now);
  requestAnimationFrame(loop);
}
layout();
loading.then(() => { title(); requestAnimationFrame(loop); });

// ---------- 자동 플레이 테스트 (콘솔에서 __sim(정답률, 코스) 호출) ----------
// 화면 없이 한 판을 끝까지 돌려 난이도와 출제 분포를 확인한다. 실제 플레이와 같은 update/applyAnswer를 쓴다.
window.__sim = (accuracy = 0.7, ci = 0, useSpell = true) => {
  const save = stats, m = muted; stats = {}; muted = true; // 실제 학습 기록은 건드리지 않는다
  const _ls = localStorage.setItem; localStorage.setItem = () => {};
  newGame(ci);
  const tiers = TIERS.map(() => 0), log = [];
  const ask = kind => {
    const w = pickWord(kind === 'spell'); tiers[w.tier]++;
    const ok = Math.random() < accuracy; applyAnswer(w, ok, false);
    if (ok) { if (kind === 'spell') nova(); else rnd(upgradeChoices()).f(S.p); }
    else if (kind === 'spell') S.charge = S.chargeNeed * 0.4;
    else rnd(upgradeChoices()).f(S.p); // 오답 위로 강화
  };
  S.autoQuiz = ask;
  S.bot = () => { // 가까운 적에게서 도망치고 보석을 줍는 단순한 조종
    const p = S.p; let x = (W / 2 - p.x) * 0.004, y = (H / 2 - p.y) * 0.004;
    for (const e of S.enemies) { const d = Math.hypot(p.x - e.x, p.y - e.y); if (d < 170) { x += (p.x - e.x) / d * (170 - d) / 60; y += (p.y - e.y) / d * (170 - d) / 60; } }
    let gm = null, gd = 220; for (const q of S.gems) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < gd) { gd = d; gm = q; } }
    if (gm) { x += (gm.x - p.x) / gd * 0.8; y += (gm.y - p.y) / gd * 0.8; }
    return Math.hypot(x, y) < 0.05 ? [0, 0] : [x, y];
  };
  let n = 0, maxE = 0;
  while (!S.over && n++ < 20000) {
    if (useSpell && S.charge >= S.chargeNeed) { S.charge = 0; ask('spell'); }
    update(1 / 30); maxE = Math.max(maxE, S.enemies.length);
    if (n % 900 === 0 && !S.over) log.push({ t: Math.round(S.time), hp: Math.round(S.p.hp), lv: S.level, enemies: S.enemies.length });
  }
  const r = { win: S.time >= GOAL, time: Math.round(S.time), level: S.level, kills: S.kills, quizzes: S.right + S.wrong, right: S.right, tiers, maxEnemies: maxE, hp: Math.round(S.p.hp), log };
  stats = save; muted = m; localStorage.setItem = _ls; title();
  return r;
};
