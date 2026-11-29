import test from 'node:test';
import assert from 'node:assert/strict';
import { actClassic, createClassicDeck, createClassicGame, isClassicPlayable, viewClassic } from '../src/game/classic.ts';
import { assertConservation, deserializeGame, serializeGame } from '../src/game/core.ts';
import { chooseBotAction } from '../src/game/bot.ts';
import type { Card, CardFace, GameAction, GameState } from '../src/game/types.ts';

const number = (color: CardFace['color'], value: number): CardFace => ({ color, kind: 'number', value });
const special = (color: CardFace['color'], kind: string): CardFace => ({ color, kind });
function fixture(hands: CardFace[][], top: CardFace = number('red', 5), drawTop: CardFace[] = []): GameState {
  const state = createClassicGame({ seed: 'fixture', players: hands.length, dealer: hands.length - 1 });
  const pool = createClassicDeck();
  const take = (face: CardFace): Card => {
    const index = pool.findIndex(c => c.face.color === face.color && c.face.kind === face.kind && c.face.value === face.value);
    assert.ok(index >= 0, `Fixture card missing: ${JSON.stringify(face)}`);
    return pool.splice(index, 1)[0];
  };
  state.players.forEach((p, i) => { p.hand = hands[i].map(take); p.unoDeclared = false; });
  state.discard = [take(top)];
  const tops = drawTop.map(take);
  state.deck = [...pool, ...tops.reverse()]; state.removed = [];
  state.current = 0; state.direction = 1; state.activeColor = top.color === 'wild' ? 'red' : top.color;
  state.phase = 'turn'; state.drawnCardId = null; state.pending = null; state.winner = null;
  state.roundScore = 0; state.scores.fill(0); state.revision = 0; state.logs = []; state.unoWindow = null; state.unoWindows = [];
  state.stats = { turns: 0, played: hands.map(() => 0), drawn: hands.map(() => 0), challenges: hands.map(() => 0), catches: hands.map(() => 0), reshuffles: 0 };
  return state;
}
function act(state: GameState, action: GameAction): GameState {
  const result = actClassic(state, action); assert.equal(result.error, undefined); assertConservation(result.state); return result.state;
}
function play(state: GameState, at = 0, extra: Partial<Extract<GameAction, { type: 'play' }>> = {}): GameState {
  return act(state, { type: 'play', player: state.current, cardId: state.players[state.current].hand[at].id, ...extra });
}

test('Classic has exactly the verified 108-card multiset and opaque unique IDs', () => {
  const cards = createClassicDeck(); assert.equal(cards.length, 108); assert.equal(new Set(cards.map(c => c.id)).size, 108);
  for (const color of ['red', 'green', 'yellow', 'blue']) {
    assert.equal(cards.filter(c => c.face.color === color).length, 25);
    assert.equal(cards.filter(c => c.face.color === color && c.face.value === 0).length, 1);
    for (let value = 1; value <= 9; value++) assert.equal(cards.filter(c => c.face.color === color && c.face.value === value).length, 2);
    for (const kind of ['draw2', 'reverse', 'skip']) assert.equal(cards.filter(c => c.face.color === color && c.face.kind === kind).length, 2);
  }
  assert.equal(cards.filter(c => c.face.kind === 'wild').length, 4); assert.equal(cards.filter(c => c.face.kind === 'wild4').length, 4);
});

test('All Classic opening effects match the chosen edition; +4 is never an opener', () => {
  const found = new Set<string>();
  for (let seed = 0; seed < 500; seed++) {
    const s = createClassicGame({ seed, players: 4 }); assertConservation(s);
    const kind = s.discard[0].face.kind, left = (s.dealer + 1) % 4; found.add(kind);
    assert.notEqual(kind, 'wild4');
    if (kind === 'reverse') { assert.equal(s.direction, -1); assert.equal(s.current, s.dealer); }
    else if (kind === 'skip') assert.equal(s.current, (left + 1) % 4);
    else if (kind === 'draw2') { assert.equal(s.players[left].hand.length, 9); assert.equal(s.current, (left + 1) % 4); }
    else if (kind === 'wild') { assert.equal(s.phase, 'choose-color'); assert.equal(s.current, left); }
    else { assert.equal(s.current, left); assert.equal(s.phase, 'turn'); }
    s.players.forEach((p, i) => { if (kind !== 'draw2' || i !== left) assert.equal(p.hand.length, 7); });
  }
  assert.deepEqual([...found].sort(), ['draw2', 'number', 'reverse', 'skip', 'wild']);
});

