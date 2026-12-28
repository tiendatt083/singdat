# SINGDAT — LỘ TRÌNH 6 BƯỚC XÂY DỰNG ỨNG DỤNG KARAOKE GIA ĐÌNH

Danh sách kiểm tra (checklist) chi tiết cho toàn bộ 6 bước. Mỗi bước hoàn tất và qua kiểm thử sẽ được đánh dấu `[x]`.

---

## Bước 1/6 — Khởi tạo Monorepo, Design System & Checklist
- [x] Khởi tạo Monorepo dùng npm workspaces (`packages/shared`, `apps/tv`, `apps/mobile`, `apps/server`)
- [x] Khởi tạo `@singdat/shared` gồm:
  - [x] `Category = 'karaoke' | 'all' | 'remix' | 'vinahouse' | 'dj'` (đúng 5 thể loại, không có `thêm`)
  - [x] Types `Song`, `QueueItem`, `PlayerState`, `RoomState`
  - [x] Định nghĩa đầy đủ tên & payload Socket.IO (`room:create`, `room:reclaim`, `room:join`, `cmd:queue`, `cmd:control`, `state:sync`)
  - [x] Hàm bỏ dấu tiếng Việt `normalizeVietnamese()` + helper tìm kiếm không dấu
  - [x] `design-tokens.ts`, `theme.css`, và `tailwind-preset.ts` dùng chung cho TV & Mobile
- [x] Tạo `DESIGN_SYSTEM.md` khóa chuẩn Dark Karaoke Neon, font `Be Vietnam Pro`, thang chữ TV/Mobile và chuẩn chuyển động GPU-only 60fps (`transform` & `opacity`)
- [x] Đồng bộ Tailwind CSS preset & `theme.css` vào `apps/tv` (kèm Zustand store nền) và `apps/mobile`
- [x] Khởi tạo bộ khung `apps/server` (Express + Socket.IO typed)
- [x] Tạo `TASKS.md` chi tiết cho cả 6 bước
- [x] Cài đặt dependencies toàn workspace và chạy `npm run typecheck` đạt 0 lỗi

---

## Bước 2/6 — Backend Server (`apps/server`) — Kho Nhạc 0-Quota & Socket.IO 6 Số
- [x] Xây dựng tầng DB linh hoạt tự động nhận `DATABASE_URL` (PostgreSQL Neon/Supabase) hoặc tự fallback sang **SQLite cục bộ** (`node:sqlite`), tạo đủ 2 bảng `songs` và `search_cache`
- [x] Tạo dữ liệu seed gồm **70 bài karaoke YouTube thật đã xác thực phát được** rải đều cả 5 tab (`karaoke`, `all`, `remix`, `vinahouse`, `dj`) + CLI `npm run seed`
- [x] Tạo script CLI `npm run seed:playlists` dùng `playlistItems.list` (1 quota / 50 video) để nạp hàng nghìn bài từ danh sách Playlist ID
- [x] Triển khai API tìm kiếm 2 tầng 0-quota: `GET /api/songs/recommended`, `GET /api/songs/search` (Tầng 1 < 50ms + `canFetchMoreFromYoutube`), và `GET /api/songs/search-youtube` (Tầng 2 read-through cache 14 ngày + YouTube Data API v3 + fallback `yt-search`)
- [x] Triển khai Socket.IO quản lý phòng 6 chữ số lưu RAM: `room:create`, `room:reclaim` (giữ 10 phút), `room:join` (nhiều điện thoại + lỗi tiếng Việt rõ ràng), chuyển tiếp `cmd:queue` / `cmd:control` và broadcast `state:sync`
- [x] Tạo endpoint `GET /api/health` (ping đánh thức Render) và file `apps/server/.env.example` giải thích rõ từng biến môi trường
- [x] Kiểm thử `typecheck`, `build`, seed DB cục bộ, toàn bộ REST API và luồng Socket.IO 6 số đạt 100% pass

---

