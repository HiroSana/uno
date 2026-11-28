import type { GameMode, GameState, PlayerView } from '../game/types.ts';

export type RoomStatus = 'lobby' | 'playing' | 'finished';
export interface RoomMember {
  id: string;
  name: string;
  seat: number;
  ready: boolean;
  /** A credential hash is authority-only. The raw token is returned once at enrollment. */
  tokenHash: string;
  lastSeenAt?: number;
  offline?: boolean;
}
export interface RoomRecord {
  schema: 1;
  code: string;
  mode: GameMode;
  version: number;
  status: RoomStatus;
  hostId: string;
  members: RoomMember[];
  round: number;
  /** Never reset this counter on a rematch: old requests must remain stale. */
  lastGameRevision: number;
  game: GameState | null;
  createdAt: number;
  updatedAt: number;
  lastActivityAt?: number;
  turnDeadline?: number;
  closedAt?: number;
  kickedTokens?: string[];
  notice?: { version: number; text: string };
}
export interface ActionReceipt {
  roomCode: string;
  memberId: string;
  actionId: string;
  fingerprint: string;
  appliedVersion: number;
  createdAt: number;
}
export interface PublicRoomMember {
  id: string;
  name: string;
  seat: number;
  ready: boolean;
  connected?: boolean;
}
/** The only room representation permitted over the network. */
export interface RoomSnapshot {
  code: string;
  mode: GameMode;
  status: RoomStatus;
  version: number;
  round: number;
  minPlayers: 2;
  maxPlayers: number;
  hostId: string;
  members: PublicRoomMember[];
  me: { id: string; seat: number; isHost: boolean };
  view: PlayerView | null;
  createdAt: number;
  updatedAt: number;
  serverTime?: number;
  turnDeadline?: number;
  notice?: { version: number; text: string };
}
export interface RoomStore {
  get(code: string): Promise<RoomRecord | null>;
  insert(room: RoomRecord): Promise<boolean>;
  receipt(code: string, memberId: string, actionId: string): Promise<ActionReceipt | null>;
  /** Persist the next authority state AND its receipt in one atomic transaction. */
  compareAndSwap(previousVersion: number, next: RoomRecord, receipt?: ActionReceipt): Promise<boolean>;
}
