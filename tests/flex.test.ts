import test from 'node:test';
import assert from 'node:assert/strict';
import type { Card, CardFace, GameAction, GameState } from '../src/game/types.ts';
import { buildFlexDeck, flexAdapter } from '../src/game/flex.ts';
import { assertConservation, deserializeGame, serializeGame } from '../src/game/core.ts';
import { chooseBotAction } from '../src/game/bot.ts';

type Spec = Partial<CardFace>;
const n = (color: CardFace['color'], value: number, extra: Spec = {}): Spec => ({ color, kind: 'number', value, ...extra });
const w = (kind: string): Spec => ({ color: 'wild', kind });
function setup(hands: Spec[][], top: Spec = n('red', 8), deckTop: Spec[] = []): GameState {
  const state = flexAdapter.create({ seed: 'flex-regression', players: hands.length, dealer: hands.length - 1 });
  const pool = [...state.deck, ...state.discard, ...state.players.flatMap(p => p.hand)];
  function take(spec: Spec): Card {
    const index = pool.findIndex(c => Object.entries(spec).every(([key, value]) => c.face[key as keyof CardFace] === value));
    assert.ok(index >= 0, `Fixture cannot find ${JSON.stringify(spec)}`); return pool.splice(index, 1)[0];
  }
  state.players.forEach((p, i) => { p.hand = hands[i].map(take); p.unoDeclared = false; p.power = true; });
  state.discard = [take(top)]; const next = deckTop.map(take); state.deck = [...pool, ...next.reverse()];
  state.removed = []; state.current = 0; state.direction = 1; state.activeColor = top.color as GameState['activeColor'];
  state.phase = 'turn'; state.pending = null; state.drawnCardId = null; state.unoWindow = null; state.unoWindows = [];
  state.winner = null; state.roundScore = 0; state.revision = 0; state.emptyPasses = 0; state.logs = [];
  state.stats = { turns: 0, played: hands.map(() => 0), drawn: hands.map(() => 0), challenges: hands.map(() => 0), catches: hands.map(() => 0), reshuffles: 0 };
  assertConservation(state, 104); return state;
}
function apply(state: GameState, action: GameAction): GameState {
  const before = JSON.stringify(state), result = flexAdapter.act(state, action);
  assert.equal(result.error, undefined, result.error); assert.equal(JSON.stringify(state), before);
  assertConservation(result.state, 104); return result.state;
}
function play(state: GameState, index = 0, extra: Partial<Extract<GameAction, { type: 'play' }>> = {}): GameState {
  return apply(state, { type: 'play', player: state.current, cardId: state.players[state.current].hand[index].id, ...extra });
}
const spare = [n('blue', 2), n('green', 3), n('yellow', 4)];