test('Opening Wild waits for the correct player and valid color', () => {
  let s = Array.from({ length: 100 }, (_, seed) => createClassicGame({ seed })).find(s => s.phase === 'choose-color')!;
  assert.ok(s);
  assert.ok(actClassic(s, { type: 'draw', player: s.current }).error);
  assert.ok(actClassic(s, { type: 'choose-color', player: (s.current + 1) % 4, color: 'blue' }).error);
  const current = s.current; s = act(s, { type: 'choose-color', player: current, color: 'blue' });
  assert.equal(s.phase, 'turn'); assert.equal(s.activeColor, 'blue'); assert.equal(s.current, current);
});

test('Reverse and Skip return play to the same person in two-player games', () => {
  for (const kind of ['reverse', 'skip']) {
    let s = fixture([[special('red', kind), number('yellow', 8)], [number('green', 2), number('blue', 3)]]);
    s = play(s, 0, { uno: true }); assert.equal(s.current, 0); assert.equal(s.players[0].hand.length, 1);
  }
});

test('Draw2 skips victim in two and four players and does not permit stacking', () => {
  for (const count of [2, 4]) {
    const hands = [[special('red', 'draw2'), number('yellow', 8)], ...Array.from({ length: count - 1 }, (_, i) => [number('green', i + 1), number('blue', i + 1)])];
    let s = fixture(hands); delete s.custom.stacking; s = play(s, 0, { uno: true });
    assert.equal(s.players[1].hand.length, 4); assert.equal(s.current, 2 % count); assert.equal(s.pending, null);
    if (count > 2) assert.equal(viewClassic(s, 1).playableIds.length, 0);
  }
});

test('Classic stacks +2, +2, +4 and +4 across colors and applies all 12 cards to one seat', () => {
  let s = fixture([
    [special('red', 'draw2'), special('blue', 'draw2'), number('green', 1)],
    [special('yellow', 'draw2'), number('green', 2)],
    [special('wild', 'wild4'), number('red', 3)],
    [special('wild', 'wild4'), special('green', 'draw2'), number('yellow', 4)],
  ]);
  s = play(s);
  assert.deepEqual(viewClassic(s, 1).playableIds, [s.players[1].hand[0].id]);
  s = play(s, 0, { uno: true });
  assert.equal(s.pending?.amount, 4);
  s = play(s, 0, { color: 'green', uno: true });
  assert.equal(s.pending?.amount, 8);
  assert.equal(s.pending?.lastAmount, 4);
  const response = viewClassic(s, 3);
  assert.deepEqual(response.playableIds, [s.players[3].hand[0].id]);
  assert.equal(response.canChallenge, false);
  assert.ok(response.requirements[s.players[3].hand[0].id].color);
  const illegal = actClassic(s, { type: 'play', player: 3, cardId: s.players[3].hand[1].id });
  assert.match(illegal.error ?? '', /từ \+4/);
  assert.equal(illegal.state, s);
  assert.ok(actClassic(s, { type: 'draw', player: 3 }).error);
  s = play(s, 0, { color: 'blue' });
  assert.deepEqual(s.pending, { kind: 'stack', player: 0, offender: 3, amount: 12, lastAmount: 4 });
  assert.deepEqual(deserializeGame(serializeGame(s)), s);
  assert.deepEqual(viewClassic(s, 0).playableIds, []);
  assert.equal(viewClassic(s, 0).canDraw, false);
  assert.equal(viewClassic(s, 0).canAccept, true);
  s = act(s, { type: 'accept', player: 0 });
  assert.equal(s.stats.drawn[0], 12);
  assert.equal(s.players[0].hand.length, 14);
  assert.equal(s.current, 1);
  assert.equal(s.pending, null);
  assert.equal(s.activeColor, 'blue');
});

test('Classic waits for a final penalty chain and a seat can lose its empty hand on wraparound', () => {
  let s = fixture([[special('red', 'draw2')], [special('wild', 'wild4')]]);
  s = play(s);
  assert.equal(s.winner, null);
  s = play(s, 0, { color: 'blue' });
  assert.equal(s.pending?.amount, 6);
  assert.equal(s.winner, null);
  s = act(s, { type: 'accept', player: 0 });
  assert.equal(s.players[0].hand.length, 6);
  assert.equal(s.phase, 'round-over');
  assert.equal(s.winner, 1);
});

