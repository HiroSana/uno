import assert from 'node:assert/strict';
import test from 'node:test';
import { DRAW_CARD_COUNT, DRAW_COPIES, DRAW_HAND_CARDS, FIRE_COAT, FUSE_CATS, FUSE_LIVES, FUSE_MAX, FUSE_RESET, HEAT_LIMIT, ORIGINAL_DRAW_COPIES, PREVIOUS_DRAW_COPIES, SPARKS } from '../src/data/fuse-cats.ts';
import { chooseBotAction } from '../src/game/bot.ts';
import { assertConservation, deserializeGame, serializeGame } from '../src/game/core.ts';
import { applyAction, createGame as createCurrentGame, getPlayerView } from '../src/game/index.ts';
import { fuseCatsAdapter } from '../src/game/fuse-cats.ts';
import type { GameAction, GameState } from '../src/game/types.ts';

const createGame = fuseCatsAdapter.create;

function turn(state: GameState, action: GameAction): GameState {
  const result = applyAction(state, action);
  assert.equal(result.error, undefined);
  assertConservation(result.state, 36);
  return result.state;
}

function withTool(kind: string): { state: GameState; cardId: string } {
  for (let seed = 0; seed < 40; seed++) {
    const state = createGame({ mode: FUSE_CATS, seed, players: 3, dealer: 2 });
    const cardId = state.players[0].hand.find(card => card.face.kind === kind)?.id;
    if (cardId) return { state, cardId };
  }
  throw new Error(`Expected a fixture with ${kind}`);
}

test('Mèo Châm Ngòi has a shared fuse, separate hands and two lives per player', () => {
  const state = createGame({ mode: FUSE_CATS, seed: 'setup', players: 4 });
  assert.deepEqual(state.fuse?.lives, Array(4).fill(FUSE_LIVES));
  assert.equal(state.fuse?.length, FUSE_RESET);
  assert.ok(state.players.every(player => player.hand.length === 4));
  assert.throws(() => createGame({ mode: FUSE_CATS, seed: 'large', players: 5 }));
  const view = getPlayerView(state, state.current);
  assert.ok(view.canDraw);
  assert.equal(view.canCallUno, false);
  assert.ok(view.players.every(player => !('hand' in player)));
  assert.equal('deck' in view, false);
  view.fuse!.lives[0] = 0;
  assert.equal(state.fuse?.lives[0], FUSE_LIVES);
});

test('A shield absorbs a guaranteed blast, only one tool is usable and the turn advances', () => {
  const { state, cardId } = withTool('sand');
  state.fuse!.length = 1;
  const shielded = turn(state, { type: 'play', player: 0, cardId });
  assert.equal(shielded.current, 0);
  assert.equal(shielded.fuse!.shield, true);
  const second = applyAction(shielded, { type: 'play', player: 0, cardId: shielded.players[0].hand[0].id });
  assert.equal(second.state, shielded);
  assert.ok(second.error);
  const draw = turn(shielded, { type: 'risk-draw', player: 0 });
  assert.equal(draw.stats.drawn[0], 2);
  assert.equal(draw.fuse!.lives[0], FUSE_LIVES);
  assert.equal(draw.fuse!.length, FUSE_RESET);
  assert.equal(draw.current, 1);
  assert.equal(draw.fuse!.shield, false);
  assert.equal(draw.fuse!.usedTool, false);
  assert.equal(draw.logs.at(-1)?.kind, 'fuse-block');
});

test('Water caps fuse length and the relay moves danger without exploding on its sender', () => {
  const water = withTool('water');
  const cooled = turn(water.state, { type: 'play', player: 0, cardId: water.cardId });
  assert.equal(cooled.fuse!.length, FUSE_MAX);
  assert.equal(cooled.current, 0);
  const relay = withTool('relay');
  relay.state.fuse!.length = 1;
  const sent = turn(relay.state, { type: 'play', player: 0, cardId: relay.cardId });
  assert.equal(sent.fuse!.length, 1);
  assert.equal(sent.current, 1);
  assert.equal(sent.fuse!.usedTool, false);
  assert.equal(sent.fuse!.lives[0], FUSE_LIVES);
  assert.ok(applyAction(sent, { type: 'draw', player: 0 }).error);
});

