import test from 'node:test';
import assert from 'node:assert/strict';
import { noMercyAdapter } from '../src/game/nomercy.ts';
import { classicAdapter } from '../src/game/classic.ts';
import { flexAdapter } from '../src/game/flex.ts';
import { flipAdapter } from '../src/game/flip.ts';
import { allWildAdapter } from '../src/game/allwild.ts';
import { expressAdapter } from '../src/game/express.ts';
import { chooseBotAction } from '../src/game/bot.ts';
import { assertConservation, deserializeGame, serializeGame } from '../src/game/core.ts';
import type { Card, CardFace, EngineAdapter, GameAction, GameState } from '../src/game/types.ts';

type Spec = Partial<CardFace>;
function fixture(engine: EngineAdapter, hands: Spec[][], top: Spec = { color: 'red', kind: 'number', value: 8 }): GameState {
  const state = engine.create({ seed: 'independent-audit', players: hands.length, dealer: hands.length - 1 });
  const pool = [...state.deck, ...state.discard, ...state.players.flatMap(p => p.hand)];
  const take = (spec: Spec): Card => {
    const index = pool.findIndex(c => Object.entries(spec).every(([key, value]) => c.face[key as keyof CardFace] === value));
    assert.ok(index >= 0, JSON.stringify(spec)); return pool.splice(index, 1)[0];
  };
  state.players.forEach((p, i) => { p.hand = hands[i].map(take); p.unoDeclared = false; });
  state.discard = [take(top)]; state.deck = pool; state.removed = [];
  state.current = 0; state.direction = 1; state.phase = 'turn'; state.activeColor = 'red'; state.pending = null; state.drawnCardId = null;
  state.unoWindow = null; state.unoWindows = []; state.winner = null; state.logs = [];
  return state;
}
const n = (color: CardFace['color'], value: number): Spec => ({ color, kind: 'number', value });
function event(engine: EngineAdapter, state: GameState, action: GameAction): GameState {
  const count = [...state.deck, ...state.discard, ...state.removed, ...state.players.flatMap(p => p.hand)].length;
  const result = engine.act(state, action); assert.equal(result.error, undefined); assertConservation(result.state, count);
  return result.state;
}

test('Audit: strategic bots avoid increasing their own two-player reverse+4 stack', () => {
  let state = fixture(noMercyAdapter, [
    [{ color: 'red', kind: 'draw4' }, n('blue', 3)],
    [{ color: 'wild', kind: 'wild-reverse4' }, n('green', 2)],
  ]);
  state = event(noMercyAdapter, state, { type: 'play', player: 0, cardId: state.players[0].hand[0].id, uno: true });
  const view = noMercyAdapter.view(state, 1);
  assert.equal(view.playableIds.length, 1);
  for (const difficulty of ['normal', 'hard'] as const) assert.equal(chooseBotAction(view, difficulty)?.type, 'accept');
  const action = chooseBotAction(view, 'hard')!; state = event(noMercyAdapter, state, action);
  assert.equal(state.players[1].hand.length, 6); assert.equal(state.pending, null);
});

test('Audit: another seat can catch UNO after Skip returns the turn to the offender', () => {
  let state = fixture(classicAdapter, [[{ color: 'red', kind: 'skip' }, n('blue', 3)], [n('green', 2), n('blue', 2)]]);
  state = event(classicAdapter, state, { type: 'play', player: 0, cardId: state.players[0].hand[0].id });
  assert.equal(state.current, 0); assert.deepEqual(classicAdapter.view(state, 1).catchable, [0]);
  const saved = deserializeGame(serializeGame(state));
  state = event(classicAdapter, saved, { type: 'catch', player: 1, target: 0 });
  assert.equal(state.current, 0); assert.equal(state.players[0].hand.length, 3);
});

test('Audit: every implemented preset round-trips and rejects canonical-deck corruption', () => {
  for (const adapter of [classicAdapter, expressAdapter, allWildAdapter, flipAdapter, noMercyAdapter, flexAdapter]) {
    const state = adapter.create({ seed: 'canonical-check' });
    assert.deepEqual(deserializeGame(serializeGame(state)), state);
    const damaged = structuredClone(state);
    damaged.deck[0].face.kind = 'invented-power';
    delete damaged.deck[0].face.value;
    assert.throws(() => deserializeGame(serializeGame(damaged)), /Phân bố/);
  }
  const damaged = flexAdapter.create({ seed: 2 });
  const card = [...damaged.deck, ...damaged.discard, ...damaged.players.flatMap(p => p.hand)].find(c => c.face.altColor)!;
  card.face.altColor = card.face.color as GameState['activeColor'];
  assert.throws(() => deserializeGame(serializeGame(damaged)), /Phân bố/);
});

test('Audit: a well-shaped but unknown pending effect cannot restore a permanently blocked game', () => {
  let state = fixture(classicAdapter, [[{ color: 'wild', kind: 'wild4' }, n('blue', 3)], [n('green', 2)]]);
  state = event(classicAdapter, state, { type: 'play', player: 0, cardId: state.players[0].hand[0].id, color: 'blue', uno: true });
  state.pending!.kind = 'unknown-challenge';
  assert.throws(() => deserializeGame(serializeGame(state)), /Loại hiệu ứng/);
});

test('Audit: Flex bot chooses a necessary alternate color and supplies targeted-flex choices', () => {
  let state = fixture(flexAdapter, [[{ color: 'yellow', kind: 'number', value: 3, altColor: 'red' }, n('green', 2)], [n('green', 3)], [n('blue', 2)]]);
  let view = flexAdapter.view(state, 0), action = chooseBotAction(view, 'hard');
  assert.ok(action && action.type === 'play' && action.flex);
  state = event(flexAdapter, state, action!); assert.equal(state.activeColor, 'yellow'); assert.equal(state.players[0].power, false);
  state = fixture(flexAdapter, [[{ color: 'wild', kind: 'flex-target2' }, n('blue', 3)], [n('green', 3)], [n('blue', 2), n('yellow', 2)]]);
  view = flexAdapter.view(state, 0); action = chooseBotAction(view, 'hard');
  assert.ok(action && action.type === 'play' && action.flex && action.target === 1 && action.color);
  state = event(flexAdapter, state, action!); assert.equal(state.players[1].hand.length, 3); assert.equal(state.current, 1);
});

test('Audit: Flex power metadata stays public while inactive enemy cards stay private', () => {
  const state = flexAdapter.create({ seed: 'visibility' }); const view = flexAdapter.view(state, 0);
  assert.deepEqual(view.players.map(p => p.power), [true, true, true, true]);
  for (const [i, player] of view.players.entries()) {
    assert.equal('hand' in player, false);
    if (i !== 0) assert.equal(player.visibleBacks, undefined);
  }
  assert.equal('deck' in view, false); assert.equal('seed' in view, false); assert.equal('rng' in view, false);
});

test('Audit: exhausted UNO penalties report actual available cards instead of invented draws', () => {
  let state = fixture(allWildAdapter, [[{ kind: 'wild' }], [{ kind: 'wild' }]], { kind: 'wild' });
  state.players[1].hand.push(...state.deck); state.deck = [];
  state.unoWindow = { player: 0, openedAt: state.revision }; state.unoWindows = [state.unoWindow]; state.current = 1;
  const before = state.players[0].hand.length;
  state = event(allWildAdapter, state, { type: 'catch', player: 1, target: 0 });
  const actual = state.players[0].hand.length - before;
  assert.equal(actual, 0);
  assert.equal(state.logs.at(-1)!.count, actual);
  assert.match(state.logs.at(-1)!.text, /rút 0 lá/);
});
