import { Router } from 'express';
import { Schema, model, Types } from 'mongoose';
import { z } from 'zod';
import { requireAuth, uid } from '../middleware/auth';
import { ah, badRequest, parse } from '../utils/http';
import { FocusSessionModel } from '../models/FocusSession';
import { emitToUser } from '../services/realtime';

/**
 * 🌱 Focus Garden – khu vườn tập trung.
 * - Mỗi phiên tập trung HOÀN THÀNH từ 20 phút trở lên = 1 hạt giống.
 * - Trồng hạt vào một ô đất; cây lớn dần theo số phút bạn học TIẾP sau khi trồng:
 *   mầm 🌱 → cây non 🌿 (sau 25 phút) → cây trưởng thành (sau 60 phút). Cây không bao giờ héo.
 * - Cây trưởng thành mở khoá đồ trang trí để đặt vào vườn.
 */
const router = Router();
router.use(requireAuth);

export const GARDEN_SIZE = 36; // 6 x 6 ô
export const SEED_MIN_SECONDS = 20 * 60;
export const PLANTS = {
  tulip: { emoji: '🌷', name: 'Tulip' },
  sunflower: { emoji: '🌻', name: 'Hướng dương' },
  cactus: { emoji: '🌵', name: 'Xương rồng' },
  tree: { emoji: '🌳', name: 'Cây xanh' },
  sakura: { emoji: '🌸', name: 'Hoa anh đào' },
  clover: { emoji: '🍀', name: 'Cỏ bốn lá' },
  rose: { emoji: '🌹', name: 'Hoa hồng' },
  pine: { emoji: '🌲', name: 'Cây thông' },
} as const;
/** Đồ trang trí – mở khoá theo số cây đã trưởng thành */
export const DECOR = {
  rock: { emoji: '🪨', name: 'Hòn đá', need: 1 },
  mushroom: { emoji: '🍄', name: 'Nấm', need: 2 },
  bench: { emoji: '🪑', name: 'Ghế', need: 3 },
  lantern: { emoji: '🏮', name: 'Đèn lồng', need: 5 },
  butterfly: { emoji: '🦋', name: 'Bướm', need: 7 },
  fountain: { emoji: '⛲', name: 'Đài phun nước', need: 10 },
  house: { emoji: '🏡', name: 'Nhà nhỏ', need: 15 },
  rainbow: { emoji: '🌈', name: 'Cầu vồng', need: 20 },
} as const;
const GROW = [25, 60]; // phút học thêm để lên giai đoạn 2 và 3

const gardenSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    plots: {
      type: [
        new Schema(
          {
            i: { type: Number, required: true, min: 0, max: GARDEN_SIZE - 1 },
            kind: { type: String, required: true },
            /** 'plant' | 'decor' */
            type: { type: String, enum: ['plant', 'decor'], required: true },
            /** tổng phút tập trung của người dùng lúc trồng (để tính cây lớn) */
            baseMinutes: { type: Number, default: 0 },
            at: { type: Date, default: () => new Date() },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    seedsUsed: { type: Number, default: 0 },
  },
  { timestamps: true },
);
export const GardenModel = model('Garden', gardenSchema);

async function focusStats(userId: string) {
  const [r] = await FocusSessionModel.aggregate<{ minutes: number; seeds: number }>([
    { $match: { user: new Types.ObjectId(userId), status: 'completed', deletedAt: null } },
    {
      $group: {
        _id: null,
        minutes: { $sum: { $divide: ['$actualFocusSeconds', 60] } },
        seeds: { $sum: { $cond: [{ $gte: ['$actualFocusSeconds', SEED_MIN_SECONDS] }, 1, 0] } },
      },
    },
  ]);
  return { minutes: Math.floor(r?.minutes ?? 0), seeds: r?.seeds ?? 0 };
}

async function view(userId: string) {
  const g = (await GardenModel.findOne({ user: userId }).lean()) ?? { plots: [], seedsUsed: 0 };
  const { minutes, seeds } = await focusStats(userId);
  const plots = g.plots.map((p) => {
    if (p.type === 'decor') return { i: p.i, type: 'decor', kind: p.kind, stage: 3, emoji: DECOR[p.kind as keyof typeof DECOR]?.emoji ?? '✨', progress: 1, minutesToNext: 0 };
    const grown = minutes - (p.baseMinutes ?? 0);
    const stage = grown >= GROW[1] ? 3 : grown >= GROW[0] ? 2 : 1;
    const next = stage === 1 ? GROW[0] : stage === 2 ? GROW[1] : null;
    return {
      i: p.i,
      type: 'plant',
      kind: p.kind,
      stage,
      emoji: stage === 1 ? '🌱' : stage === 2 ? '🌿' : (PLANTS[p.kind as keyof typeof PLANTS]?.emoji ?? '🌳'),
      progress: next ? Math.min(1, grown / next) : 1,
      minutesToNext: next ? Math.max(0, next - grown) : 0,
    };
  });
  const grownCount = plots.filter((p) => p.type === 'plant' && p.stage === 3).length;
  const placedDecor = new Set(plots.filter((p) => p.type === 'decor').map((p) => p.kind));
  return {
    size: GARDEN_SIZE,
    seeds: Math.max(0, seeds - (g.seedsUsed ?? 0)),
    seedsEarned: seeds,
    totalMinutes: minutes,
    grownCount,
    plots,
    plants: Object.entries(PLANTS).map(([id, p]) => ({ id, ...p })),
    decor: Object.entries(DECOR).map(([id, d]) => ({ id, ...d, unlocked: grownCount >= d.need, placed: placedDecor.has(id) })),
    rules: { seedMinMinutes: SEED_MIN_SECONDS / 60, grow: GROW },
  };
}

router.get(
  '/',
  ah(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await view(uid(req)));
  }),
);

