import assert from 'node:assert/strict';
import test from 'node:test';
import { FUSE_CATS, FUSE_LIVES, FUSE_MAX, FUSE_RESET } from '../src/data/fuse-cats.ts';
import { chooseBotAction } from '../src/game/bot.ts';
import { assertConservation, deserializeGame, serializeGame } from '../src/game/core.ts';
import { applyAction, createGame, getPlayerView } from '../src/game/index.ts';
import type { GameAction, GameState } from '../src/game/types.ts';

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
