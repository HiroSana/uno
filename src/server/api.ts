import { applyAction, createGame, engines, getPlayerView } from '../game/index.ts';
import type { Color, GameAction, GameMode } from '../game/types.ts';
import { applyGuildAction, createGuild, guildRoomView, guildSeat } from '../game/gem-guild.ts';
import type { GuildAction } from '../game/gem-guild.ts';
import { GEM_IDS, GUILD_ID } from '../data/gem-guild.ts';
import { CANCEL_CARD, FUSE_CATS, REACTION_MS } from '../data/fuse-cats.ts';
import type { Gem } from '../data/gem-guild.ts';
import type { ActionReceipt, RoomMember, RoomMode, RoomRecord, RoomSnapshot, RoomStore } from './types.ts';
import { advanceRoom, ROOM_IDLE_MS, storeGuild, TURN_MS } from './room-lifecycle.ts';

const MAX_ROOM_PLAYERS = 4;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const COLORS: Color[] = ['red', 'yellow', 'green', 'blue', 'pink', 'teal', 'orange', 'purple'];
const MAX_BODY_BYTES = 16_384;
const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff' };

class ApiError extends Error {
  status: number;
  code: string;
  room?: RoomSnapshot;
  constructor(status: number, code: string, message: string, room?: RoomSnapshot) {
    super(message); this.status = status; this.code = code; this.room = room;
  }
}
function fail(status: number, code: string, message: string, room?: RoomSnapshot): never {
  throw new ApiError(status, code, message, room);
}
function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}
function randomHex(bytes: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), n => n.toString(16).padStart(2, '0')).join('');
}
function roomCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), n => CODE_ALPHABET[n & 31]).join('');
}
async function digest(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
}
function object(value: unknown, label = 'Dữ liệu'): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(400, 'INVALID_BODY', `${label} phải là đối tượng JSON.`);
  return value as Record<string, unknown>;
}
async function bodyOf(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length') || '0') > MAX_BODY_BYTES) fail(413, 'BODY_TOO_LARGE', 'Yêu cầu quá lớn.');
  const reader = request.body?.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  if (reader) {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > MAX_BODY_BYTES) { await reader.cancel(); fail(413, 'BODY_TOO_LARGE', 'Yêu cầu quá lớn.'); }
      chunks.push(part.value);
    }
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.byteLength; }
  let parsed: unknown;
  try { parsed = JSON.parse(new TextDecoder().decode(bytes) || '{}'); }
  catch { fail(400, 'INVALID_JSON', 'Nội dung JSON không hợp lệ.'); }
  return object(parsed);
}
function playerName(value: unknown): string {
  if (typeof value !== 'string') fail(400, 'INVALID_NAME', 'Hãy nhập tên người chơi.');
  const name = value.trim().replace(/\s+/g, ' ');
  if (!name || [...name].length > 32 || /[\u0000-\u001f\u007f]/.test(name)) fail(400, 'INVALID_NAME', 'Tên cần từ 1 đến 32 ký tự, không chứa ký tự điều khiển.');
  return name;
}
function supportedMode(value: unknown): value is RoomMode {
  return value===GUILD_ID||typeof value==='string'&&Object.hasOwn(engines,value)&&!!engines[value as GameMode];
}
function validMode(value: unknown): RoomMode {
  if (!supportedMode(value)) {
    fail(422, 'MODE_UNAVAILABLE', 'Biến thể này chưa sẵn sàng cho phòng trực tuyến.');
  }
  return value;
}
function requestId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9._:-]{8,100}$/.test(value)) fail(400, 'INVALID_ACTION_ID', 'Mỗi yêu cầu cần actionId duy nhất, từ 8 đến 100 ký tự.');
  return value;
}
async function credential(request: Request): Promise<string> {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization') || '');
  if (!match) fail(401, 'AUTH_REQUIRED', 'Cần mã truy cập riêng của bạn để vào lại ghế này.');
  return digest(match[1]);
}
function memberFor(room: RoomRecord, tokenHash: string): RoomMember {
  if(room.kickedTokens?.includes(tokenHash))fail(410,'PLAYER_KICKED','Bạn đã bị mời ra khỏi phòng vì vắng mặt quá 30 giây.');
  requireOpen(room);
  const member = room.members.find(m => m.tokenHash === tokenHash);
  if (!member) fail(401, 'INVALID_TOKEN', 'Mã truy cập không thuộc phòng này. Hãy dùng thiết bị đã tham gia hoặc vào một ghế mới.');
  return member;
}
function requireOpen(room:RoomRecord):void {
  if(!supportedMode(room.mode)){
    fail(410,'ROOM_EXPIRED','Chế độ của phòng này đã được gỡ khỏi bàn chơi.');
  }
  if(room.closedAt!==undefined)fail(410,'ROOM_EXPIRED',`Phòng đã đóng vì không có hoạt động trong ${ROOM_IDLE_MS/60_000} phút.`);
}
function snapshot(room: RoomRecord, member: RoomMember, serverTime=Date.now()): RoomSnapshot {
  return {
    code: room.code, mode: room.mode, status: room.status, version: room.version, round: room.round,
    minPlayers: 2, maxPlayers: MAX_ROOM_PLAYERS, hostId: room.hostId,
    members: room.members.map(({ id, name, seat, ready, offline }) => ({ id, name, seat, ready, connected:!offline })),
    me: { id: member.id, seat: member.seat, isHost: member.id === room.hostId },
    view: room.game ? getPlayerView(room.game, member.seat) : null,
    ...(room.guild?{guild:guildRoomView(room.guild,room.lastGameRevision)}:{}),
    createdAt: room.createdAt, updatedAt: room.updatedAt,
    serverTime, turnDeadline:room.turnDeadline, notice:room.notice,
  };
}
function requireHost(room: RoomRecord, member: RoomMember): void {
  if (room.hostId !== member.id) fail(403, 'HOST_ONLY', 'Chỉ chủ phòng có thể thực hiện thao tác này.', snapshot(room, member));
}
/** Validate and construct every field; a browser can never select its actor seat. */
function gameAction(value: unknown, player: number): GameAction {
  const raw = object(value, 'Hành động');
  if ('player' in raw) fail(403, 'ACTOR_IS_SERVER_OWNED', 'Máy chủ tự xác định ghế của bạn; không gửi trường player.');
  const type = raw.type;
  if (typeof type !== 'string') fail(400, 'INVALID_ACTION', 'Hành động cần có loại hợp lệ.');
  const allowed: Record<string, string[]> = {
    play: ['cardId', 'color', 'target', 'uno', 'flex'], draw: [], 'risk-draw': [], 'second-draw': [], pass: [],
    'choose-color': ['color'], 'choose-target': ['target', 'uno'],
    challenge: [], accept: [], uno: [], catch: ['target'], 'blank-combo': ['target'], 'allow-tool': [],
  };
  if (!Object.hasOwn(allowed, type)) fail(400, 'INVALID_ACTION', 'Hành động không được hỗ trợ.');
  if (Object.keys(raw).some(key => key !== 'type' && !allowed[type].includes(key))) fail(400, 'INVALID_ACTION_FIELD', 'Hành động có trường không được hỗ trợ.');
  if ('color' in raw && (typeof raw.color !== 'string' || !COLORS.includes(raw.color as Color))) fail(400, 'INVALID_COLOR', 'Màu được chọn không hợp lệ.');
  if ('target' in raw && (!Number.isInteger(raw.target) || (raw.target as number) < 0 || (raw.target as number) > 9)) fail(400, 'INVALID_TARGET', 'Ghế mục tiêu không hợp lệ.');
  for (const key of ['uno', 'flex']) if (key in raw && typeof raw[key] !== 'boolean') fail(400, 'INVALID_ACTION_FIELD', `${key} cần là true hoặc false.`);
  if (type === 'play' && (typeof raw.cardId !== 'string' || !raw.cardId || raw.cardId.length > 80)) fail(400, 'INVALID_CARD', 'Mã lá bài không hợp lệ.');
  if (type === 'choose-color' && !raw.color) fail(400, 'INVALID_COLOR', 'Hãy chọn một màu.');
  if (['choose-target', 'catch', 'blank-combo'].includes(type) && raw.target === undefined) fail(400, 'INVALID_TARGET', 'Hãy chọn người chơi mục tiêu.');
  // raw is fully whitelisted above. Keep property order deterministic for receipt fingerprints.
  const clean: Record<string, unknown> = { type, player };
  for (const key of allowed[type]) if (raw[key] !== undefined) clean[key] = raw[key];
  return clean as unknown as GameAction;
}

