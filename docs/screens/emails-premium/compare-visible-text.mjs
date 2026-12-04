// Usage: node compare-visible-text.mjs <beforeDir> <afterDir>
// Compares the visible text of every email HTML file in two directories: tags stripped, entities decoded,
// whitespace collapsed. A line break, paragraph end, cell end or list-item end counts as a space; inline tags
// (<strong>, <a>, <span>) count as nothing. <style>, comments and the hidden preheader are NOT removed, so the
// preheader and <title> are compared too. The one thing taken out first is the "Soccernity" wordmark cell, which
// moved from the bottom of the old layout to the header of the new one (position changed, wording did not); each
// file must contain exactly one. Prints a markdown table and exits 1 if any file differs.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const [before, after] = process.argv.slice(2);
const entities = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&amp;': '&' };
const WORDMARK = '>Soccernity</td>';
const SPACE_AFTER = new Set(['</p>', '</td>', '</tr>', '</li>', '</h1>', '</div>', '</title>', '</table>', '</ul>']);

// One left-to-right pass, no regex stripping: skips <style> blocks and comments, turns a line break or a closing
// block tag into a space, drops every other tag, and copies text through. This only builds a string to compare;
// its output is never rendered as HTML.
function visibleText(html) {
  let out = '';
  let i = 0;
  while (i < html.length) {
    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4);
      i = end === -1 ? html.length : end + 3;
    } else if (html.startsWith('<style>', i)) {
      const end = html.indexOf('</style>', i);
      i = end === -1 ? html.length : end + '</style>'.length;
    } else if (html[i] === '<') {
      const end = html.indexOf('>', i);
      const tag = end === -1 ? html.slice(i) : html.slice(i, end + 1);
      if (/^<br\b/.test(tag) || SPACE_AFTER.has(tag)) out += ' ';
      i = end === -1 ? html.length : end + 1;
    } else {
      out += html[i++];
    }
  }
  return out;
}

function visible(html) {
  if (html.split(WORDMARK).length !== 2) throw new Error('expected exactly one wordmark cell');
  return visibleText(html.replace(WORDMARK, '></td>'))
    .replace(/&(lt|gt|quot|#39|nbsp|amp);/g, (m) => entities[m])
    .replace(/\s+/g, ' ')
    .trim();
}
const files = readdirSync(before).filter((f) => f.endsWith('.html')).sort();
let bad = 0;
console.log('| # | Email | Visible text |\n|---|---|---|');
files.forEach((f, i) => {
  const a = visible(readFileSync(join(before, f), 'utf8'));
  const b = visible(readFileSync(join(after, f), 'utf8'));
  const same = a === b;
  if (!same) {
    bad++;
    console.error(`DIFF ${f}\n  before: ${a}\n  after:  ${b}`);
  }
  console.log(`| ${i + 1} | ${f.replace('.html', '')} | ${same ? 'identical' : 'DIFFERENT'} |`);
});
console.log(`\n${files.length} files, ${bad} different`);
process.exit(bad ? 1 : 0);
