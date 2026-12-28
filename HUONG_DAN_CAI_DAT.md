# HƯỚNG DẪN CÀI ĐẶT, TRIỂN KHAI 0 VNĐ & ĐÓNG GÓI SMART TV SAMSUNG — SINGDAT

Tài liệu bàn giao hoàn chỉnh cho hệ thống Karaoke gia đình **SingDat** (`apps/server` + `apps/tv` + `apps/mobile`), tối ưu chạy **100% miễn phí (0 VNĐ)** và cài cố định như ứng dụng thật trên **Smart TV Samsung (Tizen 4.0+)**.

---

## MỤC A — TÀI NGUYÊN CẦN LẤY MIỄN PHÍ (0 VNĐ)

> **Lưu ý:** Nếu chỉ muốn chạy thử ở máy tính cá nhân ngay lập tức, bạn **KHÔNG cần lấy tài nguyên nào** — chỉ cần chạy `npm run dev:server`, `npm run dev:tv` và `npm run dev:mobile` (server tự dùng SQLite cục bộ + 70 bài thật + fallback `yt-search`).
> Khi đưa lên mạng dùng cố định cho cả gia đình, hãy lấy 2 tài nguyên miễn phí sau:

### 1. Lấy `YOUTUBE_API_KEY` (Google Cloud — Miễn phí 10.000 quota/ngày)
1. Truy cập [Google Cloud Console](https://console.cloud.google.com/) và đăng nhập bằng tài khoản Gmail.
2. Tạo Project mới (VD: `SingDat-Karaoke`).
3. Vào menu **APIs & Services → Library**, tìm **YouTube Data API v3** và bấm **Enable**.
4. Vào **APIs & Services → Credentials → + Create Credentials → API Key**.
5. Sao chép chuỗi API Key (dạng `AIzaSy...`).
   *(Khuyến nghị bấm **Edit API key → API restrictions → Restrict key** và chọn chỉ **YouTube Data API v3** để bảo mật).*

### 2. Tạo cơ sở dữ liệu PostgreSQL miễn phí trên Neon (hoặc Supabase)
- **Cách khuyên dùng (Neon Free — vĩnh viễn 0 VNĐ, không tự xóa DB):**
  1. Truy cập [neon.tech](https://neon.tech/) → đăng nhập bằng GitHub/Google.
  2. Bấm **New Project** → đặt tên `singdat` → chọn Region gần Việt Nam (**AWS Singapore `ap-southeast-1`**).
  3. Tại bảng điều khiển, sao chép chuỗi **Connection string** (dạng `postgresql://user:pass@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`).
- **Hoặc Supabase Free:** Tạo project ở Singapore → vào **Project Settings → Database → Connection string (URI)** và copy chuỗi `postgresql://...`.

### 3. Điền biến môi trường vào các file `.env`
Tạo bản sao từ các file `.env.example` có sẵn trong từng ứng dụng:

- **`apps/server/.env`** (sao chép từ `apps/server/.env.example`):
  ```env
  PORT=3001
  CORS_ORIGIN=*
  DATABASE_URL=postgresql://user:pass@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
  YOUTUBE_API_KEY=AIzaSy_DIEN_KEY_CUA_BAN_VAO_DAY
  SEARCH_CACHE_TTL_DAYS=14
  ROOM_RECLAIM_WINDOW_MINUTES=10
  ```
- **`apps/mobile/.env`** (sao chép từ `apps/mobile/.env.example`):
  ```env
  VITE_SERVER_URL=https://singdat-server.onrender.com
  ```
- **`apps/tv/.env`** (sao chép từ `apps/tv/.env.example`, điền trước khi chạy `npm run build:tizen`):
  ```env
  VITE_SERVER_URL=https://singdat-server.onrender.com
  VITE_MOBILE_URL=https://singdat-mobile.vercel.app
  ```

---

## MỤC B — NẠP KHO BÀI HÁT LỚN 0-QUOTA (HÀNG NGHÌN BÀI CHỈ TỐN VÀI QUOTA)

Endpoint `playlistItems.list` chỉ tốn **1 đơn vị quota cho 50 video** (so với 100 quota cho 1 lần search!). Vì vậy chỉ cần tốn chưa tới **50 quota** (0.5% hạn mức/ngày) là bạn đã có kho hàng nghìn bài hát karaoke lưu vĩnh viễn trong DB — từ đó cả nhà tìm bài trên TV/Mobile gần như **0 quota** và tốc độ **< 50ms**.

### Cách thực hiện:
1. Đảm bảo đã điền `YOUTUBE_API_KEY` (và `DATABASE_URL` nếu muốn nạp thẳng lên Neon/Supabase) trong `apps/server/.env`.
2. Mở YouTube, tìm các Playlist Karaoke Việt Nam nổi tiếng (Bolero, Nhạc trẻ, Remix, Vinahouse, DJ Nonstop) và lấy phần **Playlist ID** sau chữ `list=` trên thanh địa chỉ (VD: `https://www.youtube.com/playlist?list=PLxxxxxxxx` → ID là `PLxxxxxxxx`).
3. Nạp trực tiếp bằng dòng lệnh (gán đúng 1 trong 5 thể loại: `karaoke`, `all`, `remix`, `vinahouse`, `dj`):
   ```bash
   npm run seed:playlists -- PLxxxx111:karaoke PLyyyy222:remix PLzzzz333:vinahouse PLwwww444:dj
   ```
   *(Hoặc dán vào biến `YOUTUBE_PLAYLIST_IDS=PLxxxx111:karaoke,PLyyyy222:remix` trong `apps/server/.env` rồi chạy `npm run seed:playlists`.)*
4. Script tự động bỏ qua video bị xóa/riêng tư, tự bỏ dấu tiếng Việt vào cột `normalized_title` và tránh trùng lặp `video_id`.

---

## MỤC C — ĐƯA LÊN MẠNG MIỄN PHÍ (0 VNĐ: RENDER + VERCEL)

Trước tiên, đẩy toàn bộ thư mục dự án `SingDat` lên một repository GitHub cá nhân (Public hoặc Private đều miễn phí).

### 1. Deploy Backend `apps/server` lên Render Free
1. Truy cập [render.com](https://render.com/) → đăng nhập bằng GitHub.
2. Chọn **New + → Blueprint** (Render tự động đọc file [`render.yaml`](./render.yaml) ở thư mục gốc) **hoặc** chọn **New + → Web Service** kết nối repo GitHub với thông số sau:
   - **Root Directory:** để trống (root monorepo)
   - **Region:** `Singapore`
   - **Build Command:** `npm install && npm run build:shared && npm run build:server`
   - **Start Command:** `npm run start -w @singdat/server`
   - **Health Check Path:** `/api/health`
   - **Instance Type:** `Free`
3. Trong mục **Environment Variables** của Render, thêm:
   - `DATABASE_URL` = chuỗi PostgreSQL Neon/Supabase ở Mục A
   - `YOUTUBE_API_KEY` = API Key YouTube ở Mục A
   - `CORS_ORIGIN` = URL của Vercel Mobile (VD: `https://singdat-mobile.vercel.app`, hoặc tạm để `*` rồi siết lại sau; lưu ý server luôn tự động cho phép origin `file://` và `null` của app TV Samsung `.wgt`)
4. Chờ Deploy hoàn tất → kiểm tra `https://<ten-app>.onrender.com/api/health` trả về `{"ok":true,"dbEngine":"postgres",...}` là thành công!
   *(Lưu ý: Render Free tự ngủ sau 15 phút không dùng, nhưng `apps/tv` đã tích hợp sẵn lệnh ping `/api/health` để tự đánh thức ngay khi mở TV).*

### 2. Deploy Mobile Controller `apps/mobile` lên Vercel Free
1. Truy cập [vercel.com](https://vercel.com/) → đăng nhập bằng GitHub → **Add New → Project** → chọn repo `SingDat`.
2. Ở phần cấu hình dự án:
   - **Root Directory:** chọn `apps/mobile` (Vercel sẽ tự đọc file [`apps/mobile/vercel.json`](./apps/mobile/vercel.json) đã có sẵn cấu hình build monorepo và SPA rewrite cho `/room/:code` không bao giờ bị lỗi 404 khi quét QR!).
   - **Environment Variables:** thêm `VITE_SERVER_URL` = `https://<ten-app>.onrender.com` (URL Render ở bước trên, không có dấu `/` ở cuối).
3. Bấm **Deploy** → bạn sẽ nhận được đường dẫn cố định dạng `https://singdat-mobile.vercel.app`.
4. Quay lại Render cập nhật `CORS_ORIGIN=https://singdat-mobile.vercel.app` (tùy chọn để tăng bảo mật).

### 3. Gắn URL thật vào `apps/tv` trước khi đóng gói `.wgt`
1. Tạo file `apps/tv/.env` với 2 dòng URL thật vừa deploy:
   ```env
   VITE_SERVER_URL=https://<ten-app>.onrender.com
   VITE_MOBILE_URL=https://singdat-mobile.vercel.app
   ```
2. Chạy lệnh đóng gói chuẩn Tizen (đã bật `@vitejs/plugin-legacy` hỗ trợ Chrome 56+ / Tizen 4.0+ và `base: './'`):
   ```bash
   npm run build:tizen
   ```
3. Toàn bộ file đóng gói sạch sẽ nằm gọn trong thư mục **`apps/tv/tizen-package/`** (gồm `index.html`, `assets/*` legacy, `config.xml`, `icon.png` 512×512).

---

## MỤC D — CÀI PHẦN MỀM `SingDat.wgt` CỐ ĐỊNH VÀO SMART TV SAMSUNG

### 1. Cài Tizen Studio trên máy tính Windows/Mac
1. Tải và cài đặt **Tizen Studio with IDE** từ [developer.tizen.org](https://developer.tizen.org/development/tizen-studio/download).
2. Mở **Package Manager** (đi kèm Tizen Studio):
   - Tab **Main SDK:** cài **TV Extensions** (chọn phiên bản tương ứng hoặc mới nhất, hỗ trợ Tizen 4.0 trở lên).
   - Tab **Extension SDK:** bấm mở rộng **Extras** → cài **Samsung Certificate Extension** và **Samsung TV Extensions**.

### 2. Bật Developer Mode trên Smart TV Samsung (Bấm `1 2 3 4 5`)
1. Đảm bảo **TV Samsung và máy tính đang kết nối chung 1 mạng Wi-Fi / LAN**.
2. Trên TV, mở mục **Apps (Ứng dụng)**.
3. Dùng Remote bấm lần lượt 5 phím số: **`1` `2` `3` `4` `5`** (nếu TV dùng remote ít phím không có bàn phím số, bấm nút `123` để mở bàn phím số ảo rồi chọn `1 2 3 4 5`).
4. Cửa sổ **Developer Mode** hiện lên:
   - Gạt **Developer mode** sang **ON**.
   - Ô **Host PC IP**: nhập địa chỉ IP nội bộ của máy tính bạn (VD: `192.168.1.105` — xem trên Windows bằng lệnh `ipconfig`).
   - Bấm **OK** → **Tắt hẳn TV** (giữ nút nguồn hoặc rút điện 10 giây) rồi bật lại để TV kích hoạt chế độ nhà phát triển.

### 3. Kết nối TV và tạo chứng chỉ Samsung gắn DUID TV
1. Mở **Tizen Studio → Tools → Device Manager**.
2. Bấm biểu tượng **Remote Device Manager** → **+ (Add)** → nhập tên (VD: `SamsungTV`) và địa chỉ IP của TV (xem trong *Cài đặt TV → Tổng quát → Mạng → Trạng thái mạng*) → bật nút **Connection ON**.
3. Khi TV kết nối thành công, chuột phải vào tên TV trong Device Manager chọn **DUID** → sao chép mã **DUID** của TV.
4. Vào **Tools → Certificate Manager**:
   - Bấm **+** → chọn **Samsung** → chọn **TV**.
   - Đặt tên Profile (VD: `SingDatCert`) → đăng nhập tài khoản **Samsung Account** miễn phí để tạo Author Certificate.
   - Ở bước **Distributor Certificate**, chọn mức **Public**, dán mã **DUID** của TV vừa copy vào danh sách thiết bị được phép cài → bấm **Finish**.

### 4. Đóng gói `SingDat.wgt` và đẩy trực tiếp lên TV qua Wi-Fi
1. Trong Tizen Studio: chọn **File → New → Tizen Project → Template → TV → Web Application → Basic Project** → đặt tên `SingDat` → **Finish**.
2. Mở thư mục project `SingDat` trên ổ cứng, **xóa toàn bộ file mẫu bên trong** rồi **copy toàn bộ nội dung trong `apps/tv/tizen-package/`** dán đè vào đó (giữ nguyên `index.html`, `config.xml`, `icon.png`, `assets/`).
3. Trong Tizen Studio, chuột phải vào project `SingDat` → **Refresh (F5)**.
4. Chuột phải vào project `SingDat` → **Build Signed Package** (xuất ra file `SingDat.wgt` đã ký chứng chỉ DUID).
5. Chuột phải vào project `SingDat` → **Run As → Tizen Web Application** → ứng dụng **SingDat** sẽ tự động cài qua Wi-Fi và mở thẳng lên màn hình TV!
6. Sau khi cài xong, vào mục **Apps** trên TV → tìm icon **SingDat** → giữ nút OK chọn **Add to Home (Thêm vào màn hình chính)** để cả nhà mở hát bằng 1 bấm.

> **LƯU Ý QUAN TRỌNG ĐỂ KHÔNG BỊ MẤT APP:**
> - **KHÔNG TẮT Developer Mode** trên TV Samsung sau khi cài xong — nếu tắt Developer Mode (hoặc Reset Smart Hub), TV Samsung sẽ tự động gỡ các ứng dụng cài ngoài (sideload `.wgt`).
> - Để nguyên Developer Mode ở trạng thái **ON** là ứng dụng **SingDat** sẽ nằm cố định lâu dài trên màn hình chính TV, không cần bật máy tính nữa!
