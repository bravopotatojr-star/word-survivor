// data/tier0~3.txt("영어:뜻" 한 줄씩)를 검사하고 words.js를 만든다.  실행: node tools/build-words.js
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const META = [
  { name: '중등 기본', color: '#8ef0a0' }, { name: '중등 심화', color: '#5ee0ff' },
  { name: '고등 필수', color: '#ffd75e' }, { name: '수능 고난도', color: '#ff7b8a' },
];
const seenEn = new Map(), report = [];
const tiers = META.map((m, i) => {
  const file = path.join(root, 'data', `tier${i}.txt`), seenKo = new Set(), words = [];
  if (!fs.existsSync(file)) { report.push(`${m.name}: 파일 없음`); return { ...m, words }; }
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const mt = /^([a-z]+):([^:,()\/]+)$/.exec(line);
    if (!mt) { report.push(`${m.name}: 형식 오류 "${line}"`); continue; }
    const en = mt[1], ko = mt[2].trim();
    if (seenEn.has(en)) { report.push(`중복 제외 ${en} (${META[seenEn.get(en)].name} / ${m.name})`); continue; } // 낮은 단계 것을 남긴다
    if (seenKo.has(ko)) { report.push(`${m.name}: 뜻 중복 제외 ${en}:${ko}`); continue; }
    seenEn.set(en, i); seenKo.add(ko); words.push(`${en}:${ko}`);
  }
  return { ...m, words };
});
const out = `// tools/build-words.js가 data/tier*.txt에서 만든 파일이다. 직접 고치지 말고 data 쪽을 고친 뒤 다시 만든다.
// 어휘 4단계. 교육과정 기본 어휘와 수능·모의고사 빈출 범위를 기준으로 고른 목록이다(공식 목록 전체가 아님).
const parse = s => s.split(',').map(p => { const [en, ko] = p.split(':'); return { en, ko }; });
const TIERS = [
${tiers.map(t => `  { name: '${t.name}', color: '${t.color}', words: parse('${t.words.join(',')}') },`).join('\n')}
];
TIERS.forEach((t, i) => t.words.forEach(w => { w.tier = i; }));

// 코스별 출제 비율 [중등 기본, 중등 심화, 고등 필수, 수능 고난도].
// start에서 시작해 한 판 동안 end로 옮겨 가며, 한 판 평균이 desc의 숫자가 된다.
const COURSES = [
  { name: '중등 코스', desc: '중등 기본 45% · 중등 심화 35% · 고등 15% · 수능 5%', start: [0.6, 0.3, 0.1, 0], end: [0.3, 0.4, 0.2, 0.1] },
  { name: '고등 코스', desc: '중등 기본 10% · 중등 심화 25% · 고등 50% · 수능 15%', start: [0.2, 0.3, 0.45, 0.05], end: [0, 0.2, 0.55, 0.25] },
  { name: '수능 코스', desc: '중등 심화 10% · 고등 35% · 수능 55%', start: [0, 0.2, 0.4, 0.4], end: [0, 0, 0.3, 0.7] },
];
`;
fs.writeFileSync(path.join(root, 'words.js'), out);
console.log(tiers.map(t => `${t.name} ${t.words.length}`).join(' · '), '· 합계', tiers.reduce((a, t) => a + t.words.length, 0));
console.log(report.length ? report.join('\n') : '문제 없음');
