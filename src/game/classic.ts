import type { ActionResult, Card, CardFace, EngineAdapter, GameAction, GameMode, GameOptions, GameState, PlayerView } from './types.ts';
import { baseView, CLASSIC_COLORS, COLOR_NAMES, createBase, drawCards, faceOf, finishRound, logEvent, nextPlayer, shuffle, livingSeats } from './core.ts';

export function createClassicDeck(): Card[] {
  const cards: Card[] = [];
  const add = (face: CardFace) => cards.push({ id: `c${String(cards.length).padStart(3, '0')}`, face });
  for (const color of CLASSIC_COLORS) {
    add({ color, kind: 'number', value: 0 });
    for (let value = 1; value <= 9; value++) for (let copy = 0; copy < 2; copy++) add({ color, kind: 'number', value });
    for (const kind of ['skip', 'reverse', 'draw2']) for (let copy = 0; copy < 2; copy++) add({ color, kind });
  }
  for (const kind of ['wild', 'wild4']) for (let copy = 0; copy < 4; copy++) add({ color: 'wild', kind });
  return cards;
}
export interface ClassicConfig {
  mode?: GameMode; deckFactory: () => Card[]; dealCount: number; maxPlayers: number;
  drawKind: string; drawAmount: number; wildKind: string; wildAmount: number; ruleSummary?: string[];
}
export const CLASSIC_CONFIG: ClassicConfig = { deckFactory: createClassicDeck, dealCount: 7, maxPlayers: 10, drawKind: 'draw2', drawAmount: 2, wildKind: 'wild4', wildAmount: 4 };
const CLASSIC_STACK_RULE = '+2 và Wild +4 cộng dồn với lá bằng hoặc cao hơn lá phạt trước, bất kể màu. Người nhận rút toàn bộ và mất lượt.';

