import { useState } from 'react';
import {
  FileCode2,
  FileText,
  FileSpreadsheet,
  Folder,
  Search,
  Star,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import { useTheme } from '../context/useTheme';
import { XPFolderIcon, XPDocumentIcon } from '../components/xp/XPIcons';
const samples = [
  {
    name: 'Physics lab report.pdf',
    size: '2.4 MiB',
    type: 'Documents',
    icon: FileText,
    color: 'bg-rose-100 text-rose-700',
    star: true,
  },
  {
    name: 'Graph traversal.py',
    size: '12 KiB',
    type: 'Code',
    icon: FileCode2,
    color: 'bg-blue-100 text-blue-700',
  },
  {
    name: 'Observations.csv',
    size: '86 KiB',
    type: 'Sheets',
    icon: FileSpreadsheet,
    color: 'bg-emerald-100 text-emerald-800',
  },
  {
    name: 'Assignment 03.sql',
    size: '24 KiB',
    type: 'Code',
    icon: FileCode2,
    color: 'bg-violet-100 text-violet-700',
  },
];
export default function Demo() {
  const { isXP } = useTheme();
  const [rows, set] = useState(samples);
  const [view, filter] = useState('All files');
  const [query, search] = useState('');
  const trash = isXP ? 'Recycle Bin' : 'Trash';
  const visible = rows.filter(
    (r) =>
      !!r.removed === (view === trash) &&
      (view !== 'Starred' || r.star) &&
      (view !== 'Code' || r.type === 'Code') &&
      r.name.toLowerCase().includes(query.toLowerCase())
  );
  const toggle = (row, k) => set(rows.map((r) => (r === row ? { ...r, [k]: !r[k] } : r)));
  const Icon = isXP ? XPFolderIcon : Folder;
  return (
    <section
      id="demo"
      aria-label="Interactive sample vault"
      className={isXP ? 'xp-window-dialog' : 'demo-frame'}
    >
      <div
        className={
          isXP ? 'xp-titlebar' : 'flex gap-2 items-center px-5 py-4 border-b dark:border-slate-700'
        }
      >
        <Icon className="w-5 h-5 text-blue-600" />
        <strong className={isXP ? 'xp-titlebar-text' : 'text-sm'}>Semester 4</strong>
        {!isXP && <span className="ml-auto text-xs cv-muted">Interactive demo</span>}
      </div>
      <div className="p-3 sm:p-5 space-y-3">
        <label className="cv-field w-full">
          <Search size={16} />
          <input
            aria-label="Search demo"
            placeholder="Search sample files"
            value={query}
            onChange={(e) => search(e.target.value)}
            className="bg-transparent min-w-0 flex-1"
          />
        </label>
        <div className="cv-tools">
          {['All files', 'Starred', 'Code', trash].map((t) => (
            <button
              key={t}
              className={'cv-btn ' + (t === view ? 'primary' : '')}
              aria-pressed={view === t}
              onClick={() => filter(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="cv-list">
          {visible.map((r) => {
            const Doc = isXP ? XPDocumentIcon : r.icon;
            return (
              <div key={r.name} className="cv-row">
                <span className={isXP ? '' : r.color + ' rounded-lg p-2'}>
                  <Doc className="w-5 h-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <strong className="truncate block text-xs sm:text-sm font-medium">{r.name}</strong>
                  <small className="cv-muted">{r.size}</small>
                </div>
                {!r.removed && (
                  <button
                    className="cv-icon"
                    aria-label={'Star ' + r.name}
                    aria-pressed={!!r.star}
                    onClick={() => toggle(r, 'star')}
                  >
                    <Star size={16} className={r.star ? 'fill-yellow-400 text-amber-600' : ''} />
                  </button>
                )}
                <button
                  className="cv-icon"
                  aria-label={(r.removed ? 'Restore ' : 'Trash ') + r.name}
                  onClick={() => toggle(r, 'removed')}
                >
                  {r.removed ? <RotateCcw size={16} /> : <Trash2 size={16} />}
                </button>
              </div>
            );
          })}
          {!visible.length && <p className="cv-panel text-sm">No matching samples.</p>}
        </div>
        <p className="cv-muted text-xs">
          Try starring, moving to {trash}, or restoring a sample.{' '}
          <button
            className="underline"
            onClick={() => {
              set(samples);
              filter('All files');
              search('');
            }}
          >
            Reset demo
          </button>
        </p>
      </div>
    </section>
  );
}
