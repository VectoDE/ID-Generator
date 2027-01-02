// SPDX-FileCopyrightText: 2024 Vecto <https://github.com/VectoDE>
//
// SPDX-License-Identifier: BSD-3-Clause

import { describe, expect, it, vi } from 'vitest';
import { IdGeneratorError } from '../src/errors.js';
import { createPatternGenerator, type PatternGeneratorOptions } from '../src/pattern/generator.js';
import { presets } from '../src/pattern/presets.js';
import { builtInTokens } from '../src/pattern/tokens.js';
import { MemorySequenceStore } from '../src/stores/memory.js';
import type { SequenceStore } from '../src/stores/types.js';

const FIXED = new Date(Date.UTC(2026, 9, 12, 8, 30, 15, 250));
const create = (options: PatternGeneratorOptions) => createPatternGenerator({ now: () => FIXED, ...options });

const codeOf = async (promise: Promise<unknown>): Promise<string | undefined> => {
  try {
    await promise;
  } catch (error) {
    return (error as IdGeneratorError).code;
  }
  return undefined;
};

describe('built-in tokens', () => {
  it('resolves date tokens from one moment', async () => {
    const generator = create({ pattern: '{year}{month}{day}|{date}|{date:YYYY-MM-DD HH:mm:ss.SSS}|{timestamp}' });
    expect(await generator.generate()).toBe(`20261012|20261012|2026-10-12 08:30:15.250|${FIXED.getTime()}`);
  });

  it('uses local time when utc is off', async () => {
    const generator = create({ pattern: '{date:YYYYMMDDHH}', utc: false });
    const local = `${FIXED.getFullYear()}${String(FIXED.getMonth() + 1).padStart(2, '0')}`;
    expect(await generator.generate()).toMatch(new RegExp(`^${local}`));
  });

  it('creates random and standard IDs', async () => {
    const generator = create({ pattern: '{random}.{random:3}.{uuid}.{uuid7}.{ulid}.{nanoid}.{nanoid:5}' });
    const id = await generator.generate();
    expect(generator.matches(id)).toBe(true);
    const [random6, random3, , , ulid, nano21, nano5] = id.split('.');
    expect(random6).toMatch(/^[A-Z0-9]{6}$/);
    expect(random3).toMatch(/^[A-Z0-9]{3}$/);
    expect(ulid).toHaveLength(26);
    expect(nano21).toHaveLength(21);
    expect(nano5).toHaveLength(5);
  });

  it('checks arguments when the generator is created', () => {
    expect(() => create({ pattern: '{seq:0}' })).toThrow(/length from 1 to 32/);
    expect(() => create({ pattern: '{seq:33}' })).toThrow(/length from 1 to 32/);
    expect(() => create({ pattern: '{random:x}' })).toThrow(/length/);
    expect(() => create({ pattern: '{nanoid:300}' })).toThrow(/length/);
    expect(() => create({ pattern: '{date:Q}' })).toThrow(/date format/);
    expect(() => create({ pattern: '{uuid:4}' })).toThrow(/takes no argument/);
    expect(() => create({ pattern: '{club:x}' })).toThrow(/takes no argument/);
  });

  it('describes every built-in token', () => {
    for (const token of Object.values(builtInTokens)) {
      expect(token.description).toBeTruthy();
    }
  });
});

