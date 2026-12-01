# AGENTS.md – Hướng dẫn cho trợ lý AI (Copilot, Antigravity, Claude, Cursor…)

> Đọc hết file này trước khi sửa code. File mô tả dự án FOCUSLY, quy ước viết code, cách kiểm tra, cách deploy và phát hành.
> Người phụ trách dự án dùng **Windows + PowerShell**, giao tiếp bằng **tiếng Việt**.

---

## 0. Quy tắc bắt buộc

1. **Phân vân thì HỎI TRƯỚC, đừng đoán.** Dừng lại và hỏi người dùng khi:
   - yêu cầu mơ hồ, có nhiều cách hiểu, hoặc thiếu thông tin (VD: "sửa lỗi UI" mà không rõ màn nào, app hay web);
   - thay đổi ảnh hưởng dữ liệu người dùng (xoá dữ liệu, đổi schema MongoDB, migration);
   - phải chọn giữa nhiều hướng làm có đánh đổi lớn (thư viện mới, đổi kiến trúc, tốn phí);
   - cần đụng tới secrets, tài khoản, cấu hình Render/Vercel/Firebase/GitHub;
   - định xoá file, đổi tên hàng loạt, hoặc sửa thứ người dùng không nhắc tới.
   Hỏi ngắn gọn, đưa sẵn 2–3 lựa chọn và lựa chọn bạn đề xuất.
2. **Không tự chạy `git commit` / `git push` / tag / phát hành.** Sửa code xong, chỉ **viết sẵn lệnh** cho người dùng tự chạy (xem mục 6).
3. **Không bao giờ commit secrets**: `.env`, `google-services.json`, file service account Firebase (`*.json` tải từ Firebase), keystore Android (`*.keystore`, `*.jks`), `extension/*.pem`. Biến môi trường chỉ ghi **tên**, không ghi giá trị.
4. Trả lời người dùng bằng **tiếng Việt**, dễ hiểu, không thuật ngữ thừa.
5. Lệnh đưa cho người dùng phải chạy được trên **Windows PowerShell 5**: **không dùng `&&`**, mỗi lệnh một dòng.
6. Làm xong phải **tự kiểm tra** (mục 4) rồi mới báo xong; nói rõ phần nào đã kiểm tra, phần nào chưa (VD: chưa chạy thử trên điện thoại).

---

## 1. Dự án là gì

**FOCUSLY** – nền tảng quản lý học tập & giữ tập trung cho học sinh, sinh viên. Monorepo TypeScript, 4 phần dùng chung một tài khoản và đồng bộ realtime:

| Thư mục | Công nghệ | Chạy ở đâu (production) |
|---|---|---|
| `backend/` | Node.js 22 + Express + TypeScript + MongoDB (Mongoose) + Socket.IO + Zod | **Render** (gói free) – `https://focusly-api-ef5a.onrender.com` |
| `web/` | Next.js 15 (App Router) + React 19 + Zustand, CSS thuần | **Vercel** – `https://focusly-nu-sage.vercel.app` |
| `mobile/` | React Native CLI (Android), React Navigation 7, Zustand, OP-SQLite (offline), Firebase Messaging | APK trên **GitHub Releases** (`vothituongvy/FOCUSLY`) |
| `extension/` | Chrome Extension Manifest V3 + TypeScript (Focus Shield chặn web) | File zip trên GitHub Release tag `extension` |

Database: **MongoDB Atlas** (M0). Ảnh/file: **Cloudinary**. Thông báo đẩy: **Firebase Cloud Messaging**. AI: Groq / Gemini / Anthropic (tuỳ biến môi trường) + **FOCUSLY Brain** (bộ trả lời nội bộ không cần API).

Tính năng chính: Kế hoạch & nhiệm vụ (lặp lại, nhắc giờ), Phiên tập trung (Pomodoro), **Focus Shield** (Thường / Nghiêm ngặt – ghim app Android, khoá tab bằng extension), Nhật ký phân tâm, Tài liệu, Flashcard (SM-2), Quiz, Ôn thi, Trợ lý AI, Trò chơi ôn bài, Bạn bè – xếp hạng, Tin nhắn 1-1 & nhóm (ảnh, icon, chuyển tiếp, thu hồi, chặn), Phòng học chung, Lớp học, Thư viện cộng đồng, Báo cáo tuần, Góp ý & báo lỗi, trang Quản trị (admin), chế độ Sáng/Tối.

Tài liệu thêm: `README.md`, `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/DATABASE.md`, `docs/DEPLOYMENT.md`, `CHANGELOG.md`.

---

## 2. Cấu trúc thư mục quan trọng

