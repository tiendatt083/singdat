import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Không tìm thấy phần tử #root cho ứng dụng SingDat Mobile.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
