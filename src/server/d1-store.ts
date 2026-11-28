import type { ActionReceipt, RoomRecord, RoomStore } from './types.ts';

/** Minimal structural types keep the Worker independent of Node and a vendor SDK. */
export interface D1Statement {
  bind(...values: (string | number | null)[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<D1Result>;
}
export interface D1Result { success?: boolean; meta?: { changes?: number } }
export interface D1Database {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<D1Result[]>;
}
interface StoredRoom { data_json: string }
interface StoredReceipt {
  room_code: string; member_id: string; action_id: string; fingerprint: string;
  applied_version: number; created_at: number;
}
export const SQL = {
  get: 'SELECT data_json FROM rooms WHERE code = ?',
  insert: 'INSERT OR IGNORE INTO rooms (code, version, data_json, last_mutation, created_at, updated_at) VALUES (?, ?, ?, NULL, ?, ?)',
  receipt: 'SELECT room_code, member_id, action_id, fingerprint, applied_version, created_at FROM room_actions WHERE room_code = ? AND member_id = ? AND action_id = ?',
  update: 'UPDATE rooms SET version = ?, data_json = ?, last_mutation = ?, updated_at = ? WHERE code = ? AND version = ?',
  // The second statement shares the UPDATE transaction. A CAS loser cannot create a receipt.
  record: 'INSERT OR IGNORE INTO room_actions (room_code, member_id, action_id, fingerprint, applied_version, created_at) SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM rooms WHERE code = ? AND version = ? AND last_mutation = ?)',
} as const;
export function mutationKey(receipt?: ActionReceipt): string | null {
  return receipt ? `${receipt.memberId}:${receipt.actionId}` : null;
}
export function receiptFromRow(row: StoredReceipt | null): ActionReceipt | null {
  return row ? { roomCode: row.room_code, memberId: row.member_id, actionId: row.action_id, fingerprint: row.fingerprint, appliedVersion: row.applied_version, createdAt: row.created_at } : null;
}
export class D1RoomStore implements RoomStore {
  private readonly db: D1Database;
  constructor(db: D1Database) { this.db = db; }
  async get(code: string): Promise<RoomRecord | null> {
    const row = await this.db.prepare(SQL.get).bind(code).first<StoredRoom>();
    return row ? JSON.parse(row.data_json) as RoomRecord : null;
  }
  async insert(room: RoomRecord): Promise<boolean> {
    const result = await this.db.prepare(SQL.insert).bind(room.code, room.version, JSON.stringify(room), room.createdAt, room.updatedAt).run();
    return result.meta?.changes === 1;
  }
  async receipt(code: string, memberId: string, actionId: string): Promise<ActionReceipt | null> {
    return receiptFromRow(await this.db.prepare(SQL.receipt).bind(code, memberId, actionId).first<StoredReceipt>());
  }
  async compareAndSwap(previousVersion: number, next: RoomRecord, receipt?: ActionReceipt): Promise<boolean> {
    const key = mutationKey(receipt);
    const update = this.db.prepare(SQL.update).bind(next.version, JSON.stringify(next), key, next.updatedAt, next.code, previousVersion);
    if (!receipt) return (await update.run()).meta?.changes === 1;
    const record = this.db.prepare(SQL.record).bind(receipt.roomCode, receipt.memberId, receipt.actionId, receipt.fingerprint, receipt.appliedVersion, receipt.createdAt, next.code, next.version, key);
    const result = await this.db.batch([update, record]);
    return result[0]?.meta?.changes === 1;
  }
}
