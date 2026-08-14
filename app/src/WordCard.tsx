import { useRef } from 'react';
import type { Word } from './types';

export function WordCard({
  word,
  mastered,
  onToggle,
}: {
  word: Word;
  mastered: boolean;
  onToggle: (id: string) => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);

  const play = (clip: string | null, rate = 1) => {
    const el = audioRef.current;
    if (!el || !clip) return;
    const src = import.meta.env.BASE_URL + clip.replace(/^\//, '');
    if (el.getAttribute('src') !== src) el.setAttribute('src', src);
    el.playbackRate = rate;
    el.currentTime = 0;
    void el.play();
  };

  return (
    <div className={`wcard ${mastered ? 'wcard--done' : ''}`}>
      <audio ref={audioRef} preload="none" />

      <div className="wcard__top">
        <span className="wcard__tag">
          {word.group}
          {word.subgroup ? ` · ${word.subgroup}` : ''}
        </span>
        <button className={`done ${mastered ? 'done--on' : ''}`} onClick={() => onToggle(word.id)}>
          {mastered ? '✓ 覚えた' : '覚えた'}
        </button>
      </div>

      <div className="wcard__hanzi">{word.hanzi}</div>
      <div className="wcard__pinyin">{word.pinyin}</div>
      <div className="wcard__kana">{word.katakana}</div>

      <div className="wcard__audio">
        <button className="pbtn pbtn--main" onClick={() => play(word.wordClip, 1)}>
          ▶ 単語
        </button>
        <button className="pbtn" onClick={() => play(word.wordClip, 0.7)}>
          🐢
        </button>
      </div>

      <div className="wcard__meaning">{word.meaning}</div>

      {word.example && (
        <div className="wcard__ex">
          <div className="wcard__exhanzi">{word.example.hanzi}</div>
          <div className="wcard__expinyin">{word.example.pinyin}</div>
          <div className="wcard__exkana">{word.example.katakana}</div>
          {word.example.jp && <div className="wcard__exjp">{word.example.jp}</div>}
          {word.exampleClip && (
            <button className="pbtn pbtn--ex" onClick={() => play(word.exampleClip, 1)}>
              ▶ 例文
            </button>
          )}
        </div>
      )}
    </div>
  );
}
