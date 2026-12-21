import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import '@xyflow/react/dist/style.css';
import './style.css';
import './theme.css';
import './editor.css';
import { readUITheme } from './themes';

document.documentElement.dataset.uiTheme = readUITheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode><App /></StrictMode>,
);
