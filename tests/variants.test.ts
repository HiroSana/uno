import test from 'node:test';
import assert from 'node:assert/strict';
import type { Card, CardFace, EngineAdapter, GameAction, GameState } from '../src/game/types.ts';
import { allWildAdapter, allWildScore, buildAllWildDeck } from '../src/game/allwild.ts';
import { buildFlipDeck, flipAdapter, flipScore } from '../src/game/flip.ts';
import { buildExpressDeck, expressAdapter } from '../src/game/express.ts';
import { assertConservation, deserializeGame, faceOf, serializeGame } from '../src/game/core.ts';
import { chooseBotAction } from '../src/game/bot.ts';

type Spec = Partial<CardFace>;
const num = (color: CardFace['color'], value: number): Spec => ({ color, kind: 'number', value });
const wild = (kind = 'wild'): Spec => ({ color: 'wild', kind });
function fixture(adapter: EngineAdapter, hands: Spec[][], top: Spec, options: { side?: 'light' | 'dark'; deckTop?: Spec[]; oldDiscards?: Spec[] } = {}): GameState {
  const state = adapter.create({ seed: 'regression-fixture', players: hands.length, dealer: hands.length - 1 });
  state.side = options.side ?? 'light';
  const pool = [...state.deck, ...state.discard, ...state.removed, ...state.players.flatMap(p => p.hand)];
  function take(spec: Spec): Card {
    const at = pool.findIndex(c => Object.entries(spec).every(([key, value]) => faceOf(state, c)[key as keyof CardFace] === value));
    assert.ok(at >= 0, `Fixture cannot find ${JSON.stringify(spec)}`);
    return pool.splice(at, 1)[0];
  }
  state.players.forEach((player, i) => { player.hand = hands[i].map(take); player.unoDeclared = false; });
  state.discard = [...(options.oldDiscards ?? []), top].map(take);
  const nextCards = (options.deckTop ?? []).map(take);
  state.deck = [...pool, ...nextCards.reverse()];
  state.removed = [];
  state.current = 0; state.direction = 1; state.phase = 'turn'; state.pending = null;
  state.drawnCardId = null; state.unoWindow = null; state.unoWindows = [];
  state.privateReveal = null; state.winner = null; state.roundScore = 0;
  state.revision = 0; state.emptyPasses = 0; state.logs = [];
  state.activeColor = top.color !== 'wild' ? top.color as GameState['activeColor'] : state.side === 'dark' ? 'pink' : 'red';
  state.stats = { turns: 0, played: hands.map(() => 0), drawn: hands.map(() => 0), challenges: hands.map(() => 0), catches: hands.map(() => 0), reshuffles: 0 };
  assertConservation(state, state.mode === 'express' ? 56 : 112);
  return state;
}
function run(adapter: EngineAdapter, state: GameState, action: GameAction): GameState {
  const before = JSON.stringify(state), result = adapter.act(state, action);
  assert.equal(result.error, undefined, result.error);
  assert.equal(JSON.stringify(state), before, 'Reducer must never mutate input');
  assertConservation(result.state, state.mode === 'express' ? 56 : 112);
  return result.state;
}
function play(adapter: EngineAdapter, state: GameState, index = 0, extra: Partial<Extract<GameAction, { type: 'play' }>> = {}): GameState {
  return run(adapter, state, { type: 'play', player: state.current, cardId: state.players[state.current].hand[index].id, ...extra });
}