test('The last life ends the round, with a deterministic and restorable result', () => {
  const state = createGame({ mode: FUSE_CATS, seed: 'last-life', players: 2, dealer: 1 });
  state.fuse!.length = 1;
  state.fuse!.lives[0] = 1;
  const action: GameAction = { type: 'draw', player: 0 };
  const next = turn(state, action);
  assert.deepEqual(turn(state, action), next);
  assert.equal(next.phase, 'round-over');
  assert.equal(next.winner, 1);
  assert.equal(next.players[0].hand.length, 0);
  assert.equal(next.players[0].eliminated, true);
  assert.equal(next.fuse!.lives[0], 0);
  assert.deepEqual(deserializeGame(serializeGame(next)), next);
  next.fuse!.length = 0;
  assert.throws(() => deserializeGame(serializeGame(next)), /dây cháy/);
});

test('Seeded bot tables reach a sole winner with legal moves and conserved cards', () => {
  for (let seed = 0; seed < 45; seed++) {
    let state = createGame({ mode: FUSE_CATS, seed, players: 2 + seed % 3 });
    for (let step = 0; step < 400 && state.phase === 'turn'; step++) {
      const action = chooseBotAction(getPlayerView(state, state.current));
      assert.ok(action);
      state = turn(state, action);
    }
    assert.equal(state.phase, 'round-over', `seed ${seed}`);
    assert.equal(state.fuse!.lives.filter(lives => lives > 0).length, 1);
  }
});

function kitchenTurn(state: GameState, action: GameAction): GameState {
  const result = applyAction(state, action);
  assert.equal(result.error, undefined);
  assertConservation(result.state, DRAW_CARD_COUNT);
  return result.state;
}

function moveToTop(state: GameState, kind: string) {
  const position = state.deck.findIndex(card => card.face.kind === kind);
  assert.ok(position >= 0);
  state.deck.push(state.deck.splice(position, 1)[0]);
}

function giveTool(state: GameState, kind: string, seat=state.current): string {
  const hand = state.players[seat].hand;
  const owned = hand.find(card => card.face.kind === kind);
  if (owned) return owned.id;
  moveToTop(state, kind);
  const tool = state.deck.pop()!;
  state.deck.unshift(hand.pop()!);
  hand.push(tool);
  return tool.id;
}

function playAndAllow(state: GameState, cardId: string, target?: number): GameState {
  const actor=state.current;
  let next=kitchenTurn(state,{type:'play',player:actor,cardId,target});
  for(let player=0;player<state.players.length;player++) {
    if(getPlayerView(next,player).kitchen?.canRespond)next=kitchenTurn(next,{type:'allow-tool',player});
  }
  return next;
}

test('The full deck has the configured rounded share of blanks and starts every 2–4 seat game with five safe cards', () => {
  for(const players of [2,3,4])for(const seats of [players,Array.from({length:players},(_,i)=>`Mèo ${i}`)]) {
    const state=createCurrentGame({mode:FUSE_CATS,seed:`deal-${players}`,players:seats});
    const cards=[...state.deck,...state.discard,...state.players.flatMap(player=>player.hand)];
    assert.equal(cards.length,DRAW_CARD_COUNT);
    assert.equal(cards.filter(card=>card.face.kind==='blank').length,Math.round(cards.length*0.4));
    for(const [kind,count] of Object.entries(DRAW_COPIES))assert.equal(cards.filter(card=>card.face.kind===kind).length,count);
    assert.ok(state.players.every(player=>player.hand.length===5&&player.hand.every(card=>DRAW_HAND_CARDS.some(tool=>tool.kind===card.face.kind))));
    assert.deepEqual(deserializeGame(serializeGame(state)),state);
  }
});

