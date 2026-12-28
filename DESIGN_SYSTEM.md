# SINGDAT DESIGN SYSTEM — DARK KARAOKE NEON

Tài liệu chuẩn thiết kế duy nhất cho ứng dụng karaoke gia đình **SingDat**, đồng bộ 100% giữa **Smart TV (`apps/tv`)** và **Mobile (`apps/mobile`)** thông qua nguồn dùng chung trong `@singdat/shared`:

- Tokens TypeScript: `packages/shared/src/design/design-tokens.ts`
- CSS Variables & GPU Motion Utilities: `packages/shared/src/design/theme.css`
- Tailwind CSS Preset: `packages/shared/src/design/tailwind-preset.ts`

---

## 1. Bảng màu (Dark Karaoke Neon)

Thiết kế tối sâu chống chói phòng khách buổi tối, độ tương phản cao và viền phát sáng Cyan rõ ràng khi điều khiển bằng Remote TV.

| Vai trò | Token (`design-tokens.ts`) | Giá trị | CSS Variable | Tailwind Class |
| --- | --- | --- | --- | --- |
| **Nền chính (`bg-base`)** | `GRADIENTS.bgBase` | `linear-gradient(135deg, #080D1F 0%, #13113A 52%, #220E4A 100%)` | `--sd-bg-base-gradient` | `bg-singdat-base` |
| **Bề mặt thẻ / bàn phím (`bg-surface`)** | `COLORS.bgSurface` | `rgba(255, 255, 255, 0.07)` | `--sd-bg-surface` | `bg-surface` / `.sd-surface` |
| **Bề mặt khi hover / focus** | `COLORS.bgSurfaceHover` | `rgba(255, 255, 255, 0.14)` | `--sd-bg-surface-hover` | `bg-surface-hover` |
| **Viền thẻ / bàn phím** | `COLORS.borderSurface` | `rgba(255, 255, 255, 0.14)` | `--sd-border-surface` | `border-surface` |
| **Màu nhấn chính / Focus Ring (`accent-primary`)** | `COLORS.accentPrimary` | `#22D3EE` (Cyan rực) | `--sd-accent-primary` | `text-accent-primary`, `bg-accent-primary`, `border-focus` |
| **Màu nhấn phụ / Badge hàng đợi / Ưu tiên (`accent-secondary`)** | `COLORS.accentSecondary` | `#EC4899` (Magenta) | `--sd-accent-secondary` | `text-accent-secondary`, `bg-accent-secondary` |
| **Trạng thái thành công / Đang phát (`accent-live`)** | `COLORS.accentLive` | `#10B981` (Xanh ngọc) | `--sd-accent-live` | `text-accent-live`, `bg-accent-live` |
| **Chữ chính** | `COLORS.textPrimary` | `#F8FAFC` | `--sd-text-primary` | `text-ink-primary` |
| **Chữ phụ** | `COLORS.textSecondary` | `#94A3B8` | `--sd-text-secondary` | `text-ink-secondary` |

---

## 2. Typography (`Be Vietnam Pro`)

- **Font chính:** `'Be Vietnam Pro', system-ui, -apple-system, sans-serif` (hiển thị chuẩn dấu tiếng Việt ở cả nét đậm và mảnh).
- **Quy tắc khoảng cách nhìn:**
  - **TV (`apps/tv`):** Thiết kế cho màn hình 16:9 (1280×720 / 1920×1080) nhìn rõ từ khoảng cách **2–3m**; không dùng cỡ chữ nhỏ hơn `15px`.
  - **Mobile (`apps/mobile`):** Thiết kế cho thao tác 1 tay (360–430px), vùng chạm tối thiểu `44×44px`.

### Thang cỡ chữ TV (`apps/tv`)

| Cấp độ | Tailwind Class | Cỡ chữ / Dòng | Trọng lượng | Ứng dụng |
| --- | --- | --- | --- | --- |
| Display | `text-tv-display` | `36px / 44px` (`2.25rem`) | `700` | Mã phòng, tiêu đề lớn |
| Heading | `text-tv-heading` | `28px / 36px` (`1.75rem`) | `700` | Tiêu đề khu vực, thanh "Đang phát" |
| Title | `text-tv-title` | `22px / 30px` (`1.375rem`) | `600` | Tên bài hát trên thẻ kết quả / hàng đợi |
| Body | `text-tv-body` | `18px / 26px` (`1.125rem`) | `500` | Tên ca sĩ, nút bấm, phím bàn phím ảo |
| Caption | `text-tv-caption` | `15px / 22px` (`0.9375rem`) | `500` | Badge thể loại, thời lượng, nhãn phụ |

