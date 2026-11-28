import type { ActionResult, Card, CardFace, Color, EngineAdapter, GameAction, GameOptions, GameState, PlayerView } from './types.ts';
import { baseView, CLASSIC_COLORS, COLOR_NAMES, createBase, DARK_COLORS, drawCards, faceOf, hashSeed, logEvent, nextPlayer, shuffle, livingSeats } from './core.ts';
import { clearWindows, completeIfEmpty, decorateUno, exposeUno, handleUno, prepareAction, validateTurn } from './variant-shared.ts';

/** Each side matches GDR44's exact counts. Pairing is an explicitly disclosed seeded web adaptation. */
export function buildFlipDeck(seed: string | number): Card[] {
  function sideFaces(colors: Color[], dark: boolean): CardFace[] {
    const result: CardFace[] = [];
    for (const color of colors) {
      for (let value = 1; value <= 9; value++) for (let i = 0; i < 2; i++) result.push({ color, kind: 'number', value });
      for (const kind of [dark ? 'draw5' : 'draw1', 'reverse', dark ? 'skip-all' : 'skip', 'flip']) for (let i = 0; i < 2; i++) result.push({ color, kind });
    }
    for (const kind of ['wild', dark ? 'wild-color' : 'wild2']) for (let i = 0; i < 4; i++) result.push({ color: 'wild', kind });
    return result;
  }
  const light = sideFaces(CLASSIC_COLORS, false);
  const dark = shuffle({ rng: hashSeed(`flip-pairing:${seed}`) }, sideFaces(DARK_COLORS, true));
  return light.map((face, i) => ({ id: `flip-${i}`, face, back: dark[i] }));
}
export function flipColors(state: Pick<GameState, 'side'>): Color[] { return state.side === 'light' ? CLASSIC_COLORS : DARK_COLORS; }
export function flipScore(face: CardFace): number {
  if (face.kind === 'number') return face.value ?? 0;
  return ({ draw1: 10, draw5: 20, reverse: 20, skip: 20, 'skip-all': 30, flip: 20, wild: 40, wild2: 50, 'wild-color': 60 } as Record<string, number>)[face.kind] ?? 0;
}
export const FLIP_SUMMARY = [
  '112 lá hai mặt. Sáng: đỏ/vàng/xanh lá/xanh dương; tối: hồng/xanh ngọc/cam/tím.',
  'Lá Flip lật toàn bộ tay, đảo cả chồng bỏ lẫn chồng rút. Lá Flip vừa đánh xuống đáy chồng bỏ.',
  'Mặt tối có +5, Bỏ lượt tất cả, và Wild rút đến màu đã chọn. Wild +2 / Rút màu có challenge.',
  'Mặt không chơi của bài đối thủ và lá trên chồng rút được công khai như bộ bài vật lý.',
  'Chuyển thể web: ghép hai mặt bằng seed; Flip mở đầu lật sang tối. Nếu lật lộ Wild, người lật chọn màu, không kích hoạt tác dụng mới.',
];
function canPlay(state: GameState, card: Card): boolean {
  const face = faceOf(state, card), top = faceOf(state, state.discard.at(-1)!);
  return face.color === 'wild' || face.color === state.activeColor || (face.kind === 'number' && top.kind === 'number' ? face.value === top.value : face.kind !== 'number' && face.kind === top.kind);
}
function flipPiles(state: GameState, chooser: number, returnTo: number): void {
  state.side = state.side === 'light' ? 'dark' : 'light';
  state.deck.reverse(); state.discard.reverse();
  const top = faceOf(state, state.discard.at(-1)!);
  state.current = returnTo;
  if (top.color === 'wild') {
    state.activeColor = flipColors(state)[0];
    state.current = chooser; state.phase = 'choose-color';
    state.pending = { kind: 'flip-color', player: chooser, returnTo };
  } else state.activeColor = top.color;
  logEvent(state, 'flip', `Lật toàn bộ bài sang mặt ${state.side === 'light' ? 'sáng' : 'tối'}. Không kích hoạt lại lá vừa lộ.`, chooser);
}
export function createFlip(options: GameOptions): GameState {
  const state = createBase(options, buildFlipDeck(options.seed), 'flip');
  state.custom = {};
  let opening = state.deck.pop()!;
  while (opening.face.kind === 'wild2') {
    state.deck.push(opening); state.deck = shuffle(state, state.deck); opening = state.deck.pop()!;
  }
  state.discard.push(opening);
  clearWindows(state);
  const first = state.current;
  if (opening.face.color !== 'wild') state.activeColor = opening.face.color;
  if (opening.face.kind === 'wild') {
    state.phase = 'choose-color'; state.pending = { kind: 'opening-color', player: first, returnTo: first };
  } else if (opening.face.kind === 'reverse') {
    state.direction = -1; state.current = state.dealer;
  } else if (opening.face.kind === 'skip') state.current = nextPlayer(state, first);
  else if (opening.face.kind === 'draw1') {
    drawCards(state, first, 1); state.current = nextPlayer(state, first);
    logEvent(state, 'penalty', `${state.players[first].name} rút 1 lá và mất lượt do lá mở đầu.`, first, undefined, 1);
  } else if (opening.face.kind === 'flip') flipPiles(state, first, first);
  logEvent(state, 'start', `UNO Flip: bắt đầu ở mặt ${state.side === 'light' ? 'sáng' : 'tối'}.`);
  return state;
}
function drawUntilColor(state: GameState, player: number, color: Color): number {
  let count = 0;
  for (;;) {
    const [card] = drawCards(state, player, 1);
    if (!card) break;
    count++;
    if (faceOf(state, card).color === color) break;
  }
  return count;
}
function payPenalty(state: GameState, player: number, kind: string, chosenColor: Color, extra = 0): number {
  const count = kind === 'wild-color' ? drawUntilColor(state, player, chosenColor) : drawCards(state, player, 2).length;
  return count + drawCards(state, player, extra).length;
}
function flipAct(original: GameState, action: GameAction): ActionResult {
  const uno = handleUno(original, action); if (uno) return uno;
  const error = validateTurn(original, action); if (error) return { state: original, error };
  if (original.phase === 'choose-color') {
    if (action.type !== 'choose-color' || !flipColors(original).includes(action.color)) return { state: original, error: 'Hãy chọn một màu thuộc mặt đang chơi.' };
    const state = structuredClone(original); prepareAction(state, action.player);
    state.activeColor = action.color; state.current = state.pending?.returnTo ?? state.current;
    state.pending = null; state.phase = 'turn';
    logEvent(state, 'color', `${state.players[action.player].name} chọn màu ${COLOR_NAMES[action.color]}.`, action.player);
    return { state };
  }
  if (original.phase === 'challenge') {
    if ((action.type !== 'challenge' && action.type !== 'accept') || !original.pending || original.pending.player !== action.player) return { state: original, error: 'Hãy chọn chấp nhận hình phạt hoặc thách thức.' };
    const state = structuredClone(original), pending = state.pending!;
    prepareAction(state, action.player, true);
    const offender = pending.offender!, guilty = !!pending.guilty;
    if (action.type === 'challenge') {
      state.stats.challenges[action.player]++;
      state.privateReveal = { viewer: action.player, player: offender, cards: (pending.reveal ?? []).map(c => ({ ...faceOf(state, c) })), guilty, revision: state.revision };
      if (guilty) {
        const count = payPenalty(state, offender, pending.kind, pending.chosenColor!);
        logEvent(state, 'challenge-won', `${state.players[action.player].name} thách thức đúng. ${state.players[offender].name} rút ${count} lá; người thách thức giữ lượt.`, action.player, undefined, count);
        state.current = action.player;
      } else {
        const count = payPenalty(state, action.player, pending.kind, pending.chosenColor!, 2);
        logEvent(state, 'challenge-lost', `Thách thức sai: ${state.players[action.player].name} rút ${count} lá và mất lượt.`, action.player, undefined, count);
        state.current = nextPlayer(state, action.player);
      }
    } else {
      const count = payPenalty(state, action.player, pending.kind, pending.chosenColor!);
      logEvent(state, 'penalty', `${state.players[action.player].name} chấp nhận rút ${count} lá và mất lượt.`, action.player, undefined, count);
      state.current = nextPlayer(state, action.player);
    }
    state.pending = null; state.phase = 'turn'; state.drawnCardId = null;
    completeIfEmpty(state, flipScore);
    return { state };
  }
  if (!['turn', 'drawn'].includes(original.phase)) return { state: original, error: 'Hãy xử lý quyết định đang chờ trước.' };
  if (action.type === 'play') {
    const card = original.players[action.player].hand.find(c => c.id === action.cardId);
    if (!card) return { state: original, error: 'Lá bài không có trên tay bạn.' };
    if (original.phase === 'drawn' && original.drawnCardId !== card.id) return { state: original, error: 'Sau khi rút, bạn chỉ được đánh lá vừa rút.' };
    if (!canPlay(original, card)) return { state: original, error: 'Lá này không trùng màu, số hoặc ký hiệu với lá đang áp dụng.' };
    const face = faceOf(original, card);
    if (face.color === 'wild' && (!action.color || !flipColors(original).includes(action.color))) return { state: original, error: 'Hãy chọn màu cho lá Wild.' };
    const state = structuredClone(original); prepareAction(state, action.player, original.phase === 'turn');
    const previousColor = state.activeColor;
    const hand = state.players[action.player].hand;
    const [played] = hand.splice(hand.findIndex(c => c.id === card.id), 1);
    state.discard.push(played); state.stats.played[action.player]++;
    state.activeColor = face.color === 'wild' ? action.color! : face.color;
    state.drawnCardId = null; state.phase = 'turn'; state.pending = null; state.emptyPasses = 0;
    logEvent(state, 'play', `${state.players[action.player].name} đánh ${flipName(face)}.`, action.player, face);
    exposeUno(state, [action.player], action.uno ? action.player : undefined);
    const victim = nextPlayer(state, action.player);
    switch (face.kind) {
      case 'wild2': case 'wild-color':
        state.current = victim; state.phase = 'challenge';
        state.pending = { kind: face.kind, player: victim, offender: action.player, previousColor, chosenColor: action.color!,
          ...(face.kind === 'wild2' ? { amount: 2 } : {}), guilty: hand.some(c => faceOf(state, c).color === previousColor), reveal: structuredClone(hand) };
        return { state };
      case 'draw1': case 'draw5': {
        const amount = face.kind === 'draw1' ? 1 : 5;
        const cards = drawCards(state, victim, amount);
        logEvent(state, 'penalty', `${state.players[victim].name} rút ${cards.length} lá và mất lượt.`, victim, undefined, cards.length);
        state.current = nextPlayer(state, victim);
        break;
      }
      case 'reverse':
        state.direction = state.direction === 1 ? -1 : 1;
        state.current = livingSeats(state).length === 2 ? action.player : nextPlayer(state, action.player);
        break;
      case 'skip': state.current = nextPlayer(state, action.player, 2); break;
      case 'skip-all': state.current = action.player; break;
      case 'flip': flipPiles(state, action.player, victim); break;
      default: state.current = victim;
    }
    completeIfEmpty(state, flipScore);
    return { state };
  }
  if (action.type === 'draw') {
    if (original.phase !== 'turn') return { state: original, error: 'Bạn đã rút. Hãy đánh lá vừa rút hoặc bỏ lượt.' };
    const state = structuredClone(original); prepareAction(state, action.player, true);
    const drawn = drawCards(state, action.player, 1);
    logEvent(state, 'draw', `${state.players[action.player].name} rút ${drawn.length} lá.`, action.player, undefined, drawn.length);
    if (drawn.length && canPlay(state, drawn[0])) { state.drawnCardId = drawn[0].id; state.phase = 'drawn'; state.emptyPasses = 0; }
    else {
      state.drawnCardId = null; state.phase = 'turn'; state.current = nextPlayer(state);
      state.emptyPasses = drawn.length ? 0 : state.emptyPasses + 1;
      if (!drawn.length && state.emptyPasses >= livingSeats(state).length && state.players.every(p => p.hand.every(c => !canPlay(state, c)))) {
        state.phase = 'stalled'; logEvent(state, 'stalled', 'Mọi người đều không thể đánh, không còn bài để rút. Vòng dừng và không có người thắng.');
      }
    }
    return { state };
  }
  if (action.type === 'pass' && original.phase === 'drawn') {
    const state = structuredClone(original); prepareAction(state, action.player);
    state.phase = 'turn'; state.drawnCardId = null; state.current = nextPlayer(state);
    logEvent(state, 'pass', `${state.players[action.player].name} giữ lá vừa rút.`, action.player);
    return { state };
  }
  return { state: original, error: 'Hành động không hợp lệ trong UNO Flip.' };
}
export function flipName(face: CardFace): string {
  if (face.kind === 'number') return `${face.value} ${COLOR_NAMES[face.color as Color]}`;
  return ({ draw1: '+1', draw5: '+5', reverse: 'Đảo chiều', skip: 'Mất lượt', 'skip-all': 'Bỏ lượt tất cả', flip: 'Flip', wild: 'Đổi màu', wild2: 'Wild +2', 'wild-color': 'Rút đến màu' } as Record<string, string>)[face.kind] ?? face.kind;
}
function flipView(state: GameState, player: number): PlayerView {
  const notice = state.phase === 'round-over' ? 'Vòng đã kết thúc.' : state.current !== player ? `${state.players[state.current].name} đang suy nghĩ…` : state.phase === 'choose-color' ? 'Chọn màu để tiếp tục trên mặt đang chơi.' : state.phase === 'challenge' ? state.pending?.kind === 'wild-color' ? 'Chấp nhận rút đến màu đã chọn, hoặc thách thức người vừa đánh.' : 'Chấp nhận rút 2 lá, hoặc thách thức. Thách thức sai rút 4.' : state.phase === 'drawn' ? 'Chỉ lá vừa rút được phép đánh. Bạn cũng có thể giữ lại.' : 'Đánh lá cùng màu, số hoặc ký hiệu; hoặc rút 1 lá.';
  const view = baseView(state, player, { colors: flipColors(state), notice, ruleSummary: FLIP_SUMMARY });
  // The underside of the discard is not physically visible. Do not leak the synthetic pair.
  view.topCard = { id: view.topCard.id, face: view.topCard.face };
  view.players = view.players.map((p, i) => ({ ...p, ...(i !== player ? { visibleBacks: state.players[i].hand.map(c => ({ ...(state.side === 'light' ? c.back! : c.face) })) } : {}) }));
  const deckTop = state.deck.at(-1);
  if (deckTop) view.drawBack = { ...(state.side === 'light' ? deckTop.back! : deckTop.face) };
  decorateUno(view, state, player);
  if (state.current === player) {
    if (['turn', 'drawn'].includes(state.phase)) {
      view.playableIds = state.players[player].hand.filter(c => (state.phase !== 'drawn' || c.id === state.drawnCardId) && canPlay(state, c)).map(c => c.id);
      view.canDraw = state.phase === 'turn'; view.canPass = state.phase === 'drawn';
    }
    view.canAccept = state.phase === 'challenge'; view.canChallenge = state.phase === 'challenge';
  }
  for (const card of view.hand) view.requirements[card.id] = card.face.color === 'wild' ? { color: true, ...(['wild2', 'wild-color'].includes(card.face.kind) ? { bluff: state.players[player].hand.some(c => faceOf(state, c).color === state.activeColor) } : {}) } : {};
  return view;
}
export const flipAdapter: EngineAdapter = { create: createFlip, act: flipAct, view: flipView };
