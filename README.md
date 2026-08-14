# 中国語 毎日3語

『新ゼロからスタート中国語単語 BASIC 1000』(王丹) の付属音声を **AI(whisper) で解析**し、
単語・意味・例文・発音を自動抽出。毎日3語ずつ「音声＋単語＋例文」で学ぶシンプルな
ブラウザアプリ。バックエンド不要の静的SPA。

## 音声から単語カードを作るパイプライン

音声は各語につき「**中国語の単語 → 日本語の意味 → 中国語の例文**」を読み上げている。
これを次の流れで単語データ化する（本を撮影する必要なし）。

1. `whisper.cpp`（large-v3-turbo）で文字起こし＋タイムスタンプ取得
2. 繁体字 → 簡体字 変換（opencc-js）
3. ピンイン自動付与（pinyin-pro、多音字対応）
4. カタカナ読みを規則変換で生成（scripts/lib/kata.mjs）
5. 単語・例文の音声を個別クリップに切り出し（ffmpeg）
6. 誤認識は `scripts/corrections.json` で上書き補正

```
Chinese_Learning/
├── 音声ファイル/            94本のMP3（本の付属音声）
├── .models/                 whisper モデル（.gitignore）
├── scripts/
│   ├── transcribe.mjs        音声 → transcripts/<id>.json
│   ├── build-words.mjs       transcripts → words.json + clips
│   ├── corrections.json      手動補正（例: 003-07 → 盯）
│   ├── lib/kata.mjs          ピンイン→カタカナ変換
│   └── transcripts/          文字起こし結果（キャッシュ）
└── app/                      Vite + React アプリ
    └── public/
        ├── clips/            単語/例文クリップ（<id>-w.mp3 / -e.mp3）
        └── words.json        単語データ
```

## 使い方（アプリ）

```bash
cd app
npm install    # 初回のみ
npm run dev    # http://localhost:5173
```

- **今日の3語**: 日付ごとに3語を自動抽出（未習優先・リロードで固定）
- **ぜんぶ**: 全単語を一覧・再生
- 進捗（覚えた・ストリーク）は端末内 localStorage に保存

## データを作り直す／増やす／直す

```bash
npm install                              # ルートで（opencc-js, pinyin-pro）
node scripts/transcribe.mjs vocab        # 全語彙トラックを文字起こし
node scripts/build-words.mjs build all   # words.json とクリップを生成
```

誤認識の修正は `scripts/corrections.json` に `"<track>-<番号>": {"hanzi":"…","meaning":"…"}`
を追記して `build all` を再実行。

## いまのカバレッジ

- **517語**を自動生成。うち **417語は例文つき**（単語＋例文のネイティブ音声つき・高品質）＝
  動詞・形容詞・副詞・量詞など。
- 名詞の「単語→意味だけ（例文なし・意味が漢字のみ）」の速読リストは、AIが単語を続けて
  読む区間で認識がまとまりやすく、抽出が難しい。取れた分のみ収録。
