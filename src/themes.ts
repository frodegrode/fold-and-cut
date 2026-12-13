import { store } from './store';
// Ett tema byter miljön men aldrig geometrin.

export interface PaperChoice {
  id: string;
  front: string;
  back: string;
  roughness: number;
  sheen?: number;
  sparkle?: number;
  metal?: number;
}

export interface Theme {
  id: 'jul' | 'klassisk' | 'nordisk' | 'kvall';
  table: { kind: 'wood'; a: string; b: string; c: string; repeat: number } | { kind: 'linen'; color: string; repeat: number };
  background: string;
  fog: string;
  exposure: number;
  env: number;
  key: { color: string; intensity: number; pos: [number, number, number] };
  fill: { color: string; intensity: number };
  bokeh?: { colors: string[]; count: number };
  snow?: boolean;
  papers: PaperChoice[];
  ui: { accent: string; panel: string; text: string; muted: string };
  scissors: string;
}

export const THEMES: Theme[] = [
  {
    id: 'jul',
    table: { kind: 'wood', a: '#2e1b10', b: '#432918', c: '#1a0e07', repeat: 0.4 },
    background: '#120b08',
    fog: '#120b08',
    exposure: 0.95,
    env: 0.3,
    key: { color: '#ffd2a0', intensity: 2.4, pos: [-2.4, 4.2, 2.2] },
    fill: { color: '#6f86c9', intensity: 0.35 },
    bokeh: { colors: ['#ffcf7a', '#ffb347', '#ff6b4a', '#fff2c4'], count: 70 },
    snow: true,
    papers: [
      { id: 'rod', front: '#b3151b', back: '#f6efe4', roughness: 0.55, sheen: 0.4 },
      { id: 'guld', front: '#c99a2e', back: '#f4ecd9', roughness: 0.32, sparkle: 0.8, metal: 0.55 },
      { id: 'vit', front: '#f7f4ee', back: '#ece6da', roughness: 0.75, sparkle: 0.25 },
      { id: 'gron', front: '#1d5b3a', back: '#f3ede2', roughness: 0.6, sheen: 0.3 },
    ],
    ui: { accent: '#e8b04a', panel: 'rgba(26,16,11,0.78)', text: '#f6ead6', muted: '#bba98f' },
    scissors: '#b71c1c',
  },
  {
    id: 'klassisk',
    table: { kind: 'wood', a: '#b98c5f', b: '#cfa77a', c: '#8f6640', repeat: 0.4 },
    background: '#e9e2d6',
    fog: '#e9e2d6',
    exposure: 1.0,
    env: 0.7,
    key: { color: '#fff4e5', intensity: 2.6, pos: [-2.0, 4.5, 2.5] },
    fill: { color: '#cfe0ff', intensity: 0.5 },
    papers: [
      { id: 'bla', front: '#2f6fb3', back: '#f7f5f0', roughness: 0.65 },
      { id: 'rod', front: '#d23b2f', back: '#f7f5f0', roughness: 0.65 },
      { id: 'gul', front: '#f2b632', back: '#f7f5f0', roughness: 0.65 },
      { id: 'gron', front: '#3f9a5a', back: '#f7f5f0', roughness: 0.65 },
    ],
    ui: { accent: '#2f6fb3', panel: 'rgba(255,255,255,0.82)', text: '#1f2328', muted: '#5d6670' },
    scissors: '#1e5aa8',
  },
  {
    id: 'nordisk',
    table: { kind: 'linen', color: '#d9d4ca', repeat: 1.5 },
    background: '#d6dade',
    fog: '#d6dade',
    exposure: 0.95,
    env: 0.8,
    key: { color: '#e9f1ff', intensity: 2.2, pos: [2.5, 4.0, 1.5] },
    fill: { color: '#ffffff', intensity: 0.5 },
    papers: [
      { id: 'grovit', front: '#ece8df', back: '#e4dfd4', roughness: 0.9 },
      { id: 'grabla', front: '#7d93a8', back: '#ece8df', roughness: 0.85 },
      { id: 'salvia', front: '#9fae94', back: '#ece8df', roughness: 0.85 },
    ],
    ui: { accent: '#4f6577', panel: 'rgba(245,244,240,0.85)', text: '#263038', muted: '#66737e' },
    scissors: '#2b2f33',
  },
  {
    id: 'kvall',
    table: { kind: 'wood', a: '#231d1a', b: '#2f2722', c: '#120e0c', repeat: 0.4 },
    background: '#06080f',
    fog: '#06080f',
    exposure: 1.1,
    env: 0.12,
    key: { color: '#ffe2b8', intensity: 5.5, pos: [1.4, 3.2, 0.8] },
    fill: { color: '#3a4f9a', intensity: 0.2 },
    papers: [
      { id: 'nattbla', front: '#1b2a5c', back: '#efe9dc', roughness: 0.6, sheen: 0.4 },
      { id: 'plommon', front: '#5b2450', back: '#efe9dc', roughness: 0.6 },
      { id: 'koppar', front: '#b8683a', back: '#efe9dc', roughness: 0.4, metal: 0.4, sparkle: 0.4 },
    ],
    ui: { accent: '#ffcf8a', panel: 'rgba(10,12,22,0.8)', text: '#eef0f7', muted: '#9aa3b8' },
    scissors: '#2b2b2b',
  },
];

export const defaultThemeId = (): Theme['id'] => {
  const saved = store.get('fc.theme');
  if (saved && THEMES.some((t) => t.id === saved)) return saved as Theme['id'];
  return new Date().getMonth() === 11 ? 'jul' : 'klassisk';
};
