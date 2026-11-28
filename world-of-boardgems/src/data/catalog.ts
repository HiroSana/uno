/** Research catalogue. Verification is independent of implementation/playability. */
export type CatalogCategory = 'core' | 'variant' | 'device' | 'expansion' | 'themed-rule' | 'themed-art' | 'related' | 'house' | 'fan';
export interface CatalogSource { label: string; url: string; kind: 'rules' | 'support' | 'discovery' }
export interface VariantCatalogEntry {
  id: string;
  name: string;
  sku: string;
  edition: string;
  players: string;
  deck: string;
  category: CatalogCategory;
  summary: string;
  relationship: string;
  status: 'verified' | 'unverified';
  sources: CatalogSource[];
  checkedAt: string;
  adaptation: string;
  gaps: string;
}
const rules = (name: string, file: string): CatalogSource => ({ label: name, url: `https://service.mattel.com/instruction_sheets/${file}`, kind: 'rules' });
const support = (sku: string): CatalogSource => ({ label: `Mattel Support · ${sku}`, url: `https://m.service.mattel.com/us/Technical/productDetail?prodno=${sku}`, kind: 'support' });
const checkedAt = '2026-11-28';
type EntryInput = Omit<VariantCatalogEntry, 'checkedAt'>;
const entry = (value: EntryInput): VariantCatalogEntry => ({ ...value, checkedAt });

