// Compile the real logic modules with the installed TypeScript compiler.
// Keep output inside this package so normal dependency resolution works on Node 20+.
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import ts from 'typescript';
import { stringify } from 'yaml';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = await mkdtemp(path.join(root, '.logic-tests-'));
after(() => rm(output, { recursive: true, force: true }));
const modules = {};
const logicModules = ['themes', 'diagram', 'history', 'drawing', 'mockAgent'];
for (const name of logicModules) {
  const source = await readFile(path.join(root, 'src', `${name}.ts`), 'utf8');
  const result = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  const target = path.join(output, `${name}.mjs`);
  const compiled = logicModules.reduce((text, module) => text.replaceAll(`'./${module}'`, `'./${module}.mjs'`), result.outputText);
  await writeFile(target, compiled);
}
for (const name of logicModules) {
  const target = path.join(output, `${name}.mjs`);
  modules[name] = await import(pathToFileURL(target).href);
}
const { parseDiagram, serializeDiagram, toFile, fromApi, emptyDiagram } = modules.diagram;
const { record, travel } = modules.history;
const { wrap, classLayout, classSvg, exportSvg, relationStyle } = modules.drawing;
const { diagramThemes, readUITheme, UI_THEME_STORAGE } = modules.themes;
const { createMockPlan, applyMockPlan, libraryExample } = modules.mockAgent;

function file() {
  return {
    version: 1, name: '图书系统 <设计>', theme: 'blue',
    nodes: [
      { id: 'book', name: 'Book<T>', attributes: ['- title: string'], methods: ['+ borrow(): void'], position: { x: -20, y: 30 }, size: { width: 240, height: 180 } },
      { id: 'reader', name: 'Reader', attributes: [], methods: [], position: { x: 400, y: -50 }, size: { width: 230, height: 160 } },
    ],
    edges: [{ id: 'borrows', source: 'reader', target: 'book', kind: 'association', label: '借阅 & 归还', sourceMultiplicity: '1', targetMultiplicity: '0..*' }],
  };
}
const parse = (value) => parseDiagram(stringify(value));

