// SPDX-FileCopyrightText: 2024 Vecto <https://github.com/VectoDE>
//
// SPDX-License-Identifier: BSD-3-Clause

// Example only: this file is not part of the published package. Copy it into your own project, install `redis`
// there, and change the type import below to `import type { SequenceStore, SequenceStoreOptions } from
// '@vectode/id-generator'`.

import type { RedisClientType } from 'redis';
// In this repository the types come from the source tree so the example is type-checked and tested as-is.
import type { SequenceStore, SequenceStoreOptions } from '../../src/stores/types.js';

/**
 * Sequence counters in Redis, one key per scope under the `id-generator:counter:` prefix.
 *
 * `next` runs a small Lua script on the server: Redis executes a script as one atomic step, so creating the key
 * with the start value or incrementing it can never interleave with another caller. (With the default start of 1,
 * plain `INCR` would be enough; the script is what makes other start values safe.) A naive `GET` followed by a
 * separate `SET` in application code breaks that contract, because two callers can both read `41` before either
 * writes, and both hand out `42`.
 */
export class RedisSequenceStore implements SequenceStore {
  readonly #client: RedisClientType;
  readonly #start: number;
  readonly #prefix: string;

  constructor(client: RedisClientType, options: SequenceStoreOptions & { prefix?: string } = {}) {
    this.#client = client;
    this.#start = options.start ?? 1;
    if (!Number.isSafeInteger(this.#start) || this.#start < 0) {
      throw new RangeError(`start must be a safe integer >= 0, got ${this.#start}.`);
    }
    this.#prefix = options.prefix ?? 'id-generator:counter:';
  }

  async next(scope: string): Promise<number> {
    // One atomic script: set the first value if the key is new, otherwise increment. Redis never runs another
    // command in between, so parallel callers always get different, consecutive numbers.
    const value = await this.#client.eval(
      `if redis.call('EXISTS', KEYS[1]) == 1 then
         return redis.call('INCR', KEYS[1])
       end
       redis.call('SET', KEYS[1], ARGV[1])
       return tonumber(ARGV[1])`,
      { keys: [this.#key(scope)], arguments: [String(this.#start)] }
    );
    return toSafeInteger(value, scope);
  }

  async peek(scope: string): Promise<number> {
    const value = await this.#client.get(this.#key(scope));
    const last = value === null ? this.#start - 1 : toSafeInteger(value, scope);
    return last + 1;
  }

  async reset(scope?: string): Promise<void> {
    if (scope !== undefined) {
      await this.#client.del(this.#key(scope));
      return;
    }
    // Resetting everything walks the prefix with SCAN (never KEYS, which blocks the server) and deletes in
    // batches. This is deliberately not atomic across scopes: a `next` racing a full reset may land before or
    // after its key is deleted, which is the same behaviour as the built-in stores.
    let cursor = '0';
    do {
      const page = await this.#client.scan(cursor, { MATCH: `${this.#prefix}*`, COUNT: 100 });
      cursor = page.cursor;
      if (page.keys.length > 0) {
        await this.#client.del(page.keys);
      }
    } while (cursor !== '0');
  }

  #key(scope: string): string {
    return `${this.#prefix}${scope}`;
  }
}

function toSafeInteger(value: unknown, scope: string): number {
  const parsed = typeof value === 'string' ? Number(value) : value;
  if (typeof parsed !== 'number' || !Number.isSafeInteger(parsed)) {
    throw new RangeError(`The sequence "${scope}" left the safe integer range (stored value: ${String(value)}).`);
  }
  return parsed;
}
