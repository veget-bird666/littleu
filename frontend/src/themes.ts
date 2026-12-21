export const uiThemes = { cream: '米白浅紫', blue: '清爽蓝白', coral: '暖炭珊瑚', forest: '深墨青柠' } as const;
export type UITheme = keyof typeof uiThemes;
export const uiThemeBackgrounds: Record<UITheme, string> = { cream: '#faf9f6', blue: '#f6faff', coral: '#1a1614', forest: '#0b1f1a' };
export const UI_THEME_STORAGE = 'littleu.appearance.v1';
export function readUITheme(): UITheme {
  try {
    const saved = localStorage.getItem(UI_THEME_STORAGE);
    if (saved && Object.hasOwn(uiThemes, saved)) return saved as UITheme;
  } catch { /* Appearance remains usable when storage is unavailable. */ }
  return 'coral';
}

export const diagramThemes = {
  monochrome: { name: '论文黑白', background: '#ffffff', node: '#ffffff', title: '#f2f2f2', text: '#202020', muted: '#606060', border: '#555555', divider: '#a0a0a0', line: '#333333', grid: '#e4e4e4' },
  blue: { name: '清爽蓝白', background: '#ffffff', node: '#ffffff', title: '#eaf2ff', text: '#243c5a', muted: '#567ba9', border: '#96b7e1', divider: '#c8d9ee', line: '#4b739f', grid: '#e1eaf5' },
  warm: { name: '温暖奶油', background: '#fffaf2', node: '#fffdf8', title: '#ffead7', text: '#523a2c', muted: '#936c4b', border: '#c69a74', divider: '#e6cdb3', line: '#996847', grid: '#eee0cf' },
} as const;
export type DiagramTheme = keyof typeof diagramThemes;
export const DEFAULT_DIAGRAM_THEME: DiagramTheme = 'blue';
export function isDiagramTheme(value: unknown): value is DiagramTheme {
  return typeof value === 'string' && Object.hasOwn(diagramThemes, value);
}