## Bước 3/6 — Lõi Smart TV (`apps/tv`) — Trình Phát YouTube Sạch, Store Master & Socket Bridge
- [x] Xây dựng kho trạng thái Master `useKaraokeStore.ts` (Zustand) với đầy đủ state (`currentSong`, `queue`, `isPlaying`, `volume`, `isFullscreen`, `currentTime`, `duration`, `activeCategory`, `searchQuery`, `rightPanelMode`, `toastMessage`) và actions (`enqueueSong`, `prioritizeSong`, `removeFromQueue`, `nextSong`, `togglePlay`, `replaySong`, `changeVolume` hỗ trợ an toàn `tizen.tvaudiocontrol`, `toggleFullscreen`, `toggleQueuePanel`)
- [x] Lưu tạm & khôi phục an toàn `queue` và `volume` qua `localStorage` để không mất dữ liệu khi tải lại trang
- [x] Xây dựng `CleanYouTubePlayer.tsx` Persistent Player (đúng 1 instance YouTube IFrame API không unmount khi `Thu phóng`), ẩn 100% UI YouTube (`controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, rel: 0, modestbranding: 1, playsinline: 1`, `pointer-events: none`, lớp khiên chặn tương tác, `overflow-hidden` + `scale-[1.04]`)
- [x] Hoàn thiện Custom Pause Overlay (che kín đề xuất YouTube), Idle State mang thương hiệu SingDat, tự chuyển bài khi `ENDED` hoặc sau 2 giây khi `onError`, hiệu ứng FLIP GPU `280ms` cho `Thu phóng` và nhắc nhỏ `opacity-60` tự ẩn sau 5 giây kèm phím `Back`/`Esc`
- [x] Xây dựng `tvSocketBridge.ts` tách rời store: ping `GET /api/health` đánh thức Render, tự `room:reclaim` / `room:create` mã 6 số, nhận `cmd:queue` & `cmd:control` vào store, subscribe gửi `state:sync` có throttle 150ms và fallback `offline` im lặng tuyệt đối
- [x] Tạo màn hình kiểm thử tạm trong `App.tsx`, chạy kiểm thử tự động Store + Socket Bridge + `typecheck` & `build` đạt 0 lỗi

---

## Bước 4/6 — Hoàn Thiện Giao Diện Smart TV (`apps/tv`) — Bố Cục SingDat & Điều Khiển Remote
- [x] Xây dựng Thanh trên cùng (`TopBar.tsx`): Logo **SingDat** (Cyan/Magenta), dòng *"Đang phát: ..."* tự chạy marquee khi tràn chiều rộng, thanh âm lượng mini và nút **Kết nối điện thoại (QR)** kèm chấm trạng thái xanh/xám + mã phòng 6 số thu gọn
- [x] Xây dựng `QrModal.tsx` sinh mã QR sắc nét quét được từ 2–3m, đường link web, mã phòng 6 chữ số cỡ lớn và số lượng điện thoại đang kết nối (không dùng `backdrop-blur` nặng)
- [x] Xây dựng Cột trái (~55% — `SongBrowserPanel.tsx`): Đúng 5 tab theo thứ tự (`Karaoke`, `All`, `REMIX`, `Vinahouse`, `DJ`, không có `Thêm`), lưới 6 bài 3×2 tỷ lệ 16:9, tìm kiếm liên tục debounce `220ms`, nút *"Tìm thêm trên YouTube cho '[từ khóa]'"* khi `canFetchMoreFromYoutube === true` kèm skeleton loading, và phân trang `Trang X / Y`
- [x] Xây dựng Cột phải (~45%): Nửa trên gắn `CleanYouTubePlayer` Persistent Mini-player; nửa dưới chuyển đổi mượt `220ms` giữa `VirtualKeyboard.tsx` (QWERTY đầy đủ `Q-P`, `A-L`, `Z-M`, `123/ABC`, `⌫`, `Cách`, nút `Xóa`) và `QueuePanel.tsx` (danh sách `Đã chọn` với số thứ tự, thumbnail nhỏ, nút `Ưu tiên` và `Xóa`)
- [x] Xây dựng Thanh điều khiển đáy (`BottomControlBar.tsx`) gồm **đúng 7 nút**: `Giảm âm`, `Dừng`/`Tiếp tục`, `Tăng âm`, `Phát lại`, `Qua bài`, `Thu phóng`, `Đã chọn` (kèm badge Magenta `#EC4899`)
- [x] Xây dựng điều hướng Remote TV Samsung (`useSpatialNavigation.ts`): Spatial Navigation 5 vùng bằng D-Pad + `Enter`, chuỗi ưu tiên phím `Back` (Tizen `10009` / `Escape`: Đóng Modal QR → Thu nhỏ Fullscreen → Về bàn phím) và đăng ký phím cứng an toàn qua `tizen.tvinputdevice.registerKey`
- [x] Kiểm thử `typecheck`, `build` toàn workspace và xác minh toàn bộ tiêu chí Bước 4 đạt 100% pass

