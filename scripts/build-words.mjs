// Turn whisper transcript JSON(s) into structured word cards + audio clips.
// Each audio entry = [Chinese headword] [Japanese meaning] [Chinese example].
//
//   node scripts/build-words.mjs inspect <transcript.json>
//   node scripts/build-words.mjs build 003 004      # specific tracks
//   node scripts/build-words.mjs build all          # every transcript present
//
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';
import { pinyin } from 'pinyin-pro';
import { pinyinToKatakana } from './lib/kata.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AUDIO = join(ROOT, '音声ファイル');
const TR = join(ROOT, 'scripts', 'transcripts');
const CLIPS = join(ROOT, 'app', 'public', 'clips');
const SECTIONS = join(ROOT, 'app', 'public', 'sections.json');
const CORRECTIONS = join(ROOT, 'scripts', 'corrections.json');
const TRANSLATIONS = join(ROOT, 'scripts', 'translations'); // *.json of { id: 例文の日本語訳 }
const OUT = join(ROOT, 'app', 'public', 'words.json');

const t2s = OpenCC.Converter({ from: 't', to: 'cn' });
const isJa = (t) => /[぀-ゟ゠-ヿ]/.test(t);
const py = (text, tone = 'symbol') => pinyin(text, { toneType: tone });
const pyArrNone = (text) => pinyin(text, { type: 'array', toneType: 'none', nonZh: 'removed' });

function loadSegments(jsonPath) {
  const d = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const segs = [];
  for (const s of d.transcription ?? []) {
    const text = (s.text ?? '').trim();
    if (!text) continue;
    const prev = segs[segs.length - 1];
    if (prev && prev.text === text) {
      prev.to = s.offsets.to;
      continue;
    }
    segs.push({ from: s.offsets.from, to: s.offsets.to, text });
  }
  return segs;
}

function reduceText(parts, sep) {
  let acc = '';
  for (const p of parts.map((x) => x.text.trim())) {
    if (!acc) acc = p;
    else if (p.startsWith(acc)) acc = p;
    else if (acc.endsWith(p)) continue;
    else acc = acc + sep + p;
  }
  return acc;
}

function parseEntries(segs) {
  let i = 0;
  while (i < segs.length && isJa(segs[i].text)) i++; // skip leading title
  const entries = [];
  while (i < segs.length) {
    if (isJa(segs[i].text)) {
      i++;
      continue;
    }
    const head = segs[i];
    i++;
    const meaningParts = [];
    while (i < segs.length && isJa(segs[i].text)) meaningParts.push(segs[i++]);
    const exParts = [];
    while (i < segs.length && !isJa(segs[i].text)) {
      const nextIsHead = i + 1 < segs.length && isJa(segs[i + 1].text);
      if (nextIsHead) break;
      exParts.push(segs[i++]);
    }
    entries.push({ head, meaningParts, exParts });
  }
  return entries;
}

function withReadings(hanzi) {
  return { hanzi, pinyin: py(hanzi), katakana: pinyinToKatakana(pyArrNone(hanzi)) };
}

function buildEntry(e, corr) {
  let hanzi = t2s(e.head.text).replace(/\s/g, '');
  let meaning = reduceText(e.meaningParts, '、');
  let example = t2s(reduceText(e.exParts, '')).replace(/\s/g, '');
  if (corr?.hanzi) hanzi = corr.hanzi;
  if (corr?.meaning) meaning = corr.meaning;
  if (corr?.example) example = corr.example;
  return {
    ...withReadings(hanzi),
    meaning,
    example: example ? withReadings(example) : null,
    wordTs: [e.head.from, e.head.to],
    exTs: e.exParts.length ? [e.exParts[0].from, e.exParts[e.exParts.length - 1].to] : null,
  };
}

function cut(srcMp3, ms0, ms1, out, padHead = 0.05, padTail = 0.15) {
  if (existsSync(out)) return; // reuse existing clip (text-only fixes stay fast)
  const s = Math.max(0, ms0 / 1000 - padHead);
  const dur = (ms1 - ms0) / 1000 + padHead + padTail;
  spawnSync(
    'ffmpeg',
    ['-y', '-hide_banner', '-nostats', '-ss', String(s), '-t', String(dur), '-i', srcMp3, '-c:a', 'libmp3lame', '-q:a', '5', out],
    { stdio: 'ignore' },
  );
}

// whisper hallucinations that show up on trailing silence/music
const HALLUC = ['点赞', '订阅', '打赏', '明镜', '转发', '栏目', '点点', '视频', '感谢观看'];
function isGarbledExample(hz, ex) {
  if (HALLUC.some((h) => ex.includes(h))) return true;
  if (ex.length > 13) return true; // beginner examples are short; long = merged run-on
  if (![...hz].some((c) => ex.includes(c))) return true; // example must contain the word
  return false;
}

// ---- modes ----
const [mode, ...rest] = process.argv.slice(2);

