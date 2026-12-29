import { useState, useEffect } from 'react';
import api from '../../services/api';
import Dialog from '../common/Dialog';
import StorageBreakdownWidget from '../storage/StorageBreakdownWidget';
import { useAuth } from '../../context/AuthContext';
import { formatDate } from '../../utils/formatters';
export default function AccountControls() {
  const { user } = useAuth();
  const [sessions, set] = useState([]);
  const [stats, update] = useState(null);
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const [deleting, show] = useState(false);
  async function run(work) {
    wait(true);
    fail('');
    try {
      await work();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  async function load() {
    set((await api.get('/account/sessions')).data);
    update((await api.get('/files/stats')).data);
  }
  useEffect(() => {
    run(load);
  }, []);
  return (
    <section className="cv-panel space-y-3 my-4 text-sm">
      <h2 className="font-bold text-base">Devices and vault data</h2>
      {sessions.map((s, i) => (
        <p key={i}>
          {s.current ? 'This computer' : s.device} · Session expires {formatDate(s.expires)}
        </p>
      ))}
      <div className="cv-tools">
        <button
          disabled={busy}
          className="cv-btn"
          onClick={() =>
            run(async () => {
              await api.delete('/account/sessions');
              await load();
            })
          }
        >
          Sign out all other devices
        </button>
        <button
          disabled={busy}
          className="cv-btn"
          onClick={() =>
            run(async () => {
              const { data } = await api.get('/account/export');
              await (await import('../../services/archive')).archive(data.files, data);
            })
          }
        >
          Export vault ZIP
        </button>
        <button disabled={busy} className="cv-btn danger" onClick={() => show(true)}>
          Delete account
        </button>
      </div>
      <p className="cv-muted">
        Export includes trash and folder metadata. Use a trusted computer and allow space for the full
        archive.
      </p>
      {busy && <p role="status">Working…</p>}
      {error && !deleting && (
        <p role="alert">
          {error}{' '}
          <button className="cv-btn" onClick={() => run(load)}>
            Refresh
          </button>
        </p>
      )}
      {stats && (
        <details>
          <summary>Storage breakdown</summary>
          <StorageBreakdownWidget stats={stats} user={user} />
        </details>
      )}
      {deleting && (
        <Dialog title="Delete your account?" close={() => show(false)}>
          <p>
            This permanently removes files, folders, links, sessions and recovery codes. This cannot be
            undone.
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const password = e.target.elements.password.value;
              run(async () => {
                await api.delete('/account', { data: { password } });
                location.replace('/');
              });
            }}
          >
            <input
              className="cv-field w-full"
              aria-label="Confirm password"
              type="password"
              name="password"
              autoComplete="off"
              required
              placeholder="Current password"
            />
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} className="cv-btn danger">
              Permanently delete account
            </button>
          </form>
        </Dialog>
      )}
    </section>
  );
}
