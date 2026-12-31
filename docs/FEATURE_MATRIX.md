# Feature Matrix — DynSkink Digital Teaching Board

> Trạng thái hợp lệ: `NOT_STARTED`, `PLANNED`, `IN_PROGRESS`, `IMPLEMENTED`, `TESTED`, `VERIFIED`, `BLOCKED`.
> Chỉ đánh dấu `VERIFIED` sau khi đã kiểm tra thực tế trên trình duyệt / test tự động.

| Module | Tên Module | Tính năng cốt lõi đã xây dựng | Trạng thái |
|---|---|---|---|
| **01** | Drawing Engine | 19 loại bút (Ballpoint, Fountain, Gel, Pencil, Brush, Marker, Highlighter, Calligraphy, Chalk, Crayon, Neon, Laser, Rainbow, Dashed, Dotted, Pattern, Texture, Shape Pen, Smart Ink), Pointer Events + `getCoalescedEvents`, hardware pressure/tilt (không giả lập chuột), Chaikin smoothing, stabilizer, presets | `VERIFIED` |
| **02** | Eraser & Selection | 7 chế độ tẩy (Stroke, Partial split, Area, Object, Lasso, Pixel, Intersection), Click Select, Marquee, Lasso Select, Move, Copy/Paste/Duplicate/Cut, Group/Ungroup, Lock/Unlock, Align (L/C/R/T/M/B) | `TESTED` |
| **03** | Canvas Engine | 4-layer canvas stack (`rAF` live ink), Multi-page, Zoom/Pan (wheel/Space/Hand), Layer Manager (visibility/lock/opacity), Snap-to-grid, Bounded Undo/Redo, Region Screenshot, Split Canvas / Dual Board | `VERIFIED` |
| **04** | Paper Studio | Đầy đủ 17 mẫu giấy procedural high-DPI (Blank, Ruled, Wide Ruled, Grid, Dot Grid, Graph, Isometric, Coordinate, Music, Cornell, Engineering, Chemistry Hex, Exam, Worksheet, Blackboard, Greenboard, Whiteboard), tùy chỉnh màu/khoảng cách/độ đậm/lề, lưu mẫu tùy chỉnh IndexedDB | `VERIFIED` |
| **05** | Shape Studio | 23 hình học 2D (Point, Line, Segment, Ray, Circle, Arc, Ellipse, Triangle, Right Triangle, Square, Rectangle, Rhombus, Trapezoid, Parallelogram, Polygon, Star, Bezier, Parabola, Hyperbola, Angle, Right Angle, Bisector, Midpoint), hiển thị số đo tự động | `IMPLEMENTED` |
| **06** | Geometry Tools | Thước thẳng cm (kéo/xoay), Thước đo độ 0–180° (kéo/xoay), Compa (vẽ đường tròn trực tiếp lên bảng), Ê-ke 45° & 30°-60°, bảng ký hiệu hình học | `IMPLEMENTED` |
| **07** | 3D Geometry | Three.js WebGL (giải phóng tài nguyên khi đóng): Cube, Cuboid, Pyramid, Tetrahedron, Prism, Cylinder, Cone, Sphere, Truncated Cone, Truncated Pyramid, Oxyz + Vector, mặt trong suốt, khung dây, mặt cắt Cross Section, chèn ảnh/tải PNG | `IMPLEMENTED` |
| **08** | Math Studio | KaTeX offline LaTeX Formula Editor, 4 nhóm mẫu công thức, trình tạo Trục số, bảng giá trị lượng giác & 7 hằng đẳng thức, chèn công thức lên bảng | `IMPLEMENTED` |
| **09** | Graph Engine | Vẽ nhiều hàm số 2D + mặt cong 3D minh họa, phân tích `mathjs` (đạo hàm ký hiệu CHÍNH XÁC vs nghiệm/cực trị/tích phân XẤP XỈ), tô miền tích phân, bảng giá trị, chèn ảnh/PNG | `VERIFIED` |
| **10** | Scientific Calculator | Máy tính khoa học giao diện LCD (không logo thương hiệu): DEG/RAD, lượng giác, log/ln, nCr/nPr, PT bậc 2, Hệ 2 ẩn, đổi cơ số DEC/HEX/BIN/OCT, đổi đơn vị, lịch sử, **Capture LCD** chèn lên bảng | `VERIFIED` |
| **11** | Physics Lab | Mô phỏng dao động điều hòa lò xo + đồ thị sóng, Quang học thấu kính mỏng (tia sáng thực tế), định luật Ôm & mạch điện SVG stamps, thư viện công thức Vật Lý | `IMPLEMENTED` |
| **12** | Chemistry Lab | Bảng tuần hoàn tương tác (**38 nguyên tố phổ biến**), mô hình nguyên tử Bohr & cấu hình electron, **cân bằng phương trình bằng khử Gauss**, tính pH/pOH & nồng độ mol, dụng cụ thí nghiệm SVG | `VERIFIED` |
| **13** | Biology Lab | Sơ đồ Tế bào thực vật/động vật có nhãn, sơ đồ xoắn kép ADN, **bảng Punnett di truyền tự động**, hệ sinh thái & cơ thể người | `TESTED` |
| **14** | Document Studio | Nhập PDF (local worker offline, chú thích trực tiếp nhiều trang), DOCX (Mammoth + lưu ý giới hạn bố cục), PPTX (giải nén JSZip tách văn bản slide), PNG/JPG/SVG/GIF | `IMPLEMENTED` |
| **15** | Teaching Tools | Màn che đáp án, Đèn rọi Spotlight, Đồng hồ hiện tại, Đếm ngược, Bấm giờ, Gọi tên ngẫu nhiên, Xúc xắc, Số ngẫu nhiên, Đèn tín hiệu, Bảng điểm 2 nhóm, Đếm câu hỏi, **tạo mã QR offline** | `IMPLEMENTED` |
| **16** | Presentation Studio | Trình chiếu toàn màn hình, điều hướng bàn phím (`←/→/Space/Esc`), màn đen (`B`), màn trắng (`W`), ghi chú diễn giả | `IMPLEMENTED` |
| **17** | Media Studio | Nhãn dán/Icon nhanh, thư viện ảnh/audio/video cục bộ lưu bằng Blob trong IndexedDB | `IMPLEMENTED` |
| **18** | Lesson Manager | Mới/Mở/Lưu/Nhân bản/Xóa/Lưu trữ/Yêu thích, Thư mục, Tìm kiếm, Nhập JSON, Lịch sử phiên bản (Version Snapshots) | `IMPLEMENTED` |
| **19** | Export Studio | Xuất PDF (`jspdf`, trang hiện tại/tất cả), PNG, JPG, vector SVG, dự án JSON, tùy chọn độ phân giải 1×–3×, nền trong suốt, watermark | `IMPLEMENTED` |
| **20** | Recording Studio | Ghi hình Canvas WebM (`captureStream` + `MediaRecorder`), **Stroke Timeline Replay** (phát lại nét vẽ với thanh tua & tốc độ 0.5×–4×) | `IMPLEMENTED` |
| **21** | Workspace Manager | Bố cục 6 vùng kiểu LightInk, ẩn/hiện sidebar/panel, cửa sổ công cụ nổi (kéo/đổi kích thước/thu gọn/phóng to/ghim) có ErrorBoundary, Focus Mode (`F9`), Dual Board, lưu layout cục bộ | `VERIFIED` |
| **22** | Shortcut System | 20 phím tắt tùy chỉnh, kiểm tra xung đột, bắt phím trực tiếp, khôi phục mặc định | `TESTED` |
| **23** | Local Storage System | Dexie.js IndexedDB (`lessons`, `blobs`, `versions`, `templates`, `settings`, `recovery`), tự động lưu nền, khôi phục sau sự cố (đã kiểm chứng trên trình duyệt), kiểm tra dung lượng bộ nhớ, JSON import/export | `VERIFIED` |
| **24** | System Settings | Giao diện sáng/tối, ngôn ngữ VI/EN, chống tỳ tay Stylus, độ mượt/ổn định mặc định, snap-to-grid, FPS, giới hạn lịch sử Undo, chu kỳ auto-save, đặt lại cài đặt | `IMPLEMENTED` |
| **Core** | Rust `drawing-core` | Crate Rust (`crates/drawing-core`) cho Chaikin smoothing, RDP simplification, nhận diện hình học & SpatialIndex (WASM-ready) | `TESTED` (4/4 cargo test pass) |

## Ghi chú tuân thủ ràng buộc bắt buộc
- **Không AI**: 0 API, 0 chatbot, 0 AI provider, 0 handwriting recognition bằng AI.
- **Không Login / Không Backend**: 0 màn hình đăng nhập, 0 tài khoản, 0 database server, mở lên viết ngay.
