import { useState, lazy, Suspense } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/useTheme';
import Dialog from '../components/common/Dialog';
import LabHygieneModal from '../components/layout/LabHygieneModal';
import RenameModal from '../components/modals/RenameModal';
import FileUploadModal from '../components/modals/FileUploadModal';
import XPFilePropertiesModal from '../components/xp/XPFilePropertiesModal';
import XPAboutModal from '../components/xp/XPAboutModal';
import ShareDialog from './ShareDialog';
import api from '../services/api';
const Preview = lazy(() => import('../components/modals/FilePreviewModal'));
function Move({ v, item, folder }) {
  const [to, set] = useState(folder ? item.parentId || '' : item.folderId || '');
  const path = (f) => {
    const p = v.folders.find((x) => x._id === f.parentId);
    return (p ? path(p) + '/' : '') + f.name;
  };
  return (
    <div className="cv-tools">
      <select
        aria-label="Destination folder"
        className="cv-field flex-1"
        value={to}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">My files</option>
        {v.folders
          .filter((f) => f._id !== item._id)
          .map((f) => (
            <option key={f._id} value={f._id}>
              {path(f)}
            </option>
          ))}
      </select>
      <button className="cv-btn" onClick={() => v.move(folder ? 'folder' : 'file', item._id, to)}>
        Move
      </button>
    </div>
  );
}
function Commands({ v }) {
  const [search, set] = useState('');
  const commands = [
    ['Upload', () => v.open('upload')],
    ['New folder', () => v.open('new')],
    ['Trash', () => v.go('', 'trash')],
    ['My files', () => v.go()],
    ['Starred', () => v.go('', 'starred')],
    ...v.folders.map((f) => [f.name, () => v.go(f._id)]),
    ...v.files.map((f) => [f.originalName, () => v.open(v.trash ? 'actions' : 'preview', f)]),
  ];
  return (
    <Dialog title="Find files or commands" close={v.close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          v.go();
          v.setSearch(search);
        }}
      >
        <input
          autoFocus
          className="cv-field w-full"
          aria-label="Find files or commands"
          value={search}
          onChange={(e) => set(e.target.value)}
          placeholder="Enter to search the vault"
        />
      </form>
      <div className="grid gap-1">
        {commands
          .filter(([c]) => c.toLowerCase().includes(search.toLowerCase()))
          .slice(0, 15)
          .map(([label, action], i) => (
            <button key={i} className="cv-btn truncate" onClick={action}>
              {label}
            </button>
          ))}
      </div>
    </Dialog>
  );
}
export default function VaultDialogs({ v }) {
  const { logout } = useAuth();
  const { isXP } = useTheme();
  if (!v.modal) return null;
  const { kind, item } = v.modal;
  const props = { isOpen: true, onClose: v.close, file: item };
  if (kind === 'commands') return <Commands v={v} />;
  if (kind === 'upload')
    return <FileUploadModal {...props} dropped={item} folderId={v.folder} onUploadSuccess={v.refresh} />;
  if (kind === 'preview')
    return (
      <Suspense fallback={<Dialog title="Loading preview…" close={v.close} />}>
        <Preview v={v} file={item} />
      </Suspense>
    );
  if (kind === 'rename') return <RenameModal {...props} onRenamed={v.refresh} />;
  if (kind === 'about') return <XPAboutModal {...props} user={v.user} />;
  if (kind === 'properties') return <XPFilePropertiesModal {...props} />;
  if (kind === 'logout')
    return (
      <LabHygieneModal
        {...props}
        onConfirmLogout={() => logout().catch(() => alert('Sign-out failed. Please retry.'))}
      />
    );
  if (kind === 'share') return <ShareDialog file={item} close={v.close} />;
  const bin = isXP ? 'Recycle Bin' : 'Trash';
  if (kind === 'empty' || kind === 'delete') {
    const empty = kind === 'empty';
    const remove = (permanent) =>
      v.run(
        async () => {
          if (empty) {
            let remaining;
            do {
              remaining = (await api.delete('/files/trash')).data.remaining;
            } while (remaining);
          } else
            await api.post('/files/batch-delete' + (permanent ? '?permanent=true' : ''), {
              fileIds: item.map((f) => f._id),
            });
        },
        permanent ? 'Permanently deleted' : 'Moved to ' + bin
      );
    return (
      <Dialog
        close={v.close}
        title={empty ? 'Empty ' + bin + '?' : 'Remove ' + item.length + ' file(s)?'}
      >
        <p>
          {empty ? 'All items in ' + bin + ' will be lost.' : item.map((f) => f.originalName).join(', ')}
        </p>
        <p>Permanent deletion cannot be undone. Files in {bin} can be restored for 30 days.</p>
        <div className="cv-tools">
          {!v.trash && (
            <button disabled={v.busy} className="cv-btn primary" onClick={() => remove(false)}>
              Move to {bin}
            </button>
          )}
          <button disabled={v.busy} className="cv-btn danger" onClick={() => remove(true)}>
            Delete permanently now
          </button>
        </div>
      </Dialog>
    );
  }
  if (kind === 'new' || kind === 'folder') {
    const url = '/folders/' + item?._id;
    return (
      <Dialog title={item?.name || 'New folder'} close={v.close}>
        <form
          className="cv-tools"
          onSubmit={(e) => {
            e.preventDefault();
            const name = e.target.elements.folder.value;
            v.run(
              () =>
                item ? api.patch(url, { name }) : api.post('/folders', { name, parentId: v.folder }),
              'Folder saved'
            );
          }}
        >
          <input
            className="cv-field flex-1"
            aria-label="Folder name"
            name="folder"
            required
            maxLength="200"
            defaultValue={item?.name}
          />
          <button className="cv-btn primary" disabled={v.busy}>
            {item ? 'Rename' : 'Create'}
          </button>
        </form>
        {item && (
          <>
            <Move v={v} item={item} folder />
            <p>
              Merging moves contents up one level and keeps both copies of duplicate files. Rename
              conflicting subfolders first.
            </p>
            <div className="cv-tools">
              <button
                className="cv-btn"
                onClick={() => {
                  if (confirm('Merge into parent and remove this folder?'))
                    v.run(() => api.delete(url + '?merge=true'), 'Merged');
                }}
              >
                Merge into parent
              </button>
              <button
                className="cv-btn danger"
                onClick={() => v.run(() => api.delete(url), 'Folder removed')}
              >
                Delete empty folder
              </button>
            </div>
          </>
        )}
      </Dialog>
    );
  }
  return (
    <Dialog title={item.originalName} close={v.close}>
      <div className="cv-tools">
        {v.trash ? (
          <button
            className="cv-btn primary"
            onClick={() => v.run(() => api.post('/files/' + item._id + '/restore'), 'Restored')}
          >
            Restore
          </button>
        ) : (
          <>
            <button className="cv-btn" onClick={() => v.open('preview', item)}>
              Preview
            </button>
            <button className="cv-btn" onClick={() => v.download(item)}>
              Download
            </button>
            <button className="cv-btn" onClick={() => v.open('rename', item)}>
              Rename
            </button>
            <button className="cv-btn" onClick={() => v.open('share', item)}>
              Share
            </button>
            {isXP && (
              <button className="cv-btn" onClick={() => v.open('properties', item)}>
                Properties
              </button>
            )}
          </>
        )}
        <button className="cv-btn danger" onClick={() => v.open('delete', [item])}>
          Delete
        </button>
      </div>
      {!v.trash && <Move v={v} item={item} />}
    </Dialog>
  );
}