test('A normal draw is concealed from the other seats', () => {
  const state = createCurrentGame({mode:FUSE_CATS,seed:'concealed',players:4,dealer:3});
  assert.deepEqual(state.kitchen?.heat,[0,0,0,0]);
  moveToTop(state,'mitt');
  const drawn=kitchenTurn(state,{type:'draw',player:0});
  assert.equal(drawn.players[0].hand.length,6);
  assert.equal(getPlayerView(drawn,0).logs.at(-1)?.card?.kind,'mitt');
  assert.equal(getPlayerView(drawn,1).logs.at(-1)?.card,undefined);
});

test('A radar is private, spends the tool action and may take only the second card', () => {
  const state = createCurrentGame({mode:FUSE_CATS,seed:'radar',players:3,dealer:2});
  const radar=giveTool(state,'radar');
  moveToTop(state,'cooler');
  moveToTop(state,'flare');
  assert.ok(applyAction(state,{type:'second-draw',player:0}).error);
  const peek=playAndAllow(state,radar);
  assert.deepEqual(getPlayerView(peek,0).kitchen!.choices?.map(face=>face.kind),['flare','cooler']);
  assert.equal(getPlayerView(peek,1).kitchen!.choices,undefined);
  assert.deepEqual(getPlayerView(peek,0).playableIds,[]);
  assert.deepEqual(deserializeGame(serializeGame(peek)),peek);
  const safe=kitchenTurn(peek,{type:'second-draw',player:0});
  assert.equal(safe.players[0].hand.at(-1)?.face.kind,'cooler');
  assert.equal(safe.deck.at(-1)?.face.kind,'flare');
  safe.kitchen!.heat[1]=HEAT_LIMIT-1;
  const next=kitchenTurn(safe,{type:'draw',player:1});
  assert.equal(next.kitchen!.lives[1],1);
  assert.equal(next.kitchen!.heat[1],0);
  assert.equal(getPlayerView(next,0).logs.at(-2)?.card?.kind,'flare');
});

test('Mitt blocks the one-point blast, including after reopening a save from the previous threshold', () => {
  const start=createCurrentGame({mode:FUSE_CATS,seed:'defense',players:3,dealer:2});
  const mitt=giveTool(start,'mitt');
  start.kitchen!.heat[0]=2;
  moveToTop(start,'flare');
  const restored=deserializeGame(serializeGame(start));
  assert.deepEqual(restored.kitchen!.heat,[0,0,0]);
  let state=playAndAllow(restored,mitt);
  state=kitchenTurn(state,{type:'draw',player:0});
  assert.equal(state.kitchen!.heat[0],0);
  assert.equal(state.kitchen!.lives[0],2);
  assert.equal(state.logs.at(-1)?.kind,'fuse-block');
  assert.equal(state.logs.at(-1)?.count,1);
  assert.equal(state.current,1);
});

test('Each heat card gives one point, costs one life at the new threshold, and goes to the discard pile', () => {
  for(const {kind} of SPARKS) {
    const state=createCurrentGame({mode:FUSE_CATS,seed:kind,players:2,dealer:1});
    moveToTop(state,kind);
    const drawn=kitchenTurn(state,{type:'draw',player:0});
    assert.equal(drawn.kitchen!.heat[0],0);
    assert.equal(drawn.kitchen!.lives[0],FUSE_LIVES-1);
    assert.equal(drawn.logs.find(log=>log.kind==='kitchen-spark')?.count,1);
    assert.equal(drawn.logs.at(-1)?.kind,'fuse-blast');
    assert.equal(drawn.discard.at(-1)?.id,state.deck.at(-1)?.id);
  }
});

