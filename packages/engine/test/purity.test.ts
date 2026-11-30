import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const srcDir = join(import.meta.dirname, '..', 'src');

function allSourceFiles(dir: string = srcDir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = join(dir, e.name);
    return e.isDirectory() ? allSourceFiles(p) : [readFileSync(p, 'utf8')];
  });
}

test('no nondeterminism in engine', () => {
  for (const src of allSourceFiles()) expect(src).not.toMatch(/Math\.random|Date\.now|new Date\(/);
});
