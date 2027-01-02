// SPDX-FileCopyrightText: 2024 Vecto <https://github.com/VectoDE>
//
// SPDX-License-Identifier: BSD-3-Clause

// Example only: this file is not part of the published package. Copy it into your own project and change the type
// import below to `import type { SequenceStore, SequenceStoreOptions } from '@vectode/id-generator'`. It uses the
// `node:sqlite` module built into Node.js (22.13 and newer without a flag; 22.5 to 22.12 need
// `--experimental-sqlite`), so there is nothing to install.

import { DatabaseSync } from 'node:sqlite';
// In this repository the types come from the source tree so the example is type-checked and tested as-is.
import type { SequenceStore, SequenceStoreOptions } from '../../src/stores/types.js';

/**
 * Sequence counters in a SQLite database file, one row per scope in `id_generator_counters`.
 *
 * `next` is a single `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` statement. SQLite runs one write statement
 * at a time per database, so concurrent callers — also from other processes sharing the file — are serialised by
 * the database lock and can never read the same value. A naive `SELECT value` followed by a separate `UPDATE` in
 * application code breaks that contract, because two callers can both read `41` before either writes, and both
 * hand out `42`. `busy_timeout` makes a caller wait for the lock instead of failing with `SQLITE_BUSY` while
 * another process writes.
 */
export class SqliteSequenceStore implements SequenceStore {
  readonly #database: DatabaseSync;
  readonly #start: number;

  /** Opens (and creates if needed) the database at `path`; use `':memory:'` for a throwaway store. */
  constructor(path: string, options: SequenceStoreOptions = {}) {
    this.#start = options.start ?? 1;
    if (!Number.isSafeInteger(this.#start) || this.#start < 0) {
      throw new RangeError(`start must be a safe integer >= 0, got ${this.#start}.`);
    }
    this.#database = new DatabaseSync(path);
    // WAL lets readers continue while one writer holds the lock; it is a no-op for ':memory:'.
    this.#database.exec('PRAGMA journal_mode = WAL');
    this.#database.exec('PRAGMA busy_timeout = 5000');
    this.#database.exec(
      `CREATE TABLE IF NOT EXISTS id_generator_counters (
         scope TEXT PRIMARY KEY,
         value INTEGER NOT NULL
       )`
    );
  }

  next(scope: string): number {
    // One atomic statement: insert the first value, or increment the existing row and return the new value.
    const row = this.#database
      .prepare(
        `INSERT INTO id_generator_counters (scope, value) VALUES (?, ?)
         ON CONFLICT (scope) DO UPDATE SET value = value + 1
         RETURNING value`
      )
      .get(scope, this.#start);
    return toSafeInteger(row?.value, scope);
  }

  peek(scope: string): number {
    const row = this.#database.prepare('SELECT value FROM id_generator_counters WHERE scope = ?').get(scope);
    const last = row === undefined ? this.#start - 1 : toSafeInteger(row.value, scope);
    return last + 1;
  }

  reset(scope?: string): void {
    if (scope === undefined) {
      this.#database.exec('DELETE FROM id_generator_counters');
    } else {
      this.#database.prepare('DELETE FROM id_generator_counters WHERE scope = ?').run(scope);
    }
  }

  /** Closes the database file. The store cannot be used afterwards. */
  close(): void {
    this.#database.close();
  }
}

function toSafeInteger(value: unknown, scope: string): number {
  const parsed = typeof value === 'bigint' ? Number(value) : value;
  if (typeof parsed !== 'number' || !Number.isSafeInteger(parsed)) {
    throw new RangeError(`The sequence "${scope}" left the safe integer range (stored value: ${String(value)}).`);
  }
  return parsed;
}
