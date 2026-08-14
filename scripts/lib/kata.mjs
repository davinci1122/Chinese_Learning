// Approximate pinyin(syllable) -> katakana, for a beginner pronunciation aid.
// Rule-based composition (initial x final). Not identical to any one textbook;
// prioritises consistency. Pinyin itself remains the authoritative reading.

// consonant × vowel-row (a i u e o)
const CV = {
  '':  ['ア', 'イ', 'ウ', 'エ', 'オ'],
  b:   ['バ', 'ビ', 'ブ', 'ベ', 'ボ'],
  p:   ['パ', 'ピ', 'プ', 'ペ', 'ポ'],
  m:   ['マ', 'ミ', 'ム', 'メ', 'モ'],
  f:   ['ファ', 'フィ', 'フ', 'フェ', 'フォ'],
  d:   ['ダ', 'ディ', 'ドゥ', 'デ', 'ド'],
  t:   ['タ', 'ティ', 'トゥ', 'テ', 'ト'],
  n:   ['ナ', 'ニ', 'ヌ', 'ネ', 'ノ'],
  l:   ['ラ', 'リ', 'ル', 'レ', 'ロ'],
  g:   ['ガ', 'ギ', 'グ', 'ゲ', 'ゴ'],
  k:   ['カ', 'キ', 'ク', 'ケ', 'コ'],
  h:   ['ハ', 'ヒ', 'フ', 'ヘ', 'ホ'],
  j:   ['ジャ', 'ジ', 'ジュ', 'ジェ', 'ジョ'],
  q:   ['チャ', 'チ', 'チュ', 'チェ', 'チョ'],
  x:   ['シャ', 'シ', 'シュ', 'シェ', 'ショ'],
  zh:  ['ジャ', 'ジ', 'ジュ', 'ジェ', 'ジョ'],
  ch:  ['チャ', 'チ', 'チュ', 'チェ', 'チョ'],
  sh:  ['シャ', 'シ', 'シュ', 'シェ', 'ショ'],
  r:   ['ラ', 'リ', 'ル', 'レ', 'ロ'],
  z:   ['ザ', 'ジ', 'ズ', 'ゼ', 'ゾ'],
  c:   ['ツァ', 'ツィ', 'ツ', 'ツェ', 'ツォ'],
  s:   ['サ', 'シ', 'ス', 'セ', 'ソ'],
};

const VOWEL_IDX = { a: 0, i: 1, u: 2, e: 3, o: 4 };

// final -> [leadVowel, codaKana]
const FINALS = {
  a: ['a', ''], o: ['o', ''], e: ['e', 'ー'], ê: ['e', ''],
  ai: ['a', 'イ'], ei: ['e', 'イ'], ao: ['a', 'オ'], ou: ['o', 'ウ'],
  an: ['a', 'ン'], en: ['e', 'ン'], ang: ['a', 'ン'], eng: ['e', 'ン'], ong: ['o', 'ン'], er: ['a', 'ル'],
  i: ['i', 'ー'], ia: ['i', 'ア'], ie: ['i', 'エ'], iao: ['i', 'アオ'], iu: ['i', 'ウ'],
  ian: ['i', 'エン'], in: ['i', 'ン'], iang: ['i', 'アン'], ing: ['i', 'ン'], iong: ['i', 'オン'],
  u: ['u', 'ー'], ua: ['u', 'ア'], uo: ['u', 'オ'], uai: ['u', 'アイ'], ui: ['u', 'エイ'],
  uan: ['u', 'アン'], un: ['u', 'ン'], uang: ['u', 'アン'], ueng: ['u', 'オン'],
  // full spellings of the same finals (uei=ui, uen=un, iou=iu)
  uei: ['u', 'エイ'], uen: ['u', 'ン'], iou: ['i', 'ウ'],
  ü: ['ü', 'ー'], üe: ['ü', 'エ'], üan: ['ü', 'エン'], ün: ['ü', 'ン'],
};

// ü-based leading kana per initial (j/q/x/y/l/n + ü)
const YU = { '': 'ユ', j: 'ジュ', q: 'チュ', x: 'シュ', y: 'ユ', l: 'リュ', n: 'ニュ' };

function syllableToKata(raw) {
  let s = raw.toLowerCase().replace(/[1-5]/g, '').trim();
  if (!s) return '';
  s = s.replace(/v/g, 'ü').replace(/u:/g, 'ü');
  // ü spelled u after j/q/x/y
  s = s.replace(/^([jqxy])u/, '$1ü');

  // retroflex / dental apical i: zhi chi shi ri zi ci si -> consonant + long mark
  const apical = { zhi: 'ジー', chi: 'チー', shi: 'シー', ri: 'リー', zi: 'ズー', ci: 'ツー', si: 'スー' };
  if (apical[s]) return apical[s];

  // standalone whole-syllable forms (y-/w- glide syllables + er)
  const whole = {
    er: 'アル',
    yi: 'イー', ya: 'ヤ', yao: 'ヤオ', ye: 'イエ', you: 'ヨウ', yan: 'イエン', yang: 'ヤン',
    yin: 'イン', ying: 'イン', yong: 'ヨン', yo: 'ヨ', yu: 'ユイ', yue: 'ユエ', yuan: 'ユエン', yun: 'ユン',
    wu: 'ウー', wa: 'ワ', wo: 'ウォ', wai: 'ワイ', wei: 'ウェイ', wan: 'ワン', wen: 'ウェン',
    wang: 'ワン', weng: 'ウォン',
  };
  if (whole[s]) return whole[s];

  // split initial
  let initial = '';
  const m = s.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/);
  if (m) initial = m[1];
  let final = s.slice(initial.length);

  // y/w initials act as glides
  if (initial === 'y') {
    initial = '';
    if (!final.startsWith('i') && !final.startsWith('ü')) final = 'i' + final;
  } else if (initial === 'w') {
    initial = '';
    if (!final.startsWith('u')) final = 'u' + final;
  }

  if (final.startsWith('ü')) {
    const lead = YU[initial] ?? 'ユ';
    const rest = FINALS['ü' + final.slice(1)]?.[1] ?? (FINALS[final]?.[1] ?? '');
    return lead + rest;
  }

  const f = FINALS[final];
  if (!f) {
    // fallback: try to map first vowel
    return raw;
  }
  const [lead, coda] = f;
  const row = CV[initial] ?? CV[''];
  const vidx = VOWEL_IDX[lead] ?? 0;
  return (row[vidx] ?? 'ア') + coda;
}

export function pinyinToKatakana(pinyinArr) {
  return pinyinArr.map(syllableToKata).join('');
}

export { syllableToKata };
