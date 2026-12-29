import {
  Folder,
  FolderPlus,
  Upload,
  Star,
  MoreHorizontal,
  Search,
  Grid2X2,
  List,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { formatBytes, formatDate, getFileTypeMeta } from '../utils/formatters';
import { useTheme } from '../context/useTheme';
import {
  XPFolderIcon,
  XPDocumentIcon,
  XPPdfIcon,
  XPImageIcon,
  XPCodeIcon,
  XPArchiveIcon,
} from '../components/xp/XPIcons';
const titles = {
  all: 'My files',
  starred: 'Starred',
  trash: 'Trash',
  recent: 'Recent files',
  document: 'Documents',
  image: 'Images',
  spreadsheet: 'Sheets',
  presentation: 'Presentations',
  code: 'Code',
  archive: 'Archives',
};
function Target({ v, id, label }) {
  return (
    <button
      className="cv-btn truncate max-w-full"
      onClick={() => v.go(id)}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => v.drop(e, id)}
    >
      {label}
    </button>
  );
}
export function Tree({ v, parent = '', depth = 0 }) {
  return (
    <div className="pl-2">
      {v.folders
        .filter((f) => (f.parentId || '') === parent)
        .map((f) => (
          <div key={f._id}>
            <Target v={v} id={f._id} label={'📁 ' + f.name} />
            {depth < 40 && <Tree v={v} parent={f._id} depth={depth + 1} />}
          </div>
        ))}
    </div>
  );
}
function FileRow({ v, f, xp }) {
  const meta = getFileTypeMeta(f.originalName, f.mimeType);
  const Icon = xp
    ? { image: XPImageIcon, archive: XPArchiveIcon, code: XPCodeIcon }[meta.category] ||
      (meta.type === 'PDF' ? XPPdfIcon : XPDocumentIcon)
    : meta.icon;
  const selected = v.selected.includes(f._id);
  const actions = (e) =>
    xp && !v.trash
      ? v.setMenu({ x: e.clientX || 20, y: e.clientY || 60, file: f })
      : v.open('actions', f);
  const grid = v.view === 'grid';
  const days = Math.max(
    0,
    Math.ceil((new Date(f.deletedAt).getTime() + 30 * 86400000 - Date.now()) / 86400000)
  );
  return (
    <article
      className={'cv-row ' + (selected ? 'chosen ' : '') + (grid ? 'tile' : '')}
      draggable={!v.trash}
      onDragStart={(e) => v.drag(e, 'file', f._id)}
      onContextMenu={(e) => {
        e.preventDefault();
        actions(e);
      }}
      onDoubleClick={() => !v.trash && v.open('preview', f)}
      onClick={(e) => {
        if (!e.target.closest('button,input')) v.toggle(f._id);
      }}
    >
      <input
        type="checkbox"
        checked={selected}
        onChange={() => v.toggle(f._id)}
        aria-label={'Select ' + f.originalName}
      />
      <button
        className="flex min-w-0 flex-1 gap-3 items-center text-left"
        onClick={(e) =>
          e.ctrlKey || e.metaKey ? v.toggle(f._id) : v.open(v.trash ? 'actions' : 'preview', f)
        }
      >
        <span className={'shrink-0 ' + (xp ? '' : 'p-2 rounded-lg ' + meta.color)}>
          <Icon className={grid ? 'w-8 h-8' : 'w-5 h-5'} />
        </span>
        <span className="min-w-0">
          <strong className="block truncate font-medium">{f.originalName}</strong>
          <small className="cv-muted">
            {formatBytes(f.size)} · {v.trash ? days + ' days left' : meta.type}
          </small>
        </span>
      </button>
      {!grid && (
        <span className="hidden lg:block cv-muted text-xs">
          {formatDate(f.deletedAt || f.createdAt)}
        </span>
      )}
      {!v.trash && (
        <button title={f.isStarred ? 'Unstar' : 'Star'} className="cv-icon" onClick={() => v.star(f)}>
          <Star size={17} className={f.isStarred ? 'fill-yellow-400 text-amber-600' : ''} />
        </button>
      )}
      <button className="cv-icon" aria-label={'Actions for ' + f.originalName} onClick={actions}>
        <MoreHorizontal size={19} />
      </button>
    </article>
  );
}
export default function Explorer({ v }) {
  const { isXP: xp } = useTheme();
  const Icon = xp ? XPFolderIcon : Folder;
  const bin = xp ? 'Recycle Bin' : 'Trash';
  const sub = v.folders.filter((f) =>
    v.search ? f.name.toLowerCase().includes(v.search.toLowerCase()) : (f.parentId || '') === v.folder
  );
  return (
    <section className={'min-w-0 flex-1 ' + (xp ? 'p-2 text-xs' : 'text-sm space-y-4')}>
      {v.user.recoveryCodesRemaining <= 1 && (
        <a className="block underline p-2 bg-amber-100 text-amber-950" href="/security">
          Only {v.user.recoveryCodesRemaining} recovery codes left. Generate a new set.
        </a>
      )}
      <div className="cv-tools justify-between">
        {!xp && (
          <h1 className="text-2xl font-bold tracking-tight truncate">
            {v.path.at(-1)?.name || titles[v.category] || 'My files'}
          </h1>
        )}
        <div className="cv-tools">
          <button className="cv-btn" onClick={() => v.go('', v.trash ? 'all' : 'trash')}>
            <Trash2 size={16} />
            {v.trash ? 'Back to files' : bin}
          </button>
          {!v.trash && (
            <>
              <button className="cv-btn" onClick={() => v.open('new')}>
                <FolderPlus size={16} />
                New folder
              </button>
              <button className="cv-btn primary" onClick={() => v.open('upload')}>
                <Upload size={16} />
                Upload
              </button>
            </>
          )}
        </div>
      </div>
      <nav className="cv-tools py-1" aria-label="Breadcrumb">
        <Target v={v} id="" label="My files" />
        {v.path.map((f) => (
          <Target key={f._id} v={v} id={f._id} label={'› ' + f.name} />
        ))}
        {v.trash && <span>› {bin}</span>}
      </nav>
      {v.trash && (
        <div className="cv-tools">
          <p>Files count toward storage for 30 days. Old share links stay revoked.</p>
          <button className="cv-btn danger" onClick={() => v.open('empty')}>
            Empty {bin}
          </button>
        </div>
      )}
      <div className="cv-tools py-1">
        <label className="flex gap-2 flex-1 min-w-0 items-center cv-field">
          <Search size={17} />
          <input
            ref={v.input}
            aria-label="Search files"
            className="w-full min-w-0 bg-transparent"
            placeholder={v.trash ? 'Search trash' : 'Search files'}
            value={v.search}
            onChange={(e) => v.setSearch(e.target.value)}
          />
        </label>
        <button className="cv-btn" onClick={() => v.open('commands')}>
          Ctrl K
        </button>
        <select
          className="cv-field"
          aria-label="Sort files"
          value={v.sort}
          onChange={(e) => v.setSort(e.target.value)}
        >
          {Object.entries({
            date_desc: 'Newest',
            date_asc: 'Oldest',
            name_asc: 'Name A–Z',
            name_desc: 'Name Z–A',
            size_desc: 'Largest',
            size_asc: 'Smallest',
            type_asc: 'Type',
          }).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <button
          className="cv-icon"
          title="Change view"
          onClick={() => v.setView(v.view === 'list' ? 'grid' : 'list')}
        >
          {v.view === 'list' ? <Grid2X2 size={17} /> : <List size={17} />}
        </button>
        <button className="cv-icon" title="Refresh" onClick={v.refresh}>
          <RefreshCw size={16} />
        </button>
      </div>
      {v.error ? (
        <div role="alert">
          {v.error}{' '}
          <button className="cv-btn" onClick={v.refresh}>
            Retry
          </button>
        </div>
      ) : v.loading ? (
        <div role="status" className="animate-pulse p-6 cv-panel">
          Loading files…
        </div>
      ) : (
        <>
          {!v.trash && v.category === 'all' && (
            <div className="cv-grid">
              {sub.map((f) => (
                <div
                  className="cv-row"
                  key={f._id}
                  draggable
                  onDragStart={(e) => v.drag(e, 'folder', f._id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => v.drop(e, f._id)}
                >
                  <button className="min-w-0 flex-1 flex gap-2 items-center" onClick={() => v.go(f._id)}>
                    <Icon className="w-6 h-6 text-blue-600 shrink-0" />
                    <span className="truncate">{f.name}</span>
                  </button>
                  <button
                    className="cv-icon"
                    aria-label={'Manage ' + f.name}
                    onClick={() => v.open('folder', f)}
                  >
                    <MoreHorizontal size={18} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {v.files.length > 0 ? (
            <>
              <div className="cv-tools py-2">
                <label className="cv-btn">
                  <input type="checkbox" checked={v.picked.length === v.files.length} onChange={v.all} />{' '}
                  {v.picked.length ? v.picked.length + ' selected' : 'Select all'}
                </label>
                {!!v.picked.length && (
                  <>
                    {!v.trash && (
                      <button className="cv-btn" disabled={v.busy} onClick={v.zip}>
                        Download ZIP
                      </button>
                    )}
                    <button className="cv-btn" onClick={v.remove}>
                      {v.trash ? 'Delete permanently' : 'Move to ' + bin}
                    </button>
                    <button className="cv-btn" onClick={() => v.select([])}>
                      Clear
                    </button>
                  </>
                )}
              </div>
              <div className={v.view === 'grid' ? 'cv-grid' : 'cv-list'}>
                {v.files.map((f) => (
                  <FileRow key={f._id} f={f} v={v} xp={xp} />
                ))}
              </div>
            </>
          ) : (
            <div className="cv-panel text-center py-10">
              <Icon className="mx-auto mb-3 w-9 h-9 text-blue-600" />
              <strong>
                {v.search ? 'No matching files' : v.trash ? bin + ' is empty' : 'No files here yet'}
              </strong>
              {!v.trash && <p className="cv-muted mt-2">Drop files here or choose Upload.</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
}
