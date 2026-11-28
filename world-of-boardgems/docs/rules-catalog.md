# Danh mục luật — world of boardgems

**Ngày kiểm tra nguồn: 28/11/2026.** Đây là danh mục khởi đầu có thể tiếp tục mở rộng, không phải toàn bộ lịch sử UNO.

Thông tin từng hồ sơ được lưu trong [`src/data/catalog.ts`](../src/data/catalog.ts), gồm tên, mã sản phẩm, phiên bản/năm có căn cứ, số người, thành phần, cơ chế, quan hệ với bộ khác, nguồn chính thức, ngày kiểm tra, điều chỉnh web và phần còn thiếu. Giao diện danh mục của game dùng chính dữ liệu này.

## Cách đọc trạng thái

**Đã đối chiếu luật (`verified`)** nghĩa là nội dung hướng dẫn chính thức của đúng sản phẩm đã được truy xuất và đối chiếu cho phần tóm tắt. Nhãn này không có nghĩa đã kiểm kê mọi lá, giải quyết mọi trường hợp hay đã viết xong game. Các thiếu sót vẫn nằm ở mục `gaps`.

**Còn thiếu tài liệu (`unverified`)** dùng khi chỉ mới tìm thấy sản phẩm, toàn văn bị lỗi đọc, hoặc chưa đủ tài liệu để khóa luật. Tên trong danh mục không tạo một nút chơi giả.

**Đã chơi được / bản chuyển thể web** được xác định bởi registry engine và kiểm thử của bản dựng, độc lập với tình trạng nghiên cứu. Phiên bản cần thay đổi phân bố hoặc cách xử lý phải hiện nhãn chuyển thể trước khi người dùng bắt đầu.

Năm in bản quyền tài liệu không được tự gọi là năm phát hành. Trường `edition` nói rõ đó là năm trên tài liệu hay thông tin `Released` của Mattel Support. Ô `Discontinued` trống trên trang hỗ trợ không chứng minh sản phẩm còn bán hoặc đã ngừng bán; chưa gán nhãn ngừng bán khi không có bằng chứng.

## Phạm vi đã rà soát

Danh mục bao gồm toàn bộ họ sản phẩm được nêu trong yêu cầu: Classic, Flip!, All Wild, Flex, Show ’em No Mercy, Party!, Teams, Attack, Spin, Showdown, Dare, Ultimate, Power Grab, Flip Attack, Liar’s UNO, Pop, Golf, Elite; cùng những gói mở rộng tìm thấy và một số nhánh cũ như Triple Play, Tippo, Roboto, Remix, Express.

Các nhóm quan trọng được tách riêng:

| Nhóm | Cách xử lý |
| --- | --- |
| Bộ độc lập có cơ chế riêng | Một preset có đặc tả và bộ bài riêng. |
| Cùng tên nhưng ấn bản khác | Giữ SKU riêng, không tự kế thừa thông số. |
| Gói mở rộng | Ghi rõ bộ nền bắt buộc; không gọi là game độc lập. |
| Bản chủ đề có luật | Minecraft và Mario Kart là ví dụ; phải triển khai luật bổ sung. |
| Bản đổi hình thức | Vẫn đối chiếu thành phần hộp, vì Classic108 và Classic112 khác nhau. |
| Luật nhà | Không bật mặc định trong Classic; cần kiểm thử tổ hợp. |
| Luật cộng đồng/fan-made | Không tự gọi chính thức; cần tác giả và phiên bản cụ thể. |
| Thiết bị/hoạt động | Công bố thay đổi thao tác và mô hình xác suất. |
| Trò liên quan | DOS, Stacko và Golf cần mô hình trạng thái khác, không chỉ đổi skin UNO. |

Các mục nhóm (chẳng hạn ba Add-On mới hoặc các gói nhân vật Ultimate) chưa phải hồ sơ hoàn chỉnh của từng SKU. Chúng là danh sách tiếp tục nghiên cứu, không được cộng thành số biến thể đã hoàn thành.