if (mode === 'inspect') {
  const entries = parseEntries(loadSegments(rest[0])).map((e) => buildEntry(e));
  console.log(`entries: ${entries.length}\n`);
  entries.forEach((w, i) => {
    console.log(`#${i + 1}  ${w.hanzi} [${w.pinyin}] ${w.katakana}  — ${w.meaning}`);
    if (w.example) console.log(`     ${w.example.hanzi} [${w.example.pinyin}] ${w.example.katakana}`);
  });
} else if (mode === 'build') {
  const sections = JSON.parse(readFileSync(SECTIONS, 'utf8')).sections;
  const meta = new Map(sections.map((s) => [s.id, s]));
  const corrections = existsSync(CORRECTIONS) ? JSON.parse(readFileSync(CORRECTIONS, 'utf8')) : {};
  const exjp = {};
  if (existsSync(TRANSLATIONS)) {
    for (const f of readdirSync(TRANSLATIONS).filter((f) => f.endsWith('.json'))) {
      Object.assign(exjp, JSON.parse(readFileSync(join(TRANSLATIONS, f), 'utf8')));
    }
  }
  let ids = rest;
  if (rest[0] === 'all') {
    ids = readdirSync(TR).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', '')).sort();
  }
  mkdirSync(CLIPS, { recursive: true });
  const NOUNS = join(ROOT, 'scripts', 'nouns');

  const words = [];
  const seen = new Set(); // dedup same headword within a subgroup (noun overview vs sub-tracks)
  for (const id of ids) {
    const trPath = join(TR, `${id}.json`);
    if (!existsSync(trPath)) {
      console.log(`no transcript ${id}`);
      continue;
    }
    // tracks with an authored noun list are handled below, not by the sentence parser
    if (existsSync(join(NOUNS, `${id}.json`))) continue;
    const m = meta.get(id) ?? {};
    const srcMp3 = join(AUDIO, `${id}.mp3`);
    const entries = parseEntries(loadSegments(trPath));
    let n = 0;
    for (const e of entries) {
      n++;
      const wid = `${id}-${String(n).padStart(2, '0')}`;
      const corr = corrections[wid];
      const w = buildEntry(e, corr);
      if (corr?.drop) continue; // manually dropped bad entry
      // drop titles (no meaning) and garbled headwords (merged sentence / leaked kana)
      if (!w.hanzi || !w.meaning) continue;
      if (w.hanzi.length > 4 || /[぀-ゟ゠-ヿ]/.test(w.hanzi)) continue;
      if (corr?.noExample) { w.example = null; w.exTs = null; } // legit word, junk example
      // hide garbled example sentences but keep the word + meaning
      if (w.example && !corr?.example && isGarbledExample(w.hanzi, w.example.hanzi)) {
        w.example = null;
        w.exTs = null;
      }
      // no-example entries from fast noun lists: a >3 char "headword" is usually garbage
      if (!w.example && w.hanzi.length > 3) continue;
      const dkey = `${m.group}|${m.subgroup}|${w.hanzi}`;
      if (seen.has(dkey)) continue; // dedup (noun overview vs sub-tracks)
      seen.add(dkey);
      const wordClip = `clips/${wid}-w.mp3`;
      cut(srcMp3, w.wordTs[0], w.wordTs[1], join(ROOT, 'app', 'public', wordClip), 0.1, 0.1);
      let exClip = null;
      if (w.example && w.exTs) {
        exClip = `clips/${wid}-e.mp3`;
        cut(srcMp3, w.exTs[0], w.exTs[1], join(ROOT, 'app', 'public', exClip));
      }
      words.push({
        id: wid,
        section: id,
        group: m.group ?? '',
        subgroup: m.subgroup ?? null,
        source: m.title ?? '',
        hanzi: w.hanzi,
        pinyin: w.pinyin,
        katakana: w.katakana,
        meaning: w.meaning,
        example: w.example
          ? {
              hanzi: w.example.hanzi,
              pinyin: w.example.pinyin,
              katakana: w.example.katakana,
              jp: exjp[wid] ?? null,
            }
          : null,
        wordClip: '/' + wordClip,
        exampleClip: exClip ? '/' + exClip : null,
      });
    }
    console.log(`${id}: ${entries.length} entries`);
  }

  // ---- authored noun word-lists: scripts/nouns/<track>.json = [{hanzi, meaning, example?, jp?}] ----
  if (existsSync(NOUNS)) {
    for (const f of readdirSync(NOUNS).filter((f) => f.endsWith('.json')).sort()) {
      const tid = f.replace('.json', '');
      const list = JSON.parse(readFileSync(join(NOUNS, f), 'utf8'));
      const m = meta.get(tid) ?? {};
      const src = join(AUDIO, `${tid}.mp3`);
      const segMap = new Map(); // t2s(word) -> transcript segment (for audio timing)
      if (existsSync(join(TR, `${tid}.json`))) {
        for (const s of loadSegments(join(TR, `${tid}.json`))) {
          const k = t2s(s.text).replace(/\s/g, '');
          if (!segMap.has(k)) segMap.set(k, s);
        }
      }
      let n = 0;
      let matched = 0;
      for (const it of list) {
        n++;
        const wid = `n${tid}-${String(n).padStart(2, '0')}`;
        const seg = segMap.get(it.hanzi);
        let wordClip = null;
        if (seg) {
          matched++;
          const wc = `clips/${wid}-w.mp3`;
          cut(src, seg.from, seg.to, join(ROOT, 'app', 'public', wc), 0.12, 0.12);
          wordClip = '/' + wc;
        }
        words.push({
          id: wid, section: tid, group: m.group ?? '名詞', subgroup: m.subgroup ?? null,
          source: m.title ?? '', hanzi: it.hanzi, pinyin: py(it.hanzi),
          katakana: pinyinToKatakana(pyArrNone(it.hanzi)), meaning: it.meaning,
          example: it.example
            ? { hanzi: it.example, pinyin: py(it.example), katakana: pinyinToKatakana(pyArrNone(it.example)), jp: it.jp ?? null }
            : null,
          wordClip, exampleClip: null,
        });
      }
      console.log(`nouns ${tid}: ${list.length} (audio matched ${matched})`);
    }
  }

  writeFileSync(OUT, JSON.stringify({ book: '新ゼロからスタート中国語単語 BASIC 1000', count: words.length, words }, null, 2) + '\n');
  console.log(`\nwrote ${words.length} words -> ${OUT}`);
} else {
  console.log('usage: inspect <json> | build <ids...|all>');
}