function stackAmount(face: CardFace): number {
  if (face.kind === 'draw2') return 2;
  if (face.kind === 'wild4') return 4;
  return 0;
}
export function isClassicPlayable(state: GameState, card: Card): boolean {
  const face = faceOf(state, card);
  if (state.pending?.kind === 'stack') return stackAmount(face) >= state.pending.lastAmount!;
  const top = faceOf(state, state.discard.at(-1)!);
  return face.color === 'wild' || face.color === state.activeColor || (face.kind === top.kind && (face.kind !== 'number' || face.value === top.value));
}
function clearWindows(state: GameState): void { state.unoWindow = null; state.unoWindows = []; }
function windows(state: GameState): { player: number; openedAt: number }[] {
  return state.unoWindows?.length ? state.unoWindows : (state.unoWindow ? [state.unoWindow] : []);
}
function setUnoWindows(state: GameState, candidates: number[], declaredPlayer?: number): void {
  const result = [...new Set(candidates)].filter(i => state.players[i].hand.length === 1 && !state.players[i].unoDeclared).map(player => ({ player, openedAt: state.revision }));
  if (declaredPlayer !== undefined && state.players[declaredPlayer].hand.length === 1) {
    state.players[declaredPlayer].unoDeclared = true;
    logEvent(state, 'uno', `${state.players[declaredPlayer].name} hô UNO!`, declaredPlayer);
  }
  state.unoWindows = result.filter(w => !state.players[w.player].unoDeclared);
  state.unoWindow = state.unoWindows[0] ?? null;
}
function checkWinner(state: GameState, stackFinisher?: number): void {
  if (state.phase === 'challenge' || state.pending?.kind === 'stack') return;
  if (stackFinisher !== undefined) {
    // Resolve in the order players emptied their hands, even if the stack wrapped round.
    let seat = stackFinisher;
    for (let i = 0; i < state.players.length; i++, seat = nextPlayer(state, seat)) {
      const player = state.players[seat];
      if (!player.eliminated && player.hand.length === 0) { finishRound(state, seat); return; }
    }
    return;
  }
  const winner = state.players.findIndex(p => !p.eliminated && p.hand.length === 0);
  if (winner >= 0) finishRound(state, winner);
}
export function createClassicGame(options: GameOptions, config: ClassicConfig = CLASSIC_CONFIG): GameState {
  const mode = config.mode ?? (options.mode === 'custom' || options.custom?.sevenZero ? 'custom' : 'classic');
  const count = Array.isArray(options.players) ? options.players.length : options.players ?? 4;
  if (count > config.maxPlayers) throw new Error(`Chế độ này hỗ trợ tối đa ${config.maxPlayers} người.`);
  const state = createBase({ ...options, custom: {
    ...(mode === 'custom' ? { sevenZero: !!options.custom?.sevenZero } : {}),
    ...(mode === 'classic' || mode === 'custom' ? { stacking: true } : {}),
  } }, config.deckFactory(), mode, config.dealCount);
  let card = state.deck.pop()!;
  while (card.face.kind === config.wildKind) { state.deck.push(card); state.deck = shuffle(state, state.deck); card = state.deck.pop()!; }
  state.discard.push(card);
  const face = card.face;
  if (face.color !== 'wild') state.activeColor = face.color;
  if (face.kind === 'wild') {
    state.phase = 'choose-color'; state.pending = { kind: 'opening-color', player: state.current };
    logEvent(state, 'opening', `${state.players[state.current].name} chọn màu mở đầu.`, state.current, face);
  } else if (face.kind === 'reverse') {
    state.direction = -1; state.current = state.dealer;
    logEvent(state, 'opening', 'Lá mở đầu Đổi chiều: người chia bài đi trước, theo chiều ngược.', state.current, face);
  } else if (face.kind === 'skip') {
    const skipped = state.current; state.current = nextPlayer(state);
    logEvent(state, 'opening', `Lá mở đầu Mất lượt: ${state.players[skipped].name} bị bỏ lượt.`, skipped, face);
  } else if (face.kind === config.drawKind) {
    const victim = state.current; drawCards(state, victim, config.drawAmount); state.current = nextPlayer(state);
    logEvent(state, 'opening', `Lá mở đầu +${config.drawAmount}: ${state.players[victim].name} rút ${config.drawAmount} lá và mất lượt.`, victim, face, config.drawAmount);
  } else logEvent(state, 'opening', `Bắt đầu với ${face.value} ${COLOR_NAMES[state.activeColor]}.`, undefined, face);
  return state;
}
function reject(state: GameState, error: string): ActionResult { return { state, error }; }
export function actClassic(original: GameState, action: GameAction, config: ClassicConfig = CLASSIC_CONFIG): ActionResult {
  if (!action || !Number.isInteger(action.player) || !original.players[action.player] || original.players[action.player].eliminated) return reject(original, 'Người chơi không hợp lệ.');
  if (action.type === 'play' && ((action.uno !== undefined && typeof action.uno !== 'boolean') || (action.flex !== undefined && typeof action.flex !== 'boolean'))) return reject(original, 'Tùy chọn đánh bài không hợp lệ.');
  if (original.phase === 'round-over' || original.phase === 'stalled') return reject(original, 'Vòng này đã kết thúc. Hãy bắt đầu vòng mới.');
  const state = structuredClone(original);
  const actor = state.players[action.player];
  const isMyTurn = action.player === state.current;
  // Successful events advance an explicit logical revision. Invalid actions return the untouched state.
  state.revision++;
  if (state.privateReveal?.viewer === action.player && !['uno', 'catch'].includes(action.type)) state.privateReveal = null;
  if (action.type === 'uno') {
    if (actor.hand.length !== 1 || actor.unoDeclared) return reject(original, 'Chỉ hô UNO khi bạn còn đúng một lá và chưa hô.');
    actor.unoDeclared = true;
    state.unoWindows = windows(state).filter(w => w.player !== action.player); state.unoWindow = state.unoWindows[0] ?? null;
    logEvent(state, 'uno', `${actor.name} hô UNO!`, action.player);
    return { state };
  }
  if (action.type === 'catch') {
    if (action.target === action.player || !windows(state).some(w => w.player === action.target) || state.players[action.target].hand.length !== 1 || state.players[action.target].unoDeclared) return reject(original, 'Không thể bắt lỗi: cửa sổ UNO đã đóng hoặc người đó đã hô.');
    const count = drawCards(state, action.target, 2).length;
    state.stats.catches[action.player]++;
    state.unoWindows = windows(state).filter(w => w.player !== action.target); state.unoWindow = state.unoWindows[0] ?? null;
    logEvent(state, 'catch', `${actor.name} bắt lỗi UNO của ${state.players[action.target].name}: rút ${count} lá.`, action.player, undefined, count);
    return { state };
  }
  if (!isMyTurn) return reject(original, 'Chưa đến lượt bạn.');
  const stack = state.pending?.kind === 'stack' ? state.pending : null;
  if (stack && action.type !== 'play') {
    if (action.type !== 'accept') return reject(original, 'Hãy cộng dồn bằng một lá phạt hợp lệ hoặc nhận toàn bộ bài phạt.');
    clearWindows(state); state.stats.turns++;
    const count = drawCards(state, action.player, stack.amount!).length;
    state.current = nextPlayer(state); state.pending = null; state.emptyPasses = 0;
    logEvent(state, 'draw', `${actor.name} nhận phạt +${stack.amount}: rút ${count} lá và mất lượt.`, action.player, undefined, count);
    checkWinner(state, stack.finisher);
    return { state };
  }
  if (action.type === 'choose-color') {
    if (state.phase !== 'choose-color' || state.pending?.kind !== 'opening-color' || !CLASSIC_COLORS.includes(action.color)) return reject(original, 'Chưa cần chọn màu hoặc màu không hợp lệ.');
    state.activeColor = action.color; state.phase = 'turn'; state.pending = null;
    logEvent(state, 'color', `${actor.name} chọn màu ${COLOR_NAMES[action.color]}.`, action.player);
    return { state };
  }
  if (action.type === 'challenge' || action.type === 'accept') {
    if (state.phase !== 'challenge' || state.pending?.kind !== config.wildKind || state.pending.player !== action.player || state.pending.offender === undefined) return reject(original, 'Không có lá phạt Wild nào đang chờ bạn xử lý.');
    const effect = state.pending;
    const offender = effect.offender!;
    clearWindows(state);
    if (action.type === 'challenge') {
      state.stats.challenges[action.player]++;
      state.privateReveal = { viewer: action.player, player: offender, cards: (effect.reveal ?? []).map(c => ({ ...c.face })), guilty: !!effect.guilty, revision: state.revision };
      if (effect.guilty) {
        const count = drawCards(state, offender, config.wildAmount).length;
        logEvent(state, 'challenge', `${actor.name} thách thức đúng! ${state.players[offender].name} rút ${count} lá; ${actor.name} tiếp tục lượt.`, action.player, undefined, count);
      } else {
        const count = drawCards(state, action.player, config.wildAmount + 2).length; state.current = nextPlayer(state);
        logEvent(state, 'challenge', `Thách thức không đúng: ${actor.name} rút ${count} lá và mất lượt.`, action.player, undefined, count);
      }
    } else {
      const count = drawCards(state, action.player, config.wildAmount).length; state.current = nextPlayer(state);
      logEvent(state, 'draw', `${actor.name} nhận +${config.wildAmount}: rút ${count} lá và mất lượt.`, action.player, undefined, count);
    }
    state.phase = 'turn'; state.pending = null; state.drawnCardId = null; state.emptyPasses = 0;
    checkWinner(state);
    return { state };
  }
  if (!['turn', 'drawn'].includes(state.phase)) return reject(original, 'Hãy xử lý hiệu ứng đang chờ trước.');
  if (action.type === 'draw') {
    if (state.phase !== 'turn') return reject(original, 'Bạn đã rút một lá. Chỉ được đánh lá vừa rút hoặc bỏ qua.');
    clearWindows(state); state.stats.turns++;
    const drawn = drawCards(state, action.player, 1);
    logEvent(state, 'draw', drawn.length ? `${actor.name} rút 1 lá.` : `${actor.name} không thể rút: không còn lá để xáo.`, action.player, undefined, drawn.length);
    if (drawn.length) state.emptyPasses = 0; else state.emptyPasses++;
    if (drawn[0] && isClassicPlayable(state, drawn[0])) {
      state.phase = 'drawn'; state.drawnCardId = drawn[0].id;
    } else {
      state.current = nextPlayer(state); state.drawnCardId = null;
      if (!drawn.length && state.emptyPasses >= livingSeats(state).length && state.players.every(p => p.hand.every(c => !isClassicPlayable(state, c)))) {
        state.phase = 'stalled'; logEvent(state, 'stalled', 'Không còn lá để rút và không ai đánh được. Vòng hòa, không tự gán người thắng.');
      }
    }
    return { state };
  }
  if (action.type === 'pass') {
    if (state.phase !== 'drawn') return reject(original, 'Bạn chỉ được bỏ qua sau khi rút một lá có thể đánh.');
    state.phase = 'turn'; state.drawnCardId = null; state.current = nextPlayer(state);
    logEvent(state, 'pass', `${actor.name} giữ lá vừa rút và bỏ lượt.`, action.player);
    return { state };
  }
  if (action.type !== 'play') return reject(original, 'Hành động không hợp lệ trong lượt này.');
  const index = actor.hand.findIndex(c => c.id === action.cardId);
  if (index < 0) return reject(original, 'Lá này không nằm trong tay bạn.');
  const card = actor.hand[index], face = card.face;
  if (state.phase === 'drawn' && state.drawnCardId !== card.id) return reject(original, 'Sau khi rút, chỉ được đánh đúng lá vừa rút.');
  if (!isClassicPlayable(state, card)) return reject(original, stack ? `Chỉ cộng dồn bằng lá phạt từ +${stack.lastAmount} trở lên.` : `Lá này không khớp màu ${COLOR_NAMES[state.activeColor]}, số hoặc ký hiệu trên bàn.`);
  if (face.color === 'wild' && (!action.color || !CLASSIC_COLORS.includes(action.color))) return reject(original, 'Hãy chọn một màu cho lá Wild.');
  const swap = !!state.custom.sevenZero && face.kind === 'number' && face.value === 7;
  if (swap && (action.target === undefined || !Number.isInteger(action.target) || !state.players[action.target] || state.players[action.target].eliminated || action.target === action.player)) return reject(original, 'Lá 7 cần chọn một đối thủ để đổi tay bài.');
  if (state.phase === 'turn') state.stats.turns++;
  clearWindows(state);
  const oldColor = state.activeColor;
  const guilty = !state.custom.stacking && face.kind === config.wildKind && actor.hand.some(c => c.id !== card.id && c.face.color === oldColor);
  actor.hand.splice(index, 1); state.discard.push(card); state.stats.played[action.player]++;
  actor.unoDeclared = false; state.drawnCardId = null; state.phase = 'turn'; state.emptyPasses = 0;
  state.activeColor = face.color === 'wild' ? action.color! : face.color;
  const cardName = face.kind === 'number' ? `${face.value} ${COLOR_NAMES[state.activeColor]}` : ({ skip: 'Mất lượt', reverse: 'Đổi chiều', [config.drawKind]: `+${config.drawAmount}`, wild: 'Wild', [config.wildKind]: `Wild +${config.wildAmount}` }[face.kind] ?? face.kind);
  logEvent(state, 'play', `${actor.name} đánh ${cardName}${face.color === 'wild' ? `, chọn ${COLOR_NAMES[state.activeColor]}` : ''}.`, action.player, face);
  let unoCandidates = [action.player];
  if (swap) {
    const target = action.target!;
    [actor.hand, state.players[target].hand] = [state.players[target].hand, actor.hand];
    actor.unoDeclared = false; state.players[target].unoDeclared = false;
    unoCandidates = [action.player, target];
    logEvent(state, 'swap', `${actor.name} đổi tay bài với ${state.players[target].name}.`, action.player);
  } else if (state.custom.sevenZero && face.kind === 'number' && face.value === 0) {
    const hands = state.players.map(p => p.hand);
    unoCandidates = livingSeats(state);
    for (const i of unoCandidates) { state.players[nextPlayer(state, i)].hand = hands[i]; state.players[i].unoDeclared = false; }
    logEvent(state, 'rotate', 'Mọi người chuyền tay bài theo chiều chơi.', action.player);
  }
  const amount = state.custom.stacking ? stackAmount(face) : 0;
  if (amount) {
    state.current = nextPlayer(state, action.player);
    const finisher = stack?.finisher ?? (actor.hand.length === 0 ? action.player : undefined);
    state.pending = { kind: 'stack', player: state.current, offender: action.player, amount: (stack?.amount ?? 0) + amount, lastAmount: amount, ...(finisher !== undefined ? { finisher } : {}) };
  } else if (face.kind === 'reverse') {
    state.direction = state.direction === 1 ? -1 : 1;
    state.current = livingSeats(state).length === 2 ? action.player : nextPlayer(state, action.player);
    logEvent(state, 'reverse', livingSeats(state).length === 2 ? 'Hai người: Đổi chiều có tác dụng Mất lượt.' : 'Chiều chơi đã đảo ngược.', action.player);
  } else if (face.kind === 'skip') {
    const skipped = nextPlayer(state, action.player); state.current = nextPlayer(state, action.player, 2);
    logEvent(state, 'skip', `${state.players[skipped].name} mất lượt.`, skipped);
  } else if (face.kind === config.drawKind) {
    const victim = nextPlayer(state, action.player), count = drawCards(state, victim, config.drawAmount).length;
    state.current = nextPlayer(state, victim);
    logEvent(state, 'draw', `${state.players[victim].name} rút ${count} lá và mất lượt.`, victim, undefined, count);
  } else if (face.kind === config.wildKind) {
    state.current = nextPlayer(state, action.player); state.phase = 'challenge';
    state.pending = { kind: config.wildKind, player: state.current, offender: action.player, amount: config.wildAmount, previousColor: oldColor, chosenColor: state.activeColor, guilty, reveal: structuredClone(actor.hand) };
  } else state.current = nextPlayer(state, action.player);
  setUnoWindows(state, unoCandidates, action.uno ? action.player : undefined);
  checkWinner(state);
  return { state };
}
export function viewClassic(state: GameState, player: number, config: ClassicConfig = CLASSIC_CONFIG): PlayerView {
  const myTurn = player === state.current, me = state.players[player];
  const summary = [...(config.ruleSummary ?? ['108 lá · chia 7 lá · khớp màu, số hoặc ký hiệu', 'Rút 1 lá; chỉ đánh lá vừa rút hoặc bỏ qua', state.custom.stacking ? CLASSIC_STACK_RULE : '+4 được bluff và bị thách thức · không cộng dồn', 'Hô UNO khi còn 1 lá · bị bắt lỗi rút 2'])];
  if (state.custom.sevenZero) summary.push('Luật nhà 7–0: đổi/chuyền tay bài trước khi xét thắng');
  const stack = state.pending?.kind === 'stack' ? state.pending : null;
  let notice = myTurn ? 'Đến lượt bạn. Chọn lá sáng viền hoặc rút một lá.' : `Đang đến lượt ${state.players[state.current].name}.`;
  if (stack) notice = myTurn ? `Nhận +${stack.amount} hoặc nối bằng lá phạt từ +${stack.lastAmount} trở lên.` : `${state.players[state.current].name} đang xử lý ${stack.amount} lá phạt.`;
  if (state.phase === 'drawn') notice = myTurn ? 'Bạn chỉ được đánh lá vừa rút hoặc chọn Bỏ qua.' : `${state.players[state.current].name} đang quyết định với lá vừa rút.`;
  if (state.phase === 'choose-color') notice = myTurn ? 'Lá mở đầu là Wild. Bạn chọn màu bắt đầu.' : `${state.players[state.current].name} đang chọn màu mở đầu.`;
  if (state.phase === 'challenge') notice = myTurn ? `Bạn nhận +${config.wildAmount}. Chấp nhận rút ${config.wildAmount} hoặc thách thức; thách thức sai sẽ rút ${config.wildAmount + 2}.` : `${state.players[state.current].name} đang quyết định nhận hay thách thức +${config.wildAmount}.`;
  if (state.phase === 'round-over') notice = `${state.players[state.winner!].name} thắng vòng với ${state.roundScore} điểm.`;
  if (state.phase === 'stalled') notice = 'Không còn lá để rút và không ai đánh được. Vòng hòa, không tính điểm.';
  const view = baseView(state, player, { notice, ruleSummary: summary });
  if (myTurn && ['turn', 'drawn'].includes(state.phase)) {
    view.playableIds = me.hand.filter(c => (state.phase !== 'drawn' || c.id === state.drawnCardId) && isClassicPlayable(state, c)).map(c => c.id);
    view.canDraw = state.phase === 'turn' && !stack; view.canPass = state.phase === 'drawn';
    for (const card of me.hand) {
      const face = card.face;
      view.requirements[card.id] = {
        ...(face.color === 'wild' ? { color: true } : {}),
        ...(!state.custom.stacking && face.kind === config.wildKind && me.hand.some(c => c.id !== card.id && c.face.color === state.activeColor) ? { bluff: true } : {}),
        ...(state.custom.sevenZero && face.kind === 'number' && face.value === 7 ? { target: true } : {}),
      };
    }
  }
  view.catchable = windows(state).filter(w => w.player !== player && state.players[w.player].hand.length === 1 && !state.players[w.player].unoDeclared).map(w => w.player);
  view.canChallenge = myTurn && state.phase === 'challenge'; view.canAccept = myTurn && (!!stack || view.canChallenge);
  return view;
}
export const classicAdapter: EngineAdapter = { create: createClassicGame, act: actClassic, view: viewClassic };
export function createClassicAdapter(config: ClassicConfig): EngineAdapter {
  return { create: options => createClassicGame(options, config), act: (state, action) => actClassic(state, action, config), view: (state, player) => viewClassic(state, player, config) };
}
