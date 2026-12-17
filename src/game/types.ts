import type { DrawToolKind } from '../data/fuse-cats.ts';

/** Engine protocol. Full GameState belongs to the authority; UIs and bots receive PlayerView only. */
export type Color = 'red' | 'yellow' | 'green' | 'blue' | 'pink' | 'teal' | 'orange' | 'purple';
export type CardColor = Color | 'wild';
export type GameMode = 'classic' | 'custom' | 'express' | 'all-wild' | 'flip' | 'no-mercy' | 'flex' | 'fuse-cats';
export type Difficulty = 'easy' | 'normal' | 'hard';
export interface CardFace { color: CardColor; kind: string; value?: number; altColor?: Color; powerFlip?: boolean; }
export interface Card { id: string; face: CardFace; back?: CardFace; }
export interface Player { id: string; name: string; hand: Card[]; unoDeclared: boolean; eliminated?: boolean; forfeited?: boolean; power?: boolean; }
export interface CustomRules { sevenZero?: boolean; stacking?: boolean; }
export interface GameOptions {
  mode?: GameMode; seed: string | number;
  players?: number | string[]; dealer?: number; custom?: CustomRules;
}
export interface GameLog { id: number; player?: number; kind: string; text: string; card?: CardFace; count?: number; }
/** Fields guilty/reveal are authority-only; never spread PendingEffect into PlayerView. */
export interface PendingEffect {
  kind: string; player: number; offender?: number; amount?: number;
  previousColor?: Color; chosenColor?: Color; guilty?: boolean; reveal?: Card[];
  cardId?: string; target?: number; lastAmount?: number; returnTo?: number;
  finisher?: number;
}
export type Phase = 'turn' | 'drawn' | 'choose-color' | 'choose-target' | 'challenge' | 'round-over' | 'stalled';
export interface GameStats { turns: number; played: number[]; drawn: number[]; challenges: number[]; catches: number[]; reshuffles: number; }
export interface FuseStatus { length: number; lives: number[]; usedTool: boolean; shield: boolean; }
export interface KitchenEffect { kind: DrawToolKind; actor: number; target?: number; openedAt: number; }
export interface KitchenStatus {
  heat: number[]; lives: number[]; usedTool: boolean; guard: boolean; radar: boolean;
  rules?: 2 | 3 | 4;
  skipping?: boolean[];
  coats?: boolean[];
  pantryLocks?: boolean[];
  drawBottom?: true;
  gauge?: true;
  handoff?: number;
  sealed?: boolean[];
  inspection?: { target: number; cards: CardFace[] };
  effect?: KitchenEffect & { passed: number[] };
}
export interface PublicKitchenStatus {
  heat: number[]; lives: number[]; usedTool: boolean; guard: boolean;
  choices?: CardFace[];
  skipping?: boolean[];
  coats?: boolean[];
  pantryLocks?: boolean[];
  drawBottom?: true;
  gaugeTopHeat?: boolean;
  handoff?: number;
  sealed?: boolean[];
  inspection?: { target: number; cards: CardFace[] };
  effect?: KitchenEffect;
  canRespond?: boolean;
  comboTargets?: number[];
  toolTargets?: Partial<Record<DrawToolKind, number[]>>;
}
export interface GameState {
  version: 1; mode: GameMode; seed: string; rng: number; revision: number;
  players: Player[]; deck: Card[]; discard: Card[]; removed: Card[];
  current: number; dealer: number; direction: 1 | -1; activeColor: Color;
  phase: Phase; drawnCardId: string | null; pending: PendingEffect | null;
  unoWindow: { player: number; openedAt: number } | null;
  unoWindows?: { player: number; openedAt: number }[];
  winner: number | null; roundScore: number; scores: number[];
  side: 'light' | 'dark'; custom: CustomRules; logs: GameLog[]; stats: GameStats;
  /** Private challenge reveal is visible only to its recipient and expires on their next action. */
  privateReveal: { viewer: number; player: number; cards: CardFace[]; guilty: boolean; revision: number } | null;
  /** Consecutive no-card draws. A genuine exhausted-card deadlock never invents a winner. */
  emptyPasses: number;
  fuse?: FuseStatus;
  kitchen?: KitchenStatus;
}
export type GameAction =
  | { type: 'play'; player: number; cardId: string; color?: Color; target?: number; uno?: boolean; flex?: boolean }
  | { type: 'draw'; player: number }
  | { type: 'risk-draw'; player: number }
  | { type: 'second-draw'; player: number }
  | { type: 'blank-combo'; player: number; target: number }
  | { type: 'allow-tool'; player: number }
  | { type: 'pass'; player: number }
  | { type: 'choose-color'; player: number; color: Color }
  | { type: 'choose-target'; player: number; target: number; uno?: boolean }
  | { type: 'challenge'; player: number }
  | { type: 'accept'; player: number }
  | { type: 'uno'; player: number }
  | { type: 'catch'; player: number; target: number };
export interface CardRequirement { color?: boolean; target?: boolean; flex?: boolean; bluff?: boolean; canFlex?: boolean; normalPlayable?: boolean; flexTarget?: boolean; flexColor?: boolean; }
export interface PublicPlayer {
  id: string; name: string; count: number; unoDeclared: boolean; eliminated: boolean;
  power?: boolean; visibleBacks?: CardFace[];
}
export interface PublicPending { kind: string; player: number; offender?: number; amount?: number; previousColor?: Color; chosenColor?: Color; lastAmount?: number; }
export interface PlayerView {
  version: 1; mode: GameMode; revision: number; me: number; players: PublicPlayer[];
  hand: Card[]; topCard: Card; current: number; dealer: number; direction: 1 | -1;
  activeColor: Color; colors: Color[]; phase: Phase; pending: PublicPending | null;
  drawnCardId: string | null; playableIds: string[]; requirements: Record<string, CardRequirement>;
  canDraw: boolean; canPass: boolean; canChallenge: boolean; canAccept: boolean;
  canCallUno: boolean; catchable: number[];
  winner: number | null; roundScore: number; scores: number[];
  side: 'light' | 'dark'; custom: CustomRules; deckCount: number; discardCount: number;
  drawBack?: CardFace;
  logs: GameLog[]; stats: GameStats;
  challengeReveal: { player: number; cards: CardFace[]; guilty: boolean } | null;
  notice: string; ruleSummary: string[];
  fuse?: FuseStatus;
  kitchen?: PublicKitchenStatus;
}
export interface ActionResult { state: GameState; error?: string; }
export interface EngineAdapter {
  create(options: GameOptions): GameState;
  act(state: GameState, action: GameAction): ActionResult;
  view(state: GameState, player: number): PlayerView;
}