test('Voluntary draw is allowed; only the newly drawn card may be played', () => {
  let s = fixture([[number('red', 8), number('yellow', 5)], [number('blue', 4), number('green', 4)]], number('red', 5), [number('red', 7)]);
  const old = s.players[0].hand[0].id;
  s = act(s, { type: 'draw', player: 0 }); assert.equal(s.phase, 'drawn'); assert.equal(s.current, 0);
  const valid = viewClassic(s, 0).playableIds; assert.deepEqual(valid, [s.drawnCardId]);
  assert.ok(actClassic(s, { type: 'play', player: 0, cardId: old }).error);
  assert.ok(actClassic(s, { type: 'draw', player: 0 }).error);
  s = act(s, { type: 'play', player: 0, cardId: s.drawnCardId! }); assert.equal(s.current, 1); assert.equal(s.players[0].hand.length, 2);
});

test('Playable drawn card can be declined; unplayable draw advances automatically', () => {
  let s = fixture([[number('red', 8)], [number('green', 4)]], number('red', 5), [number('red', 7)]);
  s = act(s, { type: 'draw', player: 0 }); s = act(s, { type: 'pass', player: 0 });
  assert.equal(s.players[0].hand.length, 2); assert.equal(s.current, 1); assert.equal(s.drawnCardId, null);
  s = fixture([[number('red', 8)], [number('green', 4)]], number('red', 5), [number('blue', 1)]);
  s = act(s, { type: 'draw', player: 0 }); assert.equal(s.current, 1); assert.equal(s.phase, 'turn');
});

test('Wild +4 bluff is legal to submit; successful challenge penalizes offender and preserves victim turn', () => {
  let s = fixture([[special('wild', 'wild4'), number('red', 8), number('blue', 1)], [number('green', 4), number('yellow', 3)], [number('blue', 2)], [number('green', 2)]]);
  delete s.custom.stacking;
  assert.ok(viewClassic(s, 0).requirements[s.players[0].hand[0].id].bluff);
  s = play(s, 0, { color: 'blue' }); assert.equal(s.phase, 'challenge'); assert.equal(s.current, 1);
  s = deserializeGame(serializeGame(s));
  const victimView = viewClassic(s, 1);
  assert.equal('guilty' in victimView.pending!, false); assert.equal('reveal' in victimView.pending!, false); assert.equal(victimView.challengeReveal, null);
  assert.ok(actClassic(s, { type: 'challenge', player: 2 }).error);
  s = act(s, { type: 'challenge', player: 1 });
  assert.equal(s.players[0].hand.length, 6); assert.equal(s.players[1].hand.length, 2); assert.equal(s.current, 1); assert.equal(s.phase, 'turn'); assert.equal(s.activeColor, 'blue');
  assert.equal(viewClassic(s, 1).challengeReveal!.guilty, true); assert.equal(viewClassic(s, 1).challengeReveal!.cards.length, 2);
  assert.equal(viewClassic(s, 0).challengeReveal, null); assert.equal(viewClassic(s, 2).challengeReveal, null);
  s = act(s, { type: 'draw', player: 1 }); assert.equal(viewClassic(s, 1).challengeReveal, null);
});

test('Matching number and another Wild do not make Classic +4 illegal; failed challenge draws6', () => {
  let s = fixture([[special('wild', 'wild4'), number('blue', 5), special('wild', 'wild')], [number('green', 4)], [number('yellow', 2)], [number('green', 2)]]);
  delete s.custom.stacking;
  s = play(s, 0, { color: 'green' }); assert.equal(s.pending!.guilty, false);
  s = act(s, { type: 'challenge', player: 1 }); assert.equal(s.players[1].hand.length, 7); assert.equal(s.current, 2); assert.equal(s.players[0].hand.length, 2);
});

test('Accepting bluff still draws4 and skips victim, no automatic cheating disclosure', () => {
  let s = fixture([[special('wild', 'wild4'), number('red', 8)], [number('green', 4)]]);
  delete s.custom.stacking;
  s = play(s, 0, { color: 'yellow', uno: true }); s = act(s, { type: 'accept', player: 1 });
  assert.equal(s.players[1].hand.length, 5); assert.equal(s.current, 0); assert.equal(viewClassic(s, 1).challengeReveal, null);
});

