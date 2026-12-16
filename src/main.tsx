import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { prepareLocation } from './app/legacyLocation';
import './styles/index.css';

async function start() {
  await prepareLocation();
  const root = document.getElementById('root');
  if (!root) throw new Error('Missing #root element.');
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void start();
