#!/usr/bin/env node
// Анти-гниение документов (framework §7):
//  1. относительные ссылки в .md ведут на существующие файлы;
//  2. в specs/ нет открытых маркеров [NEEDS CLARIFICATION: …];
//  3. каждый ID требования, который называет тест, определён в спеках;
//  4. отчёт: требования фич, которые не названы ни одним тестом (предупреждение, не ошибка —
//     спека садится раньше кода, поэтому между Spec PR и Code PR такое состояние нормально).
import { readFileSync, readdirSync, existsSync, statSync, appendFileSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const skipDirs = new Set(['node_modules', '.git']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk(root);
const md = files.filter((f) => f.endsWith('.md'));
const isTemplate = (f) => relative(root, f).startsWith('spec-driven-development/templates/');
const errors = [];

// 1. Ссылки
const linkRe = /\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
for (const file of md.filter((f) => !isTemplate(f))) {
  const text = readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  for (const [, target] of text.matchAll(linkRe)) {
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    const path = decodeURIComponent(target.split('#')[0]);
    if (!existsSync(resolve(dirname(file), path))) {
      errors.push(`${relative(root, file)}: битая ссылка → ${target}`);
    }
  }
}

// 2. Открытые маркеры в спеках
const specFiles = md.filter((f) => relative(root, f).startsWith('specs/'));
for (const file of specFiles) {
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    if (line.includes('[NEEDS CLARIFICATION')) {
      errors.push(`${relative(root, file)}:${i + 1}: открытый маркер [NEEDS CLARIFICATION] — спека не проходит гейт`);
    }
  });
}

// 3. ID требований: определение — заголовок Markdown, начинающийся с ID
const idRe = /\b(?:REQ|NFR)-(?:HL|FTR-[a-z0-9-]+?)-\d{3}\b/g;
const defined = new Map(); // id -> { file, withdrawn }
for (const file of specFiles) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/^#{1,6}\s+((?:REQ|NFR)-(?:HL|FTR-[a-z0-9-]+?)-\d{3})\b(.*)$/gm)) {
    const withdrawn = /Withdrawn/.test(text.slice(m.index, m.index + 400));
    defined.set(m[1], { file: relative(root, file), withdrawn });
  }
}

const testFiles = files.filter((f) => relative(root, f).startsWith('test/') && f.endsWith('.ts'));
const cited = new Map(); // id -> [test files]
for (const file of testFiles) {
  for (const [id] of readFileSync(file, 'utf8').matchAll(idRe)) {
    if (!defined.has(id)) errors.push(`${relative(root, file)}: тест ссылается на ${id}, которого нет в спеках`);
    cited.set(id, [...(cited.get(id) ?? []), relative(root, file)]);
  }
}

// 4. Покрытие требований фич тестами
const featureReqs = [...defined].filter(([id, v]) => id.includes('-FTR-') && !v.withdrawn);
const uncovered = featureReqs.filter(([id]) => !cited.has(id));
const covered = featureReqs.length - uncovered.length;

console.log(`Документы: ${md.length} .md, спек ${specFiles.length}, требований фич ${featureReqs.length}, покрыто тестами ${covered}.`);
if (uncovered.length > 0) {
  console.log('\n⚠ Требования без теста (норма между Spec PR и Code PR):');
  for (const [id, v] of uncovered) console.log(`  ${id}  (${v.file})`);
}

if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = featureReqs.map(([id, v]) => `| \`${id}\` | ${cited.has(id) ? cited.get(id).map((t) => `\`${t}\``).join(', ') : '⚠ нет теста'} |`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    `## Трассировка «требование → тест»\n\nПокрыто ${covered} из ${featureReqs.length}.\n\n| Требование | Тесты |\n|---|---|\n${rows.join('\n')}\n`);
}

if (errors.length > 0) {
  console.error('\n✗ check:docs:\n' + errors.map((e) => `  ${e}`).join('\n'));
  process.exit(1);
}
console.log('\n✓ check:docs');
