import { BrandMark } from '../components/common/Brand';
import { useState } from 'react';
import { formatBytes } from '../utils/formatters';
import api from '../services/api';
import ThemeToggle from '../components/common/ThemeToggle';
export default function SharedPage() {
  const [file, set] = useState();
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  async function submit(e) {
    e.preventDefault();
    wait(true);
    fail('');
    const body = {
      token: location.hash.slice(1),
      password: e.target.elements.password.value,
      action: file ? 'download' : 'view',
    };
    try {
      if (!file) set((await api.post('/shares/open', body)).data);
      else {
        const blob = await api.post('/shares/open', body, { responseType: 'blob' });
        if (blob.type.startsWith('application/json'))
          await (
            await import('../services/archive')
          ).saveDownload(JSON.parse(await blob.text()).data.url, file.name, file.size);
        else (await import('../services/archive')).save(blob, file.name);
      }
    } catch {
      fail('Link unavailable. Check the password or ask for a fresh link.');
    } finally {
      wait(false);
    }
  }
  return (
    <main className="min-h-dvh grid place-items-center p-3">
      <form className="cv-panel w-full max-w-md space-y-4" onSubmit={submit}>
        <ThemeToggle />
        <h1 className="flex items-center gap-2 text-lg sm:text-xl font-bold">
          <BrandMark className="w-8 h-8" /> Shared via CloudVault
        </h1>
        {file && (
          <p className="break-all">
            {file.name} · {formatBytes(file.size)}
          </p>
        )}
        <input
          name="password"
          className="cv-field w-full"
          placeholder="Password, if required"
          type="password"
          readOnly={!!file}
          autoComplete="off"
        />
        {error && <p role="alert">{error}</p>}
        <button className="cv-btn primary" disabled={busy}>
          {file ? 'Download' : 'Open link'}
        </button>
      </form>
    </main>
  );
}
