// Transcribe audio tracks with whisper.cpp -> scripts/transcripts/<id>.json
//
//   node scripts/transcribe.mjs 003 004          # specific tracks
//   node scripts/transcribe.mjs vocab            # all type=vocab tracks
//   node scripts/transcribe.mjs vocab --force     # re-transcribe existing
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, copyFileSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AUDIO = join(ROOT, '音声ファイル');
const MODEL = join(ROOT, '.models', 'ggml-large-v3-turbo.bin');
const TR = join(ROOT, 'scripts', 'transcripts');
const TMP = '/tmp/cnwav';
mkdirSync(TR, { recursive: true });
mkdirSync(TMP, { recursive: true });

const args = process.argv.slice(2);
const force = args.includes('--force');
let ids = args.filter((a) => !a.startsWith('--'));
if (ids[0] === 'vocab') {
  const sec = JSON.parse(readFileSync(join(ROOT, 'app', 'public', 'sections.json'), 'utf8'));
  ids = sec.sections.filter((s) => s.type === 'vocab').map((s) => s.id);
}

console.log(`transcribing ${ids.length} track(s)`);
let done = 0;
for (const id of ids) {
  const out = join(TR, `${id}.json`);
  if (existsSync(out) && !force) {
    console.log(`skip ${id} (exists)`);
    done++;
    continue;
  }
  const src = join(AUDIO, `${id}.mp3`);
  if (!existsSync(src)) {
    console.log(`MISSING audio ${id}`);
    continue;
  }
  const wav = join(TMP, `${id}.wav`);
  spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', src, '-ar', '16000', '-ac', '1', wav]);
  spawnSync('whisper-cli', ['-m', MODEL, '-l', 'zh', '-oj', '-of', join(TMP, id), '-f', wav], { stdio: 'ignore' });
  const produced = join(TMP, `${id}.json`);
  if (existsSync(produced)) {
    copyFileSync(produced, out);
    done++;
    console.log(`done ${id}  (${done}/${ids.length})`);
  } else {
    console.log(`FAILED ${id}`);
  }
}
console.log(`finished: ${done}/${ids.length}`);
