import { useEffect, useMemo, useRef, useState } from 'react';
import type { Diagram } from './diagram';
import { exportImage, exportSvg } from './drawing';
import { diagramThemes, type DiagramTheme } from './themes';

export default function ExportDialog({ diagram, initialFormat, onClose, onDone }: {
  diagram: Diagram; initialFormat: 'png' | 'svg'; onClose: () => void; onDone: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [theme, setTheme] = useState(diagram.theme);
  const [format, setFormat] = useState(initialFormat);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const preview = useMemo(() => {
    const result = exportSvg(diagram, theme);
    return { ...result, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.svg)}` };
  }, [diagram, theme]);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  async function download() {
    setBusy(true); setError('');
    try {
      await exportImage(diagram, format, theme);
      onDone(`已导出 ${format.toUpperCase()} · ${diagramThemes[theme].name}`);
    } catch (failure) { setError(failure instanceof Error ? failure.message : '导出失败，请重试'); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="export-dialog" aria-labelledby="export-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="export-heading"><div><span className="eyebrow">READY TO SHARE</span><h2 id="export-title">让设计，走进你的报告</h2></div><button type="button" className="dialog-close" aria-label="关闭导出预览" disabled={busy} onClick={onClose}>×</button></div>
    <p className="export-description">默认跟随图稿主题。这里的临时选择不会修改原图稿。</p>
    <div className="export-options"><label>导出风格<select aria-label="导出风格" value={theme} disabled={busy} onChange={(event) => setTheme(event.target.value as DiagramTheme)}>{Object.entries(diagramThemes).map(([key, value]) => <option key={key} value={key}>{value.name}{key === diagram.theme ? '（当前图稿）' : ''}</option>)}</select></label>
      <label>文件格式<select aria-label="导出格式" value={format} disabled={busy} onChange={(event) => setFormat(event.target.value as 'png' | 'svg')}><option value="png">PNG 图片</option><option value="svg">SVG 矢量图</option></select></label></div>
    <div className="export-preview"><img src={preview.url} alt={`${diagram.name}的${diagramThemes[theme].name}导出预览`} /></div>
    <div className="export-details"><span>{diagramThemes[theme].name} · 不含网格和编辑标记</span><span>SVG 尺寸 {Math.ceil(preview.width)} × {Math.ceil(preview.height)}</span></div>
    {format === 'png' && <p className="export-description">PNG 按图稿尺寸放大导出，大图会自动降低比例。</p>}
    {error && <p className="export-error" role="alert">{error}</p>}
    <div className="export-actions"><button className="secondary" disabled={busy} onClick={onClose}>取消</button><button className="primary" disabled={busy} onClick={() => void download()}>{busy ? '正在导出…' : `下载 ${format.toUpperCase()} ↗`}</button></div>
  </dialog>;
}
