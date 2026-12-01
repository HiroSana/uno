import assert from 'node:assert/strict';
import test from 'node:test';
import { DRAW_CARD_COUNT, DRAW_COPIES, DRAW_HAND_CARDS, FIRE_COAT, FUSE_CATS, FUSE_LIVES, FUSE_MAX, FUSE_RESET, HEAT_LIMIT, SPARKS } from '../src/data/fuse-cats.ts';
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
