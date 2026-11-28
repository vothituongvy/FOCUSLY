/**
 * AdminAlertSetting — lưu trạng thái bật/tắt từng loại cảnh báo admin.
 * Mỗi document là 1 setting key (singleton pattern qua AppMetaModel đã có).
 * Dùng AppMetaModel với key có prefix "adminAlert:" cho đơn giản.
 */

import { Schema, model, InferSchemaType } from 'mongoose';
import { jsonOptions } from './common';

/**
 * Các loại cảnh báo admin:
 * - extension_token_expiry : token extension sắp hết / đã hết hạn
 * - system_error           : lỗi hệ thống (unhandled exception, v.v.)
 * - feedback_bug           : bug từ feedback khách hàng chưa được fix
 */
export const ADMIN_ALERT_TYPES = ['extension_token_expiry', 'system_error', 'feedback_bug'] as const;
export type AdminAlertType = (typeof ADMIN_ALERT_TYPES)[number];

const adminAlertSettingSchema = new Schema(
  {
    /** loại cảnh báo */
    alertType: { type: String, enum: ADMIN_ALERT_TYPES, required: true, unique: true },
    /** bật / tắt hoàn toàn loại cảnh báo này */
    enabled: { type: Boolean, default: true },
    /** admin cuối cùng thay đổi setting */
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { ...jsonOptions, timestamps: true },
);

export type AdminAlertSetting = InferSchemaType<typeof adminAlertSettingSchema>;
export const AdminAlertSettingModel = model('AdminAlertSetting', adminAlertSettingSchema);

/* ------------------------------------------------------------------ */
/*  ExtensionTokenAlert — theo dõi trạng thái cảnh báo token extension  */
/* ------------------------------------------------------------------ */

/**
 * Lưu lịch sử cảnh báo token extension:
 * - Mỗi token của mỗi user có 1 bản ghi.
 * - Trường lastAlertedAt: thời điểm gửi cảnh báo gần nhất.
 * - Trường resolvedAt: null = chưa reset; có giá trị = đã reset/xoá token.
 */
const extensionTokenAlertSchema = new Schema(
  {
    /** user sở hữu token */
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userEmail: { type: String, default: '' },
    userName: { type: String, default: '' },
    /** thời điểm token sẽ hết hạn (decode từ JWT khi cấp) */
    expiresAt: { type: Date, required: true },
    /** thời điểm cấp token */
    issuedAt: { type: Date, required: true },
    /** lần cuối gửi thông báo cho admin */
    lastAlertedAt: { type: Date, default: null },
    /** null = token vẫn active; có giá trị = đã được reset/cấp lại */
    resolvedAt: { type: Date, default: null },
    /** loại cảnh báo đã gửi lần cuối: 'warning' (3 ngày), 'expired' */
    lastAlertPhase: { type: String, enum: ['warning', 'expired'], default: null },
  },
  { ...jsonOptions, timestamps: true },
);

extensionTokenAlertSchema.index({ user: 1 });
extensionTokenAlertSchema.index({ expiresAt: 1, resolvedAt: 1 });

export type ExtensionTokenAlert = InferSchemaType<typeof extensionTokenAlertSchema>;
export const ExtensionTokenAlertModel = model('ExtensionTokenAlert', extensionTokenAlertSchema);
