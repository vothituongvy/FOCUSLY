import nodemailer from 'nodemailer';
import { env } from '../config/env';

/**
 * Gửi email (đặt lại mật khẩu, báo cáo tuần…). Thứ tự ưu tiên:
 * 1) RESEND_API_KEY -> Resend HTTPS API (chạy được trên Render free)
 * 2) BREVO_API_KEY  -> Brevo HTTPS API
 * 3) SMTP_HOST      -> SMTP thường (máy local, VPS, Render trả phí)
 * 4) không có gì    -> in nội dung ra terminal backend (lúc phát triển)
 */
const transporter = env.smtp.host
  ? nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    })
  : null;

/** "FOCUSLY <abc@gmail.com>" -> { name, email } */
function parseFrom(from: string) {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from);
  return m ? { name: m[1].trim() || 'FOCUSLY', email: m[2].trim() } : { name: 'FOCUSLY', email: from.trim() };
}

export const mailEnabled = () => Boolean(env.smtp.resendApiKey || env.smtp.brevoApiKey || transporter);

export async function sendMail(to: string, subject: string, html: string): Promise<void> {
  if (env.smtp.resendApiKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.smtp.resendApiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.smtp.from, to: [to], subject, html }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return;
  }
  if (env.smtp.brevoApiKey) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.smtp.brevoApiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: parseFrom(env.smtp.from), to: [{ email: to }], subject, htmlContent: html }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Brevo ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return;
  }
  if (!transporter) {
    console.log(`\n[mail:dev] Tới: ${to}\nTiêu đề: ${subject}\n${html.replace(/<[^>]+>/g, '')}\n`);
    return;
  }
  await transporter.sendMail({ from: env.smtp.from, to, subject, html });
}

export function resetPasswordEmail(name: string, link: string): string {
  return `
  <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto">
    <h2 style="color:#4f46e5">FOCUSLY</h2>
    <p>Xin chào ${escapeHtml(name)},</p>
    <p>Bạn vừa yêu cầu đặt lại mật khẩu. Nhấn vào liên kết dưới đây (hiệu lực 30 phút):</p>
    <p><a href="${link}" style="background:#4f46e5;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Đặt lại mật khẩu</a></p>
    <p style="color:#666;font-size:13px">Link: ${link}</p>
    <p style="color:#666;font-size:13px">Nếu không phải bạn, hãy bỏ qua email này.</p>
  </div>`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