test('All Wild disclosed web deck has 112 unique cards and all 8 kinds', () => {
  const deck = buildAllWildDeck(); assert.equal(deck.length, 112); assert.equal(new Set(deck.map(c => c.id)).size, 112);
  assert.equal(deck.filter(c => c.face.kind === 'wild').length, 56);
  for (const kind of ['reverse', 'skip', 'skip2', 'draw2', 'wild4', 'targeted2', 'swap']) assert.equal(deck.filter(c => c.face.kind === kind).length, 8);
});
test('All Wild ignores action on opening discard', () => {
  for (let seed = 0; seed < 80; seed++) {
    const state = allWildAdapter.create({ seed, players: 4, dealer: 3 });
    assert.deepEqual(state.players.map(p => p.hand.length), [7, 7, 7, 7]);
    assert.equal(state.current, 0); assert.equal(state.direction, 1); assert.equal(state.phase, 'turn');
  }
});
test('All Wild targeted draw does not skip the target, but regular +2 does', () => {
  let state = fixture(allWildAdapter, [[wild('targeted2'), wild()], [wild()], [wild()], [wild()]], wild());
  state = play(allWildAdapter, state, 0, { target: 1, uno: true });
  assert.equal(state.players[1].hand.length, 3); assert.equal(state.current, 1);
  state = fixture(allWildAdapter, [[wild('draw2'), wild()], [wild()], [wild()], [wild()]], wild());
  state = play(allWildAdapter, state, 0, { uno: true });
  assert.equal(state.players[1].hand.length, 3); assert.equal(state.current, 2);
});
test('All Wild +4 resolves directly without classic challenge', () => {
  let state = fixture(allWildAdapter, [[wild('wild4'), wild()], [wild()], [wild()], [wild()]], wild());
  state = play(allWildAdapter, state); assert.equal(state.players[1].hand.length, 5);
  assert.equal(state.current, 2); assert.equal(state.phase, 'turn'); assert.equal(state.pending, null);
});
test('All Wild Skip Two skips two logical turns, including own turn in two-seat adaptation', () => {
  for (const seats of [2, 3, 4]) {
    let state = fixture(allWildAdapter, [[wild('skip2'), wild()], ...Array.from({ length: seats - 1 }, () => [wild()])], wild());
    state = play(allWildAdapter, state); assert.equal(state.current, 3 % seats);
  }
});
test('All Wild final draw action is resolved before scoring', () => {
  let state = fixture(allWildAdapter, [[wild('draw2')], [wild()], [wild()], [wild()]], wild(), { deckTop: [wild(), wild()] });
  state = play(allWildAdapter, state);
  assert.equal(state.winner, 0); assert.equal(state.players[1].hand.length, 3); assert.equal(state.roundScore, 100);
});
test('Forced Swap needs a valid target and final-swap policy checks empty hands after swapping', () => {
  const state = fixture(allWildAdapter, [[wild('swap')], [wild(), wild()], [wild()], [wild()]], wild());
  const rejected = allWildAdapter.act(state, { type: 'play', player: 0, cardId: state.players[0].hand[0].id, target: 0 });
  assert.equal(rejected.state, state); assert.ok(rejected.error);
  const after = play(allWildAdapter, state, 0, { target: 1 });
  assert.equal(after.players[0].hand.length, 2); assert.equal(after.players[1].hand.length, 0); assert.equal(after.winner, 1);
});
test('Forced Swap opens two independent UNO windows and allows calls/catches off turn', () => {
  let state = fixture(allWildAdapter, [[wild('swap'), wild()], [wild()], [wild()], [wild()]], wild());
  state = play(allWildAdapter, state, 0, { target: 1 });
  assert.deepEqual(allWildAdapter.view(state, 2).catchable, [0, 1]);
  state = run(allWildAdapter, state, { type: 'uno', player: 0 });
  assert.deepEqual(allWildAdapter.view(state, 2).catchable, [1]);
  state = run(allWildAdapter, state, { type: 'catch', player: 2, target: 1 });
  assert.equal(state.players[1].hand.length, 3); assert.equal(state.current, 1);
});
test('All Wild voluntary draw only permits the newly drawn card', () => {
  let state = fixture(allWildAdapter, [[wild(), wild()], [wild()], [wild()], [wild()]], wild());
  const originalId = state.players[0].hand[0].id;
  state = run(allWildAdapter, state, { type: 'draw', player: 0 });
  assert.deepEqual(allWildAdapter.view(state, 0).playableIds, [state.drawnCardId]);
  assert.ok(allWildAdapter.act(state, { type: 'play', player: 0, cardId: originalId }).error);
  state = run(allWildAdapter, state, { type: 'pass', player: 0 }); assert.equal(state.current, 1);
});
test('UNO window closes on the next player starting their ordinary turn', () => {
  let state = fixture(allWildAdapter, [[wild(), wild()], [wild(), wild()], [wild()], [wild()]], wild());
  state = play(allWildAdapter, state);
  assert.deepEqual(allWildAdapter.view(state, 2).catchable, [0]);
  state = run(allWildAdapter, state, { type: 'draw', player: 1 });
  assert.equal(allWildAdapter.view(state, 2).catchable.length, 0);
  assert.ok(allWildAdapter.act(state, { type: 'catch', player: 2, target: 0 }).error);
});
test('Malformed external actions are rejected immutably instead of throwing', () => {
  for (const adapter of [allWildAdapter, flipAdapter]) {
    const state = adapter.create({ seed: 'malformed-action', players: 4 });
    for (const bad of [null, {}, { type: 'uno', player: '__proto__' }, { type: 'catch', player: 0, target: '__proto__' }]) {
      const result = adapter.act(state, bad as unknown as GameAction);
      assert.equal(result.state, state); assert.ok(result.error);
    }
  }
});

