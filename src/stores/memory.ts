// SPDX-FileCopyrightText: 2024 Vecto <https://github.com/VectoDE>
//
// SPDX-License-Identifier: BSD-3-Clause

import { IdGeneratorError, assertInteger } from '../errors.js';
import { MAX_BATCH_COUNT, type SequenceStore, type SequenceStoreOptions } from './types.js';

/** Counters in memory. Fast and synchronous; they start over when the process restarts. */
export class MemorySequenceStore implements SequenceStore {
  readonly #start: number;
  readonly #counters = new Map<string, number>();

  constructor(options: SequenceStoreOptions = {}) {
    this.#start = assertInteger('start', options.start ?? 1, 0, Number.MAX_SAFE_INTEGER);
  }

  next(scope: string): number {
    return this.nextBatch(scope, 1)[0]!;
  }

  // Synchronous, so a batch is atomic by construction: no other call can interleave.
  nextBatch(scope: string, count: number): number[] {
    assertInteger('count', count, 0, MAX_BATCH_COUNT);
    if (count === 0) {
      return [];
    }
    const first = this.peek(scope);
    // Compared this way round, so the check itself cannot overflow past MAX_SAFE_INTEGER.
    if (count > Number.MAX_SAFE_INTEGER - first + 1) {
      throw new IdGeneratorError('SEQUENCE_OVERFLOW', `The sequence "${scope}" reached Number.MAX_SAFE_INTEGER.`);
    }
    const last = first + count - 1;
    this.#counters.set(scope, last);
    return Array.from({ length: count }, (_, index) => first + index);
  }

  peek(scope: string): number {
    const last = this.#counters.get(scope);
    return last === undefined ? this.#start : last + 1;
  }

  reset(scope?: string): void {
    if (scope === undefined) {
      this.#counters.clear();
    } else {
      this.#counters.delete(scope);
    }
  }

  /** Current values as a plain object, e.g. for saving them somewhere. */
  snapshot(): Record<string, number> {
    return Object.fromEntries(this.#counters);
  }
}
