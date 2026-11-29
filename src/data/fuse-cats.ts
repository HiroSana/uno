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
