import assert from 'node:assert/strict';
import test from 'node:test';
import { DRAW_CARD_COUNT, DRAW_TOOLS, FUSE_CATS, FUSE_LIVES, FUSE_MAX, FUSE_RESET } from '../src/data/fuse-cats.ts';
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

function giveTool(state: GameState, kind: string): string {
  const hand = state.players[state.current].hand;
  const owned = hand.find(card => card.face.kind === kind);
  if (owned) return owned.id;
  moveToTop(state, kind);
  const tool = state.deck.pop()!;
  state.deck.unshift(hand.pop()!);
  hand.push(tool);
  return tool.id;
}

test('New rooms deal only tools and conceal a normal draw from the other seats', () => {
  const state = createCurrentGame({mode:FUSE_CATS,seed:'concealed',players:4,dealer:3});
  assert.deepEqual(state.kitchen?.heat,[0,0,0,0]);
  assert.ok(state.players.every(player=>player.hand.length===3&&player.hand.every(card=>DRAW_TOOLS.some(tool=>tool.kind===card.face.kind))));
  moveToTop(state,'mitt');
  const drawn=kitchenTurn(state,{type:'draw',player:0});
  assert.equal(drawn.players[0].hand.length,4);
  assert.equal(getPlayerView(drawn,0).logs.at(-1)?.card?.kind,'mitt');
  assert.equal(getPlayerView(drawn,1).logs.at(-1)?.card,undefined);
});

test('A radar is private, spends the tool action and may take only the second card', () => {
  const state = createCurrentGame({mode:FUSE_CATS,seed:'radar',players:3,dealer:2});
  const radar=giveTool(state,'radar');
  moveToTop(state,'cooler');
  moveToTop(state,'flare');
  assert.ok(applyAction(state,{type:'second-draw',player:0}).error);
  const peek=kitchenTurn(state,{type:'play',player:0,cardId:radar});
  assert.deepEqual(getPlayerView(peek,0).kitchen!.choices?.map(face=>face.kind),['flare','cooler']);
  assert.equal(getPlayerView(peek,1).kitchen!.choices,undefined);
  assert.deepEqual(getPlayerView(peek,0).playableIds,[]);
  assert.deepEqual(deserializeGame(serializeGame(peek)),peek);
  const safe=kitchenTurn(peek,{type:'second-draw',player:0});
  assert.equal(safe.players[0].hand.at(-1)?.face.kind,'cooler');
  assert.equal(safe.deck.at(-1)?.face.kind,'flare');
  const next=kitchenTurn(safe,{type:'draw',player:1});
  assert.equal(next.kitchen!.lives[1],1);
  assert.equal(next.kitchen!.heat[1],0);
  assert.equal(getPlayerView(next,0).logs.at(-2)?.card?.kind,'flare');
});

test('Mitt absorbs two heat while the swap transfers the active seat’s real heat', () => {
  const start=createCurrentGame({mode:FUSE_CATS,seed:'defense',players:3,dealer:2});
  const mitt=giveTool(start,'mitt');
  start.kitchen!.heat[0]=1;
  moveToTop(start,'flare');
  let state=kitchenTurn(start,{type:'play',player:0,cardId:mitt});
  state=kitchenTurn(state,{type:'draw',player:0});
  assert.equal(state.kitchen!.heat[0],2);
  assert.equal(state.kitchen!.lives[0],2);
  const swap=giveTool(state,'swap-heat');
  state.kitchen!.heat[1]=2;
  state=kitchenTurn(state,{type:'play',player:1,cardId:swap});
  assert.deepEqual(state.kitchen!.heat,[2,0,2]);
  assert.equal(state.current,1);
});

test('Illustrated card matches finish with a sole winner and preserve the full deck', () => {
  for(let seed=0;seed<45;seed++) {
    let state=createCurrentGame({mode:FUSE_CATS,seed,players:2+seed%3});
    for(let step=0;step<180&&state.phase==='turn';step++) {
      const move=chooseBotAction(getPlayerView(state,state.current));
      assert.ok(move);
      state=kitchenTurn(state,move);
    }
    assert.equal(state.phase,'round-over',`seed ${seed}`);
    assert.equal(state.kitchen!.lives.filter(life=>life>0).length,1);
    assert.deepEqual(deserializeGame(serializeGame(state)),state);
  }
});