test('A fire coat survives safe draws and protects once, after any active mitt', () => {
  let state=createCurrentGame({mode:FUSE_CATS,seed:'coat-protection',players:2,dealer:1});
  const coat=giveTool(state,FIRE_COAT.kind);
  state=playAndAllow(state,coat);
  assert.deepEqual(getPlayerView(state,1).kitchen!.coats,[true,false]);
  const draw=(kind:string)=>{
    moveToTop(state,kind);
    state=kitchenTurn(state,{type:'draw',player:state.current});
  };
  draw('blank');
  draw('blank');
  const extraCoat=giveTool(state,FIRE_COAT.kind);
  assert.ok(!getPlayerView(state,0).playableIds.includes(extraCoat));
  assert.equal(applyAction(state,{type:'play',player:0,cardId:extraCoat}).state,state);
  state=deserializeGame(serializeGame(state));
  state=playAndAllow(state,giveTool(state,'mitt'));
  draw('spark');
  assert.equal(state.kitchen!.lives[0],FUSE_LIVES);
  assert.equal(state.kitchen!.coats![0],true);
  draw('blank');
  draw('ember');
  assert.equal(state.kitchen!.lives[0],FUSE_LIVES);
  assert.equal(state.kitchen!.coats![0],false);
  assert.match(state.logs.at(-1)!.text,/Áo chống lửa/);
  draw('blank');
  draw('flare');
  assert.equal(state.kitchen!.lives[0],FUSE_LIVES-1);
});

test('Cancelling a fire coat leaves the owner unprotected', () => {
  const state=createCurrentGame({mode:FUSE_CATS,seed:'cancel-coat',players:2,dealer:1});
  delete state.kitchen!.coats;
  const coat=giveTool(state,FIRE_COAT.kind);
  const counter=giveTool(state,'cancel-tool',1);
  const waiting=kitchenTurn(state,{type:'play',player:0,cardId:coat});
  assert.equal(waiting.kitchen!.coats,undefined);
  const cancelled=kitchenTurn(waiting,{type:'play',player:1,cardId:counter});
  assert.equal(cancelled.kitchen!.coats,undefined);
  assert.equal(cancelled.logs.at(-1)?.kind,'kitchen-cancel');
  moveToTop(cancelled,'spark');
  assert.equal(kitchenTurn(cancelled,{type:'draw',player:0}).kitchen!.lives[0],FUSE_LIVES-1);
});

test('Blank combo rejects invalid targets and takes exactly one hidden card from the chosen seat', () => {
  const state=createCurrentGame({mode:FUSE_CATS,seed:'blank-target',players:4,dealer:3});
  const hand=state.players[0].hand;
  state.deck.unshift(...hand.splice(0),...state.players[2].hand.splice(0));
  for(let i=0;i<3;i++){moveToTop(state,'blank');hand.push(state.deck.pop()!);}
  state.players[3].eliminated=true;
  state.kitchen!.lives[3]=0;
  state.removed.push(...state.players[3].hand.splice(0));
  assert.deepEqual(getPlayerView(state,0).kitchen!.comboTargets,[1]);
  assert.ok(applyAction(state,{type:'play',player:0,cardId:hand[0].id}).error);
  for(const target of [0,2,3,20]) {
    const invalid=applyAction(state,{type:'blank-combo',player:0,target});
    assert.ok(invalid.error);
    assert.equal(invalid.state,state);
  }
  assert.ok(applyAction(state,{type:'blank-combo',player:1,target:0}).error);
  const result=kitchenTurn(state,{type:'blank-combo',player:0,target:1});
  assert.equal(result.current,0);
  assert.equal(result.kitchen!.usedTool,false);
  assert.equal(result.players[0].hand.length,1);
  const [taken]=result.players[0].hand;
  assert.ok(state.players[1].hand.some(card=>card.id===taken.id));
  assert.deepEqual(result.players[1].hand,state.players[1].hand.filter(card=>card.id!==taken.id));
  assert.deepEqual(result.discard.slice(-3).map(card=>card.id).sort(),hand.map(card=>card.id).sort());
  assert.equal(getPlayerView(result,2).logs.at(-1)?.card,undefined);
  assert.ok(!JSON.stringify(getPlayerView(result,2)).includes(taken.id));
  assert.ok(applyAction(result,{type:'blank-combo',player:0,target:1}).error);
});

