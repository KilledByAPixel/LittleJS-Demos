// Dev helper: replaces the page from a marker line to its end (or to a second marker) with the text of a file.
//   node gears/tools/splice.mjs <fromMarker> <file> [toMarker]
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, '../index.html');
const [from, file, to] = process.argv.slice(2);
const html = fs.readFileSync(page, 'utf8').replace(/\r\n/g, '\n');
const a = html.indexOf(from), b = to ? html.indexOf(to, a) : html.length;
if (a < 0 || b < 0) { console.error('marker not found'); process.exit(1); }
fs.writeFileSync(page, html.slice(0, a) + fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') + html.slice(b));
console.log(`replaced ${b - a} characters`);
