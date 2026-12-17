import type { Card, CardFace, Color, GameLog, GameMode, GameOptions, GameState, PlayerView } from './types.ts';
import { DRAW_CARDS, DRAW_COPIES, DRAW_HAND_CARDS, DRAW_TOOLS, FUSE_CATS, FUSE_COPIES, FUSE_LIVES, FUSE_MAX, FUSE_TOOLS, LEGACY_DRAW_TOOLS, ORIGINAL_DRAW_CARDS, ORIGINAL_DRAW_COPIES, PREVIOUS_DRAW_CARDS, PREVIOUS_DRAW_COPIES, SPARKS, TARGETED_TOOLS, normalizeStoredHeat } from '../data/fuse-cats.ts';
import type { KitchenStatus } from './types.ts';

export const CLASSIC_COLORS: Color[] = ['red', 'yellow', 'green', 'blue'];
export const DARK_COLORS: Color[] = ['pink', 'teal', 'orange', 'purple'];
export const COLOR_NAMES: Record<Color, string> = { red: 'đỏ', yellow: 'vàng', green: 'xanh lá', blue: 'xanh dương', pink: 'hồng', teal: 'xanh ngọc', orange: 'cam', purple: 'tím' };
export function hashSeed(seed: string | number): number {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
/** Mulberry32; the only random source used by authoritative engines. */
export function random(state: Pick<GameState, 'rng'>): number {
  let t = state.rng = (state.rng + 0x6D2B79F5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function shuffle<T>(state: Pick<GameState, 'rng'>, cards: T[]): T[] {
  const result = [...cards];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random(state) * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function livingSeats(state: GameState): number[] {
  return state.players.flatMap((player, seat) => player.eliminated ? [] : [seat]);
}
export function nextPlayer(state: GameState, from = state.current, steps = 1): number {
  let index = from;
  const alive = state.players.filter(p => !p.eliminated).length;
  if (alive < 1) return from;
  for (let s = 0; s < steps; s++) {
    do { index = (index + state.direction + state.players.length) % state.players.length; }
    while (state.players[index].eliminated);
  }
  return index;
}
export function faceOf(state: Pick<GameState, 'side'>, card: Card): CardFace {
  return state.side === 'dark' && card.back ? card.back : card.face;
}
export function shownCard(state: Pick<GameState, 'side'>, card: Card): Card {
  return { id: card.id, face: { ...faceOf(state, card) }, ...(card.back ? { back: { ...(state.side === 'dark' ? card.face : card.back) } } : {}) };
}
export function logEvent(state: GameState, kind: string, text: string, player?: number, card?: CardFace, count?: number): void {
  const entry: GameLog = { id: (state.logs.at(-1)?.id ?? 0) + 1, kind, text };
  if (player !== undefined) entry.player = player;
  if (card) entry.card = { ...card };
  if (count !== undefined) entry.count = count;
  state.logs.push(entry);
  if (state.logs.length > 100) state.logs.splice(0, state.logs.length - 100);
}
/** Creates/deals seven; each adapter must choose and resolve its own opening discard. */
export function createBase(options: GameOptions, cards: Card[], mode: GameMode = options.mode ?? 'classic', dealCount = 7): GameState {
  if (!options || !['string', 'number'].includes(typeof options.seed) || (typeof options.seed === 'number' && !Number.isFinite(options.seed)) || String(options.seed).length > 500) throw new Error('Seed của ván không hợp lệ.');
  if (typeof options.players === 'number' && (!Number.isInteger(options.players) || options.players < 2 || options.players > 10)) throw new Error('Số người chơi phải là số nguyên từ 2 đến 10.');
  if (Array.isArray(options.players) && options.players.some(name => typeof name !== 'string' || !name.trim())) throw new Error('Tên người chơi không hợp lệ.');
  const names = Array.isArray(options.players) ? options.players : Array.from({ length: options.players ?? 4 }, (_, i) => ['Bạn', 'Mèo Mun', 'Cáo Cam', 'Gấu Trúc'][i] ?? `Bot ${i}`);
  if (names.length < 2 || names.length > 10) throw new Error('Số người chơi phải từ 2 đến 10.');
  if (new Set(cards.map(c => c.id)).size !== cards.length) throw new Error('Bộ bài có mã lá trùng nhau.');
  if (cards.length < names.length * dealCount + 1) throw new Error('Không đủ bài để chia.');
  const state: GameState = {
    version: 1, mode, seed: String(options.seed), rng: hashSeed(options.seed), revision: 0,
    players: names.map((name, i) => ({ id: `p${i}`, name: String(name).slice(0, 40), hand: [], unoDeclared: false })),
    deck: [], discard: [], removed: [], current: 0, dealer: 0, direction: 1, activeColor: 'red',
    phase: 'turn', drawnCardId: null, pending: null, unoWindow: null,
    winner: null, roundScore: 0, scores: names.map(() => 0), side: 'light', custom: { ...options.custom }, logs: [],
    stats: { turns: 0, played: names.map(() => 0), drawn: names.map(() => 0), challenges: names.map(() => 0), catches: names.map(() => 0), reshuffles: 0 },
    privateReveal: null, emptyPasses: 0,
  };
  if (options.dealer !== undefined) {
    if (!Number.isInteger(options.dealer) || options.dealer < 0 || options.dealer >= names.length) throw new Error('Ghế chia bài không hợp lệ.');
    state.dealer = options.dealer;
  } else {
    // Simulate the instruction's high-card dealer selection. Ties redraw only tied seats.
    let candidates = names.map((_, i) => i);
    while (candidates.length > 1) {
      const selection = shuffle(state, cards);
      const numbers = candidates.map((player, i) => ({ player, value: selection[i].face.kind === 'number' ? (selection[i].face.value ?? 0) : 0 }));
      const max = Math.max(...numbers.map(n => n.value));
      candidates = numbers.filter(n => n.value === max).map(n => n.player);
      // Decks containing no numbers cannot resolve high-card selection: use a seeded dealer.
      if (cards.every(c => c.face.kind !== 'number')) { candidates = [candidates[Math.floor(random(state) * candidates.length)]]; }
    }
    state.dealer = candidates[0];
  }
  state.deck = shuffle(state, cards.map(c => structuredClone(c)));
  for (let round = 0; round < dealCount; round++) {
    for (let step = 1; step <= names.length; step++) state.players[(state.dealer + step) % names.length].hand.push(state.deck.pop()!);
  }
  state.current = nextPlayer(state, state.dealer);
  logEvent(state, 'deal', `Đã chia ${dealCount} lá cho mỗi người. ${state.players[state.dealer].name} chia bài.`);
  return state;
}
export function recycleDeck(state: GameState): boolean {
  if (state.deck.length) return true;
  if (state.discard.length < 2 && !state.removed.length) return false;
  const top = state.discard.pop()!;
  state.deck = shuffle(state, [...state.discard, ...state.removed]);
  state.discard = top ? [top] : [];
  state.removed = [];
  state.stats.reshuffles++;
  logEvent(state, 'reshuffle', 'Xáo lại chồng bỏ, giữ nguyên lá trên cùng.');
  return state.deck.length > 0;
}
/** Draw as many available physical cards as possible; never creates cards or changes the winner. */
export function drawCards(state: GameState, player: number, amount: number): Card[] {
  if (state.players[player].eliminated) return [];
  const drawn: Card[] = [];
  for (let i = 0; i < amount; i++) {
    if (!state.deck.length && !recycleDeck(state)) break;
    const card = state.deck.pop()!;
    state.players[player].hand.push(card);
    drawn.push(card);
  }
  state.stats.drawn[player] += drawn.length;
  if (state.players[player].hand.length !== 1) state.players[player].unoDeclared = false;
  return drawn;
}
export function classicScore(face: CardFace): number {
  if (face.kind === 'number') return face.value ?? 0;
  return face.color === 'wild' ? 50 : 20;
}
export function finishRound(state: GameState, winner: number, scorer: (face: CardFace) => number = classicScore): void {
  state.winner = winner;
  state.roundScore = state.players.reduce((sum, p, i) => i === winner ? sum : sum + p.hand.reduce((score, c) => score + scorer(faceOf(state, c)), 0), 0);
  state.scores[winner] += state.roundScore;
  state.phase = 'round-over'; state.pending = null; state.drawnCardId = null; state.unoWindow = null; state.unoWindows = [];
  logEvent(state, 'win', `${state.players[winner].name} thắng vòng, nhận ${state.roundScore} điểm.`, winner);
}
export function baseView(state: GameState, player: number, options: { colors?: Color[]; notice?: string; ruleSummary?: string[] } = {}): PlayerView {
  if (!state.players[player]) throw new Error('Ghế người chơi không hợp lệ.');
  if (!state.discard.length) throw new Error('Ván chưa có lá mở đầu.');
  const pending = state.pending ? {
    kind: state.pending.kind, player: state.pending.player,
    ...(state.pending.offender !== undefined ? { offender: state.pending.offender } : {}),
    ...(state.pending.amount !== undefined ? { amount: state.pending.amount } : {}),
    ...(state.pending.previousColor ? { previousColor: state.pending.previousColor } : {}),
    ...(state.pending.chosenColor ? { chosenColor: state.pending.chosenColor } : {}),
    ...(state.pending.lastAmount !== undefined ? { lastAmount: state.pending.lastAmount } : {}),
  } : null;
  return {
    version: 1, mode: state.mode, revision: state.revision, me: player,
    players: state.players.map(p => ({ id: p.id, name: p.name, count: p.hand.length, unoDeclared: p.unoDeclared, eliminated: !!p.eliminated, ...(p.power !== undefined ? { power: p.power } : {}) })),
    hand: state.players[player].hand.map(c => shownCard(state, c)), topCard: shownCard(state, state.discard.at(-1)!),
    current: state.current, dealer: state.dealer, direction: state.direction, activeColor: state.activeColor,
    colors: [...(options.colors ?? CLASSIC_COLORS)], phase: state.phase, pending,
    drawnCardId: player === state.current ? state.drawnCardId : null,
    playableIds: [], requirements: {}, canDraw: false, canPass: false, canChallenge: false, canAccept: false,
    canCallUno: !['round-over', 'stalled'].includes(state.phase) && state.players[player].hand.length === 1 && !state.players[player].unoDeclared,
    catchable: state.unoWindow && state.unoWindow.player !== player && !state.players[state.unoWindow.player].unoDeclared && state.players[state.unoWindow.player].hand.length === 1 ? [state.unoWindow.player] : [],
    winner: state.winner, roundScore: state.roundScore, scores: [...state.scores], side: state.side, custom: { ...state.custom },
    deckCount: state.deck.length, discardCount: state.discard.length, logs: structuredClone(state.logs), stats: structuredClone(state.stats),
    challengeReveal: state.privateReveal?.viewer === player ? { player: state.privateReveal.player, cards: structuredClone(state.privateReveal.cards), guilty: state.privateReveal.guilty } : null,
    notice: options.notice ?? '', ruleSummary: [...(options.ruleSummary ?? [])],
  };
}
export function serializeGame(state: GameState): string { return JSON.stringify(state); }
/** Strict enough to reject accidental corruption; not a trust boundary for client-submitted games. */
export function deserializeGame(text: string): GameState {
  if (typeof text !== 'string' || text.length > 2_000_000) throw new Error('Tệp lưu không hợp lệ hoặc quá lớn.');
  const s = JSON.parse(text) as GameState;
  if (!s || s.version !== 1 || !['classic', 'custom', 'express', 'all-wild', 'flip', 'no-mercy', 'flex', FUSE_CATS].includes(s.mode) || !Array.isArray(s.players) || s.players.length < 2 || s.players.length > 10) throw new Error('Ván lưu không đúng định dạng.');
  const integer = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;
  const seat = (value: unknown) => integer(value) && (value as number) < s.players.length;
  if (!Array.isArray(s.deck) || !Array.isArray(s.discard) || !s.discard.length || !Array.isArray(s.removed) || !s.players.every(p => p && typeof p.id === 'string' && typeof p.name === 'string' && p.name.length <= 100 && typeof p.unoDeclared === 'boolean' && Array.isArray(p.hand) && (p.eliminated === undefined || typeof p.eliminated === 'boolean') && (p.power === undefined || typeof p.power === 'boolean'))) throw new Error('Dữ liệu bài bị lỗi.');
  if (new Set(s.players.map(p => p.id)).size !== s.players.length || ![1, -1].includes(s.direction) || !seat(s.current) || !seat(s.dealer) || !integer(s.rng) || s.rng > 0xFFFFFFFF || !integer(s.revision) || !integer(s.emptyPasses) || typeof s.seed !== 'string' || s.seed.length > 500 || !['light', 'dark'].includes(s.side)) throw new Error('Trạng thái lượt bị lỗi.');
  const cards = [...s.deck, ...s.discard, ...s.removed, ...s.players.flatMap(p => p.hand)];
  const colors = [...CLASSIC_COLORS, ...DARK_COLORS, 'wild'];
  const validFace = (face: CardFace) => face && colors.includes(face.color) && typeof face.kind === 'string' && face.kind.length < 50 && (face.kind === 'number' ? Number.isInteger(face.value) && face.value! >= 0 && face.value! <= 9 && face.color !== 'wild' : face.value === undefined) && (!face.altColor || CLASSIC_COLORS.includes(face.altColor)) && (face.powerFlip === undefined || typeof face.powerFlip === 'boolean');
  const validCard = (c: Card) => c && typeof c.id === 'string' && c.id.length > 0 && c.id.length <= 80 && validFace(c.face) && (!c.back || validFace(c.back));
  if (!cards.every(validCard) || new Set(cards.map(c => c.id)).size !== cards.length) throw new Error('Lá bài bị lỗi hoặc trùng mã.');
  if (['classic', 'custom'].includes(s.mode) && cards.length !== 108) throw new Error('Classic cần đủ 108 lá.');
  if (s.mode === 'express' && (cards.length !== 56 || s.players.length > 4)) throw new Error('Express cần đủ 56 lá, tối đa 4 người.');
  if (['all-wild', 'flip'].includes(s.mode) && cards.length !== 112) throw new Error('Chế độ này cần đủ 112 lá.');
  if (s.mode === 'flex' && (cards.length !== 104 || s.players.length > 8 || s.players.some(p => typeof p.power !== 'boolean'))) throw new Error('Flex cần đủ 104 lá chơi và trạng thái Power cho 2–8 người.');
  if (s.mode === 'no-mercy' && (cards.length !== 168 || s.players.length > 6)) throw new Error('No Mercy cần đủ 168 lá, tối đa 6 người.');
  if (s.mode === FUSE_CATS) {
    const fuse = s.fuse;
    const kitchen = s.kitchen;
    const lives = kitchen?.lives ?? fuse?.lives;
    if (!!fuse === !!kitchen || s.players.length > 4 || !['turn', 'round-over'].includes(s.phase) || !Array.isArray(lives) || lives.length !== s.players.length ||
      !lives.every((life, i) => integer(life) && life <= FUSE_LIVES && (life === 0) === !!s.players[i].eliminated)) throw new Error('Dữ liệu số mạng không hợp lệ.');
    if (fuse && (!integer(fuse.length) || fuse.length < 1 || fuse.length > FUSE_MAX || typeof fuse.usedTool !== 'boolean' || typeof fuse.shield !== 'boolean' || (fuse.shield && !fuse.usedTool))) throw new Error('Dữ liệu dây cháy không hợp lệ.');
    // Older saves can carry 0–2 heat from before the one-point threshold.
    if (kitchen && (!Array.isArray(kitchen.heat) || kitchen.heat.length !== s.players.length || kitchen.heat.some(heat => !integer(heat) || heat > 2) ||
      typeof kitchen.usedTool !== 'boolean' || typeof kitchen.guard !== 'boolean' || typeof kitchen.radar !== 'boolean' ||
      ((kitchen.guard || kitchen.radar) && !kitchen.usedTool) || (kitchen.radar && (kitchen.guard || s.deck.length < 2)) ||
      (kitchen.coats !== undefined && (!Array.isArray(kitchen.coats) || kitchen.coats.length !== s.players.length || kitchen.coats.some((coat, seat) => typeof coat !== 'boolean' || (coat && s.players[seat].eliminated)))) ||
      s.players.some(player => player.hand.some(card => !DRAW_HAND_CARDS.some(tool => tool.kind === card.face.kind))))) throw new Error('Dữ liệu bếp mèo không hợp lệ.');
    if (kitchen) kitchen.heat = kitchen.heat.map(normalizeStoredHeat);
    if (kitchen?.rules === 2 || kitchen?.rules === 3 || kitchen?.rules === 4) {
      if (!Array.isArray(kitchen.skipping) || kitchen.skipping.length !== s.players.length || kitchen.skipping.some(value => typeof value !== 'boolean')) throw new Error('Dữ liệu mất lượt bị lỗi.');
      const effect = kitchen.effect;
      if (effect !== undefined && (!effect || s.phase !== 'turn' || !kitchen.usedTool || kitchen.guard || kitchen.radar || effect.actor !== s.current || s.players[effect.actor].eliminated ||
        !DRAW_TOOLS.some(tool => tool.kind === effect.kind) || s.discard.at(-1)?.face.kind !== effect.kind || !integer(effect.openedAt) || effect.openedAt > s.revision ||
        (TARGETED_TOOLS.includes(effect.kind) ? !seat(effect.target) || effect.target === effect.actor : effect.target !== undefined) || (effect.kind === 'radar' && s.deck.length < 2) ||
        !Array.isArray(effect.passed) || new Set(effect.passed).size !== effect.passed.length || effect.passed.some(player => !seat(player) || player === effect.actor))) throw new Error('Lá chờ phản ứng không hợp lệ.');
    } else if (kitchen && (kitchen.rules !== undefined || kitchen.skipping !== undefined || kitchen.effect !== undefined)) throw new Error('Phiên bản bếp mèo không hợp lệ.');
    if (kitchen?.rules === 3 || kitchen?.rules === 4) {
      if (!Array.isArray(kitchen.pantryLocks) || kitchen.pantryLocks.length !== s.players.length || kitchen.pantryLocks.some((locked, index) => typeof locked !== 'boolean' || (locked && s.players[index].eliminated))) throw new Error('Dữ liệu khóa tủ bếp không hợp lệ.');
      if (kitchen.drawBottom !== undefined && (kitchen.drawBottom !== true || !kitchen.usedTool || kitchen.guard || kitchen.radar || kitchen.effect || !s.deck.length || s.phase !== 'turn')) throw new Error('Dữ liệu bốc từ đáy không hợp lệ.');
    } else if (kitchen && (kitchen.pantryLocks !== undefined || kitchen.drawBottom !== undefined)) throw new Error('Trạng thái dụng cụ không thuộc bộ bài này.');
    if (kitchen?.rules === 4) {
      if (!Array.isArray(kitchen.sealed) || kitchen.sealed.length !== s.players.length || kitchen.sealed.some((value, i) => typeof value !== 'boolean' || (value && s.players[i].eliminated))) throw new Error('Dữ liệu túi niêm phong không hợp lệ.');
      const { gauge, handoff, inspection } = kitchen;
      const followups = Number(gauge !== undefined) + Number(handoff !== undefined) + Number(inspection !== undefined);
      if (followups && (followups > 1 || s.phase !== 'turn' || !kitchen.usedTool || kitchen.effect || kitchen.radar || kitchen.guard || kitchen.drawBottom)) throw new Error('Dụng cụ đang chờ không hợp lệ.');
      if (gauge !== undefined && (gauge !== true || s.deck.length < 2)) throw new Error('Kính soi lửa không hợp lệ.');
      if (handoff !== undefined && (!seat(handoff) || handoff === s.current)) throw new Error('Ghế đổi ca không hợp lệ.');
      if (inspection !== undefined && (!inspection || !seat(inspection.target) || inspection.target === s.current || !Array.isArray(inspection.cards) || inspection.cards.length < 1 || inspection.cards.length > 3 || !inspection.cards.every(validFace))) throw new Error('Dữ liệu soi tay bài không hợp lệ.');
    } else if (kitchen && (kitchen.gauge !== undefined || kitchen.handoff !== undefined || kitchen.sealed !== undefined || kitchen.inspection !== undefined)) throw new Error('Trạng thái không thuộc bộ bài này.');
  } else if (s.fuse !== undefined || s.kitchen !== undefined) throw new Error('Dữ liệu bếp không thuộc chế độ này.');
  if (s.mode !== 'flip' && s.side !== 'light') throw new Error('Mặt bài không hợp lệ.');
  if (!(s.mode === 'flip' && s.side === 'dark' ? DARK_COLORS : CLASSIC_COLORS).includes(s.activeColor)) throw new Error('Màu hiện tại không hợp lệ.');
  const classicMode = s.mode === 'classic' || s.mode === 'custom';
  if (!s.custom || typeof s.custom !== 'object' || (s.custom.sevenZero !== undefined && typeof s.custom.sevenZero !== 'boolean') || (s.mode !== 'custom' && s.custom.sevenZero) ||
    (s.custom.stacking !== undefined && (!classicMode || typeof s.custom.stacking !== 'boolean'))) throw new Error('Luật tùy chỉnh không hợp lệ.');
  const validStatsArray = (value: unknown) => Array.isArray(value) && value.length === s.players.length && value.every(integer);
  if (!s.stats || !integer(s.stats.turns) || !integer(s.stats.reshuffles) || ![s.stats.played, s.stats.drawn, s.stats.challenges, s.stats.catches, s.scores].every(validStatsArray) || !integer(s.roundScore) || !Array.isArray(s.logs) || s.logs.length > 100 || !s.logs.every(log => log && integer(log.id) && typeof log.kind === 'string' && typeof log.text === 'string' && log.text.length <= 2000 && (log.player === undefined || seat(log.player)) && (log.card === undefined || validFace(log.card))) || !['turn', 'drawn', 'choose-color', 'choose-target', 'challenge', 'round-over', 'stalled'].includes(s.phase)) throw new Error('Ván lưu thiếu dữ liệu hoặc thống kê bị lỗi.');
  if (s.winner !== null && !seat(s.winner) || (s.phase === 'round-over') !== (s.winner !== null)) throw new Error('Kết quả vòng không hợp lệ.');
  if (s.phase === 'drawn' ? typeof s.drawnCardId !== 'string' || !s.players[s.current].hand.some(c => c.id === s.drawnCardId) : s.drawnCardId !== null) throw new Error('Lá vừa rút không hợp lệ.');
  const stackPending = s.phase === 'turn' && s.pending?.kind === 'stack';
  const pendingKinds: Partial<Record<GameMode, Record<string, string[]>>> = {
    classic: { 'choose-color': ['opening-color'], challenge: ['wild4'], turn: s.custom.stacking ? ['stack'] : [] },
    custom: { 'choose-color': ['opening-color'], challenge: ['wild4'], turn: s.custom.stacking ? ['stack'] : [] },
    express: { 'choose-color': ['opening-color'], challenge: ['wild2'] },
    'all-wild': {},
    flip: { 'choose-color': ['opening-color', 'flip-color'], challenge: ['wild2', 'wild-color'] },
    'no-mercy': { 'choose-color': ['roulette'], turn: ['stack'] },
    flex: { challenge: ['flex-wild4'] },
  };
  if (s.pending && pendingKinds[s.mode] && !pendingKinds[s.mode]![s.phase]?.includes(s.pending.kind)) throw new Error('Loại hiệu ứng không thuộc preset đang chơi.');
  if (['challenge', 'choose-color', 'choose-target'].includes(s.phase) || stackPending) {
    const p = s.pending;
    if (!p || typeof p.kind !== 'string' || !seat(p.player) || p.player !== s.current || (p.offender !== undefined && !seat(p.offender)) || (p.amount !== undefined && !integer(p.amount)) || (p.returnTo !== undefined && !seat(p.returnTo)) || (p.finisher !== undefined && !seat(p.finisher)) || (p.previousColor && !colors.includes(p.previousColor)) || (p.chosenColor && !colors.includes(p.chosenColor)) || (p.reveal && (!Array.isArray(p.reveal) || !p.reveal.every(validCard)))) throw new Error('Hiệu ứng đang chờ bị lỗi.');
    if (s.phase === 'challenge' && (p.offender === undefined || typeof p.guilty !== 'boolean' || !Array.isArray(p.reveal))) throw new Error('Dữ liệu thách thức bị lỗi.');
    const stackAmounts = s.mode === 'no-mercy' ? [2, 4, 6, 10] : [2, 4];
    if (stackPending && (!integer(p.amount) || !stackAmounts.includes(p.lastAmount ?? 0) || p.amount! < p.lastAmount! || p.amount! % 2 !== 0)) throw new Error('Chuỗi cộng dồn bị lỗi.');
  } else if (s.pending !== null) throw new Error('Hiệu ứng không khớp giai đoạn.');
  const validWindow = (w: { player: number; openedAt: number }) => w && seat(w.player) && integer(w.openedAt) && w.openedAt <= s.revision;
  if ((s.unoWindow !== null && !validWindow(s.unoWindow)) || (s.unoWindows !== undefined && (!Array.isArray(s.unoWindows) || !s.unoWindows.every(validWindow)))) throw new Error('Cửa sổ UNO bị lỗi.');
  if (s.privateReveal !== null && (!s.privateReveal || !seat(s.privateReveal.viewer) || !seat(s.privateReveal.player) || typeof s.privateReveal.guilty !== 'boolean' || !integer(s.privateReveal.revision) || !Array.isArray(s.privateReveal.cards) || !s.privateReveal.cards.every(validFace))) throw new Error('Dữ liệu xem bài bị lỗi.');
  validateDeckDistribution(s.mode, cards, s.kitchen);
  return s;
}
/** Verifies marginal distributions. Flip's web pairing is deliberately seed-specific. */
function validateDeckDistribution(mode: GameMode, cards: Card[], kitchen?: KitchenStatus): void {
  const counts = (faces: CardFace[]) => {
    const map = new Map<string, number>();
    for (const face of faces) { const key = `${face.color}:${face.kind}:${face.value ?? ''}:${face.altColor ?? ''}:${face.powerFlip ? 1 : 0}`; map.set(key, (map.get(key) ?? 0) + 1); }
    return [...map].sort((a, b) => a[0].localeCompare(b[0]));
  };
  const expected: CardFace[] = [], dark: CardFace[] = [];
  const add = (to: CardFace[], face: CardFace, count: number) => { for (let i = 0; i < count; i++) to.push(face); };
  if (['classic', 'custom', 'express'].includes(mode)) {
    const express = mode === 'express';
    for (const color of CLASSIC_COLORS) {
      add(expected, { color, kind: 'number', value: 0 }, 1);
      for (let value = 1; value <= 9; value++) add(expected, { color, kind: 'number', value }, express ? 1 : 2);
      for (const kind of [express ? 'draw1' : 'draw2', 'reverse', 'skip']) add(expected, { color, kind }, express ? 1 : 2);
    }
    for (const kind of ['wild', express ? 'wild2' : 'wild4']) add(expected, { color: 'wild', kind }, express ? 2 : 4);
  } else if (mode === 'all-wild') {
    for (const kind of ['wild', 'reverse', 'skip', 'skip2', 'draw2', 'wild4', 'targeted2', 'swap']) add(expected, { color: 'wild', kind }, kind === 'wild' ? 56 : 8);
  } else if (mode === 'no-mercy') {
    for (const color of CLASSIC_COLORS) {
      for (let value = 0; value <= 9; value++) add(expected, { color, kind: 'number', value }, 2);
      for (const kind of ['draw2', 'draw4', 'reverse', 'skip', 'discard-all', 'skip-all']) add(expected, { color, kind }, 3);
    }
    for (const kind of ['wild-reverse4', 'wild6', 'wild10', 'roulette']) add(expected, { color: 'wild', kind }, 4);
  } else if (mode === 'flex') {
    CLASSIC_COLORS.forEach((color, colorIndex) => {
      for (let value = 1; value <= 8; value++) {
        add(expected, { color, kind: 'number', value, ...([1, 4, 7].includes(value) ? { powerFlip: true } : {}) }, 1);
        add(expected, { color, kind: 'number', value, altColor: CLASSIC_COLORS[(colorIndex + 1 + ((value - 1) % 3)) % 4] }, 1);
      }
      for (const kind of ['draw2', 'skip', 'reverse', 'flex-draw2', 'flex-skip', 'flex-reverse']) add(expected, { color, kind }, 1);
    });
    for (const kind of ['flex-target2', 'flex-wild4', 'flex-all2', 'wild-flip']) add(expected, { color: 'wild', kind }, 4);
  } else if (mode === FUSE_CATS) {
    if (kitchen?.rules === 4) {
      for (const { kind, color } of DRAW_CARDS) add(expected, { kind, color }, DRAW_COPIES[kind]);
    } else if (kitchen?.rules === 3) {
      for (const { kind, color } of PREVIOUS_DRAW_CARDS) add(expected, { kind, color }, PREVIOUS_DRAW_COPIES[kind]);
    } else if (kitchen?.rules === 2) {
      for (const { kind, color } of ORIGINAL_DRAW_CARDS) add(expected, { kind, color }, ORIGINAL_DRAW_COPIES[kind]);
    } else if (kitchen) {
      for (const { kind, color } of LEGACY_DRAW_TOOLS) add(expected, { kind, color }, 8);
      for (const { kind, color } of SPARKS) add(expected, { kind, color }, 7);
    } else for (const { kind, color } of FUSE_TOOLS) add(expected, { kind, color }, FUSE_COPIES);
  } else if (mode === 'flip') {
    for (const [side, palette] of [[expected, CLASSIC_COLORS], [dark, DARK_COLORS]] as [CardFace[], Color[]][]) {
      const isDark = side === dark;
      for (const color of palette) {
        for (let value = 1; value <= 9; value++) add(side, { color, kind: 'number', value }, 2);
        for (const kind of [isDark ? 'draw5' : 'draw1', 'reverse', isDark ? 'skip-all' : 'skip', 'flip']) add(side, { color, kind }, 2);
      }
      for (const kind of ['wild', isDark ? 'wild-color' : 'wild2']) add(side, { color: 'wild', kind }, 4);
    }
  }
  if (expected.length && JSON.stringify(counts(cards.map(c => c.face))) !== JSON.stringify(counts(expected))) throw new Error('Phân bố bộ bài không đúng preset.');
  if (mode === 'flip' && (!cards.every(c => c.back) || JSON.stringify(counts(cards.map(c => c.back!))) !== JSON.stringify(counts(dark)))) throw new Error('Mặt tối của bộ Flip không đúng preset.');
  if (mode !== 'flip' && cards.some(c => c.back)) throw new Error('Preset này không có mặt bài thứ hai.');
}
export function assertConservation(state: GameState, expected = 108): void {
  const cards = [...state.deck, ...state.discard, ...state.removed, ...state.players.flatMap(p => p.hand)];
  if (cards.length !== expected || new Set(cards.map(c => c.id)).size !== expected) throw new Error(`Bảo toàn bài thất bại: ${cards.length}/${expected}.`);
}
