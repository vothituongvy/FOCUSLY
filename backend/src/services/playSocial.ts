import mongoose from 'mongoose';
import {
  FocusTogetherModel,
  GardenContributionModel,
  SharedGardenModel,
  TogetherContributionModel,
} from '../models/Play';
import { emitToUser } from './realtime';

export async function recordFocusContribution(userId: string, sessionId: string, focusSeconds: number, at: Date) {
  const minutes = Math.floor(focusSeconds / 60);
  if (minutes <= 0) return;

  const togetherGroups = await FocusTogetherModel.find({
    members: { $elemMatch: { user: userId, accepted: true } },
    startsAt: { $lte: at },
    endsAt: { $gt: at },
    completedAt: null,
    deletedAt: null,
  });
  for (const group of togetherGroups) {
    try {
      await TogetherContributionModel.create({ group: group._id, session: new mongoose.Types.ObjectId(sessionId), user: userId, minutes });
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
    }
    const totals = await TogetherContributionModel.aggregate([
      { $match: { group: group._id } },
      { $group: { _id: '$user', minutes: { $sum: '$minutes' }, sessions: { $sum: 1 } } },
    ]);
    for (const member of group.members) {
      const total = totals.find((item) => String(item._id) === String(member.user));
      member.contributedMinutes = total?.minutes ?? 0;
      member.completedSessions = total?.sessions ?? 0;
    }
    const acceptedMembers = group.members.filter((m) => m.accepted);
    const allReachedTarget = acceptedMembers.length >= 2 && acceptedMembers.every((m) => m.contributedMinutes >= group.targetMinutes);
    if (allReachedTarget) group.completedAt = at;
    await group.save();
    for (const item of group.members) if (item.accepted) emitToUser(String(item.user), 'play:social', { kind: 'together', id: String(group._id) });
  }

  const gardens = await SharedGardenModel.find({ members: { $elemMatch: { user: userId, accepted: true } }, deletedAt: null });
  for (const garden of gardens) {
    try {
      await GardenContributionModel.create({
        garden: garden._id,
        session: new mongoose.Types.ObjectId(sessionId),
        user: userId,
        minutes,
      });
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
    }
    const [total] = await GardenContributionModel.aggregate([
      { $match: { garden: garden._id } },
      { $group: { _id: null, minutes: { $sum: '$minutes' } } },
    ]);
    garden.totalFocusMinutes = total?.minutes ?? 0;
    garden.energyMinutes = Math.max(0, garden.totalFocusMinutes - garden.seedsUsed * 60);
    await garden.save();
    for (const item of garden.members) if (item.accepted) emitToUser(String(item.user), 'play:social', { kind: 'garden', id: String(garden._id) });
  }
}
