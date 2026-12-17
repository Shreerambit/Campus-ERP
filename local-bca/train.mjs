// Multiclass logistic regression with binary word features. No student data.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const lib = new URL('../src/lib/', import.meta.url);
const papers = JSON.parse(readFileSync(new URL('bca2026.json', lib)));
const aliases = {
  DSC13: [
    'internet technologies',
    'internet technology',
    'mern',
    'internet tech',
    'nodejs react',
  ],
  DSC14: ['power bi', 'powerbi', 'data analytics', 'dax', 'power query'],
  DSC15: [
    'mobile application development',
    'mobile apps',
    'mobile app',
    'react native',
    'mobile development',
  ],
  DSC16: ['software engineering', 'software engg', 'se theory'],
  COM4: [
    'internship',
    'internships',
    'skill practical',
    'industrial internship',
  ],
  DSC17: ['angular', 'typescript', 'angular framework', 'angular typescript'],
  DSC18: [
    'ai',
    'artificial intelligence',
    'ai applications',
    'ai and applications',
  ],
  DSC19: ['cloud computing', 'cloud', 'cloud services'],
  DSC20: ['cyber security', 'cybersecurity', 'cyber'],
  DSC21: [
    'project',
    'project work',
    'case study',
    'research methodology',
    'final project',
  ],
};
const tokens = (s) => [...new Set(s.toLowerCase().match(/[a-z0-9]+/g) || [])];
const docs = [];
papers.forEach((p, i) => {
  const lab = p.name.endsWith(' Lab');
  const examples = [
    p.code,
    p.name,
    ...aliases[p.category].flatMap((a) =>
      lab ? [a + ' lab', a + ' practical'] : [a, a + ' theory'],
    ),
  ];
  for (const phrase of examples) docs.push([tokens(phrase), i]);
});
const weights = Object.fromEntries(
  [...new Set(docs.flatMap(([words]) => words))].map((w) => [
    w,
    papers.map(() => 0),
  ]),
);
function scores(words) {
  return papers.map((_, i) =>
    words.reduce((s, t) => s + (weights[t]?.[i] || 0), 0),
  );
}
for (let epoch = 0; epoch < 240; epoch++) {
  for (const [words, label] of docs) {
    const exp = scores(words).map(Math.exp),
      sum = exp.reduce((a, b) => a + b);
    for (const word of words)
      weights[word].forEach(
        (w, i) =>
          (weights[word][i] +=
            0.085 * ((label === i ? 1 : 0) - exp[i] / sum - 0.001 * w)),
      );
  }
}
for (const [words, i] of docs) {
  const s = scores(words);
  assert.equal(s.indexOf(Math.max(...s)), i, words.join(' '));
}
for (const [question, code] of [
  ['How many credits for Power BI lab?', '2E5XXXM014L'],
  ['show assessment for cloud computing', '2E6XXXM19T'],
  ['what is the exam duration of mobile app development', '2E5XXXM015T'],
  ['how much is the AI lab worth', '2E6XXXM18L'],
  ['Angular theory marks', '2E6XXXM17T'],
  ['semester 5 software engineering weekly hours', '2E5XXXM016T'],
]) {
  const s = scores(tokens(question));
  assert.equal(papers[s.indexOf(Math.max(...s))].code, code);
}
writeFileSync(
  new URL('paperModel.json', lib),
  JSON.stringify({ codes: papers.map((p) => p.code), weights }, (_, v) =>
    typeof v === 'number' ? +v.toFixed(5) : v,
  ) + '\n',
);
console.log(
  docs.length,
  'training examples,',
  papers.length,
  'papers, 6 question checks passed',
);
