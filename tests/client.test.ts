import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomClient, RoomError } from '../src/ui/room-client.ts';
import { classicAdapter } from '../src/game/classic.ts';
import type { RoomSnapshot } from '../src/server/types.ts';

const CODE = 'ABC234';
const TOKEN = 'a'.repeat(64);
const PENDING = 'boardgems.room-pending.v1';
function room(version: number): RoomSnapshot {
  const view = classicAdapter.view(classicAdapter.create({ seed: 'client-race-test', players: ['A', 'B'] }), 0);
  view.revision = version;
  return {
    code: CODE, mode: 'classic', status: 'playing', version, round: 1, minPlayers: 2, maxPlayers: 4,
    hostId: 'p0', members: [{ id: 'p0', name: 'A', seat: 0, ready: true }, { id: 'p1', name: 'B', seat: 1, ready: true }],
    me: { id: 'p0', seat: 0, isHost: true }, view, createdAt: 1, updatedAt: version,
  };
}
class MemoryStorage {
  values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
}
interface Call { path: string; init?: RequestInit; resolve: (response: Response) => void; reject: (error: Error) => void; }
async function mocked(run: (client: RoomClient, calls: Call[], storage: MemoryStorage) => Promise<void>) {
  const oldFetch = globalThis.fetch, descriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const storage = new MemoryStorage(), calls: Call[] = [];
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: storage });
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => new Promise<Response>((resolve, reject) => {
    calls.push({ path: String(input), init, resolve, reject });
  })) as typeof fetch;
  try { await run(new RoomClient({ code: CODE, token: TOKEN, name: 'A' }), calls, storage); }
  finally {
    globalThis.fetch = oldFetch;
    if (descriptor) Object.defineProperty(globalThis, 'sessionStorage', descriptor);
    else Reflect.deleteProperty(globalThis, 'sessionStorage');
  }
}
function reply(call: Call, version: number) { call.resolve(new Response(JSON.stringify({ room: room(version) }), { status: 200, headers: { 'Content-Type': 'application/json' } })); }
function payload(call: Call) { return JSON.parse(String(call.init?.body)) as Record<string, unknown>; }

test('Client shares one in-flight mutation with every concurrent poll', async () => mocked(async (client, calls, storage) => {
  const mutation = client.mutate('ready', { ready: true });
  assert.equal(client.hasPendingMutation, true);
  const firstPoll = client.sync(), secondPoll = client.sync();
  assert.equal(firstPoll, secondPoll);
  assert.equal(calls.length, 1, 'A poll must reuse the pending mutation promise, not send a second flush');
  reply(calls[0], 2);
  const snapshots = await Promise.all([mutation, firstPoll, secondPoll]);
  assert.ok(snapshots.every(snapshot => snapshot.version === 2));
  assert.equal(storage.getItem(PENDING), null);
  assert.equal(client.hasPendingMutation, false);
}));

test('Late old poll cannot downgrade snapshot A or clear pending mutation B; retry keeps its actionId', async () => mocked(async (client, calls, storage) => {
  client.snapshot = room(1);
  const oldPoll = client.sync(); // GET starts before mutation A; intentionally delayed response.
  const mutationA = client.mutate('ready', { ready: true });
  reply(calls[1], 2); await mutationA;
  const mutationB = client.mutate('ready', { ready: false });
  const caughtB = assert.rejects(mutationB, /offline/);
  const originalB = payload(calls[2]);
  reply(calls[0], 1);
  const late = await oldPoll;
  assert.equal(late.version, 2); assert.equal(client.snapshot!.version, 2);
  assert.equal(JSON.parse(storage.getItem(PENDING)!).body.actionId, originalB.actionId);
  calls[2].reject(new TypeError('offline')); await caughtB;
  const retry = client.sync();
  assert.equal(calls[3].init?.method, 'POST'); assert.equal(calls[3].path, `/api/rooms/${CODE}/ready`);
  assert.deepEqual(payload(calls[3]), originalB);
  reply(calls[3], 3); await retry;
  assert.equal(client.snapshot!.version, 3); assert.equal(storage.getItem(PENDING), null);
}));

test('An old GET finishing after a successful newer move cannot regress the revision used by act', async () => mocked(async (client, calls) => {
  client.snapshot = room(4);
  const oldPoll = client.sync();
  const move = client.act({ type: 'draw', player: 0 });
  assert.equal(payload(calls[1]).expectedRevision, 4);
  assert.equal('player' in (payload(calls[1]).action as Record<string, unknown>), false);
  reply(calls[1], 5); await move;
  assert.equal(calls[0].path, `/api/rooms/${CODE}?since=4`);
  calls[0].resolve(new Response(null, { status: 204 }));
  assert.equal((await oldPoll).version, 5);
  assert.equal(client.snapshot!.view!.revision, 5);
  const nextMove = client.act({ type: 'pass', player: 0 });
  assert.equal(payload(calls[2]).expectedRevision, 5);
  reply(calls[2], 6); await nextMove;
}));

test('Transient server failures retain the exact request; definitive stale errors release it and keep the newest snapshot', async () => mocked(async (client, calls, storage) => {
  client.snapshot = room(2);
  const first = client.act({ type: 'draw', player: 0 });
  const rejected = assert.rejects(first, (error: unknown) => error instanceof RoomError && error.status === 503);
  const sent = payload(calls[0]);
  calls[0].resolve(new Response(JSON.stringify({ error: 'temporarily unavailable', code: 'DATABASE_UNAVAILABLE' }), { status: 503 }));
  await rejected; assert.ok(storage.getItem(PENDING));
  assert.equal(client.hasPendingMutation, true);
  const retry = client.sync(); assert.deepEqual(payload(calls[1]), sent);
  client.snapshot = room(5); // A newer authoritative response was already accepted by the UI.
  const stale = assert.rejects(retry, (error: unknown) => error instanceof RoomError && error.room?.version === 5);
  calls[1].resolve(new Response(JSON.stringify({ error: 'stale', code: 'STALE_REVISION', room: room(4) }), { status: 409 }));
  await stale;
  assert.equal(client.snapshot!.version, 5); assert.equal(storage.getItem(PENDING), null);
}));