describe('sequences', () => {
  it('counts up per scope, padded', async () => {
    const generator = create({ pattern: 'INV-{seq:4}' });
    expect(await generator.generateMany(3)).toEqual(['INV-0001', 'INV-0002', 'INV-0003']);
    expect(await create({ pattern: '{seq}' }).generate()).toBe('1');
  });

  it('shares one number when {seq} appears twice', async () => {
    const generator = create({ pattern: '{seq}-{seq:3}-{seq}' });
    expect(await generator.generate()).toBe('1-001-1');
    expect(await generator.generate()).toBe('2-002-2');
  });

  it('keeps separate counters per scope', async () => {
    const store = new MemorySequenceStore();
    const generator = create({ pattern: '{team}-{seq}', store, scope: (values) => String(values.team) });
    expect(await generator.generateMany([{ team: 'A' }, { team: 'B' }, { team: 'A' }])).toEqual(['A-1', 'B-1', 'A-2']);
    expect(store.snapshot()).toEqual({ A: 2, B: 1 });
    const fixed = create({ pattern: '{seq}', store, scope: 'shared' });
    await fixed.generate();
    expect(store.snapshot()).toMatchObject({ shared: 1 });
  });

  it('does not use up a number when a value is invalid', async () => {
    const store = new MemorySequenceStore();
    const generator = create({ pattern: '{code}-{seq}', store, tokens: { code: { validate: /[A-Z]+/ } } });
    expect(await codeOf(generator.generate({ code: 'bad' }))).toBe('INVALID_VALUE');
    expect(await codeOf(generator.generate())).toBe('MISSING_VALUE');
    expect(await generator.generate({ code: 'OK' })).toBe('OK-1');
  });

  it('rejects an empty scope', async () => {
    const generator = create({ pattern: '{seq}', scope: () => '' });
    expect(await codeOf(generator.generate())).toBe('INVALID_VALUE');
  });

  it('works with asynchronous stores', async () => {
    let value = 41;
    const store: SequenceStore = {
      next: () => Promise.resolve(++value),
      peek: () => Promise.resolve(value + 1),
      reset: () => Promise.resolve(),
    };
    const generator = create({ pattern: 'N{seq}', store });
    expect(await generator.preview()).toMatchObject({ id: 'N42' });
    expect(await generator.generate()).toBe('N42');
  });
});