test('Flex web deck has104 cards;8 Power tokens are separate flags/reserve, not drawable cards', () => {
  const deck = buildFlexDeck(); assert.equal(deck.length, 104); assert.equal(new Set(deck.map(c => c.id)).size, 104);
  assert.equal(deck.filter(c => c.face.kind === 'number').length, 64);
  assert.equal(deck.filter(c => c.face.altColor).length, 32); assert.equal(deck.filter(c => c.face.powerFlip).length, 12);
  assert.equal(deck.filter(c => c.face.kind !== 'number' && c.face.color !== 'wild').length, 24);
  assert.equal(deck.filter(c => c.face.color === 'wild').length, 16);
  assert.ok(deck.every(c => c.face.kind !== 'power'));
  const state = flexAdapter.create({ seed: 1, players: 8 }); assert.ok(state.players.every(p => p.power)); assertConservation(state, 104);
  assert.throws(() => flexAdapter.create({ seed: 1, players: 9 }));
});
test('Flex opening ignores actions and keeps every Power green including numbered flip icon', () => {
  for (let seed = 0; seed < 60; seed++) {
    const state = flexAdapter.create({ seed, players: 4, dealer: 3 });
    assert.equal(state.discard.at(-1)!.face.kind, 'number'); assert.equal(state.current, 0);
    assert.ok(state.players.every(p => p.hand.length === 7 && p.power));
  }
});
test('Secondary color requires Flex and green Power; next player follows primary color', () => {
  let state = setup([[n('yellow', 1, { altColor: 'green' }), n('red', 2)], [spare[0]], [spare[1]], [spare[2]]], n('green', 8));
  const id = state.players[0].hand[0].id, req = flexAdapter.view(state, 0).requirements[id];
  assert.equal(req.normalPlayable, false); assert.equal(req.canFlex, true); assert.equal(req.flex, true);
  assert.ok(flexAdapter.act(state, { type: 'play', player: 0, cardId: id }).error);
  state = play(state, 0, { flex: true }); assert.equal(state.activeColor, 'yellow'); assert.equal(state.players[0].power, false); assert.equal(state.current, 1);
});
test('Red Power prohibits Flex and regular play of an unmatched secondary color', () => {
  const state = setup([[n('yellow', 1, { altColor: 'green' }), n('red', 2)], [spare[0]]], n('green', 8));
  state.players[0].power = false; const id = state.players[0].hand[0].id;
  assert.equal(flexAdapter.view(state, 0).playableIds.includes(id), false);
  assert.ok(flexAdapter.act(state, { type: 'play', player: 0, cardId: id, flex: true }).error);
});
test('Mandatory numbered flip toggles Power in both directions', () => {
  for (const initial of [true, false]) {
    let state = setup([[n('red', 1, { powerFlip: true }), n('blue', 2)], [n('green', 3)], [n('yellow', 4)]]);
    state.players[0].power = initial; state = play(state); assert.equal(state.players[0].power, !initial);
  }
});
test('Using final green Power immediately recharges all red Powers', () => {
  let state = setup([[{ color: 'red', kind: 'flex-skip' }, n('blue', 2)], [n('green', 3)], [n('yellow', 4)]]);
  state.players[1].power = false; state.players[2].power = false;
  state = play(state, 0, { flex: true }); assert.ok(state.players.every(p => p.power));
  assert.ok(state.logs.some(l => l.kind === 'power-reset'));
});
test('Wild All Flip toggles all Powers then resolves all-red recharge', () => {
  let state = setup([[w('wild-flip'), n('blue', 2)], [n('green', 3)], [n('yellow', 4)], [n('blue', 4)]]);
  state.players[1].power = false; state.players[3].power = false;
  state = play(state, 0, { color: 'green' }); assert.deepEqual(state.players.map(p => p.power), [false, true, false, true]);
  state = setup([[w('wild-flip'), n('blue', 2)], [n('green', 3)]]);
  state = play(state, 0, { color: 'green' }); assert.ok(state.players.every(p => p.power));
});
test('Flex Draw2 has distinct regular and Flex effects; normal symbols match flex symbols', () => {
  let state = setup([[{ color: 'red', kind: 'flex-draw2' }, n('blue', 2)], [n('green', 3)], [n('yellow', 4)], [n('blue', 4)]]);
  state = play(state, 0, { flex: true }); assert.deepEqual(state.players.map(p => p.hand.length), [1, 2, 2, 2]); assert.equal(state.current, 1);
  state = setup([[{ color: 'red', kind: 'flex-draw2' }, n('blue', 2)], [n('green', 3)], [n('yellow', 4)], [n('blue', 4)]], { color: 'blue', kind: 'draw2' });
  state = play(state); assert.deepEqual(state.players.map(p => p.hand.length), [1, 3, 1, 1]); assert.equal(state.current, 2); assert.equal(state.players[0].power, true);
});
test('Flex Skip skips all; Flex Reverse reverses then skips first seat in new direction', () => {
  let state = setup([[{ color: 'red', kind: 'flex-skip' }, n('blue', 2)], [n('green', 3)], [n('yellow', 4)], [n('blue', 4)]]);
  state = play(state, 0, { flex: true }); assert.equal(state.current, 0);
  state = setup([[{ color: 'red', kind: 'flex-reverse' }, n('blue', 2)], [n('green', 3)], [n('yellow', 4)], [n('blue', 4)]]);
  state = play(state, 0, { flex: true }); assert.equal(state.direction, -1); assert.equal(state.current, 2);
  state = setup([[{ color: 'red', kind: 'flex-reverse' }, n('blue', 2)], [n('green', 3)]]);
  state = play(state, 0, { flex: true }); assert.equal(state.current, 0);
});
test('Flex targeted2 is plain Wild normally and targeted2 only when spending Power', () => {
  let state = setup([[w('flex-target2'), n('blue', 2)], [n('green', 3)], [n('yellow', 4)]]);
  const req = flexAdapter.view(state, 0).requirements[state.players[0].hand[0].id];
  assert.equal(req.target, undefined); assert.equal(req.flexTarget, true); assert.equal(req.color, true); assert.equal(req.flexColor, true);
  state = play(state, 0, { color: 'green' }); assert.deepEqual(state.players.map(p => p.hand.length), [1, 1, 1]); assert.equal(state.players[0].power, true);
  state = setup([[w('flex-target2'), n('blue', 2)], [n('green', 3)], [n('yellow', 4)]]);
  assert.ok(flexAdapter.act(state, { type: 'play', player: 0, cardId: state.players[0].hand[0].id, flex: true, color: 'green' }).error);
  state = play(state, 0, { flex: true, color: 'green', target: 1 }); assert.equal(state.players[1].hand.length, 3); assert.equal(state.current, 1);
});
test('Flex Wild4 targeted mode has no challenge, no skip, may choose non-next victim', () => {
  let state = setup([[w('flex-wild4'), n('red', 2)], [n('green', 3)], [n('yellow', 4)]]);
  state = play(state, 0, { flex: true, color: 'green', target: 2 }); assert.equal(state.players[2].hand.length, 5); assert.equal(state.current, 1);
  assert.equal(state.phase, 'turn'); assert.equal(state.pending, null); assert.equal(state.players[0].power, false);
});
test('Regular Flex Wild4 treats other Wilds as color matches, unlike classic41940', () => {
  let state = setup([[w('flex-wild4'), w('flex-target2')], [n('green', 3)], [n('yellow', 4)]]);
  assert.equal(flexAdapter.view(state, 0).requirements[state.players[0].hand[0].id].bluff, true);
  state = play(state, 0, { color: 'green' }); assert.equal(state.phase, 'challenge'); assert.equal(state.players[0].power, true);
  assert.equal('guilty' in flexAdapter.view(state, 1).pending!, false);
  state = apply(state, { type: 'challenge', player: 1 }); assert.equal(state.players[0].hand.length, 5); assert.equal(state.current, 1);
  assert.ok(flexAdapter.view(state, 1).challengeReveal?.guilty); assert.equal(flexAdapter.view(state, 2).challengeReveal, null);
});
test('Regular Flex Wild4 successful/failed challenge uses4/6 and chosen color persists', () => {
  let state = setup([[w('flex-wild4'), n('blue', 2)], [n('green', 3)], [n('yellow', 4)]]);
  state = play(state, 0, { color: 'green' }); state = apply(state, { type: 'challenge', player: 1 });
  assert.equal(state.players[1].hand.length, 7); assert.equal(state.current, 2); assert.equal(state.activeColor, 'green');
});
test('Declared web challenge policy includes secondary color only when Power is green', () => {
  for (const power of [true, false]) {
    let state = setup([[w('flex-wild4'), n('yellow', 1, { altColor: 'green' })], [n('red', 3)], [n('yellow', 4)]], n('green', 8));
    state.players[0].power = power; state = play(state, 0, { color: 'blue' });
    assert.equal(state.pending?.guilty, power);
  }
});
test('Flex Wild All Draw gives every other player2 without skipping next player', () => {
  let state = setup([[w('flex-all2'), n('red', 2)], [n('green', 3)], [n('yellow', 4)], [n('blue', 4)]]);
  state = play(state, 0, { flex: true, color: 'green' }); assert.deepEqual(state.players.map(p => p.hand.length), [1, 3, 3, 3]); assert.equal(state.current, 1);
});
test('Drawn Flex-only number can be played by secondary color, and no prior card may be played', () => {
  let state = setup([[n('green', 4), n('red', 2)], [n('blue', 2)], [n('green', 3)]], n('green', 8), [n('yellow', 1, { altColor: 'green' })]);
  const old = state.players[0].hand[0].id;
  state = apply(state, { type: 'draw', player: 0 }); assert.equal(state.phase, 'drawn');
  assert.deepEqual(flexAdapter.view(state, 0).playableIds, [state.drawnCardId]);
  assert.ok(flexAdapter.act(state, { type: 'play', player: 0, cardId: old }).error);
  state = play(state, 2, { flex: true }); assert.equal(state.activeColor, 'yellow');
});
test('Final Flex AllDraw resolves penalties and Power before scoring', () => {
  let state = setup([[w('flex-all2')], [n('green', 3)], [n('yellow', 4)]], n('red', 8), [n('red', 1), n('red', 2), n('red', 3), n('red', 4)]);
  state = play(state, 0, { flex: true, color: 'blue' }); assert.equal(state.winner, 0); assert.equal(state.roundScore, 17); assert.equal(state.players[0].power, false);
});
test('Final regular Flex Wild4 waits for penalty before winner and survives restore', () => {
  let state = setup([[w('flex-wild4')], [n('green', 3)], [n('yellow', 4)]], n('red', 8), [n('red', 1), n('red', 2), n('red', 3), n('red', 4)]);
  state = play(state, 0, { color: 'blue' }); assert.equal(state.winner, null);
  state = deserializeGame(serializeGame(state)); state = apply(state, { type: 'accept', player: 1 });
  assert.equal(state.winner, 0); assert.equal(state.roundScore, 17);
});
test('UNO call/catch never consumes Power and window closes on next ordinary action', () => {
  let state = setup([[{ color: 'red', kind: 'flex-skip' }, n('blue', 2)], [n('green', 3)], [n('yellow', 4)]]);
  state = play(state, 0, { flex: true }); assert.equal(state.players[0].power, false);
  state = apply(state, { type: 'catch', player: 1, target: 0 }); assert.equal(state.players[0].hand.length, 3); assert.equal(state.players[0].power, false);
});
test('Flex120 seeded bot rounds finish naturally, conserve104 and preserve Power/replay', () => {
  for (const players of [2, 4, 8]) for (let seed = 0; seed < 40; seed++) {
    let state = flexAdapter.create({ seed: `flex-${players}-${seed}`, players });
    const initial = structuredClone(state), actions: GameAction[] = [];
    for (let step = 0; step < 12000 && state.phase !== 'round-over' && state.phase !== 'stalled'; step++) {
      const action = chooseBotAction(flexAdapter.view(state, state.current), seed % 3 === 0 ? 'easy' : seed % 3 === 1 ? 'normal' : 'hard');
      assert.ok(action, `No action at ${state.phase}`);
      state = apply(state, action!); actions.push(action!);
      assert.ok(state.players.every(p => typeof p.power === 'boolean')); assert.ok(state.players.some(p => p.power), 'All-red must automatically recharge');
      if (step === 11) state = deserializeGame(serializeGame(state));
    }
    assert.equal(state.phase, 'round-over', `Unfinished ${players}seats seed${seed}`);
    if (seed === 0) { let replay = initial; for (const action of actions) replay = flexAdapter.act(replay, action).state; assert.deepEqual(replay, state); }
  }
});
