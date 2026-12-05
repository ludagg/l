import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync('src/i18n.ts', 'utf8');
const block = (name: string) => { const m = src.match(new RegExp(`const ${name}: Dict = \\{([\\s\\S]*?)\\n\\};`)); assert.ok(m, name); return new Set([...m![1].matchAll(/'([a-zA-Z0-9.]+)':/g)].map((x) => x[1])); };
const fr = block('fr'), en = block('en');

const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : []; });

test('FR et EN ont exactement les mêmes clés', () => {
  assert.deepEqual([...fr].filter((k) => !en.has(k)), []);
  assert.deepEqual([...en].filter((k) => !fr.has(k)), []);
});

test('toutes les clés utilisées dans le code existent', () => {
  const used = new Set<string>();
  for (const f of ['App.tsx', ...files('src')]) {
    const code = readFileSync(f, 'utf8');
    for (const m of code.matchAll(/\bt\(\s*'([a-zA-Z0-9.]+)'/g)) used.add(m[1]);
    for (const m of code.matchAll(/label: '((?:tab)\.[a-z]+)'/g)) used.add(m[1]);
    for (const m of code.matchAll(/t\(`([a-z]+)\.\$\{[^}]+\}([A-Za-z]*)`\)/g)) { // clés dynamiques : préfixe + suffixe
      const re = new RegExp(`^${m[1]}\\.[A-Za-z0-9]*${m[2]}$`); assert.ok([...fr].some((k) => re.test(k)), `aucune clé pour ${m[0]}`);
    }
  }
  assert.deepEqual([...used].filter((k) => !fr.has(k)), []);
});
