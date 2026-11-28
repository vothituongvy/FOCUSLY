/**
 * adminAlerts.ts — Dịch vụ cảnh báo cho admin:
 *
 * 1. TOKEN EXTENSION HẾT HẠN
 *    - Báo trước 3 ngày (phase: 'warning')
 *    - Nếu chưa được reset sau 3 ngày tiếp tục báo mỗi ngày
 *    - Khi token hết hạn hẳn → báo phase 'expired', tiếp tục mỗi ngày cho tới khi reset
 *    - Khi user cấp token mới → tự động đánh dấu resolved
 *
 * 2. FEEDBACK BUG CHƯA FIX
 *    - Mỗi ngày gửi 1 lần digest các bug 'new' / 'in_progress' chưa fix
 *    - Dừng khi bug được đánh dấu 'fixed' / 'wontfix'
 *    - Chỉ gửi khi alert type 'feedback_bug' được bật
 *
 * Mọi loại đều tôn trọng AdminAlertSetting (bật/tắt).
 * KHÔNG để lộ số token / chi tiết lỗi kỹ thuật cho người dùng thường.
 */

import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UserModel } from '../models/User';
import { FeedbackModel } from '../models/Social';
import { AdminAlertSettingModel, ExtensionTokenAlertModel } from '../models/AdminAlert';
import { notify } from './notifications';
import { adminIds } from '../routes/admin.routes';

/* ------------------------------------------------------------------ */
/*  Helpers                                                              */
/* ------------------------------------------------------------------ */

/** Kiểm tra loại cảnh báo có được bật không (mặc định = bật) */
async function isAlertEnabled(alertType: string): Promise<boolean> {
  const setting = await AdminAlertSettingModel.findOne({ alertType }).lean();
  if (!setting) return true; // chưa có setting → mặc định bật
  return setting.enabled;
}

/** Lấy danh sách admin và gửi thông báo cho tất cả */
async function notifyAdmins(title: string, body: string, link: string, dedupeKey: string) {
  const ids = await adminIds();
  for (const id of ids) {
    await notify(id, {
      type: 'system',
      title,
      body,
      data: { link },
      dedupeKey: `${dedupeKey}:${id}`,
      urgent: true,
    }).catch(() => undefined);
  }
}

/* ------------------------------------------------------------------ */
/*  1. Token Extension Alert                                             */
/* ------------------------------------------------------------------ */

const EXT_TOKEN_EXPIRY_DAYS = 90; // token có hiệu lực 90 ngày
const WARN_BEFORE_DAYS = 3;       // báo trước 3 ngày

/**
 * Gọi khi user POST /shield/extension-token (cấp token mới).
 * Tạo bản ghi theo dõi mới và đánh dấu record cũ là resolved.
 */
export async function trackExtensionToken(userId: string): Promise<void> {
  const user = await UserModel.findById(userId).select('email name').lean();

  // Đánh dấu token cũ là resolved (đã cấp lại)
  await ExtensionTokenAlertModel.updateMany(
    { user: userId, resolvedAt: null },
    { resolvedAt: new Date() },
  );

  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + EXT_TOKEN_EXPIRY_DAYS * 86_400_000);

  await ExtensionTokenAlertModel.create({
    user: userId,
    userEmail: user?.email ?? '',
    userName: user?.name ?? '',
    issuedAt,
    expiresAt,
  });
}

/**
 * Job chạy mỗi ngày: kiểm tra token sắp hết hạn / đã hết hạn.
 * Gửi thông báo cho admin và tiếp tục mỗi ngày cho tới khi resolved.
 */
export async function checkExtensionTokenAlerts(): Promise<void> {
  if (!(await isAlertEnabled('extension_token_expiry'))) return;

  const now = new Date();
  const warnThreshold = new Date(now.getTime() + WARN_BEFORE_DAYS * 86_400_000); // 3 ngày tới

  // Lấy tất cả token chưa resolved: sắp hết hạn hoặc đã hết hạn
  const records = await ExtensionTokenAlertModel.find({
    resolvedAt: null,
    expiresAt: { $lte: warnThreshold }, // còn <= 3 ngày hoặc đã hết
  }).lean();

  for (const rec of records) {
    const isExpired = rec.expiresAt <= now;
    const phase = isExpired ? 'expired' : 'warning';

    // Kiểm tra đã báo chưa hôm nay (dedupeKey có ngày)
    const dateKey = now.toISOString().slice(0, 10); // YYYY-MM-DD
    const dedupeBase = `ext_token_${phase}:${String(rec._id)}:${dateKey}`;

    if (isExpired) {
      await notifyAdmins(
        '⚠️ Token extension đã hết hạn',
        `Người dùng ${rec.userName} (${rec.userEmail}) cần cấp lại token để tiếp tục dùng Focus Shield trên extension. Token hết hạn lúc ${rec.expiresAt.toLocaleDateString('vi-VN')}.`,
        '/admin/users',
        dedupeBase,
      );
    } else {
      const daysLeft = Math.ceil((rec.expiresAt.getTime() - now.getTime()) / 86_400_000);
      await notifyAdmins(
        `🔔 Token extension sắp hết hạn (còn ${daysLeft} ngày)`,
        `Người dùng ${rec.userName} (${rec.userEmail}) — token Focus Shield hết hạn ${rec.expiresAt.toLocaleDateString('vi-VN')}. Nhắc người dùng cấp lại token mới.`,
        '/admin/users',
        dedupeBase,
      );
    }

    // Cập nhật lần cuối báo
    await ExtensionTokenAlertModel.updateOne(
      { _id: rec._id },
      { lastAlertedAt: now, lastAlertPhase: phase },
    );
  }
}

