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

export const HEAT_LIMIT = 3;
export const TOOL_COPIES = 8;
export const SPARK_COPIES = 7;
export const DRAW_TOOLS = [
  { kind: 'cooler', name: 'Bình lạnh', color: 'teal', badge: '−2 nhiệt', text: 'Giảm 2 nấc nhiệt của bạn.' },
  { kind: 'mitt', name: 'Găng bếp', color: 'orange', badge: 'Đỡ 2 nhiệt', text: 'Chặn tối đa 2 nấc nhiệt từ lá bạn sắp bốc.' },
  { kind: 'swap-heat', name: 'Hoán nhiệt', color: 'purple', badge: 'Đổi nhiệt', text: 'Đổi nhiệt của bạn với mèo còn sống kế tiếp.' },
  { kind: 'radar', name: 'Radar bếp', color: 'green', badge: 'Xem 2 lá', text: 'Xem riêng hai lá đầu và chọn một lá để bốc. Lá kia nằm lại trên chồng.' },
] as const;
export const SPARKS = [
  { kind: 'spark', name: 'Tia lửa', color: 'yellow', badge: '+1 nhiệt', heat: 1, text: 'Tăng 1 nấc nhiệt.' },
  { kind: 'ember', name: 'Than hồng', color: 'orange', badge: '+2 nhiệt', heat: 2, text: 'Tăng 2 nấc nhiệt.' },
  { kind: 'flare', name: 'Bùng lửa', color: 'red', badge: '+3 nhiệt', heat: 3, text: 'Tăng 3 nấc nhiệt.' },
] as const;
export const DRAW_CARDS = [...DRAW_TOOLS, ...SPARKS];
export const DRAW_CARD_COUNT = DRAW_TOOLS.length * TOOL_COPIES + SPARKS.length * SPARK_COPIES;
export const DRAW_RULES = [
  'Mỗi mèo bắt đầu với 2 mạng và 3 dụng cụ. Chồng bài úp trộn dụng cụ và lá cháy.',
  'Mỗi lượt, bạn có thể dùng một dụng cụ rồi bốc một lá để kết thúc lượt. Dụng cụ về tay bạn. Lá cháy lật công khai và tăng nhiệt của mèo vừa bốc.',
  'Khi khay chạm 3 nấc nhiệt, mèo đó mất 1 mạng rồi khay nguội về 0. Găng bếp chặn tối đa 2 nấc trên lần bốc tiếp theo của lượt.',
  'Radar cho bạn xem riêng hai lá đầu và chọn bốc một. Lá còn lại giữ ở trên cùng.',
  'Mèo cuối cùng còn mạng thắng. Khi hết bài, lượt bốc cho 2 nhiệt. Hết giờ online sẽ tự bốc lá trên cùng.',
];
