import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { applyEdgeChanges, applyNodeChanges, Background, BackgroundVariant, BaseEdge, Controls, Handle, MiniMap, Position, ReactFlow, type EdgeProps, type NodeProps, type ReactFlowInstance } from '@xyflow/react';
import { emptyDiagram, parseDiagram, relations, serializeDiagram, type ClassData, type ClassEdge, type ClassNode, type Diagram, type Relation, type RelationData } from './diagram';
import { classLayout, classSvg, download, markerDefinitions, relationPath, relationStyle } from './drawing';
import { record, travel, type History } from './history';
import Home from './Home';
import ThemePicker from './ThemePicker';
import ExportDialog from './ExportDialog';
import AgentPanel from './AgentPanel';
import { applyMockPlan, libraryExample, type MockPlan } from './mockAgent';
import { DEFAULT_DIAGRAM_THEME, UI_THEME_STORAGE, diagramThemes, readUITheme, uiThemeBackgrounds, type DiagramTheme } from './themes';

const DiagramThemeContext = createContext<DiagramTheme>(DEFAULT_DIAGRAM_THEME);

const STORAGE = 'littleu.document.v1';
// getRandomValues also works on HTTP origins; randomUUID requires HTTPS/localhost.
function randomId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
type Editor = { diagram: Diagram; history: History };
function editorFor(diagram: Diagram): Editor { return { diagram, history: { past: [], present: serializeDiagram(diagram), future: [] } }; }
function initialDocument() {
  try {
    const saved = localStorage.getItem(STORAGE);
    if (saved) {
      const value = JSON.parse(saved) as { valid: string; draft?: string };
      return { editor: editorFor(parseDiagram(value.valid)), draft: value.draft, recovered: true, error: '' };
    }
  } catch { return { editor: editorFor(emptyDiagram()), draft: undefined, recovered: false, error: '本地草稿读取失败。可打开已保存的 YAML 文件。' }; }
  return { editor: editorFor(emptyDiagram()), draft: undefined, recovered: false, error: '' };
}
function UmlClass({ data }: NodeProps<ClassNode>) {
  const theme = useContext(DiagramThemeContext);
  const layout = classLayout(data);
  return <div className="uml-class" style={{ width: layout.width, height: layout.height }}>
    <Handle type="target" position={Position.Left} />
    <div aria-label={`类 ${data.name}`} dangerouslySetInnerHTML={{ __html: classSvg(data, theme) }} />
    <Handle type="source" position={Position.Right} />
  </div>;
}
function UmlRelation(props: EdgeProps<ClassEdge>) {
  const palette = diagramThemes[useContext(DiagramThemeContext)];
  const [path, x, y] = relationPath(props.sourceX, props.sourceY, props.targetX, props.targetY);
  const style = relationStyle(props.data?.kind ?? 'association');
  const label = (value: string, px: number, py: number) => <text x={px} y={py} textAnchor="middle" className="relation-label">{value}</text>;
  return <><BaseEdge id={props.id} path={path} markerStart={style.markerStart} markerEnd={style.markerEnd} style={{ stroke: props.selected ? 'var(--coral)' : palette.line, strokeWidth: props.selected ? 2.6 : 1.6, strokeDasharray: style.strokeDasharray }} />
    {label(typeof props.label === 'string' ? props.label : '', x, y - 8)}
    {label(props.data?.sourceMultiplicity ?? '', props.sourceX + 25, props.sourceY - 10)}
    {label(props.data?.targetMultiplicity ?? '', props.targetX - 25, props.targetY - 10)}</>;
}
const nodeTypes = { umlClass: UmlClass }, edgeTypes = { umlRelation: UmlRelation };
const errorText = (error: unknown) => error instanceof Error ? error.message : '操作失败';
const fileName = (name: string) => (name.trim() || '类图').replace(/[\\/:*?"<>|]/g, '_');

export default function App() {
  const [uiTheme, setUITheme] = useState(readUITheme);
  const [appearanceError, setAppearanceError] = useState('');
  const [page, setPage] = useState<'home' | 'editor'>('home');
  const [showSource, setShowSource] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'layers' | 'properties'>('layers');
  const [preview, setPreview] = useState<MockPlan | null>(null);
  const [zoom, setZoom] = useState(1);
  const [initial] = useState(initialDocument);
  const [editor, setEditor] = useState(initial.editor);
  const { diagram, history } = editor;
  const { nodes, edges } = diagram;
  const [yamlText, setYamlText] = useState(initial.draft ?? history.present);
  const [yamlPending, setYamlPending] = useState(initial.draft !== undefined);
  const [yamlError, setYamlError] = useState('');
  const [message, setMessage] = useState(initial.error || (initial.recovered ? '已恢复本地草稿' : '可以新建类图或加载后端示例'));
  const [storageError, setStorageError] = useState('');
  const [exportRequest, setExportRequest] = useState<{ diagram: Diagram; format: 'png' | 'svg' } | null>(null);
  const [selection, setSelection] = useState<{ type: 'node' | 'edge'; id: string } | null>(null);
  const [newRelation, setNewRelation] = useState<Relation>('association');
  const [fitVersion, setFitVersion] = useState(0);
  const flow = useRef<ReactFlowInstance<ClassNode, ClassEdge> | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const draft = useRef(initial.draft !== undefined);
  const editGroup = useRef<string | null>(null);
  const requestVersion = useRef(0);
  const current = useRef(editor); current.current = editor;
  const dragging = nodes.some((node) => node.dragging);
  const blocked = yamlPending || !!yamlError || dragging;
  const previewing = !!preview && !blocked && preview.base === history.present;
  const canvasDiagram = previewing ? preview.next : diagram;
  const canvasNodes = useMemo(() => previewing ? canvasDiagram.nodes.map(node => ({ ...node, className: preview.affected.includes(node.id) ? 'mock-affected' : undefined })) : nodes, [previewing, canvasDiagram.nodes, nodes, preview]);
  const selectedNode = selection?.type === 'node' ? nodes.find((node) => node.id === selection.id) : undefined;
  const selectedEdge = selection?.type === 'edge' ? edges.find((edge) => edge.id === selection.id) : undefined;
  const palette = diagramThemes[diagram.theme];
  const graphStyle = { '--graph-background': palette.background, '--graph-node': palette.node, '--graph-text': palette.text, background: palette.background } as CSSProperties;

  useEffect(() => {
    document.documentElement.dataset.uiTheme = uiTheme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', uiThemeBackgrounds[uiTheme]);
    try { localStorage.setItem(UI_THEME_STORAGE, uiTheme); setAppearanceError(''); }
    catch { setAppearanceError('本次外观已生效，但浏览器无法记住主题偏好。'); }
  }, [uiTheme]);

  function commit(update: (previous: Diagram) => Diagram, group?: string) {
    requestVersion.current++;
    const merge = !!group && editGroup.current === group;
    editGroup.current = group ?? null;
    setEditor((previous) => {
      const next = update(previous.diagram), text = serializeDiagram(next);
      // Enforce exactly the same invariants for the inspector and YAML editor.
      parseDiagram(text);
      return { diagram: next, history: merge && previous.history.present !== text ? { ...previous.history, present: text, future: [] } : record(previous.history, text) };
    });
  }
  function replaceDocument(next: Diagram, notice: string) {
    setPreview(null);
    draft.current = false; editGroup.current = null;
    commit(() => next);
    setYamlText(serializeDiagram(next)); setYamlPending(false); setYamlError(''); setSelection(null); setMessage(notice); setFitVersion((v) => v + 1);
  }
  function undoRedo(direction: 'undo' | 'redo') {
    if (blocked || draft.current) return;
    requestVersion.current++; editGroup.current = null;
    setEditor((previous) => {
      const next = travel(previous.history, direction);
      return next === previous.history ? previous : { history: next, diagram: parseDiagram(next.present) };
    });
    setSelection(null);
  }
  useEffect(() => {
    if (!draft.current && !dragging) setYamlText(history.present);
  }, [history.present, dragging]);
  useEffect(() => {
    if (!yamlPending) return;
    const timer = window.setTimeout(() => {
      try {
        const next = parseDiagram(yamlText);
        commit(() => next); draft.current = false; setYamlError(''); setSelection(null);
      } catch (error) { setYamlError(errorText(error)); }
      setYamlPending(false);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [yamlText, yamlPending]);
  useEffect(() => {
    if (dragging) return;
    try {
      localStorage.setItem(STORAGE, JSON.stringify({ valid: history.present, ...(draft.current ? { draft: yamlText } : {}) }));
      setStorageError('');
    } catch { setStorageError('浏览器无法保存草稿，请下载 YAML 文件保存。'); }
  }, [history.present, yamlText, yamlPending, yamlError, dragging]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void flow.current?.fitView({ padding: .25 }); }, 80);
    return () => window.clearTimeout(timer);
  }, [fitVersion, page, showSource, previewing]);
  useEffect(() => {
    const listener = (event: BeforeUnloadEvent) => {
      if (draft.current || storageError) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('beforeunload', listener); return () => window.removeEventListener('beforeunload', listener);
  }, [storageError]);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (page !== 'editor' || exportRequest) return;
      const target = event.target as HTMLElement;
      const editing = target.closest('input,textarea,select,[contenteditable="true"]');
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === 's') { event.preventDefault(); if (!blocked && !draft.current) saveFile(); }
      if (!editing && ['z', 'y'].includes(event.key.toLowerCase())) { event.preventDefault(); undoRedo(event.shiftKey || event.key.toLowerCase() === 'y' ? 'redo' : 'undo'); }
    };
    window.addEventListener('keydown', listener); return () => window.removeEventListener('keydown', listener);
  });

  function loadExample() {
    replaceDocument(libraryExample(diagram.theme), '已加载本地图书借阅示例，可撤销恢复原图');
    setPreview(null); setInspectorTab('layers');
  }
  function acceptPlan(plan: MockPlan): string | null {
    if (blocked || draft.current) return '请先完成拖动或修正 YAML 草稿。';
    try {
      const next = applyMockPlan(current.current.diagram, plan);
      commit(() => next); setPreview(null); setSelection(null); setFitVersion(value => value + 1);
      setMessage(`已应用模拟方案：${plan.title}。可撤销恢复。`);
      return null;
    } catch (error) { return errorText(error); }
  }
  async function openFile(file: File) {
    const version = ++requestVersion.current;
    try {
      if (file.size > 2_000_000) throw new Error('文件过大，请使用小于 2 MB 的 YAML 文件');
      const next = parseDiagram(await file.text());
      if (version === requestVersion.current) replaceDocument(next, `已打开 ${file.name}，可撤销恢复原图`);
    } catch (error) { setMessage(`打开失败：${errorText(error)}，当前图保持不变`); }
  }
  function saveFile() {
    download(new Blob([serializeDiagram(current.current.diagram)], { type: 'application/yaml;charset=utf-8' }), `${fileName(current.current.diagram.name)}.yaml`);
    setMessage('已下载 YAML 文件，可通过“打开”继续编辑');
  }
  function updateNode(patch: Partial<ClassData>, group: string) {
    commit((previous) => ({ ...previous, nodes: previous.nodes.map((node) => node.id === selectedNode?.id ? { ...node, data: { ...node.data, ...patch } } : node) }), group);
  }
  function updateEdge(patch: Partial<RelationData> & { label?: string }, group: string) {
    const { label, ...data } = patch;
    commit((previous) => ({ ...previous, edges: previous.edges.map((edge) => edge.id === selectedEdge?.id ? { ...edge, ...(label !== undefined ? { label } : {}), data: { ...edge.data!, ...data } } : edge) }), group);
  }
  function deleteSelection() {
    commit((previous) => {
      const removed = new Set(previous.nodes.filter((node) => node.selected || node.id === selectedNode?.id).map((node) => node.id));
      return { ...previous, nodes: previous.nodes.filter((node) => !removed.has(node.id)), edges: previous.edges.filter((edge) => !removed.has(edge.source) && !removed.has(edge.target) && !edge.selected && edge.id !== selectedEdge?.id) };
    });
    setSelection(null);
  }
  function addClass() {
    const id = `class-${randomId()}`;
    const center = flow.current?.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 }) ?? { x: 100, y: 100 };
    commit((previous) => ({ ...previous, nodes: [...previous.nodes.map((node) => ({ ...node, selected: false })), { id, type: 'umlClass', position: center, selected: true, data: { name: `NewClass${previous.nodes.length + 1}`, attributes: [], methods: [], width: 230, height: 160 } }] }));
    setSelection({ type: 'node', id });
  }
  const appearance = <><ThemePicker value={uiTheme} onChange={setUITheme} />{appearanceError && <span className="appearance-error" role="status">{appearanceError}</span>}</>;
  if (page === 'home') return <Home appearance={appearance} name={diagram.name} count={nodes.length} hasDraft={initial.recovered || nodes.length > 0 || history.past.length > 0 || draft.current}
    onContinue={() => setPage('editor')}
    onNew={() => { if (!draft.current) replaceDocument(emptyDiagram(), '已新建空白图，可撤销恢复原图'); else setMessage('请先修正或放弃 YAML 草稿，再新建类图'); setPage('editor'); }}
    onOpen={(file) => { setPage('editor'); void openFile(file); }}
    onExample={() => { setPage('editor'); if (!draft.current) void loadExample(); }} />;
  return <div className="app editor-app">
    <header className="header"><div className="brand"><div className="logo">u</div><div><div className="editor-breadcrumb">我的学习空间 <span>/ UML 类图</span></div><h1 className="editor-document-name" title={diagram.name}>{diagram.name}</h1></div></div>
      <div className="toolbar">
        {appearance}
        <button onClick={() => { setPreview(null); setPage('home'); }}>← 工作台</button>
        <button aria-pressed={showSource} onClick={() => setShowSource(value => !value)}>{showSource ? '小U 助手' : 'YAML 源码'}</button>
        <button disabled={blocked} onClick={() => replaceDocument(emptyDiagram(), '已新建空白图，可撤销恢复原图')}>新建</button>
        <button disabled={blocked} onClick={() => fileInput.current?.click()}>打开 YAML</button>
        <button disabled={blocked} onClick={saveFile}>保存 YAML</button>
        <button disabled={blocked || !history.past.length} onClick={() => undoRedo('undo')} title="Ctrl+Z">撤销</button>
        <button disabled={blocked || !history.future.length} onClick={() => undoRedo('redo')} title="Ctrl+Shift+Z / Ctrl+Y">重做</button>
        <label className="graph-theme-picker"><span>图稿主题</span><select aria-label="图稿主题" value={diagram.theme} disabled={blocked} onChange={(event) => { const theme = event.target.value as DiagramTheme; commit((previous) => ({ ...previous, theme })); }}>{Object.entries(diagramThemes).map(([key, value]) => <option key={key} value={key}>{value.name}</option>)}</select></label>
        <button disabled={blocked || !nodes.length} onClick={() => setExportRequest({ diagram, format: 'png' })}>导出 PNG</button>
        <button disabled={blocked || !nodes.length} onClick={() => setExportRequest({ diagram, format: 'svg' })}>导出 SVG</button>
      </div>
      <input hidden ref={fileInput} type="file" accept=".yaml,.yml,application/yaml,text/yaml" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void openFile(file); }} />
    </header>
    <div className="document-status" role="status">{message}<span className={storageError ? 'error' : ''}>{storageError || (draft.current ? '文本草稿已在本机暂存' : '最近编辑自动保存在本机浏览器')}</span></div>
    <main className="workspace">
      <aside className="sidebar" onFocusCapture={() => { editGroup.current = null; }}>
        <div className="editor-section-title"><span>设计工具箱</span><span className="editor-class-tag">CLASS</span></div>
        <label>图名称<input aria-label="图名称" value={diagram.name} disabled={blocked} onChange={(event) => commit((previous) => ({ ...previous, name: event.target.value }), 'document-name')} /></label>
        <button className="primary" disabled={blocked} onClick={addClass}>＋ 添加类</button>
        <button className="secondary" disabled={blocked} onClick={loadExample}>◇ 载入图书借阅示例</button>
        <label className="field">新连线类型<select value={newRelation} disabled={blocked} onChange={(event) => setNewRelation(event.target.value as Relation)}>{Object.entries(relations).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <div className="inspector-tabs" role="tablist" aria-label="图层与属性"><button role="tab" aria-selected={inspectorTab === 'layers'} aria-controls="layers-panel" id="layers-tab" onClick={() => setInspectorTab('layers')}>图层 <span>{nodes.length + edges.length}</span></button><button role="tab" aria-selected={inspectorTab === 'properties'} aria-controls="properties-panel" id="properties-tab" onClick={() => setInspectorTab('properties')}>属性</button></div>
        <section className="layer-panel" id="layers-panel" role="tabpanel" aria-labelledby="layers-tab" hidden={inspectorTab !== 'layers'}><div className="layer-group-title">类 <span>{nodes.length}</span></div>{nodes.map(node => <button className={`layer-item ${selectedNode?.id === node.id ? 'active' : ''}`} key={node.id} onClick={() => { setSelection({ type: 'node', id: node.id }); setInspectorTab('properties'); }}><span className="layer-icon">C</span><span>{node.data.name}<small>{node.data.attributes.length} 属性 · {node.data.methods.length} 方法</small></span><span>↗</span></button>)}{!nodes.length && <p className="layer-empty">还没有类，添加一个类或让小U演示生成初稿。</p>}<div className="layer-group-title">关系 <span>{edges.length}</span></div>{edges.map(edge => <button className={`layer-item relation-item ${selectedEdge?.id === edge.id ? 'active' : ''}`} key={edge.id} onClick={() => { setSelection({ type: 'edge', id: edge.id }); setInspectorTab('properties'); }}><span>↗</span><span>{nodes.find(node => node.id === edge.source)?.data.name} → {nodes.find(node => node.id === edge.target)?.data.name}<small>{relations[edge.data?.kind ?? 'association']}</small></span></button>)}</section>
        <section className="inspector" id="properties-panel" role="tabpanel" aria-labelledby="properties-tab" hidden={inspectorTab !== 'properties'}><div className="eyebrow">PROPERTIES</div><h3>{selectedEdge ? '关系属性' : '类属性'}</h3>
          <fieldset disabled={blocked}>
            {selectedNode ? <>
              <label>类名<input value={selectedNode.data.name} onChange={(event) => updateNode({ name: event.target.value }, `name-${selectedNode.id}`)} /></label>
              <label className="field">属性（每行一项）<textarea aria-label="类属性列表" value={selectedNode.data.attributes.join('\n')} onChange={(event) => updateNode({ attributes: event.target.value === '' ? [] : event.target.value.split('\n') }, `attributes-${selectedNode.id}`)} /></label>
              <label className="field">方法（每行一项）<textarea aria-label="类方法列表" value={selectedNode.data.methods.join('\n')} onChange={(event) => updateNode({ methods: event.target.value === '' ? [] : event.target.value.split('\n') }, `methods-${selectedNode.id}`)} /></label>
              <div className="size-fields">{(['width', 'height'] as const).map((key) => <label key={key}>{key === 'width' ? '宽度' : '最小高度'}<input type="number" min={key === 'width' ? 160 : 100} max={2000} value={selectedNode.data[key]} onChange={(event) => { const value = event.target.valueAsNumber; if (Number.isFinite(value) && value >= (key === 'width' ? 160 : 100) && value <= 2000) updateNode({ [key]: value }, `${key}-${selectedNode.id}`); }} /></label>)}</div>
              <p className="muted">内容较多时自动增高。换行与尺寸会保存在文件中。</p>
            </> : selectedEdge ? <>
              <label>关系类型<select value={selectedEdge.data?.kind} onChange={(event) => updateEdge({ kind: event.target.value as Relation }, `kind-${selectedEdge.id}`)}>{Object.entries(relations).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="field">关系名称<input value={typeof selectedEdge.label === 'string' ? selectedEdge.label : ''} onChange={(event) => updateEdge({ label: event.target.value }, `label-${selectedEdge.id}`)} /></label>
              {(['source', 'target'] as const).map((end) => <label className="field" key={end}>{end === 'source' ? '起点（整体 / 子类）' : '终点（部分 / 父类）'}<select aria-label={`${end === 'source' ? '起点' : '终点'}类`} value={selectedEdge[end]} onChange={(event) => commit((previous) => ({ ...previous, edges: previous.edges.map((edge) => edge.id === selectedEdge.id ? { ...edge, [end]: event.target.value } : edge) }))}>{nodes.map((node) => <option key={node.id} value={node.id}>{node.data.name} ({node.id.slice(0, 12)})</option>)}</select></label>)}
              <label className="field">起点多重性<input placeholder="例如 1、0..*" value={selectedEdge.data?.sourceMultiplicity ?? ''} onChange={(event) => updateEdge({ sourceMultiplicity: event.target.value }, `sourceMultiplicity-${selectedEdge.id}`)} /></label>
              <label className="field">终点多重性<input placeholder="例如 0..1、*" value={selectedEdge.data?.targetMultiplicity ?? ''} onChange={(event) => updateEdge({ targetMultiplicity: event.target.value }, `targetMultiplicity-${selectedEdge.id}`)} /></label>
              <p className="muted">继承 / 实现箭头指向终点；聚合 / 组合菱形位于起点。</p>
            </> : <p className="muted">点击类或关系，在此编辑。支持框选后批量删除。</p>}
            {(selectedNode || selectedEdge) && <button className="secondary danger" onClick={deleteSelection}>删除选中元素</button>}
          </fieldset>
        </section>
        <section className="tips"><h3>画布操作</h3><p>右侧圆点连接到目标类左侧圆点</p><p>Shift 拖动框选，Delete 删除</p><p>Ctrl+Z 撤销，Ctrl+Shift+Z 重做</p><p>文本框内使用原生文本撤销；画布操作可用顶部按钮撤销。</p></section>
      </aside>
      <DiagramThemeContext.Provider value={diagram.theme}><section className={`canvas ${blocked ? 'canvas-paused' : ''} ${previewing ? 'is-previewing' : ''}`} style={graphStyle} aria-label="UML 编辑画布" inert={yamlPending || !!yamlError}>
        <svg width="0" height="0" aria-hidden="true" className="marker-definitions"><defs dangerouslySetInnerHTML={{ __html: markerDefinitions(diagram.theme) }} /></svg>
        <div className="canvas-label"><span className="canvas-dot" />{previewing ? '方案预览' : '设计画布'} <span>{canvasDiagram.nodes.length} 个类 · {canvasDiagram.edges.length} 条关系</span></div>
        {previewing && <div className="preview-banner" role="status"><span>◌ 预览中 · 尚未修改图稿</span><button onClick={() => setPreview(null)}>退出预览</button></div>}
        <div className="canvas-tools"><button disabled={blocked || previewing} onClick={addClass} title="添加类">＋ 添加类</button><span/><button onClick={() => void flow.current?.fitView({ padding: .25 })}>⤢ 适应画布</button></div>
        <ReactFlow<ClassNode, ClassEdge> nodes={canvasNodes} edges={canvasDiagram.edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} style={{ background: palette.background }}
          nodesDraggable={!previewing} nodesConnectable={!previewing} elementsSelectable={!previewing}
          onMoveEnd={(_, viewport) => setZoom(viewport.zoom)}
          onInit={(instance) => { flow.current = instance; void instance.fitView({ padding: .25 }); }}
          onNodesChange={(changes) => {
            if (draft.current) return;
            if (previewing) { const dimensions = changes.filter(change => change.type === 'dimensions'); if (dimensions.length) setPreview(previous => previous ? { ...previous, next: { ...previous.next, nodes: applyNodeChanges(dimensions, previous.next.nodes) } } : null); return; }
            const update = (previous: Diagram) => { const nextNodes = applyNodeChanges(changes, previous.nodes); const ids = new Set(nextNodes.map((node) => node.id)); return { ...previous, nodes: nextNodes, edges: previous.edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target)) }; };
            if (changes.some((change) => change.type === 'remove')) commit(update);
            else setEditor((previous) => ({ ...previous, diagram: update(previous.diagram) }));
          }}
          onEdgesChange={(changes) => { if (draft.current || previewing) return; const update = (previous: Diagram) => ({ ...previous, edges: applyEdgeChanges(changes, previous.edges) }); if (changes.some((change) => change.type === 'remove')) commit(update); else setEditor((previous) => ({ ...previous, diagram: update(previous.diagram) })); }}
          onNodeDragStart={() => { requestVersion.current++; editGroup.current = null; }}
          onNodeDragStop={() => commit((previous) => previous)}
          onBeforeDelete={async ({ nodes: removedNodes, edges: removedEdges }) => {
            if (draft.current || previewing) return false;
            const ids = new Set(removedNodes.map((node) => node.id)), edgeIds = new Set(removedEdges.map((edge) => edge.id));
            commit((previous) => ({ ...previous, nodes: previous.nodes.filter((node) => !ids.has(node.id)), edges: previous.edges.filter((edge) => !edgeIds.has(edge.id) && !ids.has(edge.source) && !ids.has(edge.target)) })); setSelection(null); return false;
          }}
          onConnect={(connection) => { if (!draft.current && !previewing) commit((previous) => ({ ...previous, edges: [...previous.edges, { id: `relation-${randomId()}`, type: 'umlRelation', source: connection.source, target: connection.target, label: '', data: { kind: newRelation, sourceMultiplicity: '', targetMultiplicity: '' } }] })); }}
          onNodeClick={(_, node) => { if (!previewing) { setSelection({ type: 'node', id: node.id }); setInspectorTab('properties'); } }} onEdgeClick={(_, edge) => { if (!previewing) { setSelection({ type: 'edge', id: edge.id }); setInspectorTab('properties'); } }} onPaneClick={() => setSelection(null)}
          deleteKeyCode={['Backspace', 'Delete']} fitView fitViewOptions={{ padding: .25 }} minZoom={.1} maxZoom={2}>
          <Background variant={BackgroundVariant.Dots} gap={22} size={1} color={palette.grid} /><Controls showInteractive={false} /><MiniMap nodeColor={palette.border} maskColor="#8080801a" pannable zoomable />
        </ReactFlow>
        {!canvasDiagram.nodes.length && <div className="editor-empty-canvas"><span>◇</span><h2>让第一个类，连接你的想法</h2><p>手动添加一个类，或在右侧让小U演示生成初稿。</p><button onClick={addClass} disabled={blocked}>＋ 添加第一个类</button><small>拖动调整位置 · 从连接点绘制关系</small></div>}
        <div className="canvas-footer"><span>{previewing ? '只读预览 · 确认后可撤销' : 'Shift 框选 · Delete 删除'} </span><span>{diagramThemes[diagram.theme].name} <i/> {Math.round(zoom * 100)}%</span></div>
      </section></DiagramThemeContext.Provider>
      <aside className="editor-dock"><div className="dock-tabs" role="tablist" aria-label="助手与源码"><button role="tab" aria-selected={!(showSource || yamlPending || yamlError)} aria-controls="agent-panel" id="agent-tab" onClick={() => setShowSource(false)}>✦ 小U 助手 <span>MOCK</span></button><button role="tab" aria-selected={!!(showSource || yamlPending || yamlError)} aria-controls="source-panel" id="source-tab" onClick={() => setShowSource(true)}>〈/〉 源码</button></div>
      <div className="agent-tab-panel" id="agent-panel" role="tabpanel" aria-labelledby="agent-tab" hidden={!!(showSource || yamlPending || yamlError)}><AgentPanel diagram={diagram} selectedId={selectedNode?.id} blocked={blocked} previewing={previewing} onPreview={setPreview} onApply={acceptPlan} /></div>
      <div className="yaml-panel" id="source-panel" role="tabpanel" aria-labelledby="source-tab" style={{ display: showSource || yamlPending || yamlError ? undefined : 'none' }} aria-label="YAML 编辑器"><div className="yaml-heading"><div><div className="eyebrow">SOURCE</div><h3>YAML 源码</h3></div><span className="demo-badge">双向同步</span></div>
        <p className="muted">停止输入 600ms 后校验；拖动结束后写回坐标。错误草稿不会覆盖有效画布。</p>
        <label className="yaml-editor-label" htmlFor="yaml-source">图文档</label>
        <textarea id="yaml-source" spellCheck={false} value={yamlText} disabled={dragging} aria-describedby="yaml-feedback" aria-invalid={!!yamlError} onChange={(event) => { requestVersion.current++; draft.current = true; editGroup.current = null; setYamlText(event.target.value); setYamlPending(true); }} />
        <div id="yaml-feedback" className={`yaml-feedback ${yamlError ? 'error' : ''}`} role="status">{yamlPending ? '正在检查…' : yamlError ? `未应用：${yamlError}` : '源码与画布已同步'}</div>
        {(yamlPending || yamlError) && <button className="secondary" onClick={() => { draft.current = false; setYamlPending(false); setYamlError(''); setYamlText(history.present); }}>放弃草稿，恢复有效源码</button>}
      </div></aside>
    </main>
    {exportRequest && <ExportDialog diagram={exportRequest.diagram} initialFormat={exportRequest.format} onClose={() => setExportRequest(null)} onDone={(notice) => { setMessage(notice); setExportRequest(null); }} />}
  </div>;
}
