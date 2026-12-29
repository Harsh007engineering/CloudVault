import { useState, useEffect, useRef } from 'react';
import { UploadCloud } from 'lucide-react';
import { transfer } from '../../services/transfer';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/useTheme';
import { formatBytes } from '../../utils/formatters';
export default function FileUploadModal(props) {
  return props.isOpen ? <Queue {...props} /> : null;
}
function Queue({ onClose, onUploadSuccess, dropped = [], folderId }) {
  const { isXP } = useTheme();
  const { user, updateStorage } = useAuth();
  const [items, set] = useState(() => Array.from(dropped, make));
  const [busy, setBusy] = useState(false);
  const running = useRef(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      running.current?.abort();
    };
  }, []);
  function make(file) {
    return { id: crypto.randomUUID(), file, name: file.name, mode: 'ask', state: 'Ready', percent: 0 };
  }
  function add(files) {
    set((prev) => [...prev, ...Array.from(files, make)]);
  }
  function patch(item, changes) {
    set((prev) => prev.map((i) => (i.id === item.id ? { ...i, ...changes } : i)));
  }
  async function run(rows) {
    setBusy(true);
    let changed = false;
    for (const item of rows) {
      if (!mounted.current) break;
      if (item.state === 'Saved') continue;
      const controller = new AbortController();
      running.current = controller;
      patch(item, { state: 'Uploading', percent: 0 });
      try {
        const result = await transfer(item.file, {
          ...item,
          folderId,
          signal: controller.signal,
          progress: (percent) =>
            patch(item, { percent, state: percent === 100 ? 'Verifying' : 'Uploading' }),
        });
        updateStorage(result.storageUsed, result.storageLimit);
        patch(item, { state: 'Saved', name: result.file.originalName });
        changed = true;
      } catch (err) {
        patch(item, {
          state: controller.signal.aborted ? 'Cancelled' : err.message || 'Transfer failed',
          percent: 0,
        });
      }
    }
    running.current = null;
    setBusy(false);
    if (changed) onUploadSuccess?.();
  }
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center p-2 bg-slate-950/60">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Upload files"
        className={
          isXP
            ? 'xp-window-dialog w-full max-w-lg max-h-[92dvh] overflow-auto'
            : 'w-full max-w-lg max-h-[92dvh] overflow-auto bg-white dark:bg-slate-900 shadow-xl rounded-2xl'
        }
      >
        <h2 className={isXP ? 'xp-titlebar' : 'px-5 pt-5 text-lg font-bold'}>
          {isXP ? 'Copying files to CloudVault' : 'Upload coursework'}
        </h2>
        <div className="p-4 space-y-3 text-sm">
          <p>
            {formatBytes(user.storageLimit - user.storageUsed)} available ·{' '}
            {formatBytes(user.maxFileSize || 26214400)} per file
          </p>
          <label
            className="block text-center cursor-pointer p-5 border-2 border-dashed rounded-lg"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!busy) add(e.dataTransfer.files);
            }}
          >
            <UploadCloud className="mx-auto mb-2" />
            Drop files here or browse
            <input
              className="block w-full mt-3"
              type="file"
              multiple
              disabled={busy}
              onChange={(e) => {
                add(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
          {items.map((i) => (
            <div key={i.id} className="border-t py-2 space-y-2">
              <input
                disabled={busy || i.state === 'Saved'}
                aria-label="Rename before upload"
                value={i.name}
                className="w-full bg-transparent border rounded px-2 py-1"
                onChange={(e) => patch(i, { name: e.target.value })}
              />
              <div className="flex flex-wrap items-center gap-2">
                {i.state !== 'Saved' && (
                  <select
                    aria-label="Duplicate filename"
                    className="dark:bg-slate-800"
                    disabled={busy}
                    value={i.mode}
                    onChange={(e) => patch(i, { mode: e.target.value })}
                  >
                    <option value="ask">Stop on duplicate</option>
                    <option value="keep">Keep both</option>
                    <option value="replace">Replace existing</option>
                  </select>
                )}
                {i.state === 'Uploading' ? (
                  <button onClick={() => running.current?.abort()}>Cancel</button>
                ) : (
                  !busy && (
                    <>
                      <button onClick={() => set(items.filter((x) => x !== i))}>Remove</button>
                      {!['Ready', 'Saved'].includes(i.state) && (
                        <button onClick={() => run([i])}>Retry</button>
                      )}
                    </>
                  )
                )}
              </div>
              <progress className="w-full" value={i.percent} max="100" />
              <p role="status">
                {i.state} · {i.percent}% · {formatBytes(i.file.size)}
              </p>
            </div>
          ))}
          <div className="flex justify-end gap-3">
            <button disabled={busy} data-dismiss onClick={onClose} className={isXP ? 'xp-btn' : 'p-2'}>
              Close
            </button>
            <button
              className={
                isXP ? 'xp-btn' : 'px-4 py-2 rounded-lg bg-blue-700 text-white disabled:opacity-60'
              }
              disabled={busy || !items.some((i) => i.state !== 'Saved')}
              onClick={() => run(items)}
            >
              Upload files
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
