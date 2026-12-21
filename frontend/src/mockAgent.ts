import { emptyDiagram, parseDiagram, serializeDiagram, type Diagram } from './diagram';
import { classLayout } from './drawing';

export type MockChange = { element: string; before: string; after: string; kind: 'add' | 'edit' | 'move' };
export type MockPlan = { base: string; next: Diagram; title: string; scope: string; changes: MockChange[]; affected: string[] };
export type MockResult = { plan: MockPlan; message?: never } | { message: string; plan?: never };

export function libraryExample(theme: Diagram['theme'] = 'blue'): Diagram {
  return parseDiagram(serializeDiagram({ ...emptyDiagram(), name: '图书借阅系统', theme,
    nodes: [
      { id: 'reader', type: 'umlClass', position: { x: 60, y: 180 }, data: { name: 'Reader', attributes: ['- id: string', '- name: string'], methods: ['+ borrow(book): void', '+ returnBook(book): void'], width: 230, height: 180 } },
      { id: 'loan', type: 'umlClass', position: { x: 420, y: 60 }, data: { name: 'Loan', attributes: ['- borrowedAt: Date', '- returnedAt: Date'], methods: ['+ close(): void'], width: 230, height: 180 } },
      { id: 'book', type: 'umlClass', position: { x: 780, y: 180 }, data: { name: 'Book', attributes: ['- isbn: string', '- title: string'], methods: ['+ isAvailable(): boolean'], width: 230, height: 180 } },
    ], edges: [
      { id: 'reader-loan', type: 'umlRelation', source: 'reader', target: 'loan', label: 'borrows', data: { kind: 'association', sourceMultiplicity: '1', targetMultiplicity: '0..*' } },
      { id: 'loan-book', type: 'umlRelation', source: 'loan', target: 'book', label: 'references', data: { kind: 'association', sourceMultiplicity: '0..*', targetMultiplicity: '1' } },
    ] }));
}

/** Deterministic demo commands only. No model, network, or arbitrary text execution. */
export function createMockPlan(diagram: Diagram, instruction: string, selectedId?: string): MockResult {
  const command = instruction.trim();
  const base = serializeDiagram(diagram);
  const next = parseDiagram(base);
  const changes: MockChange[] = [];
  const affected: string[] = [];
  let title = '', scope = '';
  if (command === '生成图书借阅示例') {
    if (diagram.nodes.length || diagram.edges.length) return { message: '这个演示仅在空白图中生成初稿，避免覆盖已有内容。你可以新建空白图后再试，或使用新增类、添加属性和整理布局演示。' };
    const example = libraryExample(diagram.theme);
    example.name = diagram.name === '未命名类图' ? example.name : diagram.name;
    return { plan: { base, next: example, title: '生成图书借阅初稿', scope: '空白文档 · 新增 3 个类、2 条关联', changes: [
      ...example.nodes.map(node => ({ element: node.data.name, before: '不存在', after: `${node.data.attributes.length} 个属性 · ${node.data.methods.length} 个方法`, kind: 'add' as const })),
      ...example.edges.map(edge => ({ element: `${edge.source} → ${edge.target}`, before: '不存在', after: '新增关联及多重性', kind: 'add' as const })),
    ], affected: example.nodes.map(node => node.id) } };
  }
  const attribute = command.match(/^给\s*(选中类|[^\s]+)\s*添加属性\s+(.+)$/u);
  const addClass = command.match(/^(?:新增|新建|添加)(?:一个)?类\s+([^\s]{1,60})$/u);
  if (attribute) {
    const [, target, member] = attribute;
    const matches = target === '选中类' ? next.nodes.filter(node => node.id === selectedId) : next.nodes.filter(node => node.data.name === target);
    if (matches.length !== 1) return { message: target === '选中类' ? '请先在画布或图层列表中选中一个类，再试一次。' : `无法唯一定位类 ${target}，请使用准确且唯一的类名，或先选中类。` };
    const node = matches[0];
    if (member.length > 200) return { message: '演示属性请控制在 200 个字符以内。' };
    const value = /^[+\-#~]/u.test(member) ? member : `- ${member}`;
    if (node.data.attributes.includes(value)) return { message: `${node.data.name} 已包含这条属性，无需重复添加。` };
    title = `给 ${node.data.name} 添加属性`; scope = `仅修改 ${node.data.name} 的属性列表`;
    node.data.attributes.push(value); affected.push(node.id);
    changes.push({ element: node.data.name, before: '属性列表中无此项', after: value, kind: 'edit' });
  } else if (addClass) {
    const name = addClass[1];
    if (next.nodes.some(node => node.data.name === name)) return { message: `类 ${name} 已存在，请换一个名称。` };
    let index = 1;
    const ids = new Set([...next.nodes, ...next.edges].map(item => item.id));
    while (ids.has(`mock-class-${index}`)) index++;
    const id = `mock-class-${index}`;
    // Place beside the current graph; leave every existing position unchanged.
    const x = next.nodes.length ? Math.max(...next.nodes.map(node => node.position.x + node.data.width)) + 100 : 100;
    next.nodes.push({ id, type: 'umlClass', position: { x, y: 100 }, data: { name, attributes: [], methods: [], width: 230, height: 160 } });
    title = `新增 ${name} 类`; scope = '仅新增一个空白类，保留已有内容与布局'; affected.push(id);
    changes.push({ element: name, before: '不存在', after: '新增空白类，后续可补充属性与方法', kind: 'add' });
  } else if (command === '整理当前布局') {
    if (!next.nodes.length) return { message: '画布还没有类。先添加一个类，或试试“生成图书借阅示例”。' };
    const columns = Math.ceil(Math.sqrt(next.nodes.length));
    let rowY = 80;
    for (let row = 0; row < Math.ceil(next.nodes.length / columns); row++) {
      const nodes = next.nodes.slice(row * columns, (row + 1) * columns);
      let x = 80, rowHeight = 160;
      for (const node of nodes) {
        const height = classLayout(node.data).height;
        if (node.position.x !== x || node.position.y !== rowY) {
          changes.push({ element: node.data.name, before: `(${node.position.x}, ${node.position.y})`, after: `(${x}, ${rowY})`, kind: 'move' }); affected.push(node.id);
          node.position = { x, y: rowY };
        }
        x += node.data.width + 100; rowHeight = Math.max(rowHeight, height);
      }
      rowY += rowHeight + 100;
    }
    if (!changes.length) return { message: '当前布局已经符合演示网格，无需重复调整。' };
    title = '整理当前布局'; scope = '仅调整类的位置，保留内容、尺寸、主题及关系';
  } else return { message: '当前是本地 Mock，只支持下方演示指令，不会调用真实模型。可以试试“新增类 Payment”、“给 Book 添加属性 author: string”或“整理当前布局”。' };
  try { parseDiagram(serializeDiagram(next)); }
  catch { return { message: '这次演示结果超出了文件格式限制，未生成修改。原图稿保持不变。' }; }
  return { plan: { base, next, title, scope, changes, affected } };
}

export function applyMockPlan(current: Diagram, plan: MockPlan): Diagram {
  if (serializeDiagram(current) !== plan.base) throw new Error('图稿已变化，请重新生成预览，避免覆盖新修改。');
  return parseDiagram(serializeDiagram(plan.next));
}
