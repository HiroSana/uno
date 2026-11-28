/** Local preview/test adapter. This file must never be imported by the Worker. */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { SQL, mutationKey, receiptFromRow } from './d1-store.ts';
import type { ActionReceipt, RoomRecord, RoomStore } from './types.ts';

export class SqliteRoomStore implements RoomStore {
  readonly db: DatabaseSync;
  constructor(filename = ':memory:') {
    this.db = new DatabaseSync(filename);
    this.db.exec('PRAGMA foreign_keys = ON');
    this.db.exec('PRAGMA busy_timeout = 5000');
    if (filename !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL');
  }
  /** Explicit startup migration, before registering the HTTP handler. No request performs DDL. */
  migrate(): void {
    const current = Number((this.db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version);
    if (current >= 1) return;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.exec(readFileSync(new URL('../../drizzle/0000_rooms.sql', import.meta.url), 'utf8'));
      this.db.exec('PRAGMA user_version = 1');
      this.db.exec('COMMIT');
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  close(): void { this.db.close(); }
  async get(code: string): Promise<RoomRecord | null> {
    const row = this.db.prepare(SQL.get).get(code) as { data_json: string } | undefined;
    return row ? JSON.parse(row.data_json) as RoomRecord : null;
  }
  async insert(room: RoomRecord): Promise<boolean> {
    return Number(this.db.prepare(SQL.insert).run(room.code, room.version, JSON.stringify(room), room.createdAt, room.updatedAt).changes) === 1;
  }
  async receipt(code: string, memberId: string, actionId: string): Promise<ActionReceipt | null> {
    const row = this.db.prepare(SQL.receipt).get(code, memberId, actionId) as Parameters<typeof receiptFromRow>[0] | undefined;
    return receiptFromRow(row ?? null);
  }
  async compareAndSwap(previousVersion: number, next: RoomRecord, receipt?: ActionReceipt): Promise<boolean> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const key = mutationKey(receipt);
      const changed = Number(this.db.prepare(SQL.update).run(next.version, JSON.stringify(next), key, next.updatedAt, next.code, previousVersion).changes) === 1;
      if (receipt) this.db.prepare(SQL.record).run(receipt.roomCode, receipt.memberId, receipt.actionId, receipt.fingerprint, receipt.appliedVersion, receipt.createdAt, next.code, next.version, key);
      this.db.exec('COMMIT');
      return changed;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
}
