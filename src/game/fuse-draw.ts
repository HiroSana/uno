import { BLANK_CARD, BLANK_COMBO_SIZE, CANCEL_CARD, DRAW_COPIES, DRAW_HAND_CARDS, DRAW_HAND_SIZE, DRAW_RULES, DRAW_TOOLS, FIRE_COAT, FUSE_CATS, FUSE_LIVES, HEAT_LIMIT, SPARKS, TARGETED_TOOLS, normalizeStoredHeat } from '../data/fuse-cats.ts';
import type { DrawToolKind } from '../data/fuse-cats.ts';
import { baseView, createBase, finishRound, livingSeats, logEvent, nextPlayer, random, shuffle } from './core.ts';
import type { ActionResult, Card, EngineAdapter, GameAction, GameOptions, GameState, KitchenEffect } from './types.ts';
import { validateTurn } from './variant-shared.ts';

const heatKinds = new Set<string>(SPARKS.map(card => card.kind));

function copies(definitions: readonly (typeof DRAW_HAND_CARDS[number] | typeof SPARKS[number])[]): Card[] {
  return definitions.flatMap(({ kind, color }) => Array.from({ length: DRAW_COPIES[kind] }, (_, index) => ({
    id: `kitchen-${kind}-${index}`, face: { kind, color },
  })));
}

function create(options: GameOptions): GameState {
  const count = Array.isArray(options.players) ? options.players.length : options.players ?? 4;
  if (count > 4) throw new Error('Mèo Châm Ngòi hỗ trợ tối đa 4 người.');
  const state = createBase({ ...options, custom: {} }, copies(DRAW_HAND_CARDS), FUSE_CATS, DRAW_HAND_SIZE);
  state.kitchen = {
    rules: 4, heat: Array<number>(count).fill(0), lives: Array<number>(count).fill(FUSE_LIVES),
    skipping: Array<boolean>(count).fill(false), coats: Array<boolean>(count).fill(false), pantryLocks: Array<boolean>(count).fill(false),
    sealed: Array<boolean>(count).fill(false),
    usedTool: false, guard: false, radar: false,
  };
  state.discard.push(state.deck.pop()!);
  state.deck = shuffle(state, [...state.deck, ...copies(SPARKS)]);
  logEvent(state, 'kitchen-start', 'Đã trộn dụng cụ, lá trống và lá Nhiệt vào chồng úp.');
  return state;
}

const opponents = (state: GameState, actor: number) => livingSeats(state).filter(seat => seat !== actor);
const blankCount = (cards: Card[]) => cards.filter(card => card.face.kind === BLANK_CARD.kind).length;

function lastCardIndex(cards: Card[], matches: (card: Card) => boolean): number {
  for (let index = cards.length - 1; index >= 0; index--) if (matches(cards[index])) return index;
  return -1;
}

const salvageIndex = (state: GameState) => lastCardIndex(state.discard, card =>
  !heatKinds.has(card.face.kind) && card.face.kind !== BLANK_CARD.kind && card.face.kind !== 'salvage-box');
const supplyIndex = (state: GameState) => lastCardIndex(state.deck, card => !heatKinds.has(card.face.kind));
const emberIndex = (state: GameState) => lastCardIndex(state.discard, card => heatKinds.has(card.face.kind));

function targetsFor(state: GameState, kind: DrawToolKind, player: number): number[] {
  const seats = opponents(state, player);
  if (kind === 'pantry-lock') return seats.filter(seat => !state.kitchen!.pantryLocks?.[seat]);
  if (kind === 'swap-supplies' || kind === 'pantry-scope') return seats.filter(seat => state.players[seat].hand.length > 0);
  if (kind === 'shift-bell') {
    const available = seats.filter(seat => !state.kitchen!.skipping?.[seat]);
    const next = available.find(seat => seat > player) ?? available[0];
    return available.filter(seat => seat !== next);
  }
  return seats;
}

