// SPDX-FileCopyrightText: 2024 Vecto <https://github.com/VectoDE>
//
// SPDX-License-Identifier: BSD-3-Clause

import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Pool } from 'pg';
import { createClient } from 'redis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostgresSequenceStore } from '../examples/stores/postgresql.js';
import { RedisSequenceStore } from '../examples/stores/redis.js';
import { SqliteSequenceStore } from '../examples/stores/sqlite.js';
import type { SequenceStore } from '../src/stores/types.js';

const root = new URL('../', import.meta.url);
const read = (path: string): Promise<string> => readFile(new URL(path, root), 'utf8');
const consecutive = (count: number, start = 1): number[] => Array.from({ length: count }, (_, index) => start + index);
const sorted = (values: number[]): number[] => [...values].sort((a, b) => a - b);

/** The behaviour every example must show, whichever server sits behind it. */
async function expectStoreBehaviour(store: SequenceStore): Promise<void> {
  await store.reset();
  expect(await store.peek('invoices')).toBe(1);
  expect(await store.peek('invoices')).toBe(1);

  // The acceptance test: parallel next() calls return unique, consecutive numbers, never a duplicate.
  const numbers = await Promise.all(Array.from({ length: 50 }, async () => store.next('invoices')));
  expect(sorted(numbers)).toEqual(consecutive(50));
  expect(await store.peek('invoices')).toBe(51);

  // Scopes count independently, and reset works per scope and for everything.
  expect(await store.next('orders')).toBe(1);
  await store.reset('invoices');
  expect(await store.next('invoices')).toBe(1);
  expect(await store.peek('orders')).toBe(2);
  await store.reset();
  expect(await store.peek('orders')).toBe(1);
}

describe('store examples are wired up and stay out of the package', () => {
  it('adds no runtime dependencies and keeps the published files unchanged', async () => {
    const packageJson = JSON.parse(await read('package.json')) as {
      dependencies?: Record<string, string>;
      devDependencies: Record<string, string>;
      files: string[];
      scripts: Record<string, string>;
    };
    expect(packageJson.dependencies).toBeUndefined();
    expect(packageJson.files).toEqual(['dist', 'CHANGELOG.md']);
    // The clients are development dependencies only, pinned exactly like every other one.
    for (const client of ['pg', '@types/pg', 'redis']) {
      expect(packageJson.devDependencies[client]).toMatch(/^\d+\.\d+\.\d+$/);
    }
    expect(packageJson.scripts['test:store-examples']).toContain('test/store-examples.test.ts');
  });

  it('documents the atomicity contract and the naive read-then-write failure next to each example', async () => {
    const examplesReadme = await read('examples/stores/README.md');
    expect(examplesReadme).toContain('must be atomic');
    expect(examplesReadme).toContain('Broken: do not do this');
    for (const file of ['postgresql.ts', 'sqlite.ts', 'redis.ts']) {
      const source = await read(`examples/stores/${file}`);
      expect(source, file).toContain('naive');
      expect(source, file).toContain('hand out `42`');
    }
    // The increment is one server-side operation, not a read followed by a write.
    expect(await read('examples/stores/postgresql.ts')).toContain('ON CONFLICT (scope) DO UPDATE');
    expect(await read('examples/stores/sqlite.ts')).toContain('ON CONFLICT (scope) DO UPDATE');
    expect(await read('examples/stores/redis.ts')).toContain("redis.call('INCR', KEYS[1])");
  });

  it('is linked from the README sequences section and the roadmap, whose planned line is gone', async () => {
    const readme = await read('README.md');
    const sequences = readme.slice(readme.indexOf('## Sequences and stores'), readme.indexOf('## Reading IDs back'));
    expect(sequences).toContain('examples/stores/README.md');
    expect(sequences).toContain('must be atomic');

    const roadmap = await read('docs/ROADMAP.md');
    expect(roadmap).toContain('examples/stores/README.md');
    expect(roadmap).not.toContain('Store examples for common databases (PostgreSQL, SQLite, Redis) in the README');
  });

  it('runs against real PostgreSQL and Redis service containers in CI, not mocks', async () => {
    const workflow = await read('.github/workflows/ci.yml');
    expect(workflow).toContain('store-examples:');
    expect(workflow).toMatch(/image: postgres:\d+/);
    expect(workflow).toMatch(/image: redis:\d+/);
    expect(workflow).toContain('DATABASE_URL:');
    expect(workflow).toContain('REDIS_URL:');
    expect(workflow).toContain('npm run test:store-examples');
  });
});

describe('SQLite store example (real database file)', () => {
  let directory: string;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'id-generator-sqlite-'));
  });

  afterAll(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('returns unique, consecutive numbers under parallel next() calls, also across instances', async () => {
    const path = join(directory, 'counters.db');
    const stores = [new SqliteSequenceStore(path), new SqliteSequenceStore(path)];
    try {
      await expectStoreBehaviour(stores[0]!);
      const numbers = await Promise.all(
        Array.from({ length: 40 }, (_, index) => Promise.resolve(stores[index % stores.length]!.next('shared')))
      );
      expect(sorted(numbers)).toEqual(consecutive(40));
      // A new instance on the same file continues where the others left off.
      const reopened = new SqliteSequenceStore(path);
      expect(reopened.peek('shared')).toBe(41);
      reopened.close();
    } finally {
      for (const store of stores) {
        store.close();
      }
    }
  });

  it('honours a custom start value', () => {
    const store = new SqliteSequenceStore(':memory:', { start: 100 });
    try {
      expect(store.peek('a')).toBe(100);
      expect(store.next('a')).toBe(100);
      expect(store.next('a')).toBe(101);
      store.reset('a');
      expect(store.next('a')).toBe(100);
    } finally {
      store.close();
    }
  });
});

// Real servers only: these suites run in CI against the service containers (and locally when the environment
// variables point at a real PostgreSQL / Redis). Without them they skip, so the normal test run needs no server.
describe.skipIf(!process.env.DATABASE_URL)('PostgreSQL store example (real server)', () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
    await new PostgresSequenceStore(pool).init();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('returns unique, consecutive numbers under parallel next() calls', async () => {
    await expectStoreBehaviour(new PostgresSequenceStore(pool));
  });

  it('honours a custom start value', async () => {
    const store = new PostgresSequenceStore(pool, { start: 100 });
    await store.reset('custom-start');
    expect(await store.peek('custom-start')).toBe(100);
    const numbers = await Promise.all(Array.from({ length: 20 }, () => store.next('custom-start')));
    expect(sorted(numbers)).toEqual(consecutive(20, 100));
  });
});

describe.skipIf(!process.env.REDIS_URL)('Redis store example (real server)', () => {
  // The suite is skipped without REDIS_URL; the default only satisfies the type checker.
  const client = createClient({ url: process.env.REDIS_URL ?? 'redis://localhost:6379' });

  beforeAll(async () => {
    await client.connect();
  });

  afterAll(async () => {
    await client.quit();
  });

  it('returns unique, consecutive numbers under parallel next() calls', async () => {
    await expectStoreBehaviour(new RedisSequenceStore(client));
  });

  it('honours a custom start value', async () => {
    const store = new RedisSequenceStore(client, { start: 100 });
    await store.reset('custom-start');
    expect(await store.peek('custom-start')).toBe(100);
    const numbers = await Promise.all(Array.from({ length: 20 }, () => store.next('custom-start')));
    expect(sorted(numbers)).toEqual(consecutive(20, 100));
  });
});