/** Trồng 1 hạt vào ô trống */
router.post(
  '/plant',
  ah(async (req, res) => {
    const me = uid(req);
    const { i, kind } = parse(z.object({ i: z.number().int().min(0).max(GARDEN_SIZE - 1), kind: z.enum(Object.keys(PLANTS) as [string, ...string[]]) }), req.body);
    const v = await view(me);
    if (v.seeds <= 0) throw badRequest('Bạn chưa có hạt giống. Hoàn thành một phiên tập trung từ 20 phút để nhận hạt.');
    if (v.plots.some((p) => p.i === i)) throw badRequest('Ô đất này đã có cây hoặc đồ trang trí');
    // chỉ trồng khi ô vẫn trống và còn hạt (chống bấm 2 lần)
    await GardenModel.updateOne(
      { user: me, 'plots.i': { $ne: i } },
      { $push: { plots: { i, kind, type: 'plant', baseMinutes: v.totalMinutes } }, $inc: { seedsUsed: 1 } },
      { upsert: true },
    ).catch((e) => {
      if ((e as { code?: number }).code === 11000) throw badRequest('Ô đất này đã có cây');
      throw e;
    });
    emitToUser(me, 'garden:changed', {});
    res.json(await view(me));
  }),
);

/** Đặt đồ trang trí đã mở khoá (mỗi món một chỗ; đặt lại = dời chỗ) */
router.post(
  '/decorate',
  ah(async (req, res) => {
    const me = uid(req);
    const { i, kind } = parse(z.object({ i: z.number().int().min(0).max(GARDEN_SIZE - 1), kind: z.enum(Object.keys(DECOR) as [string, ...string[]]) }), req.body);
    const v = await view(me);
    const d = v.decor.find((x) => x.id === kind)!;
    if (!d.unlocked) throw badRequest(`Cần ${d.need} cây trưởng thành để mở khoá ${d.name}`);
    if (v.plots.some((p) => p.i === i)) throw badRequest('Ô đất này đã có cây hoặc đồ trang trí');
    await GardenModel.updateOne({ user: me }, { $pull: { plots: { type: 'decor', kind } } }, { upsert: true });
    await GardenModel.updateOne({ user: me }, { $push: { plots: { i, kind, type: 'decor' } } });
    emitToUser(me, 'garden:changed', {});
    res.json(await view(me));
  }),
);

/** Cất đồ trang trí khỏi vườn (cây đã trồng thì giữ nguyên – không nhổ) */
router.delete(
  '/decor/:i',
  ah(async (req, res) => {
    const me = uid(req);
    await GardenModel.updateOne({ user: me }, { $pull: { plots: { type: 'decor', i: Number(req.params.i) } } });
    emitToUser(me, 'garden:changed', {});
    res.json(await view(me));
  }),
);

export default router;
