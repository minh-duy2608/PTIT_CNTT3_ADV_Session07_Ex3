# Equipment Request Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho phép người đặt phòng chọn thiết bị cần chuẩn bị (`Máy chiếu`, `Micro`, `Bảng trắng`), lưu cùng lịch đặt, giữ nguyên khi đổi giờ, và hiển thị dòng `Cần: ...` trên thẻ ở màn "Lịch của tôi".

**Architecture:** Mở rộng bảng `bookings` trong SQLite (`server/data.db`) thêm cột `equipment TEXT NOT NULL DEFAULT '[]'` theo kiểu migration không mất dữ liệu cũ; tách logic kiểm tra và chuẩn hóa thứ tự thiết bị vào `server/equipment.js`; cập nhật 3 endpoint liên quan ở `server/index.js` (`GET /api/bookings`, `POST /api/bookings`, `PATCH /api/bookings/:id/reschedule`); sau đó bổ sung checkbox ở `src/BookingForm.jsx` và hiển thị dòng `Cần: ...` ở `src/MyBookings.jsx`.

**Tech Stack:** Node.js (`node:http`, `node:sqlite`, `node:test`), React 19, Vite 7.

**Spec:** `docs/specs/equipment-request.md`

## Global Constraints

- Không sửa `docs/specs/equipment-request.md` trong lúc thực hiện; điểm chưa rõ ghi vào mục ghi chú để hỏi.
- Danh sách thiết bị hợp lệ cố định và theo đúng thứ tự: `['Máy chiếu', 'Micro', 'Bảng trắng']`.
- Phạm vi không làm: quản lý số lượng thiết bị, sửa thiết bị sau khi đặt, thông báo cho ai.
- Giao diện và thông báo lỗi bằng tiếng Việt; tên biến, hàm, file bằng tiếng Anh (theo `AGENTS.md`).
- Giữ nguyên dữ liệu cũ trong `server/data.db` và không làm hỏng 3 màn cũ (`Phòng họp`, `Đặt phòng`, `Lịch của tôi`).
- Chưa được yêu cầu thì không `git commit` (theo `AGENTS.md`).
- Task sau chỉ bắt đầu khi task trước đã kiểm đạt mục **Cách kiểm**.

## Review Focus

1. **`POST /api/bookings` không gửi trường `equipment` (`undefined` hoặc `null`)**: coi như không chọn thiết bị (`[]`) và tạo lịch thành công (đảm bảo tương thích ngược).
2. **`equipment` không phải mảng (chuỗi, số, object)**: máy chủ từ chối với HTTP `400` và thông báo lỗi tiếng Việt, không ghi dòng mới vào DB.
3. **`equipment` có phần tử trùng hoặc sai thứ tự (ví dụ `['Micro', 'Máy chiếu', 'Micro']`)**: máy chủ loại trùng và chuẩn hóa về đúng thứ tự `['Máy chiếu', 'Micro']`.
4. **`equipment` chứa tên không hợp lệ (ví dụ `['Tivi']`, `['']`, `['máy chiếu']`)**: máy chủ từ chối với HTTP `400`, không tạo lịch mới.
5. **Bản ghi cũ trong `server/data.db` có `equipment` là `'[]'`, `NULL`, hoặc chuỗi rỗng**: API luôn trả về mảng `[]` và thẻ lịch không hiển thị dòng `Cần:`.

## File Structure

- `server/equipment.js` (Create): Khai báo `ALLOWED_EQUIPMENT`, hàm `normalizeEquipment(input)` (validate + loại trùng + sắp theo thứ tự chuẩn) và `parseEquipment(raw)` (đọc an toàn từ cột DB).
- `server/db.js` (Modify): Thêm cột `equipment TEXT NOT NULL DEFAULT '[]'` khi khởi tạo bảng và khi migrate `server/data.db` hiện có.
- `server/index.js` (Modify): Trả về `equipment` dạng mảng trong `GET /api/bookings` và `PATCH /api/bookings/:id/reschedule`; kiểm tra và lưu `equipment` trong `POST /api/bookings`; sao chép `equipment` sang dòng mới trong `PATCH /api/bookings/:id/reschedule`.
- `server/equipment.test.js` (Create): Unit test cho `server/equipment.js` và migration `server/db.js` bằng `node:test`.
- `src/BookingForm.jsx` (Modify): Thêm 3 ô đánh dấu (`Máy chiếu`, `Micro`, `Bảng trắng`), mặc định bỏ chọn, gửi mảng `equipment` khi `POST /api/bookings`.
- `src/MyBookings.jsx` (Modify): Hiển thị dòng `Cần: ...` theo đúng thứ tự chuẩn khi `booking.equipment` có ít nhất 1 phần tử; ẩn hoàn toàn nếu rỗng.
- `src/styles.css` (Modify): Bổ sung style gọn cho nhóm checkbox trong `BookingForm` và dòng `Cần: ...` trong thẻ lịch (giữ nút chính `#b3121b`, bo góc `8px`).