describe('generateMany with sequence batches', () => {
  it('takes the numbers of each scope in one nextBatch call', async () => {
    const calls: [string, number][] = [];
    const counters = new Map<string, number>();
    const store: SequenceStore = {
      next: (scope) => {
        throw new Error(`next(${scope}) must not be called for a batch`);
      },
      nextBatch: (scope, count) => {
        calls.push([scope, count]);
        const first = (counters.get(scope) ?? 0) + 1;
        counters.set(scope, first + count - 1);
        return Array.from({ length: count }, (_, index) => first + index);
      },
      peek: (scope) => (counters.get(scope) ?? 0) + 1,
      reset: () => undefined,
    };
    const generator = create({ pattern: '{team}-{seq}', store, scope: (values) => String(values.team) });
    expect(await generator.generateMany([{ team: 'A' }, { team: 'B' }, { team: 'A' }])).toEqual(['A-1', 'B-1', 'A-2']);
    expect(calls).toEqual([
      ['A', 2],
      ['B', 1],
    ]);
  });

  it('falls back to repeated next() calls for a store without nextBatch', async () => {
    let value = 41;
    let nextCalls = 0;
    const store: SequenceStore = {
      next: () => {
        nextCalls += 1;
        return Promise.resolve(++value);
      },
      peek: () => Promise.resolve(value + 1),
      reset: () => Promise.resolve(),
    };
    const generator = create({ pattern: 'N{seq}', store });
    expect(await generator.generateMany(3)).toEqual(['N42', 'N43', 'N44']);
    expect(nextCalls).toBe(3);
  });

  it('keeps parallel batches unique, each as one consecutive block', async () => {
    const store = new MemorySequenceStore({ start: 10 });
    const generator = create({ pattern: 'INV-{seq}', store });
    const batches = await Promise.all(Array.from({ length: 8 }, () => generator.generateMany(25)));
    const numbers = batches.flat().map((id) => Number(id.slice(4)));
    expect([...numbers].sort((a, b) => a - b)).toEqual(Array.from({ length: 200 }, (_, index) => index + 10));
    for (const batch of batches) {
      const first = Number(batch[0]!.slice(4));
      expect(batch).toEqual(Array.from({ length: 25 }, (_, index) => `INV-${first + index}`));
    }
  });

  it('keeps parallel batches unique with a store that only has next()', async () => {
    let value = 0;
    const store: SequenceStore = {
      next: async () => {
        await Promise.resolve();
        value += 1;
        return value;
      },
      peek: () => value + 1,
      reset: () => undefined,
    };
    const generator = create({ pattern: 'N{seq}', store });
    const batches = await Promise.all([generator.generateMany(50), generator.generateMany(50)]);
    const numbers = batches.flat().map((id) => Number(id.slice(1)));
    expect(new Set(numbers).size).toBe(100);
    expect(Math.max(...numbers)).toBe(100);
  });

  it('uses up no numbers when an entry of the batch is invalid', async () => {
    const store = new MemorySequenceStore();
    const generator = create({
      pattern: '{code}-{seq}',
      store,
      scope: 's',
      tokens: { code: { validate: /[A-Z]+/ } },
    });
    expect(await codeOf(generator.generateMany([{ code: 'OK' }, { code: 'bad' }, { code: 'OK' }]))).toBe(
      'INVALID_VALUE'
    );
    expect(store.snapshot()).toEqual({});
    expect(await generator.generate({ code: 'OK' })).toBe('OK-1');
    expect(await codeOf(generator.generateMany([{ code: 'OK' }, null as never]))).toBe('INVALID_VALUE');
    expect(await generator.generate({ code: 'OK' })).toBe('OK-2');
  });

  it('uses up no numbers when transform or maxLength rejects an entry of the batch', async () => {
    const store = new MemorySequenceStore();
    const rejecting = create({
      pattern: 'INV-{seq}',
      store,
      scope: 's',
      transform: (id) => {
        if (id.endsWith('-2')) {
          throw new Error('no twos');
        }
        return id;
      },
    });
    await expect(rejecting.generateMany(3)).rejects.toThrow(/no twos/);
    expect(store.snapshot()).toEqual({});
    const tooLong = create({ pattern: 'INV-{seq}', store, scope: 's', maxLength: 5 });
    expect(await codeOf(tooLong.generateMany(10))).toBe('INVALID_VALUE');
    expect(store.snapshot()).toEqual({});
    expect(await tooLong.generateMany(9)).toHaveLength(9);
    expect(store.snapshot()).toEqual({ s: 9 });
  });

  it('fails a batch that would overflow before taking numbers from any scope', async () => {
    const store = new MemorySequenceStore({ start: Number.MAX_SAFE_INTEGER - 1 });
    const generator = create({ pattern: '{team}-{seq}', store, scope: (values) => String(values.team) });
    expect(await codeOf(generator.generateMany([{ team: 'A' }, { team: 'B' }, { team: 'A' }, { team: 'A' }]))).toBe(
      'SEQUENCE_OVERFLOW'
    );
    expect(store.snapshot()).toEqual({});
    expect(await generator.generateMany([{ team: 'A' }, { team: 'A' }])).toEqual([
      `A-${Number.MAX_SAFE_INTEGER - 1}`,
      `A-${Number.MAX_SAFE_INTEGER}`,
    ]);
  });

  it('rejects a store whose nextBatch returns the wrong number of values', async () => {
    const store: SequenceStore = {
      next: () => 1,
      nextBatch: () => [1],
      peek: () => 1,
      reset: () => undefined,
    };
    const generator = create({ pattern: 'N{seq}', store });
    expect(await codeOf(generator.generateMany(3))).toBe('INVALID_VALUE');
    const fractional: SequenceStore = { ...store, nextBatch: () => [1, 2.5, 3] };
    expect(await codeOf(create({ pattern: 'N{seq}', store: fractional }).generateMany(3))).toBe('INVALID_VALUE');
  });

  it('keeps the one-by-one path for custom tokens before {seq}', async () => {
    const store = new MemorySequenceStore();
    const generator = create({
      pattern: '{stamp}-{seq}',
      store,
      tokens: { stamp: { resolve: async ({ sequence }) => `s${await sequence()}` } },
    });
    // The early token sees the peeked number, exactly as with single generate() calls.
    expect(await generator.generateMany(2)).toEqual(['s1-1', 's2-2']);
  });
});

