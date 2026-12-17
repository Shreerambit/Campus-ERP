import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import './index.css';
import './orbit.css';
import './studio.css';
import Atmosphere from './components/Atmosphere';
import { AuthProvider, useAuth } from './lib/auth';
import { ThemeProvider } from './lib/theme';
import { TenantProvider, useTenant } from './lib/tenant';
import { ScopeProvider } from './lib/scope';
import { TeacherSubjectProvider } from './lib/teacherSubject';

import { NotificationProvider } from './lib/notifications';

/* Type helper for the global hider defined in index.html */
declare global {
  interface Window {
    __hideBoot?: () => void;
  }
}

import { MotionConfig } from 'framer-motion';
import { Recovery, Connection } from './components/Recovery';

if ('caches' in window) {
  void Promise.allSettled(
    ['supabase-cache', 'image-cache'].map((name) => caches.delete(name)),
  );
}
try {
  localStorage.removeItem('campus_erp_notifications_cache_v4');
} catch {}

function Account({ children }: React.PropsWithChildren) {
  const { user } = useAuth();
  const identity = JSON.stringify([
    user?.authUid,
    user?.role,
    user?.college_id,
    user?.id,
  ]);
  return <Queries key={identity}>{children}</Queries>;
}
function Queries({ children }: React.PropsWithChildren) {
  const [qc] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: true,
            refetchOnReconnect: true,
            retry: 1,
          },
        },
      }),
  );
  useEffect(() => () => qc.clear(), [qc]);
  return (
    <QueryClientProvider client={qc}>
      <Connection />
      {children}
    </QueryClientProvider>
  );
}

/**
 * Hides the inline boot loader in index.html as soon as the two things
 * we actually need are ready:
 *   1. Auth session rehydration finished
 *   2. Tenant list attempted (either resolved or errored)
 * Everything else lazy-loads.
 */
function BootReadyGate() {
  const { loading: authLoading } = useAuth();
  const { loading: tenantLoading } = useTenant();
  useEffect(() => {
    if (!authLoading && !tenantLoading) {
      const timer = setTimeout(() => {
        requestAnimationFrame(() => window.__hideBoot?.());
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [authLoading, tenantLoading]);
  return null;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Recovery>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <Atmosphere/>
          <TenantProvider>
            <AuthProvider>
              <Account>
                <NotificationProvider>
                  <ScopeProvider>
                    <TeacherSubjectProvider>
                      <BrowserRouter>
                        <BootReadyGate />
                        <App />
                      </BrowserRouter>
                    </TeacherSubjectProvider>
                  </ScopeProvider>
                </NotificationProvider>
              </Account>
            </AuthProvider>
          </TenantProvider>
        </ThemeProvider>
      </MotionConfig>
    </Recovery>
  </React.StrictMode>,
);
