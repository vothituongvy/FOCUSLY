/** Kiểu dữ liệu Focus Garden (GET /garden) */
export interface GardenPlot {
  i: number;
  type: 'plant' | 'decor';
  kind: string;
  stage: 1 | 2 | 3;
  emoji: string;
  progress: number;
  minutesToNext: number;
}
export interface GardenView {
  size: number;
  seeds: number;
  seedsEarned: number;
  totalMinutes: number;
  grownCount: number;
  plots: GardenPlot[];
  plants: { id: string; emoji: string; name: string }[];
  decor: { id: string; emoji: string; name: string; need: number; unlocked: boolean; placed: boolean }[];
  rules: { seedMinMinutes: number; grow: number[] };
}