## Những quyết định nguồn ảnh hưởng trực tiếp đến code

### Classic: khóa theo một tài liệu, khai báo phần bổ sung

Bản nền chọn [UNO Basic 41940-0923](https://service.mattel.com/instruction_sheets/UNO%20Basic%20IS.pdf). Quy tắc hai người được đối chiếu thêm với [hướng dẫn Mattel 53641](https://service.mattel.com/instruction_sheets/53641.pdf), vì tài liệu Basic được chọn không viết riêng phần này. Việc bổ sung được ghi rõ, tránh khẳng định sai rằng mọi chi tiết đều xuất hiện trong một tờ hướng dẫn.

Phụ lục House Rules cùng tài liệu được giữ tách khỏi preset nền. Không dùng nhãn “chính thức” cho mọi tổ hợp do ứng dụng tự ghép. Các lựa chọn nhiều vòng phải dùng điểm và ngưỡng của từng preset.

### All Wild: có luật, còn thiếu kiểm kê và một số cách diễn giải

[HHL33](https://service.mattel.com/instruction_sheets/HHL33-Eng.pdf) xác nhận các tác dụng bài và tổng bộ, nhưng không cho số lượng từng loại. Không lấy một danh sách không rõ nguồn để nhận là phân bố Mattel.

Nếu ứng dụng cung cấp bản web ngay, phải công bố phân bố thực tế trong mã nguồn và nêu hai quy ước: giải quyết đổi tay trước xét tay rỗng; Skip Two trong ván hai người bỏ qua hai lượt ghế kế tiếp. Đây là lựa chọn chuyển thể khi tài liệu chưa giải thích riêng tình huống, cần kiểm thử rõ ràng. Không giấu các lựa chọn này dưới nhãn mô phỏng hoàn toàn chính xác bộ vật lý.

### Flip!: phân bố mỗi mặt không phải bảng ghép hai mặt

[GDR44](https://service.mattel.com/instruction_sheets/GDR44-English.pdf) cho đủ phân bố riêng từng mặt, nhưng không cho ánh xạ từng lá trước/sau. Bản web ghép lại phải ghi đây là phần thay đổi. Ngoài trạng thái mặt đang chơi, cấu trúc dữ liệu phải giữ định danh một lá vật lý xuyên suốt hai mặt; không tạo hai bộ độc lập bị mất liên kết.

Các bản trích xuất từ chỉ mục tìm kiếm của một PDF nhiều ngôn ngữ có chỗ khác với văn bản PDF mở trực tiếp (lá Flip mở đầu, điểm số và số lượng). Không dùng bản trích xuất mâu thuẫn để sửa luật. Hiện cách xử lý Flip mở đầu vẫn được công bố là diễn giải chuyển thể, chờ xác minh trực quan nguồn bổ sung.

### Những nhầm lẫn ấn bản cần tránh

| Trường hợp | Kết luận thiết kế |
| --- | --- |
| [Flex cập nhật 2024](https://service.mattel.com/instruction_sheets/HNB00-Eng-2024.pdf) | Tổng thành phần có Power Cards; không đưa tất cả vào bộ chia. Challenge cần đúng wording của ấn bản. |
| [Party HMY49](https://service.mattel.com/instruction_sheets/HMY49-Eng.pdf) và [JJV58](https://m.service.mattel.com/us/Technical/productDetail?prodno=JJV58) | Không dùng cùng giới hạn số người khi chưa đối chiếu bản mới. |
| [Spin cũ](https://service.mattel.com/instruction_sheets/j3719-0920.pdf) và [Spin2025](https://service.mattel.com/instruction_sheets/JGR00_English.pdf) | Người quay và các lệnh khác nhau; cần hai định nghĩa. |
| [No Mercy](https://service.mattel.com/instruction_sheets/HVW18-Eng.pdf) và [Stack Pack](https://service.mattel.com/instruction_sheets/JCV58-Stack.pdf) | Không dùng chung một hàm “stacking=true” nếu chưa tham số hóa điều kiện đáp trả. |
| [Remix](https://service.mattel.com/instruction_sheets/HBF06-4L.pdf) | Khi số người marketing khác PDF, dùng hướng dẫn đã chọn và ghi xung đột. |
| [DOS](https://service.mattel.com/instruction_sheets/FRM36-DOS.pdf) | Không lấy tổng bài marketing thay cho danh sách trong hướng dẫn. |

## Kế hoạch chuyển các cơ chế vật lý lên web

Các quyết định dưới đây là yêu cầu thiết kế cho những mode chưa triển khai, không phải mô tả tính năng đã hoạt động.

**Máy phóng, robot và bộ chọn chồng:** tách đầu ra thiết bị thành sự kiện engine. Nếu thiếu thuật toán nhà sản xuất, cung cấp mô hình xác suất có phiên bản và seed, hiển thị nhãn chuyển thể. Không suy một lần bấm thành “rút hai lá” chung cho mọi máy.

**Vòng quay:** lưu outcome logic trước animation. Kích thước vùng vẽ không tự chứng minh xác suất; trọng số cần nguồn hoặc khai báo là lựa chọn thiết kế.

**Phản xạ Showdown:** cần sự kiện bắt đầu, thời điểm sẵn sàng, phản ứng sớm và kết quả riêng. Với online, chốt cách bù độ trễ trước khi tuyên bố chơi phản xạ công bằng.

**Dare:** có thể giữ lựa chọn rút phạt hoặc xác nhận thử thách thủ công giữa người thật. Thử thách đổi thành mini game là bộ chuyển thể có nội dung khác; bot không được giả vờ đã thực hiện hoạt động ngoài đời.

**Liar’s UNO:** lời khai và mặt thật là hai dữ liệu khác nhau. Client không được thấy mặt thật trước khi luật cho phép; log công khai không ghi bí mật.

**Teams:** gửi bài của từng ghế theo quyền, kể cả giữa đồng đội. UI trao đổi phải hoạt động kín; tên đội không cho phép đọc trộm tay nhau.

**Ultimate/Elite:** cần schema thẻ có phiên bản, luật kích hoạt, mục tiêu, hàng đợi năng lực và tài nguyên riêng theo người. Gói mới không tự hoạt động chỉ bằng việc thêm tên vào menu.

## Cổng nghiệm thu cho một mode mới

1. Khóa SKU, đúng tài liệu, phần thay đổi trên web và các thiếu sót chưa xác minh.
2. Khai báo bộ bài đầy đủ, số ghế, chia/mở đầu, thứ tự hiệu ứng và điểm.
3. Cung cấp mọi quyết định người chơi trong UI: màu, mục tiêu, challenge hoặc lựa chọn đặc trưng.
4. Kiểm thử tay rỗng sau hiệu ứng, bảo toàn bài, hết chồng rút, hai người và thông tin được phép nhìn.
5. Mô phỏng có seed; lưu/khôi phục; chạy từ tạo ván tới kết quả rồi chơi lại.
6. Chỉ sau các bước đó mới gắn trạng thái chơi được trong registry triển khai.

## Nguồn tra cứu tiếp

- [Mattel Consumer Support — UNO](https://service.mattel.com/us/results.aspx?N=0&Ntt=Uno&showall=true)
- [Mattel — bộ sưu tập UNO](https://shop.mattel.com/collections/uno) — dùng phát hiện sản phẩm, không thay tài liệu luật.
- [Mattel — tìm hướng dẫn theo mã sản phẩm](https://service.mattel.com/us/Instruction_Sheets.aspx)

Danh mục hiện tại chưa bao phủ mọi bản địa phương, bản theo chủ đề, lần tái bản, gói Elite theo mùa, bản phát hành giới hạn hay sản phẩm đã ngừng bán. Trạng thái này được giữ trung thực để công việc tiếp theo bắt đầu từ phần còn thiếu, không từ một lời hứa “đã có tất cả”.
