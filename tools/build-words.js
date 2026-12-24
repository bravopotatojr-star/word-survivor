// data/tier0~3.txt("영어:뜻" 한 줄씩)를 검사하고 words.js를 만든다.  실행: node tools/build-words.js
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
// 화면에 보이는 등급 이름. 학년·시험 이름은 쓰지 않는다(공부 앱처럼 보이지 않게).
// 순서는 쉬운 것부터: tier0 기초, tier1 심화, tier2 상급, tier3 최상급.
const META = [
  { name: 'COMMON', color: '#8ef0a0' }, { name: 'RARE', color: '#5ee0ff' },
  { name: 'EPIC', color: '#ffd75e' }, { name: 'LEGEND', color: '#ff7b8a' },
];
const seenEn = new Map(), report = [];
const tiers = META.map((m, i) => {
  const file = path.join(root, 'data', `tier${i}.txt`), seenKo = new Set(), words = [];
  // 품사와 추가 뜻: data/moreN.txt, 한 줄에 "영어:품사:뜻;뜻". 없는 단어는 품사·추가 뜻 없이 나간다.
  const more = {}, mf = path.join(root, 'data', `more${i}.txt`);
  if (fs.existsSync(mf)) for (const raw of fs.readFileSync(mf, 'utf8').split(/\r?\n/)) {
    const mm = /^([a-z]+):((?:명|동|형|부|전|접|대|감)(?:\/(?:명|동|형|부|전|접|대|감))?):([^:,()\/]+)$/.exec(raw.trim());
    if (mm) more[mm[1]] = [mm[2], mm[3]]; else if (raw.trim()) report.push(`${m.name}: more 형식 오류 "${raw.trim()}"`);
  }
  if (!fs.existsSync(file)) { report.push(`${m.name}: 파일 없음`); return { ...m, words }; }
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const mt = /^([a-z]+):([^:,()\/]+)$/.exec(line);
    if (!mt) { report.push(`${m.name}: 형식 오류 "${line}"`); continue; }
    const en = mt[1], ko = mt[2].trim();
    if (seenEn.has(en)) { report.push(`중복 제외 ${en} (${META[seenEn.get(en)].name} / ${m.name})`); continue; } // 낮은 단계 것을 남긴다
    if (seenKo.has(ko)) { report.push(`${m.name}: 뜻 중복 제외 ${en}:${ko}`); continue; }
    seenEn.set(en, i); seenKo.add(ko);
    const x = more[en], ex = x ? x[1].split(';').map(t => t.trim()).filter(t => t && t !== ko) : [];
    if (!x) report.push(`${m.name}: 품사 없음 ${en}`);
    words.push(`${en}:${ko}:${x ? x[0] : ''}:${ex.join(';')}`);
  }
  return { ...m, words };
});
const out = `// tools/build-words.js가 data/tier*.txt에서 만든 파일이다. 직접 고치지 말고 data 쪽을 고친 뒤 다시 만든다.
// 어휘 4단계. 쉬운 것부터 어려운 것까지 난이도로 나눈 목록이다(공식 목록 전체가 아님).
const parse = s => s.split(',').map(x => { const [en, ko, p, more] = x.split(':'); return { en, ko, p, more: more ? more.split(';') : [] }; });
const TIERS = [
${tiers.map(t => `  { name: '${t.name}', color: '${t.color}', words: parse('${t.words.join(',')}') },`).join('\n')}
];
TIERS.forEach((t, i) => t.words.forEach(w => { w.tier = i; }));

// 난이도별 출제 비율 [COMMON, RARE, EPIC, LEGEND]. 비율은 화면에 보이지 않는다.
// start에서 시작해 한 판 동안 end로 옮겨 간다.
const COURSES = [
  { name: 'EASY', start: [0.85, 0.15, 0, 0], end: [0.55, 0.45, 0, 0] }, // COMMON·RARE만
  { name: 'NORMAL', start: [0.2, 0.3, 0.45, 0.05], end: [0, 0.2, 0.55, 0.25] },
  { name: 'HARD', start: [0, 0.2, 0.4, 0.4], end: [0, 0, 0.3, 0.7] },
];
`;
fs.writeFileSync(path.join(root, 'words.js'), out);
console.log(tiers.map(t => `${t.name} ${t.words.length}`).join(' · '), '· 합계', tiers.reduce((a, t) => a + t.words.length, 0));
console.log(report.length ? report.join('\n') : '문제 없음');