test('Flip side distributions exactly match GDR44 and seeded pairing is reproducible', () => {
  const deck = buildFlipDeck('one'); assert.equal(deck.length, 112);
  assert.deepEqual(deck, buildFlipDeck('one')); assert.notDeepEqual(deck, buildFlipDeck('two'));
  for (const [field, colors, drawKind, skipKind, wildKind] of [
    ['face', ['red', 'yellow', 'green', 'blue'], 'draw1', 'skip', 'wild2'],
    ['back', ['pink', 'teal', 'orange', 'purple'], 'draw5', 'skip-all', 'wild-color'],
  ] as const) {
    const faces = deck.map(c => c[field]!);
    for (const color of colors) {
      for (let value = 1; value <= 9; value++) assert.equal(faces.filter(f => f.color === color && f.kind === 'number' && f.value === value).length, 2);
      for (const kind of [drawKind, 'reverse', skipKind, 'flip']) assert.equal(faces.filter(f => f.color === color && f.kind === kind).length, 2);
    }
    assert.equal(faces.filter(f => f.kind === 'wild').length, 4); assert.equal(faces.filter(f => f.kind === wildKind).length, 4);
  }
});
test('Flip reverses both piles and uses previously bottom discard as the new active top', () => {
  let state = fixture(flipAdapter, [[{ color: 'red', kind: 'flip' }, num('blue', 4)], [num('green', 4)], [num('yellow', 7)], [num('blue', 3)]], num('red', 8), { oldDiscards: [num('green', 2), num('blue', 2)] });
  const previousDeck = state.deck.map(c => c.id), previousDiscard = state.discard.map(c => c.id), playedId = state.players[0].hand[0].id;
  state = play(flipAdapter, state);
  assert.equal(state.side, 'dark'); assert.deepEqual(state.deck.map(c => c.id), previousDeck.reverse());
  assert.deepEqual(state.discard.map(c => c.id), [...previousDiscard, playedId].reverse());
  assert.equal(state.discard.at(-1)!.id, previousDiscard[0]);
});
test('Flip view exposes only legal inactive faces, never hidden discard underside, seed or deck order', () => {
  const state = flipAdapter.create({ seed: 'privacy-flip', players: 4 });
  const view = flipAdapter.view(state, 0);
  assert.deepEqual(view.players[1].visibleBacks, state.players[1].hand.map(c => state.side === 'light' ? c.back : c.face));
  assert.deepEqual(view.drawBack, state.side === 'light' ? state.deck.at(-1)!.back : state.deck.at(-1)!.face);
  assert.equal(view.topCard.back, undefined);
  assert.equal('seed' in view, false); assert.equal('rng' in view, false); assert.equal('deck' in view, false);
  assert.equal('hand' in view.players[1], false);
});
test('Flip exposing a Wild requires a current-side color and does not execute the exposed action', () => {
  let state = fixture(flipAdapter, [[{ color: 'red', kind: 'flip' }, num('blue', 4)], [num('green', 4)], [num('yellow', 7)], [num('blue', 3)]], num('red', 8));
  const wildIndex = state.deck.findIndex(c => c.back?.color === 'wild');
  const [wildBottom] = state.deck.splice(wildIndex, 1); state.discard.unshift(wildBottom);
  state = play(flipAdapter, state);
  assert.equal(state.phase, 'choose-color'); assert.equal(state.current, 0); assert.equal(state.pending?.returnTo, 1);
  assert.equal(state.players[1].hand.length, 1);
  assert.ok(flipAdapter.act(state, { type: 'choose-color', player: 0, color: 'red' }).error);
  state = run(flipAdapter, state, { type: 'choose-color', player: 0, color: 'purple' });
  assert.equal(state.activeColor, 'purple'); assert.equal(state.current, 1); assert.equal(state.phase, 'turn'); assert.equal(state.pending, null);
});
test('Final Flip applies side change before score, even when new top would require a color', () => {
  let state = fixture(flipAdapter, [[{ color: 'red', kind: 'flip' }], [num('green', 4)], [num('yellow', 7)], [num('blue', 3)]], num('red', 8));
  const wildIndex = state.deck.findIndex(c => c.back?.color === 'wild');
  const [wildBottom] = state.deck.splice(wildIndex, 1); state.discard.unshift(wildBottom);
  const expected = state.players.slice(1).reduce((sum, p) => sum + p.hand.reduce((s, c) => s + flipScore(c.back!), 0), 0);
  state = play(flipAdapter, state);
  assert.equal(state.side, 'dark'); assert.equal(state.winner, 0); assert.equal(state.roundScore, expected); assert.equal(state.phase, 'round-over');
});
test('Flip dark Skip Everyone returns the turn to its player', () => {
  let state = fixture(flipAdapter, [[{ color: 'pink', kind: 'skip-all' }, num('teal', 4)], [num('orange', 4)], [num('purple', 7)], [num('teal', 3)]], num('pink', 8), { side: 'dark' });
  state = play(flipAdapter, state); assert.equal(state.current, 0);
});
test('Flip two-seat Reverse acts as Skip, inherited from classic', () => {
  let state = fixture(flipAdapter, [[{ color: 'red', kind: 'reverse' }, num('blue', 4)], [num('green', 4)]], num('red', 8));
  state = play(flipAdapter, state); assert.equal(state.current, 0); assert.equal(state.direction, -1);
});
test('Flip Wild Draw Two bluff is playable; successful challenge penalizes offender and preserves victim turn', () => {
  let state = fixture(flipAdapter, [[wild('wild2'), num('red', 4)], [num('green', 4)], [num('yellow', 7)], [num('blue', 3)]], num('red', 8));
  assert.equal(flipAdapter.view(state, 0).requirements[state.players[0].hand[0].id].bluff, true);
  state = play(flipAdapter, state, 0, { color: 'blue', uno: true }); assert.equal(state.phase, 'challenge');
  assert.equal('guilty' in flipAdapter.view(state, 1).pending!, false);
  state = run(flipAdapter, state, { type: 'challenge', player: 1 });
  assert.equal(state.players[0].hand.length, 3); assert.equal(state.players[1].hand.length, 1); assert.equal(state.current, 1);
  assert.equal(flipAdapter.view(state, 1).challengeReveal?.guilty, true);
  assert.equal(flipAdapter.view(state, 2).challengeReveal, null);
});
test('Flip failed Wild Draw Two challenge costs four cards and skips challenger', () => {
  let state = fixture(flipAdapter, [[wild('wild2'), num('blue', 4)], [num('green', 4)], [num('yellow', 7)], [num('blue', 3)]], num('red', 8));
  state = play(flipAdapter, state, 0, { color: 'blue' });
  state = run(flipAdapter, state, { type: 'challenge', player: 1 });
  assert.equal(state.players[1].hand.length, 5); assert.equal(state.current, 2);
});
test('Flip Wild Draw Color skips Wilds until actual chosen color; failed challenge adds two', () => {
  let state = fixture(flipAdapter, [[wild('wild-color'), num('teal', 4)], [num('orange', 4)], [num('purple', 7)], [num('teal', 3)]], num('pink', 8), {
    side: 'dark', deckTop: [wild(), num('teal', 1), num('purple', 1), num('orange', 1), num('pink', 2), num('teal', 2)],
  });
  state = play(flipAdapter, state, 0, { color: 'orange' });
  state = run(flipAdapter, state, { type: 'challenge', player: 1 });
  assert.equal(state.players[1].hand.length, 7); assert.equal(state.current, 2);
});
test('Flip successful Wild Draw Color challenge makes offender draw until chosen color', () => {
  let state = fixture(flipAdapter, [[wild('wild-color'), num('pink', 4)], [num('orange', 4)], [num('purple', 7)], [num('teal', 3)]], num('pink', 8), {
    side: 'dark', deckTop: [wild(), num('teal', 1), num('orange', 1)],
  });
  state = play(flipAdapter, state, 0, { color: 'orange' });
  state = run(flipAdapter, state, { type: 'challenge', player: 1 });
  assert.equal(state.players[0].hand.length, 4); assert.equal(state.players[1].hand.length, 1); assert.equal(state.current, 1);
});
test('Flip last wild penalty waits for accept then scores final active sides', () => {
  let state = fixture(flipAdapter, [[wild('wild2')], [num('green', 4)], [num('yellow', 7)], [num('blue', 3)]], num('red', 8), { deckTop: [num('red', 1), num('red', 2)] });
  state = play(flipAdapter, state, 0, { color: 'blue' }); assert.equal(state.winner, null);
  state = run(flipAdapter, state, { type: 'accept', player: 1 }); assert.equal(state.winner, 0); assert.equal(state.roundScore, 17);
});
test('Flip last +5 applies before scoring and scores current dark faces', () => {
  let state = fixture(flipAdapter, [[{ color: 'pink', kind: 'draw5' }], [num('orange', 4)], [num('purple', 7)], [num('teal', 3)]], num('pink', 8), {
    side: 'dark', deckTop: [num('pink', 1), num('pink', 2), num('pink', 3), num('pink', 4), num('pink', 5)],
  });
  state = play(flipAdapter, state); assert.equal(state.winner, 0); assert.equal(state.players[1].hand.length, 6); assert.equal(state.roundScore, 29);
});
test('Flip draw/recycle preserves every physical card and top discard', () => {
  let state = fixture(flipAdapter, [[num('red', 4), num('blue', 4)], [num('green', 4)], [num('yellow', 7)], [num('blue', 3)]], num('red', 8));
  const top = state.discard.at(-1)!;
  state.discard = [...state.deck, top]; state.deck = [];
  state = run(flipAdapter, state, { type: 'draw', player: 0 });
  assert.equal(state.discard.at(-1)!.id, top.id); assert.equal(state.stats.reshuffles, 1);
});
test('Flip scoring differs from Classic on Draw1, Wild and SkipEveryone', () => {
  assert.equal(flipScore({ color: 'red', kind: 'draw1' }), 10);
  assert.equal(flipScore(wild() as CardFace), 40);
  assert.equal(flipScore({ color: 'pink', kind: 'skip-all' }), 30);
  assert.equal(allWildScore(wild() as CardFace), 20);
});