/* ------------------------------------------------------------------ */
/*  2. Feedback Bug Alert                                                */
/* ------------------------------------------------------------------ */

/**
 * Job chạy mỗi ngày: gửi digest danh sách bug chưa fix cho admin.
 * Dừng khi không còn bug nào open.
 */
export async function checkFeedbackBugAlerts(): Promise<void> {
  if (!(await isAlertEnabled('feedback_bug'))) return;

  const openBugs = await FeedbackModel.find({
    type: 'bug',
    status: { $in: ['new', 'in_progress'] },
  })
    .sort({ createdAt: 1 })
    .select('message status createdAt')
    .limit(10)
    .lean();

  if (!openBugs.length) return;

  const dateKey = new Date().toISOString().slice(0, 10);
  const summary = openBugs
    .slice(0, 5)
    .map((f, i) => `${i + 1}. [${f.status === 'new' ? 'Mới' : 'Đang xử lý'}] ${f.message.slice(0, 80)}`)
    .join('\n');

  const total = await FeedbackModel.countDocuments({
    type: 'bug',
    status: { $in: ['new', 'in_progress'] },
  });

  await notifyAdmins(
    `🐛 Còn ${total} bug chưa fix`,
    `${summary}${total > 5 ? `\n...và ${total - 5} bug khác` : ''}`,
    '/admin/feedback',
    `feedback_bug_digest:${dateKey}`,
  );
}

/* ------------------------------------------------------------------ */
/*  3. Kiểm tra token hợp lệ từ JWT (dùng khi verify extension token)   */
/* ------------------------------------------------------------------ */

/**
 * Khi extension gọi API mà token hết hạn → tạo alert ngay (không đợi job hàng ngày).
 * Gọi từ middleware auth khi catch TokenExpiredError.
 */
export async function alertExpiredExtensionToken(userId: string): Promise<void> {
  if (!(await isAlertEnabled('extension_token_expiry'))) return;

  // Kiểm tra đã có record pending không
  const existing = await ExtensionTokenAlertModel.findOne({ user: userId, resolvedAt: null }).lean();
  if (existing) return; // đã track rồi, job hàng ngày sẽ xử lý

  const user = await UserModel.findById(userId).select('email name').lean();

  // Tạo record với expiresAt = now (đã hết hạn ngay)
  const now = new Date();
  await ExtensionTokenAlertModel.create({
    user: userId,
    userEmail: user?.email ?? '',
    userName: user?.name ?? '',
    issuedAt: new Date(now.getTime() - EXT_TOKEN_EXPIRY_DAYS * 86_400_000),
    expiresAt: now,
    lastAlertedAt: now,
    lastAlertPhase: 'expired',
  });

  const dateKey = now.toISOString().slice(0, 10);
  await notifyAdmins(
    '⚠️ Token extension hết hạn',
    `Người dùng ${user?.name ?? userId} (${user?.email ?? ''}) vừa dùng token Focus Shield đã hết hạn. Cần cấp lại token mới.`,
    '/admin/users',
    `ext_token_expired_live:${userId}:${dateKey}`,
  );
}

/* ------------------------------------------------------------------ */
/*  3b. System Error Alert (lỗi hệ thống 500 / unhandled)             */
/* ------------------------------------------------------------------ */

/**
 * Gửi thông báo cho admin khi hệ thống phát sinh lỗi (chỉ khi alert 'system_error' đang bật).
 * Dùng dedupeKey theo ngày + nguồn + thông điệp rút gọn để nhắc mỗi ngày cho tới khi fix, không spam.
 * KHÔNG gửi chi tiết lỗi này cho người dùng thường.
 */
export async function alertSystemError(source: string, err: unknown): Promise<void> {
  if (!(await isAlertEnabled('system_error'))) return;
  const msg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const shortMsg = msg.replace(/\s+/g, ' ').trim().slice(0, 140);
  const dateKey = new Date().toISOString().slice(0, 10);
  const keyHash = Buffer.from(`${source}:${shortMsg.slice(0, 60)}`).toString('base64url').slice(0, 24);

  await notifyAdmins(
    `🚨 Lỗi hệ thống (${source})`,
    shortMsg || 'Phát sinh lỗi máy chủ không xác định.',
    '/admin/alerts',
    `sys_err:${keyHash}:${dateKey}`,
  );
}

/* ------------------------------------------------------------------ */
/*  4. Lấy danh sách token đang theo dõi (cho admin dashboard)          */
/* ------------------------------------------------------------------ */

export async function getExtensionTokenAlerts(includeResolved = false) {
  const filter = includeResolved ? {} : { resolvedAt: null };
  return ExtensionTokenAlertModel.find(filter)
    .sort({ expiresAt: 1 })
    .limit(100)
    .select('user userName userEmail issuedAt expiresAt resolvedAt lastAlertedAt lastAlertPhase')
    .lean();
}