function guildAction(value:unknown):GuildAction {
  const raw=object(value,'Hành động');
  if('player' in raw)fail(403,'ACTOR_IS_SERVER_OWNED','Máy chủ tự xác định ghế của bạn.');
  const fields=(...names:string[])=>{
    if(Object.keys(raw).some(key=>key!=='type'&&!names.includes(key)))fail(400,'INVALID_ACTION_FIELD','Hành động có trường không được hỗ trợ.');
  };
  const stone=(value:unknown):Gem=>{
    if(typeof value!=='string'||!GEM_IDS.includes(value as Gem))fail(400,'INVALID_GEM','Hãy chọn đá thường hợp lệ.');
    return value as Gem;
  };
  const card=():string=>{
    if(typeof raw.id!=='string'||raw.id.length<1||raw.id.length>80)fail(400,'INVALID_CARD','Mã lá bài không hợp lệ.');
    return raw.id;
  };
  switch(raw.type){
    case 'mine':
      fields('gems');
      if(!Array.isArray(raw.gems)||raw.gems.length<1||raw.gems.length>2)fail(400,'INVALID_GEM','Chọn một hoặc hai màu đá thường.');
      return {type:'mine',gems:raw.gems.map(stone)};
    case 'charge':
      fields('give');
      if(!Array.isArray(raw.give)||raw.give.length!==2)fail(400,'INVALID_GEM','Chọn hai đá để nạp năng lượng.');
      return {type:'charge',give:[stone(raw.give[0]),stone(raw.give[1])]};
    case 'trade': fields('give','take');return {type:'trade',give:stone(raw.give),take:stone(raw.take)};
    case 'reserve': fields('id','deposit');return {type:'reserve',id:card(),deposit:stone(raw.deposit)};
    case 'craft': fields('id');return {type:'craft',id:card()};
    case 'pass': fields();return {type:'pass'};
    default: fail(400,'INVALID_ACTION','Hành động không được hỗ trợ.');
  }
}