---

### Task 1: Dữ liệu — Migration cột `equipment` và helper kiểm tra thiết bị

**Files:**
- Create: `server/equipment.js`
- Modify: `server/db.js:6-19`
- Create: `server/equipment.test.js`

**Interfaces:**
- Consumes: `db` từ `server/db.js`
- Produces:
  - `ALLOWED_EQUIPMENT`: `readonly ['Máy chiếu', 'Micro', 'Bảng trắng']` trong `server/equipment.js`
  - `normalizeEquipment(input: unknown): { ok: true, value: string[] } | { ok: false, error: string }` trong `server/equipment.js`
  - `parseEquipment(raw: string | null | undefined): string[]` trong `server/equipment.js`
  - Cột `bookings.equipment TEXT NOT NULL DEFAULT '[]'` trong `server/data.db`

- [x] **Step 1: Viết test thất bại trong `server/equipment.test.js`**

Kiểm tra các hành vi bằng `node:test` và `node:assert/strict`:
- `normalizeEquipment(undefined)` và `normalizeEquipment(null)` trả về `{ok: true, value: []}`.
- `normalizeEquipment(['Micro', 'Máy chiếu'])` trả về `{ok: true, value: ['Máy chiếu', 'Micro']}`.
- `normalizeEquipment(['Micro', 'Micro'])` trả về `{ok: true, value: ['Micro']}`.
- `normalizeEquipment(['Tivi'])`, `normalizeEquipment('Máy chiếu')`, `normalizeEquipment(['máy chiếu'])` trả về `{ok: false, error: 'Thiết bị không hợp lệ. Chỉ chấp nhận: Máy chiếu, Micro, Bảng trắng'}`.
- `parseEquipment(null)`, `parseEquipment('')`, `parseEquipment('[]')` trả về `[]`; `parseEquipment('["Micro","Máy chiếu"]')` trả về `['Máy chiếu', 'Micro']`.

- [x] **Step 2: Chạy test để xác nhận thất bại trước khi cài đặt**

Run: `node --test server/equipment.test.js`
Expected: FAIL do chưa có `server/equipment.js`.

- [x] **Step 3: Tạo `server/equipment.js`**

Xuất:
- `export const ALLOWED_EQUIPMENT = ['Máy chiếu', 'Micro', 'Bảng trắng'];`
- `export function normalizeEquipment(input)` — nếu `input === undefined || input === null` trả `{ok: true, value: []}`; nếu `!Array.isArray(input)` hoặc có phần tử không nằm trong `ALLOWED_EQUIPMENT` trả `{ok: false, error: 'Thiết bị không hợp lệ. Chỉ chấp nhận: Máy chiếu, Micro, Bảng trắng'}`; ngược lại trả `{ok: true, value: ALLOWED_EQUIPMENT.filter((item) => input.includes(item))}`.
- `export function parseEquipment(raw)` — parse JSON an toàn (nếu `null`/rỗng/lỗi JSON thì trả `[]`), lọc theo thứ tự `ALLOWED_EQUIPMENT`.

- [x] **Step 4: Cập nhật `server/db.js` để thêm cột `equipment`**

- Trong `CREATE TABLE IF NOT EXISTS bookings`, thêm cột `equipment TEXT NOT NULL DEFAULT '[]'`.
- Trong khối kiểm tra `PRAGMA table_info(bookings)`, nếu chưa có cột `equipment` thì chạy:
  `db.exec("ALTER TABLE bookings ADD COLUMN equipment TEXT NOT NULL DEFAULT '[]'");`
- Không xóa hay sửa các dòng dữ liệu cũ trong `server/data.db`.

- [x] **Step 5: Chạy test và kiểm tra dữ liệu cũ**