test('UNO call with play, self-rescue, catches, invalid events, and next-turn expiry', () => {
  const initial = () => fixture([[number('red', 8), number('blue', 1)], [number('red', 3), number('green', 3)], [number('red', 2), number('blue', 2)]]);
  let s = play(initial(), 0, { uno: true }); assert.deepEqual(viewClassic(s, 1).catchable, []); assert.ok(actClassic(s, { type: 'catch', player: 1, target: 0 }).error);
  s = play(initial()); assert.deepEqual(viewClassic(s, 2).catchable, [0]);
  const before = serializeGame(s); const invalid = actClassic(s, { type: 'play', player: 1, cardId: 'missing' }); assert.equal(invalid.state, s); assert.equal(serializeGame(s), before);
  assert.deepEqual(viewClassic(invalid.state, 2).catchable, [0]);
  s = act(s, { type: 'uno', player: 0 }); assert.deepEqual(viewClassic(s, 1).catchable, []);
  s = play(initial()); const current = s.current; s = act(s, { type: 'catch', player: 2, target: 0 });
  assert.equal(s.players[0].hand.length, 3); assert.equal(s.current, current); assert.equal(s.stats.catches[2], 1);
  s = play(initial()); s = act(s, { type: 'draw', player: 1 }); assert.deepEqual(viewClassic(s, 2).catchable, []);
});

test('Final Draw2 applies penalty before scoring and final Wild+4 waits for response', () => {
  let s = fixture([[special('red', 'draw2')], [number('green', 4)]]); s = play(s);
  assert.equal(s.phase, 'turn'); assert.equal(s.winner, null);
  s = act(s, { type: 'accept', player: 1 });
  assert.equal(s.phase, 'round-over'); assert.equal(s.players[1].hand.length, 3); assert.equal(s.winner, 0);
  const expected = s.players[1].hand.reduce((sum, c) => sum + (c.face.kind === 'number' ? c.face.value! : c.face.color === 'wild' ? 50 : 20), 0);
  assert.equal(s.roundScore, expected);
  s = fixture([[special('wild', 'wild4')], [number('green', 4)], [number('blue', 2)]]); s = play(s, 0, { color: 'yellow' });
  assert.equal(s.pending?.kind, 'stack'); assert.equal(s.winner, null); assert.equal(s.players[0].hand.length, 0);
  s = act(s, { type: 'accept', player: 1 }); assert.equal(s.phase, 'round-over'); assert.equal(s.winner, 0); assert.equal(s.players[1].hand.length, 5);
});

test('Exhaustion recycles all discards except top and keeps physical-card conservation', () => {
  let s = fixture([[number('red', 8)], [number('green', 4)]]);
  const top = s.discard[0]; s.discard = [...s.deck, top]; s.deck = [];
  s = act(s, { type: 'draw', player: 0 }); assert.equal(s.discard.length, 1); assert.equal(s.discard[0].id, top.id); assert.equal(s.stats.reshuffles, 1); assertConservation(s);
});

test('No available draw cards does not fabricate cards or a winner', () => {
  let s = fixture([[number('red', 8)], [number('green', 4)]]);
  s.players[1].hand.push(...s.deck); s.deck = [];
  const count = s.players[0].hand.length;
  s = act(s, { type: 'draw', player: 0 }); assert.equal(s.players[0].hand.length, count); assert.equal(s.winner, null); assert.equal(s.current, 1); assertConservation(s);
});

test('Custom7–0 performs mandatory transfers before victory and keeps two UNO windows', () => {
  let s = fixture([[number('red', 7), number('blue', 1)], [number('yellow', 4)], [number('green', 3), number('green', 9)]]);
  s.mode = 'custom'; s.custom = { sevenZero: true };
  assert.ok(actClassic(s, { type: 'play', player: 0, cardId: s.players[0].hand[0].id }).error);
  s = play(s, 0, { target: 1 }); assert.equal(s.players[0].hand[0].face.value, 4); assert.equal(s.players[1].hand[0].face.value, 1);
  assert.deepEqual(viewClassic(s, 2).catchable, [0, 1]);
  s = act(s, { type: 'uno', player: 0 }); assert.deepEqual(viewClassic(s, 2).catchable, [1]);
  s = fixture([[number('red', 7)], [number('yellow', 4)], [number('green', 3)]]); s.mode = 'custom'; s.custom = { sevenZero: true };
  s = play(s, 0, { target: 1 }); assert.equal(s.winner, 1); assert.equal(s.players[0].hand.length, 1);
  s = fixture([[number('red', 0)], [number('yellow', 4)], [number('green', 3)]]); s.mode = 'custom'; s.custom = { sevenZero: true };
  s = play(s); assert.equal(s.winner, 1); assert.equal(s.players[0].hand[0].face.value, 3);
});

