# Biên bản kiểm chứng — world of boardgems

**Ngày ghi nhận: 28/11/2026.** Tài liệu này tổng hợp bằng chứng đã được quan sát hoặc chạy trong quá trình thực hiện, phân biệt kiểm thử cục bộ, preview và phát hành thật.

## Trạng thái bàn giao

| Hạng mục | Bằng chứng hiện có | Trạng thái cuối |
|---|---|---|
| Kiểm thử toàn dự án | `npm test`: **109 test vượt qua, 0 lỗi, 0 bỏ qua**; thời gian được ghi nhận **15.5129 giây**. Bao gồm 4 test room client về phản hồi trễ và thử lại yêu cầu. | **Lần chạy tổng cuối đã thành công.** |
| TypeScript | `npm run check` kết thúc với exit code 0. | **Đã thành công trên lần kiểm chứng cuối.** |
| Worker | `npm run build` exit code 0; Vite xử lý 48 module, báo JS 405.65 kB và CSS 88.98 kB; Worker nhúng 4 asset. Artifact đã được import để kiểm tra HTML, mode, lỗi thiếu DB, manifest và migration. | **Build cuối đã thành công.** |
| Trình duyệt preview | Có bằng chứng desktop, iframe 390 px và luồng Express hai tab hoàn chỉnh bên dưới. | Đã thực hiện trong phạm vi được mô tả. |
| Site đã triển khai | Sites trả `succeeded` và URL thật. Trình duyệt mở đúng cổng đăng nhập của Site riêng tư. | **Đã triển khai. Chưa kiểm chứng hành động phòng D1 qua browser production vì phiên QA chưa đăng nhập.** |

