import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TV_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(TV_ROOT, 'dist');
const TIZEN_ASSETS_DIR = path.join(TV_ROOT, 'tizen');
const OUTPUT_DIR = path.join(TV_ROOT, 'tizen-package');

/**
 * Chuẩn hóa CSS biên dịch cho Tizen 4.0 / 5.5 (Chromium 56–69 trên Samsung UA55TU8100):
 * 1. Đổi toàn bộ cú pháp màu `rgb(R G B / A)` của Tailwind sang `rgba(R, G, B, A)` chuẩn cũ
 *    để không bị rớt về nền trắng đục mặc định của thẻ <button>.
 * 2. Gỡ `:focus-visible` khỏi danh sách selector ngăn cách bởi dấu phẩy để Chromium 69
 *    không bỏ qua cả luật `[data-focused=true]`.
 */
function sanitizeCssForTizenLegacy(css) {
  let out = css.replace(
    /rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/\s*([^)]+)\)/g,
    'rgba($1,$2,$3,$4)',
  );
  out = out.replace(/,[^,{}]*:focus-visible(?:::?after)?/g, '');
  return out;
}

if (!existsSync(DIST_DIR)) {
  console.error('[build:tizen] Không tìm thấy thư mục dist/. Hãy chạy `npm run build` trước.');
  process.exit(1);
}

const configXmlPath = path.join(TIZEN_ASSETS_DIR, 'config.xml');
const iconPngPath = path.join(TIZEN_ASSETS_DIR, 'icon.png');

if (!existsSync(configXmlPath)) {
  console.error('[build:tizen] Thiếu file apps/tv/tizen/config.xml.');
  process.exit(1);
}
if (!existsSync(iconPngPath)) {
  console.error('[build:tizen] Thiếu file apps/tv/tizen/icon.png.');
  process.exit(1);
}

rmSync(OUTPUT_DIR, { recursive: true, force: true });
mkdirSync(OUTPUT_DIR, { recursive: true });

// 1. Copy toàn bộ mã nguồn đã build (bao gồm bundle legacy Chrome 56+ & đường dẫn tương đối ./)
cpSync(DIST_DIR, OUTPUT_DIR, { recursive: true });

// 2. Vá CSS tương thích 100% Samsung Tizen 4.0 / 5.5 (Chromium 56–69)
const assetsDir = path.join(OUTPUT_DIR, 'assets');
if (existsSync(assetsDir)) {
  for (const fileName of readdirSync(assetsDir)) {
    if (!fileName.endsWith('.css')) continue;
    const cssPath = path.join(assetsDir, fileName);
    const original = readFileSync(cssPath, 'utf8');
    const sanitized = sanitizeCssForTizenLegacy(original);
    writeFileSync(cssPath, sanitized, 'utf8');
  }
}

// 3. Copy config.xml & icon.png chuẩn Samsung Tizen TV
cpSync(configXmlPath, path.join(OUTPUT_DIR, 'config.xml'));
cpSync(iconPngPath, path.join(OUTPUT_DIR, 'icon.png'));

console.info(`[build:tizen] Đóng gói thành công thư mục sẵn sàng cho Tizen Studio: ${OUTPUT_DIR}`);
console.info('[build:tizen] Mở thư mục này trong Tizen Studio -> Build Signed Package để xuất SingDat.wgt.');
