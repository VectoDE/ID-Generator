// SPDX-FileCopyrightText: 2024 Vecto <https://github.com/VectoDE>
//
// SPDX-License-Identifier: BSD-3-Clause

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// The documented support floor is Node 22; every LTS line still supported after it is tested in CI.
const supported = [22, 24, 26];

describe('Node.js runtime matrix', () => {
  it('tests every supported LTS line on Linux and Windows', () => {
    const ci = read('.github/workflows/ci.yml');
    expect(ci).toContain(`node: [${supported.join(', ')}]`);
    expect(ci).toContain('os: [ubuntu-latest, windows-latest]');
  });

  it('keeps engines and the development pin on the oldest supported line', () => {
    const pkg = JSON.parse(read('package.json')) as { engines: { node: string } };
    expect(pkg.engines.node).toBe(`>=${supported[0]}`);
    expect(read('.nvmrc').trim()).toBe(String(supported[0]));
  });

  it('documents the tested lines in the README runtimes section', () => {
    const readme = read('README.md');
    const runtimes = readme.slice(readme.indexOf('## Runtimes'), readme.indexOf('## Performance'));
    for (const line of supported) {
      expect(runtimes).toContain(String(line));
    }
    expect(runtimes).toContain('Active LTS');
    expect(runtimes).toContain('Maintenance LTS');
  });
});
