export const FUSE_CATS = 'fuse-cats';
export const FUSE_TITLE = 'Mèo Châm Ngòi';
export const FUSE_MAX = 6;
export const FUSE_RESET = 5;
export const FUSE_LIVES = 2;
export const FUSE_COPIES = 12;
export const FUSE_TOOLS = [
  { kind: 'water', name: 'Vòi nước', color: 'teal', symbol: '💧', text: 'Kéo dài dây cháy thêm 2 nấc, tối đa 6.' },
  { kind: 'sand', name: 'Túi cát', color: 'orange', symbol: '🛡', text: 'Đỡ một vụ nổ nếu dây cháy hết trong lượt này.' },
  { kind: 'relay', name: 'Chuyền ngòi', color: 'purple', symbol: '↪', text: 'Bớt 1 nấc dây, giữ ít nhất 1 nấc, rồi chuyển lượt ngay.' },
] as const;
export const FUSE_RULES = [
  'Mỗi mèo có 2 mạng. Cả bàn dùng chung một dây cháy bắt đầu ở 5 nấc.',
  'Mỗi lượt được dùng tối đa một dụng cụ. Vòi nước kéo dài dây, Túi cát đỡ nổ, Chuyền ngòi chuyển lượt ngay.',
  'Bốc thường lấy 1 lá và đốt ngẫu nhiên 1–3 nấc. Bốc liều lấy 2 lá và đốt 2–4 nấc. Cả hai đều kết thúc lượt.',
  'Dụng cụ dùng một lần. Khi hết chồng bài, chọn Châm dây để đốt 1–3 nấc và chuyển lượt.',
  'Dây về 0 sẽ nổ. Mèo đang đi mất 1 mạng, trừ khi đã dùng Túi cát. Dây lập tức trở về 5 nấc.',
  'Mất hết mạng thì rời bàn. Mèo còn trụ cuối cùng thắng. Trong phòng online, hết giờ sẽ tự bốc thường.',
];

