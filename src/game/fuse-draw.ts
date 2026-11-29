import { DRAW_RULES, DRAW_TOOLS, FUSE_CATS, FUSE_LIVES, HEAT_LIMIT, SPARKS, SPARK_COPIES, TOOL_COPIES } from '../data/fuse-cats.ts';
import { baseView, createBase, finishRound, livingSeats, logEvent, nextPlayer, shuffle } from './core.ts';
import type { ActionResult, Card, CardFace, EngineAdapter, GameAction, GameOptions, GameState } from './types.ts';
import { validateTurn } from './variant-shared.ts';

function copies(definitions: readonly { kind: string; color: CardFace['color'] }[], count: number): Card[] {
  return definitions.flatMap(({ kind, color }) => Array.from({ length: count }, (_, index) => ({
    id: `kitchen-${kind}-${index}`, face: { kind, color },
  })));
}

function create(options: GameOptions): GameState {
  const count = Array.isArray(options.players) ? options.players.length : options.players ?? 4;
  if (count > 4) throw new Error('Mèo Châm Ngòi hỗ trợ tối đa 4 người.');
  const state = createBase({ ...options, custom: {} }, copies(DRAW_TOOLS, TOOL_COPIES), FUSE_CATS, 3);
  state.kitchen = { heat: state.players.map(() => 0), lives: state.players.map(() => FUSE_LIVES), usedTool: false, guard: false, radar: false };
  state.discard.push(state.deck.pop()!);
  state.deck = shuffle(state, [...state.deck, ...copies(SPARKS, SPARK_COPIES)]);
  logEvent(state, 'kitchen-start', 'Dụng cụ và lá cháy đã được trộn vào chồng úp.');
  return state;
}

function playTool(state: GameState, action: Extract<GameAction, { type: 'play' }>): string | undefined {
  const kitchen = state.kitchen!;
  if (kitchen.usedTool) return 'Mỗi lượt chỉ được dùng một dụng cụ.';
  const actor = state.players[action.player];
  const index = actor.hand.findIndex(card => card.id === action.cardId);
  const card = actor.hand[index];
  const tool = DRAW_TOOLS.find(candidate => candidate.kind === card?.face.kind);
  if (!tool) return 'Lá dụng cụ này không có trong tay bạn.';
  if (tool.kind === 'radar' && state.deck.length < 2) return 'Radar cần ít nhất hai lá trong chồng úp.';
  kitchen.usedTool = true;
  const seat = action.player;
  const other = nextPlayer(state);
  switch (tool.kind) {
    case 'cooler': kitchen.heat[seat] = Math.max(0, kitchen.heat[seat] - 2); break;
    case 'mitt': kitchen.guard = true; break;
    case 'swap-heat': [kitchen.heat[seat], kitchen.heat[other]] = [kitchen.heat[other], kitchen.heat[seat]]; break;
    case 'radar': kitchen.radar = true; break;
  }
  actor.hand.splice(index, 1);
  state.discard.push(card);
  state.stats.played[seat]++;
  logEvent(state, 'kitchen-tool', `${actor.name} dùng ${tool.name}.`, seat, card.face);
}

function applyHeat(state: GameState, seat: number, heat: number, face: CardFace, empty: boolean): void {
  const kitchen = state.kitchen!;
  const actor = state.players[seat];
  const blocked = kitchen.guard ? Math.min(2, heat) : 0;
  logEvent(state, 'kitchen-spark', empty ? `${actor.name} gặp sức nóng cuối chồng.` : `${actor.name} lật một lá cháy.`, seat, face, heat);
  if (blocked) logEvent(state, 'fuse-block', `Găng bếp của ${actor.name} chặn ${blocked} nhiệt.`, seat, undefined, blocked);
  kitchen.heat[seat] += heat - blocked;
  if (kitchen.heat[seat] < HEAT_LIMIT) return;

  kitchen.heat[seat] = 0;
  kitchen.lives[seat]--;
  logEvent(state, 'fuse-blast', `BÙM! ${actor.name} mất 1 mạng.`, seat);
  if (kitchen.lives[seat] === 0) {
    actor.eliminated = true;
    state.removed.push(...actor.hand.splice(0));
    logEvent(state, 'eliminated', `${actor.name} hết mạng.`, seat);
  }
}

function draw(state: GameState, player: number, second: boolean): void {
  const deck = state.deck;
  const card = second ? deck.splice(deck.length - 2, 1)[0] : deck.pop();
  const spark = SPARKS.find(candidate => candidate.kind === card?.face.kind);
  if (!card || spark) {
    if (card) state.discard.push(card);
    applyHeat(state, player, spark?.heat ?? SPARKS[1].heat, card?.face ?? SPARKS[1], !card);
  } else {
    const actor = state.players[player];
    actor.hand.push(card);
    state.stats.drawn[player]++;
    logEvent(state, 'kitchen-take', `${actor.name} bốc được một dụng cụ.`, player, card.face);
  }
  const kitchen = state.kitchen!;
  kitchen.usedTool = false;
  kitchen.guard = false;
  kitchen.radar = false;
  state.stats.turns++;
  state.current = nextPlayer(state);
  if (livingSeats(state).length === 1) {
    finishRound(state, state.current, () => 0);
    state.logs.at(-1)!.text = `${state.players[state.current].name} là mèo cuối cùng trụ lại!`;
  }
}

function act(original: GameState, action: GameAction): ActionResult {
  if (!action) return { state: original, error: 'Hành động không hợp lệ.' };
  const invalid = validateTurn(original, action);
  if (invalid) return { state: original, error: invalid };
  if (action.type !== 'play' && action.type !== 'draw' && action.type !== 'second-draw') {
    return { state: original, error: 'Hãy dùng một dụng cụ hoặc bốc bài.' };
  }
  if (action.type === 'second-draw' && (!original.kitchen!.radar || original.deck.length < 2)) {
    return { state: original, error: 'Dùng Radar để chọn lá thứ hai.' };
  }
  const state = structuredClone(original);
  if (action.type === 'play') {
    const error = playTool(state, action);
    if (error) return { state: original, error };
  } else draw(state, action.player, action.type === 'second-draw');
  state.revision++;
  return { state };
}

export const fuseDrawAdapter: EngineAdapter = {
  create, act,
  view(state, player) {
    const view = baseView(state, player, { ruleSummary: DRAW_RULES });
    const kitchen = state.kitchen!;
    const mine = state.phase === 'turn' && state.current === player && !state.players[player].eliminated;
    view.kitchen = {
      heat: [...kitchen.heat], lives: [...kitchen.lives], usedTool: kitchen.usedTool, guard: kitchen.guard,
      ...(mine && kitchen.radar ? { choices: state.deck.slice(-2).reverse().map(card => ({ ...card.face })) } : {}),
    };
    view.playableIds = mine && !kitchen.usedTool ? view.hand.filter(card => card.face.kind !== 'radar' || state.deck.length >= 2).map(card => card.id) : [];
    view.canDraw = mine;
    view.canCallUno = false;
    for (const event of view.logs) if (event.kind === 'kitchen-take' && event.player !== player) delete event.card;
    return view;
  },
};
