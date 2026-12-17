import { applyAction, getPlayerView } from '../game/index.ts';
import { finishRound, livingSeats, logEvent, nextPlayer } from '../game/core.ts';
import { clearWindows, setWindows, windows } from '../game/variant-shared.ts';
import { FUSE_CATS } from '../data/fuse-cats.ts';
import { endKitchenTurn, settleKitchenEffect } from '../game/fuse-draw.ts';
import { forfeitGuildSeats, guildSeat, skipGuildTurn, upgradeGuild } from '../game/gem-guild.ts';
import type { GuildState } from '../game/gem-guild.ts';
import type { GameAction, GameState } from '../game/types.ts';
import type { RoomMember, RoomRecord } from './types.ts';

export const TURN_MS=40_000;
export const ROOM_IDLE_MS=5*60_000;
export const KICK_MS=30_000;
const HEARTBEAT_MS=6_000;
const OFFLINE_MS=12_000;

function seenAt(room:RoomRecord, member:RoomMember):number {
  return member.lastSeenAt??room.lastActivityAt??room.updatedAt;
}

function storeGame(room:RoomRecord, game:GameState):void {
  room.game=game;
  room.lastGameRevision=game.revision;
  if(game.phase==='round-over'||game.phase==='stalled'){
    room.status='finished';
    delete room.turnDeadline;
  }
}

export function storeGuild(room:RoomRecord,guild:GuildState):void {
  room.guild=guild;
  room.lastGameRevision++;
  if(guild.winners.length){
    room.status='finished';
    delete room.turnDeadline;
  }
}

function skipTimedTurn(game:GameState, announce=true):GameState {
  const player=game.current;
  let action:GameAction|undefined;
  if(game.mode===FUSE_CATS)action={type:'draw',player};
  else if(game.phase==='challenge'||game.pending?.kind==='stack')action={type:'accept',player};
  else if(game.phase==='choose-color'){
    const colors=getPlayerView(game,player).colors;
    const color=colors.includes(game.activeColor)?game.activeColor:colors[0];
    if(color)action={type:'choose-color',player,color};
  }
  // Resolve an already-imposed penalty or required color choice before advancing.
  const resolved=action?applyAction(game,action):undefined;
  if(resolved&&!resolved.error)game=resolved.state;
  if(game.phase!=='round-over'&&game.phase!=='stalled'&&game.current===player&&!(game.kitchen&&resolved&&!resolved.error)){
    game.revision++;
    game.stats.turns++;
    game.current=nextPlayer(game);
    game.phase='turn';
    game.pending=null;
    game.drawnCardId=null;
    game.emptyPasses=0;
    clearWindows(game);
    if(game.privateReveal?.viewer===player)game.privateReveal=null;
  }
  if(announce)logEvent(game,'timeout',`${game.players[player].name} hết ${TURN_MS/1000} giây!${game.phase==='round-over'?'':' Chuyển lượt.'}`,player);
  return game;
}