describe('value tokens', () => {
  it('reads values, defaults, normalizers and validators', async () => {
    const generator = create({
      pattern: '{name}/{kind}/{note}',
      tokens: {
        name: { normalize: (value) => value.trim().toUpperCase(), validate: (value) => value.length <= 5 },
        kind: { default: 'std' },
        note: { required: false },
      },
    });
    expect(await generator.generate({ name: ' abc ' })).toBe('ABC/std/');
    expect(await generator.generate({ name: 'x', kind: 7, note: 10n })).toBe('X/7/10');
    expect(await codeOf(generator.generate({ name: 'toolong' }))).toBe('INVALID_VALUE');
    expect(await codeOf(generator.generate({ name: Number.NaN }))).toBe('INVALID_VALUE');
    expect(await codeOf(generator.generate({ name: true as unknown as string }))).toBe('INVALID_VALUE');
  });

  it('treats unknown tokens as required values', async () => {
    const generator = create({ pattern: '{a}' });
    expect(generator.tokens).toEqual([
      { name: 'a', kind: 'value', builtIn: false, required: true, description: undefined },
    ]);
    expect(await codeOf(generator.generate({ a: '' }))).toBe('MISSING_VALUE');
  });

  it('anchors RegExp validators and ignores global flags', async () => {
    const generator = create({ pattern: '{a}', tokens: { a: { validate: /\d+/g } } });
    expect(await generator.generate({ a: '12' })).toBe('12');
    expect(await generator.generate({ a: '34' })).toBe('34');
    expect(await codeOf(generator.generate({ a: '1x' }))).toBe('INVALID_VALUE');
  });

  it('lets own tokens replace built-in ones', async () => {
    const generator = create({ pattern: '{year}', tokens: { year: { resolve: () => 'Y' } } });
    expect(await generator.generate()).toBe('Y');
    expect(generator.tokens[0]).toMatchObject({ kind: 'computed', builtIn: false });
  });

  it('ignores inherited properties of the tokens object', async () => {
    const generator = create({ pattern: '{toString}' });
    expect(await generator.generate({ toString: 'x' })).toBe('x');
  });
});

describe('output checks', () => {
  it('applies the transform', async () => {
    const generator = create({ pattern: 'A-{x}', transform: (id, values) => `${id.toLowerCase()}:${values.x}` });
    expect(await generator.generate({ x: 'B' })).toBe('a-b:B');
  });

  it('rejects empty or too long IDs', async () => {
    expect(await codeOf(create({ pattern: '{x}', tokens: { x: { required: false } } }).generate())).toBe(
      'INVALID_VALUE'
    );
    expect(await codeOf(create({ pattern: '{x}', maxLength: 3 }).generate({ x: 'abcd' }))).toBe('INVALID_VALUE');
    expect(() => create({ pattern: 'x', maxLength: 0 })).toThrow(/maxLength/);
  });

  it('validates its input', async () => {
    expect(() => createPatternGenerator(null as unknown as PatternGeneratorOptions)).toThrow(/options object/);
    const generator = create({ pattern: '{seq}' });
    expect(await codeOf(generator.generate([] as never))).toBe('INVALID_VALUE');
    expect(await codeOf(generator.preview(null as never))).toBe('INVALID_VALUE');
    expect(await codeOf(generator.generateMany('3' as never))).toBe('INVALID_VALUE');
    await expect(generator.generateMany(-1)).rejects.toThrow(/count/);
    expect(await generator.generateMany(0)).toEqual([]);
  });
});

describe('preview', () => {
  it('shows values without using up a number', async () => {
    const store = new MemorySequenceStore();
    const generator = create({ pattern: '{a}-{seq}', store });
    expect(await generator.preview({ a: 'x' })).toEqual({
      id: 'x-1',
      tokens: [
        { name: 'a', value: 'x' },
        { name: 'seq', value: '1' },
      ],
    });
    expect(store.snapshot()).toEqual({});
  });

  it('lists token errors and leaves the id empty', async () => {
    const preview = await create({
      pattern: '{a}-{b}',
      // A non-Error rejection, as third-party token code might produce.
      // oxlint-disable-next-line typescript/prefer-promise-reject-errors
      tokens: { b: { resolve: () => Promise.reject('boom') } },
    }).preview();
    expect(preview.id).toBeUndefined();
    expect(preview.tokens).toEqual([
      { name: 'a', error: 'Missing value for "a".' },
      { name: 'b', error: 'boom' },
    ]);
  });

  it('leaves the id empty when assembling fails', async () => {
    const preview = await create({ pattern: '{a}', maxLength: 2 }).preview({ a: 'abc' });
    expect(preview).toEqual({ id: undefined, tokens: [{ name: 'a', value: 'abc' }] });
  });
});

