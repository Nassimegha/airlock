import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
import SidePanelApp from './SidePanelApp';
import '@airlock/ui/styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SidePanelApp />
  </StrictMode>
);
