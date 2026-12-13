#!/usr/bin/env node
// Гейт Spec-PR-first: PR не может одновременно менять спеки (specs/) и код (src/, test/).
// Спека садится в main отдельным PR до кода — см. spec-driven-development/framework.md §4.
// База сравнения: BASE_REF (в CI — ветка, в которую идёт PR), по умолчанию origin/main.
import { execFileSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const base = process.env.BASE_REF ?? 'origin/main';

let mergeBase;
try {
  mergeBase = git('merge-base', base, 'HEAD');
} catch {
  console.error(`check:split: не найдена база ${base}. Сделайте git fetch origin main.`);
  process.exit(2);
}

const changed = git('diff', '--name-only', `${mergeBase}...HEAD`).split('\n').filter(Boolean);
const isSpec = (f) => f.startsWith('specs/');
const isCode = (f) => f.startsWith('src/') || f.startsWith('test/');
const specs = changed.filter(isSpec);
const code = changed.filter(isCode);

if (specs.length > 0 && code.length > 0) {
  console.error('✗ check:split — PR смешивает спеки и код.\n');
  console.error('  Спеки:\n' + specs.map((f) => `    ${f}`).join('\n'));
  console.error('  Код:\n' + code.map((f) => `    ${f}`).join('\n'));
  console.error('\n  Разделите работу: сначала Spec PR со спеками садится в main, затем отдельный Code PR.');
  console.error('  Правило: spec-driven-development/framework.md §4 «Как спеки меняются».');
  process.exit(1);
}

const kind = specs.length > 0 ? 'Spec PR' : code.length > 0 ? 'Code PR' : 'Docs/процесс';
console.log(`✓ check:split — ${kind}: спеки ${specs.length}, код ${code.length}, всего файлов ${changed.length}.`);
