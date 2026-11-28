# Phòng trực tuyến: hợp đồng và triển khai

Phòng trực tuyến dùng một máy chủ có quyền quyết định trạng thái. Mỗi ghế là một người dùng riêng; máy chủ không tự thêm bot, không thay người mất kết nối bằng bot và không chấp nhận ván lưu do trình duyệt gửi lên. Máy chủ gọi trực tiếp registry trong `src/game/index.ts`; chỉ các adapter hiện có mới xuất hiện trong danh sách phòng.

## API cho giao diện

Tất cả đường dẫn bắt đầu bằng `/api/rooms`. Dữ liệu là JSON. Tạo hoặc tham gia trả về `201 {token, room}`; các thao tác khác trả về `200 {room}`. Mỗi token là chuỗi ngẫu nhiên 256 bit và chỉ trả về cho trình duyệt sở hữu ghế tại lúc đăng ký. Trình duyệt lưu token riêng cùng mã phòng để kết nối lại. Không đưa token vào URL, mã phòng dùng chung, bản sao góc nhìn hay nhật ký.

| Phương thức và đường dẫn | Nội dung | Quyền và kết quả |
|---|---|---|
| `GET /modes` | Không | Các mode thực sự có adapter, số người tối thiểu/tối đa. |
| `POST /` | `{name, mode}` | Tạo phòng; người tạo ở ghế 0 và là chủ phòng. |
| `POST /:code/join` | `{name}` | Vào ghế mới khi đang chờ và chưa đầy. |
| `GET /:code` | Không | Poll góc nhìn riêng bằng token. |
| `POST /:code/reconnect` | `{}` | Dùng token cũ để lấy lại đúng ghế; không tạo token hay ghế mới. |
| `POST /:code/ready` | `{ready, actionId}` | Thay trạng thái sẵn sàng của chính mình trong phòng chờ. |
| `POST /:code/start` | `{actionId}` | Chủ phòng; ít nhất 2 người và tất cả đã sẵn sàng. |
| `POST /:code/action` | `{actionId, expectedRevision, action}` | `action` theo `GameAction` nhưng **bỏ trường `player`**. Máy chủ suy ra ghế từ token. |
| `POST /:code/rematch` | `{actionId}` | Chủ phòng sau kết thúc hoặc bế tắc; giữ ghế, về phòng chờ, tất cả chưa sẵn sàng. |

Ngoại trừ `/modes`, tạo và tham gia, gửi `Authorization: Bearer <token>`. `actionId` dài 8–100 ký tự, dùng chữ/số/dấu `. _ : -`; `crypto.randomUUID()` phù hợp. Khi thử lại cùng một yêu cầu sau lỗi mạng, giữ nguyên actionId và toàn bộ nội dung. Khi người chơi chọn thao tác khác, tạo actionId mới. Yêu cầu đã áp dụng sẽ trả `{room, duplicate:true}` và không chạy thêm lần nữa.

Mỗi phản hồi `room` có hình dạng:

```ts
{
  code, mode, status: 'lobby' | 'playing' | 'finished', version, round,
  minPlayers: 2, maxPlayers, hostId,
  members: [{id, name, seat, ready}],
  me: {id, seat, isHost},
  view: PlayerView | null,
  createdAt, updatedAt
}
```

`room.version` tăng cho mỗi thay đổi phòng, kể cả tham gia và sẵn sàng. `view.revision` là số phiên bản ván cần gửi cho hành động. Revision ván tăng liên tục qua ván mới để một yêu cầu trễ từ ván trước không thể áp dụng vào ván sau. Mỗi lần bắt đầu lại tạo seed mới ở máy chủ; điểm ván mới bắt đầu từ 0. `round` tăng để người chơi nhận biết số lần chơi trong phòng. Hãy bỏ qua phản hồi poll có `room.version` thấp hơn bản đã hiển thị.

Mã lỗi: `400` nội dung không hợp lệ, `401` thiếu/sai token, `403` sai quyền hoặc cố chỉ định ghế, `404` phòng/đường dẫn không tồn tại, `409` trạng thái đã thay đổi/thiếu người/chưa sẵn sàng/phòng đầy, `413` yêu cầu vượt 16 KiB, `422` hành động trái luật hoặc mode chưa có, `500/503` máy chủ/kho lưu chưa sẵn sàng. JSON lỗi chứa `{error, code}` và có thể có `room` mới nhất của chính người gọi. Đặc biệt, `STALE_REVISION` yêu cầu cập nhật bàn rồi để người chơi chọn lại; không tự phát lại thao tác trên revision mới.

## Phạm vi dữ liệu và xử lý đồng thời

