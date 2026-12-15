# Spec: Ghi thiết bị cần chuẩn bị

## Vấn đề
Đến giờ họp mới biết thiếu máy chiếu.

## Phạm vi
- Làm: khi đặt phòng, đánh dấu thiết bị cần: Máy chiếu, Micro, Bảng trắng. Hiện trên thẻ lịch.
- Không làm: quản lý số lượng thiết bị; sửa thiết bị sau khi đặt; thông báo cho ai.

## Hành vi
1. Ba ô đánh dấu, mặc định không chọn.
2. Thẻ ở "Lịch của tôi" hiện "Cần: ..." theo đúng thứ tự trên; không chọn gì thì không hiện dòng này.
3. Đổi giờ thì lịch mới giữ nguyên thiết bị.
4. Máy chủ từ chối tên thiết bị ngoài ba loại trên.

## Tiêu chí nghiệm thu
1. Đặt lịch chọn Micro và Máy chiếu: thẻ hiện "Cần: Máy chiếu, Micro".
2. Đặt lịch không chọn gì: thẻ không có dòng "Cần".
3. Đổi giờ lịch ở tiêu chí 1: thẻ vẫn hiện đủ thiết bị.
4. Gọi API với thiết bị "Tivi": bị từ chối, không có lịch mới.
5. Các lịch có từ trước vẫn hiện bình thường.
