import { getSmoothStepPath, Position } from '@xyflow/react';
import type { ClassData, Diagram, Relation } from './diagram';
import { DEFAULT_DIAGRAM_THEME, diagramThemes, type DiagramTheme } from './themes';

export function wrap(text: string, width: number, fontSize = 12): string[] {
  const lines: string[] = []; let line = '', used = 0;
  for (const char of text) {
    const space = char.codePointAt(0)! > 255 ? fontSize : fontSize * .62;
    if (used + space > width && line) { lines.push(line); line = ''; used = 0; }
    line += char; used += space;
  }
  lines.push(line); return lines;
}
export function classLayout(data: ClassData) {
  const title = wrap(data.name, data.width - 32, 15);
  const attributes = data.attributes.flatMap((s) => wrap(s, data.width - 32));
  const methods = data.methods.flatMap((s) => wrap(s, data.width - 32));
  const titleHeight = 30 + title.length * 20;
  const attributesHeight = Math.max(38, attributes.length * 20 + 20);
  return { title, attributes, methods, titleHeight, attributesHeight, width: data.width, height: Math.max(data.height, titleHeight + attributesHeight + Math.max(38, methods.length * 20 + 20)) };
}
export const escapeXml = (text: string) => text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!);
export function markerDefinitions(theme: DiagramTheme = DEFAULT_DIAGRAM_THEME): string {
  const p = diagramThemes[theme];
  return `<marker id="uml-triangle" viewBox="0 0 14 14" refX="13" refY="7" markerWidth="14" markerHeight="14" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 1 L13 7 L1 13 Z" fill="${p.background}" stroke="${p.line}"/></marker><marker id="uml-aggregation" viewBox="0 0 18 12" refX="1" refY="6" markerWidth="18" markerHeight="12" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M1 6 L9 1 L17 6 L9 11 Z" fill="${p.background}" stroke="${p.line}"/></marker><marker id="uml-composition" viewBox="0 0 18 12" refX="1" refY="6" markerWidth="18" markerHeight="12" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M1 6 L9 1 L17 6 L9 11 Z" fill="${p.line}" stroke="${p.line}"/></marker>`;
}
export function relationStyle(kind: Relation) {
  return { markerStart: kind === 'aggregation' || kind === 'composition' ? `url(#uml-${kind})` : undefined, markerEnd: kind === 'inheritance' || kind === 'realization' ? 'url(#uml-triangle)' : undefined, strokeDasharray: kind === 'realization' ? '6 4' : undefined };
}
export function relationPath(sourceX: number, sourceY: number, targetX: number, targetY: number) {
  return getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition: Position.Right, targetPosition: Position.Left, borderRadius: 8, offset: 28 });
}
export function classSvg(data: ClassData, theme: DiagramTheme = DEFAULT_DIAGRAM_THEME): string {
  const l = classLayout(data), p = diagramThemes[theme];
  function text(lines: string[], x: number, y: number, title = false) {
    return lines.map((line, i) => `<text x="${x}" y="${y + i * 20}" font-size="${title ? 15 : 12}" ${title ? 'text-anchor="middle" font-weight="600"' : ''}>${escapeXml(line)}</text>`).join('');
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${l.width}" height="${l.height}" viewBox="0 0 ${l.width} ${l.height}"><g font-family="Consolas, Microsoft YaHei, monospace" fill="${p.text}"><rect x=".5" y=".5" width="${l.width - 1}" height="${l.height - 1}" rx="8" fill="${p.node}" stroke="${p.border}"/><path d="M1 9 Q1 1 9 1 H${l.width - 9} Q${l.width - 1} 1 ${l.width - 1} 9 V${l.titleHeight} H1 Z" fill="${p.title}"/><text x="${l.width / 2}" y="17" text-anchor="middle" font-size="10" fill="${p.muted}">class</text>${text(l.title, l.width / 2, 37, true)}<path d="M0 ${l.titleHeight} H${l.width} M0 ${l.titleHeight + l.attributesHeight} H${l.width}" stroke="${p.divider}"/>${text(l.attributes, 16, l.titleHeight + 25)}${text(l.methods, 16, l.titleHeight + l.attributesHeight + 25)}</g></svg>`;
}
export function exportSvg(diagram: Diagram, theme: DiagramTheme = diagram.theme): { svg: string; width: number; height: number } {
  const p = diagramThemes[theme];
  if (!diagram.nodes.length) throw new Error('请先添加类再导出图片');
  const boxes = new Map(diagram.nodes.map((node) => [node.id, { ...node.position, ...classLayout(node.data) }]));
  // Extra room includes the outer bends of backwards and self relations.
  const x = Math.min(...[...boxes.values()].map((b) => b.x)) - 100;
  const y = Math.min(...[...boxes.values()].map((b) => b.y)) - 100;
  const width = Math.max(...[...boxes.values()].map((b) => b.x + b.width)) - x + 100;
  const height = Math.max(...[...boxes.values()].map((b) => b.y + b.height)) - y + 100;
  const edges = diagram.edges.map((edge) => {
    const s = boxes.get(edge.source)!, t = boxes.get(edge.target)!;
    const sx = s.x + s.width, sy = s.y + s.height / 2, tx = t.x, ty = t.y + t.height / 2;
    const [path, lx, ly] = relationPath(sx, sy, tx, ty), style = relationStyle(edge.data?.kind ?? 'association');
    const label = (value: string, px: number, py: number) => `<text x="${px}" y="${py}" text-anchor="middle" font-family="Microsoft YaHei, sans-serif" font-size="12" fill="${p.text}" stroke="${p.background}" stroke-width="4" paint-order="stroke">${escapeXml(value)}</text>`;
    return `<path d="${path}" fill="none" stroke="${p.line}" stroke-width="1.6" ${style.markerStart ? `marker-start="${style.markerStart}"` : ''} ${style.markerEnd ? `marker-end="${style.markerEnd}"` : ''} ${style.strokeDasharray ? `stroke-dasharray="${style.strokeDasharray}"` : ''}/>${label(typeof edge.label === 'string' ? edge.label : '', lx, ly - 8)}${label(edge.data?.sourceMultiplicity ?? '', sx + 25, sy - 10)}${label(edge.data?.targetMultiplicity ?? '', tx - 25, ty - 10)}`;
  }).join('');
  const nodes = diagram.nodes.map((node) => `<g transform="translate(${node.position.x} ${node.position.y})">${classSvg(node.data, theme)}</g>`).join('');
  return { width, height, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}"><title>${escapeXml(diagram.name)}</title><defs>${markerDefinitions(theme)}</defs><rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${p.background}"/>${edges}${nodes}</svg>` };
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = name; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function exportImage(diagram: Diagram, format: 'svg' | 'png', theme: DiagramTheme = diagram.theme) {
  const { svg, width, height } = exportSvg(diagram, theme);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const filename = (diagram.name.trim() || '类图').replace(/[\\/:*?"<>|]/g, '_');
  if (format === 'svg') { download(blob, `${filename}.svg`); return; }
  const scale = Math.min(2, 8192 / width, 8192 / height, Math.sqrt(24_000_000 / (width * height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale); canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器不支持图片导出');
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error('图片渲染失败，请尝试 SVG 导出')); img.src = url; });
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('PNG 编码失败')), 'image/png'));
    download(png, `${filename}.png`);
  } finally { URL.revokeObjectURL(url); }
}