---

## Bước 5/6 — Web Điều Khiển Điện Thoại (`apps/mobile` — SingDat Remote)
- [x] Xây dựng màn hình vào phòng (`JoinRoomScreen.tsx`) hỗ trợ cả `/room/:roomCode` (quét QR vào thẳng phòng) và trang gốc `/` nhập mã phòng 6 chữ số (6 ô số tách rời mở bàn phím số `inputMode="numeric"`, hỗ trợ dán 6 số), báo lỗi tiếng Việt rõ ràng và tự lưu `sessionStorage` khôi phục khi mở khóa màn hình
- [x] Đồng bộ đường dẫn QR trên `apps/tv` (`QrModal.tsx`) sang chuẩn `/room/:roomCode`
- [x] Xây dựng Header dính (`MobileHeader.tsx`) với logo SingDat, mã phòng 6 số, trạng thái kết nối trực tiếp & nút đổi phòng, cùng thẻ *"Đang phát trên TV"* (`NowPlayingCard.tsx`) đồng bộ thumbnail, tên bài và mức âm lượng `volume%`
- [x] Xây dựng tìm kiếm tức thì (`MobileSongBrowser.tsx`) dùng bàn phím gốc điện thoại (nút `Xóa`, debounce `220ms`), đúng 5 tab cuộn ngang (`Karaoke`, `All`, `REMIX`, `Vinahouse`, `DJ`), nút *"Tìm thêm trên YouTube"* khi `< 6` kết quả, và mỗi bài có đủ 2 nút **`Chọn bài`** (Cyan) & **`Ưu tiên`** (Magenta)
- [x] Xây dựng Thanh điều khiển đáy cố định (`MobileBottomBar.tsx`) khớp 1-1 với 7 nút TV (`Giảm âm`, `Dừng`/`Tiếp tục`, `Tăng âm`, `Phát lại`, `Qua bài`, `Thu phóng`, `Đã chọn` kèm badge Magenta `#EC4899`) và Bottom Sheet hàng đợi trượt mượt `220ms` (`QueueBottomSheet.tsx`) cho phép bấm `Ưu tiên` / `Xóa`
- [x] Kiểm thử build `apps/mobile` 0 lỗi, đối chiếu đồng nhất 100% `DESIGN_SYSTEM.md` với TV và test đồng bộ thời gian thực 2 chiều giữa TV + 2 Mobile đạt 100% pass

---

## Bước 6/6 — Đóng Gói Tizen (`.wgt`), Kiểm Thử Toàn Diện & Bàn Giao 0 VNĐ
- [x] Cấu hình `@vitejs/plugin-legacy` (Chrome 56+ / Tizen 4.0–5.5+) và `base: './'` trong `apps/tv/vite.config.ts` để gói `.wgt` chạy cục bộ không lỗi đường dẫn
- [x] Tạo `apps/tv/tizen/config.xml` (SingDat, `1920x1080`, đủ quyền `internet`, `tv.inputdevice`, `volume.set`, `access origin="*"`) và icon `apps/tv/tizen/icon.png` (512×512 đồng bộ Dark Karaoke Neon)
- [x] Thêm script `npm run build:tizen` xuất gói sạch vào `apps/tv/tizen-package/` sẵn sàng cho Tizen Studio đóng `SingDat.wgt`
- [x] Tạo cấu hình deploy 0 VNĐ: `apps/mobile/vercel.json` (SPA rewrite `/room/:code`) và `render.yaml` cho `apps/server`; nâng cấp CORS server cho phép `apps/mobile`, `localhost` và origin `file://` / `null` của TV Samsung `.wgt`
- [x] Rà soát QA toàn diện 6 bước (fix `origin` YouTube IFrame & thay `AbortSignal.timeout` tương thích Chrome 56+ trên Tizen, xác nhận 0 `TODO`, 5 tab, 7 nút, 0 `backdrop-blur` trên TV, 0 lỗi `typecheck` & `build` toàn monorepo)
- [x] Xuất tài liệu bàn giao chi tiết `HUONG_DAN_CAI_DAT.md` đủ 4 mục (A: Tài nguyên miễn phí, B: Nạp playlist 0-quota, C: Deploy Render + Vercel, D: Cài `SingDat.wgt` cố định lên Smart TV Samsung)
