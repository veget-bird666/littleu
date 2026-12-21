import { useRef, useState } from 'react';
import type { ReactNode } from 'react';

type Props = { appearance: ReactNode; name: string; count: number; hasDraft: boolean; onContinue: () => void; onNew: () => void; onOpen: (file: File) => void; onExample: () => void };
const prompts = ['设计一个图书借阅系统，包含读者、图书和借阅记录', '帮我梳理校园二手交易平台的核心类与关系', '设计一个课程选课系统，包含学生、教师和课程'];

export default function Home({ appearance, name, count, hasDraft, onContinue, onNew, onOpen, onExample }: Props) {
  const [prompt, setPrompt] = useState('');
  const [notice, setNotice] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const recent = useRef<HTMLElement>(null);
  return <div className="home-shell">
    <aside className="home-nav">
      <a className="home-brand" href="#" aria-label="小U工作台"><span className="home-logo">u<span>✦</span></span><strong>小U<span>LittleU</span></strong></a>
      <div className="nav-caption">你的设计小搭档</div>
      <nav aria-label="主导航"><button className="nav-item active" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><span>⌂</span>开始设计<span className="nav-dot" /></button><button className="nav-item" onClick={() => recent.current?.scrollIntoView({ behavior: 'smooth' })}><span>▤</span>最近图稿</button><button className="nav-item" onClick={onExample}><span>◇</span>探索示例<span className="nav-arrow">↗</span></button></nav>
      <div className="nav-tip"><span>✧</span><strong>从一个小想法开始</strong><p>让复杂的关系，慢慢清晰起来。</p><button onClick={onNew}>画一张空白类图 ↗</button></div>
      <div className="nav-footer"><span className="avatar">U</span><div>我的学习空间<small>图稿保存在本机浏览器</small></div></div>
    </aside>
    <main className="home-main">
      <header className="home-topbar"><span>工作台 <span className="breadcrumb">/ 开始设计</span></span><div className="appearance-controls">{appearance}<span className="local-pill"><i />本地工作空间</span></div></header>
      <div className="home-content">
        <section className="welcome">
          <div className="welcome-tag"><span>✦</span> 把灵感变成看得见的设计</div>
          <h1>嗨，今天有什么<span className="title-accent">好想法？<svg viewBox="0 0 190 12" aria-hidden="true"><path d="M3 8 Q85 -2 185 7" /></svg></span><span className="greeting-spark">✳</span></h1>
          <p>和小U一起，从一句话开始，理清你的系统设计。</p>
          <form className="prompt-card" onSubmit={(event) => { event.preventDefault(); setNotice('AI 生成正在准备中。你可以先复制这段想法，创建空白类图，或打开示例开始探索。'); }}>
            <label htmlFor="design-prompt" className="sr-only">描述你想设计的系统</label>
            <textarea id="design-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="例如：我想设计一个图书借阅系统，有读者、图书和借阅记录……" maxLength={10000} />
            <div className="prompt-bottom"><span className="diagram-chip">◇ UML 类图 <span>⌄</span></span><button className="generate-button" type="submit" disabled={!prompt.trim()}><span>✦</span>开始设计 <span>↗</span></button></div>
          </form>
          <div className="prompt-meta"><span>✧ AI 生成功能筹备中 · 当前可使用类图编辑器</span><span>想法不必完整，先迈出第一步</span></div>
          {notice && <div className="home-notice" role="status">{notice}<button onClick={onNew}>创建空白类图 →</button></div>}
          <div className="prompt-suggestions"><span>没有头绪？试试</span>{['图书借阅系统', '校园二手平台', '课程选课系统'].map((text, i) => <button key={text} onClick={() => { setPrompt(prompts[i]); setNotice(''); }}>{text} ↗</button>)}</div>
        </section>
        <section className="quick-section" aria-labelledby="quick-title"><div className="section-heading"><h2 id="quick-title">也可以这样开始</h2><span>你的思路，不止一种起点</span></div>
          <div className="quick-grid">
            <button className="quick-card" onClick={onNew}><span className="quick-icon lavender">＋</span><div><h3>从空白开始</h3><p>自由绘制，把脑海中的关系连接起来</p></div><span className="quick-arrow">↗</span></button>
            <button className="quick-card" onClick={() => file.current?.click()}><span className="quick-icon peach">↥</span><div><h3>打开已有图稿</h3><p>导入 YAML 文件，继续上次的思考</p></div><span className="quick-arrow">↗</span></button>
            <button className="quick-card planned" onClick={() => setNotice('图片导入尚未开放。后续将支持将类图截图或清晰手绘照片转换为可核对的编辑草稿。')}><span className="quick-icon mint">▧</span><div><h3>让草图变清晰 <small>即将开放</small></h3><p>从手绘照片或截图中，拾起你的灵感</p></div></button>
          </div>
          <input ref={file} type="file" hidden accept=".yaml,.yml,application/yaml,text/yaml" onChange={(event) => { const selected = event.target.files?.[0]; event.target.value = ''; if (selected) onOpen(selected); }} />
        </section>
        <section className="recent-section" ref={recent} aria-labelledby="recent-title"><div className="section-heading"><h2 id="recent-title">接着上次的灵感<span className="count-badge">{hasDraft ? 1 : 0}</span></h2><span>最近编辑</span></div>
          <div className="recent-grid">{hasDraft ? <button className="project-card" onClick={onContinue}><div className="diagram-preview"><span className="mini-class">Reader<small>− name: string</small><small>＋ borrow()</small></span><span className="mini-line"/><span className="mini-class second">{count ? 'Class' : 'Diagram'}<small>− attribute</small><small>＋ method()</small></span><span className="preview-label">UML 类图 · 示意封面</span></div><div className="project-info"><strong>{name}</strong><span>{count} 个类 · 本机最近草稿 <span>↗</span></span></div></button> : <div className="empty-recent"><span>✎</span><strong>你的第一张图稿，从这里开始</strong><p>创建并编辑类图后，可以在这里继续。</p><button onClick={onNew}>新建类图 →</button></div>}
          <button className="example-card" onClick={onExample}><div><span className="example-tag">跟着示例试一试</span><h3>一本书，如何连接<br/>一整个借阅系统？</h3><p>打开图书借阅类图，探索类与关系。</p><span className="example-link">打开示例 <span>↗</span></span></div><span className="book-art" aria-hidden="true">▤<span>✦</span></span></button></div>
        </section>
        <footer className="home-footer">小U陪你，把每一个想法理清楚。<span>MADE FOR YOUR NEXT IDEA ✦</span></footer>
      </div>
    </main>
  </div>;
}