```
backend/src/
  app.ts                 # khai báo route, middleware, /health, /ping
  config/env.ts          # đọc biến môi trường
  models/                # Mongoose: User, Learning (Task…), Learn (Deck, Card, Quiz), Social (Friend, Block, Chat, ChatMessage, Feedback, AppMeta…)
  routes/*.routes.ts     # REST API dưới /api/... (crud.routes.ts dùng chung cho các entity đồng bộ)
  services/              # scheduler.ts (chạy mỗi phút: nhắc học, nhiệm vụ lặp lại), notifications.ts (in-app + FCM),
                         # entities.ts (định nghĩa entity đồng bộ + nhiệm vụ lặp lại), latestRelease.ts, releaseWatch.ts,
                         # brain/ (FOCUSLY Brain: assistant.ts, appGuide.ts – AI hướng dẫn cách dùng app)
  data/appGuide.json     # sinh từ web/src/lib/guide.ts – KHÔNG sửa tay (xem mục 3.5)
web/src/
  app/(app)/<trang>/page.tsx   # mỗi trang; app/(app)/layout.tsx = khung có thanh bên
  app/*.css              # globals.css, shell.css, responsive.css, guide.css (biến màu CSS, có chế độ tối)
  components/            # ui.tsx, Sidebar, Topbar, DialogHost, focus/, games/…
  lib/                   # api.ts, i18n.ts + i18n-en.json, dialog.ts, theme.ts, guide.ts, nav.ts, games.ts…
mobile/src/
  navigation/RootNavigator.tsx, types.ts, links.ts   # tab + stack, mở màn theo đường dẫn từ thông báo
  screens/*.tsx          # các màn hình
  components/            # ui.tsx, AppText.tsx, Dialog.tsx, ChatHead.tsx, Icon.tsx…
  theme.ts               # màu sáng/tối (colors), i18n.ts + i18n-en.json, config.ts (URL, APP_VERSION)
mobile/android/app/src/main/java/com/focuslymobile/  # native module Kotlin (FocusLock, Notify, ChatHeads, Media…)
mobile/native-android/   # BẢN SAO các file .kt (setup.ps1 chép vào android/) – sửa .kt thì sửa CẢ HAI nơi
mobile/release.ps1       # script phát hành APK
extension/src/           # background.ts, popup.ts, blocked.ts; extension/static/ = manifest, html, css
scripts/sync-app-guide.cjs
```

---

## 3. Quy ước viết code

### 3.1 Chung
- TypeScript strict. Comment và chuỗi giao diện viết **tiếng Việt có dấu**.
- Giữ phong cách code xung quanh (Prettier: 2 dấu cách, nháy đơn, dòng dài ~160–200 ký tự).
- Thay đổi nhỏ, đúng chỗ; không định dạng lại cả file, không đổi tên hàng loạt khi không được yêu cầu.

### 3.2 Đa ngôn ngữ (Việt – Anh) – **bắt buộc**
- Mọi chữ hiển thị bọc bằng `tr('Chuỗi tiếng Việt', ...tham số {0} {1})`.
- Thêm bản dịch tiếng Anh vào **cả hai** file: `web/src/lib/i18n-en.json` và `mobile/src/i18n-en.json` (key = chuỗi tiếng Việt nguyên văn). Giữ định dạng JSON thụt lề 1 dấu cách.
- Chuỗi tiếng Anh nên ngắn – nút và nhãn tab trên điện thoại hẹp.

### 3.3 Web (Next.js)
- File `page.tsx` **chỉ được `export default`** (và các trường Next cho phép). Hằng số/hàm dùng chung đặt trong `lib/` – export thêm sẽ làm **build Vercel lỗi**.
- Hộp thoại: dùng `uiConfirm` / `uiPrompt` / `uiAlert` trong `lib/dialog.ts` – **không** dùng `confirm()`, `prompt()`, `alert()` của trình duyệt.
- Màu: dùng biến CSS (`var(--ink)`, `var(--paper)`, `var(--marker)`, `var(--on-marker)`, `var(--on-ink)`, `var(--surface-2)`…) để chế độ tối hoạt động; không viết cứng `#fff`. Chữ trên nền vàng `--marker` dùng `--on-marker`; chữ trên nền `--ink` dùng `--on-ink`.
- Gọi API qua `get/post/patch/del` trong `lib/api.ts`; dữ liệu trang dùng `useResource`.