function toolIssue(state: GameState, kind: DrawToolKind, player: number): string | undefined {
  const kitchen = state.kitchen!;
  if (kitchen.pantryLocks?.[player]) return 'Tủ của bạn bị khóa trong lượt này.';
  if (kitchen.usedTool) return 'Mỗi lượt chỉ được dùng một lá chức năng.';
  if (kind === FIRE_COAT.kind && kitchen.coats?.[player]) return 'Bạn đang mặc Áo chống lửa.';
  if (kind === 'first-aid' && kitchen.lives[player] >= FUSE_LIVES) return 'Bạn đang đủ mạng.';
  if (['radar', 'hood-fan', 'bottom-tongs', 'heat-gauge'].includes(kind) && state.deck.length < 2) return 'Cần ít nhất hai lá trong chồng úp.';
  if (kind === 'swap-supplies' && state.players[player].hand.length < 2) return 'Bạn cần một lá khác để đổi.';
  if (kind === 'salvage-box' && salvageIndex(state) < 0) return 'Chồng bỏ chưa có lá chức năng để lấy lại.';
  if (kind === 'supply-drawer' && supplyIndex(state) < 0) return 'Chồng úp đã hết lá không Nhiệt.';
  if (kind === 'sealed-pouch' && kitchen.sealed?.[player]) return 'Túi bài của bạn đã được niêm phong.';
  if (kind === 'ember-spoon') {
    if (!state.deck.length) return 'Chồng úp đã hết bài.';
    if (emberIndex(state) < 0) return 'Chồng bỏ chưa có lá Nhiệt.';
  }
  if (kind === 'blank-mold' && blankCount(state.discard) < 2) return 'Chồng bỏ chưa có đủ hai Lá trống.';
}

function canRespond(state: GameState, seat: number): boolean {
  const effect = state.kitchen!.effect;
  return !!effect && seat !== effect.actor && !state.players[seat].eliminated && !effect.passed.includes(seat);
}

function discardCard(state: GameState, seat: number, index: number): Card {
  const [card] = state.players[seat].hand.splice(index, 1);
  state.discard.push(card);
  state.stats.played[seat]++;
  return card;
}

function breakSeal(state: GameState, target: number): boolean {
  const sealed = state.kitchen!.sealed;
  if (!sealed?.[target]) return false;
  sealed[target] = false;
  logEvent(state, 'kitchen-seal-block', `Túi niêm phong đã bảo vệ tay bài của ${state.players[target].name}.`, target);
  return true;
}

export function endKitchenTurn(state: GameState): void {
  const kitchen = state.kitchen!;
  const handoff = kitchen.handoff;
  kitchen.usedTool = false;
  kitchen.guard = false;
  kitchen.radar = false;
  if (kitchen.pantryLocks) kitchen.pantryLocks[state.current] = false;
  delete kitchen.drawBottom;
  delete kitchen.gauge;
  delete kitchen.handoff;
  delete kitchen.inspection;
  delete kitchen.effect;
  state.stats.turns++;
  state.current = handoff !== undefined && !state.players[handoff].eliminated ? handoff : nextPlayer(state);
  if (livingSeats(state).length === 1) {
    finishRound(state, state.current, () => 0);
    state.logs.at(-1)!.text = `${state.players[state.current].name} là mèo cuối cùng trụ lại!`;
    return;
  }
  while (kitchen.skipping?.[state.current]) {
    kitchen.skipping[state.current] = false;
    logEvent(state, 'kitchen-skipped', `${state.players[state.current].name} mất lượt này.`, state.current);
    state.stats.turns++;
    state.current = nextPlayer(state);
  }
}