test('Express exact deck, deals five, max four and 56-card save validation', () => {
  const deck = buildExpressDeck(); assert.equal(deck.length, 56);
  for (const color of ['red', 'yellow', 'green', 'blue']) {
    assert.equal(deck.filter(c => c.face.color === color && c.face.kind === 'number').length, 10);
    for (const kind of ['draw1', 'reverse', 'skip']) assert.equal(deck.filter(c => c.face.color === color && c.face.kind === kind).length, 1);
  }
  const state = expressAdapter.create({ seed: 'express-distribution', players: 4 });
  assert.ok(state.players.every(p => p.hand.length === 5 || p.hand.length === 6));
  assertConservation(state, 56); assert.deepEqual(deserializeGame(serializeGame(state)), state);
  assert.throws(() => expressAdapter.create({ seed: 1, players: 5 }));
});
test('Express +1 and legal/illegal Wild +2 use the smaller penalties', () => {
  let state = fixture(expressAdapter, [[{ color: 'red', kind: 'draw1' }, num('blue', 4)], [num('green', 4)], [num('yellow', 7)], [num('blue', 3)]], num('red', 8));
  state = play(expressAdapter, state); assert.equal(state.players[1].hand.length, 2); assert.equal(state.current, 2);
  state = fixture(expressAdapter, [[wild('wild2'), num('red', 4)], [num('green', 4)], [num('yellow', 7)], [num('blue', 3)]], num('red', 8));
  state = play(expressAdapter, state, 0, { color: 'blue' }); state = run(expressAdapter, state, { type: 'challenge', player: 1 });
  assert.equal(state.players[0].hand.length, 3); assert.equal(state.current, 1);
  state = fixture(expressAdapter, [[wild('wild2'), num('blue', 4)], [num('green', 4)], [num('yellow', 7)], [num('blue', 3)]], num('red', 8));
  state = play(expressAdapter, state, 0, { color: 'blue' }); state = run(expressAdapter, state, { type: 'challenge', player: 1 });
  assert.equal(state.players[1].hand.length, 5); assert.equal(state.current, 2);
});
test('Express last Wild +2 resolves before a correct score', () => {
  let state = fixture(expressAdapter, [[wild('wild2')], [num('green', 4)], [num('yellow', 7)], [num('blue', 3)]], num('red', 8), { deckTop: [num('red', 1), num('red', 2)] });
  state = play(expressAdapter, state, 0, { color: 'green' }); assert.equal(state.winner, null);
  state = run(expressAdapter, state, { type: 'accept', player: 1 }); assert.equal(state.winner, 0); assert.equal(state.roundScore, 17);
});

