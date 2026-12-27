// The articles' addresses and dates, read as text from src/data/learnContent.ts and the files in
// src/data/learn. An article the app serves but these lists miss would be a hard 404.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/data');
const FOLDER = path.join(DATA, 'learn');

/** @returns {Map<string, string>} each article's slug and the date it was last updated */
export function readLearnArticles() {
  const files = [path.join(DATA, 'learnContent.ts'), ...fs.readdirSync(FOLDER).filter((f) => f.endsWith('.ts')).sort().map((f) => path.join(FOLDER, f))];
  const articles = new Map(files.flatMap((file) => Array.from(
    fs.readFileSync(file, 'utf-8').matchAll(/slug:\s*"([a-z0-9-]+)",[\s\S]*?updated:\s*"(\d{4}-\d{2}-\d{2})"/g),
    (m) => [m[1], m[2]],
  )));
  if (articles.size === 0) throw new Error('No articles found in src/data - refusing to build an incomplete site.');
  return articles;
}
