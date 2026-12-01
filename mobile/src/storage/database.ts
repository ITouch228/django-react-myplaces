import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { initialSchema, migrateToVersion2 } from './schema';

let connection: Promise<SQLiteDatabase> | undefined;
let pendingOperation: Promise<unknown> = Promise.resolve();

// All queries share one connection. Keep unrelated queries outside an active transaction.
export function withDatabase<T>(operation: (database: SQLiteDatabase) => Promise<T>): Promise<T> {
  const result = pendingOperation.then(async () => operation(await getDatabase()));
  pendingOperation = result.catch(() => undefined);
  return result;
}

function getDatabase(): Promise<SQLiteDatabase> {
  connection ??= openAndMigrate().catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

async function openAndMigrate(): Promise<SQLiteDatabase> {
  const database = await openDatabaseAsync('myplaces.db');
  try {
    await database.execAsync('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    const version = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const schemaVersion = version?.user_version;
    if (schemaVersion !== 0 && schemaVersion !== 1 && schemaVersion !== 2) {
      throw new Error('Версия базы данных не поддерживается.');
    }
    if (schemaVersion < 2) {
      await database.withTransactionAsync(async () => {
        if (schemaVersion === 0) await database.execAsync(initialSchema);
        await database.execAsync(migrateToVersion2);
        await database.execAsync('PRAGMA user_version = 2;');
      });
    }
    return database;
  } catch (error) {
    await database.closeAsync();
    throw error;
  }
}
