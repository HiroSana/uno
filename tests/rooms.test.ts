import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiHandler } from '../src/server/api.ts';
import { SqliteRoomStore } from '../src/server/sqlite-store.ts';
import { D1RoomStore } from '../src/server/d1-store.ts';
import type { D1Database, D1Result, D1Statement } from '../src/server/d1-store.ts';
import type { ActionReceipt, RoomRecord, RoomSnapshot, RoomStore } from '../src/server/types.ts';
import type { CardFace, GameAction, GameState, PlayerView } from '../src/game/types.ts';
import { chooseBotAction } from '../src/game/bot.ts';
import { FUSE_CATS, REACTION_MS } from '../src/data/fuse-cats.ts';
import { GUILD_CARDS, GUILD_ID, GUILD_TIERS } from '../src/data/gem-guild.ts';
import { guildSeat } from '../src/game/gem-guild.ts';
import { createWorker } from '../src/server/worker.ts';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

interface Reply { token?: string; room?: RoomSnapshot; duplicate?: boolean; error?: string; code?: string; modes?: {mode: string; maxPlayers: number}[] }
let nextId = 0;
const actionId = () => `test-action-${++nextId}`;
function client(handler: (request: Request) => Promise<Response>) {
  return async (path: string, method = 'GET', data?: unknown, token?: string) => {
    const response = await handler(new Request(`https://boardgems.test/api/rooms${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    }));
    return { status: response.status, data: await response.json() as Reply, headers: response.headers };
  };
}
async function setup(mode = 'classic', count = 2, override?: RoomStore, now?:()=>number) {
  const sqlite = new SqliteRoomStore(); sqlite.migrate();
  const store = override ?? sqlite;
  const call = client(createApiHandler(store,{now}));
  const host = await call('', 'POST', { mode, name: 'An' });
  assert.equal(host.status, 201, JSON.stringify(host.data));
  const code = host.data.room!.code;
  const tokens = [host.data.token!];
  for (let i = 1; i < count; i++) {
    const joined = await call(`/${code}/join`, 'POST', { name: `Người ${i + 1}` });
    assert.equal(joined.status, 201); tokens.push(joined.data.token!);
  }
  return { sqlite, store, call, code, tokens };
}
type Setup = Awaited<ReturnType<typeof setup>>;
async function pollAll(s: Setup) {
  for (const token of s.tokens) assert.equal((await s.call(`/${s.code}`, 'GET', undefined, token)).status, 200);
}
async function start(s: Setup) {
  for (const token of s.tokens) assert.equal((await s.call(`/${s.code}/ready`, 'POST', { ready: true, actionId: actionId() }, token)).status, 200);
  const result = await s.call(`/${s.code}/start`, 'POST', { actionId: actionId() }, s.tokens[0]);
  assert.equal(result.status, 200, JSON.stringify(result.data));
  return result.data.room!;
}
function withoutPlayer(action: GameAction): Omit<GameAction, 'player'> {
  const { player: _player, ...rest } = action;
  return rest;
}
function minimalAction(view: PlayerView | GameState): Record<string, unknown> {
  if (view.phase === 'choose-color') return { type: 'choose-color', color: 'red' };
  if (view.phase === 'challenge') return { type: 'accept' };
  return { type: view.phase === 'drawn' ? 'pass' : 'draw' };
}
function assertPrivate(room: RoomSnapshot, tokens: string[]) {
  const text = JSON.stringify(room);
  for (const key of ['token', 'tokenHash', 'seed', 'rng', 'deck', 'discard', 'removed', 'privateReveal']) assert.equal(text.includes(`"${key}":`), false, `leaked ${key}`);
  for (const token of tokens) assert.equal(text.includes(token), false);
  for (const member of room.members) assert.deepEqual(Object.keys(member).sort(), ['connected', 'id', 'name', 'ready', 'seat']);
  for (const player of room.view?.players ?? []) assert.equal('hand' in player, false);
  if (room.view?.pending) for (const key of ['guilty', 'reveal']) assert.equal(key in room.view.pending, false);
}

test('Guild rooms synchronize four seats, reject foreign moves and apply a retry only once',async()=>{
  const s=await setup(GUILD_ID,4);
  const path=`/${s.code}`;
  try{
    assert.equal((await s.call(`${path}/join`,'POST',{name:'Khách thứ năm'})).data.code,'ROOM_FULL');
    const started=await start(s);
    assert.equal(started.mode,GUILD_ID);
    assert.equal(started.view,null);
    assert.ok(started.guild);
    assert.equal('decks' in started.guild,false);
    assert.deepEqual(started.guild.deckCounts,[31,17,18]);
    assertPrivate(started,s.tokens);
    const mine={type:'mine',gems:['ruby','jade','quartz']};
    const body={actionId:actionId(),expectedRevision:started.guild.revision,action:mine};
    assert.equal((await s.call(`${path}/action`,'POST',body,s.tokens[1])).data.code,'ILLEGAL_ACTION');
    assert.equal((await s.call(`${path}/action`,'POST',{...body,action:{...mine,player:0}},s.tokens[0])).data.code,'ACTOR_IS_SERVER_OWNED');
    assert.equal((await s.call(`${path}/action`,'POST',{...body,action:{type:'mine',gems:['opal']}},s.tokens[0])).data.code,'INVALID_GEM');
    assert.equal((await s.call(`${path}/action`,'POST',{...body,action:{type:'charge',give:['ruby','jade']}},s.tokens[0])).data.code,'INVALID_ACTION');
    const submitMine=()=>s.call(`${path}/action`,'POST',body,s.tokens[0]);
    const duplicate=await Promise.all([submitMine(),submitMine()]);
    assert.ok(duplicate.every(reply=>reply.status===200));
    assert.equal(duplicate.filter(reply=>reply.data.duplicate).length,1);
    const observed=(await s.call(path,'GET',undefined,s.tokens[3])).data.room!;
    assert.equal(observed.guild!.turn,1);
    assert.equal(observed.guild!.players[0].gems.ruby,1);
    assert.equal(observed.guild!.stock.ruby,started.guild.stock.ruby-1);
    assert.equal((await s.call(`${path}/action`,'POST',{...body,actionId:actionId()},s.tokens[0])).data.code,'STALE_REVISION');
    let cursor=observed.guild!;
    const nextMoves=[{type:'mine',gems:['sapphire','sapphire']},{type:'mine',gems:['energy']},{type:'pass'}];
    for(const [i,action] of nextMoves.entries()){
      const response=await s.call(`${path}/action`,'POST',{actionId:actionId(),expectedRevision:cursor.revision,action},s.tokens[i+1]);
      assert.equal(response.status,200);cursor=response.data.room!.guild!;
    }
    assert.equal(cursor.players[1].gems.sapphire,2);
    assert.equal(cursor.players[2].gems.energy,1);
    const card=cursor.market[0][0];
    const hold=await s.call(`${path}/action`,'POST',{actionId:actionId(),expectedRevision:cursor.revision,action:{type:'reserve',id:card,deposit:'jade'}},s.tokens[0]);
    assert.equal(hold.status,200);
    assert.equal(hold.data.room!.guild!.players[0].held?.id,card);
    assert.equal(hold.data.room!.guild!.market[0].includes(card),false);
    const rejoined=await s.call(`${path}/reconnect`,'POST',{},s.tokens[0]);
    assert.deepEqual(rejoined.data.room!.guild,hold.data.room!.guild);
  }finally{s.sqlite.close();}
});

test('Guild timeout skips a turn, and absence restores a departed seat’s stones to the bank',async()=>{
  let time=100_000;
  const s=await setup(GUILD_ID,3,undefined,()=>time);
  const path=`/${s.code}`;
  const poll=(seat:number)=>s.call(path,'GET',undefined,s.tokens[seat]);
  try{
    const started=await start(s);
    const mine=async(seat:number,revision:number,gems:string[])=>s.call(`${path}/action`,'POST',{actionId:actionId(),expectedRevision:revision,action:{type:'mine',gems}},s.tokens[seat]);
    const first=await mine(0,started.guild!.revision,['ruby','ruby']);
    const second=await mine(1,first.data.room!.guild!.revision,['sapphire','amber','quartz']);
    assert.equal(second.status,200);
    time+=20_000;
    await pollAll(s);
    time+=20_000;
    const timeout=await poll(0);await poll(2);
    assert.equal(guildSeat(timeout.data.room!.guild!),0);
    assert.match(timeout.data.room!.guild!.last!.text,/hết giờ/);
    assert.equal(timeout.data.room!.guild!.stock.sapphire,started.guild!.stock.sapphire-1);
    time+=10_000;
    const departed=await poll(1);
    assert.equal(departed.data.code,'PLAYER_KICKED');
    const remaining=(await poll(2)).data.room!;
    assert.equal(remaining.status,'playing');
    assert.equal(remaining.guild!.players[1].forfeited,true);
    assert.equal(remaining.guild!.stock.sapphire,started.guild!.stock.sapphire);
    assert.notEqual(guildSeat(remaining.guild!),1);
  }finally{s.sqlite.close();}
});

test('An existing four-color room receives quartz and the expanded decks once without losing player progress',async()=>{
  const s=await setup(GUILD_ID);
  try{
    await start(s);
    const room=(await s.store.get(s.code))!;
    const guild=room.guild!;
    guild.players[0].points=13;
    guild.players[0].gems.ruby=2;
    guild.players[0].discount.jade=1;
    guild.finishAt=2;
    const originalTiers=GUILD_TIERS.map(({id})=>GUILD_CARDS.filter(card=>card.tier===id&&card.gem!=='quartz'&&Number(card.id.split('-')[1])<9).map(card=>card.id));
    guild.market=GUILD_TIERS.map(({id,slots})=>originalTiers[id].splice(0,slots));
    guild.decks=originalTiers;
    const legacy=JSON.parse(JSON.stringify(room,(key,value)=>key==='quartz'?undefined:value)) as RoomRecord;
    assert.equal(await s.store.compareAndSwap(room.version,{...legacy,version:room.version+1}),true);
    const read=()=>s.call(`/${s.code}`,'GET',undefined,s.tokens[0]);
    const upgraded=(await read()).data.room!.guild!;
    assert.equal(upgraded.stock.quartz,7);
    assert.equal(upgraded.stock.ruby,5);
    assert.equal(upgraded.players[0].gems.ruby,2);
    assert.equal(upgraded.players[0].discount.jade,1);
    assert.equal(upgraded.players[0].points,13);
    assert.equal(upgraded.finishAt,null);
    assert.deepEqual(upgraded.market,legacy.guild!.market);
    assert.deepEqual(upgraded.deckCounts,[31,17,18]);
    assert.equal((await read()).data.room!.guild!.revision,upgraded.revision);
  }finally{s.sqlite.close();}
});

test('Guild match completes and rematches with a fresh market and a later revision',async()=>{
  const s=await setup(GUILD_ID,2);
  const path=`/${s.code}`;
  try{
    let room=await start(s);
    for(let i=0;i<2;i++){
      const reply=await s.call(`${path}/action`,'POST',{actionId:actionId(),expectedRevision:room.guild!.revision,action:{type:'pass'}},s.tokens[i]);
      assert.equal(reply.status,200);room=reply.data.room!;
    }
    assert.equal(room.status,'finished');
    assert.deepEqual(room.guild!.winners,[0,1]);
    assert.equal(room.turnDeadline,undefined);
    const revision=room.guild!.revision;
    const rematch=await s.call(`${path}/rematch`,'POST',{actionId:actionId()},s.tokens[0]);
    assert.equal(rematch.data.room!.status,'lobby');
    assert.equal(rematch.data.room!.guild,undefined);
    room=await start(s);
    assert.equal(room.round,2);
    assert.ok(room.guild!.revision>revision);
    assert.equal(room.guild!.turn,0);
    const stale=await s.call(`${path}/action`,'POST',{actionId:actionId(),expectedRevision:revision,action:{type:'mine',gems:['energy']}},s.tokens[0]);
    assert.equal(stale.data.code,'STALE_REVISION');
  }finally{s.sqlite.close();}
});

test('Server advances an expired turn exactly once even when players poll concurrently', async () => {
  let time=100_000;
  const s=await setup('classic',3,undefined,()=>time);
  try{
    const started=await start(s);
    assert.equal(started.turnDeadline,time+40_000);
    const actor=started.view!.current;
    time+=20_000;
    await pollAll(s);
    time+=19_999;
    const before=(await s.call(`/${s.code}`,'GET',undefined,s.tokens[actor])).data.room!;
    assert.equal(before.view!.current,actor);
    assert.equal(before.view!.revision,started.view!.revision);
    time++;
    const replies=await Promise.all(s.tokens.map(token=>s.call(`/${s.code}`,'GET',undefined,token)));
    for(const {data,status} of replies){
      assert.equal(status,200);
      assert.notEqual(data.room!.view!.current,actor);
      const timeouts=data.room!.view!.logs.filter(entry=>entry.kind==='timeout');
      assert.equal(timeouts.length,1);
      assert.match(timeouts[0].text,/40 giây/);
      assert.equal(data.room!.turnDeadline,time+40_000);
    }
    const late=await s.call(`/${s.code}/action`,'POST',{actionId:actionId(),expectedRevision:started.view!.revision,action:{type:'draw'}},s.tokens[actor]);
    assert.equal(late.data.code,'STALE_REVISION');
  }finally{s.sqlite.close();}
});

test('Mèo Châm Ngòi starts in a four-seat room, syncs heat and resolves hidden draws at timeout', async () => {
  let time=100_000;
  const s=await setup(FUSE_CATS,4,undefined,()=>time);
  try{
    const started=await start(s);
    assert.deepEqual(started.view!.kitchen!.heat,[0,0,0,0]);
    assert.equal(started.view!.players.length,4);
    assert.ok(started.view!.players.every(player=>player.count===5));
    const actor=started.view!.current;
    const original=(await s.call(`/${s.code}`,'GET',undefined,s.tokens[actor])).data.room!.view!;
    const action={type:'draw'};
    const sent=await s.call(`/${s.code}/action`,'POST',{actionId:actionId(),expectedRevision:original.revision,action},s.tokens[actor]);
    assert.equal(sent.status,200);
    const after=sent.data.room!.view!;
    assert.equal(after.deckCount,original.deckCount-1);
    const next=after.current;
    const privateView=(await s.call(`/${s.code}`,'GET',undefined,s.tokens[next])).data.room!;
    assertPrivate(privateView,s.tokens);
    assert.deepEqual(privateView.view!.kitchen!.heat,after.kitchen!.heat);
    assert.deepEqual(privateView.view!.kitchen!.lives,after.kitchen!.lives);
    assert.equal(privateView.view!.hand.length,5);
    time+=20_000;
    await pollAll(s);
    time+=20_000;
    const expired=(await s.call(`/${s.code}`,'GET',undefined,s.tokens[next])).data.room!;
    assert.equal(expired.view!.deckCount,after.deckCount-1);
    assert.notEqual(expired.view!.current,next);
    assert.ok(expired.view!.logs.some(log=>log.kind==='timeout'));
  }finally{s.sqlite.close();}
});

test('Only the active radar player receives two faces and can draw the second card', async () => {
  const s=await setup(FUSE_CATS,2);
  try{
    await start(s);
    const room=(await s.store.get(s.code))!;
    const game=room.game!;
    const actor=game.current, other=1-actor;
    const hand=game.players[actor].hand;
    let radar=hand.find(card=>card.face.kind==='radar');
    if(!radar){
      const index=game.deck.findIndex(card=>card.face.kind==='radar');
      assert.ok(index>=0);
      radar=game.deck.splice(index,1)[0];
      game.deck.unshift(hand.pop()!);
      hand.push(radar);
    }
    assert.equal(await s.store.compareAndSwap(room.version,{...room,version:room.version+1}),true);
    const send=(seat:number,revision:number,action:Record<string,unknown>)=>s.call(`/${s.code}/action`,'POST',{actionId:actionId(),expectedRevision:revision,action},s.tokens[seat]);
    assert.equal((await send(actor,game.revision,{type:'second-draw'})).status,422);
    const scan=await send(actor,game.revision,{type:'play',cardId:radar.id});
    assert.equal(scan.status,200);
    assert.equal(scan.data.room!.view!.kitchen!.choices,undefined);
    const allowed=await send(other,scan.data.room!.view!.revision,{type:'allow-tool'});
    assert.equal(allowed.status,200);
    const scanned=(await s.call(`/${s.code}`,'GET',undefined,s.tokens[actor])).data.room!.view!;
    assert.equal(scanned.kitchen!.choices?.length,2);
    const observer=(await s.call(`/${s.code}`,'GET',undefined,s.tokens[other])).data.room!;
    assert.equal(observer.view!.kitchen!.choices,undefined);
    assert.equal((await send(other,scanned.revision,{type:'second-draw'})).status,422);
    const result=await send(actor,scanned.revision,{type:'second-draw'});
    assert.equal(result.status,200);
    assert.equal(result.data.room!.view!.deckCount,scanned.deckCount-1);
    assert.equal(result.data.room!.view!.current,other);
  }finally{s.sqlite.close();}
});

test('A room holds tool effects until a legal counter or the reaction deadline',async()=>{
  for(const cancelled of [true,false]){
    let time=100_000;
    const s=await setup(FUSE_CATS,3,undefined,()=>time);
    try{
      await start(s);
      const room=(await s.store.get(s.code))!;
      const game=room.game!;
      const actor=game.current, responder=(actor+1)%3, other=(actor+2)%3;
      const equip=(seat:number,kind:string)=>{
        const hand=game.players[seat].hand;
        const found=hand.find(card=>card.face.kind===kind);
        if(found)return found.id;
        const index=game.deck.findIndex(card=>card.face.kind===kind);
        assert.ok(index>=0);
        const [card]=game.deck.splice(index,1);
        game.deck.unshift(hand.pop()!);
        hand.push(card);
        return card.id;
      };
      const shuffle=equip(actor,'shuffle-draw'), counter=equip(responder,'cancel-tool');
      const originalOrder=game.deck.map(card=>card.id);
      assert.equal(await s.store.compareAndSwap(room.version,{...room,version:room.version+1}),true);
      const path=`/${s.code}`;
      const send=(seat:number,revision:number,action:Record<string,unknown>)=>s.call(`${path}/action`,'POST',{actionId:actionId(),expectedRevision:revision,action},s.tokens[seat]);
      const poll=(seat:number)=>s.call(path,'GET',undefined,s.tokens[seat]);
      const queued=await send(actor,game.revision,{type:'play',cardId:shuffle});
      assert.equal(queued.status,200);
      const deadline=time+REACTION_MS;
      assert.equal(queued.data.room!.turnDeadline,deadline);
      const privateView=(await poll(responder)).data.room!;
      assert.ok(privateView.view!.playableIds.includes(counter));
      assert.ok(!JSON.stringify((await poll(other)).data.room).includes(counter));
      assert.equal((await send(actor,privateView.view!.revision,{type:'draw'})).status,422);
      time=deadline-1;
      const allowed=await send(other,privateView.view!.revision,{type:'allow-tool'});
      assert.equal(allowed.status,200);
      assert.equal(allowed.data.room!.turnDeadline,deadline);
      const pending=allowed.data.room!.view!;
      assert.equal(pending.kitchen!.effect!.kind,'shuffle-draw');
      assert.deepEqual((await s.store.get(s.code))!.game!.deck.map(card=>card.id),originalOrder);
      if(cancelled){
        const countered=await send(responder,privateView.view!.revision,{type:'play',cardId:counter});
        assert.equal(countered.status,200);
        assert.equal(countered.data.room!.view!.kitchen!.effect,undefined);
        assert.equal(countered.data.room!.view!.logs.at(-1)?.kind,'kitchen-cancel');
        assert.deepEqual((await s.store.get(s.code))!.game!.deck.map(card=>card.id),originalOrder);
      }else{
        time=deadline;
        const late=await send(responder,pending.revision,{type:'play',cardId:counter});
        assert.equal(late.data.code,'STALE_REVISION');
        assert.ok(late.data.room!.view!.hand.some(card=>card.id===counter));
        assert.equal(late.data.room!.view!.kitchen!.effect,undefined);
        assert.equal(late.data.room!.view!.current,actor);
        assert.equal(late.data.room!.turnDeadline,deadline+40_000);
        assert.notDeepEqual((await s.store.get(s.code))!.game!.deck.map(card=>card.id),originalOrder);
      }
    }finally{s.sqlite.close();}
  }
});

for(const mode of ['classic','no-mercy'])test(`${mode}: a timed-out penalty target receives the stack before the turn moves`, async () => {
  let time=100_000;
  const s=await setup(mode,3,undefined,()=>time);
  try{
    const started=await start(s);
    const room=(await s.store.get(s.code))!;
    const actor=room.game!.current;
    const before=room.game!.players[actor].hand.length;
    room.game!.phase='turn';
    room.game!.pending={kind:'stack',player:actor,offender:(actor+2)%3,amount:8,lastAmount:4};
    assert.equal(await s.store.compareAndSwap(room.version,{...room,version:room.version+1}),true);
    time+=20_000;
    await pollAll(s);
    time+=20_000;
    const timeout=(await s.call(`/${s.code}`,'GET',undefined,s.tokens[actor])).data.room!;
    assert.notEqual(timeout.view!.current,actor);
    assert.equal(timeout.view!.hand.length,before+8);
    assert.equal(timeout.view!.pending,null);
    assert.ok(timeout.view!.revision>started.view!.revision);
  }finally{s.sqlite.close();}
});

test('Connection marks a missing seat offline, then kicks it and remembers its token', async () => {
  let time=100_000;
  const s=await setup('classic',3,undefined,()=>time);
  const poll=(seat:number)=>s.call(`/${s.code}`,'GET',undefined,s.tokens[seat]);
  try{
    const started=await start(s);
    time+=12_000;
    const away=(await poll(0)).data.room!;
    assert.equal(away.members[1].connected,false);
    assert.equal((await poll(1)).data.room!.members[1].connected,true);
    await poll(2);
    for(const offset of [120_000,129_999,130_000,141_999]){
      time=offset;
      assert.equal((await poll(0)).status,200);
      assert.equal((await poll(2)).status,200);
    }
    time=142_000;
    const kicked=(await poll(0)).data.room!;
    assert.deepEqual(kicked.members.map(member=>member.seat),[0,2]);
    assert.equal(kicked.status,'playing');
    assert.notEqual(kicked.view!.current,1);
    assert.equal(kicked.view!.players[1].eliminated,true);
    assert.match(kicked.notice!.text,/Người 2/);
    assert.ok(kicked.view!.revision>started.view!.revision);
    assert.equal((await poll(1)).data.code,'PLAYER_KICKED');
    const reconnect=await s.call(`/${s.code}/reconnect`,'POST',{},s.tokens[1]);
    assert.equal(reconnect.status,410);
    assert.equal(reconnect.data.code,'PLAYER_KICKED');
    assertPrivate(kicked,s.tokens);
  }finally{s.sqlite.close();}
});

test('Host transfers on a lobby kick and polling alone never extends the five-minute deadline', async () => {
  let time=100_000;
  const s=await setup('classic',2,undefined,()=>time);
  const poll=(seat:number)=>s.call(`/${s.code}`,'GET',undefined,s.tokens[seat]);
  try{
    for(let offset=6;offset<300;offset+=6){
      time=100_000+offset*1000;
      const response=await poll(1);
      assert.equal(response.status,200);
      if(offset>=30){
        assert.equal(response.data.room!.me.isHost,true);
        assert.equal(response.data.room!.me.seat,0);
      }
    }
    time=399_999;
    assert.equal((await poll(1)).status,200);
    time=400_000;
    assert.equal((await poll(1)).data.code,'ROOM_EXPIRED');
    assert.equal((await poll(0)).data.code,'PLAYER_KICKED');
    const join=await s.call(`/${s.code}/join`,'POST',{name:'Người mới'});
    assert.equal(join.status,410);
    assert.equal(join.data.code,'ROOM_EXPIRED');
    assert.equal((await s.store.get(s.code))!.closedAt,time);
  }finally{s.sqlite.close();}
});

test('Joining and legal moves renew the five-minute clock, and inactivity closes a playing room for all seats', async () => {
  let time=100_000;
  const s=await setup(GUILD_ID,1,undefined,()=>time);
  const path=`/${s.code}`;
  const poll=(token:string)=>s.call(path,'GET',undefined,token);
  try{
    for(let offset=20;offset<=280;offset+=20){
      time=100_000+offset*1000;
      assert.equal((await poll(s.tokens[0])).status,200);
    }
    time=390_000;
    const guest=await s.call(`${path}/join`,'POST',{name:'Bạn đến sau'});
    assert.equal(guest.status,201);
    s.tokens.push(guest.data.token!);
    time=400_000;
    assert.equal((await poll(s.tokens[0])).status,200);
    const started=await start(s);
    time=420_000;
    const move=await s.call(`${path}/action`,'POST',{
      actionId:actionId(),expectedRevision:started.guild!.revision,action:{type:'mine',gems:['ruby','ruby']},
    },s.tokens[0]);
    assert.equal(move.status,200);
    assert.equal(move.data.room!.turnDeadline,time+40_000);
    await pollAll(s);
    for(let offset=20;offset<300;offset+=20){
      time=420_000+offset*1000;
      await pollAll(s);
    }
    time=719_999;
    assert.equal((await poll(s.tokens[0])).data.room!.status,'playing');
    time=720_000;
    for(const token of s.tokens){
      const expired=await poll(token);
      assert.equal(expired.status,410);
      assert.equal(expired.data.code,'ROOM_EXPIRED');
      assert.match(expired.data.error!,/5 phút/);
    }
    assert.equal((await s.store.get(s.code))!.closedAt,time);
  }finally{s.sqlite.close();}
});

test('Rooms create independent credentials, enforce authorization and expose only own snapshots', async () => {
  const s = await setup();
  try {
    assert.match(s.code, /^[A-HJ-NP-Z2-9]{6}$/);
    assert.notEqual(s.tokens[0], s.tokens[1]);
    const record = (await s.store.get(s.code))!;
    assert.equal(record.members.length, 2);
    assert.ok(record.members.every(m => /^[a-f0-9]{64}$/.test(m.tokenHash)));
    for (const token of s.tokens) assert.equal(JSON.stringify(record).includes(token), false);
    assert.equal((await s.call(`/${s.code}`)).status, 401);
    assert.equal((await s.call(`/${s.code}`, 'GET', undefined, 'a'.repeat(64))).status, 401);
    for (let seat = 0; seat < s.tokens.length; seat++) {
      const response = await s.call(`/${s.code}`, 'GET', undefined, s.tokens[seat]);
      assert.equal(response.status, 200); assert.equal(response.data.token, undefined);
      assert.equal(response.data.room!.me.seat, seat); assertPrivate(response.data.room!, s.tokens);
      assert.match(response.headers.get('cache-control')!, /no-store/);
    }
    const handler = createApiHandler(s.store);
    const currentUrl = `https://boardgems.test/api/rooms/${s.code}?since=${record.version}`;
    const current = await handler(new Request(currentUrl, {
      headers: { Authorization: `Bearer ${s.tokens[0]}` },
    }));
    assert.equal(current.status, 204);
    assert.equal(await current.text(), '');
    assert.equal((await handler(new Request(currentUrl))).status, 401);
    assert.equal((await s.call(`/${s.code}?since=${record.version - 1}`, 'GET', undefined, s.tokens[0])).status, 200);
    const connected = await s.call(`/${s.code}/reconnect`, 'POST', {}, s.tokens[1]);
    assert.equal(connected.data.room!.me.id, record.members[1].id);
    assert.equal(connected.data.token, undefined);
  } finally { s.sqlite.close(); }
});

test('SQLite restart retains the same token seat, authority state and dedupe receipts', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'boardgems-room-test-'));
  const filename = join(directory, 'rooms.sqlite');
  let store = new SqliteRoomStore(filename); store.migrate();
  try {
    let call = client(createApiHandler(store));
    const created = await call('', 'POST', { name: 'Bền', mode: 'classic' });
    const code = created.data.room!.code, token = created.data.token!, id = created.data.room!.me.id;
    const ready = { ready: true, actionId: actionId() };
    assert.equal((await call(`/${code}/ready`, 'POST', ready, token)).status, 200);
    const before = await store.get(code);
    store.close(); store = new SqliteRoomStore(filename); store.migrate();
    call = client(createApiHandler(store));
    const connected = await call(`/${code}/reconnect`, 'POST', {}, token);
    assert.equal(connected.status, 200); assert.equal(connected.data.room!.me.id, id); assert.equal(connected.data.room!.members[0].ready, true);
    assert.equal((await call(`/${code}/ready`, 'POST', ready, token)).data.duplicate, true);
    assert.deepEqual(await store.get(code), before);
  } finally { store.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('Lobby requires >=2 humans, all ready, host authority, mode limits and no mid-game enrollment', async () => {
  const s = await setup('classic', 1);
  try {
    let response = await s.call(`/${s.code}/start`, 'POST', { actionId: actionId() }, s.tokens[0]);
    assert.equal(response.data.code, 'NEED_MORE_PLAYERS');
    const join = await s.call(`/${s.code}/join`, 'POST', { name: 'Bình' }); s.tokens.push(join.data.token!);
    response = await s.call(`/${s.code}/start`, 'POST', { actionId: actionId() }, s.tokens[1]);
    assert.equal(response.status, 403);
    response = await s.call(`/${s.code}/start`, 'POST', { actionId: actionId() }, s.tokens[0]);
    assert.equal(response.data.code, 'PLAYERS_NOT_READY');
    const room = await start(s);
    assert.equal(room.status, 'playing'); assert.equal(room.view!.players.length, 2);
    assert.deepEqual(room.view!.players.map(p => p.name), ['An', 'Bình']);
    assert.equal((await s.call(`/${s.code}/join`, 'POST', { name: 'Muộn' })).data.code, 'GAME_ALREADY_STARTED');
    assert.equal((await s.call(`/${s.code}/rematch`, 'POST', { actionId: actionId() }, s.tokens[0])).data.code, 'ROUND_NOT_FINISHED');
    const modes = await s.call('/modes');
    assert.ok(modes.data.modes?.length);
    for (const mode of modes.data.modes) assert.equal(mode.maxPlayers, 4);
    const unavailable = await s.call('', 'POST', { name: 'A', mode: 'invented-mode' }); assert.equal(unavailable.status, 422);
    const full = await setup('classic', 4);
    try {
      const rejected = await full.call(`/${full.code}/join`, 'POST', { name: 'Người 5' });
      assert.equal(rejected.status, 409);
      assert.equal(rejected.data.code, 'ROOM_FULL');
      const started = await start(full);
      assert.equal(started.maxPlayers, 4);
      assert.equal(started.view!.players.length, 4);
    }
    finally { full.sqlite.close(); }
  } finally { s.sqlite.close(); }
});

test('Actor derives from token; illegal/out-of-turn requests never mutate; duplicate and late actions are guarded', async () => {
  const s = await setup();
  try {
    const room = await start(s), turn = room.view!.current, other = (turn + 1) % 2;
    const before = (await s.store.get(s.code))!;
    const illegal = await s.call(`/${s.code}/action`, 'POST', { actionId: actionId(), expectedRevision: room.view!.revision, action: { type: 'draw' } }, s.tokens[other]);
    assert.equal(illegal.status, 422);
    const spoof = await s.call(`/${s.code}/action`, 'POST', { actionId: actionId(), expectedRevision: room.view!.revision, action: { type: 'draw', player: turn } }, s.tokens[other]);
    assert.equal(spoof.status, 403);
    assert.deepEqual(await s.store.get(s.code), before);
    const id = actionId(), request = { actionId: id, expectedRevision: room.view!.revision, action: minimalAction(room.view!) };
    const success = await s.call(`/${s.code}/action`, 'POST', request, s.tokens[turn]);
    assert.equal(success.status, 200); assert.equal(success.data.room!.view!.revision, room.view!.revision + 1);
    const after = await s.store.get(s.code);
    const duplicate = await s.call(`/${s.code}/action`, 'POST', request, s.tokens[turn]);
    assert.equal(duplicate.status, 200); assert.equal(duplicate.data.duplicate, true); assert.deepEqual(await s.store.get(s.code), after);
    const reused = await s.call(`/${s.code}/action`, 'POST', { ...request, action: { type: 'pass' } }, s.tokens[turn]);
    assert.equal(reused.data.code, 'ACTION_ID_REUSED');
    const late = await s.call(`/${s.code}/action`, 'POST', { ...request, actionId: actionId() }, s.tokens[turn]);
    assert.equal(late.status, 409); assert.equal(late.data.code, 'STALE_REVISION'); assertPrivate(late.data.room!, s.tokens);
    assert.deepEqual(await s.store.get(s.code), after);
  } finally { s.sqlite.close(); }
});

async function prepareClassicRoom(s: Setup, hands: CardFace[][], legacy=false): Promise<GameState> {
  const room = (await s.store.get(s.code))!, game = room.game!;
  const pool = [...game.deck, ...game.discard, ...game.players.flatMap(p => p.hand)];
  const take = (wanted: CardFace) => {
    const index = pool.findIndex(c => c.face.color === wanted.color && c.face.kind === wanted.kind && c.face.value === wanted.value);
    assert.ok(index >= 0); return pool.splice(index, 1)[0];
  };
  game.players.forEach((player, seat) => { player.hand = hands[seat].map(take); });
  if (legacy) delete game.custom.stacking;
  game.discard = [take({ color: 'red', kind: 'number', value: 5 })]; game.deck = pool;
  game.current = 0; game.activeColor = 'red'; game.direction = 1; game.phase = 'turn'; game.pending = null;
  game.drawnCardId = null; game.unoWindow = null; game.unoWindows = []; game.privateReveal = null;
  const previous = room.version; room.version++;
  assert.equal(await s.store.compareAndSwap(previous, room), true);
  return game;
}

test('Classic online rooms use the same minimum card value and total penalty for every seat', async () => {
  const s = await setup('classic', 4);
  try {
    await start(s);
    const game = await prepareClassicRoom(s, [
      [{ color: 'red', kind: 'draw2' }, { color: 'green', kind: 'number', value: 2 }],
      [{ color: 'wild', kind: 'wild4' }, { color: 'blue', kind: 'number', value: 4 }],
      [{ color: 'blue', kind: 'draw2' }, { color: 'wild', kind: 'wild4' }, { color: 'yellow', kind: 'number', value: 3 }],
      [{ color: 'yellow', kind: 'draw2' }, { color: 'green', kind: 'number', value: 9 }],
    ]);
    const send = async (seat: number, revision: number, action: Record<string, unknown>) => s.call(`/${s.code}/action`, 'POST', {
      actionId: actionId(), expectedRevision: revision, action,
    }, s.tokens[seat]);
    const first = await send(0, game.revision, { type: 'play', cardId: game.players[0].hand[0].id, uno: true });
    assert.equal(first.status, 200);
    assert.equal(first.data.room!.view!.pending?.amount, 2);
    const second = await send(1, first.data.room!.view!.revision, { type: 'play', cardId: game.players[1].hand[0].id, color: 'blue', uno: true });
    assert.equal(second.status, 200);
    assert.equal(second.data.room!.view!.pending?.amount, 6);
    const revision = second.data.room!.view!.revision;
    const lower = await send(2, revision, { type: 'play', cardId: game.players[2].hand[0].id });
    assert.equal(lower.status, 422);
    const third = await send(2, revision, { type: 'play', cardId: game.players[2].hand[1].id, color: 'yellow' });
    assert.equal(third.status, 200);
    assert.equal(third.data.room!.view!.pending?.amount, 10);
    const received = await send(3, third.data.room!.view!.revision, { type: 'accept' });
    assert.equal(received.status, 200);
    const view = received.data.room!.view!;
    assert.equal(view.hand.length, game.players[3].hand.length + 10);
    assert.equal(view.pending, null);
    assert.equal(view.current, 0);
  } finally { s.sqlite.close(); }
});

test('Pending challenge guilt and hands stay private; only the challenger receives its authorized reveal', async () => {
  const s = await setup();
  try {
    await start(s); const game = await prepareClassicRoom(s, [
      [{ color: 'wild', kind: 'wild4' }, { color: 'red', kind: 'number', value: 2 }],
      [{ color: 'blue', kind: 'number', value: 4 }, { color: 'yellow', kind: 'number', value: 3 }],
    ], true);
    const played = await s.call(`/${s.code}/action`, 'POST', {
      actionId: actionId(), expectedRevision: game.revision,
      action: { type: 'play', cardId: game.players[0].hand[0].id, color: 'blue', uno: true },
    }, s.tokens[0]);
    assert.equal(played.status, 200); assert.equal(played.data.room!.view!.phase, 'challenge');
    for (const token of s.tokens) {
      const view = (await s.call(`/${s.code}`, 'GET', undefined, token)).data.room!;
      assertPrivate(view, s.tokens); assert.equal(view.view!.challengeReveal, null);
    }
    const challenge = await s.call(`/${s.code}/action`, 'POST', { actionId: actionId(), expectedRevision: played.data.room!.view!.revision, action: { type: 'challenge' } }, s.tokens[1]);
    assert.equal(challenge.status, 200); assert.equal(challenge.data.room!.view!.challengeReveal?.guilty, true);
    const offender = await s.call(`/${s.code}`, 'GET', undefined, s.tokens[0]);
    assert.equal(offender.data.room!.view!.challengeReveal, null); assertPrivate(offender.data.room!, s.tokens);
  } finally { s.sqlite.close(); }
});

test('A whole round completes through independent clients; rematch and reconnection preserve seat and reject old-round requests', async () => {
  const s = await setup('all-wild');
  try {
    let room = await start(s), steps = 0;
    while (room.status === 'playing' && steps < 2500) {
      const seat = room.view!.current;
      const own = (await s.call(`/${s.code}`, 'GET', undefined, s.tokens[seat])).data.room!;
      // The test drives human API seats with legal decisions; production never imports bot.ts.
      const action = chooseBotAction(own.view!, 'normal'); assert.ok(action);
      const result = await s.call(`/${s.code}/action`, 'POST', { actionId: actionId(), expectedRevision: own.view!.revision, action: withoutPlayer(action) }, s.tokens[seat]);
      assert.equal(result.status, 200, JSON.stringify(result.data)); room = result.data.room!; steps++;
    }
    assert.equal(room.status, 'finished'); assert.equal(room.view!.phase, 'round-over'); assert.ok(room.view!.winner !== null);
    const oldRevision = room.view!.revision, oldId = room.members[1].id;
    assert.equal((await s.call(`/${s.code}/rematch`, 'POST', { actionId: actionId() }, s.tokens[1])).status, 403);
    const reset = await s.call(`/${s.code}/rematch`, 'POST', { actionId: actionId() }, s.tokens[0]);
    assert.equal(reset.data.room!.status, 'lobby'); assert.equal(reset.data.room!.view, null); assert.ok(reset.data.room!.members.every(m => !m.ready));
    const second = await start(s);
    assert.equal(second.round, 2); assert.ok(second.view!.revision > oldRevision);
    const stale = await s.call(`/${s.code}/action`, 'POST', { actionId: actionId(), expectedRevision: oldRevision, action: { type: 'draw' } }, s.tokens[second.view!.current]);
    assert.equal(stale.data.code, 'STALE_REVISION');
    const reconnected = await s.call(`/${s.code}/reconnect`, 'POST', {}, s.tokens[1]);
    assert.equal(reconnected.data.room!.me.id, oldId); assert.equal(reconnected.data.room!.me.seat, 1); assert.equal(reconnected.data.room!.view!.revision, second.view!.revision);
    assertPrivate(reconnected.data.room!, s.tokens);
  } finally { s.sqlite.close(); }
});

class ObservedStore implements RoomStore {
  inner: RoomStore;
  conflicts = 0;
  gate: { remaining: number; done: Promise<void>; release: () => void } | null = null;
  constructor(inner: RoomStore) { this.inner = inner; }
  raceNextTwoWrites() {
    let release = () => {};
    const done = new Promise<void>(resolve => { release = resolve; });
    this.gate = { remaining: 2, done, release };
  }
  get(code: string) { return this.inner.get(code); }
  insert(room: RoomRecord) { return this.inner.insert(room); }
  receipt(code: string, member: string, id: string) { return this.inner.receipt(code, member, id); }
  async compareAndSwap(version: number, next: RoomRecord, receipt?: ActionReceipt) {
    const gate = this.gate;
    if (gate) {
      if (--gate.remaining === 0) { this.gate = null; gate.release(); }
      await gate.done;
    }
    const result = await this.inner.compareAndSwap(version, next, receipt);
    if (!result) this.conflicts++;
    return result;
  }
}
test('Concurrent CAS retries preserve both readiness changes; duplicate concurrent actions commit once', async () => {
  const db = new SqliteRoomStore(); db.migrate();
  const observed = new ObservedStore(db), s = await setup('classic', 2, observed);
  try {
    observed.raceNextTwoWrites();
    const ready = await Promise.all(s.tokens.map(token => s.call(`/${s.code}/ready`, 'POST', { ready: true, actionId: actionId() }, token)));
    assert.ok(ready.every(r => r.status === 200));
    assert.ok(observed.conflicts >= 1, 'parallel mutations must exercise a failed CAS and retry');
    assert.ok((await db.get(s.code))!.members.every(m => m.ready));
    const begun = await s.call(`/${s.code}/start`, 'POST', { actionId: actionId() }, s.tokens[0]);
    const view = begun.data.room!.view!, token = s.tokens[view.current], before = (await db.get(s.code))!;
    const request = { actionId: actionId(), expectedRevision: view.revision, action: minimalAction(view) };
    observed.raceNextTwoWrites();
    const replies = await Promise.all([s.call(`/${s.code}/action`, 'POST', request, token), s.call(`/${s.code}/action`, 'POST', request, token)]);
    assert.ok(replies.every(r => r.status === 200), JSON.stringify(replies.map(r => ({status:r.status,code:r.data.code,error:r.data.error,duplicate:r.data.duplicate})))); assert.equal(replies.filter(r => r.data.duplicate).length, 1);
    const after = (await db.get(s.code))!; assert.equal(after.version, before.version + 1); assert.equal(after.game!.revision, before.game!.revision + 1);
    const another = { actionId: actionId(), expectedRevision: after.game!.revision, action: minimalAction(after.game!) };
    const currentToken = s.tokens[after.game!.current];
    observed.raceNextTwoWrites();
    const conflicting = await Promise.all([s.call(`/${s.code}/action`, 'POST', another, currentToken), s.call(`/${s.code}/action`, 'POST', { ...another, actionId: actionId() }, currentToken)]);
    assert.equal(conflicting.filter(r => r.status === 200).length, 1);
    assert.equal(conflicting.filter(r => r.data.code === 'STALE_REVISION').length, 1);
  } finally { s.sqlite.close(); db.close(); }
});

/** A SQLite-backed D1 contract double exercises the same SQL/batch adapter as the deployed Worker. */
function asD1(sqlite: SqliteRoomStore): D1Database {
  class Statement implements D1Statement {
    sql: string;
    values: (string | number | null)[] = [];
    constructor(sql: string) { this.sql = sql; }
    bind(...values: (string | number | null)[]) { this.values = values; return this; }
    async first<T>() { return (sqlite.db.prepare(this.sql).get(...this.values) ?? null) as T | null; }
    execute(): D1Result { return { success: true, meta: { changes: Number(sqlite.db.prepare(this.sql).run(...this.values).changes) } }; }
    async run() { return this.execute(); }
  }
  return {
    prepare(sql: string) { return new Statement(sql); },
    async batch(statements: D1Statement[]) {
      sqlite.db.exec('BEGIN IMMEDIATE');
      try { const result = statements.map(s => (s as Statement).execute()); sqlite.db.exec('COMMIT'); return result; }
      catch (error) { sqlite.db.exec('ROLLBACK'); throw error; }
    },
  };
}
test('Worker uses D1 durable adapter; guarded receipt and state commit atomically; assets and API remain separate', async () => {
  const db = new SqliteRoomStore(); db.migrate();
  const d1 = asD1(db), store = new D1RoomStore(d1), s = await setup('classic', 2, store);
  try {
    await start(s);
    const worker = createWorker({ '/index.html': { body: btoa('<main>world of boardgems</main>'), contentType: 'text/html; charset=utf-8' } });
    const response = await worker.fetch(new Request(`https://boardgems.test/api/rooms/${s.code}`, { headers: { Authorization: `Bearer ${s.tokens[1]}` } }), { DB: d1 });
    assert.equal(response.status, 200); const room = (await response.json() as Reply).room!; assert.equal(room.me.seat, 1); assertPrivate(room, s.tokens);
    const previous = (await store.get(s.code))!, next = structuredClone(previous); next.version++;
    const receipt: ActionReceipt = { roomCode: s.code, memberId: next.members[0].id, actionId: actionId(), fingerprint: 'hash', appliedVersion: next.version, createdAt: Date.now() };
    assert.equal(await store.compareAndSwap(previous.version - 1, next, receipt), false);
    assert.equal(await store.receipt(s.code, receipt.memberId, receipt.actionId), null);
    assert.equal(await store.compareAndSwap(previous.version, next, receipt), true);
    assert.equal((await store.receipt(s.code, receipt.memberId, receipt.actionId))!.appliedVersion, next.version);
    const page = await worker.fetch(new Request('https://boardgems.test/'), {}); assert.match(await page.text(), /world of boardgems/);
    const missing = await worker.fetch(new Request('https://boardgems.test/missing.js'), {}); assert.equal(missing.status, 404);
    const unbound = await worker.fetch(new Request('https://boardgems.test/api/rooms/modes'), {}); assert.equal(unbound.status, 503);
  } finally { s.sqlite.close(); db.close(); }
});
