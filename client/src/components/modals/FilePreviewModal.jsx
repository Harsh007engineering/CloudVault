import { useState, useEffect, lazy, Suspense } from 'react';
import Dialog from '../common/Dialog';
import { getFileDownloadUrl } from '../../services/api';
import { formatBytes, formatDate } from '../../utils/formatters';
import { useTheme } from '../../context/useTheme';
import { useToast } from '../../context/ToastContext';
const TextViewer = lazy(() => import('./TextViewer'));
export default function FilePreviewModal({ file, v }) {
  const { isXP } = useTheme();
  const toast = useToast();
  const [angle, rotate] = useState(0);
  const [scale, zoom] = useState(1);
  const [text, set] = useState();
  const [error, fail] = useState(false);
  const [retry, again] = useState(0);
  const [full, expand] = useState(false);
  const url = getFileDownloadUrl(file._id, true);
  const ext = file.originalName.split('.').pop().toLowerCase();
  const image = ['png', 'jpeg', 'jpg'].includes(ext);
  const plain = 'txt py java cpp c cs js jsx ts tsx html svg css json sql sh md csv'
    .split(' ')
    .includes(ext);
  useEffect(() => {
    if (!plain) return;
    const ac = new AbortController();
    fetch(url, { signal: ac.signal, cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.text();
      })
      .then(set)
      .catch(() => {
        if (!ac.signal.aborted) fail(true);
      });
    return () => ac.abort();
  }, [plain, url, retry]);
  const title = isXP
    ? (image ? 'Windows Picture and Fax Viewer' : plain ? 'Notepad' : 'Document Viewer') + ' — '
    : '';
  return (
    <Dialog wide close={v.close} title={title + file.originalName}>
      <div className="cv-tools">
        <button className="cv-btn primary" onClick={() => v.download(file)}>
          Download
        </button>
        <button className="cv-btn" onClick={() => v.star(file)}>
          {file.isStarred ? 'Unstar' : 'Star'}
        </button>
        {['share', 'rename', 'delete'].map((kind) => (
          <button
            key={kind}
            className="cv-btn capitalize"
            onClick={() => v.open(kind, kind === 'delete' ? [file] : file)}
          >
            {kind[0].toUpperCase() + kind.slice(1)}
          </button>
        ))}
        {image && (
          <>
            <button className="cv-btn" onClick={() => zoom(Math.max(0.25, scale - 0.25))}>
              −
            </button>
            {scale * 100}%
            <button className="cv-btn" onClick={() => zoom(Math.min(4, scale + 0.25))}>
              +
            </button>
            <button className="cv-btn" onClick={() => rotate(angle + 90)}>
              Rotate
            </button>
          </>
        )}
        {text && (
          <button
            className="cv-btn"
            onClick={() =>
              navigator.clipboard
                .writeText(text)
                .then(() => toast.success('Copied'))
                .catch(() => toast.error('Clipboard unavailable'))
            }
          >
            Copy text
          </button>
        )}
        <button className="cv-btn" onClick={() => expand(!full)}>
          {full ? 'Restore' : 'Expand'}
        </button>
      </div>
      <div className="cv-muted">
        {formatBytes(file.size)} · {formatDate(file.createdAt)} · {file.mimeType}
      </div>
      <div
        key={retry}
        className={
          'overflow-auto bg-slate-100 dark:bg-slate-950 rounded p-2 ' +
          (full ? 'h-[80dvh]' : 'max-h-[55dvh]')
        }
      >
        {error ? (
          <button
            className="cv-btn"
            onClick={() => {
              fail(false);
              again(retry + 1);
            }}
          >
            Preview failed · Retry
          </button>
        ) : image ? (
          <img
            src={url}
            alt={file.originalName}
            onError={() => fail(true)}
            className="mx-auto"
            style={{ width: scale * 100 + '%', maxWidth: 'none', transform: 'rotate(' + angle + 'deg)' }}
          />
        ) : ext === 'pdf' ? (
          <iframe title={file.originalName} src={url} className="w-full h-[53dvh]" />
        ) : ext === 'mp3' ? (
          <audio className="w-full" controls src={url} onError={() => fail(true)} />
        ) : ext === 'mp4' ? (
          <video className="w-full" controls src={url} onError={() => fail(true)} />
        ) : plain ? (
          <Suspense fallback="Loading preview…">
            {text === undefined ? 'Loading…' : <TextViewer ext={ext} text={text} />}
          </Suspense>
        ) : (
          'Download to open this file in its original application.'
        )}
      </div>
      {plain && file.size > 1048576 && <p>Showing the first MiB. Download for the complete file.</p>}
    </Dialog>
  );
}
