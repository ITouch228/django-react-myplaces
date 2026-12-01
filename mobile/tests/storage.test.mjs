import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { initialSchema, migrate } from '../src/storage/schema.ts';

function migrateDatabase(database) {
  return migrate({
    async getFirstAsync(sql) { return database.prepare(sql).get(); },
    async execAsync(sql) { database.exec(sql); },
    async withTransactionAsync(operation) {
      database.exec('BEGIN');
      try {
        await operation();
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
  });
}

test('upgrading a v1 file preserves places, check items, and relationships across reopen', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'myplaces-'));
  const path = join(directory, 'myplaces.db');
  let database = new DatabaseSync(path);

  try {
    database.exec(`
      ${initialSchema}
      PRAGMA user_version = 1;
      INSERT INTO places VALUES ('p1', 'Кафе', '', NULL, NULL);
      INSERT INTO places VALUES ('p2', 'Бар', 'Москва', 55.7558123, 37.6173123);
      INSERT INTO checks VALUES ('c1', 'p1', '2026-11-27', 'Обед');
      INSERT INTO checks VALUES ('c2', 'p2', '2026-11-28', '');
      INSERT INTO check_items VALUES ('i1', 'c1', 0, 'Чай', 19001, NULL);
      INSERT INTO check_items VALUES ('i2', 'c1', 1, 'Торт', 21008, 5);
      INSERT INTO check_items VALUES ('i3', 'c2', 0, 'Кофе', 12000, 4);
    `);
    const tables = ['places', 'checks', 'check_items'];
    const readRows = () => tables.map((table) => database.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all());
    const before = readRows();
    database.close();
    database = new DatabaseSync(path);
    await migrateDatabase(database);
    database.close();
    database = new DatabaseSync(path);
    await migrateDatabase(database);

    assert.equal(database.prepare('PRAGMA user_version').get().user_version, 2);
    assert.deepEqual(readRows(), before);
    assert.throws(() => database.exec("INSERT INTO places VALUES ('p3', 'Кафе', '', NULL, NULL)"), /coordinates are required/);

    database.exec("UPDATE places SET latitude = 0, longitude = 0 WHERE id = 'p1'");
    const summary = database.prepare(`
      SELECT SUM(i.price_kopecks) AS total, AVG(i.rating) AS rating
      FROM check_items i JOIN checks c ON c.id = i.check_id WHERE c.place_id = 'p1'
    `).get();
    assert.equal(summary.total, 40009);
    assert.equal(summary.rating, 5);

    database.exec("DELETE FROM places WHERE id = 'p1'");
    for (const table of tables) {
      assert.equal(database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count, 1);
    }
  } finally {
    database.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('a fresh SQLite database requires valid coordinates and keeps existing check constraints', async () => {
  const database = new DatabaseSync(':memory:');
  try {
    await migrateDatabase(database);
    assert.equal(database.prepare('PRAGMA user_version').get().user_version, 2);
    assert.throws(() => database.exec("INSERT INTO checks VALUES ('c1', 'missing', '2026-11-27', '')"));
    assert.throws(() => database.exec("INSERT INTO places VALUES ('p1', 'Кафе', '', NULL, NULL)"), /coordinates are required/);
    assert.throws(() => database.exec("INSERT INTO places VALUES ('p1', 'Кафе', '', 55, NULL)"));
    assert.throws(() => database.exec("INSERT INTO places VALUES ('p1', 'Кафе', '', 91, 20)"));
    database.exec(`
      INSERT INTO places VALUES ('p1', 'Кафе', '', 0, 0);
      INSERT INTO checks VALUES ('c1', 'p1', '2026-11-27', '');
    `);
    assert.throws(
      () => database.exec("UPDATE places SET latitude = NULL, longitude = NULL WHERE id = 'p1'"),
      /coordinates are required/,
    );
    assert.throws(() => database.exec("INSERT INTO check_items VALUES ('i1', 'c1', 0, 'Чай', 0.5, 5)"));
    assert.throws(() => database.exec("INSERT INTO check_items VALUES ('i1', 'c1', 0, 'Чай', 1, 6)"));
  } finally {
    database.close();
  }
});

test('a failed migration rolls back partial changes and can be retried', async () => {
  const database = new DatabaseSync(':memory:');
  try {
    database.exec(`
      ${initialSchema}
      PRAGMA user_version = 1;
      CREATE TRIGGER places_require_coordinates_on_update BEFORE UPDATE ON places BEGIN SELECT 1; END;
    `);
    await assert.rejects(migrateDatabase(database), /already exists/);
    assert.equal(database.prepare('PRAGMA user_version').get().user_version, 1);
    database.exec(`
      INSERT INTO places VALUES ('p1', 'Кафе', '', NULL, NULL);
      DROP TRIGGER places_require_coordinates_on_update;
    `);
    await migrateDatabase(database);
    assert.equal(database.prepare('PRAGMA user_version').get().user_version, 2);
    assert.equal(database.prepare("SELECT name FROM places WHERE id = 'p1'").get().name, 'Кафе');
  } finally {
    database.close();
  }
});
