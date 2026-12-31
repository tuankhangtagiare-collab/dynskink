# DynSkink — Bảng Viết Điện Tử Chuyên Nghiệp (Offline-first)

Bảng viết điện tử chuyên nghiệp dành cho giáo viên, giảng viên và học sinh. Hoạt động **100% offline trên trình duyệt**, **không AI**, **không đăng nhập**, **không cần backend**.

## Điểm nổi bật
- **Trang chủ dự án (Home Hub)** kiểu Word / Canva / GoodNotes: tạo mới nhanh từ mẫu (**Sổ dọc A4**, **Note dài vô hạn**, **Ô vuông Toán**, **Bảng xanh**, **Mở PDF chữa đề**), tìm kiếm, yêu thích, đổi tên, nhân bản, lưu trữ, xuất/nhập JSON và tự động lưu vào IndexedDB.
- **Note dài vô hạn (không ngắt trang)**: viết liền mạch từ trên xuống, tự động kéo dài không gian khi cuộn (`extendLongNotePage`), lý tưởng cho chữa đề và take note.
- **Sổ dọc A4 tự thêm trang**: cuộn dọc giới hạn quanh tờ giấy (không bị lạc khỏi trang), lướt xuống cuối trang 1 tự tạo trang 2, xoay Dọc ↔ Ngang 1 chạm.
- **Cắt / Tách vùng / Sao chép chủ thể (`Scissors`)**: khoanh vùng câu hỏi trên PDF hoặc nét vẽ trên bảng để **tách thành khối di chuyển & đổi cỡ**, **chữa trên trang mới**, **sao chép vào Clipboard** hoặc **tải PNG**.
- **19 dòng bút HiDPI mượt mịn**: dùng polygon ribbon + `CanvasPattern` grain + `devicePixelRatio`, hỗ trợ `pressure`/`tilt` phần cứng thực (không giả lập áp lực chuột), 7 chế độ tẩy, Smart Ink.
- **Máy tính khoa học `DYNSK fx-880`**: giao diện ClassWiz không dùng thương hiệu Casio, màn hình dot-matrix, phím `HOME` 10 ứng dụng, `S⇔D` phân số chính xác, giải PT bậc 2/3, hệ 2/3 ẩn, BPT, thống kê, ma trận, vectơ 3D, số phức, đạo hàm/tích phân số và **Capture LCD**.
- **Bộ thước trong suốt như thật**: Thước thẳng cm (tự bắt dính mép bút + xoay cực `15°`), Thước đo độ có kim đo góc, Ê-ke 45°/30°-60°, Compa kim loại.
- **Đầy đủ 24 module**: Paper Studio (17 mẫu giấy), Shape Studio (23 hình 2D), Hình học 3D (Three.js), Math LaTeX (KaTeX offline), Graph Engine (`mathjs`), Vật Lý / Hóa Học / Sinh Học Lab, Document Studio (PDF/DOCX/PPTX), Công cụ trợ giảng (Màn che, Spotlight, Đồng hồ, Gọi tên, QR offline), Trình chiếu, Media Library, Export PDF/PNG/JPG/SVG/JSON, Recording & Stroke Replay, Cài đặt & Phím tắt tùy chỉnh.
- **Bảo mật & PWA**: CSP header chặt chẽ, sanitize DOCX HTML (`sanitizeHTML`), escape XML/SVG (`escapeXml`), lọc prototype-pollution khi nhập JSON (`sanitizeJSONObject`), Service Worker v2 (`network-first` cho HTML).
- **Rust core (WASM-ready)**: `crates/drawing-core/` cho Chaikin smoothing, Ramer-Douglas-Peucker simplification, nhận diện hình học & SpatialIndex.

## Cài đặt & Build cục bộ

```bash
pnpm install
pnpm dev            # Chạy dev server (http://localhost:5173)
pnpm typecheck      # Kiểm tra TypeScript
pnpm test           # Chạy Vitest unit tests
pnpm test:rust      # Chạy cargo test cho crates/drawing-core
pnpm build          # Build bản production (apps/web/dist)
```

## Tài liệu
Xem chi tiết tại thư mục `docs/`: `ARCHITECTURE.md`, `DATA_MODEL.md`, `FEATURE_MATRIX.md`, `PERFORMANCE.md`, `ROADMAP.md`, `TESTING.md`, `USER_GUIDE.md`.