describe('parse and matches', () => {
  it('reads values back out', async () => {
    const generator = create({ pattern: 'INV-{year}-{seq:5}' });
    const id = await generator.generate();
    expect(generator.parse(id)).toEqual({ year: '2026', seq: '00001' });
    expect(generator.matches('INV-2026-1')).toBe(false);
    expect(generator.matches('INV-2026-123456')).toBe(true);
    expect(generator.parse(42 as unknown as string)).toBeNull();
    expect(generator.parse('x'.repeat(300))).toBeNull();
  });

  it('requires repeated tokens to be equal', () => {
    const generator = create({ pattern: '{a}.{a}' });
    expect(generator.parse('x.x')).toEqual({ a: 'x' });
    expect(generator.parse('x.y')).toBeNull();
  });

  it('keeps the first value when a name has different arguments', async () => {
    const generator = create({ pattern: '{date:YYYY}/{date:MM}' });
    expect(generator.parse(await generator.generate())).toEqual({ date: '2026' });
  });

  it('escapes literal text', () => {
    const generator = create({ pattern: 'a.b{{{x}}}' });
    expect(generator.parse('a.b{1}')).toEqual({ x: '1' });
    expect(generator.matches('axb{1}')).toBe(false);
  });

  it('uses string matchers of own tokens', () => {
    const generator = create({
      pattern: '{a}{b}',
      tokens: { a: { match: '\\d{2}' }, b: { resolve: () => 'z', match: 'z' } },
    });
    expect(generator.parse('12z')).toEqual({ a: '12', b: 'z' });
  });

  it('round-trips the club preset', async () => {
    const generator = create({ ...presets.club });
    const id = await generator.generate({ club: ' hk net ', role: '1 _2', area: '12a' });
    expect(id).toBe('HK-NET#1-2/12A-2026');
    expect(generator.parse(id)).toEqual({ club: 'HK-NET', role: '1-2', area: '12A', year: '2026' });
    expect(await generator.generate({ ...presets.club.example })).toBe('HKNET#1-2/1234-2024');
    expect(await codeOf(generator.generate({ club: '--', role: '1', area: '1' }))).toBe('INVALID_VALUE');
    expect(await codeOf(generator.generate({ club: 'A', role: '1', area: '1', year: '26' }))).toBe('INVALID_VALUE');
  });

  it('uses the local year in the club preset when utc is off', async () => {
    const generator = create({ ...presets.club, utc: false });
    expect(await generator.generate({ club: 'A', role: '1', area: '1' })).toBe(`A#1/1-${FIXED.getFullYear()}`);
  });

  it('builds invoice and order numbers', async () => {
    expect(await create({ ...presets.invoice }).generate()).toBe('INV-2026-00001');
    expect(await create({ ...presets.order }).generate()).toMatch(/^ORD-20261012-[A-Z0-9]{6}$/);
  });
});

