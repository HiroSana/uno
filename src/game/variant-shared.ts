import type { ActionResult, CardFace, GameAction, GameState, PlayerView } from './types.ts';
import { drawCards, finishRound, logEvent } from './core.ts';

/** Multi-seat UNO windows are necessary when Forced Swap leaves two one-card hands. */
export function windows(state: GameState): { player: number; openedAt: number }[] {
  return state.unoWindows ?? (state.unoWindow ? [state.unoWindow] : []);
}
export function setWindows(state: GameState, entries: { player: number; openedAt: number }[]): void {
  state.unoWindows = entries.filter(w => state.players[w.player].hand.length === 1 && !state.players[w.player].unoDeclared);
  state.unoWindow = state.unoWindows[0] ?? null;
}
export function clearWindows(state: GameState): void { state.unoWindows = []; state.unoWindow = null; }
export function prepareAction(state: GameState, player: number, startsTurn = false): void {
  state.revision++;
  if (state.privateReveal?.viewer === player) state.privateReveal = null;
  if (startsTurn) { clearWindows(state); state.stats.turns++; }
}
export function exposeUno(state: GameState, players: number[], announced?: number): void {
  const current = windows(state).filter(w => !players.includes(w.player));
  for (const player of players) {
    state.players[player].unoDeclared = state.players[player].hand.length === 1 && player === announced;
    if (state.players[player].hand.length === 1) {
      if (state.players[player].unoDeclared) logEvent(state, 'uno', `${state.players[player].name} hô UNO!`, player);
      else current.push({ player, openedAt: state.revision });
    }
  }
  setWindows(state, current);
}
/** Only these out-of-turn operations are permitted. Rejections leave the original state untouched. */
export function handleUno(original: GameState, action: GameAction): ActionResult | null {
  if (!action || typeof action !== 'object' || typeof action.type !== 'string') return { state: original, error: 'Hành động không đúng định dạng.' };
  if (action.type !== 'uno' && action.type !== 'catch') return null;
  if (!Number.isInteger(action.player) || !original.players[action.player] || original.players[action.player].eliminated) return { state: original, error: 'Ghế người chơi không hợp lệ.' };
  if (original.phase === 'round-over' || original.phase === 'stalled') return { state: original, error: 'Vòng này đã kết thúc.' };
  if (action.type === 'uno') {
    if (original.players[action.player].hand.length !== 1 || original.players[action.player].unoDeclared) return { state: original, error: 'Chỉ hô UNO khi bạn còn đúng 1 lá và chưa hô.' };
    const state = structuredClone(original);
    prepareAction(state, action.player);
    state.players[action.player].unoDeclared = true;
    setWindows(state, windows(state).filter(w => w.player !== action.player));
    logEvent(state, 'uno', `${state.players[action.player].name} hô UNO!`, action.player);
    return { state };
  }
  if (!Number.isInteger(action.target)) return { state: original, error: 'Ghế bắt lỗi không hợp lệ.' };
  const target = original.players[action.target];
  if (action.player === action.target || !target || target.hand.length !== 1 || target.unoDeclared || !windows(original).some(w => w.player === action.target)) return { state: original, error: 'Đã hết thời điểm bắt lỗi UNO, hoặc người đó đã hô.' };
  const state = structuredClone(original);
  prepareAction(state, action.player);
  const count = drawCards(state, action.target, 2).length;
  state.stats.catches[action.player]++;
  setWindows(state, windows(state).filter(w => w.player !== action.target));
  logEvent(state, 'catch', `${state.players[action.player].name} bắt lỗi UNO: ${target.name} rút ${count} lá.`, action.player, undefined, count);
  return { state };
}
export function decorateUno(view: PlayerView, state: GameState, player: number): void {
  view.catchable = windows(state).filter(w => w.player !== player && state.players[w.player].hand.length === 1 && !state.players[w.player].unoDeclared).map(w => w.player);
  if (state.phase === 'round-over' || state.phase === 'stalled') { view.catchable = []; view.canCallUno = false; }
}
export function completeIfEmpty(state: GameState, scorer: (face: CardFace) => number): boolean {
  const winner = state.players.findIndex(p => !p.eliminated && p.hand.length === 0);
  if (winner < 0) return false;
  clearWindows(state);
  finishRound(state, winner, scorer);
  return true;
}
export function validateTurn(original: GameState, action: GameAction): string | null {
  if (!Number.isInteger(action.player) || !original.players[action.player]) return 'Ghế người chơi không hợp lệ.';
  if (original.phase === 'round-over') return 'Vòng đã kết thúc. Hãy chơi vòng mới.';
  if (original.phase === 'stalled') return 'Không còn lá để rút và không ai đánh được. Vòng dừng, không tự gán người thắng.';
  if (action.player !== original.current) return 'Chưa đến lượt của bạn.';
  if (original.players[action.player].eliminated) return 'Người chơi đã bị loại khỏi vòng này.';
  return null;
}