for (const [name, adapter, sizes, total] of [
  ['All Wild', allWildAdapter, [2, 4, 10], 112],
  ['Flip', flipAdapter, [2, 4, 10], 112],
  ['Express', expressAdapter, [2, 3, 4], 56],
] as const) {
  test(`${name}: 90 seeded bot rounds conserve cards, restore and replay deterministically`, () => {
    let rounds = 0;
    for (const players of sizes) for (let seed = 0; seed < 30; seed++) {
      let state = adapter.create({ seed: `${name}-${players}-${seed}`, players });
      const initial = structuredClone(state), actions: GameAction[] = [];
      for (let step = 0; step < 12000 && state.phase !== 'round-over' && state.phase !== 'stalled'; step++) {
        const view = adapter.view(state, state.current), action = chooseBotAction(view, seed % 3 === 0 ? 'easy' : seed % 3 === 1 ? 'normal' : 'hard');
        assert.ok(action, `${name} has no valid action in ${state.phase}`);
        const result = adapter.act(state, action!); assert.equal(result.error, undefined, `${name}: ${result.error}`);
        state = result.state; actions.push(action!); assertConservation(state, total);
        if (step === 11) state = deserializeGame(serializeGame(state));
      }
      assert.equal(state.phase, 'round-over', `${name}, ${players} seats seed${seed} did not finish naturally; phase${state.phase}`);
      assert.ok(state.winner !== null); rounds++;
      if (seed === 0) {
        let replay = initial;
        for (const action of actions) replay = adapter.act(replay, action).state;
        assert.deepEqual(replay, state, 'Replay differs despite same initial state and actions');
      }
    }
    assert.equal(rounds, 90);
  });
}
