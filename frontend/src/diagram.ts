import { parseDocument, stringify } from 'yaml';
import type { Edge, Node } from '@xyflow/react';
import { DEFAULT_DIAGRAM_THEME, isDiagramTheme, type DiagramTheme } from './themes';

export const relations = { association: '关联', inheritance: '继承', realization: '实现', aggregation: '聚合', composition: '组合' } as const;
export type Relation = keyof typeof relations;
export type ClassData = { name: string; attributes: string[]; methods: string[]; width: number; height: number };
export type RelationData = { kind: Relation; sourceMultiplicity: string; targetMultiplicity: string };
export type ClassNode = Node<ClassData, 'umlClass'>;
export type ClassEdge = Edge<RelationData, 'umlRelation'>;
export type Diagram = { name: string; theme: DiagramTheme; nodes: ClassNode[]; edges: ClassEdge[] };
// Persisted data is independent of React Flow's selection, measurements and styles.
export type DiagramFile = { version: 1; name: string; theme: DiagramTheme; nodes: { id: string; name: string; attributes: string[]; methods: string[]; position: { x: number; y: number }; size: { width: number; height: number } }[]; edges: { id: string; source: string; target: string; kind: Relation; label: string; sourceMultiplicity: string; targetMultiplicity: string }[] };
export const emptyDiagram = (): Diagram => ({ name: '未命名类图', theme: DEFAULT_DIAGRAM_THEME, nodes: [], edges: [] });
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('应为对象');
  return value as Record<string, unknown>;
}
function string(value: unknown): string {
  if (typeof value !== 'string') throw new Error('名称、ID、属性和方法必须是字符串');
  return value;
}
function strings(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error('attributes 和 methods 必须是列表，可使用 [] 表示空列表');
  return value.map(string);
}
function fields(value: Record<string, unknown>, allowed: string[]) {
  const extra = Object.keys(value).find((key) => !allowed.includes(key));
  if (extra) throw new Error(`不支持的字段：${extra}`);
}
function dimension(value: unknown, fallback: number, min: number): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > 2000) throw new Error(`尺寸必须为 ${min}～2000 的数字`);
  return value;
}
export function toFile({ name, theme, nodes, edges }: Diagram): DiagramFile {
  return { version: 1, name, theme,
    nodes: nodes.map(({ id, position, data }) => ({ id, name: data.name, attributes: data.attributes, methods: data.methods, position: { x: position.x, y: position.y }, size: { width: data.width, height: data.height } })),
    edges: edges.map(({ id, source, target, label, data }) => ({ id, source, target, label: typeof label === 'string' ? label : '', kind: data?.kind ?? 'association', sourceMultiplicity: data?.sourceMultiplicity ?? '', targetMultiplicity: data?.targetMultiplicity ?? '' })),
  };
}
export function serializeDiagram(diagram: Diagram): string { return stringify(toFile(diagram), { lineWidth: 0 }); }
export function parseDiagram(text: string): Diagram {
  if (text.length > 500_000) throw new Error('文档不能超过 500,000 个字符');
  const document = parseDocument(text, { uniqueKeys: true });
  if (document.errors.length) throw new Error(document.errors[0].message);
  const root = object(document.toJS({ maxAliasCount: 50 }));
  fields(root, ['version', 'name', 'theme', 'nodes', 'edges']);
  const theme = root.theme === undefined ? DEFAULT_DIAGRAM_THEME : root.theme;
  if (!isDiagramTheme(theme)) throw new Error('不支持的图稿主题：请使用 monochrome、blue 或 warm');
  if (root.version !== 1) throw new Error('version 必须为 1');
  if (!Array.isArray(root.nodes) || !Array.isArray(root.edges)) throw new Error('nodes 和 edges 必须是列表');
  const ids = new Set<string>();
  function id(value: unknown): string {
    const result = string(value);
    if (!result.trim() || ids.has(result)) throw new Error(`ID 为空或重复：${result}`);
    ids.add(result); return result;
  }
  const nodes: ClassNode[] = root.nodes.map((value) => {
    const node = object(value); fields(node, ['id', 'name', 'attributes', 'methods', 'position', 'size']);
    const position = object(node.position); fields(position, ['x', 'y']);
    const { x, y } = position;
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1_000_000 || Math.abs(y) > 1_000_000) throw new Error('坐标必须为 ±1,000,000 范围内的有限数字');
    const size = node.size === undefined ? {} : object(node.size); fields(size, ['width', 'height']);
    return { id: id(node.id), type: 'umlClass', position: { x, y }, data: { name: string(node.name), attributes: strings(node.attributes), methods: strings(node.methods), width: dimension(size.width, 230, 160), height: dimension(size.height, 160, 100) } };
  });
  const nodeIds = new Set(nodes.map((node) => node.id));
  const edges: ClassEdge[] = root.edges.map((value) => {
    const edge = object(value); fields(edge, ['id', 'source', 'target', 'label', 'kind', 'sourceMultiplicity', 'targetMultiplicity']);
    const source = string(edge.source), target = string(edge.target);
    if (!nodeIds.has(source) || !nodeIds.has(target)) throw new Error(`关系端点不存在：${source} → ${target}`);
    const kind = edge.kind ?? 'association';
    if (typeof kind !== 'string' || !Object.hasOwn(relations, kind)) throw new Error('不支持的 UML 关系类型');
    return { id: id(edge.id), type: 'umlRelation', source, target, label: edge.label === undefined ? '' : string(edge.label), data: { kind: kind as Relation, sourceMultiplicity: edge.sourceMultiplicity === undefined ? '' : string(edge.sourceMultiplicity), targetMultiplicity: edge.targetMultiplicity === undefined ? '' : string(edge.targetMultiplicity) } };
  });
  return { name: root.name === undefined ? '未命名类图' : string(root.name), theme, nodes, edges };
}
export function fromApi(value: unknown): Diagram {
  const root = object(value);
  if (!Array.isArray(root.nodes) || !Array.isArray(root.edges)) throw new Error('后端图数据格式错误');
  return parseDiagram(stringify({ version: 1, name: '图书借阅类图', nodes: root.nodes.map((value) => {
    const node = object(value), data = object(node.data);
    return { id: node.id, position: node.position, name: data.name, attributes: data.attributes, methods: data.methods };
  }), edges: root.edges }));
}