function applyTool(state: GameState, effect: KitchenEffect): void {
  const kitchen = state.kitchen!;
  const { actor, target, kind } = effect;
  const player = state.players[actor];
  const opponent = target === undefined ? undefined : state.players[target];
  delete kitchen.effect;
  switch (kind) {
    case 'cooler': kitchen.heat[actor] = Math.max(0, kitchen.heat[actor] - 2); break;
    case 'mitt': kitchen.guard = true; break;
    case FIRE_COAT.kind:
      (kitchen.coats ??= Array<boolean>(state.players.length).fill(false))[actor] = true;
      break;
    case 'radar': kitchen.radar = true; break;
    case 'skip-self': endKitchenTurn(state); break;
    case 'skip-opponent':
      if (target !== undefined && !state.players[target].eliminated) {
        kitchen.skipping![target] = true;
        logEvent(state, 'kitchen-skip-marked', `${state.players[target].name} sẽ mất lượt kế tiếp.`, target);
      }
      break;
    case 'shuffle-draw':
      state.deck = shuffle(state, state.deck);
      state.stats.reshuffles++;
      logEvent(state, 'kitchen-shuffle', `${state.players[actor].name} đã xào chồng úp.`, actor);
      break;
    case 'first-aid':
      kitchen.lives[actor] = Math.min(FUSE_LIVES, kitchen.lives[actor] + 1);
      logEvent(state, 'kitchen-heal', `${player.name} hồi 1 mạng.`, actor);
      break;
    case 'hood-fan': {
      const card = state.deck.pop()!;
      state.discard.push(card);
      logEvent(state, 'kitchen-vent', `${player.name} dùng Quạt hút khói để bỏ lá này an toàn.`, actor, card.face);
      break;
    }
    case 'pantry-lock':
      if (opponent && !opponent.eliminated && target !== undefined) {
        kitchen.pantryLocks![target] = true;
        logEvent(state, 'kitchen-lock', `${opponent.name} bị khóa dụng cụ trong lượt kế tiếp được chơi.`, target);
      }
      break;
    case 'swap-supplies':
      if (target !== undefined && opponent && !opponent.eliminated && opponent.hand.length && player.hand.length && !breakSeal(state, target)) {
        const own = Math.floor(random(state) * player.hand.length);
        const other = Math.floor(random(state) * opponent.hand.length);
        [player.hand[own], opponent.hand[other]] = [opponent.hand[other], player.hand[own]];
        logEvent(state, 'kitchen-swap-supplies', `${player.name} và ${opponent.name} đổi ngẫu nhiên một lá.`, actor);
      }
      break;
    case 'bottom-tongs': kitchen.drawBottom = true; break;
    case 'salvage-box': {
      const [card] = state.discard.splice(salvageIndex(state), 1);
      player.hand.push(card);
      logEvent(state, 'kitchen-salvage', `${player.name} lấy lại một lá chức năng.`, actor, card.face);
      break;
    }
    case 'supply-drawer': {
      const [card] = state.deck.splice(supplyIndex(state), 1);
      player.hand.push(card);
      state.stats.drawn[actor]++;
      logEvent(state, 'kitchen-take', `${player.name} lấy một lá từ Ngăn tiếp tế.`, actor, card.face);
      break;
    }
    case 'heat-gauge': kitchen.gauge = true; break;
    case 'shift-bell':
      if (target !== undefined && opponent && !opponent.eliminated) {
        kitchen.handoff = target;
        logEvent(state, 'kitchen-handoff', `${opponent.name} được gọi vào ca kế tiếp.`, target);
      }
      break;
    case 'sealed-pouch': kitchen.sealed![actor] = true; break;
    case 'ember-spoon': {
      const [card] = state.discard.splice(emberIndex(state), 1);
      state.deck.splice(Math.floor(random(state) * state.deck.length), 0, card);
      logEvent(state, 'kitchen-ember-return', `${player.name} đã trả một lá Nhiệt vào chồng úp.`, actor);
      break;
    }
    case 'blank-mold': {
      const blanks = state.discard.filter(card => card.face.kind === BLANK_CARD.kind).slice(-2);
      const ids = new Set(blanks.map(card => card.id));
      state.discard = state.discard.filter(card => !ids.has(card.id));
      player.hand.push(...blanks);
      logEvent(state, 'kitchen-blank-mold', `${player.name} lấy lại hai Lá trống.`, actor);
      break;
    }
    case 'pantry-scope':
      if (target !== undefined && opponent && !opponent.eliminated && opponent.hand.length) {
        kitchen.inspection = { target, cards: shuffle(state, opponent.hand).slice(0, 3).map(card => ({ ...card.face })) };
        logEvent(state, 'kitchen-scope', `${player.name} đã soi ngẫu nhiên bài của ${opponent.name}.`, actor);
      }
      break;
  }
}

export function settleKitchenEffect(original: GameState): GameState {
  if (!original.kitchen?.effect) return original;
  const state = structuredClone(original);
  state.revision++;
  applyTool(state, state.kitchen!.effect!);
  return state;
}

function queueTool(state: GameState, action: Extract<GameAction, { type: 'play' }>): string | undefined {
  const kitchen = state.kitchen!;
  const { player, target } = action;
  const actor = state.players[player];
  const index = actor.hand.findIndex(card => card.id === action.cardId);
  const card = actor.hand[index];
  const tool = DRAW_TOOLS.find(candidate => candidate.kind === card?.face.kind);
  if (!tool) return 'Hãy chọn một lá chức năng hợp lệ trên tay.';
  const error = toolIssue(state, tool.kind, player);
  if (error) return error;
  if (TARGETED_TOOLS.includes(tool.kind) ? target === undefined || !targetsFor(state, tool.kind, player).includes(target) : target !== undefined) {
    return 'Mục tiêu của lá này không hợp lệ.';
  }
  kitchen.usedTool = true;
  discardCard(state, player, index);
  logEvent(state, 'kitchen-tool', `${actor.name} đánh ${tool.name}.`, player, card.face);
  const effect = { kind: tool.kind, actor: player, ...(target === undefined ? {} : { target }), openedAt: state.revision };
  if (kitchen.rules) kitchen.effect = { ...effect, passed: [] };
  else applyTool(state, effect);
}

