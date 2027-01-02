// SPDX-FileCopyrightText: 2024 Vecto <https://github.com/VectoDE>
//
// SPDX-License-Identifier: BSD-3-Clause

/** Most numbers one batch may take; the same cap `generateMany` puts on its count. */
export const MAX_BATCH_COUNT = 1_000_000;

/**
 * Where sequence counters live. Implement this to keep counters in Redis, a database or anywhere else; every method
 * may return a value or a promise.
 *
 * `next` must be atomic: two concurrent calls for the same scope never return the same number. The same holds for
 * `nextBatch` when it is implemented.
 */
export interface SequenceStore {
  /** Moves the counter of `scope` forward and returns the new value. */
  next(scope: string): number | Promise<number>;
  /**
   * Optional: moves the counter of `scope` forward by `count` in one call and returns the `count` numbers it took, in
   * ascending order. The built-in stores return consecutive numbers and take either all of them or none: a batch that
   * would pass `Number.MAX_SAFE_INTEGER` fails without moving the counter. `count` is an integer from 0 to 1,000,000;
   * a count of 0 returns an empty array and changes nothing.
   *
   * `generateMany` uses this when a pattern contains `{seq}`, so a bulk run costs one store call per scope instead of
   * one per ID. Stores without it keep working unchanged: the generator falls back to repeated `next()` calls.
   */
  nextBatch?(scope: string, count: number): number[] | Promise<number[]>;
  /** Value the next call to `next(scope)` would return, without changing anything. */
  peek(scope: string): number | Promise<number>;
  /** Resets one scope, or all scopes when called without an argument. */
  reset(scope?: string): void | Promise<void>;
}

export interface SequenceStoreOptions {
  /** First value of every counter. Default 1. */
  start?: number;
}