Máy chủ chỉ gửi `PlayerView` do adapter tạo và các trường công khai được chọn rõ ràng của thành viên. Không gửi full state, seed, RNG, thứ tự chồng rút, tay đang hoạt động của người khác, token hay token hash. Thông tin bí mật của pending challenge không được gửi; phần bài được phép xem sau challenge chỉ có trong góc nhìn của người thách thức. Mặt sau công khai trong Flip vẫn tuân theo adapter của mode.

Room và biên nhận hành động ở D1. Token thô không được lưu; authority giữ SHA-256 của token ngẫu nhiên. Mỗi thay đổi đọc bản phòng, xác thực lại người chơi/quyền/revision, chạy engine, rồi ghi bằng `UPDATE rooms ... WHERE code = ? AND version = ?`. D1 `batch()` đặt cập nhật này cùng `INSERT` biên nhận có điều kiện trong một giao dịch. Biên nhận chỉ được tạo nếu phiên bản và mã thay đổi vừa ghi khớp. CAS thất bại sẽ tải lại và kiểm tra lại; không dùng khóa trong bộ nhớ hay giả định chỉ có một Worker.

Biên nhận bền vững có khóa `(room_code, member_id, action_id)` và fingerprint nội dung. Không giới hạn lịch sử dedupe vào một mảng nhỏ. Trùng actionId với nội dung khác bị từ chối. Các phản hồi, kể cả lỗi, đặt `Cache-Control: no-store`; endpoint không mở CORS. Người biết mã phòng có thể xin một ghế trống trong phòng chờ; họ không thể đọc phòng nếu chưa có token.

## Preview cục bộ và Worker

`src/server/dev.ts` xuất `createDevApiMiddleware({databasePath?})`. Root tích hợp trong Vite:

```ts
const middleware = createDevApiMiddleware();
server.middlewares.use(middleware);
server.httpServer?.once('close', middleware.close);
```

Adapter cục bộ dùng `node:sqlite` của Node 24, không thêm package. Cơ sở dữ liệu mặc định `.sites-runtime/rooms.sqlite`; đây là trạng thái cục bộ và không được đưa vào nguồn Site. Migration chạy rõ ràng khi khởi động middleware, trước khi tiếp nhận yêu cầu. Khởi động lại preview vẫn giữ phòng. `:memory:` dành cho kiểm thử. Không có DDL trong đường xử lý request.

Migration schema-only là `drizzle/0000_rooms.sql`, kèm journal SQLite `drizzle/meta/_journal.json`. SQL và journal được viết thủ công cho schema nhỏ này; không tuyên bố đã chạy Drizzle Kit hoặc tạo snapshot từ `db:generate`. Nó tạo `rooms`, `room_actions` và một chỉ mục; không chứa dữ liệu mẫu, tài khoản, seed hay backfill. Không sửa migration đã áp dụng; thay đổi schema sau này phải thêm migration mới. SQLite preview và D1 triển khai là hai kho riêng.

Root giữ nguyên `project_id` đã đăng ký và audience, chuẩn bị Worker starter riêng theo hướng dẫn Sites, rồi đổi manifest nguồn sang `d1: "DB", r2: null` và bỏ `static`. Chỉ sau khi root kiểm tra migration mới chạy build Worker. Không có công cụ triển khai hay thông tin xác thực trong server module.

Thứ tự build: chạy Vite như trước, rồi `node scripts/build-worker.mjs`. Script chỉ đọc manifest, nhúng asset Vite vào Worker ES module `dist/server/index.js`, sao chép manifest và migration vào `dist/.openai/`; không đổi danh tính Site hoặc manifest nguồn. `src/server/worker.ts` nhận `env.DB`; không import adapter Node/SQLite. Sites áp dụng migration trước khi tải Worker lên. Kho lưu D1 chưa được nối trả lỗi 503 rõ ràng, không âm thầm chuyển sang dữ liệu trong bộ nhớ.

## Kiểm thử và giới hạn hiện tại

`tests/rooms.test.ts` kiểm tra các token độc lập, quyền chủ phòng, giới hạn ghế, readiness, giả mạo actor, lượt sai, thông tin riêng, challenge reveal, dedupe, revision trễ, hoàn thành ván, rematch/reconnect và CAS cạnh tranh. Một adapter D1 dùng SQLite làm test double thực thi đúng SQL/batch của Worker; việc này không thay cho kiểm tra binding/migration trên hạ tầng Sites.

HTTP polling truyền trạng thái từng phòng; chưa có spectator, chat, chuyển chủ phòng, bỏ ghế hay tự xóa phòng theo thời gian. Mất token không có cơ chế lấy lại ghế qua tên hiển thị. Chủ phòng mất kết nối cần quay lại với token cũ; phòng không tự trao quyền cho người khác. UI cần hiển thị các giới hạn này khi chúng ảnh hưởng thao tác của người dùng.
