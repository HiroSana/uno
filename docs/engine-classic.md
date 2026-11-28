# Engine Classic và luật nhà 7–0

## Nguồn và ấn bản

- Luật chính: [Mattel UNO Basic, 41940-0923](https://service.mattel.com/instruction_sheets/UNO%20Basic%20IS.pdf), bản tiếng Anh; copyright 2008, kiểm tra ngày 2026-11-28.
- Bổ sung quy định hai người và giải thích chính xác thời điểm bắt lỗi: [Mattel 53641](https://service.mattel.com/instruction_sheets/53641.pdf), bản tiếng Anh, kiểm tra ngày 2026-11-28. Chỉ dùng phần hai người và UNO để làm rõ các điểm không được viết chi tiết trong 41940; không nhập những hình phạt khác của 53641 vào preset Classic.
- Tùy chỉnh 7–0 dựa vào phần House Rules của chính 41940. Quy ước xử lý lá cuối khi đổi tay được công bố riêng dưới đây vì tài liệu này không phân xử rõ xung đột đó.

## Các quyết định luật đã triển khai

Classic dùng đúng 108 lá: mỗi màu có một lá 0, hai lá của mỗi số 1–9, hai Skip, hai Reverse và hai Draw Two; thêm bốn Wild và bốn Wild Draw Four. Bộ bài không chứa lá trống, đổi tay hoặc Shuffle Hands của những bản phát hành khác.

Engine mô phỏng rút lá chọn người chia bài theo số cao nhất; lá hành động tính 0. Khi hòa, các ghế hòa rút lại bằng bộ sinh số có seed. Sau đó xáo toàn bộ và chia 7 lá, lần lượt từ bên trái người chia. Mọi lần xáo đều được ghi trong trạng thái RNG, không phụ thuộc animation, `Math.random()` hay đồng hồ.

Lá mở đầu được xử lý theo 41940: Wild Draw Four được trả lại rồi xáo/rút lại; Wild chờ người bên trái chọn màu; Reverse làm người chia đi trước và đảo chiều; Skip bỏ qua người bên trái; Draw Two bắt người đó rút 2 và bỏ lượt. Các số 0/7 mở đầu trong chế độ tùy chỉnh không gây chuyển tay vì chưa có người đánh lá đó.

Trong lượt thường, người chơi được rút tự nguyện dù đang có lá đánh được. Nếu lá mới khớp, họ có quyền đánh đúng lá đó hoặc giữ lại. Sau khi rút, không thể quay sang đánh một lá cũ. Nếu lá mới không khớp, lượt chuyển ngay. Classic không cộng dồn hình phạt, không jump-in và không rút liên tục đến khi khớp.

Wild Draw Four có thể được gửi hợp lệ đến engine ngay cả khi người đánh giữ màu đang áp dụng. Engine lưu bằng chứng riêng từ lúc đánh nhưng không công khai lá hay kết luận trước khi có thách thức. Chỉ người nhận hình phạt có quyền thách thức. Nếu đánh sai, người đánh rút 4 và người thách thức giữ lượt; nếu đánh đúng, người thách thức rút 6 rồi bỏ lượt. Lá số hoặc ký hiệu cùng loại nhưng khác màu, và một Wild khác, không làm +4 sai theo 41940. Màu đã chọn tiếp tục áp dụng sau cả hai kết quả.

Khi thách thức, chỉ đúng người thách thức nhận ảnh chụp tay bài còn lại trước hình phạt. Những người khác chỉ thấy kết quả và số lá. Ảnh chụp hết hiệu lực khi người nhận thực hiện hành động lượt tiếp theo; nó không được đưa vào nhật ký công khai. Engine không gửi seed, thứ tự chồng rút, tay bài đối thủ hoặc cờ `guilty` trong `PlayerView`.

UNO có thể được hô cùng thao tác đánh hoặc tự cứu sau đó nếu chưa bị bắt lỗi. Cửa sổ bắt lỗi là trạng thái rõ ràng trong engine: nó mở sau khi đánh còn một lá và đóng khi người chơi tiếp theo thực hiện hành động lượt hợp lệ. Một thao tác bị từ chối không làm đóng cửa sổ. Bắt lỗi làm người quên rút 2, không lấy mất lượt của người đang chơi. Đối với hiệu ứng rút bài tự động, giao diện giữ cửa sổ từ sau hiệu ứng đến hành động chủ động kế tiếp; đây là cách biểu diễn lượt trên web để animation không quyết định cơ hội phản ứng.

Hai người: Reverse và Skip trả lượt lại cho người vừa đánh. Sau Draw Two hoặc một Wild Draw Four đã xử lý, lượt cũng trở về người đã đánh. Với nhiều người, Reverse đảo chiều rồi chuyển sang ghế kế theo chiều mới.

Lá cuối vẫn giải quyết hình phạt trước khi ghi nhận thắng và tính điểm. Wild Draw Four cuối tạo một quyết định nhận/thách thức thật, không chấm điểm sớm. Điểm của số là giá trị số; Skip/Reverse/Draw Two là 20; Wild/Wild Draw Four là 50. Điểm các vòng được cộng trong trạng thái; lớp session quyết định chơi một vòng hoặc tiếp tục đến mục tiêu 500.

Khi hết chồng rút, giữ lá trên cùng của chồng bỏ, xáo phần còn lại làm chồng rút. Không tạo hay nhân đôi lá. Nếu hoàn toàn không còn bài để rút, engine rút tối đa số lá thực sự tồn tại. Chỉ đánh dấu bế tắc khi không ai có lá đánh được và tất cả đã thử rút mà không còn bài; không gán người thắng bằng giới hạn số lượt. Các mô phỏng kiểm thử có giới hạn để phát hiện lỗi, không thay đổi luật của ứng dụng.

## Tùy chỉnh 7–0: quy ước chuyển thể được công bố

Chọn mục tiêu cho lá 7 là bắt buộc. Lá 0 chuyền toàn bộ tay bài theo chiều hiện tại. Giao diện không kết hợp tùy chọn này với các biến thể chính thức khác.

Quy ước của bản web: **giải quyết đổi/chuyền tay bài trước khi xét tay rỗng**. Nếu lá 7 hoặc 0 cuối của một người đưa tay rỗng sang đối thủ, người nhận tay rỗng thắng vòng. Đây là quy ước bổ sung cho luật nhà, không được ghi là phán quyết chính thức của Mattel. Những người nhận tay mới một lá cần hô UNO; engine hỗ trợ nhiều cửa sổ UNO đồng thời và chấm dứt chúng khi hành động lượt tiếp theo bắt đầu.

## Hợp đồng phần mềm

- `src/game/types.ts`: kiểu trạng thái, hành động, dữ liệu công khai và `EngineAdapter`.
- `src/game/core.ts`: RNG có seed, xáo/rút, tái chế chồng bỏ, tính điểm, projection an toàn và kiểm tra định dạng lưu.
- `src/game/classic.ts`: Classic, luật nhà 7–0 và factory tái sử dụng cho Express.
- `src/game/bot.ts`: bot chỉ nhận `PlayerView`. Dễ chọn ngẫu nhiên có seed từ dữ liệu nhìn thấy; Thường ưu tiên màu đông và lá phạt; Khó cân nhắc số bài ghế kế, hướng đi, giữ Wild, rủi ro bluff, đổi tay và bằng chứng công khai. Khác biệt không phụ thuộc thời gian đợi.

Một `GameAction` được chấp nhận làm tăng `revision`. Hành động sai trả lại chính đối tượng trạng thái gốc cùng thông báo lỗi tiếng Việt. Bot có thể trả `null` khi không có hành động của mình; lớp session phải kiểm tra trường hợp này.

`serializeGame` chỉ dành cho kho trạng thái có thẩm quyền. `deserializeGame` kiểm tra kiểu dữ liệu, số ghế, màu, giai đoạn, quyết định đang chờ, thống kê, mã lá trùng, số lượng và phân bố bộ bài. Tệp lưu cục bộ không phải bằng chứng chống gian lận; server multiplayer phải giữ trạng thái riêng và không nhận toàn bộ trạng thái do client gửi.

## Kiểm thử có thể chạy lại

```sh
node --experimental-strip-types --test tests/classic.test.ts
```

Suite kiểm tra các tình huống luật trọng yếu, phép chiếu dữ liệu riêng, dữ liệu lưu bị hỏng, khác biệt độ khó và phát lại chính xác. 240 ván có seed bao phủ 2, 3, 4, 6 và 10 ghế; 500 seed riêng rà soát lá mở đầu. Kiểm tra bảo toàn 108 mã lá duy nhất sau mọi hành động. Kết quả của lần chạy được báo riêng trong bàn giao, không coi nội dung tài liệu này là bằng chứng một lần chạy đã thành công.
