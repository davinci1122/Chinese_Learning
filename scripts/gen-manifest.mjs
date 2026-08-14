// Generate the unit master (sections.json) from the book's audio files.
// Reads ID3 tags (title / track) + duration via ffprobe, classifies each
// track by the book's fixed structure, and writes app/public/sections.json.
//
// Usage (from repo root):  node scripts/gen-manifest.mjs
import { readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AUDIO_DIR = join(ROOT, '音声ファイル');
const OUT = join(ROOT, 'app', 'public', 'sections.json');

function probe(file) {
  const out = execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration:format_tags=title,track',
    '-of', 'json', file,
  ]).toString();
  const json = JSON.parse(out);
  const tags = json.format?.tags ?? {};
  return {
    duration: Number(json.format?.duration ?? 0),
    title: tags.title ?? '',
    track: Number(tags.track ?? 0),
  };
}

// Classify by the fixed track ranges of『新ゼロからスタート中国語単語 BASIC 1000』.
function classify(track, title) {
  let group = 'その他';
  let type = 'vocab'; // 'intro' | 'grammar' | 'vocab' | 'pronunciation'
  if (track === 1) { group = '動詞'; type = 'intro'; }
  else if (track === 2) { group = '動詞'; type = 'grammar'; }
  else if (track >= 3 && track <= 12) { group = '動詞'; }
  else if (track === 13) { group = '形容詞'; type = 'grammar'; }
  else if (track >= 14 && track <= 21) { group = '形容詞'; }
  else if (track === 22) { group = '副詞'; type = 'grammar'; }
  else if (track >= 23 && track <= 26) { group = '副詞'; }
  else if (track >= 27 && track <= 31) { group = '文法語'; }
  else if (track >= 32 && track <= 80) { group = '名詞'; }
  else if (track === 81) { group = 'その他'; }
  else if (track >= 82 && track <= 94) { group = '発音'; type = 'pronunciation'; }
  return { group, type };
}

// Collapse the "1  基本の動作" double-space into a readable display title.
function displayTitle(title) {
  return title.replace(/\s+/g, ' ').trim();
}

const files = readdirSync(AUDIO_DIR)
  .filter((f) => f.toLowerCase().endsWith('.mp3'))
  .sort();

let currentNounSub = null;
const sections = files.map((file) => {
  const id = file.replace(/\.mp3$/i, '');
  const { duration, title, track } = probe(join(AUDIO_DIR, file));
  const { group, type } = classify(track, title);

  // Build a 2-level tree for 名詞: "名詞N テーマ" headers become the subgroup
  // label, inherited by the subtopic tracks that follow until the next header.
  let subgroup = null;
  let isOverview = false;
  if (group === '名詞') {
    const m = title.match(/^名詞\s*\d+\s+(.*)$/);
    if (m) { currentNounSub = m[1].trim(); isOverview = true; }
    subgroup = currentNounSub;
  } else {
    currentNounSub = null;
  }

  const isDrill = type === 'pronunciation' && title.includes('発音練習');

  return {
    id,
    track,
    file,
    src: `/audio/${file}`,
    title: displayTitle(title),
    group,
    subgroup,
    type,
    isOverview,
    isDrill,
    duration: Math.round(duration * 10) / 10,
  };
});

sections.sort((a, b) => a.track - b.track);

const manifest = {
  book: '新ゼロからスタート中国語単語 BASIC 1000',
  author: '王丹',
  generatedFrom: '音声ファイル/*.mp3 (ID3 tags via ffprobe)',
  count: sections.length,
  sections,
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`Wrote ${sections.length} sections -> ${OUT}`);