test('Skip target is applied once, and skipping yourself ends the turn without drawing', () => {
  const state=createCurrentGame({mode:FUSE_CATS,seed:'skip-seats',players:3,dealer:2});
  const skip=giveTool(state,'skip-opponent');
  assert.ok(applyAction(state,{type:'play',player:0,cardId:skip,target:0}).error);
  let next=playAndAllow(state,skip,1);
  assert.deepEqual(next.kitchen!.skipping,[false,true,false]);
  next=kitchenTurn(next,{type:'draw',player:0});
  assert.equal(next.current,2);
  assert.deepEqual(next.kitchen!.skipping,[false,false,false]);
  const before=next.deck.length;
  next=playAndAllow(next,giveTool(next,'skip-self'));
  assert.equal(next.current,0);
  assert.equal(next.deck.length,before);
  next=kitchenTurn(next,{type:'draw',player:0});
  assert.equal(next.current,1);
  assert.equal(next.logs.filter(log=>log.kind==='kitchen-skipped').length,1);
});

test('A reaction cancels a pending tool without shuffling or bypassing turn validation', () => {
  const state=createCurrentGame({mode:FUSE_CATS,seed:'cancel-shuffle',players:3,dealer:2});
  const shuffle=giveTool(state,'shuffle-draw');
  const counter=giveTool(state,'cancel-tool',1);
  assert.ok(applyAction(state,{type:'play',player:1,cardId:counter}).error);
  const pending=kitchenTurn(state,{type:'play',player:0,cardId:shuffle});
  assert.deepEqual(pending.deck,state.deck);
  assert.equal(pending.discard.at(-1)?.id,shuffle);
  assert.deepEqual(deserializeGame(serializeGame(pending)),pending);
  assert.equal(getPlayerView(pending,0).canDraw,false);
  assert.deepEqual(getPlayerView(pending,1).playableIds,[counter]);
  assert.ok(applyAction(pending,{type:'draw',player:0}).error);
  assert.ok(applyAction(pending,{type:'allow-tool',player:0}).error);
  const cancelled=kitchenTurn(pending,{type:'play',player:1,cardId:counter});
  assert.equal(cancelled.kitchen!.effect,undefined);
  assert.equal(cancelled.current,0);
  assert.deepEqual(cancelled.deck,state.deck);
  assert.deepEqual(cancelled.discard.slice(-2).map(card=>card.id),[shuffle,counter]);
  assert.equal(cancelled.stats.reshuffles,0);
  assert.equal(cancelled.logs.at(-1)?.kind,'kitchen-cancel');
  const applied=playAndAllow(state,shuffle);
  assert.notDeepEqual(applied.deck,state.deck);
  assert.deepEqual(applied.deck.map(card=>card.id).sort(),state.deck.map(card=>card.id).sort());
  assert.equal(applied.stats.reshuffles,1);
});

test('First aid waits for opponents and restores one life, capped at two', () => {
  const state=createCurrentGame({mode:FUSE_CATS,seed:'first-aid',players:2,dealer:1});
  const cardId=giveTool(state,'first-aid');
  assert.equal(applyAction(state,{type:'play',player:0,cardId}).state,state);
  state.kitchen!.lives[0]=1;
  const pending=kitchenTurn(state,{type:'play',player:0,cardId});
  assert.deepEqual(pending.kitchen!.lives,[1,2]);
  const healed=kitchenTurn(pending,{type:'allow-tool',player:1});
  assert.deepEqual(healed.kitchen!.lives,[2,2]);
  assert.equal(healed.current,0);
  assert.equal(healed.deck.length,state.deck.length);
});

