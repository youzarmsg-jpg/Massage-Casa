/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicShowcase } from './components/PublicShowcase';

function isAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.hash === '#admin' ||
    window.location.pathname === '/admin' ||
    window.location.pathname === '/admin/'
  );
}

export default function App() {
  const [view, setView] = useState<'public' | 'admin'>(() =>
    isAdminRoute() ? 'admin' : 'public'
  );

  useEffect(() => {
    const syncRoute = () => {
      setView(isAdminRoute() ? 'admin' : 'public');
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  const backToPublic = () => {
    window.history.replaceState(null, '', '/');
    setView('public');
    window.scrollTo({ top: 0 });
  };

  return (
    <ErrorBoundary>
      {view === 'admin' ? (
        <AdminDashboard onBackToPublic={backToPublic} />
      ) : (
        <PublicShowcase />
      )}
    </ErrorBoundary>
  );
}
