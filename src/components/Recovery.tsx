import { Component, useEffect, useState, type ReactNode } from 'react';
import {
  useIsMutating,
  useIsFetching,
  useQueryClient,
} from '@tanstack/react-query';
export class Recovery extends Component<{
  children: ReactNode;
  fallback?: ReactNode;
}> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    if (this.props.fallback === undefined) window.__hideBoot?.();
  }
  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;
    return (
      <main role="alert" className="card max-w-md mx-auto mt-16">
        <h1 className="h-title">Campus ERP couldn’t load this page</h1>
        <p className="my-4">
          Check your connection. Unsaved changes may be lost when you reload.
        </p>
        <button className="btn-primary" onClick={() => location.reload()}>
          Reload
        </button>{' '}
        <a href="/" className="btn-ghost">
          Home
        </a>
      </main>
    );
  }
}
export function Connection() {
  const [online, set] = useState(navigator.onLine);
  const client = useQueryClient();
  const [failed, report] = useState(false);
  const busy = useIsMutating() + useIsFetching();
  useEffect(() => {
    const check = () => set(navigator.onLine);
    window.addEventListener('online', check);
    window.addEventListener('offline', check);
    const cache = client.getQueryCache();
    const unsub = cache.subscribe(() =>
      report(
        cache.getAll().some((q) => q.isActive() && q.state.status === 'error'),
      ),
    );
    return () => {
      unsub();
      window.removeEventListener('online', check);
      window.removeEventListener('offline', check);
    };
  }, [client]);
  return (
    <div className="connection" role="status">
      {!online ? (
        'Offline · Changes may be unsynced'
      ) : failed ? (
        <button
          onClick={() =>
            void client.refetchQueries({
              type: 'active',
              predicate: (q) => q.state.status === 'error',
            })
          }
        >
          Some data couldn’t load · Retry
        </button>
      ) : busy ? (
        'Syncing…'
      ) : null}
    </div>
  );
}