test('Views have no opponent hands, future deck, RNG seed, pending guilt or snapshots', () => {
  const s = createClassicGame({ seed: 'private' }); const v = viewClassic(s, 0);
  for (const key of ['deck', 'rng', 'seed', 'privateReveal', 'removed']) assert.equal(key in v, false);
  for (const p of v.players) assert.equal('hand' in p, false);
  const oldHand = s.players[0].hand[0].face.color; v.hand[0].face.color = 'purple'; assert.equal(s.players[0].hand[0].face.color, oldHand);
  const bot = chooseBotAction(v, 'hard'); assert.ok(bot === null || typeof bot.type === 'string');
});

test('Save/restore preserves deterministic state and rejects duplicate/lost cards', () => {
  const s = createClassicGame({ seed: 183 }); assert.deepEqual(deserializeGame(serializeGame(s)), s);
  const damaged = structuredClone(s); damaged.deck[0] = structuredClone(damaged.deck[1]);
  assert.throws(() => deserializeGame(serializeGame(damaged)), /trùng/);
  damaged.deck.pop(); assert.throws(() => deserializeGame(serializeGame(damaged)));
});

test('Restore rejects malformed phase, pending, stats, colors and altered deck distribution', () => {
  const original = createClassicGame({ seed: 'schema' });
  const mutations: ((s: GameState) => void)[] = [
    s => { s.activeColor = 'purple'; },
    s => { s.phase = 'drawn'; s.drawnCardId = 'not-held'; },
    s => { s.phase = 'challenge'; s.pending = null; },
    s => { s.stats.drawn = []; },
    s => { s.current = 100; },
    s => { s.winner = 0; },
    s => { s.custom = { sevenZero: true }; },
    s => { s.deck[0].face = { color: 'red', kind: 'number', value: 0 }; },
  ];
  for (const mutate of mutations) {
    const damaged = structuredClone(original); mutate(damaged);
    assert.throws(() => deserializeGame(serializeGame(damaged)));
  }
});

test('Bot difficulty changes decisions, not just timing, and its decisions are deterministic', () => {
  let differences = 0;
  for (let seed = 0; seed < 60; seed++) {
    const state = createClassicGame({ seed }); const view = viewClassic(state, state.current);
    const easy = chooseBotAction(view, 'easy'), hard = chooseBotAction(view, 'hard');
    assert.deepEqual(chooseBotAction(view, 'hard'), hard);
    if (JSON.stringify(easy) !== JSON.stringify(hard)) differences++;
  }
  assert.ok(differences > 5, `Expected actual strategy differences, observed ${differences}`);
});

test('Seeded simulations: real wins, no illegal bot actions, conservation and exact replay', () => {
  let maxEvents = 0; const total = 240;
  for (let seed = 0; seed < total; seed++) {
    const players = [2, 3, 4, 6, 10][seed % 5];
    const options = { seed: `simulation-${seed}`, players, custom: seed % 4 === 0 ? { sevenZero: true } : {} };
    let s = createClassicGame(options); const events: GameAction[] = [];
    for (let step = 0; step < 5000 && s.phase !== 'round-over' && s.phase !== 'stalled'; step++) {
      const view = viewClassic(s, s.current), difficulty = (['easy', 'normal', 'hard'] as const)[seed % 3];
      const action = chooseBotAction(view, difficulty); assert.ok(action, `No bot action seed${seed} ${s.phase}`);
      events.push(action); s = act(s, action);
      if (seed < 3) assert.deepEqual(deserializeGame(serializeGame(s)), s);
      assert.ok(s.players.every(p => p.hand.length >= 0));
      assert.ok(s.current >= 0 && s.current < players);
    }
    assert.equal(s.phase, 'round-over', `No fabricated timeout win allowed, seed ${seed}`); assert.ok(s.winner !== null); assert.equal(s.players[s.winner!].hand.length, 0);
    maxEvents = Math.max(maxEvents, events.length);
    if (seed < 10) {
      let replay = createClassicGame(options); for (const event of events) replay = act(replay, event);
      assert.equal(serializeGame(replay), serializeGame(s));
    }
  }
  console.log(`Classic/custom seeded simulations: ${total} completed, max ${maxEvents} accepted events.`);
});
