import { BlobError, BlobPreconditionFailedError, get, put } from '@vercel/blob';
import type { ActionReceipt, RoomRecord, RoomStore } from './types.ts';

interface StoredRoom {
  room: RoomRecord;
  receipts: Record<string, ActionReceipt>;
}

/** One private blob per room makes the state and its action receipts atomic. */
export class BlobRoomStore implements RoomStore {
  private current: { code: string; etag: string; data: StoredRoom } | null = null;

  private pathname(code: string): string {
    const environment = process.env.VERCEL_ENV === 'production' ? 'production' : 'preview';
    return `rooms/${environment}/${code}.json`;
  }

  private async read(code: string) {
    // Polls and CAS retries must see the latest version from origin storage.
    const result = await get(this.pathname(code), {
      access: 'private',
      useCache: false,
      // CAS needs the stored object's ETag, rather than one for a compressed response.
      headers: { 'Accept-Encoding': 'identity' },
    });
    if (!result?.stream) return null;
    const { etag } = result.blob;
    if (!etag || etag.startsWith('W/')) throw new BlobError('Room blob has no strong ETag.');
    const data = await new Response(result.stream).json() as StoredRoom;
    return { code, etag, data };
  }

  private write(data: StoredRoom, etag?: string) {
    return put(this.pathname(data.room.code), JSON.stringify(data), {
      access: 'private',
      contentType: 'application/json',
      ...(etag ? { allowOverwrite: true, ifMatch: etag } : {}),
    });
  }

  async get(code: string): Promise<RoomRecord | null> {
    this.current = await this.read(code);
    return this.current?.data.room ?? null;
  }

  async insert(room: RoomRecord): Promise<boolean> {
    try {
      await this.write({ room, receipts: {} });
      return true;
    } catch (error) {
      // Blob refuses to overwrite an existing pathname on creation.
      if (error instanceof BlobError && await this.read(room.code)) return false;
      throw error;
    }
  }

  async receipt(code: string, memberId: string, actionId: string): Promise<ActionReceipt | null> {
    const current = this.current?.code === code ? this.current : await this.read(code);
    return current?.data.receipts[`${memberId}:${actionId}`] ?? null;
  }

  async compareAndSwap(previousVersion: number, next: RoomRecord, receipt?: ActionReceipt): Promise<boolean> {
    const current = this.current?.code === next.code ? this.current : await this.read(next.code);
    this.current = null;
    if (!current || current.data.room.version !== previousVersion) return false;

    const receipts = { ...current.data.receipts };
    if (receipt) receipts[`${receipt.memberId}:${receipt.actionId}`] = receipt;
    try {
      await this.write({ room: next, receipts }, current.etag);
      return true;
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) return false;
      throw error;
    }
  }
}
