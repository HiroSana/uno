import type { ActionResult, Card, CardFace, EngineAdapter, GameAction, GameOptions, GameState, PlayerView } from './types.ts';
import { baseView, CLASSIC_COLORS, COLOR_NAMES, createBase, drawCards, finishRound, logEvent, nextPlayer } from './core.ts';
import { clearWindows, decorateUno, exposeUno, handleUno, prepareAction, setWindows, validateTurn, windows } from './variant-shared.ts';

/** HWV18 verifies only total168. Ratios below are a disclosed web adaptation, not a claimed retail inventory. */
export function buildNoMercyDeck(): Card[] {
  const cards: Card[] = [];
  for (const color of CLASSIC_COLORS) {
    for (let value = 0; value <= 9; value++) for (let i = 0; i < 2; i++) cards.push({ id: `nm-${color}-${value}-${i}`, face: { color, kind: 'number', value } });
    for (const kind of ['draw2', 'draw4', 'reverse', 'skip', 'discard-all', 'skip-all']) for (let i = 0; i < 3; i++) cards.push({ id: `nm-${color}-${kind}-${i}`, face: { color, kind } });
  }
  for (const kind of ['wild-reverse4', 'wild6', 'wild10', 'roulette']) for (let i = 0; i < 4; i++) cards.push({ id: `nm-${kind}-${i}`, face: { color: 'wild', kind } });
  return cards;
}
export const NO_MERCY_SUMMARY = [
  'Cộng dồn +2/+4/+6/+10 bằng lá phạt bằng hoặc lớn hơn lá phạt trước. Không có challenge Wild.',
  'Không có bài hợp lệ: rút đến lá đánh được rồi bắt buộc đánh. Có từ 25 lá bị loại; bài bị loại chỉ tái dùng lúc xáo.',
  '7 bắt buộc đổi tay; 0 chuyển toàn bộ tay theo chiều chơi. Discard All bỏ mọi lá cùng màu xuống dưới nó.',
  'Wild Reverse +4 ở 2 người quay hình phạt về chính người đánh. Roulette: người bị phạt chọn màu rồi rút công khai đến màu đó.',
  'Bộ web 168 lá: 80 số, 72 hành động màu (3 mỗi loại/màu), 16 Wild (4 mỗi loại). Tỉ lệ chưa được tài liệu HWV18 xác minh.',
  'Chuyển thể: giải quyết mọi hiệu ứng trước xét thắng; chuỗi cộng dồn ưu tiên tay rỗng đầu tiên còn hợp lệ. Mục tiêu điểm: 1000.',
];
export function noMercyScore(face: CardFace): number { return face.kind === 'number' ? face.value ?? 0 : face.color === 'wild' ? 50 : 20; }
const penalties: Record<string, number> = { draw2: 2, draw4: 4, 'wild-reverse4': 4, wild6: 6, wild10: 10 };
function living(state: GameState): number[] { return state.players.flatMap((p, i) => p.eliminated ? [] : [i]); }
function canPlay(state: GameState, card: Card): boolean {
  if (state.pending?.kind === 'stack') return (penalties[card.face.kind] ?? 0) >= state.pending.lastAmount!;
  const face = card.face, top = state.discard.at(-1)!.face;
  return face.color === 'wild' || face.color === state.activeColor || (face.kind === top.kind && (face.kind !== 'number' || face.value === top.value));
}
function mercy(state: GameState, player: number): boolean {
  const seat = state.players[player];
  if (seat.eliminated || seat.hand.length < 25) return false;
  const count = seat.hand.length;
  state.removed.push(...seat.hand); seat.hand = []; seat.eliminated = true; seat.unoDeclared = false;
  setWindows(state, windows(state).filter(w => w.player !== player));
  logEvent(state, 'eliminated', `${seat.name} có ${count} lá và bị loại theo luật Mercy. Bài được để riêng đến lần xáo tiếp theo.`, player, undefined, count);
  return true;
}
function finish(state: GameState, finisher?: number): boolean {
  const alive = living(state);
  const firstEmpty = alive.find(i => !state.players[i].hand.length);
  const winner = finisher !== undefined && !state.players[finisher].eliminated && !state.players[finisher].hand.length ? finisher : firstEmpty ?? (alive.length === 1 ? alive[0] : undefined);
  if (winner === undefined) return false;
  clearWindows(state);
  finishRound(state, winner, noMercyScore);
  const bonus = state.players.filter(p => p.eliminated&&!p.forfeited).length * 250;
  state.roundScore += bonus; state.scores[winner] += bonus;
  const winLog = state.logs.at(-1)!;
  winLog.text = `${state.players[winner].name} thắng vòng, nhận ${state.roundScore} điểm${bonus ? ` (gồm ${bonus} điểm thưởng loại người)` : ''}.`;
  return true;
}
export function createNoMercy(options: GameOptions): GameState {
  const count = Array.isArray(options.players) ? options.players.length : options.players ?? 4;
  if (count < 2 || count > 6) throw new Error('No Mercy hỗ trợ 2–6 người.');
  const state = createBase(options, buildNoMercyDeck(), 'no-mercy'); state.custom = {};
  let opening = state.deck.pop()!;
  // Ignored opening actions remain in the discard, never vanish from the game.
  state.discard.push(opening);
  while (opening.face.kind !== 'number') { opening = state.deck.pop()!; state.discard.push(opening); }
  state.activeColor = opening.face.color as GameState['activeColor'];
  clearWindows(state);
  logEvent(state, 'start', `No Mercy: mở đầu bằng số ${opening.face.value}, bỏ qua mọi tác dụng mở đầu.`);
  return state;
}
function noMercyAct(original: GameState, action: GameAction): ActionResult {
  const uno = handleUno(original, action); if (uno) return uno;
  const error = validateTurn(original, action); if (error) return { state: original, error };
  if (original.phase === 'choose-color' && original.pending?.kind === 'roulette') {
    if (action.type !== 'choose-color' || !CLASSIC_COLORS.includes(action.color)) return { state: original, error: 'Người bị Roulette phải chọn một trong bốn màu.' };
    const state = structuredClone(original), pending = state.pending!;
    prepareAction(state, action.player, true);
    state.activeColor = action.color;
    logEvent(state, 'color', `${state.players[action.player].name} chọn ${COLOR_NAMES[action.color]} cho Roulette.`, action.player);
    let drawn = 0;
    // Roulette explicitly reveals each card. These are public logs, unlike ordinary draw events.
    for (;;) {
      const [card] = drawCards(state, action.player, 1); if (!card) break;
      drawn++;
      logEvent(state, 'reveal', `Roulette lật ${noMercyName(card.face)}.`, action.player, card.face);
      if (card.face.color === action.color) break;
    }
    mercy(state, action.player);
    state.pending = null; state.phase = 'turn'; state.current = nextPlayer(state, action.player);
    logEvent(state, 'penalty', `${state.players[action.player].name} nhận ${drawn} lá Roulette và mất lượt.`, action.player, undefined, drawn);
    finish(state, pending.finisher);
    return { state };
  }
  if (action.type === 'accept') {
    if (original.pending?.kind !== 'stack') return { state: original, error: 'Không có chuỗi bài phạt đang chờ.' };
    const state = structuredClone(original), pending = state.pending!;
    prepareAction(state, action.player, true);
    const drawn = drawCards(state, action.player, pending.amount!).length;
    logEvent(state, 'penalty', `${state.players[action.player].name} nhận ${drawn} lá từ chuỗi +${pending.amount} và mất lượt.`, action.player, undefined, drawn);
    mercy(state, action.player);
    state.pending = null; state.phase = 'turn'; state.current = nextPlayer(state, action.player);
    finish(state, pending.finisher);
    return { state };
  }
  if (!['turn', 'drawn'].includes(original.phase)) return { state: original, error: 'Hãy giải quyết tác dụng đang chờ.' };
  if (action.type === 'play') {
    const card = original.players[action.player].hand.find(c => c.id === action.cardId);
    if (!card) return { state: original, error: 'Lá bài không có trên tay bạn.' };
    if (original.phase === 'drawn' && original.drawnCardId !== card.id) return { state: original, error: 'Bạn phải đánh chính lá vừa rút được.' };
    if (!canPlay(original, card)) return { state: original, error: original.pending?.kind === 'stack' ? `Chỉ cộng dồn bằng lá phạt từ +${original.pending.lastAmount} trở lên.` : 'Lá này chưa trùng màu, số hoặc ký hiệu đang áp dụng.' };
    const needsTarget = card.face.kind === 'number' && card.face.value === 7;
    if (needsTarget && (!Number.isInteger(action.target) || !original.players[action.target!] || original.players[action.target!].eliminated || action.target === action.player)) return { state: original, error: 'Lá 7 bắt buộc chọn một người còn trong vòng để đổi tay.' };
    if (card.face.color === 'wild' && card.face.kind !== 'roulette' && (!action.color || !CLASSIC_COLORS.includes(action.color))) return { state: original, error: 'Hãy chọn màu cho lá Wild.' };
    const state = structuredClone(original), previousPenalty = state.pending?.kind === 'stack' ? state.pending : null;
    prepareAction(state, action.player, original.phase === 'turn');
    const hand = state.players[action.player].hand;
    const [played] = hand.splice(hand.findIndex(c => c.id === card.id), 1);
    state.pending = null; state.phase = 'turn'; state.drawnCardId = null; state.emptyPasses = 0;
    state.stats.played[action.player]++;
    if (played.face.kind === 'discard-all') {
      const extras = hand.filter(c => c.face.color === played.face.color);
      state.players[action.player].hand = hand.filter(c => c.face.color !== played.face.color);
      state.discard.push(...extras); state.stats.played[action.player] += extras.length;
      logEvent(state, 'discard-all', `${state.players[action.player].name} bỏ thêm ${extras.length} lá cùng màu dưới Discard All.`, action.player, undefined, extras.length);
    }
    state.discard.push(played);
    if (played.face.color !== 'wild') state.activeColor = played.face.color;
    else if (played.face.kind !== 'roulette') state.activeColor = action.color!;
    logEvent(state, 'play', `${state.players[action.player].name} đánh ${noMercyName(played.face)}.`, action.player, played.face);
    const touched = [action.player];
    if (played.face.kind === 'number' && played.face.value === 7) {
      [state.players[action.player].hand, state.players[action.target!].hand] = [state.players[action.target!].hand, state.players[action.player].hand];
      touched.push(action.target!);
      logEvent(state, 'swap', `${state.players[action.player].name} đổi tay với ${state.players[action.target!].name}.`, action.player);
    } else if (played.face.kind === 'number' && played.face.value === 0) {
      const alive = living(state), old = state.players.map(p => p.hand);
      for (const from of alive) state.players[nextPlayer(state, from)].hand = old[from];
      touched.push(...alive.filter(i => i !== action.player));
      logEvent(state, 'rotate-hands', 'Mọi tay bài chuyển sang người tiếp theo theo chiều chơi.', action.player);
    }
    exposeUno(state, touched, action.uno ? action.player : undefined);
    const finisher = previousPenalty?.finisher ?? (state.players[action.player].hand.length === 0 ? action.player : undefined);
    if (penalties[played.face.kind]) {
      let victim: number;
      if (played.face.kind === 'wild-reverse4') {
        state.direction = state.direction === 1 ? -1 : 1;
        victim = living(state).length === 2 ? action.player : nextPlayer(state, action.player);
      } else victim = nextPlayer(state, action.player);
      state.current = victim;
      state.pending = { kind: 'stack', player: victim, offender: action.player, amount: (previousPenalty?.amount ?? 0) + penalties[played.face.kind], lastAmount: penalties[played.face.kind], ...(finisher !== undefined ? { finisher } : {}) };
      return { state };
    }
    if (played.face.kind === 'roulette') {
      const victim = nextPlayer(state, action.player);
      state.current = victim; state.phase = 'choose-color';
      state.pending = { kind: 'roulette', player: victim, offender: action.player, returnTo: nextPlayer(state, victim), ...(finisher !== undefined ? { finisher } : {}) };
      return { state };
    }
    if (played.face.kind === 'reverse') {
      state.direction = state.direction === 1 ? -1 : 1;
      state.current = living(state).length === 2 ? action.player : nextPlayer(state, action.player);
    } else if (played.face.kind === 'skip') state.current = nextPlayer(state, action.player, 2);
    else if (played.face.kind === 'skip-all') state.current = action.player;
    else state.current = nextPlayer(state, action.player);
    finish(state, finisher);
    return { state };
  }
  if (action.type === 'draw') {
    if (original.pending?.kind === 'stack') return { state: original, error: 'Chọn nhận toàn bộ hình phạt, hoặc đánh một lá cộng dồn hợp lệ.' };
    if (original.phase === 'drawn') return { state: original, error: 'Bạn phải đánh lá vừa rút được, không được rút tiếp hoặc bỏ lượt.' };
    if (original.players[action.player].hand.some(c => canPlay(original, c))) return { state: original, error: 'Bạn đang có lá hợp lệ. No Mercy yêu cầu đánh một lá.' };
    const state = structuredClone(original); prepareAction(state, action.player, true);
    let drawn = 0, playable: Card | undefined;
    for (;;) {
      const [card] = drawCards(state, action.player, 1); if (!card) break;
      drawn++;
      if (mercy(state, action.player)) break;
      if (canPlay(state, card)) { playable = card; break; }
    }
    logEvent(state, 'draw', `${state.players[action.player].name} rút ${drawn} lá${playable ? ' đến khi gặp lá đánh được' : ''}.`, action.player, undefined, drawn);
    if (playable) { state.phase = 'drawn'; state.drawnCardId = playable.id; state.emptyPasses = 0; }
    else {
      state.current = nextPlayer(state, action.player); state.drawnCardId = null; state.emptyPasses = drawn ? 0 : state.emptyPasses + 1;
      if (!finish(state) && !drawn && state.emptyPasses >= living(state).length && living(state).every(i => state.players[i].hand.every(c => !canPlay(state, c)))) {
        state.phase = 'stalled'; logEvent(state, 'stalled', 'Không ai có thể đánh và không còn lá để rút; vòng dừng, không gán người thắng.');
      }
    }
    return { state };
  }
  return { state: original, error: 'Hành động này không hợp lệ trong No Mercy.' };
}
export function noMercyName(face: CardFace): string {
  if (face.kind === 'number') return `${face.value} ${COLOR_NAMES[face.color as GameState['activeColor']]}`;
  return ({ draw2: '+2', draw4: '+4', reverse: 'Đảo chiều', skip: 'Mất lượt', 'discard-all': 'Bỏ tất cả cùng màu', 'skip-all': 'Bỏ lượt tất cả', 'wild-reverse4': 'Wild Đảo chiều +4', wild6: 'Wild +6', wild10: 'Wild +10', roulette: 'Roulette màu' } as Record<string, string>)[face.kind] ?? face.kind;
}
function noMercyView(state: GameState, player: number): PlayerView {
  const notice = state.phase === 'round-over' ? 'Vòng đã kết thúc.' : state.players[player].eliminated ? 'Bạn đã bị loại. Theo dõi các ghế còn lại để xem kết quả.' : state.current !== player ? `${state.players[state.current].name} đang suy nghĩ…` : state.pending?.kind === 'roulette' ? 'Bạn bị Roulette: chọn màu muốn rút đến.' : state.pending?.kind === 'stack' ? `Nhận +${state.pending.amount}, hoặc cộng dồn bằng lá từ +${state.pending.lastAmount} trở lên.` : state.phase === 'drawn' ? 'Bạn phải đánh lá vừa rút. Chọn màu hoặc mục tiêu nếu lá yêu cầu.' : 'Đánh lá hợp lệ; nếu không có, rút đến khi gặp lá đánh được.';
  const view = baseView(state, player, { colors: CLASSIC_COLORS, notice, ruleSummary: NO_MERCY_SUMMARY });
  decorateUno(view, state, player);
  if (state.current === player && !state.players[player].eliminated && ['turn', 'drawn'].includes(state.phase)) {
    view.playableIds = state.players[player].hand.filter(c => (state.phase !== 'drawn' || c.id === state.drawnCardId) && canPlay(state, c)).map(c => c.id);
    view.canAccept = state.pending?.kind === 'stack';
    view.canDraw = state.phase === 'turn' && !state.pending && !view.playableIds.length;
  }
  if (state.players[player].eliminated) { view.canCallUno = false; view.catchable = []; }
  for (const card of view.hand) view.requirements[card.id] = {
    ...(card.face.color === 'wild' && card.face.kind !== 'roulette' ? { color: true } : {}),
    ...(card.face.kind === 'number' && card.face.value === 7 ? { target: true } : {}),
  };
  return view;
}
export const noMercyAdapter: EngineAdapter = { create: createNoMercy, act: noMercyAct, view: noMercyView };