### 3.4 Mobile (React Native)
- `Text`, `TextInput` lấy từ `components/AppText` (không import thẳng từ `react-native`) – đã sửa lỗi rớt chữ trên Xiaomi/OPPO.
- Hộp thoại: `showAlert(title, message, buttons)` trong `components/Dialog.tsx` – **không** dùng `Alert.alert`.
- Màu: chỉ dùng `colors.*` trong `theme.ts` (có bản sáng/tối). Chữ trên nền `colors.marker` dùng `colors.onMarker`; chữ trên nền `colors.text` dùng `colors.onText`.
- Hermes: **không** dùng regex Unicode `\p{…}` và không dựa vào `String.prototype.normalize`. React Native không còn `Clipboard` sẵn → dùng `copyText` trong `src/media.ts`.
- Màn mới: thêm vào `navigation/types.ts` (`AppStackParams`) và đăng ký trong `RootNavigator.tsx`; đường dẫn từ thông báo xử lý trong `navigation/links.ts`.
- Native module Kotlin mới: thêm vào `FocusLockPackage.kt`, và chép file `.kt` sang `mobile/native-android/`.
- Kiểm tra lại các thứ có trên cả hai nền tảng: tính năng mới thường phải làm **cả web và app**.

### 3.4b Trò chơi
- Logic thuần của trò chơi mini nằm ở `web/src/lib/minigames.ts`, bản sao **y hệt** ở `mobile/src/minigames.ts` – sửa một nơi thì chép sang nơi kia.
- Focus Garden: API `backend/src/routes/garden.routes.ts` (hạt giống = phiên hoàn thành ≥ 20 phút; cây lớn theo phút học sau khi trồng, không héo).

### 3.5 Trang Hướng dẫn & Trợ lý AI
- Nội dung "Hướng dẫn sử dụng" nằm ở `web/src/lib/guide.ts` và `mobile/src/guide.ts` (song ngữ, giữ hai file khớp nhau).
- Có tính năng mới / đổi cách dùng → cập nhật hai file guide, rồi chạy `node scripts/sync-app-guide.cjs` để Trợ lý AI biết.

### 3.6 Backend
- Validate mọi input bằng Zod (`parse(schema, req.body)`), lỗi dùng `badRequest / forbidden / notFound` trong `utils/http.ts`, bọc handler bằng `ah()`.
- Đổi dữ liệu người dùng → phát realtime (`notifyChange`, `emitToUser`) để web và app cập nhật ngay.
- Thông báo: `notify()` (lưu trong app + đẩy FCM), `urgent: true` cho nhắc giờ học (bỏ qua giờ yên lặng).
- Quyền admin xác định bằng biến `ADMIN_EMAILS` (`isAdmin`, `requireAdmin` trong `routes/admin.routes.ts`).

---

## 4. Kiểm tra trước khi báo xong

Chạy từ thư mục gốc (mỗi dòng một lệnh):

```powershell
cd backend
npm run typecheck
npm test
cd ..\web
npm run typecheck
cd ..\mobile
npx tsc --noEmit
cd ..\extension
npm run build
```

- Sửa Kotlin: không biên dịch được nếu không có Android SDK – báo người dùng build thử (`cd mobile\android` rồi `.\gradlew assembleRelease`) và gửi lỗi nếu có.
- Kiểm tra mọi chuỗi `tr('…')` mới đều có trong cả hai file `i18n-en.json`.

---

## 5. Chạy thử trên máy

