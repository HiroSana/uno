# world of boardgems

Một bàn chơi UNO bằng tiếng Việt, với **7 chế độ có engine**, chơi với bot hoặc cùng người thật trong phòng trực tuyến. Trò chơi xử lý lượt, lựa chọn màu và mục tiêu, UNO, challenge, điểm số, lưu ván và kết quả từ trạng thái thực của bộ bài.

**Trạng thái ngày 28/11/2026:** kiểm tra TypeScript, **109 kiểm thử** và build Worker đều thành công. Site đã được hệ thống xác nhận triển khai thành công tại **[world of boardgems](https://world-of-boardgems-uno.gpt-plus-4455.chatgpt.site/)**, giữ quyền truy cập riêng tư. Phiên trình duyệt QA chưa đăng nhập ChatGPT nên chưa kiểm chứng thao tác phòng qua D1 trên địa chỉ phát hành; online đã được chơi hoàn chỉnh qua backend SQLite ở preview. Xem [biên bản kiểm chứng](docs/verification.md) để biết phạm vi bằng chứng.

## Chơi gì ngay bây giờ?

Chọn chế độ, số người và độ khó để chơi với bot. Các mức Dễ, Thường, Khó dùng chiến lược khác nhau dựa trên thông tin mà bot được phép thấy. Có thể chơi một ván hoặc tích điểm đến đích của preset; ván với bot tự lưu trên thiết bị. Một seed tùy chọn giúp tái lập cách chia để kiểm tra hoặc chơi lại.

Phòng bạn bè dành cho người thật: chủ phòng chọn chế độ, chia sẻ mã gồm 6 ký tự, mọi người bấm sẵn sàng rồi chủ phòng bắt đầu. Không có bot được thêm ngầm vào phòng. Sau khi kết thúc, chủ phòng mở ván mới, mọi người xác nhận sẵn sàng lại.

Giao diện có ký hiệu phân biệt màu, tùy chọn tương phản cao, giảm chuyển động, âm thanh bật/tắt, hướng dẫn theo chế độ, nhật ký công khai và bảng điểm. Với Flex, người chơi chọn đánh thường hoặc dùng Power; với Flip, giao diện phân biệt mặt sáng/tối và thông tin mặt ngược được phép nhìn.

### Các chế độ đã đăng ký

| Chế độ | Số người | Bộ bài/thành phần | Mức độ đối chiếu |
|---|---:|---|---|
| **Classic** | 2–10 | 108 lá; chia 7 | Theo UNO Basic 41940-0923, có bổ sung hai người từ 53641. |
| **Express** | 2–4 | 56 lá; chia 5 | Theo bảng tiếng Anh GDR45-3A70; +1 và Wild +2. |
| **All Wild** | 2–10 | 112 lá; chia 7 | Chuyển thể web: tỉ lệ từng loại lá và một số tình huống chưa được tài liệu phân xử được công bố riêng. |
| **Flip** | 2–10 | 112 lá hai mặt; chia 7 | Số lượng từng mặt đã đối chiếu; cách ghép hai mặt từng lá và một số quy ước xử lý là chuyển thể web. |
| **No Mercy** | 2–6 | 168 lá; chia 7 | Chuyển thể web: cơ chế đã đối chiếu, phân bố bộ bài và thứ tự xét thắng trong các trường hợp chưa rõ được khai báo. |
| **Flex** | 2–8 | 104 lá chơi + 8 thẻ Power; chia 7 | Chuyển thể web: Power tách khỏi chồng rút; phân bố lá, màu phụ, biểu tượng và quy ước challenge được công bố. |
| **Tùy chỉnh 7–0** (`custom`) | 2–10 | 108 lá Classic; chia 7 | Luật nhà: 7 đổi tay, 0 chuyền tay. Bản web xử lý chuyển tay trước khi xét thắng. |

**“Đã đối chiếu” gắn với ấn bản được chọn.** Điều đó không có nghĩa mọi lần tái bản của sản phẩm đều có cùng bộ bài hoặc wording. Classic không tự bật cộng dồn +2/+4, jump-in hay rút đến khi đánh được. Các cơ chế của No Mercy, Flex và All Wild đi qua adapter riêng.

Nguồn chính và quyết định triển khai nằm trong [luật Classic/7–0](docs/engine-classic.md) và [các biến thể đã triển khai](docs/variant-implementation.md). Các tài liệu này liên kết trực tiếp hướng dẫn Mattel, ghi rõ mã ấn bản và những điểm chuyển thể. Nhãn chuyển thể cũng xuất hiện trong giao diện trước khi chơi.

### Danh mục nghiên cứu có 42 hồ sơ

Danh mục có **42 hồ sơ**, gồm sản phẩm, ấn bản, nhóm gói mở rộng và các mục cần nghiên cứu tiếp. Đây không phải 42 chế độ chơi được, cũng không phải toàn bộ lịch sử UNO. Trạng thái `verified` trong dữ liệu nghĩa là nội dung tóm tắt đã được đối chiếu tài liệu; các thiếu sót vẫn nằm ở trường `gaps`. Khả năng chơi được lấy từ registry engine, không lấy từ nhãn nghiên cứu.

Attack, Spin, Party, Teams, Showdown, Dare, Ultimate, Elite và các hồ sơ khác chưa có adapter tương ứng vẫn là nội dung tra cứu. Xem [danh mục và nguồn](docs/rules-catalog.md), [dữ liệu catalogue](src/data/catalog.ts) và [registry triển khai](src/game/index.ts).

## Chạy dự án

Môi trường đã sử dụng: **Node.js 24**, npm, React 19, TypeScript và Vite. Adapter preview dùng `node:sqlite` có sẵn trong Node 24. Từ thư mục dự án:

```sh
npm ci
npm run dev -- --port 5173 --strictPort
```

Mở địa chỉ do Vite in ra, thường là `http://localhost:5173`. Dev server phục vụ cả giao diện lẫn `/api/rooms` qua middleware trong `vite.config.ts`. SQLite cục bộ được lưu ở `.sites-runtime/rooms.sqlite`; migration chạy khi middleware khởi động, trước lúc nhận request. Dữ liệu phòng còn lại sau khi khởi động lại dev server.

| Lệnh | Mục đích |
|---|---|
| `npm run dev` | Giao diện phát triển và API phòng với SQLite cục bộ. |
| `npm run check` | Kiểm tra kiểu TypeScript, không sinh mã. |
| `npm test` | Chạy toàn bộ kiểm thử engine, audit, phòng và room client bằng Node test runner. |
| `npm run build` | Build Vite, sau đó nhúng asset cùng API vào Cloudflare Worker. |
| `npm run preview` | Xem asset giao diện đã build bằng Vite preview. **Lệnh này không khởi động API SQLite hoặc Worker.** Dùng `npm run dev` để kiểm tra phòng đầy đủ ở máy phát triển. |

Có thể chạy một nhóm kiểm thử để xác định lỗi:

```sh
node --experimental-strip-types --test tests/classic.test.ts
node --experimental-strip-types --test tests/variants.test.ts tests/nomercy.test.ts tests/flex.test.ts
node --experimental-strip-types --test tests/rooms.test.ts tests/client.test.ts
```

Các lệnh build chỉ tạo artifact. Chúng không tự xuất bản Site.

## Kiến trúc và quyền quyết định trạng thái

| Thành phần | Trách nhiệm |
|---|---|
| `src/game/types.ts`, `core.ts` | Giao thức hành động/trạng thái, RNG có seed, xáo/rút, kiểm tra bảo toàn và khôi phục. |
| `src/game/index.ts` và các adapter | `create`, `act`, `view` cho từng chế độ; luật và hiệu ứng được xử lý trước kết quả. |
| `src/game/bot.ts` | Chọn hành động từ `PlayerView`, không đọc tay đối thủ hoặc chồng rút. |
| `src/game/session.ts` | Phiên với bot: authority cục bộ, tự lưu và cộng điểm qua các vòng. |
| `src/server/` | API phòng, xác thực ghế, trạng thái có thẩm quyền, CAS, biên nhận chống xử lý lặp, D1/SQLite. |
| `src/ui/room-client.ts` | Token riêng của tab, polling, giữ lại yêu cầu khi lỗi mạng và chống phản hồi cũ làm lùi bàn. |
| `src/App.tsx`, `src/ui/` | Bàn chơi, phòng chờ, lựa chọn hành động, kết quả, cài đặt và catalogue. |
| `src/data/` | Preset chơi được và hồ sơ nghiên cứu có nguồn. |
| `drizzle/`, `scripts/build-worker.mjs` | Migration schema và đóng gói Worker cho Sites. |

Phiên với bot giữ full state trong trình duyệt để tự lưu. Đây là chế độ cục bộ. Trong phòng trực tuyến, full state chỉ ở máy chủ; client gửi ý định, máy chủ suy ra ghế từ token rồi gọi cùng engine để kiểm tra. Không có endpoint tải một ván lưu của trình duyệt lên làm trạng thái thật của phòng.

### Thông tin riêng và kết nối lại

Snapshot mạng chỉ có `PlayerView` của người gọi và danh sách thành viên công khai. Tay đang hoạt động của người khác, thứ tự chồng rút, seed/RNG và bằng chứng challenge chưa được phép xem không nằm trong snapshot. Flip vẫn công khai các mặt ngược theo luật của adapter. Khi challenge cho phép xem bài, chỉ người thách thức nhận phần lộ bài đó.

Mỗi ghế nhận token ngẫu nhiên 256 bit lúc tạo/tham gia; server chỉ lưu SHA-256 của token. Mã phòng dùng để tìm ghế trống, không thay thế token. `sessionStorage` giữ token và thao tác đang chờ theo tab để hai tab có thể là hai người khác nhau. Tải lại cùng tab khi còn dữ liệu phiên sẽ trở lại đúng ghế; chưa có khôi phục ghế bằng tên hiển thị, tài khoản hay thiết bị khác.

Mỗi mutation có `actionId`; thử lại sau lỗi mạng dùng nguyên mã và nội dung cũ. Game action còn có `expectedRevision`. D1 ghi trạng thái phòng và biên nhận trong một giao dịch, với điều kiện phiên bản khớp; thao tác cạnh tranh phải tải lại và xác thực lại. Revision không trở về 0 khi rematch, nên yêu cầu trễ của ván trước không thể áp dụng sang ván mới. Client bỏ qua snapshot cũ và không tự thay revision để phát lại một nước đi đã lỗi thời.

Phòng online chơi theo từng ván. Rematch giữ ghế, về trạng thái chưa sẵn sàng và bắt đầu điểm mới từ 0. Chế độ tích điểm nhiều vòng hiện thuộc phiên với bot. Hợp đồng endpoint, mã lỗi và cách tích hợp có trong [tài liệu multiplayer](docs/multiplayer.md).

## Build, lưu trữ và quyền truy cập Site

Manifest `.openai/hosting.json` giữ nguyên danh tính Site đã đăng ký và khai báo `d1: "DB"`, `r2: null`. Worker đọc `env.DB`; thiếu binding sẽ trả lỗi 503, không âm thầm chuyển sang kho nhớ tạm. Migration `drizzle/0000_rooms.sql` và journal SQLite được viết thủ công, chỉ chứa schema. Không tạo hoặc sửa bảng trong request.

`npm run build` tạo `dist/server/index.js` có default `fetch` handler, nhúng các asset Vite và sao chép manifest/migration vào `dist/.openai/`. SQLite preview và D1 triển khai là hai kho riêng; dữ liệu ván cục bộ không được chuyển thành dữ liệu phòng trên Site. Thực hiện đóng gói, đồng bộ nguồn và triển khai bằng quy trình Sites; không sửa migration đã áp dụng.

**Site giữ chế độ truy cập riêng tư.** Để chơi với bạn bè, mỗi người cần có quyền truy cập Site theo cấu hình chia sẻ mà chủ sở hữu cho phép. Khi Site chỉ cho chủ sở hữu truy cập, gửi URL hoặc mã phòng không cấp thêm quyền cho người khác. Việc hai tab của chủ sở hữu chơi thành công chứng minh luồng multiplayer, không chứng minh người ngoài đã được cấp quyền truy cập.

## Bằng chứng và phần còn lại

Các kiểm thử đã có bằng chứng **750 vòng bot có seed tự kết thúc**: 240 Classic/Custom và 510 vòng của năm biến thể còn lại. Đây là số vòng mô phỏng trong kiểm thử, không phải số test case. Kiểm tra bảo toàn bài, hành động trái luật, challenge, bài cuối, khôi phục/phát lại và giới hạn thông tin đi cùng các vòng đó.

Browser QA đã hoàn thành một ván Express ở hai tab độc lập, thấy kết quả thắng thật, tải lại khôi phục đúng ghế/kết quả và mở ván mới sau khi cả hai sẵn sàng. Một nước Flex Wild +4 đã được chọn mục tiêu, xử lý Power và khôi phục đúng tay bài sau reload. Trang chủ và bàn chơi đã được xem trên desktop và iframe rộng 390 px; Flip đã được xem ở khung 390 × 844 px với phần xem hai mặt bài. Chưa có bằng chứng mỗi chế độ đều được chơi đến hết bằng trình duyệt, kiểm tra trên thiết bị di động thật hay kiểm toán tiếp cận đầy đủ.

Phòng chưa có spectator riêng, chat, chuyển chủ phòng, bỏ ghế hay tự xóa phòng theo thời gian. Mất token không có quy trình lấy lại ghế. Các biến thể trong catalogue còn thiếu engine vẫn chưa chơi được. [Biên bản kiểm chứng](docs/verification.md) ghi rõ trạng thái nghiệm thu, kết quả lần chạy tổng cuối và giới hạn kiểm chứng trên bản phát hành riêng tư.
