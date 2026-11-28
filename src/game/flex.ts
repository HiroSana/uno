import type { ActionResult, Card, CardFace, EngineAdapter, GameAction, GameOptions, GameState, PlayerView } from './types.ts';
import { baseView, CLASSIC_COLORS, COLOR_NAMES, createBase, drawCards, logEvent, nextPlayer, livingSeats } from './core.ts';
import { clearWindows, completeIfEmpty, decorateUno, exposeUno, handleUno, prepareAction, validateTurn } from './variant-shared.ts';

/** 104 playable cards plus8 Power tokens. Only total112/8Power are verified by HMY99-4B71. */
export function buildFlexDeck(): Card[] {
  const cards: Card[] = [];
  CLASSIC_COLORS.forEach((color, colorIndex) => {
    for (let value = 1; value <= 8; value++) {
      cards.push({ id: `fx-${color}-${value}-regular`, face: { color, kind: 'number', value, ...([1, 4, 7].includes(value) ? { powerFlip: true } : {}) } });
      const altColor = CLASSIC_COLORS[(colorIndex + 1 + ((value - 1) % 3)) % 4];
      cards.push({ id: `fx-${color}-${value}-flex`, face: { color, kind: 'number', value, altColor } });
    }
    for (const kind of ['draw2', 'skip', 'reverse', 'flex-draw2', 'flex-skip', 'flex-reverse']) cards.push({ id: `fx-${color}-${kind}`, face: { color, kind } });
  });
  for (const kind of ['flex-target2', 'flex-wild4', 'flex-all2', 'wild-flip']) for (let i = 0; i < 4; i++) cards.push({ id: `fx-${kind}-${i}`, face: { color: 'wild', kind } });
  return cards;
}
export const FLEX_SUMMARY = [
  'Mỗi người có Power xanh/đỏ. Chỉ xanh mới dùng Flex; dùng xong chuyển đỏ. Khi mọi người cùng đỏ, tất cả trở lại xanh.',
  'Số có biểu tượng xoay bắt buộc đảo Power của người đánh; Wild All Flip đảo Power của mọi người.',
  'Số Flex được khớp bằng màu phụ, nhưng lượt sau luôn theo màu chính ở giữa lá.',
  'Flex +2: mọi đối thủ +1; Flex Skip: bỏ tất cả; Flex Reverse: đảo chiều rồi bỏ một người.',
  'Flex Wild chọn người +2/+4 hoặc tất cả +2. Khi dùng mặt Flex, mục tiêu vẫn giữ lượt; mặt thường của Wild +4 có challenge, tính cả Wild khác là trùng màu.',
  'Chuyển thể: 104 lá chơi + 8 Power. Tỉ lệ, ghép màu phụ và vị trí biểu tượng xoay là cấu hình web, chưa xác minh bản in. Challenge xét màu phụ khi Power còn xanh.',
];
function symbol(kind: string): string { return ['flex-draw2', 'flex-skip', 'flex-reverse'].includes(kind) ? kind.slice(5) : kind; }
function regularPlayable(state: GameState, card: Card): boolean {
  const face = card.face, top = state.discard.at(-1)!.face;
  return face.color === 'wild' || face.color === state.activeColor || (symbol(face.kind) === symbol(top.kind) && (face.kind !== 'number' || face.value === top.value));
}
function hasFlex(card: Card): boolean { return !!card.face.altColor || card.face.kind.startsWith('flex-'); }
function flexPlayable(state: GameState, player: number, card: Card): boolean {
  if (!state.players[player].power || !hasFlex(card)) return false;
  if (card.face.kind === 'number') {
    const top = state.discard.at(-1)!.face;
    return card.face.altColor === state.activeColor || (top.kind === 'number' && card.face.value === top.value);
  }
  return regularPlayable(state, card);
}
function canPlay(state: GameState, player: number, card: Card): boolean { return regularPlayable(state, card) || flexPlayable(state, player, card); }
function refreshPower(state: GameState): void {
  if (state.players.every(p => !p.power)) {
    state.players.forEach(p => { p.power = true; });
    logEvent(state, 'power-reset', 'Tất cả Power đều đỏ: nạp lại Power xanh cho mọi người.');
  }
}
function applyPower(state: GameState, player: number, card: Card, flex: boolean): void {
  if (flex) {
    state.players[player].power = false;
    logEvent(state, 'power', `${state.players[player].name} dùng Flex: Power chuyển đỏ.`, player);
  }
  if (card.face.powerFlip) {
    state.players[player].power = !state.players[player].power;
    logEvent(state, 'power', `${state.players[player].name} đảo Power thành ${state.players[player].power ? 'xanh' : 'đỏ'}.`, player);
  }
  if (card.face.kind === 'wild-flip') {
    state.players.forEach(p => { p.power = !p.power; });
    logEvent(state, 'power-flip', 'Wild All Flip: đảo Power của mọi người.', player);
  }
  refreshPower(state);
}
export function flexScore(face: CardFace): number { return face.kind === 'number' ? face.value ?? 0 : face.color === 'wild' ? 50 : 20; }
function drawPenalty(state: GameState, player: number, amount: number, skips: boolean): void {
  const count = drawCards(state, player, amount).length;
  logEvent(state, 'penalty', `${state.players[player].name} rút ${count} lá${skips ? ' và mất lượt' : ', vẫn giữ lượt kế tiếp'}.`, player, undefined, count);
}
function guiltyOfRegularWild4(state: GameState, player: number, omit: string, color = state.activeColor): boolean {
  return state.players[player].hand.some(c => c.id !== omit && (c.face.color === color || c.face.color === 'wild' || (!!state.players[player].power && c.face.altColor === color)));
}
export function createFlex(options: GameOptions): GameState {
  const count = Array.isArray(options.players) ? options.players.length : options.players ?? 4;
  if (count < 2 || count > 8) throw new Error('UNO Flex hỗ trợ 2–8 người.');
  const state = createBase(options, buildFlexDeck(), 'flex'); state.custom = {};
  state.players.forEach(p => { p.power = true; });
  let opening = state.deck.pop()!; state.discard.push(opening);
  while (opening.face.kind !== 'number') { opening = state.deck.pop()!; state.discard.push(opening); }
  state.activeColor = opening.face.color as GameState['activeColor'];
  clearWindows(state);
  logEvent(state, 'start', 'UNO Flex: mọi Power bắt đầu xanh. Lá mở đầu không kích hoạt biểu tượng Power.');
  return state;
}
function flexAct(original: GameState, action: GameAction): ActionResult {
  const uno = handleUno(original, action); if (uno) return uno;
  const error = validateTurn(original, action); if (error) return { state: original, error };
  if (original.phase === 'challenge') {
    if ((action.type !== 'challenge' && action.type !== 'accept') || original.pending?.kind !== 'flex-wild4') return { state: original, error: 'Chọn nhận 4 lá hoặc thách thức Wild +4.' };
    const state = structuredClone(original), pending = state.pending!;
    prepareAction(state, action.player, true);
    if (action.type === 'challenge') {
      state.stats.challenges[action.player]++;
      state.privateReveal = { viewer: action.player, player: pending.offender!, cards: (pending.reveal ?? []).map(c => ({ ...c.face })), guilty: !!pending.guilty, revision: state.revision };
      if (pending.guilty) {
        drawPenalty(state, pending.offender!, 4, false); state.current = action.player;
        logEvent(state, 'challenge-won', 'Thách thức đúng: người đánh Wild +4 nhận phạt, người thách thức giữ lượt.', action.player);
      } else {
        drawPenalty(state, action.player, 6, true); state.current = nextPlayer(state, action.player);
        logEvent(state, 'challenge-lost', 'Thách thức sai: rút 6 và mất lượt.', action.player);
      }
    } else { drawPenalty(state, action.player, 4, true); state.current = nextPlayer(state, action.player); }
    state.pending = null; state.phase = 'turn'; completeIfEmpty(state, flexScore);
    return { state };
  }
  if (!['turn', 'drawn'].includes(original.phase)) return { state: original, error: 'Hãy giải quyết quyết định đang chờ.' };
  if (action.type === 'play') {
    const card = original.players[action.player].hand.find(c => c.id === action.cardId);
    if (!card) return { state: original, error: 'Lá bài không có trên tay bạn.' };
    if (original.phase === 'drawn' && original.drawnCardId !== card.id) return { state: original, error: 'Sau khi rút, chỉ được đánh lá vừa rút.' };
    const useFlex = !!action.flex;
    if (useFlex ? !flexPlayable(original, action.player, card) : !regularPlayable(original, card)) return { state: original, error: useFlex ? !original.players[action.player].power ? 'Power đang đỏ: chưa thể dùng mặt Flex.' : 'Mặt Flex của lá này không khớp hoặc lá không có Flex.' : 'Mặt thường không khớp. Nếu Power xanh, hãy kiểm tra màu phụ Flex.' };
    if (card.face.color === 'wild' && (!action.color || !CLASSIC_COLORS.includes(action.color))) return { state: original, error: 'Hãy chọn màu để tiếp tục.' };
    const targetNeeded = useFlex && ['flex-target2', 'flex-wild4'].includes(card.face.kind);
    if (targetNeeded && (!Number.isInteger(action.target) || !original.players[action.target!] || original.players[action.target!].eliminated || action.target === action.player)) return { state: original, error: 'Mặt Flex này cần chọn một người chơi khác nhận phạt.' };
    const guilty = card.face.kind === 'flex-wild4' && !useFlex ? guiltyOfRegularWild4(original, action.player, card.id) : false;
    const state = structuredClone(original); prepareAction(state, action.player, original.phase === 'turn');
    const previousColor = state.activeColor;
    const hand = state.players[action.player].hand;
    const [played] = hand.splice(hand.findIndex(c => c.id === card.id), 1);
    state.discard.push(played); state.stats.played[action.player]++;
    state.activeColor = played.face.color === 'wild' ? action.color! : played.face.color;
    state.drawnCardId = null; state.phase = 'turn'; state.pending = null; state.emptyPasses = 0;
    logEvent(state, 'play', `${state.players[action.player].name} đánh ${flexName(played.face)}${useFlex ? ' · dùng Flex' : ''}.`, action.player, played.face);
    applyPower(state, action.player, played, useFlex);
    exposeUno(state, [action.player], action.uno ? action.player : undefined);
    const victim = nextPlayer(state, action.player);
    if (played.face.kind === 'flex-wild4' && !useFlex) {
      state.current = victim; state.phase = 'challenge';
      state.pending = { kind: 'flex-wild4', player: victim, offender: action.player, amount: 4, previousColor, chosenColor: action.color!, guilty, reveal: structuredClone(hand) };
      return { state };
    }
    if (useFlex && played.face.kind === 'flex-draw2') {
      state.players.forEach((_p, i) => { if (i !== action.player) drawPenalty(state, i, 1, false); }); state.current = victim;
    } else if (useFlex && played.face.kind === 'flex-all2') {
      state.players.forEach((_p, i) => { if (i !== action.player) drawPenalty(state, i, 2, false); }); state.current = victim;
    } else if (targetNeeded) {
      drawPenalty(state, action.target!, played.face.kind === 'flex-wild4' ? 4 : 2, false); state.current = victim;
    } else if (useFlex && played.face.kind === 'flex-skip') state.current = action.player;
    else if (useFlex && played.face.kind === 'flex-reverse') {
      state.direction = state.direction === 1 ? -1 : 1; state.current = nextPlayer(state, action.player, 2);
    } else if (symbol(played.face.kind) === 'draw2') {
      drawPenalty(state, victim, 2, true); state.current = nextPlayer(state, victim);
    } else if (symbol(played.face.kind) === 'skip') state.current = nextPlayer(state, action.player, 2);
    else if (symbol(played.face.kind) === 'reverse') {
      state.direction = state.direction === 1 ? -1 : 1; state.current = livingSeats(state).length === 2 ? action.player : nextPlayer(state, action.player);
    } else state.current = victim;
    completeIfEmpty(state, flexScore);
    return { state };
  }
  if (action.type === 'draw') {
    if (original.phase !== 'turn') return { state: original, error: 'Bạn đã rút. Hãy đánh lá vừa rút hoặc giữ lại.' };
    const state = structuredClone(original); prepareAction(state, action.player, true);
    const drawn = drawCards(state, action.player, 1);
    logEvent(state, 'draw', `${state.players[action.player].name} rút ${drawn.length} lá.`, action.player, undefined, drawn.length);
    if (drawn.length && canPlay(state, action.player, drawn[0])) { state.drawnCardId = drawn[0].id; state.phase = 'drawn'; state.emptyPasses = 0; }
    else {
      state.drawnCardId = null; state.phase = 'turn'; state.current = nextPlayer(state); state.emptyPasses = drawn.length ? 0 : state.emptyPasses + 1;
      if (!drawn.length && state.emptyPasses >= livingSeats(state).length && state.players.every((p, i) => p.hand.every(c => !canPlay(state, i, c)))) {
        state.phase = 'stalled'; logEvent(state, 'stalled', 'Mọi người đều không thể đánh và không còn bài để rút. Vòng dừng, không có người thắng.');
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
  return { state: original, error: 'Hành động không hợp lệ trong UNO Flex.' };
}
export function flexName(face: CardFace): string {
  if (face.kind === 'number') return `${face.value} ${COLOR_NAMES[face.color as GameState['activeColor']]}${face.altColor ? ` / Flex ${COLOR_NAMES[face.altColor]}` : ''}${face.powerFlip ? ' · đảo Power' : ''}`;
  return ({ draw2: '+2', skip: 'Mất lượt', reverse: 'Đảo chiều', 'flex-draw2': 'Flex +2 / Mọi người +1', 'flex-skip': 'Flex Skip / Bỏ tất cả', 'flex-reverse': 'Flex Reverse / Đảo rồi bỏ lượt', 'flex-target2': 'Flex Wild / Chọn người +2', 'flex-wild4': 'Flex Wild +4', 'flex-all2': 'Flex Wild / Mọi người +2', 'wild-flip': 'Wild All Flip' } as Record<string, string>)[face.kind] ?? face.kind;
}
function flexView(state: GameState, player: number): PlayerView {
  const notice = state.phase === 'round-over' ? 'Vòng đã kết thúc.' : state.current !== player ? `${state.players[state.current].name} đang suy nghĩ…` : state.phase === 'challenge' ? 'Nhận 4 lá hoặc thách thức. Ở Flex, các Wild khác cũng được tính là lá trùng màu.' : state.phase === 'drawn' ? 'Đánh lá vừa rút (có thể dùng Flex nếu Power xanh) hoặc giữ lại.' : state.players[player].power ? 'Power xanh: có thể chọn mặt thường hoặc dùng Flex.' : 'Power đỏ: chỉ chơi mặt thường. Số có biểu tượng xoay có thể nạp Power.';
  const view = baseView(state, player, { colors: CLASSIC_COLORS, notice, ruleSummary: FLEX_SUMMARY });
  decorateUno(view, state, player);
  if (state.current === player) {
    if (['turn', 'drawn'].includes(state.phase)) {
      view.playableIds = state.players[player].hand.filter(c => (state.phase !== 'drawn' || c.id === state.drawnCardId) && canPlay(state, player, c)).map(c => c.id);
      view.canDraw = state.phase === 'turn'; view.canPass = state.phase === 'drawn';
    }
    view.canAccept = state.phase === 'challenge'; view.canChallenge = state.phase === 'challenge';
  }
  for (const card of view.hand) {
    const normalPlayable = regularPlayable(state, card), canFlex = flexPlayable(state, player, card);
    view.requirements[card.id] = {
      normalPlayable, canFlex,
      ...(canFlex && !normalPlayable ? { flex: true } : {}),
      ...(card.face.color === 'wild' ? { color: true, flexColor: true } : {}),
      ...(canFlex && ['flex-target2', 'flex-wild4'].includes(card.face.kind) ? { flexTarget: true } : {}),
      ...(card.face.kind === 'flex-wild4' ? { bluff: guiltyOfRegularWild4(state, player, card.id) } : {}),
    };
  }
  return view;
}
export const flexAdapter: EngineAdapter = { create: createFlex, act: flexAct, view: flexView };