```powershell
docker compose up -d            # MongoDB local (hoặc dùng Atlas)
cd backend
copy .env.example .env          # rồi điền giá trị
npm install
npm run seed                    # tài khoản demo: demo@focusly.app / Focusly123
npm run dev                     # http://localhost:4000
```
Web: `cd web` → `copy .env.example .env.local` → `npm install` → `npm run dev` (http://localhost:3000).
Mobile: xem `mobile/README.md` (Android Studio, `npx react-native run-android`; emulator gọi backend qua `http://10.0.2.2:4000`).

---

## 6. Commit, deploy và phát hành

### 6.1 Commit
- AI **không tự chạy** git. Cuối mỗi việc, đưa người dùng đoạn lệnh PowerShell, ví dụ:

```powershell
cd D:\FOCUSLY\FOCUSLY
git add -A
git commit -m "feat(chat): gửi ảnh trong tin nhắn"
git push
```
- Message tiếng Việt, theo dạng `loại(phạm vi): mô tả` – loại: `feat`, `fix`, `chore`, `docs`, `refactor`, `ci`.
- Nhánh chính: `main`.

### 6.2 Deploy backend + web (tự động)
- `git push` lên `main` → **Render** tự build backend (`render.yaml`), **Vercel** tự build web (thư mục `web`). Mất vài phút.
- Biến môi trường đặt trên dashboard Render / Vercel (không nằm trong code):
  - Backend (Render): `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_EXTENSION_SECRET`, `CORS_ORIGINS`, `WEB_URL`, `PUBLIC_API_URL`, `GOOGLE_CLIENT_IDS`, `ADMIN_EMAILS`, `FIREBASE_SERVICE_ACCOUNT_BASE64`, `CLOUDINARY_*`, `RESEND_API_KEY` + `MAIL_FROM` (gửi email qua HTTPS API; `onboarding@resend.dev` giới hạn người nhận, gửi cho mọi người cần xác minh domain), `BREVO_API_KEY` (dự phòng) hoặc `SMTP_*`, `AI_PROVIDER`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `AI_MODEL`, `AI_MAX_REQUESTS_PER_HOUR`, `ENABLE_SCHEDULER`, `SENTRY_DSN`, `GITHUB_REPO`, `GITHUB_TOKEN` (tuỳ chọn).
  - Web (Vercel): `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_EXTENSION_ID`, `NEXT_PUBLIC_SENTRY_DSN` (tuỳ chọn), `NEXT_PUBLIC_EXTENSION_STORE_URL` / `NEXT_PUBLIC_EXTENSION_EDGE_URL` (tuỳ chọn).
- Render free ngủ sau ~15 phút: đã có job **cron-job.org** gọi `/ping` (hoặc `/health`) mỗi 10 phút để bộ nhắc chạy đúng giờ. Đừng xoá các route này.
- Đổi schema/index MongoDB: build trên Render tự chạy `npm run db:indexes`.

### 6.3 Phát hành app Android – **cách chính thức: `mobile/release.ps1`**
```powershell
cd D:\FOCUSLY\FOCUSLY\mobile
.\release.ps1 1.0.29 "Ghi chú ngắn về bản mới"
```
Script tự: tăng `versionCode` + đặt `versionName` (`android/app/build.gradle`) và `APP_VERSION` (`src/config.ts`) → build APK đã ký → commit `chore(mobile): phát hành bản X` → tag `vX.Y.Z` → push → tạo GitHub Release đính kèm **`app-release.apk`** (cần GitHub CLI `gh`; không có thì script mở trang Release để làm tay).

Lưu ý:
- **Commit + push phần code trước**, rồi mới chạy `release.ps1` (script chỉ `git add mobile`).
- Số phiên bản phải **lớn hơn** bản mới nhất trên GitHub Releases (xem tag mới nhất: `git tag --sort=-creatordate`).
- File đính kèm **phải tên `app-release.apk`** – link tải trong app/web là `.../releases/latest/download/app-release.apk`.
- Đăng tay thì kiểm tra file trước khi đăng: `Get-Content android\app\build\outputs\apk\release\output-metadata.json | Select-String version` phải ra đúng `versionCode`/`versionName` mới (đã từng đăng nhầm APK bản cũ).
- `.github/workflows/android-release.yml` cũng chạy khi đẩy tag `v*.*.*` (cần 4 secret `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`). Nó phải ký **cùng keystore** với APK build trên máy, nếu không người dùng không cài đè được. Khi sửa workflow này, hỏi người dùng trước.
- Sau khi Release lên, máy chủ tự báo "Có bản mới" cho mọi người dùng trong ~15 phút (`services/releaseWatch.ts`).

### 6.4 Phát hành extension
```powershell
cd D:\FOCUSLY\FOCUSLY\extension
npm run build
```
- Tăng `version` trong `extension/static/manifest.json` trước khi build.
- Đóng gói nội dung thư mục `extension/dist/` thành `focusly-extension.zip` (file zip nằm trong `.gitignore`), tải lên GitHub Release có tag **`extension`** (thay file cũ) – nút "Tải extension" trên web lấy file từ đó.
- Người đang dùng bản giải nén: vào `chrome://extensions` → bấm tải lại.

---

## 7. Những điều nên biết thêm

- Nhiệm vụ lặp lại (hằng ngày/tuần/tháng): bộ nhắc tự dời `remindAt` sang lần kế tiếp (`services/scheduler.ts` + `nextReminder` trong `services/entities.ts`).
- Focus Shield (web): Thường = Block List hiện trang nhắc có nút "Vẫn vào" (5 phút, ghi phân tâm; giờ nghỉ "Vào trong giờ nghỉ" 15 phút, không ghi), chuyển mục/tab/app vẫn được nhưng có nhắc; Nghiêm ngặt = chỉ FOCUSLY + Trang được phép, extension kéo tab về, rời FOCUSLY hoặc thoát toàn màn hình → đồng hồ dừng + màn chắn "Học tiếp"; giờ nghỉ chỉ xem mục khác **trong** FOCUSLY (có xác nhận). Web không thể cấm chuyển sang ứng dụng khác trên máy tính, chỉ phát hiện + ghi lại (Android thì ghim app được).
- Thông báo Android: kênh `focusly-default` và `focusly-chat`; bong bóng chat ngoài app cần quyền "Hiển thị trên ứng dụng khác".
- Trên máy Xiaomi: thông báo có thể bị chặn nếu chưa bật Tự khởi chạy / bỏ giới hạn pin cho FOCUSLY.
- Thư mục `_to_delete/` (đã gitignore) chứa file chờ người dùng tự xoá – không dùng.
