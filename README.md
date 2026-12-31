# Tra cứu mã lỗi PDF (PWA)

Ứng dụng HTML/CSS/JavaScript thuần, chạy trên GitHub Pages. PDF được đọc ngay trên trình duyệt bằng PDF.js; các bản ghi trích xuất được lưu trong IndexedDB và tự động dịch sang Tiếng Việt.

## Chạy trên máy

Do ES Modules và Service Worker cần HTTP(S), không mở `index.html` bằng `file://`. Có thể dùng:
- VS Code + Live Server, hoặc
- `python -m http.server 8080` rồi mở `http://localhost:8080`.

## Đưa lên GitHub Pages

1. Tạo repository GitHub và đưa toàn bộ file/thư mục trong project lên nhánh `main`.
2. Vào **Settings → Pages**.
3. Chọn **Deploy from a branch**, branch `main`, folder `/ (root)`, nhấn Save.
4. Mở URL GitHub Pages được cấp. Chờ Service Worker cài đặt cache lần đầu khi có mạng.

## Cài lên iPhone

1. Mở URL GitHub Pages bằng Safari.
2. Nhấn nút **Chia sẻ** (hình vuông có mũi tên).
3. Chọn **Thêm vào MH chính** → **Thêm**.
4. Mở ứng dụng từ biểu tượng trên màn hình chính.
