# Store examples: PostgreSQL, SQLite and Redis

Tested examples for keeping `{seq}` counters in a database instead of memory or a JSON file. Each one implements
the `SequenceStore` interface (`next`, `peek`, `reset`) from `@vectode/id-generator`:

| Example                          | Needs                          | Atomic step in `next`                                |
| -------------------------------- | ------------------------------ | ---------------------------------------------------- |
| [`postgresql.ts`](postgresql.ts) | the `pg` package               | one `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` |
| [`sqlite.ts`](sqlite.ts)         | Node.js 22.13+ (`node:sqlite`) | one `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` |
| [`redis.ts`](redis.ts)           | the `redis` package            | one Lua script (`EXISTS` + `SET`, or `INCR`)         |

These files are examples, not part of the published package: `npm pack` does not contain them, and the package
keeps its zero runtime dependencies. Copy the file you need into your own project, install the client package
there (SQLite needs nothing), and change the type import at the top to
`import type { SequenceStore, SequenceStoreOptions } from '@vectode/id-generator'`. In this repository the
examples import the types from the source tree so they are type-checked and tested exactly as written.

## The atomicity contract

`next(scope)` must be atomic: two concurrent calls for the same scope must never return the same number, no matter
how many processes or machines share the store. Every example therefore does the increment as **one** operation on
the server — a single upsert statement in PostgreSQL and SQLite, a single Lua script in Redis — and returns the
value that operation produced.

The failure mode to avoid is a naive read-then-write in application code:

```ts
// Broken: do not do this.
const current = await readCounter(scope); // both callers read 41
await writeCounter(scope, current + 1); // both write 42
return current + 1; // both hand out 42 — a duplicate ID
```

It passes every sequential test and only breaks under parallel load, which is exactly when duplicate invoice or
order numbers hurt. The same applies to `GET` + `SET` in Redis and to `SELECT` + `UPDATE` in SQL; wrapping the
pair in a transaction only helps with the right isolation level and retry handling, while the single-statement
forms above are atomic by construction.

## PostgreSQL

```ts
import { Pool } from 'pg';
import { createPatternGenerator, presets } from '@vectode/id-generator';
import { PostgresSequenceStore } from './postgresql.js';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const store = new PostgresSequenceStore(pool);
await store.init(); // creates the id_generator_counters table if needed

const invoices = createPatternGenerator({ ...presets.invoice, store, scope: (values) => String(values.year) });
```

Atomicity: the upsert locks the scope's row for the duration of the statement, so parallel callers queue on that
row and each increments the value the previous one left. Different scopes never block each other. The counter is a
`BIGINT`; the example converts it through text and rejects values outside the safe integer range instead of
silently rounding them.

## SQLite

```ts
import { createPatternGenerator, presets } from '@vectode/id-generator';
import { SqliteSequenceStore } from './sqlite.js';

const store = new SqliteSequenceStore('./data/counters.db');
const invoices = createPatternGenerator({ ...presets.invoice, store, scope: (values) => String(values.year) });
```

Atomicity: SQLite serialises write statements per database, so the single upsert cannot interleave with another
writer, including writers in other processes sharing the file. The example enables WAL mode and a 5 second
`busy_timeout`, so a caller that arrives while another process writes waits instead of failing with
`SQLITE_BUSY`. It uses the `node:sqlite` module built into Node.js — available without a flag from 22.13 (22.5 to 22.12 need
`--experimental-sqlite`) — so there is no client package to install. Call `store.close()` when the process shuts down.

## Redis

```ts
import { createClient } from 'redis';
import { createPatternGenerator, presets } from '@vectode/id-generator';
import { RedisSequenceStore } from './redis.js';

const client = createClient({ url: process.env.REDIS_URL });
await client.connect();
const store = new RedisSequenceStore(client);
const invoices = createPatternGenerator({ ...presets.invoice, store, scope: (values) => String(values.year) });
```

Atomicity: Redis runs the example's Lua script as one indivisible step, so creating the key with the start value
or incrementing it can never race another caller. With the default start of 1, plain `INCR` would already be
atomic; the script is what keeps other start values safe without a read-then-write. Keys live under the
`id-generator:counter:` prefix (configurable), and resetting all scopes walks that prefix with `SCAN` instead of
the server-blocking `KEYS`. Note that Redis persistence is your deployment's choice: with no AOF/RDB persistence a
restart loses the counters and numbers start over.

## How they are tested

`test/store-examples.test.ts` runs every example against a real server — no mocks — with parallel `next()` calls
that must return unique, consecutive numbers, plus `peek` and `reset` behaviour. CI provides PostgreSQL and Redis
as service containers and runs the file with `npm run test:store-examples`; SQLite runs against a real database
file in a temporary directory. Without `DATABASE_URL` / `REDIS_URL` in the environment those two suites skip, so
the normal test run stays server-free. To run them yourself:

```bash
DATABASE_URL=postgres://postgres@localhost:5432/id_generator_test \
REDIS_URL=redis://localhost:6379 \
npm run test:store-examples
```