describe('business document presets', () => {
  it('round-trips delivery notes and counts per warehouse and year', async () => {
    const store = new MemorySequenceStore();
    const generator = create({
      ...presets.deliveryNote,
      store,
      scope: (values) => `${values.warehouse}-${values.year}`,
    });
    const id = await generator.generate({ warehouse: ' wh 1 ' });
    expect(id).toBe('DN-WH-1-2026-00001');
    expect(generator.parse(id)).toEqual({ warehouse: 'WH-1', year: '2026', seq: '00001' });
    expect(await create({ ...presets.deliveryNote }).generate({ ...presets.deliveryNote.example })).toBe(
      'DN-WH1-2026-00001'
    );
    // The normalized warehouse shares its counter, another warehouse starts at 1.
    expect(await generator.generate({ warehouse: 'WH-1' })).toBe('DN-WH-1-2026-00002');
    expect(await generator.generate({ warehouse: 'WH2' })).toBe('DN-WH2-2026-00001');
    expect(store.snapshot()).toEqual({ 'WH-1-2026': 2, 'WH2-2026': 1 });
    expect(await codeOf(generator.generate({ warehouse: '--' }))).toBe('INVALID_VALUE');
    expect(await codeOf(generator.generate())).toBe('MISSING_VALUE');
    expect(generator.parse('DN-wh1-2026-00001')).toBeNull();
    expect(generator.matches('DN-WH1-26-1')).toBe(false);
  });

  it('round-trips credit notes in a sequence separate from invoices', async () => {
    const store = new MemorySequenceStore();
    const generator = create({ ...presets.creditNote, store, scope: (values) => String(values.year) });
    const id = await generator.generate();
    expect(id).toBe('CN-2026-00001');
    expect(generator.parse(id)).toEqual({ year: '2026', seq: '00001' });
    expect(await generator.generate()).toBe('CN-2026-00002');
    expect(store.snapshot()).toEqual({ 2026: 2 });
    expect(generator.parse('CN-26-1')).toBeNull();
    expect(generator.matches('INV-2026-00001')).toBe(false);
    expect(generator.matches('CN-2026-000001')).toBe(true);
  });

  it('round-trips customer numbers and counts per segment', async () => {
    const store = new MemorySequenceStore();
    const generator = create({ ...presets.customer, store, scope: (values) => String(values.segment) });
    const id = await generator.generate({ segment: ' small business ' });
    expect(id).toBe('CUST-SMALL-BUSINESS-000001');
    expect(generator.parse(id)).toEqual({ segment: 'SMALL-BUSINESS', seq: '000001' });
    expect(await create({ ...presets.customer }).generate({ ...presets.customer.example })).toBe('CUST-B2B-000001');
    expect(await generator.generate({ segment: 'SMALL-BUSINESS' })).toBe('CUST-SMALL-BUSINESS-000002');
    expect(await generator.generate({ segment: 'retail' })).toBe('CUST-RETAIL-000001');
    expect(store.snapshot()).toEqual({ 'SMALL-BUSINESS': 2, RETAIL: 1 });
    expect(await codeOf(generator.generate({ segment: '!!!' }))).toBe('INVALID_VALUE');
    expect(await codeOf(generator.generate())).toBe('MISSING_VALUE');
    expect(generator.parse('CUST-b2b-000001')).toBeNull();
    expect(generator.matches('CUST-B2B-1')).toBe(false);
  });

  it('round-trips tickets and counts per queue', async () => {
    const store = new MemorySequenceStore();
    const generator = create({ ...presets.ticket, store, scope: (values) => String(values.queue) });
    const id = await generator.generate({ queue: 'first line' });
    expect(id).toBe('TKT-FIRST-LINE-00001');
    expect(generator.parse(id)).toEqual({ queue: 'FIRST-LINE', seq: '00001' });
    expect(await create({ ...presets.ticket }).generate({ ...presets.ticket.example })).toBe('TKT-SUPPORT-00001');
    expect(await generator.generate({ queue: 'FIRST-LINE' })).toBe('TKT-FIRST-LINE-00002');
    expect(await generator.generate({ queue: 'billing' })).toBe('TKT-BILLING-00001');
    expect(store.snapshot()).toEqual({ 'FIRST-LINE': 2, BILLING: 1 });
    expect(await codeOf(generator.generate({ queue: '--' }))).toBe('INVALID_VALUE');
    expect(await codeOf(generator.generate())).toBe('MISSING_VALUE');
    expect(generator.parse('TKT-support-00001')).toBeNull();
    expect(generator.matches('TKT-SUPPORT-1')).toBe(false);
  });

  it('describes every preset and its value tokens', () => {
    for (const preset of Object.values(presets)) {
      expect(preset.description).toBeTruthy();
      for (const token of Object.values(preset.tokens)) {
        expect(token.description).toBeTruthy();
      }
    }
    expect(Object.keys(presets)).toEqual([
      'club',
      'invoice',
      'order',
      'deliveryNote',
      'creditNote',
      'customer',
      'ticket',
    ]);
  });
});