export interface ApiOptions { now?: () => number; maxCasRetries?: number }
export function createApiHandler(store: RoomStore, options: ApiOptions = {}): (request: Request) => Promise<Response> {
  const now = options.now ?? Date.now;
  const retries = options.maxCasRetries ?? 10;
  async function load(code: string, tokenHash?:string, heartbeat=false): Promise<RoomRecord> {
    for(let attempt=0;attempt<retries;attempt++){
      const room=await store.get(code);
      if(!room)fail(404,'ROOM_NOT_FOUND','Không tìm thấy phòng. Hãy kiểm tra mã gồm 6 ký tự.');
      if(tokenHash)memberFor(room,tokenHash);else requireOpen(room);
      const next=advanceRoom(room,now(),heartbeat?tokenHash:undefined);
      if(!next)return room;
      if(await store.compareAndSwap(room.version,next)){
        if(tokenHash)memberFor(next,tokenHash);else requireOpen(next);
        return next;
      }
    }
    fail(503,'ROOM_BUSY','Phòng đang cập nhật. Vui lòng thử lại.');
  }
  async function enroll(body: Record<string, unknown>, code?: string): Promise<Response> {
    const name = playerName(body.name);
    const token = randomHex(32), tokenHash = await digest(token), id = randomHex(12);
    if (!code) {
      const mode = validMode(body.mode ?? 'classic');
      for (let attempt = 0; attempt < retries; attempt++) {
        const time = now();
        const member: RoomMember = { id, name, seat: 0, ready: false, tokenHash, lastSeenAt:time };
        const room: RoomRecord = {
          schema: 1, code: roomCode(), mode, version: 1, status: 'lobby', hostId: id,
          members: [member], round: 0, lastGameRevision: -1, game: null, createdAt: time, updatedAt: time, lastActivityAt:time,
        };
        if (await store.insert(room)) return json({ token, room: snapshot(room, member, now()) }, 201);
      }
      fail(503, 'CREATE_BUSY', 'Chưa tạo được phòng. Bạn hãy thử lại.');
    }
    for (let attempt = 0; attempt < retries; attempt++) {
      const room = await load(code);
      if (room.status !== 'lobby') fail(409, 'GAME_ALREADY_STARTED', 'Ván đã bắt đầu. Chỉ người đã có ghế mới có thể kết nối lại.');
      if (room.members.length >= MAX_ROOM_PLAYERS) fail(409, 'ROOM_FULL', `Phòng đã đủ ${MAX_ROOM_PLAYERS} người chơi.`);
      const time=now();
      const member: RoomMember = { id, name, seat: room.members.length, ready: false, tokenHash, lastSeenAt:time };
      const next = structuredClone(room);
      next.members.push(member);
      if(!next.hostId)next.hostId=member.id;
      next.version++;
      next.updatedAt=next.lastActivityAt=time;
      if (await store.compareAndSwap(room.version, next)) return json({ token, room: snapshot(next, member, now()) }, 201);
    }
    fail(409, 'ROOM_BUSY', 'Phòng đang nhận thay đổi khác. Hãy thử tham gia lại.');
  }
  async function mutate(code: string, route: string, body: Record<string, unknown>, tokenHash: string): Promise<Response> {
    const actionId = requestId(body.actionId);
    for (let attempt = 0; attempt < retries; attempt++) {
      const room = await load(code,tokenHash), member = memberFor(room, tokenHash);
      let action: GameAction | undefined;
      let guildMove: GuildAction | undefined;
      let fingerprintInput: unknown;
      if (route === 'action') {
        if (!Number.isSafeInteger(body.expectedRevision) || (body.expectedRevision as number) < 0) fail(400, 'INVALID_REVISION', 'Hãy gửi expectedRevision của góc nhìn hiện tại.');
        if(room.mode===GUILD_ID)guildMove=guildAction(body.action);
        else {
          action = gameAction(body.action, member.seat);
          if (room.mode !== FUSE_CATS && (action.type === 'blank-combo' || action.type === 'allow-tool')) fail(400, 'INVALID_ACTION', 'Hành động chỉ dùng trong Mèo Châm Ngòi.');
        }
        fingerprintInput = [route, body.expectedRevision, guildMove??action];
      } else if (route === 'ready') {
        if (typeof body.ready !== 'boolean') fail(400, 'INVALID_READY', 'Trạng thái sẵn sàng cần là true hoặc false.');
        fingerprintInput = [route, body.ready];
      } else fingerprintInput = [route];
      const fingerprint = await digest(JSON.stringify(fingerprintInput));
      const prior = await store.receipt(code, member.id, actionId);
      if (prior) {
        if (prior.fingerprint !== fingerprint) fail(409, 'ACTION_ID_REUSED', 'actionId này đã dùng cho yêu cầu khác. Hãy tạo mã mới.', snapshot(room, member));
        return json({ room: snapshot(room, member, now()), duplicate: true });
      }
      const next = structuredClone(room);
      const time=now();
      const actor=next.members.find(candidate=>candidate.id===member.id)!;
      if (route === 'ready') {
        if (room.status !== 'lobby') fail(409, 'NOT_IN_LOBBY', 'Chỉ đổi sẵn sàng khi đang ở phòng chờ.', snapshot(room, member));
        actor.ready = body.ready as boolean;
      } else if (route === 'start') {
        requireHost(room, member);
        if (room.status !== 'lobby') fail(409, 'GAME_ALREADY_STARTED', 'Phòng đã bắt đầu ván.', snapshot(room, member));
        if (room.members.length < 2) fail(409, 'NEED_MORE_PLAYERS', 'Cần ít nhất 2 người thật để bắt đầu.', snapshot(room, member));
        if (!room.members.every(m => m.ready)) fail(409, 'PLAYERS_NOT_READY', 'Tất cả người chơi, kể cả chủ phòng, cần bấm sẵn sàng.', snapshot(room, member));
        next.round++; next.status = 'playing';
        const names=room.members.map(m=>m.name);
        if(room.mode===GUILD_ID)storeGuild(next,createGuild(names,randomHex(24)));
        else{
          next.game = createGame({ mode: room.mode, seed: randomHex(24), players: names, ...(room.round ? { dealer: room.round % room.members.length } : {}), custom: { sevenZero: room.mode === 'custom' } });
          next.game.revision = room.lastGameRevision + 1;
          next.lastGameRevision = next.game.revision;
        }
        next.turnDeadline=time+TURN_MS;
      } else if (route === 'action' && guildMove) {
        if(room.status!=='playing'||!room.guild)fail(409,'GAME_NOT_PLAYING','Phòng hiện không có ván đang chơi.',snapshot(room,member));
        if(body.expectedRevision!==room.lastGameRevision)fail(409,'STALE_REVISION','Bàn đã thay đổi. Hãy chọn lại thao tác.',snapshot(room,member,now()));
        if(guildSeat(room.guild)!==member.seat)fail(422,'ILLEGAL_ACTION','Chưa đến lượt bạn.',snapshot(room,member));
        const result=applyGuildAction(room.guild,guildMove,room.guild.turn);
        if(result.error)fail(422,'ILLEGAL_ACTION',result.error,snapshot(room,member));
        storeGuild(next,result.state);
        if(next.status==='playing')next.turnDeadline=time+TURN_MS;
      } else if (route === 'action') {
        if (room.status !== 'playing' || !room.game) fail(409, 'GAME_NOT_PLAYING', 'Phòng hiện không có ván đang chơi.', snapshot(room, member));
        const move = action!;
        const effect = room.game.kitchen?.effect;
        const expected = body.expectedRevision as number;
        // A response stays attached to the same effect while other seats pass.
        const sameReaction = effect && expected >= effect.openedAt && expected < room.game.revision &&
          (move.type === 'allow-tool' || (move.type === 'play' && room.game.players[member.seat].hand.some(card => card.id === move.cardId && card.face.kind === CANCEL_CARD.kind)));
        if (expected !== room.game.revision && !sameReaction) fail(409, 'STALE_REVISION', 'Bàn đã thay đổi. Đã cập nhật góc nhìn; hãy chọn lại thao tác.', snapshot(room, member, now()));
        const result = applyAction(room.game, move);
        if (result.error) fail(422, 'ILLEGAL_ACTION', result.error, snapshot(room, member));
        next.game = result.state;
        next.lastGameRevision = result.state.revision;
        if (['round-over', 'stalled'].includes(result.state.phase)){
          next.status = 'finished';
          delete next.turnDeadline;
        }else if(result.state.kitchen?.effect){
          if(!room.game.kitchen?.effect)next.turnDeadline=time+REACTION_MS;
        }else if(room.game.kitchen?.effect||result.state.current!==room.game.current||(member.seat===room.game.current&&action!.type!=='uno'&&action!.type!=='catch')){
          next.turnDeadline=time+TURN_MS;
        }
      } else if (route === 'rematch') {
        requireHost(room, member);
        if (room.status !== 'finished') fail(409, 'ROUND_NOT_FINISHED', 'Chờ ván hiện tại kết thúc trước khi mở ván mới.', snapshot(room, member));
        next.status = 'lobby'; next.game = null;
        if(next.guild)next.guild=null;
        next.members.forEach((m,seat) => { m.ready = false; m.seat=seat; });
      } else fail(404, 'ENDPOINT_NOT_FOUND', 'Không có thao tác này.');
      actor.lastSeenAt=time; actor.offline=false;
      next.version++; next.updatedAt=next.lastActivityAt=time;
      const receipt: ActionReceipt = { roomCode: code, memberId: member.id, actionId, fingerprint, appliedVersion: next.version, createdAt: next.updatedAt };
      if (await store.compareAndSwap(room.version, next, receipt)) return json({ room: snapshot(next, actor, now()) });
      // The winning mutation may have altered readiness, phase, actor, or revision. Reload all of it.
    }
    const latest = await load(code,tokenHash);
    fail(409, 'ROOM_BUSY', 'Có nhiều thao tác cùng lúc. Đã cập nhật bàn; hãy thử lại.', snapshot(latest, memberFor(latest, tokenHash)));
  }
  return async function handle(request: Request): Promise<Response> {
    try {
      const url = new URL(request.url);
      const path = url.pathname.replace(/\/+$/, '');
      if (request.method === 'GET' && path === '/api/rooms/modes') {
        return json({ modes: [...Object.keys(engines),GUILD_ID].filter(supportedMode).map(mode => ({ mode, minPlayers: 2, maxPlayers: MAX_ROOM_PLAYERS })) });
      }
      if (request.method === 'POST') {
        const origin = request.headers.get('origin');
        if (origin && origin !== url.origin) fail(403, 'CROSS_ORIGIN', 'Yêu cầu cần xuất phát từ trang trò chơi này.');
      }
      if (path === '/api/rooms' && request.method === 'POST') return await enroll(await bodyOf(request));
      const match = /^\/api\/rooms\/([A-Za-z2-9]{6})(?:\/(join|reconnect|ready|start|action|rematch))?$/.exec(path);
      if (!match) fail(404, 'ENDPOINT_NOT_FOUND', 'Không tìm thấy đường dẫn phòng.');
      const code = match[1].toUpperCase(), route = match[2] ?? '';
      if (route === 'join' && request.method === 'POST') return await enroll(await bodyOf(request), code);
      const tokenHash = await credential(request);
      if ((!route && request.method === 'GET') || (route === 'reconnect' && request.method === 'POST')) {
        const room = await load(code,tokenHash,true);
        const member = memberFor(room, tokenHash);
        if (request.method === 'GET' && url.searchParams.get('since') === String(room.version)) {
          return new Response(null, { status: 204, headers: JSON_HEADERS });
        }
        return json({ room: snapshot(room, member, now()) });
      }
      if (['ready', 'start', 'action', 'rematch'].includes(route) && request.method === 'POST') return await mutate(code, route, await bodyOf(request), tokenHash);
      fail(405, 'METHOD_NOT_ALLOWED', 'Phương thức HTTP không phù hợp với thao tác này.');
    } catch (error) {
      if (error instanceof ApiError) return json({ error: error.message, code: error.code, ...(error.room ? { room: error.room } : {}) }, error.status);
      return json({ error: 'Máy chủ chưa xử lý được yêu cầu. Trạng thái đã lưu vẫn được giữ; hãy thử kết nối lại.', code: 'SERVER_ERROR' }, 500);
    }
  };
}
