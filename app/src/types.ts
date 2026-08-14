export interface Example {
  hanzi: string;
  pinyin: string;
  katakana: string;
  jp: string | null;
}

export interface Word {
  id: string;
  section: string;
  group: string;
  subgroup: string | null;
  source: string;
  hanzi: string;
  pinyin: string;
  katakana: string;
  meaning: string;
  example: Example | null;
  wordClip: string;
  exampleClip: string | null;
}

export interface WordData {
  book: string;
  count: number;
  words: Word[];
}
