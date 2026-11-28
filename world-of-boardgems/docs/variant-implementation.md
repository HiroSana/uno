# Các biến thể đã triển khai

Ngày kiểm tra nguồn: **28/11/2026**. Tên xuất hiện trong danh mục không có nghĩa là đã chơi được. Các adapter ở `src/game/` chỉ được đăng ký sau khi kiểm thử.

## UNO All Wild — HHL33 — bản chuyển thể web

Nguồn cơ chế: [Mattel, HHL33-Eng.pdf](https://service.mattel.com/instruction_sheets/HHL33-Eng.pdf), tài liệu ©2021. Mọi lá đều hợp lệ, không cần chọn màu; +4 không có challenge. Reverse, Skip, Skip Two, Draw Two, Draw Four, Targeted Draw Two và Forced Swap đều hoạt động. Targeted Draw Two giữ lượt của người bị chọn. Rút tự nguyện chỉ cho phép đánh lá vừa rút hoặc giữ lại. Đổi tay mở các cửa sổ UNO độc lập nếu cả hai người còn một lá. Wild thường tính 20; lá hành động tính 50.

**Không tuyên bố bộ bài này khớp ấn bản vật lý:** tài liệu chỉ xác nhận tổng 112, không cung cấp số lượng từng loại. Bộ web công khai dùng 56 Wild thường và 8 lá cho mỗi loại hành động. Hai điểm tài liệu chưa giải thích được xử lý minh bạch: đánh Forced Swap ở lá cuối vẫn đổi tay rồi xét tay rỗng; Skip Two trong ván hai người bỏ qua hai lượt ghế liên tiếp, kể cả lượt trở lại của người đánh. Reverse hai người kế thừa bổ sung Classic: người đánh đi tiếp.

## UNO Flip! — GDR44-0970 — bản chuyển thể web

Nguồn: [Mattel, GDR44-English.pdf](https://service.mattel.com/instruction_sheets/GDR44-English.pdf), ©2018. Số lượng của **từng mặt** trong bộ 112 lá đã khớp tài liệu. Một lần Flip đảo thứ tự cả hai chồng, thay mặt hoạt động của toàn bộ tay và dùng mặt mới của lá trước đó nằm đáy chồng bỏ. Wild +2 và Wild Draw Color cho phép bluff/challenge; người thách thức mới được xem bằng chứng tay. Tính điểm theo mặt kết thúc. Mặt không hoạt động của đối thủ và mặt ngược lá đầu chồng rút công khai; không lộ thứ tự chồng rút hay mặt dưới lá bỏ.

**Phần chuyển thể:** tài liệu không cung cấp cách ghép hai mặt từng lá, nên ghép được tạo có seed và lưu cùng trạng thái. Không khẳng định giống bản in thật. Flip mở đầu chuyển sang tối, người bên trái nhà cái bắt đầu. Nếu lật lộ Wild, người lật chọn màu; không kích hoạt tác dụng mặt vừa lộ. Reverse hai người kế thừa [quy tắc Classic bổ sung](https://service.mattel.com/instruction_sheets/53641.pdf). Những chính sách này hiển thị trong phần luật trước khi chơi.

## UNO Express — GDR45-3A70 — bộ luật đã xác minh

Nguồn: [Mattel, bản tiếng Anh GDR45-3A70](https://service.mattel.com/instruction-sheets/files/GDR45%20UNO%20Express%20%5BEnglish%28US%29-French%28Canada%29-Spanish%20%28LAAM%29%5D%5B3LA%5D.PDF.pdf), ©2019. Dùng bảng tiếng Anh; bản dịch tiếng Pháp cùng tệp có số liệu mâu thuẫn và không được dùng để suy ra luật.

Bộ 56 lá: mỗi màu có một lá mỗi số 0–9, một +1, một Reverse, một Skip; thêm hai Wild và hai Wild +2. Chia năm lá, 2–4 người, trận tính điểm đến 250. Wild +2 áp dụng challenge với mức phạt 2/4. Hành động màu tính 20, Wild tính 50. Quy tắc rút một lá, UNO, mở đầu, challenge, tái chế chồng bỏ dùng cùng reducer có cấu hình với Classic; không sao chép reducer riêng. Lá hành động cuối được xử lý trước tính điểm. Reverse hai người dùng bổ sung Classic nêu trên.

## Giao thức và giới hạn thông tin

Mỗi chế độ thực hiện `EngineAdapter.create / act / view`. Mọi hành động hợp lệ tăng `revision`; hành động sai trả lại nguyên trạng thái kèm thông báo tiếng Việt. Bot chỉ nhận `PlayerView`, bao gồm tay của chính nó và dữ liệu công khai. `seed`, trạng thái bộ sinh số ngẫu nhiên, toàn bộ chồng rút và cờ vi phạm challenge không nằm trong view. Bằng chứng challenge chỉ xuất hiện cho người thách thức. Các cửa sổ UNO dùng sự kiện bắt đầu lượt, không phụ thuộc tốc độ animation hay đồng hồ trình duyệt.

`serializeGame` lưu trạng thái chuẩn để khôi phục; không dùng dữ liệu tải từ client làm thẩm quyền của multiplayer. Shuffle và cách ghép Flip đều tái lập được. Hết bài không tạo thêm lá, không ép một người thắng để thoát mô phỏng; khi thật sự không còn hành động hợp lệ, engine biểu diễn vòng dừng.

## UNO Show ’em No Mercy — HWV18 — bản chuyển thể web

Nguồn cơ chế: [Mattel, HVW18-Eng.pdf](https://service.mattel.com/instruction_sheets/HVW18-Eng.pdf), mã in bên trong **HWV18-4B70_4LB**, ©2023. Hỗ trợ 2–6 ghế. Đã có cộng dồn lá phạt bằng hoặc lớn hơn lá trước, rút đến khi đánh được, loại khi đạt 25 lá, đổi tay bằng 7, chuyển tay bằng 0, Discard All, Skip Everyone, Wild Reverse +4, +6, +10 và Roulette. Bài người bị loại được để riêng đến khi xáo. Ở hai người, Wild Reverse +4 nhắm chính người đánh. Roulette để người nhận phạt chọn màu và công khai từng lá rút. Thắng bằng hết bài hoặc sống sót; điểm có thưởng 250 mỗi người bị loại, trận đến 1000.

**Cấu hình chưa xác minh là bản in:** 168 lá web = 80 số (hai bộ 0–9 mỗi màu), 72 hành động màu (ba lá mỗi loại trong sáu loại, mỗi màu), 16 Wild (bốn mỗi loại). Luật cuối vòng chọn xử lý toàn bộ hiệu ứng trước: 0/7 đổi tay xong mới xét tay rỗng; chuỗi phạt nhớ người hết bài đầu tiên và chỉ xác nhận sau giải quyết. Rút bắt buộc từng lá dừng ngay khi chạm 25; phạt cố định là một thao tác rút rồi xét loại. Đây là chính sách web được công bố, không phải lời khẳng định FAQ của Mattel.

## UNO Flex — HMY99-4B71 — bản chuyển thể web

Nguồn: [Mattel, HNB00-Eng-2024.pdf](https://service.mattel.com/instruction_sheets/HNB00-Eng-2024.pdf), mã in **HMY99-4B71_IS**, ©2023. Hỗ trợ 2–8 ghế. Có lựa chọn mặt thường/Flex, Power xanh/đỏ, nạp lại khi toàn bộ đỏ, số có biểu tượng đảo Power và Wild All Flip. Màu phụ giúp đánh một lá số nhưng màu chính quyết định lượt sau. Các tác dụng Flex gồm phạt cả bàn, chọn mục tiêu, bỏ tất cả lượt và đảo chiều rồi bỏ lượt. Wild +4 mặt thường có challenge và tính Wild khác là trùng màu; mặt Flex chọn người rút bốn, không bỏ lượt và không challenge. Mục tiêu trận là 500 điểm.

**Cấu hình web công khai:** 104 lá chơi cộng 8 Power; Power được biểu diễn bằng trạng thái từng ghế và `8 − số ghế` thẻ không dùng, không trộn vào chồng rút. Bộ chơi gồm 64 số (hai bộ 1–8 mỗi màu), 24 hành động màu, 16 Wild. Một bản số có biểu tượng xoay tại 1/4/7; bản còn lại có màu phụ theo vòng đỏ/vàng/xanh lá/xanh dương, dịch `1 + (số − 1) mod 3` bước. Tỉ lệ và vị trí biểu tượng chưa được xác minh. Chính sách web cho challenge còn xét màu phụ khi Power xanh; xử lý Power theo thứ tự tiêu hao, biểu tượng, Wild All Flip, rồi nạp khi tất cả đỏ.

## Kiểm thử đã chạy

Các lệnh đã chạy: `node --experimental-strip-types --test tests/variants.test.ts tests/nomercy.test.ts`, `node --experimental-strip-types --test tests/flex.test.ts`; ba tình huống bổ sung được chạy bằng bộ lọc tên kiểm thử.

Ngày 28/11/2026: 70 kiểm thử vượt qua trong các lần chạy trên và các ca bổ sung, gồm 510 vòng bot có seed tự kết thúc (90 mỗi All Wild / Flip / Express, 120 No Mercy, 120 Flex). Mỗi sự kiện kiểm tra số lá và tính duy nhất, đồng thời có kiểm tra khôi phục, replay, quyền thấy bài, challenge đúng/sai, rút đến màu, swap, UNO, lá cuối, điểm số, đảo cả hai chồng khi Flip, cộng dồn, loại người và Power. Có kiểm tra hành động sai định dạng trả lỗi mà không làm hỏng trạng thái. Bộ kiểm thử kiểm toán độc lập của engine được lưu riêng. Kiểm thử giao diện do Site owner thực hiện riêng; tài liệu này không khẳng định browser QA khi chưa có kết quả.