test('The fan discards harmlessly, and the tongs change only the ending draw', () => {
  const fan=createCurrentGame({mode:FUSE_CATS,seed:'hood-fan',players:2,dealer:1});
  const fanId=giveTool(fan,'hood-fan');
  moveToTop(fan,'flare');
  const vented=playAndAllow(fan,fanId);
  assert.equal(vented.current,0);
  assert.equal(vented.discard.at(-1)?.id,fan.deck.at(-1)?.id);
  assert.deepEqual(vented.kitchen!.lives,[2,2]);
  assert.equal(vented.logs.at(-1)?.kind,'kitchen-vent');

  const tongs=createCurrentGame({mode:FUSE_CATS,seed:'bottom-tongs',players:2,dealer:1});
  const tongsId=giveTool(tongs,'bottom-tongs');
  moveToTop(tongs,'mitt');
  tongs.deck.unshift(tongs.deck.pop()!);
  moveToTop(tongs,'flare');
  const armed=playAndAllow(tongs,tongsId);
  assert.equal(armed.kitchen!.drawBottom,true);
  assert.deepEqual(deserializeGame(serializeGame(armed)),armed);
  const drawn=kitchenTurn(armed,{type:'draw',player:0});
  assert.equal(drawn.players[0].hand.at(-1)?.id,tongs.deck[0].id);
  assert.equal(drawn.deck.at(-1)?.id,tongs.deck.at(-1)?.id);
  assert.equal(drawn.kitchen!.drawBottom,undefined);
});

test('A pantry lock restricts tools on one turn while a supply swap keeps both hands private', () => {
  const state=createCurrentGame({mode:FUSE_CATS,seed:'kitchen-targets',players:3,dealer:2});
  const lock=giveTool(state,'pantry-lock');
  const mitt=giveTool(state,'mitt',1);
  assert.equal(applyAction(state,{type:'play',player:0,cardId:lock,target:0}).state,state);
  let next=playAndAllow(state,lock,1);
  assert.deepEqual(next.kitchen!.pantryLocks,[false,true,false]);
  moveToTop(next,'blank');
  next=kitchenTurn(next,{type:'draw',player:0});
  const locked=getPlayerView(next,1);
  assert.deepEqual(locked.playableIds,[]);
  assert.equal(locked.canDraw,true);
  assert.equal(applyAction(next,{type:'play',player:1,cardId:mitt}).state,next);
  next=kitchenTurn(next,{type:'draw',player:1});
  assert.deepEqual(next.kitchen!.pantryLocks,[false,false,false]);

  const swap=giveTool(next,'swap-supplies');
  const original1=next.players[1].hand.map(card=>card.id);
  const original2=next.players[2].hand.map(card=>card.id).filter(id=>id!==swap);
  next=playAndAllow(next,swap,1);
  const after1=next.players[1].hand.map(card=>card.id);
  const after2=next.players[2].hand.map(card=>card.id);
  assert.equal(after1.length,original1.length);
  assert.equal(after2.length,original2.length);
  assert.equal(after1.filter(id=>original2.includes(id)).length,1);
  assert.equal(after2.filter(id=>original1.includes(id)).length,1);
  assert.equal(getPlayerView(next,0).logs.at(-1)?.card,undefined);
});

test('Salvage skips heat and its own card, while the drawer takes the nearest safe card privately', () => {
  const salvage=createCurrentGame({mode:FUSE_CATS,seed:'salvage',players:2,dealer:1});
  const box=giveTool(salvage,'salvage-box');
  moveToTop(salvage,'mitt');
  const recoverable=salvage.deck.pop()!;
  salvage.discard.push(recoverable);
  moveToTop(salvage,'spark');
  salvage.discard.push(salvage.deck.pop()!);
  const recovered=playAndAllow(salvage,box);
  assert.equal(recovered.players[0].hand.at(-1)?.id,recoverable.id);
  assert.equal(recovered.discard.at(-1)?.id,box);
  assert.ok(!recovered.discard.some(card=>card.id===recoverable.id));

  const supply=createCurrentGame({mode:FUSE_CATS,seed:'supply',players:2,dealer:1});
  const drawer=giveTool(supply,'supply-drawer');
  for (const kind of ['blank','ember','flare']) moveToTop(supply,kind);
  const safe=supply.deck.at(-3)!;
  const stocked=playAndAllow(supply,drawer);
  assert.equal(stocked.current,0);
  assert.equal(stocked.players[0].hand.at(-1)?.id,safe.id);
  assert.deepEqual(stocked.deck,supply.deck.filter(card=>card.id!==safe.id));
  assert.equal(getPlayerView(stocked,1).logs.at(-1)?.card,undefined);
});