describe('review regressions', () => {
  it('passes normalized values to the scope, so equal IDs share a counter', async () => {
    const store = new MemorySequenceStore();
    const generator = create({
      pattern: '{team}-{seq:4}',
      tokens: { team: { normalize: (value) => value.trim().toUpperCase() } },
      store,
      scope: (values) => String(values.team),
    });
    expect(await generator.generateMany([{ team: ' ops ' }, { team: 'ops' }, { team: 'OPS' }])).toEqual([
      'OPS-0001',
      'OPS-0002',
      'OPS-0003',
    ]);
    expect(store.snapshot()).toEqual({ OPS: 3 });
  });

  it('passes computed tokens to the scope', async () => {
    const store = new MemorySequenceStore();
    const generator = create({ ...presets.invoice, store, scope: (values) => String(values.year) });
    await generator.generate();
    expect(store.snapshot()).toEqual({ 2026: 1 });
  });

  it('keeps "__proto__" values as plain data in the scope', async () => {
    const seen: unknown[] = [];
    const generator = create({
      pattern: '{__proto__}-{seq}',
      scope: (values) => {
        seen.push(Object.getPrototypeOf(values));
        return 'x';
      },
    });
    expect(await generator.generate(JSON.parse('{"__proto__":"a"}') as Record<string, string>)).toBe('a-1');
    // Called for the dry run and for the real number; neither time with a polluted prototype.
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((prototype) => prototype === Object.prototype)).toBe(true);
  });

  it('does not use up a number when transform or maxLength rejects the ID', async () => {
    const store = new MemorySequenceStore();
    const failing = create({
      pattern: '{a}-{seq}',
      store,
      scope: 's',
      transform: () => {
        throw new Error('nope');
      },
    });
    await expect(failing.generate({ a: 'x' })).rejects.toThrow('nope');
    const short = create({ pattern: '{a}-{seq}', store, scope: 's', maxLength: 4 });
    expect(await codeOf(short.generate({ a: 'long' }))).toBe('INVALID_VALUE');
    expect(store.snapshot()).toEqual({});
    expect(await short.generate({ a: 'x' })).toBe('x-1');
  });

  it('parses a repeated token followed by a digit', async () => {
    const generator = create({ pattern: '{date:YYYY}-{date:YYYY}0' });
    const id = await generator.generate();
    expect(id).toBe('2026-20260');
    expect(generator.parse(id)).toEqual({ date: '2026' });
    expect(generator.parse('2026-20250')).toBeNull();
  });

  it('ignores capturing groups inside a custom match', () => {
    const generator = create({ pattern: '{a}-{b}', tokens: { a: { match: String.raw`(ab|cd)\d` } } });
    expect(generator.parse('cd7-rest')).toEqual({ a: 'cd7', b: 'rest' });
  });

  it('reads back values with line breaks', async () => {
    const generator = create({ pattern: '[{a}]' });
    const id = await generator.generate({ a: 'x\ny' });
    expect(generator.parse(id)).toEqual({ a: 'x\ny' });
  });

  it('does not treat Object.prototype names as built-in tokens', async () => {
    const generator = create({ pattern: '{constructor}' });
    expect(generator.tokens[0]).toMatchObject({ kind: 'value', builtIn: false });
    expect(await codeOf(generator.generate())).toBe('MISSING_VALUE');
  });

  it('returns parsed values as plain data, also for "__proto__"', () => {
    const parsed = create({ pattern: '{__proto__}!' }).parse('x!');
    expect(Object.keys(parsed!)).toEqual(['__proto__']);
    expect(Object.getPrototypeOf(parsed)).toBe(Object.prototype);
  });
});

describe('defaults', () => {
  it('uses the real clock and a memory store without options', async () => {
    vi.useFakeTimers({ now: FIXED });
    try {
      expect(await createPatternGenerator({ pattern: '{year}-{seq}' }).generate()).toBe('2026-1');
    } finally {
      vi.useRealTimers();
    }
  });
});
