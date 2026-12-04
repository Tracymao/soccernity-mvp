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
const WORDMARK = />Soccernity<\/td>/g;
function visible(html) {
  if ((html.match(WORDMARK) ?? []).length !== 1) throw new Error('expected exactly one wordmark cell');
  return html
    .replace(WORDMARK, '></td>')
    .replace(/<style>[\s\S]*?<\/style>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<br\s*\/?>|<\/(p|td|tr|li|h1|div|title|table|ul)>/g, ' ')
    .replace(/<[^>]*>/g, '')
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
