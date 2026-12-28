// Turns the US Geological Survey's yearly "Mineral Commodity Summaries" table into
// src/data/world-mining.json: which countries mine the metals the site has pages for, and what
// is left in the ground. The survey publishes once a year (late January), so this is run by hand:
//
//   1. Download MCS<year>_Commodities_Data.csv from the "Mineral Commodity Summaries <year>
//      Data Release" on sciencebase.gov (a US government work, free for any use).
//   2. node scripts/build-world-mining.mjs path/to/MCS2026_Commodities_Data.csv
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { parseMining } from './lib/world-mining.mjs';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/data/world-mining.json');
const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/build-world-mining.mjs <MCS Commodities_Data.csv>');
// The survey saves the file in the Windows alphabet.
const mining = parseMining(new TextDecoder('windows-1252').decode(fs.readFileSync(source)));
fs.writeFileSync(OUT, `${JSON.stringify(mining)}\n`);
console.log(`${mining.metals.length} metals for ${mining.year} into ${path.relative(process.cwd(), OUT)}`);