test('YAML round trip preserves semantic content, coordinates, sizes and multiplicities', () => {
  const original = file();
  const diagram = parse(original);
  assert.deepEqual(toFile(diagram), original);
  assert.deepEqual(toFile(parseDiagram(serializeDiagram(diagram))), original);
});
test('serialization omits transient canvas state', () => {
  const diagram = parse(file());
  Object.assign(diagram.nodes[0], { selected: true, dragging: true, measured: { width: 500 }, style: { color: 'red' } });
  diagram.edges[0].selected = true;
  assert.deepEqual(toFile(diagram), file());
});
test('minimal documents and optional fields receive compatible defaults', () => {
  assert.deepEqual(parse({ version: 1, nodes: [], edges: [] }), emptyDiagram());
  const value = file();
  delete value.nodes[0].size;
  for (const key of ['kind', 'label', 'sourceMultiplicity', 'targetMultiplicity']) delete value.edges[0][key];
  const diagram = parse(value);
  assert.equal(diagram.nodes[0].data.width, 230);
  assert.equal(diagram.nodes[0].data.height, 160);
  assert.deepEqual(diagram.edges[0].data, { kind: 'association', sourceMultiplicity: '', targetMultiplicity: '' });
  assert.equal(diagram.edges[0].label, '');
});
for (const kind of ['association', 'inheritance', 'realization', 'aggregation', 'composition']) {
  test(`relation ${kind} survives YAML round trip`, () => {
    const value = file(); value.edges[0].kind = kind;
    assert.deepEqual(toFile(parseDiagram(serializeDiagram(parse(value)))), value);
  });
}
const invalid = [
  ['unsupported version', (v) => { v.version = 2; }, /version/],
  ['missing nodes', (v) => { delete v.nodes; }, /nodes/],
  ['non-list edges', (v) => { v.edges = {}; }, /edges/],
  ['blank ID', (v) => { v.nodes[0].id = ' '; }, /ID/],
  ['duplicate node ID', (v) => { v.nodes[1].id = 'book'; }, /ID/],
  ['node/edge ID collision', (v) => { v.edges[0].id = 'book'; }, /ID/],
  ['duplicate edge ID', (v) => { v.edges.push({ ...v.edges[0] }); }, /ID/],
  ['missing endpoint', (v) => { v.edges[0].target = 'missing'; }, /端点/],
  ['unknown relation', (v) => { v.edges[0].kind = 'dependency'; }, /关系类型/],
  ['non-string name', (v) => { v.nodes[0].name = 123; }, /字符串/],
  ['non-list attributes', (v) => { v.nodes[0].attributes = 'title'; }, /列表/],
  ['non-string method', (v) => { v.nodes[0].methods = [null]; }, /字符串/],
  ['non-string multiplicity', (v) => { v.edges[0].sourceMultiplicity = 1; }, /字符串/],
  ['invalid coordinate', (v) => { v.nodes[0].position.x = Infinity; }, /坐标/],
  ['coordinate beyond limit', (v) => { v.nodes[0].position.y = -1000001; }, /坐标/],
  ['width below minimum', (v) => { v.nodes[0].size.width = 159; }, /尺寸/],
  ['height below minimum', (v) => { v.nodes[0].size.height = 99; }, /尺寸/],
  ['size above maximum', (v) => { v.nodes[0].size.width = 2001; }, /尺寸/],
  ...[['root', (v) => v], ['node', (v) => v.nodes[0]], ['position', (v) => v.nodes[0].position], ['size', (v) => v.nodes[0].size], ['edge', (v) => v.edges[0]]].map(([name, select]) => [`unknown ${name} field`, (v) => { select(v).typo = true; }, /不支持的字段/]),
];
for (const [name, mutate, error] of invalid) {
  test(`validation rejects ${name}`, () => {
    const value = file(); mutate(value);
    assert.throws(() => parse(value), error);
  });
}
test('inclusive coordinate and dimension boundaries are accepted', () => {
  const value = file();
  value.nodes[0].position = { x: -1000000, y: 1000000 };
  value.nodes[0].size = { width: 160, height: 100 };
  value.nodes[1].size = { width: 2000, height: 2000 };
  assert.deepEqual(toFile(parse(value)), value);
});
test('malformed YAML, duplicate keys and oversized input are rejected', () => {
  for (const text of ['nodes: [', 'version: 1\nversion: 1\nnodes: []\nedges: []', 'a'.repeat(500001)]) {
    assert.throws(() => parseDiagram(text));
  }
});
test('excessive YAML aliases are rejected before model validation', () => {
  const aliases = `seed: &a [a,b,c,d,e,f,g,h,i,j]\nexpanded: &b [${Array(20).fill('*a').join(',')}]\nresult: [${Array(20).fill('*b').join(',')}]`;
  assert.throws(() => parseDiagram(aliases), /alias/i);
});
test('API example adapts to the file model and rejects broken references', () => {
  const value = file();
  const api = { nodes: value.nodes.map((n) => ({ id: n.id, position: n.position, data: { name: n.name, attributes: n.attributes, methods: n.methods } })), edges: value.edges };
  const diagram = fromApi(api);
  assert.equal(diagram.name, '图书借阅类图');
  assert.equal(diagram.nodes[0].data.name, 'Book<T>');
  assert.deepEqual(toFile(diagram).edges, value.edges);
  api.edges[0].source = 'missing';
  assert.throws(() => fromApi(api), /端点/);
  assert.throws(() => fromApi({ nodes: {} }), /格式/);
});
test('history supports multiple undo/redo steps without mutating old snapshots', () => {
  const initial = { past: [], present: 'A', future: [] };
  const edited = record(record(initial, 'B'), 'C');
  const undone = travel(travel(edited, 'undo'), 'undo');
  assert.equal(undone.present, 'A');
  assert.deepEqual(travel(travel(undone, 'redo'), 'redo'), edited);
  assert.deepEqual(initial, { past: [], present: 'A', future: [] });
});
test('no-op history preserves redo; new edits discard redo', () => {
  const undone = travel(record({ past: [], present: 'A', future: [] }, 'B'), 'undo');
  assert.equal(record(undone, 'A'), undone);
  assert.deepEqual(record(undone, 'C'), { past: ['A'], present: 'C', future: [] });
  assert.equal(travel(undone, 'undo'), undone);
  const redone = travel(undone, 'redo');
  assert.equal(travel(redone, 'redo'), redone);
});
test('history retains only the most recent 100 undo steps', () => {
  let history = { past: [], present: '0', future: [] };
  for (let i = 1; i <= 105; i++) history = record(history, String(i));
  assert.equal(history.past.length, 100);
  for (let i = 0; i < 100; i++) history = travel(history, 'undo');
  assert.equal(history.present, '5');
  assert.equal(travel(history, 'undo'), history);
});
test('wrapping preserves Unicode content; long content expands class height', () => {
  const text = '类图😀Book'.repeat(20);
  assert.equal(wrap(text, 100).join(''), text);
  const data = parse(file()).nodes[0].data;
  const layout = classLayout({ ...data, name: text, attributes: Array(20).fill(text) });
  assert.ok(layout.height > data.height);
  assert.equal(classLayout({ ...data, height: 1500 }).height, 1500);
});
test('SVG escapes user content and includes complete graph bounds', () => {
  const diagram = parse(file());
  const { svg, width, height } = exportSvg(diagram);
  assert.equal(width, 850);
  assert.equal(height, 460);
  assert.ok(svg.includes('viewBox="-120 -150 850 460"'));
  assert.ok(svg.includes('图书系统 &lt;设计&gt;'));
  assert.ok(svg.includes('Book&lt;T&gt;'));
  assert.ok(svg.includes('借阅 &amp; 归还'));
  assert.ok(svg.includes('0..*'));
  const hostile = classSvg({ ...diagram.nodes[0].data, name: '<script>&"\'' });
  assert.ok(!hostile.includes('<script>'));
  assert.ok(hostile.includes('&lt;script&gt;&amp;&quot;&apos;'));
  assert.throws(() => exportSvg(emptyDiagram()), /添加类/);
});
test('UML arrow direction and realization dashes appear in exported SVG', () => {
  for (const kind of ['association', 'inheritance', 'realization', 'aggregation', 'composition']) {
    const value = file(); value.edges[0].kind = kind;
    const { svg } = exportSvg(parse(value));
    const edge = svg.match(/<path d="[^"]+" fill="none"[^>]+/)[0];
    assert.equal(edge.includes('marker-end='), ['inheritance', 'realization'].includes(kind));
    assert.equal(edge.includes('marker-start='), ['aggregation', 'composition'].includes(kind));
    assert.equal(edge.includes('stroke-dasharray='), kind === 'realization');
    if (kind === 'aggregation' || kind === 'composition') assert.ok(edge.includes(`url(#uml-${kind})`));
  }
  assert.equal(relationStyle('association').markerEnd, undefined);
});

