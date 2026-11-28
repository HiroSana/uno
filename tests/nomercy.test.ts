import test from 'node:test';
import assert from 'node:assert/strict';
import type { Card, CardFace, GameAction, GameState } from '../src/game/types.ts';
import { buildNoMercyDeck, noMercyAdapter } from '../src/game/nomercy.ts';
import { assertConservation, deserializeGame, serializeGame } from '../src/game/core.ts';
import { chooseBotAction } from '../src/game/bot.ts';

type Spec = Partial<CardFace>;
const n = (color: CardFace['color'], value: number): Spec => ({ color, kind: 'number', value });
const w = (kind: string): Spec => ({ color: 'wild', kind });
function setup(hands: Spec[][], top: Spec = n('red', 8), deckTop: Spec[] = []): GameState {
  const state = noMercyAdapter.create({ seed: 'no-mercy-regression', players: hands.length, dealer: hands.length - 1 });
  const pool = [...state.deck, ...state.discard, ...state.players.flatMap(p => p.hand)];
  function take(spec: Spec): Card {
    const index = pool.findIndex(c => Object.entries(spec).every(([key, value]) => c.face[key as keyof CardFace] === value));
    assert.ok(index >= 0, `Fixture cannot find ${JSON.stringify(spec)}`); return pool.splice(index, 1)[0];
  }
  state.players.forEach((p, i) => { p.hand = hands[i].map(take); p.unoDeclared = false; p.eliminated = false; });
  state.discard = [take(top)]; const next = deckTop.map(take); state.deck = [...pool, ...next.reverse()];
  state.removed = []; state.current = 0; state.direction = 1; state.activeColor = top.color as GameState['activeColor'];
  state.phase = 'turn'; state.pending = null; state.drawnCardId = null; state.unoWindow = null; state.unoWindows = [];
  state.winner = null; state.roundScore = 0; state.revision = 0; state.emptyPasses = 0; state.logs = [];
  state.stats = { turns: 0, played: hands.map(() => 0), drawn: hands.map(() => 0), challenges: hands.map(() => 0), catches: hands.map(() => 0), reshuffles: 0 };
  assertConservation(state, 168); return state;
}
function apply(state: GameState, action: GameAction): GameState {
  const before = JSON.stringify(state), result = noMercyAdapter.act(state, action);
  assert.equal(result.error, undefined, result.error); assert.equal(JSON.stringify(state), before);
  assertConservation(result.state, 168); return result.state;
}
function play(state: GameState, index = 0, extra: Partial<Extract<GameAction, { type: 'play' }>> = {}): GameState {
  return apply(state, { type: 'play', player: state.current, cardId: state.players[state.current].hand[index].id, ...extra });
}
test('No Mercy disclosed168 web deck has all mechanisms and no duplicate cards', () => {
  const deck = buildNoMercyDeck(); assert.equal(deck.length, 168); assert.equal(new Set(deck.map(c => c.id)).size, 168);
  assert.equal(deck.filter(c => c.face.kind === 'number').length, 80);
  assert.equal(deck.filter(c => c.face.kind !== 'number' && c.face.color !== 'wild').length, 72);
  assert.equal(deck.filter(c => c.face.color === 'wild').length, 16);
  assert.throws(() => noMercyAdapter.create({ seed: 1, players: 7 }));
});
test('No Mercy opening skips action cards and does not activate opening0/7', () => {
  for (let seed = 0; seed < 60; seed++) {
    const state = noMercyAdapter.create({ seed, players: 6, dealer: 5 });
    assert.equal(state.discard.at(-1)!.face.kind, 'number'); assert.equal(state.current, 0);
    assert.ok(state.players.every(p => p.hand.length === 7)); assertConservation(state, 168);
  }
});
test('Stacking compares last penalty, ignores color, adds total, rejects smaller draw', () => {
  let state = setup([[{ color: 'red', kind: 'draw4' }, n('blue', 2)], [w('wild6'), { color: 'red', kind: 'draw2' }, n('green', 3)], [w('wild10'), n('blue', 3)], [n('yellow', 2)]]);
  state = play(state); assert.equal(state.pending?.amount, 4); assert.equal(state.current, 1);
  const small = state.players[1].hand.find(c => c.face.kind === 'draw2')!;
  assert.ok(noMercyAdapter.act(state, { type: 'play', player: 1, cardId: small.id }).error);
  state = play(state, 0, { color: 'green' }); assert.equal(state.pending?.amount, 10); assert.equal(state.pending?.lastAmount, 6);
  state = play(state, 0, { color: 'blue' }); assert.equal(state.pending?.amount, 20); assert.equal(state.current, 3);
  state = apply(state, { type: 'accept', player: 3 });
  assert.equal(state.players[3].hand.length, 21); assert.equal(state.current, 0); assert.equal(state.pending, null);
});
test('25+ elimination removes hand until reshuffle and survivor receives250 bonus', () => {
  let state = setup([[{ color: 'red', kind: 'draw2' }, n('blue', 2)], Array.from({ length: 24 }, () => ({ kind: 'number' }))], n('blue', 8));
  state.activeColor = 'red'; state = play(state); state = apply(state, { type: 'accept', player: 1 });
  assert.equal(state.players[1].eliminated, true); assert.equal(state.players[1].hand.length, 0); assert.equal(state.removed.length, 26);
  assert.equal(state.winner, 0); assert.equal(state.roundScore, 250);
});
test('Ordinary draws continue until playable; drawn card is mandatory and pass is forbidden', () => {
  let state = setup([[n('blue', 4)], [n('green', 4)], [n('blue', 3)], [n('yellow', 6)]], n('red', 8), [n('green', 1), n('yellow', 2), n('red', 3)]);
  state = apply(state, { type: 'draw', player: 0 });
  assert.equal(state.players[0].hand.length, 4); assert.equal(state.phase, 'drawn');
  assert.equal(state.players[0].hand.find(c => c.id === state.drawnCardId)!.face.value, 3);
  assert.equal(noMercyAdapter.view(state, 0).canPass, false);
  assert.ok(noMercyAdapter.act(state, { type: 'pass', player: 0 }).error);
  assert.ok(noMercyAdapter.act(state, { type: 'play', player: 0, cardId: state.players[0].hand[0].id }).error);
  state = play(state, 3); assert.equal(state.current, 1);
});
test('No Mercy disallows voluntary draw when already holding a playable card', () => {
  const state = setup([[n('red', 4)], [n('blue', 4)]]);
  assert.equal(noMercyAdapter.view(state, 0).canDraw, false);
  assert.ok(noMercyAdapter.act(state, { type: 'draw', player: 0 }).error);
});
test('Draw-until-playable eliminates immediately on the25th card before a playable card could be used', () => {
  const hand = buildNoMercyDeck().filter(c => c.face.kind === 'number' && c.face.color !== 'red' && c.face.value !== 8).slice(0, 24).map(c => ({ ...c.face }));
  let state = setup([hand, [n('blue', 4)]], n('red', 8), [n('red', 3)]);
  state = apply(state, { type: 'draw', player: 0 });
  assert.equal(state.players[0].eliminated, true); assert.equal(state.removed.length, 25); assert.equal(state.winner, 1);
});
test('7 swaps hands and 0 rotates only living seats', () => {
  let state = setup([[n('red', 7), n('blue', 4)], [n('green', 4), n('green', 5), n('green', 6)], [n('blue', 3)], [n('yellow', 6)]]);
  const other = state.players[1].hand.map(c => c.id);
  state = play(state, 0, { target: 1 }); assert.deepEqual(state.players[0].hand.map(c => c.id), other); assert.equal(state.players[1].hand.length, 1);
  state = setup([[n('red', 0), n('blue', 4)], [n('green', 4), n('green', 5)], [n('blue', 3)], [n('yellow', 6)]]);
  state.removed.push(...state.players[2].hand); state.players[2].hand = []; state.players[2].eliminated = true;
  const former = state.players.map(p => p.hand.map(c => c.id));
  state = play(state);
  assert.deepEqual(state.players[1].hand.map(c => c.id), former[0].slice(1));
  assert.deepEqual(state.players[3].hand.map(c => c.id), former[1]);
  assert.deepEqual(state.players[0].hand.map(c => c.id), former[3]);
  assert.equal(state.players[2].hand.length, 0);
});
test('Final7 follows disclosed action-first swap policy, awarding resulting empty target', () => {
  let state = setup([[n('red', 7)], [n('blue', 4), n('green', 4)], [n('blue', 3)]]);
  state = play(state, 0, { target: 1 }); assert.equal(state.winner, 1); assert.equal(state.players[0].hand.length, 2);
});
test('Discard All removes same-color cards under itself and preserves top identity', () => {
  let state = setup([[{ color: 'red', kind: 'discard-all' }, n('red', 1), n('red', 2), n('blue', 3)], [n('green', 4)], [n('blue', 4)]]);
  const id = state.players[0].hand[0].id;
  state = play(state);
  assert.equal(state.players[0].hand.length, 1); assert.equal(state.discard.at(-1)!.id, id);
  assert.deepEqual(state.discard.slice(-3, -1).map(c => c.face.value), [1, 2]);
});
test('Wild Reverse+4 with two living players penalizes actor; a stack can send it back', () => {
  let state = setup([[w('wild-reverse4'), { color: 'blue', kind: 'draw4' }, n('blue', 3)], [n('green', 4)]]);
  state = play(state, 0, { color: 'blue' }); assert.equal(state.current, 0); assert.equal(state.direction, -1);
  state = play(state); assert.equal(state.pending?.amount, 8); assert.equal(state.current, 1);
  state = apply(state, { type: 'accept', player: 1 }); assert.equal(state.players[1].hand.length, 9); assert.equal(state.current, 0);
});
test('Final Wild Reverse+4 in two-player game makes actor draw and prevents premature victory', () => {
  let state = setup([[w('wild-reverse4')], [n('green', 4)]]);
  state = play(state, 0, { color: 'blue' }); assert.equal(state.winner, null); assert.equal(state.current, 0);
  state = apply(state, { type: 'accept', player: 0 }); assert.equal(state.winner, null); assert.equal(state.players[0].hand.length, 4); assert.equal(state.current, 1);
});
test('Roulette victim chooses color, Wild cards do not count, revealed faces are public', () => {
  let state = setup([[w('roulette'), n('blue', 2)], [n('green', 4)], [n('blue', 4)]], n('red', 8), [w('wild10'), n('blue', 1), n('red', 3)]);
  state = play(state); assert.equal(state.phase, 'choose-color'); assert.equal(state.current, 1);
  assert.ok(noMercyAdapter.act(state, { type: 'choose-color', player: 0, color: 'red' }).error);
  state = apply(state, { type: 'choose-color', player: 1, color: 'red' });
  assert.equal(state.players[1].hand.length, 4); assert.equal(state.current, 2); assert.equal(state.activeColor, 'red');
  const reveals = noMercyAdapter.view(state, 2).logs.filter(l => l.kind === 'reveal');
  assert.equal(reveals.length, 3); assert.deepEqual(reveals.map(l => l.card?.color), ['wild', 'blue', 'red']);
});
test('No Mercy never offers Wild challenge and exposes only safe stack metadata', () => {
  let state = setup([[w('wild6'), n('red', 2)], [n('green', 4)], [n('blue', 4)]]);
  state = play(state, 0, { color: 'blue' }); const view = noMercyAdapter.view(state, 1);
  assert.equal(view.canChallenge, false); assert.equal(view.canAccept, true);
  assert.equal('finisher' in view.pending!, false); assert.equal('guilty' in view.pending!, false);
  assert.ok(noMercyAdapter.act(state, { type: 'challenge', player: 1 }).error);
});
test('Stack resolution remembers earliest empty hand instead of lowest seat index', () => {
  let state = setup([[w('wild10')], [n('green', 4)], [{ color: 'red', kind: 'draw2' }]], n('red', 8));
  state.current = 2; state = play(state); assert.equal(state.pending?.finisher, 2); assert.equal(state.current, 0);
  state = play(state, 0, { color: 'green' }); assert.equal(state.pending?.finisher, 2); assert.equal(state.current, 1);
  state = apply(state, { type: 'accept', player: 1 }); assert.equal(state.winner, 2);
});
test('Eliminated cards only return at recycle and are conserved', () => {
  let state = setup([[n('blue', 4)], [n('green', 4)], [n('yellow', 4)]], n('red', 8));
  const retired = state.players[2].hand[0].id;
  state.removed = [...state.players[2].hand]; state.players[2].hand = []; state.players[2].eliminated = true;
  const top = state.discard[0]; state.discard = [...state.deck, top]; state.deck = [];
  state = apply(state, { type: 'draw', player: 0 });
  assert.equal(state.removed.length, 0); assert.ok([...state.deck, ...state.players.flatMap(p => p.hand)].some(c => c.id === retired));
  assert.equal(state.discard.at(-1)!.id, top.id); assert.equal(state.stats.reshuffles, 1);
});
test('No Mercy stack/roulette serialize with exact authority state and restore', () => {
  let state = setup([[w('wild6'), n('red', 2)], [n('green', 4)], [n('blue', 4)]]);
  state = play(state, 0, { color: 'blue' }); assert.deepEqual(deserializeGame(serializeGame(state)), state);
  state = setup([[w('roulette'), n('red', 2)], [n('green', 4)], [n('blue', 4)]]);
  state = play(state); assert.deepEqual(deserializeGame(serializeGame(state)), state);
});
test('No Mercy:120 seeded rounds naturally finish, conserve168 and replay after restore', () => {
  for (const players of [2, 4, 6]) for (let seed = 0; seed < 40; seed++) {
    let state = noMercyAdapter.create({ seed: `no-mercy-${players}-${seed}`, players });
    const initial = structuredClone(state), actions: GameAction[] = [];
    for (let step = 0; step < 12000 && state.phase !== 'round-over' && state.phase !== 'stalled'; step++) {
      const action = chooseBotAction(noMercyAdapter.view(state, state.current), seed % 3 === 0 ? 'easy' : seed % 3 === 1 ? 'normal' : 'hard');
      assert.ok(action, `No action at ${state.phase}`);
      state = apply(state, action!); actions.push(action!);
      if (step === 11) state = deserializeGame(serializeGame(state));
    }
    assert.equal(state.phase, 'round-over', `Unfinished ${players}seats seed${seed}`);
    if (seed === 0) { let replay = initial; for (const action of actions) replay = noMercyAdapter.act(replay, action).state; assert.deepEqual(replay, state); }
  }
});
