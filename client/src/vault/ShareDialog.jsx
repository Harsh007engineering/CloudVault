import { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import Dialog from '../components/common/Dialog';
import { formatDate } from '../utils/formatters';
export default function ShareDialog({ file, close }) {
  const [links, set] = useState([]);
  const [url, show] = useState('');
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const load = useCallback(
    () =>
      api
        .get('/shares', { params: { fileId: file._id } })
        .then((r) => set(r.data))
        .catch((e) => fail(e.message)),
    [file]
  );
  useEffect(() => {
    load();
  }, [load]);
  async function create(e) {
    e.preventDefault();
    wait(true);
    fail('');
    const fields = e.target.elements;
    try {
      const { data } = await api.post('/shares', {
        fileId: file._id,
        hours: Number(fields.hours.value),
        password: fields.password.value,
      });
      show(location.origin + '/shared#' + data.token);
      fields.password.value = '';
      await load();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <Dialog title={'Share ' + file.originalName} close={close}>
      <p>
        Anyone with the link and password can download a copy. Revoking blocks new requests. Issued
        downloads can start for another minute.
      </p>
      <form className="space-y-3" onSubmit={create}>
        <label>
          Expires in{' '}
          <select name="hours" className="cv-field">
            <option value="1">1 hour</option>
            <option value="24">24 hours</option>
            <option value="168">7 days</option>
          </select>
        </label>
        <input
          className="cv-field w-full"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="Optional password · 8+ characters"
          aria-label="Optional password"
          minLength="8"
        />
        <button className="cv-btn primary" disabled={busy}>
          Create link
        </button>
      </form>
      {url && (
        <div className="cv-tools">
          <input
            className="cv-field flex-1"
            aria-label="Share link"
            onFocus={(e) => e.target.select()}
            readOnly
            value={url}
          />
          <button
            className="cv-btn"
            onClick={() =>
              navigator.clipboard.writeText(url).catch(() => fail('Select and copy the link manually.'))
            }
          >
            Copy link
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {links.map((link) => (
        <div key={link._id} className="cv-tools justify-between">
          <p>
            {formatDate(link.expires)}
            <br />
            {link.views} views · {link.downloads} download requests
          </p>
          <button
            className="cv-btn"
            onClick={async () => {
              try {
                await api.delete('/shares/' + link._id);
                show('');
                await load();
              } catch (e) {
                fail(e.message);
              }
            }}
          >
            Revoke
          </button>
        </div>
      ))}
    </Dialog>
  );
}