**Cách kiểm Task 1:**
1. Chạy `node --test server/equipment.test.js` -> Expected: toàn bộ test PASS.
2. Chạy `npm run show:bookings` -> Expected: thấy cột `equipment` có giá trị `'[]'` và 3 dòng lịch cũ (`Họp nhóm tuần`, `Demo cho khách`, `Phỏng vấn`) còn nguyên vẹn, không đổi `id`, `room_id`, `owner`, `title`, `date`, `start_time`, `end_time`, `cancelled_at`.

---

### Task 2: API — Nhận, kiểm tra, trả về và giữ nguyên thiết bị khi đổi giờ

**Files:**
- Modify: `server/index.js:15-128`

**Interfaces:**
- Consumes: `normalizeEquipment`, `parseEquipment` từ `server/equipment.js`; `db` từ `server/db.js`
- Produces:
  - `GET /api/bookings` (và `?owner=...`): mỗi phần tử JSON có thêm trường `equipment: string[]` theo đúng thứ tự chuẩn.
  - `POST /api/bookings`: nhận thêm `equipment?: string[]`; trả `400 { error: 'Thiết bị không hợp lệ. Chỉ chấp nhận: Máy chiếu, Micro, Bảng trắng' }` nếu không hợp lệ và không ghi DB; trả `201 { ok: true }` khi hợp lệ.
  - `PATCH /api/bookings/:id/reschedule`: sao chép nguyên giá trị `equipment` từ bản ghi cũ sang bản ghi mới; trả `200 { ok: true, booking }` với `booking.equipment: string[]`.

- [x] **Step 1: Cập nhật `BOOKING_SELECT` và helper định dạng booking trong `server/index.js`**

- Thêm `b.equipment` vào `BOOKING_SELECT`.
- Tạo hàm `formatBooking(row)` trả về `{...row, equipment: parseEquipment(row.equipment)}`.
- Áp dụng `formatBooking` cho kết quả trả về của `GET /api/bookings` và `PATCH /api/bookings/:id/reschedule`.

- [x] **Step 2: Cập nhật `POST /api/bookings` trong `server/index.js`**

- Gọi `normalizeEquipment(body?.equipment)` trước khi kiểm tra trùng giờ và insert.
- Nếu `!normalized.ok`, trả về `send(response, 400, {error: normalized.error})` (không insert).
- Khi insert vào `bookings`, ghi thêm cột `equipment` với `JSON.stringify(normalized.value)`.

- [x] **Step 3: Cập nhật `PATCH /api/bookings/:id/reschedule` trong `server/index.js`**

- Trong câu `SELECT` lấy `existing`, chọn thêm cột `equipment`.
- Khi `INSERT` bản ghi mới trong transaction, sao chép `existing.equipment ?? '[]'` vào cột `equipment`.
- Trả về `booking: formatBooking(row)` sau khi commit.

- [x] **Step 4: Kiểm tra API trực tiếp và xác nhận không ảnh hưởng dữ liệu cũ**

**Cách kiểm Task 2:**
Khởi động server (`node server/index.js`) và chạy các lời gọi HTTP kiểm tra (sao lưu `server/data.db` trước khi chạy thử các lệnh ghi và khôi phục lại sau khi kiểm để không để lại dữ liệu rác trong DB):
1. `GET /api/bookings` -> Expected: HTTP `200`, 3 lịch cũ có `equipment: []`.
2. `POST /api/bookings` với `equipment: ["Tivi"]` -> Expected: HTTP `400`, body có `error: "Thiết bị không hợp lệ. Chỉ chấp nhận: Máy chiếu, Micro, Bảng trắng"`, số lượng lịch trong DB không tăng.
3. `POST /api/bookings` với `equipment: ["Micro", "Máy chiếu"]` -> Expected: HTTP `201`; gọi `GET /api/bookings` thấy lịch mới có `equipment: ["Máy chiếu", "Micro"]` (đúng thứ tự chuẩn).
4. `POST /api/bookings` không gửi `equipment` -> Expected: HTTP `201`; `GET /api/bookings` thấy `equipment: []`.
5. `PATCH /api/bookings/:id/reschedule` lên lịch vừa tạo ở bước 3 -> Expected: HTTP `200`, `booking.equipment` vẫn là `["Máy chiếu", "Micro"]`.
6. Kiểm tra `npm run show:bookings`: 3 lịch cũ (`id` 1, 2, 3) còn nguyên vẹn.

