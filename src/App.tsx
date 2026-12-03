import { useEffect, useState } from 'react';
import AdminApp from './apps/AdminApp';
import PlayerApp from './apps/PlayerApp';
import { ErrorBoundary } from './components/ErrorBoundary';

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      window.location.pathname.toLowerCase().startsWith('/admin')
  );

  useEffect(() => {
    const onPopState = () => {
      setIsAdminRoute(window.location.pathname.toLowerCase().startsWith('/admin'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openAdmin = () => {
    if (typeof window !== 'undefined' && !window.location.pathname.toLowerCase().startsWith('/admin')) {
      window.history.pushState({}, '', '/admin');
    }
    setIsAdminRoute(true);
  };

  const openPlayer = () => {
    if (typeof window !== 'undefined' && window.location.pathname.toLowerCase().startsWith('/admin')) {
      window.history.pushState({}, '', '/');
    }
    setIsAdminRoute(false);
  };

  return (
    <ErrorBoundary>
      {isAdminRoute ? (
        <AdminApp onOpenPlayer={openPlayer} />
      ) : (
        <PlayerApp onOpenAdmin={openAdmin} />
      )}
    </ErrorBoundary>
  );
}
