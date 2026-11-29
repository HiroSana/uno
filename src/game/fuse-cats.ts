import { FUSE_CATS, FUSE_COPIES, FUSE_LIVES, FUSE_MAX, FUSE_RESET, FUSE_RULES, FUSE_TOOLS } from '../data/fuse-cats.ts';
import { baseView, createBase, drawCards, finishRound, livingSeats, logEvent, nextPlayer, random } from './core.ts';
import type { ActionResult, EngineAdapter, GameAction, GameOptions, GameState } from './types.ts';
import { validateTurn } from './variant-shared.ts';

function create(options: GameOptions): GameState {
  const count = Array.isArray(options.players) ? options.players.length : options.players ?? 4;
  if (count > 4) throw new Error('Mèo Châm Ngòi hỗ trợ tối đa 4 người.');
  const cards = FUSE_TOOLS.flatMap(({ kind, color }) => Array.from({ length: FUSE_COPIES }, (_, index) => ({
    id: `fuse-${kind}-${index}`, face: { kind, color },
  })));
  const state = createBase({ ...options, custom: {} }, cards, FUSE_CATS, 4);
  state.fuse = { length: FUSE_RESET, lives: Array<number>(count).fill(FUSE_LIVES), usedTool: false, shield: false };
  state.discard.push(state.deck.pop()!);
  logEvent(state, 'fuse-start', `Dây cháy chung còn ${FUSE_RESET} nấc. Mỗi mèo có ${FUSE_LIVES} mạng.`);
  return state;
}

function endTurn(state: GameState): void {
  state.fuse!.usedTool = false;
  state.fuse!.shield = false;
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
  if (action.type !== 'play' && action.type !== 'draw' && action.type !== 'risk-draw') {
    return { state: original, error: 'Hãy dùng một dụng cụ hoặc chọn cách bốc bài.' };
  }
  if (action.type === 'risk-draw' && original.deck.length < 2) {
    return { state: original, error: 'Cần ít nhất 2 lá trong chồng bài để bốc liều.' };
  }
  const state = structuredClone(original);
  const fuse = state.fuse!;
  const player = state.players[action.player];
  state.revision++;
  if (action.type === 'play') {
    if (fuse.usedTool) return { state: original, error: 'Mỗi lượt chỉ được dùng một dụng cụ.' };
    const index = player.hand.findIndex(card => card.id === action.cardId);
    const card = player.hand[index];
    const tool = FUSE_TOOLS.find(candidate => candidate.kind === card?.face.kind);
    if (!card || !tool) return { state: original, error: 'Lá dụng cụ này không có trong tay bạn.' };
    player.hand.splice(index, 1);
    state.discard.push(card);
    state.stats.played[action.player]++;
    fuse.usedTool = true;
    logEvent(state, 'fuse-tool', `${player.name} dùng ${tool.name}.`, action.player, card.face);
    if (tool.kind === 'water') fuse.length = Math.min(FUSE_MAX, fuse.length + 2);
    if (tool.kind === 'sand') fuse.shield = true;
    if (tool.kind === 'relay') {
      fuse.length = Math.max(1, fuse.length - 1);
      endTurn(state);
    }
    return { state };
  }

  const risky = action.type === 'risk-draw';
  const drawn = drawCards(state, action.player, Math.min(risky ? 2 : 1, state.deck.length)).length;
  const heat = (risky ? 2 : 1) + Math.floor(random(state) * 3);
  const summary = drawn ? `${risky ? 'bốc liều' : 'bốc bài'}: lấy ${drawn} lá, đốt` : 'châm dây và đốt';
  logEvent(state, 'fuse-draw', `${player.name} ${summary} ${heat} nấc.`, action.player, undefined, heat);
  fuse.length -= heat;
  if (fuse.length <= 0) {
    fuse.length = FUSE_RESET;
    if (fuse.shield) {
      logEvent(state, 'fuse-block', `BÙM! Túi cát bảo vệ ${player.name}.`, action.player);
    } else {
      fuse.lives[action.player]--;
      logEvent(state, 'fuse-blast', `BÙM! ${player.name} mất 1 mạng.`, action.player);
      if (fuse.lives[action.player] === 0) {
        player.eliminated = true;
        state.removed.push(...player.hand.splice(0));
        logEvent(state, 'eliminated', `${player.name} hết mạng.`, action.player);
      }
    }
  }
  endTurn(state);
  return { state };
}

export const fuseCatsAdapter: EngineAdapter = {
  create, act,
  view(state, player) {
    const view = baseView(state, player, { ruleSummary: FUSE_RULES });
    const mine = state.phase === 'turn' && state.current === player && !state.players[player].eliminated;
    const fuse = state.fuse!;
    view.fuse = { ...fuse, lives: [...fuse.lives] };
    view.playableIds = mine && !fuse.usedTool ? view.hand.map(card => card.id) : [];
    view.canDraw = mine;
    view.canCallUno = false;
    return view;
  },
};