export const catalog: VariantCatalogEntry[] = [
  entry({
    id: 'classic', name: 'UNO Classic', sku: '41940', edition: '41940-0923 · tài liệu ©2008', players: '2–10',
    deck: '108: 76 lá số; 8 Skip; 8 Reverse; 8 Draw Two; 4 Wild; 4 Wild Draw Four.', category: 'core',
    summary: 'Ghép màu, số hoặc ký hiệu; rút một lá; được đánh lá vừa rút. Wild Draw Four có bluff và challenge. Bản cơ bản không cộng dồn phạt.',
    relationship: 'Ấn bản nền được chọn; không gộp với hộp 112 lá có Shuffle/Swap/Customizable.', status: 'verified',
    sources: [rules('UNO Basic · 41940-0923', 'UNO%20Basic%20IS.pdf'), rules('Bổ sung quy tắc hai người', '53641.pdf')],
    adaptation: 'Nút UNO thay lời hô; cửa sổ bắt lỗi theo sự kiện trước hành động của người kế tiếp. Reverse hai người theo tài liệu bổ sung 53641.',
    gaps: 'Ngày phát hành thương mại của đúng SKU chưa đối chiếu; ©2008 là năm trên tài liệu.'
  }),
  entry({
    id: 'flip', name: 'UNO Flip!', sku: 'GDR44', edition: 'GDR44-0970 · tài liệu ©2018', players: '2–10',
    deck: '112 lá hai mặt; mỗi mặt 72 lá số 1–9, 32 lá hành động có màu, 8 Wild.', category: 'variant',
    summary: 'Lật cả tay bài, chồng rút và chồng bỏ. Mặt tối có +5, Skip Everyone và Wild Draw Color; hai loại Wild phạt đều có challenge.',
    relationship: 'Bộ bài và luật riêng, không phải bật tắt vài hiệu ứng Classic.', status: 'verified',
    sources: [rules('UNO Flip · GDR44', 'GDR44-English.pdf'), support('GDR44')],
    adaptation: 'Bản web phải đảo thứ tự cả hai chồng khi lật và công khai mặt sau được phép nhìn. Cặp mặt trước/sau được tạo lại cần gắn nhãn chuyển thể.',
    gaps: 'PDF liệt kê đủ số lượng mỗi mặt nhưng không cho bảng ghép từng cặp mặt. Lá Flip mở đầu và vài tình huống hai người cần công bố cách xử lý.'
  }),
  entry({
    id: 'all-wild', name: 'UNO All Wild!', sku: 'HHL33', edition: 'Phát hành 2021 theo Mattel Support', players: '2–10',
    deck: '112 lá, gồm Wild và 7 loại Wild hành động; PDF không ghi số lượng từng loại.', category: 'variant',
    summary: 'Không cần ghép màu/số. Có Skip Two, rút bài chỉ định và bắt buộc đổi tay. Wild thường 20 điểm; mọi Wild hành động 50 điểm.',
    relationship: 'Bộ độc lập; Wild Draw Four ở đây không dùng challenge của Classic.', status: 'verified',
    sources: [rules('UNO All Wild · HHL33', 'HHL33-Eng.pdf'), support('HHL33')],
    adaptation: 'Công bố phân bố bộ web. Chọn mục tiêu bằng giao diện. Chọn giải quyết Forced Swap trước xét thắng và Skip Two theo hai lượt ghế là cách diễn giải của bản web.',
    gaps: 'Chưa có nguồn Mattel xác nhận multiplicity, Forced Swap là lá cuối và Skip Two trong ván hai người; không gọi bản web là sao chép chính xác bộ vật lý.'
  }),
  entry({
    id: 'no-mercy', name: 'UNO Show ’em No Mercy', sku: 'HWV18', edition: 'HWV18-4B70 · tài liệu ©2023', players: '2–6',
    deck: '168 lá; số 0–9, hành động màu, Wild +6/+10, Reverse +4, Color Roulette.', category: 'variant',
    summary: 'Cộng dồn bằng lá phạt ít nhất bằng lá trước; 25 lá bị loại; 7 đổi tay, 0 chuyền tay; rút đến khi đánh được. Roulette do người chịu phạt chọn màu.',
    relationship: 'Luật riêng có stacking chính thức; không lấy stacking này làm mặc định cho Classic.', status: 'verified',
    sources: [rules('No Mercy · nội dung HWV18 (tên tệp HVW18)', 'HVW18-Eng.pdf'), support('HWV18')],
    adaptation: 'Cần trạng thái loại người và kho bài bị loại; giao diện đổi tay, chọn màu Roulette, chuỗi phạt. Reverse +4 hai người có thể phạt chính người đánh.',
    gaps: 'PDF xác nhận tổng 168 nhưng không kê multiplicity. Cần khóa quy ước hiệu ứng lá cuối trước triển khai.'
  }),
  entry({
    id: 'flex', name: 'UNO Flex', sku: 'HMY99 / HNB00', edition: 'HMY99-4B71 · bản hướng dẫn cập nhật 2024', players: '2–8',
    deck: '112 thành phần gồm 104 lá chơi và 8 Power Cards; số 1–8, Flex và Wild.', category: 'variant',
    summary: 'Power xanh cho phép dùng mặt Flex, dùng xong chuyển đỏ. Tất cả đỏ thì hồi xanh. Màu chính vẫn quyết định lượt tiếp theo; Flex có nhiều tác dụng riêng.',
    relationship: 'Phiên bản riêng; dùng đúng hướng dẫn cập nhật, không trộn với mô tả cũ.', status: 'verified',
    sources: [rules('Flex · cập nhật 2024', 'HNB00-Eng-2024.pdf'), support('HMY99')],
    adaptation: 'Mỗi lá cần hiển thị cả lựa chọn thường/Flex và Power công khai. Regular Wild Draw Four ở ấn bản này coi Wild khác cũng là khớp màu khi challenge.',
    gaps: 'Chưa xác minh phân bố đầy đủ, màu phụ từng lá và vị trí flip icon. Không suy từ tổng 112 thành 112 lá chơi.'
  }),
  entry({
    id: 'party', name: 'UNO Party!', sku: 'HMY49', edition: 'Phát hành 2022 · HMY49-4B70', players: '6–16',
    deck: '224 thành phần, có Direction Tracker và Link Cards phải tách khỏi chồng chơi.', category: 'variant',
    summary: 'Speed Play cho lá số trùng cả màu/số; Point Taken; Wild Pile Up tạo chồng phụ; Drawn Together liên kết hai người.',
    relationship: 'Bộ dành nhóm đông; không giống UNO Teams. Bản JJV58 được kê riêng.', status: 'verified',
    sources: [rules('UNO Party · HMY49', 'HMY49-Eng.pdf'), support('HMY49')],
    adaptation: 'Point Taken cần lựa chọn đồng thời; liên kết rút bài phải tránh đệ quy vô hạn; chồng phụ có vùng trạng thái riêng.',
    gaps: 'Chưa kiểm kê số lượng từng lá. Chưa đặc tả phân xử hai hành động Speed Play đồng thời trên mạng.'
  }),
  entry({
    id: 'party-2025', name: 'UNO Party! · bản 2025', sku: 'JJV58', edition: 'Phát hành 2025 theo Mattel Support', players: '6–14 theo trang sản phẩm',
    deck: 'Chưa kiểm kê đúng ấn bản.', category: 'variant',
    summary: 'Mattel liệt kê bản Party mới cho tối đa 14 người; không tự động áp dụng giới hạn 16 của HMY49.',
    relationship: 'Cùng họ Party, tách phiên bản vì thông số khác.', status: 'unverified', sources: [support('JJV58')],
    adaptation: 'Cần mở đúng hướng dẫn JJV58 trước xây preset.', gaps: 'Đã xác minh sản phẩm; chưa đối chiếu đầy đủ hướng dẫn và số lượng bài.'
  }),
  entry({
    id: 'teams', name: 'UNO Teams', sku: 'HXT58', edition: 'Phát hành 2024 theo Mattel Support', players: '2–4 đội, mỗi đội 2 người',
    deck: '112 lá; có biểu tượng Passing, Wild Team Play và Wild Team Draw Four.', category: 'variant',
    summary: 'Hai đồng đội phải cùng hết bài. Chuyền bài và hỗ trợ nhau theo luật, nhưng không được tiết lộ hay gợi ý bài trên tay.',
    relationship: 'Khác luật chơi đôi truyền thống nơi chỉ một đồng đội hết bài là kết thúc.', status: 'verified',
    sources: [rules('UNO Teams · HXT58', 'HXT58-Eng.pdf'), support('HXT58')],
    adaptation: 'Cần ghế đối diện, trao đổi kín, tái nhập ván khi nhận bài từ đồng đội; không gửi tay bài đồng đội cho client.',
    gaps: 'Cần kiểm kê Passing icon và toàn bộ multiplicity trước phát hành.'
  }),
  entry({
    id: 'attack', name: 'UNO Attack! · Relaunch', sku: 'T8219', edition: 'Phát hành 2010 theo Mattel Support', players: '2–10',
    deck: '112 lá và máy phóng; số 1–9, Hit 2, Discard All, Wild Attack-Attack.', category: 'device',
    summary: 'Khi cần rút, bấm máy; máy có thể không phóng hoặc phóng nhiều lá. Bắt lỗi quên UNO dẫn đến hai lần bấm.',
    relationship: 'Bản máy vật lý; không đồng nhất mọi sản phẩm Attack/Extreme.', status: 'verified',
    sources: [rules('UNO Attack · T8219', 'T8219.pdf'), support('T8219')],
    adaptation: 'Nếu mô phỏng máy cần công bố phân bố xác suất và seed; không khẳng định giống máy thật.',
    gaps: 'Tài liệu không cung cấp thuật toán hay xác suất máy phóng.'
  }),
  entry({
    id: 'attack-gtx66', name: 'UNO Attack · GTX66', sku: 'GTX66', edition: 'Ấn bản GTX66-Eng; chưa xác minh năm thương mại', players: '2–10',
    deck: '112 lá; thêm 3 Wild Customizable và 1 Wild Hit 4; chỉ 4 Reverse.', category: 'device',
    summary: 'Cùng họ Attack nhưng thành phần khác T8219; giữ thành preset riêng khi triển khai.',
    relationship: 'Không trộn phân bố của T8219 với tính năng GTX66.', status: 'verified',
    sources: [rules('UNO Attack · GTX66', 'GTX66-Eng.pdf')],
    adaptation: 'Máy cần mô hình ngẫu nhiên công bố. Customizable cần bộ luật được người chơi chọn trước ván.',
    gaps: 'Chưa có xác suất thiết bị; chưa triển khai luật tự viết.'
  }),
  entry({
    id: 'spin-original', name: 'UNO Spin · bản cũ', sku: 'J3719', edition: 'J3719-0920; chưa đối chiếu năm phát hành', players: '2–10',
    deck: 'Bộ bài và vòng quay; 20 lá số có dấu Spin; tổng cần đối chiếu bản scan.', category: 'device',
    summary: 'Lá có dấu Spin khiến người kế tiếp quay; lượt quay thay lượt đánh. Vòng có các lệnh riêng.',
    relationship: 'Không đồng nhất với bản JGR00 năm 2025.', status: 'verified',
    sources: [rules('UNO Spin · J3719 (đã kiểm tra ảnh PDF)', 'j3719-0920.pdf')],
    adaptation: 'Thay quay tay bằng RNG có seed; cần đo/khai báo trọng số từng ô. Đua hô cần chính sách phân xử.',
    gaps: 'PDF scan; chưa ghi đủ mọi ô vào đặc tả máy đọc. Không suy xác suất từ tên lệnh.'
  }),
  entry({
    id: 'spin-2025', name: 'UNO Spin · bản 2025', sku: 'JGR00', edition: 'JGR00-4B70G1 · phát hành 2025', players: '2–10',
    deck: '112 lá và vòng quay; 24 Spin gồm 20 lá số và 4 Wild.', category: 'device',
    summary: 'Người đánh lá Spin tự quay. Có rút theo màu, bỏ cả màu, đổi tay và mức 2x kéo dài tới lần quay sau.',
    relationship: 'Luật và người quay khác Spin bản cũ.', status: 'verified',
    sources: [rules('UNO Spin · JGR00', 'JGR00_English.pdf'), support('JGR00')],
    adaptation: 'Vòng quay số cần seed và trọng số công bố; chế độ 2x là trạng thái kéo dài.',
    gaps: 'Chưa xác minh xác suất vòng quay và phân bố chi tiết 112 lá.'
  }),
  entry({
    id: 'showdown', name: 'UNO Showdown', sku: 'GKC04', edition: 'GKC04 · tài liệu ©2020', players: '2–10',
    deck: '112 lá; 20 lá có icon Showdown và 4 Wild Showdown; máy đối đầu.', category: 'device',
    summary: 'Hai người phản xạ khi đèn xanh; người thua nhận bài trong máy. Nếu lá cuối có Showdown, phải thắng đối đầu mới kết thúc.',
    relationship: 'GMX56 Supercharged là ấn bản khác cần đối chiếu riêng.', status: 'verified',
    sources: [rules('UNO Showdown · GKC04', 'GKC04-Eng.pdf'), rules('Showdown Supercharged · đối chiếu', 'GMX56-Eng.pdf')],
    adaptation: 'Cần lượt phản xạ với mốc thời gian rõ và xử lý độ trễ; bản bot phải công bố mô hình thời gian phản ứng.',
    gaps: 'Chưa đặc tả phản xạ online công bằng; không coi animation máy là tương đương thiết bị.'
  }),
  entry({
    id: 'dare', name: 'UNO Dare!', sku: 'CDY11', edition: 'Phát hành 2014; hướng dẫn ©2013', players: '2–10',
    deck: '108 lá chơi và 4 bảng Dare List; 8 Dare, 8 Wild Dare.', category: 'device',
    summary: 'Người chịu Dare chọn rút hai lá hoặc làm thử thách; các thử thách theo bảng đã chọn trước ván.',
    relationship: 'Bộ độc lập có hoạt động ngoài đời; không phải luật phạt bất kỳ.', status: 'verified',
    sources: [rules('UNO Dare · CDY11', 'CDY11-Eng.pdf'), support('CDY11')],
    adaptation: 'Cần xác nhận thủ công khi chơi cùng người thật; mini game thay thử thách phải mang nhãn chuyển thể.',
    gaps: 'Chưa chép/kiểm kê nội dung bốn bảng thử thách; không tự sinh rồi gọi là luật gốc.'
  }),
  entry({
    id: 'ultimate', name: 'UNO Ultimate Marvel', sku: 'HHV87', edition: 'HHV87; chưa đối chiếu năm phát hành', players: '2–4',
    deck: '228 lá gồm 4 Character Decks, 4 Character Cards, Danger Deck 32 lá; thêm 4 foil.', category: 'variant',
    summary: 'Mỗi nhân vật có bộ riêng và năng lực; Danger Deck gồm Enemy/Event. Thắng bằng hết tay hoặc còn bộ nhân vật cuối cùng.',
    relationship: 'Một hệ luật riêng; gói nhân vật là mở rộng Ultimate, không cắm trực tiếp vào Classic.', status: 'verified',
    sources: [rules('UNO Ultimate Marvel · HHV87 (đã xem ảnh PDF)', 'HHV87-Eng.pdf')],
    adaptation: 'Cần khu Burn/Discard riêng theo người và hệ ưu tiên năng lực; không dùng ảnh người trong giao diện thương hiệu.',
    gaps: 'Chưa phiên âm toàn bộ từng Character/Enemy/Event và tương tác; chưa đủ dữ liệu để triển khai đầy đủ.'
  }),
  entry({
    id: 'power-grab', name: 'UNO Power Grab', sku: 'Y2316', edition: 'Y2316-0920; chưa xác minh năm thương mại', players: '2–6',
    deck: '112 lá; 4 Power Towers U/N/O/! và khay.', category: 'variant',
    summary: 'Biểu tượng trên lá số cho quyền sở hữu tháp; có Grab-2-Towers và Wild Grab-A-Tower.',
    relationship: 'Tháp là tài nguyên luật riêng, không phải chỉ trang trí.', status: 'verified',
    sources: [rules('UNO Power Grab · Y2316', 'UNO%20Power%20Grab%20Rules.pdf')],
    adaptation: 'Tháp được biểu diễn bằng quyền sở hữu công khai và lựa chọn tháp bằng UI; giữ luật của từng tháp.',
    gaps: 'Cần đối chiếu từng Power icon gắn với số nào để bảo toàn phân bố vật lý.'
  }),
  entry({
    id: 'flip-attack', name: 'UNO Flip Attack', sku: 'HXT54', edition: 'Phát hành 2024 theo Mattel Support', players: 'Chưa kiểm tra trên bản hướng dẫn',
    deck: 'Bài hai mặt và máy phóng; chưa kiểm kê.', category: 'device',
    summary: 'Mattel xác nhận kết hợp hai mặt Mild/Wild với máy phóng có hành vi khác nhau.',
    relationship: 'Sản phẩm chính thức riêng; không tự ghép mã Flip và Attack rồi nhận là đúng luật.', status: 'unverified',
    sources: [support('HXT54'), rules('PDF chính thức, chưa tải đọc được', 'GAMES_HXT54%20UNO%20Flip%20Attack_IS%20DOM.pdf')],
    adaptation: 'Cần mô hình máy hai mức đã công bố và bảng ghép hai mặt.',
    gaps: 'Bộ đọc web từ chối PDF 12.8 MB vì vượt giới hạn; chưa xác minh chi tiết. Không có xác suất máy.'
  }),
  entry({
    id: 'liars-uno', name: 'Liar’s UNO', sku: 'JLH43', edition: 'Phát hành 2025 theo Mattel Support', players: '2–6',
    deck: '112 lá gồm Regular và Liar’s Cards.', category: 'variant',
    summary: 'Liar’s Card đánh úp, công bố màu/giá trị và có thể nói dối. Challenge có cơ chế riêng; không được chặn bluff bằng UI.',
    relationship: 'Khác challenge Wild Draw Four của Classic.', status: 'verified',
    sources: [rules('Liar’s UNO · JLH43 (đã xem ảnh PDF)', 'JLH43%20English.pdf'), support('JLH43')],
    adaptation: 'Cần tách mặt thật với lời khai, cửa sổ challenge và quyền nhìn lá sau tố cáo.',
    gaps: 'Chưa khóa toàn bộ tình huống lá cuối/nhiều người challenge và multiplicity trước triển khai.'
  }),
  entry({
    id: 'pop', name: 'UNO Pop', sku: 'JNJ24', edition: 'JNJ24-4B70 · phát hành 2026', players: '2–6',
    deck: '100 UNO Cards và 12 Pop Cards, hai bộ riêng.', category: 'variant',
    summary: 'Lật Pop khi cần rút; dồn số đến khi Pop+1/+2 nổ. Instant UNO giảm tay về một. Có Flip2, WildFlip4, WildAllFlip, DiscardAll.',
    relationship: 'Bộ riêng; Pop không phải máy phóng vật lý.', status: 'verified',
    sources: [rules('UNO Pop · JNJ24', 'JNJ24_4LB.pdf'), support('JNJ24')],
    adaptation: 'Giữ hai kho bài và giải quyết chuỗi Pop tuần tự; giao diện chọn các lá giữ/bỏ cho Instant UNO.',
    gaps: 'Tài liệu ghi tổng từng bộ nhưng chưa xác minh số lượng từng mặt. Không tự ghép các phép cộng dồn của No Mercy.'
  }),
  entry({
    id: 'golf', name: 'UNO Golf', sku: 'JGM11', edition: 'Phát hành 2025 theo Mattel Support', players: '2–8 theo trang sản phẩm',
    deck: 'Lưới đầu ván 2×3 lá mỗi người; tổng bộ chưa xác minh.', category: 'related',
    summary: 'Bài đặt trong lưới; điểm thấp thắng sau chín vòng; có xóa cột trùng màu/số. Đây là trò lưới, không phải bỏ hết tay Classic.',
    relationship: 'Cần engine lưới riêng mặc dù mang nhãn UNO.', status: 'unverified',
    sources: [support('JGM11'), rules('UNO Golf · truy xuất toàn văn bị timeout', 'JGM11_DOM.pdf')],
    adaptation: 'Giữ trạng thái úp/ngửa từng ô và thông tin người chơi được nhìn.',
    gaps: 'Có đoạn luật từ chỉ mục Mattel nhưng mở đầy đủ PDF bị timeout hai lần; chưa đủ xác minh cả bộ luật.'
  }),
  entry({
    id: 'elite', name: 'UNO Elite · NFL', sku: 'JDM38', edition: 'Core 2024 trên lá trong PDF; chưa gán năm phát hành SKU', players: '2–7',
    deck: '112 UNO Cards + 56 NFL Player Cards + 4 foil; mỗi người có deck8, Lineup3.', category: 'variant',
    summary: 'Elite icon kích hoạt một năng lực cùng màu trong Lineup. Có Quick Play, Draft và Dynasty với quy tắc dựng bộ riêng.',
    relationship: 'Họ game sưu tầm; booster và mùa giải cần danh mục thẻ riêng.', status: 'verified',
    sources: [rules('UNO Elite NFL · JDM38', 'JDM38-Eng.pdf')],
    adaptation: 'Không dùng ảnh người theo brief; có thể dùng ký hiệu năng lực, nhưng cần dữ liệu thẻ chính xác cho từng bộ.',
    gaps: 'Chưa kiểm kê toàn bộ Player Cards/foil và các mùa giải; không lấy một starter đại diện cho mọi Elite.'
  }),
  entry({
    id: 'elite-f1', name: 'UNO Elite · Formula 1 2025', sku: 'JLV42', edition: '2025 Core Edition', players: '2–5',
    deck: '112 UNO Cards, 4 booster×10 Elite Action Cards và 2 foil promo.', category: 'variant',
    summary: 'Elite Action Cards có Lineup và khả năng kích hoạt theo màu; thành phần khác starter NFL JDM38.',
    relationship: 'Nhánh Elite riêng; dữ liệu booster không đồng nhất NFL.', status: 'verified',
    sources: [rules('UNO Elite F1 · JLV42', 'JLV42_DOM.pdf')],
    adaptation: 'Thay ảnh người bằng biểu tượng; giữ định danh năng lực và quyền riêng tư của từng deck.',
    gaps: 'Mới xác minh cấu trúc hướng dẫn; chưa kiểm kê đủ thẻ trong booster.'
  }),
  entry({
    id: 'no-mercy-expansion', name: 'No Mercy · Expansion Pack', sku: 'JJB29', edition: 'Tài liệu ©2024; sản phẩm mở rộng', players: 'Theo bộ No Mercy nền',
    deck: '24 lá và 6 đồng xu, mỗi người một xu dùng một lần.', category: 'expansion',
    summary: 'Thêm 10 Play Again, Wild Discard All, Reverse Draw8, Final Attack, Sudden Death; xu Mercy/NoMercy có hiệu ứng khác nhau.',
    relationship: 'Bắt buộc dùng với Show ’em No Mercy; không chơi độc lập.', status: 'verified',
    sources: [rules('No Mercy Expansion · JJB29', 'JJB29_English.pdf')],
    adaptation: 'Cần ghi lựa chọn mặt xu đầu ván và đã dùng hay chưa; tương tác loại người phải có kiểm thử riêng.',
    gaps: 'Chưa kiểm kê multiplicity từng loại; không bật lên trước khi engine No Mercy nền đạt nghiệm thu.'
  }),
  entry({
    id: 'stack-pack', name: 'UNO Add-On · Stack Pack', sku: 'JCV58', edition: 'Phát hành 2025; hướng dẫn ©2024', players: 'Theo UNO Classic nền',
    deck: '16 lá mở rộng: Stack1, Stack2, WildStack3, WildStackNumber.', category: 'expansion',
    summary: 'Lá Stack có luật đáp trả lá Draw theo màu và đáp trả Stack riêng. Wild Stack Number lấy số từ bộ rút.',
    relationship: 'Ghép với Classic; không đồng nhất stacking No Mercy hay Progressive house rule.', status: 'verified',
    sources: [rules('Stack Pack · JCV58', 'JCV58-Stack.pdf'), support('JCV58')],
    adaptation: 'Cần hàng đợi penalty và pha lật tìm lá số; lá đã lật đặt dưới chồng bỏ.',
    gaps: 'Chưa kiểm kê đủ multiplicity; chưa kiểm thử tương tác với các add-on khác.'
  }),
  entry({
    id: 'reverse-pack', name: 'UNO Add-On · Reverse Pack', sku: 'JCV56', edition: 'Phát hành 2025; hướng dẫn ©2024', players: 'Theo UNO Classic nền',
    deck: '16 lá: ReverseDraw2, ReverseSkip, WildPowerReverse, WildNoU.', category: 'expansion',
    summary: 'Đổi chiều kết hợp phạt hoặc bỏ lượt; Wild No U có thể trả phạt về người đã đánh lá Draw.',
    relationship: 'Gói dành Classic, không chơi độc lập.', status: 'verified',
    sources: [rules('Reverse Pack · JCV56', 'JCV56-Reverse.pdf'), support('JCV56')],
    adaptation: 'Cần cửa sổ phản ứng với penalty và quy tắc đổi chiều nhất quán.',
    gaps: 'Chưa xác minh multiplicity/tương tác nhiều gói và các tình huống hai người.'
  }),
  entry({
    id: 'speed-pack', name: 'UNO Add-On · Speed Pack', sku: 'JCV57', edition: 'Phát hành 2025; hướng dẫn ©2024', players: 'Theo UNO Classic nền',
    deck: '16 lá có Speed Up; Wild Double Speed Up tăng hai mức.', category: 'expansion',
    summary: 'Speed Level tăng số lá phải đánh. Thiếu chuỗi thì rút theo mức rồi reset. Chỉ lá hành động cuối chuỗi gây tác dụng.',
    relationship: 'Khác jump-in; đây là số lá mỗi lượt, không phải đua tốc độ bấm.', status: 'verified',
    sources: [rules('Speed Pack · JCV57', 'JCV57-Speed.pdf'), support('JCV57')],
    adaptation: 'Cần lượt gồm nhiều bước và trạng thái mức tốc độ; không dùng timer để thay luật.',
    gaps: 'Chưa xác minh multiplicity và kết thúc ván giữa chuỗi trong các tổ hợp add-on.'
  }),
  entry({
    id: 'swap-pack', name: 'UNO Add-On · Swap Pack', sku: 'JCV59', edition: 'Phát hành 2025; hướng dẫn ©2024', players: 'Theo UNO Classic nền',
    deck: '16 lá: Swap1, RefreshHand, WildForceTrade, WildPassHands.', category: 'expansion',
    summary: 'Đổi một lá ngẫu nhiên, thay tay, bắt hai người đổi tay hoặc chuyền tất cả tay theo chiều hiện tại.',
    relationship: 'Gói Classic; không tự coi tương đương ForcedSwap của All Wild.', status: 'verified',
    sources: [rules('Swap Pack · JCV59', 'JCV59-Swap.pdf'), support('JCV59')],
    adaptation: 'Chọn mục tiêu, chọn lá cho đi và lấy lá ngẫu nhiên kín; RNG cần seed.',
    gaps: 'Chưa xác minh multiplicity và ưu tiên hiệu ứng lá cuối khi phối hợp gói khác.'
  }),
  entry({
    id: 'new-addon-packs', name: 'Add-On · Frenemies / Comeback / Defense', sku: 'JMM16 / JMM17 / JMM18', edition: 'Đã thấy trong chỉ mục Mattel; chưa chốt năm', players: 'Chưa xác minh',
    deck: 'Chưa kiểm kê.', category: 'expansion',
    summary: 'Ba sản phẩm có mục riêng trong chỉ mục chính thức; chưa suy luật từ tên thương mại.',
    relationship: 'Ba gói độc lập cần tách thành ba hồ sơ hoàn chỉnh khi có hướng dẫn.', status: 'unverified',
    sources: [{ label: 'Chỉ mục Mattel · Add-On Packs', url: 'https://service.mattel.com/us/results.aspx?ContentType=Product&N=4294967270&Ntt=pack&SubContentType=IS&x=1', kind: 'discovery' }],
    adaptation: 'Chưa đặc tả.', gaps: 'Chưa đọc tài liệu của từng SKU; chưa dùng làm preset.'
  }),
  entry({
    id: 'ultimate-addons', name: 'Ultimate · các gói nhân vật', sku: 'HHV91/92/93 · HJX86/87/88 · HPT39/40', edition: 'Nhiều đợt, chưa chốt năm từng SKU', players: 'Theo bộ Ultimate nền',
    deck: 'Các Character Decks và thẻ liên quan; chưa kiểm kê từng gói.', category: 'expansion',
    summary: 'Mattel liệt kê Spider-Man, Doctor Strange, Scarlet Witch, Miles Morales, Ms. Marvel, She-Hulk, Ant-Man và Loki.',
    relationship: 'Gói Ultimate; HPT45 và DC HRF37 cũng cần hồ sơ riêng, không chỉ đổi ảnh.', status: 'unverified',
    sources: [{ label: 'Chỉ mục Mattel · Ultimate', url: 'https://service.mattel.com/us/results.aspx?ContentType=Product&N=4294965484&No=0&Ns=Product+Name%7C0&Ntk=Product&Ntt=ultimate&Ntx=mode%2Bmatchany&Nty=1&SubContentType=IS&e=search&showall=true&x=1', kind: 'discovery' }],
    adaptation: 'Cần bản ghi từng năng lực và rule interactions riêng.', gaps: 'Chưa đọc trọn hướng dẫn các gói; không xem danh sách tên là đã hỗ trợ.'
  }),
  entry({
    id: 'no-mercy-attack', name: 'UNO Show ’em No Mercy Attack', sku: 'JNK69', edition: 'Phát hành 2026 theo Mattel Support', players: '2–6 theo trang sản phẩm',
    deck: 'Máy phóng hai nút và bộ riêng; chưa kiểm kê.', category: 'device',
    summary: 'Sản phẩm mới kết hợp máy phóng với luật No Mercy; nút vàng/đỏ có hành vi khác nhau.',
    relationship: 'Phiên bản riêng; không tự suy từ HWV18 và T8219.', status: 'unverified',
    sources: [support('JNK69')], adaptation: 'Cần công bố mô hình máy và thời gian nhấn/giữ khi chuyển lên web.',
    gaps: 'Chưa đọc toàn văn hướng dẫn, chưa có dữ liệu xác suất hoặc phân bố bộ bài.'
  }),
  entry({
    id: 'triple-play', name: 'UNO Triple Play', sku: 'GXV87', edition: 'GXV87-Eng; chưa đối chiếu năm thương mại', players: '2–6',
    deck: '112 lá; máy có ba chồng bỏ, WildClear và WildGiveAway.', category: 'device',
    summary: 'Chỉ được đánh vào chồng đang sáng; quá tải gây rút bài. Có chế độ thường và có giờ.',
    relationship: 'Stealth HCC23 có khác biệt riêng, không gộp vào GXV87.', status: 'verified',
    sources: [rules('UNO Triple Play · GXV87', 'GXV87-Eng.pdf')],
    adaptation: 'Mô phỏng chọn chồng sáng, ngưỡng quá tải và timer cần hợp đồng rõ; ba discard là cấu trúc engine mới.',
    gaps: 'Chưa có thuật toán máy chính thức; cần gắn nhãn chuyển thể nếu dùng RNG tự thiết kế.'
  }),
  entry({
    id: 'remix', name: 'UNO Remix', sku: 'HBF06', edition: 'Phát hành 2021 theo Mattel Support', players: '3–6 theo hướng dẫn',
    deck: 'Game Cards và Remix Cards phải để riêng; thêm vào bộ qua từng vòng.', category: 'variant',
    summary: 'Tên người và dấu đánh được ghi vào bài, tạo bộ tiến hóa qua nhiều vòng. Không xáo Remix Cards trước khi lấy theo thứ tự.',
    relationship: 'Campaign có bộ bài thay đổi; khác tùy chỉnh độc lập từng ván.', status: 'verified',
    sources: [rules('UNO Remix · HBF06', 'HBF06-4L.pdf'), support('HBF06')],
    adaptation: 'Thao tác viết/xé lá thành dữ liệu campaign bền vững; không xóa tệp thực. Dùng giới hạn 3–6 từ PDF.',
    gaps: 'Trang marketing ghi 2–10 nhưng PDF ghi 3–6; ưu tiên PDF. Chưa kiểm kê tổng và toàn bộ luồng campaign.'
  }),
  entry({
    id: 'tippo', name: 'UNO Tippo', sku: 'R2827', edition: 'R2827-0920; chưa xác minh năm', players: '2–10',
    deck: '112 lá; cân 8 mảnh, đĩa; có Stop và Tilt.', category: 'device',
    summary: 'Hai bên cân chứa bài; tránh làm cân nghiêng trong khi sử dụng Stop/Tilt.',
    relationship: 'Cơ học cân bằng vật lý, khác ba chồng của Triple Play.', status: 'verified',
    sources: [rules('UNO Tippo · R2827', 'r2827.pdf')],
    adaptation: 'Cần mô hình khối lượng/độ nghiêng công bố; mô phỏng chỉ là chuyển thể khi chưa đo thiết bị.',
    gaps: 'Chưa có dữ liệu vật lý xác định ngưỡng nghiêng chính xác.'
  }),
  entry({
    id: 'roboto', name: 'UNO Roboto', sku: 'T8220', edition: 'T8220-0920; chưa xác minh năm thương mại', players: '2–6',
    deck: '112 lá, gồm 4 House Rule Cards; thiết bị robot ghi âm.', category: 'device',
    summary: 'Robot gọi tên/lệnh để thay đổi ván; có luật nhà được ghi trước.',
    relationship: 'Cần thiết bị và lệnh riêng; khác bot chơi UNO thông thường.', status: 'verified',
    sources: [rules('UNO Roboto · T8220', 'T8220-0920.pdf')],
    adaptation: 'Có thể thay giọng bằng thông báo chữ, nhưng lịch và xác suất lệnh máy cần công bố.',
    gaps: 'Chưa có dữ liệu firmware/phân bố lệnh và toàn bộ quy trình ghi luật.'
  }),
  entry({
    id: 'express', name: 'UNO Express', sku: 'GDR45', edition: 'GDR45-3A70 · tài liệu ngày 27/02/2019', players: '2–4',
    deck: '56: mỗi màu 0–9 một bản, Draw1/Reverse/Skip một bản; 2 Wild, 2 WildDraw2.', category: 'variant',
    summary: 'Chia 5 lá; bộ rút gọn; mục tiêu 250 điểm. Wild Draw Two có challenge với phạt 2 hoặc 4.',
    relationship: 'Bộ rút gọn có luật riêng; không phải Classic chỉ giảm số lá chia.', status: 'verified',
    sources: [{label: 'UNO Express · GDR45 · 3LA', url: 'https://service.mattel.com/instruction-sheets/files/GDR45%20UNO%20Express%20%5BEnglish%28US%29-French%28Canada%29-Spanish%20%28LAAM%29%5D%5B3LA%5D.PDF.pdf', kind: 'rules'}],
    adaptation: 'Giữ bộ 56 và chia5; lựa chọn màu/challenge có thể dùng cùng giao diện Classic.',
    gaps: 'Không tự áp dụng tài liệu này cho SKU JDF56 mới nếu chưa so sánh.'
  }),
  entry({
    id: 'minecraft', name: 'UNO Minecraft', sku: 'FPD61', edition: 'FPD61-0970 · tài liệu ©2017', players: '2–10',
    deck: '112: Classic108 + 4 Creeper.', category: 'themed-rule',
    summary: 'Creeper khi rút gây rút thêm ba lá; Creeper gặp trong ba lá thêm không kích hoạt tiếp. Khi đánh, Creeper dùng như Wild.',
    relationship: 'Bản theo chủ đề có thêm luật thật, không chỉ đổi hình.', status: 'verified',
    sources: [rules('UNO Minecraft · FPD61', 'FPD61-Eng.pdf')],
    adaptation: 'Cần hook khi rút bài và cờ nguồn rút để tránh dây chuyền sai; hình biểu tượng boardgame tự thiết kế.',
    gaps: 'Cần chốt hành vi Creeper trong rút phạt và chia bài trước khi triển khai.'
  }),
  entry({
    id: 'mario-kart', name: 'UNO Mario Kart', sku: 'GWM70', edition: 'GWM70-0970 · tài liệu ©2020', players: '2–10',
    deck: '112 lá; 8 Wild Item Box; mỗi lá có Item icon.', category: 'themed-rule',
    summary: 'Item Box lật một lá để kích hoạt Item của nó, bỏ qua tác dụng hành động thông thường của lá lật.',
    relationship: 'Bản chủ đề có luật bổ sung; phải kiểm kê mapping Item trên từng lá.', status: 'verified',
    sources: [rules('UNO Mario Kart · GWM70', 'GWM70-Eng.pdf')],
    adaptation: 'Thêm pha lật Item và chọn mục tiêu. Không lấy ngẫu nhiên Item độc lập nếu muốn giữ phân bố vật lý.',
    gaps: 'Chưa xác minh mapping đầy đủ Item icon; bảng điểm PDF bỏ dòng Skip cần nguồn bổ sung.'
  }),
  entry({
    id: 'left-hand', name: 'UNO Left Hand', sku: 'GKD73', edition: 'Phát hành 2020 theo Mattel Support', players: '2–10',
    deck: '112: Classic108 + 1 WildShuffleHands + 3 WildCustomizable.', category: 'themed-art',
    summary: 'Đổi vị trí chỉ số để thuận tay trái. Về cơ chế, đây là họ Classic112 có thêm Shuffle/Customizable, không đồng nhất Classic108.',
    relationship: 'Khác biệt chủ đề chính là hình thức; vẫn phải ghi đúng cấu hình 112 lá của hộp.', status: 'verified',
    sources: [rules('UNO Left Hand · GKD73', 'GKD73-Eng.pdf'), support('GKD73')],
    adaptation: 'Có thể đổi hướng xếp tay bài trong cài đặt; Shuffle/Customizable vẫn cần engine nếu dùng đủ hộp.',
    gaps: 'Không coi chỉnh hướng xếp bài là đã triển khai mọi luật của SKU112.'
  }),
  entry({
    id: 'dos', name: 'DOS', sku: 'FRM36', edition: 'FRM36-0970-G1 · phát hành 2018', players: '2–4',
    deck: '108 theo hướng dẫn: 24 lá mỗi màu, 12 Wild DOS.', category: 'related',
    summary: 'Ghép số hoặc tổng hai lá với Center Row; khớp màu có thưởng; gọi DOS khi còn hai; mục tiêu200.',
    relationship: 'Trò liên quan cần engine riêng; không đưa vào menu như một preset UNO thường.', status: 'verified',
    sources: [rules('DOS · FRM36', 'FRM36-DOS.pdf'), support('FRM36')],
    adaptation: 'Cần chọn một hoặc hai lá, nhiều mục tiêu Center Row và phần thưởng cuối lượt.',
    gaps: 'Trang marketing ghi112 nhưng PDF108; ưu tiên PDF của ấn bản. Second Edition HNN01 chưa rà soát.'
  }),
  entry({
    id: 'stacko', name: 'UNO Stacko', sku: '43535', edition: 'Phát hành 2002 theo Mattel Support', players: 'Chưa đối chiếu giới hạn trên bản scan',
    deck: '45 khối, không phải bộ bài.', category: 'related',
    summary: 'Rút khối cùng màu/số rồi xếp lên đỉnh; làm đổ tháp là thua.',
    relationship: 'Trò khéo tay liên quan UNO; cần engine vật lý riêng.', status: 'verified',
    sources: [rules('UNO Stacko · 43535', '43535-0720.pdf'), support('43535')],
    adaptation: 'Không giả lập như chơi lá. Nếu mô phỏng vật lý phải nêu điều chỉnh điều khiển và cân bằng.',
    gaps: 'Chưa có thông số ma sát, kích thước/khối lượng và quy trình thao tác đầy đủ.'
  }),
  entry({
    id: 'house-rules', name: 'Luật nhà · Progressive / 7–0 / Jump-in', sku: 'Không phải SKU bộ riêng', edition: 'Được nêu trong phụ lục Basic41940', players: 'Theo preset nền và giới hạn tổ hợp',
    deck: 'Dùng bộ nền; không tự thêm lá.', category: 'house',
    summary: 'Progressive cộng dồn cùng loại; 7 đổi tay/0 chuyền; Jump-in cho lá trùng. Đây là tùy chọn, không phải luật Classic mặc định.',
    relationship: 'Phụ lục gọi rõ House Rules; không đồng nhất luật tương tự của No Mercy/Party/Stack Pack.', status: 'verified',
    sources: [rules('Basic · phần House Rules', 'UNO%20Basic%20IS.pdf')],
    adaptation: 'Mỗi tổ hợp cần quy tắc ưu tiên rõ. Chỉ cho chọn tính năng đã có engine và kiểm thử tương tác.',
    gaps: 'Chưa mở tất cả tổ hợp; rút đến đánh được của cộng đồng không tự nhập vào Classic.'
  }),
  entry({
    id: 'community', name: 'Luật cộng đồng và fan-made', sku: 'Không có SKU Mattel được xác minh', edition: 'Tùy tác giả và phiên bản', players: 'Theo đặc tả riêng',
    deck: 'Không suy ra từ tên UNO.', category: 'fan',
    summary: 'Một biến thể do cộng đồng đặt tên không mặc nhiên là sản phẩm Mattel; cần tác giả, tài liệu và phiên bản cụ thể.',
    relationship: 'Danh mục theo dõi riêng, không tính vào số biến thể chính thức.', status: 'unverified', sources: [],
    adaptation: 'Chỉ triển khai khi có đặc tả cụ thể và công bố rõ nguồn.', gaps: 'Chưa có bộ fan-made cụ thể được chọn; không tự bịa luật cho nhãn chung.'
  })
];

export const VARIANT_CATALOG = catalog;
export const catalogCheckedAt = checkedAt;
export const catalogCategoryLabels: Record<CatalogCategory, string> = {
  core: 'Nền tảng', variant: 'Bộ luật riêng', device: 'Thiết bị / hoạt động', expansion: 'Gói mở rộng',
  'themed-rule': 'Chủ đề có luật riêng', 'themed-art': 'Hình thức / cách trình bày', related: 'Trò liên quan', house: 'Luật nhà', fan: 'Cộng đồng'
};
