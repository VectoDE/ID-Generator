// SPDX-FileCopyrightText: 2024 Vecto <https://github.com/VectoDE>
//
// SPDX-License-Identifier: BSD-3-Clause

// Example only: this file is not part of the published package. Copy it into your own project, install `pg`
// there, and change the type import below to `import type { SequenceStore, SequenceStoreOptions } from
// '@vectode/id-generator'`.

import type { Pool } from 'pg';
// In this repository the types come from the source tree so the example is type-checked and tested as-is.
import type { SequenceStore, SequenceStoreOptions } from '../../src/stores/types.js';

/**
 * Sequence counters in PostgreSQL, one row per scope in `id_generator_counters`.
 *
 * `next` is a single `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` statement. PostgreSQL locks the row while
 * the statement runs, so two concurrent calls for the same scope can never read the same value: one waits for the
 * other and then increments the new value. A naive `SELECT value` followed by a separate `UPDATE` in application
 * code breaks that contract, because two callers can both read `41` before either writes, and both hand out `42`.
 */
export class PostgresSequenceStore implements SequenceStore {
  readonly #pool: Pool;
  readonly #start: number;

  constructor(pool: Pool, options: SequenceStoreOptions = {}) {
    this.#pool = pool;
    this.#start = options.start ?? 1;
    if (!Number.isSafeInteger(this.#start) || this.#start < 0) {
      throw new RangeError(`start must be a safe integer >= 0, got ${this.#start}.`);
    }
  }

  /** Creates the counter table if it does not exist yet. Call once at startup, before the first `next`. */
  async init(): Promise<void> {
    await this.#pool.query(
      `CREATE TABLE IF NOT EXISTS id_generator_counters (
         scope TEXT PRIMARY KEY,
         value BIGINT NOT NULL
       )`
    );
  }

  async next(scope: string): Promise<number> {
    // One atomic statement: insert the first value, or increment the existing row and return the new value.
    // `value::text` because node-postgres returns BIGINT columns as strings to avoid losing precision.
    const { rows } = await this.#pool.query<{ value: string }>(
      `INSERT INTO id_generator_counters (scope, value) VALUES ($1, $2)
       ON CONFLICT (scope) DO UPDATE SET value = id_generator_counters.value + 1
       RETURNING value::text AS value`,
      [scope, this.#start]
    );
    return toSafeInteger(rows[0]?.value, scope);
  }

  async peek(scope: string): Promise<number> {
    const { rows } = await this.#pool.query<{ value: string }>(
      'SELECT value::text AS value FROM id_generator_counters WHERE scope = $1',
      [scope]
    );
    const last = rows[0] === undefined ? this.#start - 1 : toSafeInteger(rows[0].value, scope);
    return last + 1;
  }

  async reset(scope?: string): Promise<void> {
    if (scope === undefined) {
      await this.#pool.query('DELETE FROM id_generator_counters');
    } else {
      await this.#pool.query('DELETE FROM id_generator_counters WHERE scope = $1', [scope]);
    }
  }
}

function toSafeInteger(value: string | undefined, scope: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new RangeError(`The sequence "${scope}" left the safe integer range (stored value: ${value}).`);
  }
  return parsed;
}