test('legacy version 1 documents without a theme open with the blue default', () => {
  const legacy = file(); delete legacy.theme;
  assert.equal(parse(legacy).theme, 'blue');
  assert.equal(toFile(parse(legacy)).theme, 'blue');
});

test('diagram themes round trip and can be undone without changing content or layout', () => {
  const original = parse(file());
  for (const theme of Object.keys(diagramThemes)) {
    const changed = { ...original, theme };
    const serialized = serializeDiagram(changed);
    assert.equal(parseDiagram(serialized).theme, theme);
    assert.deepEqual(toFile(changed).nodes, toFile(original).nodes);
    const history = record({ past: [], present: serializeDiagram(original), future: [] }, serialized);
    assert.deepEqual(parseDiagram(travel(history, 'undo').present), original);
  }
  for (const theme of ['unknown', '__proto__', '', null, 1, {}]) {
    assert.throws(() => parse({ ...file(), theme }), /图稿主题/);
  }
});

test('screen SVG and exported SVG use the same palette; export overrides do not mutate the document', () => {
  const document = parse(file());
  const before = serializeDiagram(document);
  for (const [theme, palette] of Object.entries(diagramThemes)) {
    const result = exportSvg(document, theme);
    const nodeSvg = classSvg(document.nodes[0].data, theme);
    assert.ok(result.svg.includes(nodeSvg));
    assert.ok(result.svg.includes(`fill="${palette.background}"`));
    assert.ok(result.svg.includes(`stroke="${palette.line}"`));
    assert.ok(nodeSvg.includes(`fill="${palette.title}"`));
    assert.ok(!result.svg.includes('var(--'));
    assert.equal(result.width, exportSvg(document).width);
    assert.equal(result.height, exportSvg(document).height);
  }
  assert.equal(serializeDiagram(document), before);
  assert.equal(exportSvg({ ...document, theme: 'warm' }).svg, exportSvg(document, 'warm').svg);
});

test('interface preference handles unknown values and unavailable storage', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    for (const theme of ['cream', 'blue', 'coral', 'forest', 'unknown', '__proto__', null]) {
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem(key) { assert.equal(key, UI_THEME_STORAGE); return theme; } } });
      assert.equal(readUITheme(), ['cream', 'blue', 'coral', 'forest'].includes(theme) ? theme : 'coral');
    }
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('Storage unavailable'); } });
    assert.equal(readUITheme(), 'coral');
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});

