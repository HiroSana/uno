import type { Card } from './types.ts';
import { CLASSIC_COLORS } from './core.ts';
import { createClassicAdapter } from './classic.ts';

/** Exact English GDR45-3A70 deck; French panel contains translation errors, so it is not our rules authority. */
export function buildExpressDeck(): Card[] {
  const cards: Card[] = [];
  for (const color of CLASSIC_COLORS) {
    for (let value = 0; value <= 9; value++) cards.push({ id: `ex-${color}-${value}`, face: { color, kind: 'number', value } });
    for (const kind of ['draw1', 'reverse', 'skip']) cards.push({ id: `ex-${color}-${kind}`, face: { color, kind } });
  }
  for (const kind of ['wild', 'wild2']) for (let i = 0; i < 2; i++) cards.push({ id: `ex-${kind}-${i}`, face: { color: 'wild', kind } });
  return cards;
}
export const EXPRESS_SUMMARY = [
  'Bộ UNO Express GDR45: 56 lá, chia 5 lá; 2–4 người. Trận tính điểm đạt 250 điểm.',
  'Mỗi màu có 1 bộ số 0–9, 1 lá +1, 1 Đảo chiều, 1 Mất lượt; thêm 2 Wild và 2 Wild +2.',
  'Rút 1 lá, chỉ đánh lá vừa rút. Không cộng dồn hình phạt.',
  'Wild +2 có thể bị thách thức: đánh sai rút 2; thách thức sai rút 4 và mất lượt.',
  'Hô UNO ở 1 lá. Đánh lá cuối vẫn giải quyết hình phạt trước khi cộng điểm.',
];
export const expressAdapter = createClassicAdapter({
  mode: 'express', deckFactory: buildExpressDeck, dealCount: 5, maxPlayers: 4,
  drawKind: 'draw1', drawAmount: 1, wildKind: 'wild2', wildAmount: 2,
  ruleSummary: EXPRESS_SUMMARY,
});
