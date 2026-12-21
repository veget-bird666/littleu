import { uiThemes, type UITheme } from './themes';

export default function ThemePicker({ value, onChange }: { value: UITheme; onChange: (theme: UITheme) => void }) {
  return <label className="theme-picker"><span className={`theme-dot theme-dot-${value}`} aria-hidden="true" />
    <span className="sr-only">界面主题</span>
    <select aria-label="界面主题" value={value} onChange={(event) => onChange(event.target.value as UITheme)}>
      {Object.entries(uiThemes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  </label>;
}
