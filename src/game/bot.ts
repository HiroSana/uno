import type { Card, Color, Difficulty, GameAction, PlayerView } from './types.ts';
import { hashSeed } from './core.ts';
import { CANCEL_CARD, FIRE_COAT, HEAT_LIMIT, SPARKS } from '../data/fuse-cats.ts';
import type { DrawToolKind } from '../data/fuse-cats.ts';

/** Deterministic strategy noise from information this seat may know. Never accepts GameState. */
function noise(view: PlayerView, salt: string): number {
  return hashSeed(`${view.mode}:${view.me}:${view.revision}:${view.hand.map(c => c.id).join(',')}:${salt}`) / 4294967296;
}
function nextSeat(view: PlayerView, from = view.current): number {
  let next = from;
  do { next = (next + view.direction + view.players.length) % view.players.length; } while (view.players[next].eliminated);
  return next;
}
function previousSeat(view: PlayerView, from = view.current): number {
  let previous = from;
  do { previous = (previous - view.direction + view.players.length) % view.players.length; } while (view.players[previous].eliminated);
  return previous;
}
function bestColor(view: PlayerView, omit?: Card): Color {
  const choices = view.colors.map(color => ({ color, count: view.hand.filter(c => c.id !== omit?.id && c.face.color === color).length }));
  choices.sort((a, b) => b.count - a.count || noise(view, a.color) - noise(view, b.color));
  return choices[0].color;
}
function targetSeat(view: PlayerView, card?: Card): number {
  const targets = view.players.map((p, i) => ({ ...p, index: i })).filter(p => p.index !== view.me && !p.eliminated);
  targets.sort((a, b) => a.count - b.count || ((a.index === nextSeat(view) ? -1 : 0) - (b.index === nextSeat(view) ? -1 : 0)));
  if (card?.face.kind.includes('swap') || (card?.face.kind === 'number' && card.face.value === 7)) return targets[0].index;
  return targets[0].index;
}
function scoreCard(view: PlayerView, card: Card, difficulty: Difficulty): number {
  const face = card.face, next = view.players[nextSeat(view)], req = view.requirements[card.id] ?? {};
  if (difficulty === 'easy') return noise(view, card.id);
  const sameColor = view.hand.filter(c => c.id !== card.id && c.face.color === face.color).length;
  let score = sameColor * 2 + (face.value ?? 10) / 10;
  const isDraw = face.kind.includes('draw') || /^wild\d+$/.test(face.kind) || face.kind === 'wild-reverse4';
  const isSkip = face.kind.includes('skip') || face.kind === 'reverse';
  if (face.color === 'wild') score -= 4;
  if (isDraw) score += next.count <= 2 ? 12 : 1.5;
  if (isSkip) score += next.count <= 2 ? 9 : 0.5;
  if (req.bluff) score -= difficulty === 'hard' ? 18 : 10;
  const transferNumbers = view.custom.sevenZero || view.mode === 'no-mercy';
  if (face.kind.includes('swap') || (transferNumbers && face.kind === 'number' && face.value === 7)) {
    const target = view.players[targetSeat(view, card)];
    score += (view.hand.length - 1 - target.count) * 3;
    if (view.hand.length === 1) score -= 50;
  }
  if (transferNumbers && face.kind === 'number' && face.value === 0) {
    const previous = view.players[previousSeat(view)];
    score += (view.hand.length - 1 - previous.count) * 2;
    if (view.hand.length === 1) score -= 50;
  }
  if (face.kind === 'wild-reverse4' && view.players.filter(p => !p.eliminated).length === 2) score -= 25;
  if (view.pending?.kind === 'stack') {
    const amount = ({ draw2: 2, draw4: 4, wild4: 4, 'wild-reverse4': 4, wild6: 6, wild10: 10 } as Record<string, number>)[face.kind] ?? 0;
    const target = face.kind === 'wild-reverse4' ? view.players[previousSeat(view)] : next;
    if (view.mode === 'no-mercy' && target.count + (view.pending.amount ?? 0) + amount >= 25) score += 20;
    if (difficulty === 'hard') score -= amount * 0.15; // Keep stronger responses when the cheaper stack is sufficient.
  }
  if (difficulty === 'hard') {
    // Public evidence only: players who recently drew on a color may be short of it.
    const recent = view.logs.slice(-12);
    const struggled = recent.some(log => log.player === nextSeat(view) && log.kind === 'draw');
    if (struggled && face.color === view.activeColor) score += 1.5;
    if (view.hand.length <= 3 && face.color !== 'wild') score += 2;
    if (face.kind === 'reverse' && view.players.length > 2) {
      const previous = view.players[previousSeat(view)];
      if (previous.count <= 2) score -= 8;
    }
    if (face.kind === 'flip' && card.back) {
      const nextHand = view.hand.filter(c => c.id !== card.id).map(c => c.back).filter(Boolean);
      const colors = new Map<string, number>();
      for (const back of nextHand) colors.set(back!.color, (colors.get(back!.color) ?? 0) + 1);
      score += Math.max(0, ...colors.values()) - sameColor;
    }
  }
  return score + noise(view, card.id) * (difficulty === 'hard' ? 0.4 : 2);
}
function useFlex(view: PlayerView, card: Card, difficulty: Difficulty): boolean {
  const req = view.requirements[card.id] ?? {};
  if (req.flex || req.normalPlayable === false) return true;
  if (!req.canFlex) return false;
  if (difficulty === 'easy') return noise(view, `flex:${card.id}`) < 0.4;
  const kind = card.face.kind, next = view.players[nextSeat(view)];
  if (req.bluff && req.flexTarget) return true;
  if (kind.includes('skip')) return view.hand.length > 1;
  if (req.flexTarget) return true;
  if (kind.includes('reverse')) return next.count <= 2 || view.hand.length <= 3;
  if (kind.includes('draw')) return view.players.filter((p, i) => i !== view.me && !p.eliminated && p.count <= 2).length > 1;
  if (card.face.altColor) return view.hand.filter(c => c.id !== card.id && c.face.color === card.face.altColor).length > view.hand.filter(c => c.id !== card.id && c.face.color === card.face.color).length;
  return false;
}
export function chooseBotAction(view: PlayerView, difficulty: Difficulty = 'normal'): GameAction | null {
  if (view.phase === 'round-over' || view.phase === 'stalled' || view.players[view.me].eliminated) return null;
  const player = view.me;
  if (view.kitchen) {
    const { heat, lives, choices, effect, canRespond, comboTargets, toolTargets, skipping, coats, sealed, gaugeTopHeat } = view.kitchen;
    const tools = view.hand.filter(card => view.playableIds.includes(card.id));
    if (effect) {
      if (!canRespond) return null;
      const counter = tools.find(card => card.face.kind === CANCEL_CARD.kind);
      const threatening = effect.target === player || effect.kind === 'radar' || effect.kind === 'skip-self' || effect.kind === 'first-aid' ||
        (effect.kind === FIRE_COAT.kind && lives[effect.actor] === 1);
      return counter && threatening ? { type: 'play', player, cardId: counter.id } : { type: 'allow-tool', player };
    }
    if (!view.canDraw) return null;
    if (gaugeTopHeat !== undefined) return { type: gaugeTopHeat ? 'second-draw' : 'draw', player };
    if (choices) {
      const danger = (kind: string) => SPARKS.some(spark => spark.kind === kind);
      return { type: danger(choices[0].kind) && !danger(choices[1].kind) ? 'second-draw' : 'draw', player };
    }
    const exposedTargets = comboTargets?.filter(seat => !sealed?.[seat]);
    if (exposedTargets?.length) {
      const target = exposedTargets.reduce((best, seat) => view.players[seat].count > view.players[best].count ? seat : best);
      return { type: 'blank-combo', player, target };
    }
    const next = nextSeat(view);
    const useful: DrawToolKind[] = ['first-aid', FIRE_COAT.kind];
    if (!coats?.[player] && heat[player] === HEAT_LIMIT - 1) useful.push('skip-self');
    useful.push('radar','heat-gauge');
    if (heat[player] > 0) useful.push('cooler');
    useful.push('mitt','blank-mold','salvage-box','supply-drawer','pantry-scope');
    if (view.players.some((opponent, seat) => seat !== player && !opponent.eliminated && opponent.count >= 3)) useful.push('sealed-pouch');
    if (!skipping?.[next]) useful.push('skip-opponent');
    useful.push('pantry-lock','swap-supplies','shift-bell','hood-fan','bottom-tongs');
    if (lives[player] > 1 || coats?.[player]) useful.push('ember-spoon');
    for (const kind of useful) {
      const tool = tools.find(card => card.face.kind === kind);
      if (!tool) continue;
      const targets = toolTargets?.[kind];
      const candidates = kind === 'swap-supplies' ? targets?.filter(seat => !sealed?.[seat]) : targets;
      if (targets && !candidates?.length) continue;
      const target = kind === 'shift-bell' && candidates ? candidates.reduce((pick, seat) => lives[seat] < lives[pick] ? seat : pick) :
        candidates?.includes(next) ? next : candidates?.[0];
      return { type: 'play', player, cardId: tool.id, ...(target === undefined ? {} : { target }) };
    }
    return { type: 'draw', player };
  }
  if (view.fuse) {
    if (!view.canDraw) return null;
    const { length, shield } = view.fuse;
    const tools = view.hand.filter(card => view.playableIds.includes(card.id));
    const priorities = length <= 2 ? ['relay', 'sand', 'water'] : length <= 3 ? ['water', 'sand'] : [];
    for (const kind of priorities) {
      const card = tools.find(tool => tool.face.kind === kind);
      if (card) return { type: 'play', player, cardId: card.id };
    }
    return { type: view.deckCount >= 2 && (shield || length > 4) && view.hand.length < 5 ? 'risk-draw' : 'draw', player };
  }
  const callsUno = difficulty === 'hard' || noise(view, 'uno') > (difficulty === 'easy' ? 0.22 : 0.06);
  if (view.canCallUno && callsUno) return { type: 'uno', player };
  if (view.catchable.length && (difficulty === 'hard' || noise(view, 'catch') > (difficulty === 'easy' ? 0.8 : 0.3))) return { type: 'catch', player, target: view.catchable[0] };
  if (view.current !== player) return null;
  if (view.phase === 'choose-color') return { type: 'choose-color', player, color: bestColor(view) };
  if (view.phase === 'choose-target') return { type: 'choose-target', player, target: targetSeat(view), uno: callsUno };
  if (view.canChallenge) {
    const offender = view.pending?.offender;
    const oldColor = view.pending?.previousColor;
    const chosenColor = view.pending?.chosenColor;
    const remaining = offender === undefined ? 0 : view.players[offender].count;
    // No access to the actual guilt flag. More cards and retaining the old color are only cues.
    const threshold = difficulty === 'easy' ? 0.2 : difficulty === 'normal' ? 0.22 : Math.min(0.6, 0.10 + remaining * 0.025 + (oldColor === chosenColor ? 0.16 : 0));
    return { type: remaining > 0 && noise(view, 'challenge') < threshold ? 'challenge' : 'accept', player };
  }
  if (view.canAccept && !view.playableIds.length) return { type: 'accept', player };
  const candidates = view.hand.filter(c => view.playableIds.includes(c.id));
  if (view.pending?.kind === 'stack' && view.canAccept && difficulty !== 'easy' && view.players.filter(p => !p.eliminated).length === 2 && candidates.length && candidates.every(c => c.face.kind === 'wild-reverse4')) {
    // In two-player No Mercy, stacking this particular card sends the larger penalty back to oneself.
    return { type: 'accept', player };
  }
  if (candidates.length) {
    candidates.sort((a, b) => scoreCard(view, b, difficulty) - scoreCard(view, a, difficulty));
    const card = candidates[0], req = view.requirements[card.id] ?? {}, flex = useFlex(view, card, difficulty);
    return {
      type: 'play', player, cardId: card.id, uno: callsUno,
      ...((flex ? req.flexColor ?? req.color : req.color) ? { color: bestColor(view, card) } : {}),
      ...((flex ? req.flexTarget ?? req.target : req.target) ? { target: targetSeat(view, card) } : {}),
      ...(flex ? { flex: true } : {}),
    };
  }
  if (view.canDraw) return { type: 'draw', player };
  if (view.canPass) return { type: 'pass', player };
  if (view.canAccept) return { type: 'accept', player };
  return null;
}
