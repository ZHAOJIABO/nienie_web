// Run only from the application container. stdout is reserved for binary snapshots.
import { DatabaseSync, backup } from 'node:sqlite';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

const db = process.env.SQUISHY_DB;
const mode = process.argv[2];
if (db !== '/data/app.db' || !['backup', 'verify', 'restore'].includes(mode)) {
  throw new Error('Expected /data/app.db and backup | verify | restore');
}
if (mode === 'restore' && process.argv[3] !== '--app-stopped') throw new Error('Stop app first');
process.umask(0o077);

async function read(path, action) {
  const connection = new DatabaseSync(path, { readOnly: true, timeout: 10000 });
  try { return await action(connection); } finally { connection.close(); }
}

function check(connection) {
  const rows = connection.prepare('PRAGMA integrity_check').all();
  if (rows.length !== 1 || rows[0].integrity_check !== 'ok' || connection.prepare('PRAGMA foreign_key_check').get()) {
    throw new Error('SQLite integrity check failed');
  }
  for (const table of ['users', 'sessions', 'plays', 'toy_rules']) {
    connection.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get();
  }
}

const dir = await mkdtemp('/data/.snapshot-');
const file = `${dir}/backup.db`;
try {
  if (mode === 'backup') {
    await read(db, source => backup(source, file));
    await read(file, check);
    await pipeline(createReadStream(file), process.stdout);
  } else {
    await pipeline(process.stdin, createWriteStream(file, { flags: 'wx' }));
    await read(file, async source => {
      check(source);
      if (mode === 'restore') await backup(source, db);
    });
    if (mode === 'restore') await read(db, check);
    console.error(`${mode}: OK`);
  }
} finally {
  if (/^\/data\/\.snapshot-[a-zA-Z0-9]{6}$/.test(dir)) await rm(dir, { recursive: true, force: true });
}