test('Existing 110- and 145-card saves still open after expanding the new-game deck', () => {
  for (const [rules,count,copies] of [[2,110,ORIGINAL_DRAW_COPIES],[3,145,PREVIOUS_DRAW_COPIES]] as const) {
    const state=createCurrentGame({mode:FUSE_CATS,seed:'previous-deck',players:3});
    const limits: Readonly<Record<string, number>> = copies;
    const fromPreviousDeck=(card:GameState['deck'][number])=>Number(card.id.split('-').at(-1))<(limits[card.face.kind]??0);
    state.deck=state.deck.filter(fromPreviousDeck);
    state.discard=state.discard.filter(fromPreviousDeck);
    for(const player of state.players)player.hand=player.hand.filter(fromPreviousDeck);
    if(!state.discard.length)state.discard.push(state.deck.pop()!);
    state.kitchen!.rules=rules;
    if(rules===2)delete state.kitchen!.pantryLocks;
    delete state.kitchen!.sealed;
    assertConservation(state,count);
    assert.deepEqual(deserializeGame(serializeGame(state)),state);
  }
});

test('The heat gauge and pantry scope expose information only to their user', () => {
  const gauge=createCurrentGame({mode:FUSE_CATS,seed:'gauge',players:3,dealer:2});
  const gaugeId=giveTool(gauge,'heat-gauge');
  moveToTop(gauge,'mitt');
  gauge.deck.unshift(gauge.deck.pop()!);
  moveToTop(gauge,'spark');
  const armed=playAndAllow(gauge,gaugeId);
  assert.equal(getPlayerView(armed,0).kitchen?.gaugeTopHeat,true);
  assert.equal(getPlayerView(armed,1).kitchen?.gaugeTopHeat,undefined);
  assert.deepEqual(deserializeGame(serializeGame(armed)),armed);
  const drawn=kitchenTurn(armed,{type:'second-draw',player:0});
  assert.equal(drawn.players[0].hand.at(-1)?.id,gauge.deck[0].id);
  assert.equal(drawn.deck.at(-1)?.id,gauge.deck.at(-1)?.id);

  const scope=createCurrentGame({mode:FUSE_CATS,seed:'scope',players:3,dealer:2});
  const scopeId=giveTool(scope,'pantry-scope');
  const counter=giveTool(scope,'cancel-tool',1);
  const pending=kitchenTurn(scope,{type:'play',player:0,cardId:scopeId,target:2});
  const cancelled=kitchenTurn(pending,{type:'play',player:1,cardId:counter});
  assert.equal(cancelled.kitchen?.inspection,undefined);
  assert.equal(cancelled.logs.at(-1)?.kind,'kitchen-cancel');
  const inspected=playAndAllow(scope,scopeId,2);
  const insight=getPlayerView(inspected,0).kitchen?.inspection;
  assert.equal(insight?.target,2);
  assert.equal(insight?.cards.length,3);
  assert.ok(insight.cards.every(card=>scope.players[2].hand.some(entry=>entry.face.kind===card.kind)));
  assert.equal(getPlayerView(inspected,1).kitchen?.inspection,undefined);
  assert.equal(getPlayerView(inspected,2).kitchen?.inspection,undefined);
  assert.equal(inspected.logs.at(-1)?.card,undefined);
});

