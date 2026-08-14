import { useState } from 'react';
import { useApp } from './useApp';
import { WordCard } from './WordCard';

export function App() {
  const { loading, words, todayWords, mastered, streak, studiedToday, toggleMastered } = useApp();
  const [tab, setTab] = useState<'today' | 'all'>('today');

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="app">
      <header className="head">
        <div className="head__title">中国語 毎日3語</div>
        <div className="head__streak" title="連続学習日数">
          🔥 {streak}
        </div>
      </header>

      <div className="tabs">
        <button className={tab === 'today' ? 'tabs__on' : ''} onClick={() => setTab('today')}>
          今日の3語
        </button>
        <button className={tab === 'all' ? 'tabs__on' : ''} onClick={() => setTab('all')}>
          ぜんぶ（{words.length}）
        </button>
      </div>

      {tab === 'today' ? (
        <main className="cards">
          <p className="lead">
            {studiedToday ? '今日はもう学習しました 👍 復習にどうぞ。' : '今日の3語です。音声を聞いて、声に出してみましょう。'}
          </p>
          {todayWords.map((w) => (
            <WordCard key={w.id} word={w} mastered={mastered.has(w.id)} onToggle={toggleMastered} />
          ))}
          {todayWords.length === 0 && <p className="lead">単語がまだありません。</p>}
        </main>
      ) : (
        <main className="cards">
          {words.map((w) => (
            <WordCard key={w.id} word={w} mastered={mastered.has(w.id)} onToggle={toggleMastered} />
          ))}
        </main>
      )}
    </div>
  );
}
