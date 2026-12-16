/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicShowcase } from './components/PublicShowcase';

export default function App() {
  const [view, setView] = useState<'public' | 'admin'>(() =>
    typeof window !== 'undefined' && window.location.hash === '#admin' ? 'admin' : 'public'
  );

  useEffect(() => {
    // Dynamically sync canonical link for SEO
    const canonicalHref = window.location.origin + window.location.pathname;
    let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalHref;

    let ogUrl = document.querySelector('meta[property="og:url"]') as HTMLMetaElement | null;
    if (!ogUrl) {
      ogUrl = document.createElement('meta');
      ogUrl.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrl);
    }
    ogUrl.content = canonicalHref;

    const handleHashChange = () => {
      setView(window.location.hash === '#admin' ? 'admin' : 'public');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const openAdmin = () => {
    window.history.replaceState(null, '', '#admin');
    setView('admin');
    window.scrollTo({ top: 0 });
  };

  const backToPublic = () => {
    window.history.replaceState(null, '', window.location.pathname);
    setView('public');
    window.scrollTo({ top: 0 });
  };

  return (
    <ErrorBoundary>
      {view === 'admin' ? (
        <AdminDashboard onBackToPublic={backToPublic} />
      ) : (
        <PublicShowcase onOpenAdmin={openAdmin} />
      )}
    </ErrorBoundary>
  );
}