export const HEAT_LIMIT = 1;
export const normalizeStoredHeat = (heat: number) => Math.min(heat, HEAT_LIMIT - 1);
export const DRAW_HAND_SIZE = 5;
export const REACTION_MS = 8_000;
export const BLANK_COMBO_SIZE = 3;
// The card kind is persisted in existing hands, decks, and pending effects.
export const FIRE_COAT = { kind: 'swap-heat', name: 'Áo chống lửa', color: 'purple', badge: 'Chặn 1 lần', art: 'fire-coat', text: 'Mặc áo để chặn trọn lần nhận Nhiệt kế tiếp, kể cả ở lượt sau. Áo mất sau khi chặn và chỉ mặc được một áo.' } as const;
export const LEGACY_DRAW_TOOLS = [
  { kind: 'cooler', name: 'Bình lạnh', color: 'teal', badge: '−2 nhiệt', text: 'Giảm 2 nấc nhiệt của bạn.' },
  { kind: 'mitt', name: 'Găng bếp', color: 'orange', badge: 'Đỡ nhiệt', text: 'Chặn tối đa 2 điểm Nhiệt ở lần bốc tiếp theo của lượt.' },
  FIRE_COAT,
  { kind: 'radar', name: 'Radar bếp', color: 'green', badge: 'Xem 2 lá', text: 'Xem riêng hai lá đầu và chọn một lá để bốc. Lá kia nằm lại trên chồng.' },
] as const;
const ORIGINAL_DRAW_TOOLS = [
  ...LEGACY_DRAW_TOOLS,
  { kind: 'skip-self', name: 'Bỏ lượt', color: 'teal', badge: 'Không bốc', text: 'Kết thúc lượt của bạn ngay, không cần bốc bài.' },
  { kind: 'skip-opponent', name: 'Hủy lượt', color: 'pink', badge: 'Chặn 1 lượt', text: 'Chọn một đối thủ còn trong ván. Họ mất lượt kế tiếp một lần.' },
  { kind: 'shuffle-draw', name: 'Xào bài', color: 'green', badge: 'Xáo chồng úp', text: 'Xào ngẫu nhiên các lá còn lại trong chồng úp.' },
] as const;
export const EXTRA_DRAW_TOOLS = [
  { kind: 'first-aid', name: 'Hộp băng cá', color: 'green', badge: '+1 mạng', text: 'Hồi 1 mạng cho bạn, tối đa 2. Chỉ dùng được khi đã mất mạng.' },
  { kind: 'hood-fan', name: 'Quạt hút khói', color: 'orange', badge: 'Bỏ lá trên', text: 'Cần ít nhất 2 lá trong chồng úp. Bỏ an toàn lá trên cùng rồi bốc để hết lượt.' },
  { kind: 'pantry-lock', name: 'Khóa tủ bếp', color: 'pink', badge: 'Khóa 1 lượt', text: 'Chọn một đối thủ. Họ không thể đánh dụng cụ trong lượt kế tiếp được chơi, nhưng vẫn có thể dùng combo và phản ứng.' },
  { kind: 'swap-supplies', name: 'Đổi đồ trong bếp', color: 'yellow', badge: 'Đổi 1 lá', text: 'Chọn một đối thủ còn bài. Hai người đổi ngẫu nhiên 1 lá trên tay. Bạn cần có một lá khác để đổi.' },
  { kind: 'bottom-tongs', name: 'Kẹp gắp đáy', color: 'teal', badge: 'Bốc lá đáy', text: 'Cần ít nhất 2 lá trong chồng úp. Lần bốc kết thúc lượt này lấy lá đáy đang úp.' },
  { kind: 'salvage-box', name: 'Hộp nhặt lại', color: 'purple', badge: 'Lấy lá đã bỏ', text: 'Lấy lá chức năng gần nhất từ chồng bỏ. Hộp nhặt lại không thể lấy một Hộp nhặt lại khác.' },
  { kind: 'supply-drawer', name: 'Ngăn tiếp tế', color: 'green', badge: '+1 lá an toàn', text: 'Lấy riêng lá không Nhiệt gần đỉnh nhất vào tay. Các lá khác giữ nguyên thứ tự. Bạn vẫn phải bốc để hết lượt.' },
] as const;
const PREVIOUS_DRAW_TOOLS = [...ORIGINAL_DRAW_TOOLS, ...EXTRA_DRAW_TOOLS] as const;
export const NEW_DRAW_TOOLS = [
  { kind: 'heat-gauge', name: 'Kính soi lửa', color: 'teal', badge: 'Soi đầu chồng', text: 'Biết riêng lá trên cùng có Nhiệt hay không. Sau đó chọn bốc lá trên hoặc lá dưới đáy để hết lượt.' },
  { kind: 'shift-bell', name: 'Chuông đổi ca', color: 'yellow', badge: 'Chọn lượt sau', text: 'Chọn một đối thủ khác với người đến lượt theo thứ tự thường. Sau khi bạn bốc, đối thủ được chọn đi tiếp. Chỉ chọn được người không bị mất lượt.' },
  { kind: 'sealed-pouch', name: 'Túi niêm phong', color: 'green', badge: 'Giữ bài trên tay', text: 'Giữ túi qua các lượt. Túi rách sau khi chặn một combo lấy bài hoặc một lần Đổi đồ trong bếp nhắm vào bạn.' },
  { kind: 'ember-spoon', name: 'Muôi vun tro', color: 'orange', badge: 'Trả Nhiệt vào bài', text: 'Đưa lá Nhiệt gần nhất trong chồng bỏ vào một vị trí ngẫu nhiên bên dưới lá trên cùng của chồng úp.' },
  { kind: 'blank-mold', name: 'Khuôn đúc phôi', color: 'purple', badge: 'Lấy 2 Lá trống', text: 'Lấy lại 2 Lá trống từ chồng bỏ. Chỉ dùng được khi chồng bỏ có đủ.' },
  { kind: 'pantry-scope', name: 'Ống nhòm tủ', color: 'pink', badge: 'Xem 3 lá đối thủ', text: 'Chọn một đối thủ còn bài. Xem riêng tối đa 3 lá ngẫu nhiên trên tay họ đến hết lượt.' },
] as const;
export const DRAW_TOOLS = [...PREVIOUS_DRAW_TOOLS, ...NEW_DRAW_TOOLS] as const;
export type DrawToolKind = typeof DRAW_TOOLS[number]['kind'];
export const TARGETED_TOOLS: readonly DrawToolKind[] = ['skip-opponent', 'pantry-lock', 'swap-supplies', 'shift-bell', 'pantry-scope'];
export const CANCEL_CARD = { kind: 'cancel-tool', name: 'Hủy hiệu ứng', color: 'purple', badge: 'Phản ứng', text: 'Đánh khi đối thủ vừa dùng lá chức năng để ngăn hiệu ứng. Cả hai lá đều vào chồng bỏ.' } as const;
export const BLANK_CARD = { kind: 'blank', name: 'Lá trống', color: 'purple', badge: 'Combo 3 lá', text: 'Một lá riêng lẻ không có hiệu ứng. Dùng 3 lá để lấy ngẫu nhiên 1 lá của đối thủ bạn chọn.' } as const;
export const SPARKS = [
  { kind: 'spark', name: 'Tia lửa', color: 'yellow', badge: '+1 Nhiệt', text: 'Người vừa bốc nhận 1 điểm Nhiệt. Đưa lá vào chồng bỏ.' },
  { kind: 'ember', name: 'Than hồng', color: 'orange', badge: '+1 Nhiệt', text: 'Người vừa bốc nhận 1 điểm Nhiệt. Đưa lá vào chồng bỏ.' },
  { kind: 'flare', name: 'Bùng lửa', color: 'red', badge: '+1 Nhiệt', text: 'Người vừa bốc nhận 1 điểm Nhiệt. Đưa lá vào chồng bỏ.' },
] as const;
export const DRAW_HAND_CARDS = [...DRAW_TOOLS, CANCEL_CARD, BLANK_CARD];
export const DRAW_CARDS = [...DRAW_HAND_CARDS, ...SPARKS];
export const ORIGINAL_DRAW_CARDS = [...ORIGINAL_DRAW_TOOLS, CANCEL_CARD, BLANK_CARD, ...SPARKS];
export const PREVIOUS_DRAW_CARDS = [...PREVIOUS_DRAW_TOOLS, CANCEL_CARD, BLANK_CARD, ...SPARKS];
const ORIGINAL_NON_BLANK_COPIES = {
  cooler: 5, mitt: 5, 'swap-heat': 5, radar: 5,
  'skip-self': 6, 'skip-opponent': 6, 'shuffle-draw': 6, 'cancel-tool': 7,
  spark: 7, ember: 7, flare: 7,
};
export const ORIGINAL_DRAW_COPIES = { ...ORIGINAL_NON_BLANK_COPIES, blank: 44 };
const PREVIOUS_NON_BLANK_COPIES = {
  ...ORIGINAL_NON_BLANK_COPIES,
  'first-aid': 3, 'hood-fan': 3, 'pantry-lock': 3, 'swap-supplies': 3,
  'bottom-tongs': 3, 'salvage-box': 3, 'supply-drawer': 3,
};
export const PREVIOUS_DRAW_COPIES = { ...PREVIOUS_NON_BLANK_COPIES, blank: 58 };
const NON_BLANK_COPIES = {
  ...PREVIOUS_NON_BLANK_COPIES,
  'heat-gauge': 2, 'shift-bell': 2, 'sealed-pouch': 3, 'ember-spoon': 3, 'blank-mold': 2, 'pantry-scope': 4,
};
const nonBlankCount = Object.values(NON_BLANK_COPIES).reduce((total, count) => total + count, 0);
export const DRAW_COPIES = { ...NON_BLANK_COPIES, blank: Math.round(nonBlankCount * 0.4 / 0.6) };
export const DRAW_CARD_COUNT = nonBlankCount + DRAW_COPIES.blank;
export const DRAW_RULES = [
  `Mỗi mèo có 2 mạng và được chia ${DRAW_HAND_SIZE} lá không có Nhiệt. Bộ ${DRAW_CARD_COUNT} lá có ${DRAW_COPIES.blank} lá trống.`,
  'Mỗi lượt dùng tối đa 1 lá chức năng rồi bốc 1 lá để kết thúc lượt. Bỏ lượt cho phép kết thúc ngay. Lá trống và lá chức năng bốc được đi vào tay.',
  'Dùng 3 lá trống trên tay để lấy ngẫu nhiên 1 lá từ một đối thủ còn trong ván có bài. Bạn chỉ chọn đối thủ. Combo không tiêu tốn lượt dùng lá chức năng.',
  `Khi một lá chức năng được đánh, đối thủ có ${REACTION_MS / 1000} giây để dùng Hủy hiệu ứng hoặc cho phép lá chạy. Lá bị hủy vẫn vào chồng bỏ.`,
  'Hủy lượt làm đối thủ được chọn mất đúng lượt kế tiếp. Xào bài trộn lại chồng úp.',
  'Khóa tủ bếp chỉ chặn việc đánh dụng cụ trong một lượt. Người bị khóa vẫn bốc, dùng combo hoặc phản ứng được.',
  `Mỗi lá Nhiệt cộng 1 điểm nếu không được bảo vệ, rồi vào chồng bỏ. Đạt ${HEAT_LIMIT} Nhiệt thì mất 1 mạng và đặt Nhiệt về 0.`,
  'Áo chống lửa chặn lần nhận Nhiệt kế tiếp và giữ qua các lượt. Nếu Găng bếp đang bật, Găng bếp chặn trước và giữ lại áo.',
  'Radar cho bạn xem riêng hai lá đầu và chọn bốc một. Lá còn lại giữ ở trên cùng.',
  'Túi niêm phong giữ qua các lượt và chặn đúng một lần lấy hoặc đổi bài. Lá dùng để tấn công vẫn vào chồng bỏ.',
  'Mèo cuối cùng còn mạng thắng. Khi hết chồng úp, bốc vẫn gây 2 Nhiệt. Hết giờ online sẽ tự bốc theo lựa chọn bốc đang được áp dụng.',
];