function kickMembers(room:RoomRecord, members:RoomMember[], at:number):void {
  const departed=new Set(members.map(member=>member.id));
  room.kickedTokens=[...(room.kickedTokens??[]),...members.map(member=>member.tokenHash)];
  room.members=room.members.filter(member=>!departed.has(member.id));
  if(departed.has(room.hostId))room.hostId=room.members[0]?.id??'';
  const text=`${members.map(member=>member.name).join(', ')} đã bị mời ra vì vắng mặt.`;
  room.notice={version:room.version+1,text};
  if(room.status==='lobby'){
    room.members.forEach((member,seat)=>{member.seat=seat;});
    return;
  }
  if(room.status!=='playing')return;
  if(room.guild){
    if(!room.members.length){room.guild=null;room.status='lobby';delete room.turnDeadline;return;}
    const seats=new Set(members.map(member=>member.seat));
    const current=guildSeat(room.guild);
    storeGuild(room,forfeitGuildSeats(room.guild,seats));
    if(room.status==='playing'&&seats.has(current))room.turnDeadline=at+TURN_MS;
    return;
  }
  if(!room.game)return;

  let game=room.game;
  const departedSeats=new Set(members.map(member=>member.seat));
  const oldCurrent=game.current;
  // Remove the other seats first so any automatic hand-off skips them.
  function eliminate(seat:number) {
    const player=game.players[seat];
    game.removed.push(...player.hand);
    player.hand=[];
    player.eliminated=true;
    player.forfeited=true;
    if(game.fuse)game.fuse.lives[seat]=0;
    if(game.kitchen){
      game.kitchen.lives[seat]=0;
      game.kitchen.heat[seat]=0;
      if(game.kitchen.skipping)game.kitchen.skipping[seat]=false;
      if(game.kitchen.coats)game.kitchen.coats[seat]=false;
      if(game.kitchen.pantryLocks)game.kitchen.pantryLocks[seat]=false;
      if(game.kitchen.sealed)game.kitchen.sealed[seat]=false;
    }
    player.unoDeclared=false;
    if(game.privateReveal?.viewer===seat)game.privateReveal=null;
  }
  for(const seat of departedSeats)if(seat!==oldCurrent)eliminate(seat);
  if(game.pending?.returnTo!==undefined&&departedSeats.has(game.pending.returnTo)){
    game.pending.returnTo=nextPlayer(game,game.pending.returnTo);
  }
  if(departedSeats.has(oldCurrent)){
    if(game.kitchen?.effect){
      eliminate(oldCurrent);
      endKitchenTurn(game);
    }else{
      if(livingSeats(game).length>2)game=skipTimedTurn(game,false);
      eliminate(oldCurrent);
      if(game.players[game.current].eliminated)game.current=nextPlayer(game);
    }
    room.turnDeadline=at+TURN_MS;
  }
  setWindows(game,windows(game).filter(window=>!departedSeats.has(window.player)));
  if(!room.members.length){
    room.status='lobby';
    room.game=null;
    room.lastGameRevision=game.revision;
    delete room.turnDeadline;
    return;
  }
  const alive=livingSeats(game);
  if(alive.length===1&&game.phase!=='round-over'){
    if(game.kitchen){
      delete game.kitchen.effect;
      delete game.kitchen.drawBottom;
      delete game.kitchen.gauge;
      delete game.kitchen.handoff;
      delete game.kitchen.inspection;
    }
    finishRound(game,alive[0],()=>0);
    game.logs.at(-1)!.text=`${game.players[alive[0]].name} thắng vì là người cuối cùng còn trên bàn.`;
  }
  game.revision++;
  logEvent(game,'kick',text);
  storeGame(room,game);
}

/** Tick server deadlines against the stored room clock, independent of browser timers. */
export function advanceRoom(room:RoomRecord, now:number, heartbeatToken?:string):RoomRecord|null {
  if(room.closedAt!==undefined)return null;
  const expireAt=(room.lastActivityAt??room.updatedAt)+ROOM_IDLE_MS;
  const due=(candidate:RoomRecord)=>Math.min(
    expireAt,
    candidate.status==='playing'?(candidate.turnDeadline??candidate.updatedAt+TURN_MS):Infinity,
    ...candidate.members.map(member=>seenAt(candidate,member)+KICK_MS),
  );
  const connectionChanged=room.members.some(member=>
    member.tokenHash===heartbeatToken
      ? now-seenAt(room,member)>=HEARTBEAT_MS
      : !member.offline&&now-seenAt(room,member)>=OFFLINE_MS,
  );
  const oldGuild=room.guild&&room.guild.stock.quartz===undefined;
  if(due(room)>now&&!connectionChanged&&!oldGuild)return null;

  const next=structuredClone(room);
  if(oldGuild&&next.guild){
    upgradeGuild(next.guild,`${room.code}:${room.round}`);
    next.lastGameRevision++;
  }
  next.lastActivityAt??=room.updatedAt;
  if(next.status==='playing')next.turnDeadline??=room.updatedAt+TURN_MS;
  for(let event=due(next);event<=now;event=due(next)){
    const kicked=next.members.filter(member=>seenAt(next,member)+KICK_MS<=event);
    if(kicked.length)kickMembers(next,kicked,event);
    if(expireAt<=event){
      next.closedAt=event;
      next.game=null;
      if(next.guild)next.guild=null;
      delete next.turnDeadline;
      break;
    }
    if(next.status==='playing'&&next.turnDeadline!==undefined&&next.turnDeadline<=event){
      if(next.guild)storeGuild(next,skipGuildTurn(next.guild));
      else if(next.game?.kitchen?.effect)storeGame(next,settleKitchenEffect(next.game));
      else if(next.game)storeGame(next,skipTimedTurn(next.game));
      if(next.status==='playing')next.turnDeadline=event+TURN_MS;
    }
  }
  if(next.closedAt===undefined){
    for(const member of next.members){
      const elapsed=now-seenAt(next,member);
      if(member.tokenHash===heartbeatToken&&elapsed>=HEARTBEAT_MS){
        member.lastSeenAt=now;
        member.offline=false;
      }else if(elapsed>=OFFLINE_MS)member.offline=true;
    }
  }
  next.version++;
  next.updatedAt=now;
  return next;
}
