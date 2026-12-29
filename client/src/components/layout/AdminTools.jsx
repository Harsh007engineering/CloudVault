import { useEffect, useState } from 'react';
import { formatDate, formatBytes } from '../../utils/formatters';
import api from '../../services/api';
export default function AdminTools({ page, pages, setPage, metrics, reload }) {
  const [events, set] = useState([]);
  const [status, health] = useState('Checking storage…');
  const [result, report] = useState('');
  const [busy, wait] = useState(false);
  useEffect(() => {
    const check = () =>
      api
        .get('/health')
        .then(({ data }) =>
          health(data.storageProvider.toUpperCase() + ' connected · MongoDB connected')
        )
        .catch(() => health('Storage or database unavailable'));
    check();
    const timer = setInterval(check, 30000);
    api
      .get('/admin/events')
      .then((r) => set(r.data))
      .catch((e) => report(e.message));
    return () => clearInterval(timer);
  }, [metrics]);
  async function scan(repair) {
    if (
      repair &&
      !confirm('Correct usage totals and queue deletion of unreferenced objects older than one day?')
    )
      return;
    wait(true);
    try {
      const { data } = await api.post('/admin/reconcile', { repair });
      if (repair) await api.post('/admin/maintenance');
      report(
        (repair ? 'Repaired' : 'Found') +
          ' · ' +
          data.mismatches +
          ' quota differences · ' +
          data.orphans +
          ' orphaned objects'
      );
      reload();
    } catch (e) {
      report(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section id="storage-tools" className="cv-panel text-xs space-y-3 mb-4">
      <div className="cv-tools">
        <strong>{status}</strong>
        <button className="cv-btn" disabled={busy} onClick={() => scan(false)}>
          Check storage
        </button>
        <button className="cv-btn" disabled={busy} onClick={() => scan(true)}>
          Reconcile
        </button>
      </div>
      {metrics && (
        <div className="cv-tools">
          <progress
            aria-label="Used quota"
            max={metrics.totalStorageLimit || 1}
            value={metrics.totalStorageUsed}
          />
          {formatBytes(metrics.totalStorageUsed)} of {formatBytes(metrics.totalStorageLimit)}
        </div>
      )}
      <p role="status">{busy ? 'Checking accounts…' : result}</p>
      <details>
        <summary>Recent security events</summary>
        <ol className="max-h-48 overflow-auto">
          {events.map((e) => (
            <li key={e._id}>
              {formatDate(e.at)} · {e.action} · {e.actor?.slice(-6) || 'Public'}
            </li>
          ))}
        </ol>
      </details>
      <div className="cv-tools">
        <button className="cv-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        {page} / {Math.max(1, pages)}
        <button className="cv-btn" disabled={page >= pages} onClick={() => setPage(page + 1)}>
          Next
        </button>
      </div>
    </section>
  );
}