function respond(state: GameState, action: GameAction): string | undefined {
  const kitchen = state.kitchen!;
  const effect = kitchen.effect!;
  const seat = action.player;
  if (!canRespond(state, seat)) return 'Bạn không có lượt phản ứng với lá này.';
  if (action.type === 'allow-tool') {
    effect.passed.push(seat);
    if (opponents(state, effect.actor).every(player => effect.passed.includes(player))) applyTool(state, effect);
  } else if (action.type === 'play' && action.target === undefined) {
    const actor = state.players[seat];
    const index = actor.hand.findIndex(card => card.id === action.cardId && card.face.kind === CANCEL_CARD.kind);
    if (index < 0) return 'Bạn cần lá Hủy hiệu ứng trên tay.';
    const card = discardCard(state, seat, index);
    delete kitchen.effect;
    const tool = DRAW_TOOLS.find(candidate => candidate.kind === effect.kind)!;
    logEvent(state, 'kitchen-cancel', `${actor.name} đã hủy hiệu ứng ${tool.name} của ${state.players[effect.actor].name}.`, seat, card.face);
  } else return 'Chờ cả bàn phản ứng với lá chức năng.';
}

function takeWithBlanks(state: GameState, actor: number, target: number): string | undefined {
  const hand = state.players[actor].hand;
  if (!opponents(state, actor).includes(target) || !state.players[target].hand.length) return 'Hãy chọn một đối thủ còn bài trong tay.';
  const blanks = hand.flatMap((card, index) => card.face.kind === BLANK_CARD.kind ? [index] : []).slice(0, BLANK_COMBO_SIZE);
  if (blanks.length < BLANK_COMBO_SIZE) return 'Cần đủ 3 lá trống để dùng combo.';
  for (const index of blanks.reverse()) discardCard(state, actor, index);
  if (breakSeal(state, target)) return;
  const other = state.players[target];
  const [taken] = other.hand.splice(Math.floor(random(state) * other.hand.length), 1);
  hand.push(taken);
  logEvent(state, 'kitchen-combo', `${state.players[actor].name} dùng 3 lá trống và lấy 1 lá từ ${other.name}.`, actor);
}

function applyHeat(state: GameState, seat: number, card?: Card): void {
  const kitchen = state.kitchen!;
  const actor = state.players[seat];
  const heat = card ? 1 : 2;
  const coat = !kitchen.guard && kitchen.coats?.[seat];
  const blocked = kitchen.guard || coat ? heat : 0;
  logEvent(state, 'kitchen-spark', card ? `${actor.name} lật một lá Nhiệt (+1).` : `${actor.name} gặp sức nóng cuối chồng (+2).`, seat, card?.face, heat);
  if (coat) {
    kitchen.coats![seat] = false;
    logEvent(state, 'fuse-block', `Áo chống lửa của ${actor.name} đã chặn ${blocked} Nhiệt rồi hỏng.`, seat, undefined, blocked);
  } else if (blocked) logEvent(state, 'fuse-block', `Găng bếp của ${actor.name} chặn ${blocked} Nhiệt.`, seat, undefined, blocked);
  kitchen.heat[seat] = normalizeStoredHeat(kitchen.heat[seat]) + heat - blocked;
  if (kitchen.heat[seat] < HEAT_LIMIT) return;

  kitchen.heat[seat] = 0;
  kitchen.lives[seat]--;
  logEvent(state, 'fuse-blast', `BÙM! ${actor.name} mất 1 mạng.`, seat);
  if (kitchen.lives[seat] === 0) {
    actor.eliminated = true;
    if (kitchen.sealed) kitchen.sealed[seat] = false;
    state.removed.push(...actor.hand.splice(0));
    logEvent(state, 'eliminated', `${actor.name} hết mạng.`, seat);
  }
}