### Thang cỡ chữ Mobile (`apps/mobile`)

| Cấp độ | Tailwind Class | Cỡ chữ / Dòng | Trọng lượng | Ứng dụng |
| --- | --- | --- | --- | --- |
| Display | `text-mobile-display` | `24px / 32px` (`1.5rem`) | `700` | Tiêu đề trang, mã phòng |
| Heading | `text-mobile-heading` | `20px / 28px` (`1.25rem`) | `700` | Tiêu đề mục, bài đang phát |
| Title | `text-mobile-title` | `16px / 23px` (`1rem`) | `600` | Tên bài hát |
| Body | `text-mobile-body` | `14px / 20px` (`0.875rem`) | `500` | Ca sĩ, nút bấm, ô tìm kiếm |
| Caption | `text-mobile-caption` | `12px / 16px` (`0.75rem`) | `500` | Badge hàng đợi, thời lượng, phụ chú |

---

## 3. Chuyển động & Hiệu ứng (GPU-Only 60fps)

> **Quy tắc bắt buộc:** Mọi transition và keyframe CHỈ được animate **`transform`** và **`opacity`**. Không animate `width`, `height`, `top`, `left`, `margin`, hay `box-shadow` trực tiếp để trình duyệt Smart TV Samsung đời cũ giữ ổn định **60fps**.

| Tương tác | Thời lượng | Easing | Biến đổi (`transform` / `opacity`) | Utility / Class |
| --- | --- | --- | --- | --- |
| **Focus / Hover thẻ & nút** | `180ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `scale(1.03)` + hiện viền sáng Cyan `#22D3EE` qua `::after` (`opacity: 0 → 1`) | `.sd-focusable` (`data-focused="true"`) |
| **Nhấn nút (Tap / Remote OK)** | `100ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `scale(0.96)` | `.sd-focusable:active` / `data-pressed="true"` |
| **Chuyển khung Bàn phím ↔ Đã chọn** | `220ms` | `ease-out` | `opacity: 0 → 1`, `translate3d(0, 8px, 0) → 0` | `.sd-panel-enter` / `animate-panel-enter` |
| **Phóng to / Thu nhỏ video Fullscreen (`Thu phóng`)** | `280ms` | `cubic-bezier(0.4, 0, 0.2, 1)` | `transform` + `opacity` | `.sd-video-zoom` / `duration-zoom ease-zoom` |
| **Toast thông báo thêm bài** | Trượt `200ms`, tự ẩn sau `2200ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `opacity: 0 → 1`, `translate3d(0, -12px, 0) → 0` | `.sd-toast-enter` / `animate-toast-enter` |
| **Marquee "Đang phát: ..."** | `16s` vòng lặp êm | `linear` | `translate3d(0, 0, 0) → translate3d(-50%, 0, 0)` | `.sd-marquee-viewport` + `.sd-marquee-track` |

---

## 4. Quy tắc hiệu năng & tương thích Smart TV

1. **Hạn chế `backdrop-blur` nặng trên TV:** Sử dụng bề mặt bán trong suốt sắc nét (`rgba(255, 255, 255, 0.07)` + viền `rgba(255, 255, 255, 0.14)`) hoặc nền elevated đặc (`rgba(19, 17, 58, 0.92)`) cho overlay/toast thay vì `backdrop-filter: blur(...)`.
2. **Tương thích trình duyệt TV đời cũ:** Dùng **Tailwind CSS v3.4** sinh mã màu chuẩn Hex / `rgba(...)` (không phụ thuộc `oklch()` hay `color-mix()` chưa hỗ trợ trên Tizen Chromium cũ).
3. **Focus bằng Remote (D-Pad):** Mọi phần tử tương tác trên TV sử dụng `.sd-focusable` và thuộc tính `data-focused="true"` để luôn nổi bật rõ ràng ở khoảng cách 3m.
4. **Hỗ trợ giảm chuyển động:** Tôn trọng `@media (prefers-reduced-motion: reduce)` trong `theme.css`.

---

## 5. Danh mục thể loại chuẩn (Đúng 5 thể loại)

Không thêm mục `"thêm"`. Danh mục được khóa cứng trong `packages/shared/src/types/category.ts`:

1. `karaoke` — **Karaoke**
2. `all` — **Tất cả**
3. `remix` — **Remix**
4. `vinahouse` — **Vinahouse**
5. `dj` — **DJ**