Địa chỉ phát hành: **[https://world-of-boardgems-uno.gpt-plus-4455.chatgpt.site/](https://world-of-boardgems-uno.gpt-plus-4455.chatgpt.site/)**. Lần phát hành đầu được xác nhận `succeeded` lúc **14:47 ngày 28/11/2026 (Asia/Saigon)**, deployment `appgdep_6b0a86e9b7a88191b0b0399a7c5dc64d`. Bản cập nhật tài liệu sau đó giữ nguyên mã ứng dụng và quyền riêng tư. Việc trình duyệt QA cần đăng nhập không được coi là bằng chứng API D1 đã hoạt động; không thay đổi quyền truy cập để vượt qua bước này.

## Phạm vi sản phẩm được kiểm chứng

Registry hiện có 7 mode: `classic`, `express`, `all-wild`, `flip`, `no-mercy`, `flex`, `custom`. Classic và Express dùng bộ bài/luật theo ấn bản đã chọn; All Wild, Flip, No Mercy và Flex hiển thị nhãn chuyển thể web cùng phần còn chưa xác minh. Custom là luật nhà 7–0 và công bố thứ tự đổi tay trước khi xét thắng. Nguồn và các quyết định cụ thể ở [Classic](engine-classic.md) và [biến thể](variant-implementation.md).

Catalogue chứa **42 hồ sơ nghiên cứu**, gồm cả các nhóm ấn bản/gói và mục chưa xác minh. Đây không phải 42 mode chạy được và không phải tuyên bố đầy đủ lịch sử UNO. Nguồn, SKU, ngày tra cứu và khoảng trống được ghi trong [catalogue](rules-catalog.md) và [dữ liệu](../src/data/catalog.ts).

## Kiểm thử engine tự động

| Nhóm | Số vòng bot có seed đã có bằng chứng tự kết thúc |
|---|---:|
| Classic và Custom 7–0 | 240 |
| All Wild | 90 |
| Flip | 90 |
| Express | 90 |
| No Mercy | 120 |
| Flex | 120 |
| **Tổng** | **750** |

750 là số vòng mô phỏng, không phải tổng test case. Các vòng dùng hành động qua engine và kết thúc theo luật; không ép thắng khi đạt giới hạn lượt. Các suite còn có tình huống riêng để kiểm tra mở đầu, lượt hai người, rút tự nguyện, chỉ đánh lá vừa rút, challenge đúng/sai, UNO, đổi tay, lá cuối, tính điểm, hết chồng rút và trạng thái bế tắc.

Các biến thể có kiểm tra đặc thù: đảo cả hai chồng và giữ liên kết lá vật lý ở Flip; nhiều cửa sổ UNO sau Forced Swap; cộng dồn và loại người ở No Mercy; Power, màu phụ, lựa chọn Flex và challenge theo chính sách công bố. Flex bảo toàn 104 lá chơi; 8 thẻ Power được biểu diễn riêng, không được rút như lá bài.

Các kiểm tra khôi phục từ chối trạng thái hỏng, lá trùng/mất hoặc bộ bài sai cấu hình; replay có seed tái lập trạng thái. Audit bổ sung kiểm tra bot, phản ứng UNO ngoài lượt, metadata Power, pending không hợp lệ và việc chỉ rút số lá thực sự còn tồn tại. Bot nhận `PlayerView`; việc sử dụng nhiều mức khó được kiểm tra bằng sự khác nhau trong quyết định, không chỉ thời gian chờ.

Tệp kiểm thử: [classic.test.ts](../tests/classic.test.ts), [variants.test.ts](../tests/variants.test.ts), [nomercy.test.ts](../tests/nomercy.test.ts), [flex.test.ts](../tests/flex.test.ts), [audit.test.ts](../tests/audit.test.ts).

## API phòng, persistence và cạnh tranh

Bộ kiểm thử phòng đã vượt qua 8 integration test trong lần chạy riêng được ghi nhận. Phạm vi gồm:

- Hai token độc lập nhận hai ghế; thiếu/sai token bị từ chối. Token thô không nằm trong bản ghi server hoặc snapshot công khai.
- Phòng cần ít nhất 2 người thật, tất cả sẵn sàng và chủ phòng bắt đầu; giới hạn ghế đúng mode, không cho người mới chen vào ván đang chơi.
- Server suy ra actor từ token; hành động giả ghế, sai lượt hoặc trái luật không đổi trạng thái.
- Snapshot không có tay đối thủ, seed/RNG, thứ tự chồng rút hay cờ vi phạm trong pending. Bằng chứng challenge chỉ về đúng người được phép xem.
- Cùng `actionId` và nội dung chỉ áp dụng một lần; dùng lại mã với nội dung khác bị từ chối. Revision trễ không được chạy và không được tự nâng lên để thử lại.
- Một vòng được hoàn thành qua các client độc lập, sau đó rematch/reconnect giữ ghế; revision tăng qua ván mới.
- Đóng rồi mở lại tệp SQLite giữ trạng thái, quyền ghế và receipt chống xử lý lặp.
- Ép hai mutation đến cùng điểm CAS để kiểm tra cập nhật cạnh tranh. Case race được lặp riêng 12 lần và vượt qua. D1 test double dùng SQLite thực thi SQL/batch của adapter, bao gồm điều kiện tạo receipt.

Các test room client kiểm tra yêu cầu mutation đang bay chỉ được gửi một lần qua các poll đồng thời, phản hồi GET cũ không làm lùi snapshot, phản hồi cũ không xóa pending mới, lỗi mạng/5xx giữ nguyên nội dung và `actionId`, còn lỗi stale xác định giải phóng thao tác chờ. Cả 4 case đã nằm trong lần chạy tổng cuối 109 test vượt qua.

Tệp kiểm thử: [rooms.test.ts](../tests/rooms.test.ts), [client.test.ts](../tests/client.test.ts). Kiểm thử adapter và test double không tự chứng minh API D1 production hoạt động. Deployment đã thành công; thao tác tạo/join/chơi qua D1 trên URL riêng tư chưa được kiểm chứng bằng trình duyệt do cần phiên đăng nhập của chủ sở hữu.

## Bằng chứng trình duyệt đã quan sát

### Express: hai tab, kết thúc thật, khôi phục và ván tiếp theo

Đã dùng hai tab riêng với credential theo tab để chơi Express trong phòng kiểm thử **68DS49**. Đây là mã của lần QA, không phải lời mời vào một phòng đang được duy trì.

1. Hai tab tham gia hai ghế, xác nhận sẵn sàng và bắt đầu ván.
2. Ván diễn ra qua các lượt thật cho đến kết quả: khách **Cáo Test** thắng, nhận **14 điểm**, màn hình ghi nhận **48 lượt**.
3. Tải lại tab khách khôi phục đúng ghế và cùng kết quả đã lưu.
4. Chủ phòng mở rematch; cả hai xác nhận sẵn sàng rồi bắt đầu được ván mới.

Bằng chứng này xác nhận luồng phòng chờ → chơi → kết quả → reload → rematch trong bản preview. Nó không được mở rộng thành tuyên bố cả bảy chế độ đã được chơi trọn bằng trình duyệt, hay hai thiết bị qua mạng Internet đã được thử trên deployment thật.

### Flex: chọn kiểu đánh, phạt mục tiêu và lưu đúng Power

Đã kiểm tra một ván Flex hai người. Modal lựa chọn thường/Flex hiển thị thông tin bluff. Người chơi chọn **Flex Wild +4**, màu xanh dương và mục tiêu **Mèo Mun**. Nước đi được áp dụng: tay người chơi từ 7 còn 6 lá, Power từ xanh sang đỏ; tay Mèo Mun từ 7 lên 11 lá và vẫn giữ lượt tiếp theo, phù hợp tác dụng Flex được công bố.

Sau lượt bot, tải lại trang rồi chọn tiếp tục ván Flex. Mô tả `aria-label` của toàn bộ tay bài khớp trạng thái trước reload, lá công khai trên chồng bỏ khớp và Power đỏ được giữ. Đây là bằng chứng cho nhánh lựa chọn Flex và khôi phục trạng thái, không phải bằng chứng đã chơi Flex đến kết thúc bằng browser.

### Giao diện và kích thước

Trang chủ và bàn chơi đã được quan sát trên desktop và trong iframe rộng **390 px**. Riêng Flip được xem ở khung **390 × 844 px**: phần xem hai mặt lá bài của mình hiển thị rõ theo hai cột, bàn chơi và các mặt ngược công khai của bài đối thủ đã được quan sát.

Đây là kiểm tra bố cục thực bằng trình duyệt ở kích thước đã nêu. Chưa coi đó là kiểm tra thiết bị điện thoại thật, mọi trình duyệt, mọi độ phóng đại hoặc kiểm toán WCAG toàn diện. Các lựa chọn màu, mục tiêu, challenge và Flex có trong UI; mức bao phủ tình huống luật đến chủ yếu từ kiểm thử engine, không từ việc bấm hết mọi nhánh bằng browser.

## Ma trận nghiệm thu

| Tiêu chí | Trạng thái | Bằng chứng hoặc giới hạn |
|---|---|---|
| Bảy mode có engine và UI chơi | Hoàn thành phạm vi mã nguồn | Registry và preset hiện có; kiểm thử engine theo mode. |
| Classic/Express theo ấn bản được chọn | Đã đối chiếu | Tài liệu Mattel, bộ bài, tình huống riêng và mô phỏng. Không gộp mọi ấn bản thành một luật. |
| All Wild/Flip/No Mercy/Flex đúng nhãn chuyển thể | Hoàn thành | Các phân bố/ghép mặt/quy ước chưa xác minh được công bố. Không khẳng định tương đương đầy đủ bộ vật lý. |
| Catalogue 42 hồ sơ có nguồn | Hoàn thành phạm vi tra cứu | Phân biệt nghiên cứu, thiếu nguồn và mode chơi được; lịch sử chưa đầy đủ. |
| Bot, lưu/khôi phục, replay | Có bằng chứng tự động | Các mức khó khác quyết định; bảo toàn bài; 750 vòng có seed tự kết thúc. |
| Phòng có server authority và chống xử lý lặp | Có bằng chứng tự động | D1/SQLite adapter, token, CAS, receipt, revision, test API và client. |
| Phòng hai tab kết thúc, reload, rematch | Đã quan sát | Express, hai credential độc lập; kết quả QA bên trên. |
| Flex chọn mục tiêu và giữ Power sau reload | Đã quan sát | Flex Wild +4 phạt đúng người, không bỏ lượt; khôi phục tay, lá công khai và Power. |
| Bố cục desktop và 390 px | Đã quan sát phạm vi này | Trang chủ/game; Flip 390 × 844 px có xem hai mặt. Chưa suy ra tương thích mọi thiết bị. |
| Lần check/test/build tổng cuối | Hoàn thành | TypeScript exit 0, 109 test pass/0 fail/0 skip, build Worker exit 0. |
| Deployment và URL thật | Đã phát hành | Sites trả `succeeded`; browser mở cổng đăng nhập của đúng Site riêng tư. |
| Chơi qua D1 trên bản phát hành | Chưa kiểm chứng qua browser | Phiên QA chưa đăng nhập ChatGPT. Không dùng thành công SQLite preview để tuyên bố nhánh này đã được thử. |
| Bạn bè có thể truy cập Site riêng tư | Phụ thuộc quyền chia sẻ | Mỗi người cần quyền Site; mã phòng không vượt qua cổng truy cập. Hai tab QA của chủ sở hữu không cấp quyền cho người ngoài. |
| Các biến thể catalogue khác | Chưa triển khai | Chưa có engine cho Attack, Spin, Party, Teams, Showdown, Dare, Ultimate, Elite và các hồ sơ tương ứng khác. |
| Spectator riêng, chat, bỏ ghế/chuyển chủ, khôi phục khi mất token | Chưa có | Người mất kết nối giữ ghế; không có bot tiếp quản hoặc quy trình lấy lại ghế bằng tên. |

## Cách tái kiểm tra trước phát hành

Chạy trên đúng revision sẽ đóng gói:

```sh
npm run check
npm test
npm run build
```

Ghi lại kết quả thật, số test pass/fail và phạm vi thay đổi kể từ browser QA. Dùng `npm run dev` cho kiểm tra UI cùng API SQLite; `npm run preview` hiện chỉ phục vụ asset tĩnh và không có API phòng. Khi kiểm tra hai người, dùng credential độc lập theo tab và theo dõi cùng mã phòng/phiên bản.

Khi tiếp tục kiểm tra trên bản phát hành, dùng phiên được chủ sở hữu cho phép đăng nhập, tạo hai ghế độc lập và kiểm tra hành động thực qua D1. Không dùng thành công SQLite cục bộ thay thế bằng chứng đó. Giữ nguyên trạng thái truy cập riêng tư trừ khi chủ sở hữu cho phép thay đổi. Những lần mở rộng engine tiếp theo cần cập nhật biên bản này với kết quả thật của revision mới.
