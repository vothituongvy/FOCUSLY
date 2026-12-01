# Hướng dẫn cho GitHub Copilot

Đọc và làm theo **[AGENTS.md](../AGENTS.md)** ở thư mục gốc dự án: mô tả dự án FOCUSLY, quy ước viết code, cách kiểm tra, deploy và phát hành.

Tóm tắt quy tắc quan trọng nhất:
- Phân vân thì **hỏi người dùng trước**, đừng đoán.
- **Không tự chạy** `git commit` / `git push` / tag / phát hành – chỉ viết sẵn lệnh PowerShell (không dùng `&&`) cho người dùng chạy.
- Không commit secrets (`.env`, `google-services.json`, service account Firebase, keystore, `extension/*.pem`).
- Mọi chữ giao diện bọc `tr('…')` và thêm bản dịch vào cả `web/src/lib/i18n-en.json` lẫn `mobile/src/i18n-en.json`.
- Trả lời bằng tiếng Việt.