test('The bell changes the next turn and the sealed pouch stops one attempted theft', () => {
  const bell=createCurrentGame({mode:FUSE_CATS,seed:'bell',players:3,dealer:2});
  const bellId=giveTool(bell,'shift-bell');
  assert.ok(applyAction(bell,{type:'play',player:0,cardId:bellId,target:0}).error);
  assert.ok(applyAction(bell,{type:'play',player:0,cardId:bellId,target:1}).error);
  assert.deepEqual(getPlayerView(bell,0).kitchen?.toolTargets?.['shift-bell'],[2]);
  const armed=playAndAllow(bell,bellId,2);
  assert.equal(armed.current,0);
  const ended=kitchenTurn(armed,{type:'draw',player:0});
  assert.equal(ended.current,2);
  assert.equal(ended.kitchen?.handoff,undefined);

  const pouch=createCurrentGame({mode:FUSE_CATS,seed:'pouch',players:3,dealer:2});
  const pouchId=giveTool(pouch,'sealed-pouch');
  let state=playAndAllow(pouch,pouchId);
  for (const player of [0,1,2,0]) {
    moveToTop(state,'blank');
    state=kitchenTurn(state,{type:'draw',player});
  }
  assert.equal(state.kitchen?.sealed?.[0],true);
  const attacker=state.players[1].hand;
  state.deck.unshift(...attacker.splice(0));
  for(let i=0;i<3;i++){moveToTop(state,'blank');attacker.push(state.deck.pop()!);}
  const protectedHand=structuredClone(state.players[0].hand);
  const stopped=kitchenTurn(state,{type:'blank-combo',player:1,target:0});
  assert.deepEqual(stopped.players[0].hand,protectedHand);
  assert.equal(stopped.kitchen?.sealed?.[0],false);
  assert.equal(stopped.players[1].hand.length,0);
  assert.equal(stopped.logs.at(-1)?.kind,'kitchen-seal-block');
});

test('The spoon returns spent heat and the mold recovers exactly two physical blanks', () => {
  const spoon=createCurrentGame({mode:FUSE_CATS,seed:'spoon',players:2,dealer:1});
  const spoonId=giveTool(spoon,'ember-spoon');
  assert.ok(applyAction(spoon,{type:'play',player:0,cardId:spoonId}).error);
  moveToTop(spoon,'flare');
  const returned=spoon.deck.pop()!;
  spoon.discard.push(returned);
  const mixed=playAndAllow(spoon,spoonId);
  assert.ok(mixed.deck.some(card=>card.id===returned.id));
  assert.equal(mixed.deck.at(-1)?.id,spoon.deck.at(-1)?.id);
  assert.ok(!mixed.discard.some(card=>card.id===returned.id));

  const mold=createCurrentGame({mode:FUSE_CATS,seed:'mold',players:2,dealer:1});
  const moldId=giveTool(mold,'blank-mold');
  for(let i=0;i<2;i++){moveToTop(mold,'blank');mold.discard.push(mold.deck.pop()!);}
  const blankIds=mold.discard.slice(-2).map(card=>card.id);
  const recovered=playAndAllow(mold,moldId);
  assert.deepEqual(recovered.players[0].hand.slice(-2).map(card=>card.id),blankIds);
  assert.ok(recovered.discard.every(card=>!blankIds.includes(card.id)));
});

test('Illustrated card matches finish with a sole winner and preserve the full deck', () => {
  for(let seed=0;seed<45;seed++) {
    let state=createCurrentGame({mode:FUSE_CATS,seed,players:2+seed%3});
    for(let step=0;step<650&&state.phase==='turn';step++) {
      const responder=state.kitchen!.effect&&state.players.findIndex((_,seat)=>getPlayerView(state,seat).kitchen!.canRespond);
      const move=chooseBotAction(getPlayerView(state,responder??state.current));
      assert.ok(move);
      state=kitchenTurn(state,move);
    }
    assert.equal(state.phase,'round-over',`seed ${seed}`);
    assert.equal(state.kitchen!.lives.filter(life=>life>0).length,1);
    assert.deepEqual(deserializeGame(serializeGame(state)),state);
  }
});
