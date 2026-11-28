import type { ActionResult, Card, CardFace, EngineAdapter, GameAction, GameOptions, GameState, PlayerView } from './types.ts';
import { baseView, createBase, drawCards, logEvent, nextPlayer, livingSeats } from './core.ts';
import { clearWindows, completeIfEmpty, decorateUno, exposeUno, handleUno, prepareAction, validateTurn } from './variant-shared.ts';

/** HHL33 specifies 112 total but not multiplicities. This is an explicitly disclosed web deck. */
export const ALL_WILD_WEB_DISTRIBUTION = { wild: 56, reverse: 8, skip: 8, skip2: 8, draw2: 8, wild4: 8, targeted2: 8, swap: 8 } as const;
export function buildAllWildDeck(): Card[] {
  return Object.entries(ALL_WILD_WEB_DISTRIBUTION).flatMap(([kind, count]) => Array.from({ length: count }, (_, i) => ({ id: `aw-${kind}-${i}`, face: { color: 'wild' as const, kind } })));
}
export function allWildScore(face: CardFace): number { return face.kind === 'wild' ? 20 : 50; }
export const ALL_WILD_SUMMARY = [
  'Mọi lá đều đánh được: không so màu, không challenge lá +4.',
  'Chọn người rút +2 không làm họ mất lượt; Đổi tay bắt buộc chọn một đối thủ.',
  'Rút tự nguyện 1 lá; chỉ được đánh lá vừa rút hoặc bỏ lượt. Hô UNO khi còn 1 lá.',
  'Chuyển thể web: 56 Wild + 8 mỗi loại hành động. Tài liệu HHL33 chỉ xác nhận tổng 112 lá.',
  'Đổi tay ở lá cuối: xử lý đổi tay rồi xét tay rỗng. Skip Two ở 2 người bỏ qua 2 lượt liên tiếp.',
];
export function createAllWild(options: GameOptions): GameState {
  const state = createBase(options, buildAllWildDeck(), 'all-wild');
  state.custom = {};
  state.discard.push(state.deck.pop()!);
  clearWindows(state);
  logEvent(state, 'start', `All Wild: bỏ qua tác dụng lá mở đầu. ${state.players[state.current].name} đi trước.`);
  return state;
}
function allWildAct(original: GameState, action: GameAction): ActionResult {
  const uno = handleUno(original, action); if (uno) return uno;
  const error = validateTurn(original, action); if (error) return { state: original, error };
  if (!['turn', 'drawn'].includes(original.phase)) return { state: original, error: 'Hãy xử lý quyết định đang chờ trước.' };
  if (action.type === 'play') {
    const card = original.players[action.player].hand.find(c => c.id === action.cardId);
    if (!card) return { state: original, error: 'Lá bài không có trên tay bạn.' };
    if (original.phase === 'drawn' && action.cardId !== original.drawnCardId) return { state: original, error: 'Sau khi rút, bạn chỉ được đánh lá vừa rút.' };
    if (['swap', 'targeted2'].includes(card.face.kind) && (!Number.isInteger(action.target) || !original.players[action.target!] || original.players[action.target!].eliminated || action.target === action.player)) return { state: original, error: 'Hãy chọn một người chơi khác làm mục tiêu.' };
    const state = structuredClone(original);
    prepareAction(state, action.player, original.phase === 'turn');
    const hand = state.players[action.player].hand;
    const [played] = hand.splice(hand.findIndex(c => c.id === action.cardId), 1);
    state.discard.push(played);
    state.stats.played[action.player]++;
    state.drawnCardId = null; state.phase = 'turn'; state.pending = null; state.emptyPasses = 0;
    logEvent(state, 'play', `${state.players[action.player].name} đánh ${allWildName(played.face.kind)}.`, action.player, played.face);
    const touched = [action.player];
    switch (played.face.kind) {
      case 'reverse':
        state.direction = state.direction === 1 ? -1 : 1;
        state.current = livingSeats(state).length === 2 ? action.player : nextPlayer(state, action.player);
        break;
      case 'skip': state.current = nextPlayer(state, action.player, 2); break;
      case 'skip2': state.current = nextPlayer(state, action.player, 3); break;
      case 'draw2': case 'wild4': {
        const victim = nextPlayer(state, action.player), amount = played.face.kind === 'draw2' ? 2 : 4;
        const cards = drawCards(state, victim, amount);
        logEvent(state, 'penalty', `${state.players[victim].name} rút ${cards.length} lá và mất lượt.`, victim, undefined, cards.length);
        state.current = nextPlayer(state, victim);
        break;
      }
      case 'targeted2': {
        const cards = drawCards(state, action.target!, 2);
        logEvent(state, 'penalty', `${state.players[action.target!].name} rút ${cards.length} lá; vẫn giữ lượt kế tiếp.`, action.target, undefined, cards.length);
        state.current = nextPlayer(state, action.player);
        break;
      }
      case 'swap': {
        [state.players[action.player].hand, state.players[action.target!].hand] = [state.players[action.target!].hand, state.players[action.player].hand];
        touched.push(action.target!);
        logEvent(state, 'swap', `${state.players[action.player].name} đổi tay với ${state.players[action.target!].name}.`, action.player);
        state.current = nextPlayer(state, action.player);
        break;
      }
      default: state.current = nextPlayer(state, action.player);
    }
    exposeUno(state, touched, action.uno ? action.player : undefined);
    completeIfEmpty(state, allWildScore);
    return { state };
  }
  if (action.type === 'draw') {
    if (original.phase !== 'turn') return { state: original, error: 'Bạn đã rút 1 lá. Hãy đánh lá đó hoặc bỏ lượt.' };
    const state = structuredClone(original); prepareAction(state, action.player, true);
    const drawn = drawCards(state, action.player, 1);
    if (drawn.length) { state.drawnCardId = drawn[0].id; state.phase = 'drawn'; state.emptyPasses = 0; }
    else { state.current = nextPlayer(state); state.emptyPasses++; }
    logEvent(state, 'draw', `${state.players[action.player].name} rút ${drawn.length} lá.`, action.player, undefined, drawn.length);
    // No deadlock forced here: every held All Wild card remains playable even without a draw pile.
    return { state };
  }
  if (action.type === 'pass' && original.phase === 'drawn') {
    const state = structuredClone(original); prepareAction(state, action.player);
    state.phase = 'turn'; state.drawnCardId = null; state.current = nextPlayer(state);
    logEvent(state, 'pass', `${state.players[action.player].name} giữ lá vừa rút.`, action.player);
    return { state };
  }
  return { state: original, error: 'Hành động không hợp lệ trong All Wild.' };
}
export function allWildName(kind: string): string {
  return ({ wild: 'Wild', reverse: 'Đảo chiều', skip: 'Mất lượt', skip2: 'Bỏ 2 lượt', draw2: '+2', wild4: '+4', targeted2: 'Chọn người +2', swap: 'Đổi tay' } as Record<string, string>)[kind] ?? kind;
}
function allWildView(state: GameState, player: number): PlayerView {
  const view = baseView(state, player, { colors: [], ruleSummary: ALL_WILD_SUMMARY,
    notice: state.phase === 'round-over' ? 'Vòng đã kết thúc.' : state.current === player ? state.phase === 'drawn' ? 'Đánh lá vừa rút hoặc giữ lá và bỏ lượt.' : 'Mọi lá đều hợp lệ. Chọn lá để đánh.' : `${state.players[state.current].name} đang suy nghĩ…`,
  });
  decorateUno(view, state, player);
  if (state.current === player && ['turn', 'drawn'].includes(state.phase)) {
    view.playableIds = view.hand.filter(c => state.phase !== 'drawn' || c.id === state.drawnCardId).map(c => c.id);
    view.canDraw = state.phase === 'turn'; view.canPass = state.phase === 'drawn';
  }
  for (const card of view.hand) view.requirements[card.id] = ['swap', 'targeted2'].includes(card.face.kind) ? { target: true } : {};
  return view;
}
export const allWildAdapter: EngineAdapter = { create: createAllWild, act: allWildAct, view: allWildView };
