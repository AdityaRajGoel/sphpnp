import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const THEMES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/data/themes');

/** /themes and one page per file in src/data/themes, read as text; a test holds them together. */
export function themeRoutes(dir = THEMES_DIR) {
  const slugs = fs.readdirSync(dir).sort().flatMap((file) => fs.readFileSync(path.join(dir, file), 'utf-8').match(/^\s+slug: "([a-z-]+)"/m)?.[1] ?? []);
  if (slugs.length === 0) throw new Error('No themes found in src/data/themes');
  return ['/themes', ...slugs.map((slug) => `/themes/${slug}`)];
}
