import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import AdminApp from './apps/AdminApp.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <AdminApp />
  </ErrorBoundary>
);
