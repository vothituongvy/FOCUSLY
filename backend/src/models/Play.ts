import { Schema, model } from 'mongoose';
import { jsonOptions } from './common';

export const PLAY_GAMES = ['tictactoe', 'rps', 'quiz', 'memory', 'connect4', 'word', 'number', 'team_puzzle', 'gomoku', 'dots', 'typerace', 'hangman'] as const;
export type PlayGame = (typeof PLAY_GAMES)[number];

const playerSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    joinedAt: { type: Date, default: Date.now },
    lastSeen: { type: Date, default: Date.now },
    score: { type: Number, default: 0 },
  },
  { _id: false },
);

const playRoomSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    game: { type: String, enum: PLAY_GAMES, required: true },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    players: { type: [playerSchema], default: [] },
    status: { type: String, enum: ['waiting', 'playing', 'completed'], default: 'waiting' },
    quickMatch: { type: Boolean, default: false },
    state: { type: Schema.Types.Mixed, default: {} },
    messages: {
      type: [new Schema({ user: Schema.Types.ObjectId, name: String, text: String, at: Date }, { _id: false })],
      default: [],
    },
    winner: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    endedAt: { type: Date, default: null },
  },
  { ...jsonOptions, timestamps: true, optimisticConcurrency: true },
);
playRoomSchema.index({ status: 1, game: 1, quickMatch: 1, createdAt: 1 });
playRoomSchema.index({ 'players.user': 1, updatedAt: -1 });
export const PlayRoomModel = model('PlayRoom', playRoomSchema);

const challengeMemberSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    accepted: { type: Boolean, default: false },
    joinedAt: { type: Date, default: null },
    contributedMinutes: { type: Number, default: 0 },
    completedSessions: { type: Number, default: 0 },
  },
  { _id: false },
);

export const FOCUS_CHALLENGE_KINDS = ['minutes', 'sessions', 'streak', 'tasks', 'group_hours'] as const;
export type FocusChallengeKind = (typeof FOCUS_CHALLENGE_KINDS)[number];
const focusChallengeSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: FOCUS_CHALLENGE_KINDS, required: true },
    target: { type: Number, required: true, min: 1 },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    members: { type: [challengeMemberSchema], default: [] },
    deletedAt: { type: Date, default: null },
  },
  { ...jsonOptions, timestamps: true },
);
focusChallengeSchema.index({ 'members.user': 1, endsAt: 1 });
export const FocusChallengeModel = model('FocusChallenge', focusChallengeSchema);

const togetherSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    targetMinutes: { type: Number, required: true, min: 5, max: 180 },
    startsAt: { type: Date, default: Date.now },
    endsAt: { type: Date, required: true },
    members: { type: [challengeMemberSchema], default: [] },
    completedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { ...jsonOptions, timestamps: true },
);
togetherSchema.index({ 'members.user': 1, endsAt: 1 });
export const FocusTogetherModel = model('FocusTogether', togetherSchema);

const togetherContributionSchema = new Schema(
  {
    group: { type: Schema.Types.ObjectId, ref: 'FocusTogether', required: true },
    session: { type: Schema.Types.ObjectId, ref: 'FocusSession', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    minutes: { type: Number, required: true, min: 0 },
  },
  { ...jsonOptions, timestamps: true },
);
togetherContributionSchema.index({ group: 1, session: 1 }, { unique: true });
export const TogetherContributionModel = model('TogetherContribution', togetherContributionSchema);

const sharedGardenPlotSchema = new Schema(
  {
    i: { type: Number, required: true, min: 0, max: 35 },
    kind: { type: String, required: true },
    type: { type: String, enum: ['plant', 'decor'], required: true },
    baseMinutes: { type: Number, default: 0 },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);
const sharedGardenSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    members: { type: [challengeMemberSchema], default: [] },
    plots: { type: [sharedGardenPlotSchema], default: [] },
    seedsUsed: { type: Number, default: 0 },
    totalFocusMinutes: { type: Number, default: 0 },
    energyMinutes: { type: Number, default: 0 },
    deletedAt: { type: Date, default: null },
  },
  { ...jsonOptions, timestamps: true },
);
sharedGardenSchema.index({ 'members.user': 1, updatedAt: -1 });
export const SharedGardenModel = model('SharedGarden', sharedGardenSchema);

const gardenContributionSchema = new Schema(
  {
    garden: { type: Schema.Types.ObjectId, ref: 'SharedGarden', required: true },
    session: { type: Schema.Types.ObjectId, ref: 'FocusSession', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    minutes: { type: Number, required: true, min: 0 },
  },
  { ...jsonOptions, timestamps: true },
);
gardenContributionSchema.index({ garden: 1, session: 1 }, { unique: true });
export const GardenContributionModel = model('GardenContribution', gardenContributionSchema);