test('mock initial generation creates a valid preview without mutating the original, and supports undo', () => {
  const original = { ...emptyDiagram(), theme: 'warm', name: '我的设计' };
  const before = serializeDiagram(original);
  const { plan } = createMockPlan(original, '生成图书借阅示例');
  assert.ok(plan);
  assert.equal(serializeDiagram(original), before);
  assert.equal(plan.next.name, '我的设计');
  assert.equal(plan.next.theme, 'warm');
  assert.equal(plan.next.nodes.length, 3);
  assert.equal(plan.next.edges.length, 2);
  const applied = applyMockPlan(original, plan);
  const history = record({ past: [], present: before, future: [] }, serializeDiagram(applied));
  assert.deepEqual(parseDiagram(travel(history, 'undo').present), original);
  assert.deepEqual(parseDiagram(travel(travel(history, 'undo'), 'redo').present), applied);
  assert.ok(createMockPlan(applied, '生成图书借阅示例').message);
});

test('mock attribute edits target one class and preserve other members, relationships and positions', () => {
  const original = libraryExample();
  const { plan } = createMockPlan(original, '给 Book 添加属性 author: string');
  assert.ok(plan);
  const next = applyMockPlan(original, plan);
  assert.deepEqual(next.edges, original.edges);
  for (let i = 0; i < original.nodes.length; i++) {
    const before = original.nodes[i], after = next.nodes[i];
    if (before.id !== 'book') assert.deepEqual(after, before);
    else {
      assert.deepEqual(after.position, before.position);
      assert.deepEqual(after.data, { ...before.data, attributes: [...before.data.attributes, '- author: string'] });
    }
  }
  assert.ok(createMockPlan(next, '给 Book 添加属性 author: string').message);
  assert.ok(createMockPlan(original, '给选中类添加属性 id: string').message);
  assert.equal(createMockPlan(original, '给选中类添加属性 description: string', 'loan').plan.affected[0], 'loan');
  const ambiguous = { ...original, nodes: [...original.nodes, { ...original.nodes[0], id: 'another', data: { ...original.nodes[0].data, name: 'Book' } }] };
  assert.ok(createMockPlan(ambiguous, '给 Book 添加属性 author: string').message);
});

test('mock class additions avoid both edge and node ID collisions, and do not reposition existing content', () => {
  const original = libraryExample();
  original.edges[0].id = 'mock-class-1';
  const { plan } = createMockPlan(original, '新增类 Payment');
  assert.ok(plan);
  assert.equal(plan.next.nodes.at(-1).id, 'mock-class-2');
  assert.deepEqual(plan.next.nodes.slice(0, -1), original.nodes);
  assert.deepEqual(plan.next.edges, original.edges);
  assert.ok(createMockPlan(plan.next, '新增类 Payment').message);
  original.nodes[0].position.x = 1_000_000;
  assert.ok(createMockPlan(original, '新增类 Payment').message);
});

test('mock layout changes coordinates only and separates the actual measured class boxes', () => {
  const original = libraryExample();
  original.nodes[0].data.attributes = Array(30).fill('- longAttribute: string');
  const { plan } = createMockPlan(original, '整理当前布局');
  assert.ok(plan);
  const next = applyMockPlan(original, plan);
  assert.deepEqual(next.edges, original.edges);
  assert.equal(next.theme, original.theme);
  const boxes = next.nodes.map(node => ({ ...node.position, ...classLayout(node.data) }));
  for (let i = 0; i < next.nodes.length; i++) {
    assert.deepEqual(next.nodes[i].data, original.nodes[i].data);
    for (let j = i + 1; j < next.nodes.length; j++) {
      const a = boxes[i], b = boxes[j];
      assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
    }
  }
  assert.ok(createMockPlan(next, '整理当前布局').message);
});

test('mock rejects unsupported instructions and stale previews, while transient selection remains compatible', () => {
  const original = libraryExample();
  const before = serializeDiagram(original);
  for (const command of ['删除全部内容', '请删除 Book 然后给 Book 添加属性 x: string', '', '整理当前布局并删除类']) {
    assert.ok(createMockPlan(original, command).message);
    assert.equal(serializeDiagram(original), before);
  }
  const { plan } = createMockPlan(original, '新增类 Payment');
  assert.throws(() => applyMockPlan({ ...original, name: 'Changed' }, plan), /图稿已变化/);
  assert.throws(() => applyMockPlan({ ...original, theme: 'warm' }, plan), /图稿已变化/);
  original.nodes[0].selected = true;
  assert.equal(applyMockPlan(original, plan).nodes.length, 4);
});
