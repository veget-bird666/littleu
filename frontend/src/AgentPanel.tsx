import { useEffect, useRef, useState } from 'react';
import { serializeDiagram, type Diagram } from './diagram';
import { createMockPlan, type MockPlan } from './mockAgent';

type Props = { diagram: Diagram; selectedId?: string; blocked: boolean; previewing: boolean; onPreview: (plan: MockPlan | null) => void; onApply: (plan: MockPlan) => string | null };
type Message = { role: 'user' | 'assistant'; text: string };
const stages = ['读取当前类与关系', '构建演示修改', '校验数据并准备预览'];

export default function AgentPanel({ diagram, selectedId, blocked, previewing, onPreview, onApply }: Props) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [plan, setPlan] = useState<MockPlan | null>(null);
  const [stage, setStage] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const sequence = useRef(0);
  const conversation = useRef<HTMLDivElement>(null);
  const selected = diagram.nodes.find(node => node.id === selectedId);
  const stale = !!plan && plan.base !== serializeDiagram(diagram);
  const busy = stage !== null;
  useEffect(() => () => { timers.current.forEach(clearTimeout); sequence.current++; }, []);
  useEffect(() => { const element = conversation.current; if (element) element.scrollTop = element.scrollHeight; }, [messages, stage, plan, notice]);

  function send(text = input) {
    if (!text.trim() || blocked || busy) return;
    const command = text.trim();
    setInput(''); setNotice(''); setPlan(null); onPreview(null);
    setMessages(previous => [...previous, { role: 'user', text: command }].slice(-16) as Message[]);
    setStage(0);
    const version = ++sequence.current;
    timers.current.forEach(clearTimeout);
    timers.current = [setTimeout(() => setStage(1), 350), setTimeout(() => setStage(2), 700), setTimeout(() => {
      if (version !== sequence.current) return;
      try {
        const result = createMockPlan(diagram, command, selectedId);
        if (result.plan) {
          setPlan(result.plan); onPreview(result.plan);
          setMessages(previous => [...previous, { role: 'assistant', text: '演示方案已就绪。先对照画布和修改清单，确认后再应用。' }].slice(-16) as Message[]);
        } else setMessages(previous => [...previous, { role: 'assistant', text: result.message }].slice(-16) as Message[]);
      } catch { setNotice('演示生成失败，原图稿保持不变。请缩小内容后重试。'); }
      setStage(null);
    }, 1050)];
  }
  function cancel() {
    timers.current.forEach(clearTimeout); sequence.current++;
    setStage(null); setNotice('已停止本次模拟，图稿没有变化。');
  }
  const suggestions = !diagram.nodes.length ? ['生成图书借阅示例', '新增类 Payment'] : [selected ? '给选中类添加属性 description: string' : '新增类 Payment', '整理当前布局'];
  return <div className="agent-panel">
    <div className="agent-title"><span className="agent-avatar">u<span>✦</span></span><div><strong>小U 设计搭档</strong><small>一起把设计想清楚</small></div><span className="mock-badge">MOCK</span></div>
    <div className="agent-disclosure"><span>◌</span>本地交互演示 · 未连接真实模型</div>
    <div className="agent-conversation" ref={conversation}>
      {!messages.length && <section className="agent-welcome"><span className="agent-welcome-symbol">✧</span><h3>想从哪里开始？</h3><p>我可以演示生成初稿、添加类与属性，或整理布局。每次修改都会先预览，确认后才写入图稿。</p><div className="agent-capabilities"><span>◇ 读懂图稿</span><span>＋ 局部修改</span><span>↗ 布局演示</span></div><div className="agent-demo-note">只支持演示指令；没有模型推理、视觉检查或评分。</div></section>}
      <div className="agent-messages" aria-live="polite" aria-relevant="additions text">{messages.map((message, index) => <div className={`agent-message ${message.role}`} key={index}><span>{message.role === 'user' ? '你' : '✦ 小U · 模拟回复'}</span><p>{message.text}</p></div>)}</div>
      {busy && <div className="agent-activity" role="status"><strong><span className="activity-dot"/>正在模拟执行</strong>{stages.map((text, index) => <div className={index <= stage! ? 'step-active' : ''} key={text}><span>{index < stage! ? '✓' : index === stage ? '◌' : '·'}</span>{text}</div>)}<button onClick={cancel}>停止模拟</button></div>}
      {plan && <section className="agent-plan" aria-label="修改方案"><div className="plan-kicker">{stale ? '方案已过期' : '修改预览 · 尚未写入'}</div><h3>{plan.title}</h3><p className="plan-scope">{plan.scope}</p><div className="plan-check">✓ 文件结构校验通过<span>确定性校验</span></div><div className="plan-changes">{plan.changes.map((change, index) => <div className="plan-change" key={index}><strong><span>{change.kind === 'add' ? '＋' : change.kind === 'move' ? '↗' : '↺'}</span>{change.element}</strong><del>{change.before}</del><ins>{change.after}</ins></div>)}</div>
        {stale && <p className="agent-warning" role="status">图稿已变化，请重新发送指令。旧方案不会覆盖新修改。</p>}
        <div className="plan-actions"><button className="secondary" disabled={blocked || stale} onClick={() => onPreview(previewing ? null : plan)}>{previewing ? '退出预览' : '画布预览'}</button><button className="primary" disabled={blocked || stale} onClick={() => { const error = onApply(plan); if (error) setNotice(error); else { setPlan(null); setNotice('已应用这次修改，可通过顶部“撤销”恢复。'); } }}>确认应用</button></div><button className="discard-plan" onClick={() => { setPlan(null); onPreview(null); setNotice('已放弃方案，图稿没有变化。'); }}>放弃方案</button>
      </section>}
      {notice && <div className="agent-notice" role="status">{notice}</div>}
    </div>
    <div className="agent-compose"><div className="agent-context"><span>◇ {selected ? `选中：${selected.data.name}` : `当前图稿 · ${diagram.nodes.length} 个类`}</span><span>仅本地</span></div><div className="agent-suggestions">{suggestions.map(text => <button disabled={blocked || busy} onClick={() => send(text)} key={text}>{text} ↗</button>)}</div>
      <form onSubmit={(event) => { event.preventDefault(); send(); }}><label className="sr-only" htmlFor="agent-input">给小U的指令</label><textarea id="agent-input" value={input} disabled={blocked || busy} maxLength={1000} placeholder={selected ? `例如：给选中类添加属性 author: string` : '例如：新增类 Payment'} onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} /><div className="agent-send-row"><span>Enter 发送 · Shift+Enter 换行</span><button type="submit" aria-label="发送演示指令" disabled={blocked || busy || !input.trim()}>↑</button></div></form>
      {blocked && <p className="agent-warning">请先完成拖动，或修正 / 放弃 YAML 草稿。</p>}
    </div>
  </div>;
}