function draw(state: GameState, player: number, second: boolean): void {
  const deck = state.deck;
  const kitchen = state.kitchen!;
  const bottom = kitchen.drawBottom || (second && kitchen.gauge);
  const card = bottom ? deck.shift() : second ? deck.splice(deck.length - 2, 1)[0] : deck.pop();
  if (!card || heatKinds.has(card.face.kind)) {
    if (card) state.discard.push(card);
    applyHeat(state, player, card);
  } else {
    const actor = state.players[player];
    actor.hand.push(card);
    state.stats.drawn[player]++;
    logEvent(state, 'kitchen-take', `${actor.name} bốc và giữ một lá.`, player, card.face);
  }
  endKitchenTurn(state);
}

function act(original: GameState, action: GameAction): ActionResult {
  const reject = (error: string): ActionResult => ({ state: original, error });
  if (!action || !Number.isInteger(action.player) || !original.players[action.player]) return reject('Ghế người chơi không hợp lệ.');
  const state = structuredClone(original);
  state.revision++;
  let error: string | undefined;
  if (original.kitchen!.effect) error = respond(state, action);
  else {
    const invalid = validateTurn(original, action);
    if (invalid) return reject(invalid);
    if (action.type === 'play') error = queueTool(state, action);
    else if (action.type === 'blank-combo') error = takeWithBlanks(state, action.player, action.target);
    else if (action.type === 'draw' || action.type === 'second-draw') {
      if (action.type === 'second-draw' && (!(state.kitchen!.radar || state.kitchen!.gauge) || state.deck.length < 2)) return reject('Lượt này bạn chỉ có thể bốc một lá.');
      draw(state, action.player, action.type === 'second-draw');
    } else error = 'Hãy dùng lá chức năng, dùng combo hoặc bốc bài.';
  }
  return error ? reject(error) : { state };
}

export const fuseDrawAdapter: EngineAdapter = {
  create, act,
  view(state, player) {
    const view = baseView(state, player, { ruleSummary: DRAW_RULES });
    const kitchen = state.kitchen!;
    const mine = state.phase === 'turn' && state.current === player && !state.players[player].eliminated;
    const canAct = mine && !kitchen.effect;
    const availableTargets = canAct ? opponents(state, player) : [];
    const toolTargets: Partial<Record<DrawToolKind, number[]>> = {};
    if (canAct) for (const kind of TARGETED_TOOLS) {
      if (!toolIssue(state, kind, player)) toolTargets[kind] = targetsFor(state, kind, player);
    }
    const canReact = canRespond(state, player);
    const effect = kitchen.effect;
    view.kitchen = {
      heat: kitchen.heat.map(normalizeStoredHeat), lives: [...kitchen.lives], usedTool: kitchen.usedTool, guard: kitchen.guard,
      ...(kitchen.coats ? { coats: [...kitchen.coats] } : {}),
      ...(kitchen.pantryLocks ? { pantryLocks: [...kitchen.pantryLocks] } : {}),
      ...(kitchen.drawBottom ? { drawBottom: true } : {}),
      ...(kitchen.sealed ? { sealed: [...kitchen.sealed] } : {}),
      ...(kitchen.handoff === undefined ? {} : { handoff: kitchen.handoff }),
      ...(canAct && kitchen.gauge ? { gaugeTopHeat: heatKinds.has(state.deck.at(-1)!.face.kind) } : {}),
      ...(canAct && kitchen.inspection ? { inspection: structuredClone(kitchen.inspection) } : {}),
      ...(canAct && kitchen.radar ? { choices: state.deck.slice(-2).reverse().map(card => ({ ...card.face })) } : {}),
      ...(kitchen.skipping ? { skipping: [...kitchen.skipping], canRespond: canReact,
        comboTargets: blankCount(view.hand) >= BLANK_COMBO_SIZE ? availableTargets.filter(seat => state.players[seat].hand.length > 0) : [],
        toolTargets } : {}),
      ...(effect ? { effect: { kind: effect.kind, actor: effect.actor, target: effect.target, openedAt: effect.openedAt } } : {}),
    };
    view.playableIds = view.hand.filter(card => {
      if (canReact) return card.face.kind === CANCEL_CARD.kind;
      const tool = DRAW_TOOLS.find(candidate => candidate.kind === card.face.kind);
      return canAct && !!tool && !toolIssue(state, tool.kind, player) &&
        (!TARGETED_TOOLS.includes(tool.kind) || !!toolTargets[tool.kind]?.length);
    }).map(card => card.id);
    view.canDraw = canAct;
    view.canCallUno = false;
    for (const event of view.logs) if (event.kind === 'kitchen-take' && event.player !== player) delete event.card;
    return view;
  },
};
