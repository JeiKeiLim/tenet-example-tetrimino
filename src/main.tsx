import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import App from './App';
import './styles.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Root element #root was not found.');
}

const reactRoot = createRoot(root);

flushSync(() => {
  reactRoot.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