---

### Task 3: Màn hình Đặt phòng — Thêm 3 ô đánh dấu thiết bị

**Files:**
- Modify: `src/BookingForm.jsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `POST /api/bookings` nhận `{ roomId, owner, title, date, startTime, endTime, equipment: string[] }`
- Produces: UI 3 checkbox `Máy chiếu`, `Micro`, `Bảng trắng` trong `BookingForm`, mặc định không chọn

- [ ] **Step 1: Thêm state và 3 ô đánh dấu thiết bị trong `src/BookingForm.jsx`**

- Khai báo `const EQUIPMENT_OPTIONS = ['Máy chiếu', 'Micro', 'Bảng trắng'];`.
- Thêm `equipment: []` vào `empty`.
- Thêm hàm `toggleEquipment(item)` để thêm/bỏ chọn và luôn giữ mảng theo thứ tự `EQUIPMENT_OPTIONS`.
- Render `<fieldset className="equipment-group"><legend>Thiết bị cần chuẩn bị</legend>...</fieldset>` gồm 3 `<label className="equipment-option"><input type="checkbox" ... /> {item}</label>`, mặc định không chọn.
- Trong `submit`, gửi `JSON.stringify(form)` (kèm `headers: {'content-type': 'application/json'}`).

- [ ] **Step 2: Style nhóm checkbox trong `src/styles.css`**

- Ghi đè rule `input` mặc định cho `.equipment-option input[type="checkbox"]` (`width: auto; display: inline-block; margin: 0;`) để checkbox nằm cùng dòng với nhãn, dễ bấm.

- [ ] **Step 3: Kiểm tra màn hình Đặt phòng**

**Cách kiểm Task 3:**
1. Chạy `npm run build` -> Expected: build thành công không có lỗi.
2. Mở ứng dụng (`npm run server` + `npm run dev`), vào màn **Đặt phòng**:
   - Thấy 3 ô đánh dấu `Máy chiếu`, `Micro`, `Bảng trắng`, tất cả mặc định không chọn.
   - Chọn `Micro` rồi `Máy chiếu`, đặt lịch -> thông báo `Đã đặt phòng`, kiểm tra `GET /api/bookings` thấy `equipment: ["Máy chiếu", "Micro"]`.
   - Bỏ chọn hết, đặt lịch khác -> `GET /api/bookings` thấy `equipment: []`.

---

### Task 4: Màn hình Lịch của tôi — Hiển thị `Cần: ...` và kiểm tra hồi quy toàn bộ

**Files:**
- Modify: `src/MyBookings.jsx:137-146`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `booking.equipment: string[]` từ `GET /api/bookings?owner=Nam` và `PATCH /api/bookings/:id/reschedule`
- Produces: Dòng `<p className="booking-equipment">Cần: {equipment.join(', ')}</p>` trên thẻ lịch khi `equipment.length > 0`

- [ ] **Step 1: Hiển thị dòng `Cần: ...` trong `src/MyBookings.jsx`**

- Định nghĩa `const EQUIPMENT_ORDER = ['Máy chiếu', 'Micro', 'Bảng trắng'];` và helper `formatEquipment(list)` sắp lại theo đúng thứ tự chuẩn (phòng trường hợp dữ liệu bất thường).
- Trong `.booking-info` của mỗi `.booking-card`, nếu `orderedEquipment.length > 0`, render:
  `<p className="booking-equipment">Cần: {orderedEquipment.join(', ')}</p>`
- Nếu mảng rỗng hoặc thiếu, không render thẻ `<p>` này.

- [ ] **Step 2: Style `.booking-equipment` trong `src/styles.css`**

- Đặt style đồng nhất với `.booking-room`, `.booking-time` (dễ đọc, gọn trong thẻ).

- [ ] **Step 3: Kiểm tra đủ 5 tiêu chí nghiệm thu của spec và hồi quy 3 màn cũ**

**Cách kiểm Task 4:**
1. Chạy `npm run build` -> Expected: PASS.
2. Kiểm tra đủ 5 tiêu chí trong `docs/specs/equipment-request.md`:
   - Đặt lịch chọn `Micro` và `Máy chiếu` -> sang "Lịch của tôi" thấy `Cần: Máy chiếu, Micro`.
   - Đặt lịch không chọn thiết bị -> thẻ không có dòng `Cần`.
   - Đổi giờ lịch ở tiêu chí 1 -> thẻ mới vẫn hiện `Cần: Máy chiếu, Micro`.
   - Gọi API với `equipment: ["Tivi"]` -> bị từ chối HTTP `400`, không có lịch mới.
   - Các lịch cũ (`Họp nhóm tuần`, `Demo cho khách`) vẫn hiện bình thường, không có dòng `Cần`.
3. Kiểm tra 3 màn cũ (`Phòng họp`, `Đặt phòng`, `Lịch của tôi` gồm Đổi giờ & Hủy lịch có xác nhận) đều chạy bình thường.

---

## Điểm spec chưa nêu rõ (ghi lại để hỏi, không sửa spec)

1. **Mã lỗi và nội dung thông báo khi từ chối thiết bị ngoài 3 loại**: Spec chỉ nêu "Máy chủ từ chối tên thiết bị ngoài ba loại trên". Plan đang đề xuất HTTP `400` với `{ error: "Thiết bị không hợp lệ. Chỉ chấp nhận: Máy chiếu, Micro, Bảng trắng" }`.
2. **Trường hợp API nhận trùng tên thiết bị** (ví dụ `["Micro", "Micro"]`): Plan đang đề xuất tự loại trùng và lưu `["Micro"]` thay vì báo lỗi `400`.
3. **Trạng thái ô đánh dấu sau khi đặt phòng thành công**: Spec chưa nêu có tự bỏ chọn các ô thiết bị sau khi bấm "Đặt phòng" thành công hay giữ nguyên như các trường khác trong `BookingForm.jsx` hiện tại.

## Chỉnh sửa plan sau khi duyệt (trước khi viết code)

1. Làm rõ thông báo lỗi `400` khi gửi thiết bị ngoài danh sách thành `"Thiết bị không hợp lệ. Chỉ chấp nhận: Máy chiếu, Micro, Bảng trắng"` để người dùng và caller API biết rõ 3 lựa chọn hợp lệ.
2. Bổ sung quy định sao lưu và khôi phục `server/data.db` khi kiểm thử ghi ở Task 2 để giữ nguyên 3 bản ghi dữ liệu cũ sạch sẽ sau khi test.

## Kết quả tự kiểm (Task 1 & Task 2)

| Task | Cách kiểm | Bạn đã làm gì | Thấy gì | Đạt? |
| --- | --- | --- | --- | --- |
| 1 | Chạy `node --test server/equipment.test.js` và `npm run show:bookings` kiểm tra cột `equipment` cùng 3 dòng dữ liệu cũ. | Viết test trước và chạy thấy fail (`ERR_MODULE_NOT_FOUND`), tạo `server/equipment.js`, thêm migration cột `equipment` trong `server/db.js`, rồi chạy lại test và `npm run show:bookings`. | 5/5 test PASS; bảng `bookings` có thêm cột `equipment` giá trị `'[]'`, 3 dòng lịch cũ (`Họp nhóm tuần`, `Demo cho khách`, `Phỏng vấn`) còn nguyên vẹn. | Đạt |
| 2 | Khởi động `node server/index.js`, kiểm 6 trường hợp HTTP (`GET /api/rooms`, `GET /api/bookings`, `POST` với `["Tivi"]`, `POST` với `["Micro","Máy chiếu"]`, `POST` không gửi `equipment`, `PATCH /reschedule`), khôi phục `server/data.db`, rồi chạy `npm run show:bookings` và `npm run build`. | Cập nhật `server/index.js` cho `GET`, `POST`, `PATCH /reschedule`; chạy script kiểm thử HTTP trực tiếp với sao lưu/khôi phục `server/data.db`; chạy `npm run show:bookings` và `npm run build`. | `GET /api/rooms` trả 3 phòng; `GET /api/bookings` trả 3 lịch cũ có `equipment: []`; `POST ["Tivi"]` bị từ chối `400` không thêm lịch; `POST ["Micro","Máy chiếu"]` lưu thành `["Máy chiếu","Micro"]`; `POST` bỏ trống `equipment` lưu `[]`; `PATCH /reschedule` giữ nguyên `["Máy chiếu","Micro"]`; 3 dòng cũ trong `server/data.db` còn nguyên; `vite build` thành công (0 lỗi). | Đạt |
