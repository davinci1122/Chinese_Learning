// Cut per-word audio clips out of a section MP3 using silence boundaries.
//
// The book's audio plays, per section: an optional spoken header, then each
// entry = "word + example sentence + repeat pauses", separated by ~2s silence.
// We split on long silences; each resulting entry maps to one book word.
//
// Usage:
//   node scripts/segment.mjs <sectionId> <titleOffset> <fromWord> <toWord>
//   e.g. node scripts/segment.mjs 003 1 8 12
//     titleOffset=1 means entry 0 is the section-name header, so word N = entry N.
//     titleOffset=0 means entry 0 is already word 1, so word N = entry N-1.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AUDIO = join(ROOT, '音声ファイル');
const CLIPS = join(ROOT, 'app', 'public', 'clips');

const BIG_SILENCE = 1.8; // seconds — entry separator
const PAD_HEAD = 0.08;
const PAD_TAIL = 0.12;

function ffprobeDuration(file) {
  const r = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file],
    { encoding: 'utf8' },
  );
  return Number(r.stdout.trim());
}

function detectEntries(file, duration) {
  const r = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', file, '-af', 'silencedetect=noise=-33dB:d=0.35', '-f', 'null', '-'],
    { encoding: 'utf8' },
  );
  const log = r.stderr;
  const sil = [];
  let start = null;
  for (const line of log.split('\n')) {
    let m = line.match(/silence_start:\s*([\d.]+)/);
    if (m) start = Number(m[1]);
    m = line.match(/silence_end:\s*([\d.]+)/);
    if (m && start != null) {
      sil.push([start, Number(m[1])]);
      start = null;
    }
  }
  const boundaries = sil.filter(([s, e]) => e - s >= BIG_SILENCE);
  const segs = [];
  let cur = 0;
  for (const [s, e] of boundaries) {
    segs.push([cur, s]);
    cur = e;
  }
  segs.push([cur, duration]);
  return segs.filter(([a, b]) => b - a > 0.4);
}

function cut(file, start, end, out) {
  const s = Math.max(0, start - PAD_HEAD);
  const dur = end - start + PAD_HEAD + PAD_TAIL;
  spawnSync(
    'ffmpeg',
    ['-y', '-hide_banner', '-nostats', '-ss', String(s), '-t', String(dur), '-i', file, '-c:a', 'libmp3lame', '-q:a', '4', out],
    { stdio: 'ignore' },
  );
}

const [sec, offStr, fromStr, toStr] = process.argv.slice(2);
if (!sec) {
  console.error('usage: node scripts/segment.mjs <sectionId> <titleOffset> <fromWord> <toWord>');
  process.exit(1);
}
const titleOffset = Number(offStr ?? 1);
const file = join(AUDIO, `${sec}.mp3`);
const duration = ffprobeDuration(file);
const entries = detectEntries(file, duration);
console.log(`section ${sec}: ${entries.length} entries, duration ${duration.toFixed(1)}s`);

mkdirSync(CLIPS, { recursive: true });
const from = fromStr ? Number(fromStr) : 1;
const to = toStr ? Number(toStr) : entries.length - titleOffset;

for (let word = from; word <= to; word++) {
  // With titleOffset=1: entry 0 = header, so word N lives at entry index N.
  const idx = titleOffset === 1 ? word : word - 1;
  const seg = entries[idx];
  if (!seg) {
    console.warn(`  word ${word}: no entry (idx ${idx})`);
    continue;
  }
  const name = `${sec}-${String(word).padStart(2, '0')}.mp3`;
  cut(file, seg[0], seg[1], join(CLIPS, name));
  console.log(`  word ${word} -> entry ${idx}  ${seg[0].toFixed(2)}-${seg[1].toFixed(2)}s  ${name}`);
}
