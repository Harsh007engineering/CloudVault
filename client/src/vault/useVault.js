import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getFileTypeMeta } from '../utils/formatters';
import api, { getFileDownloadUrl } from '../services/api';
export function useVault() {
  const { user, updateStorage } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const folder = params.get('folder') || '';
  const category = params.get('view') || 'all';
  const trash = category === 'trash';
  const [data, setData] = useState({ files: [], folders: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('date_desc');
  const [view, setView] = useState('list');
  const [selected, select] = useState([]);
  const [modal, setModal] = useState(null);
  const [menu, setMenu] = useState(null);
  const [drawer, setDrawer] = useState(false);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const input = useRef();
  function open(kind, item, extra) {
    setMenu(null);
    setModal({ kind, item, extra });
  }
  function close() {
    setModal(null);
  }
  function go(folder = '', view = 'all') {
    setParams(folder ? { folder } : { view });
    setSearch('');
    setQuery('');
    setDrawer(false);
    select([]);
    close();
  }
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 200);
    return () => clearTimeout(timer);
  }, [search]);
  const refresh = useCallback(async () => {
    const run = ++seq.current;
    setLoading(true);
    setError('');
    try {
      const [list, folders, stats] = await Promise.all([
        api.get('/files', {
          params: {
            folder: !query && category === 'all' ? folder : undefined,
            trash,
            search: query,
            sort,
            starred: category === 'starred',
          },
        }),
        api.get('/folders'),
        api.get('/files/stats'),
      ]);
      if (run !== seq.current) return;
      setData({ files: list.data.files, folders: folders.data, stats: stats.data });
      updateStorage(list.data.storageUsed, list.data.storageLimit);
    } catch (e) {
      if (run === seq.current) setError(e.message);
    } finally {
      if (run === seq.current) setLoading(false);
    }
  }, [folder, category, query, sort, trash, updateStorage]);
  useEffect(() => {
    if (!user.forcePasswordChange) refresh();
    select([]);
  }, [refresh, user.forcePasswordChange]);
  const files = data.files.filter(
    (f) =>
      ['all', 'starred', 'recent', 'trash'].includes(category) ||
      getFileTypeMeta(f.originalName, f.mimeType).category === category
  );
  const folders = data.folders;
  const path = [];
  let current = folders.find((f) => f._id === folder);
  while (current && !path.includes(current)) {
    path.unshift(current);
    current = folders.find((f) => f._id === current.parentId);
  }
  const picked = files.filter((f) => selected.includes(f._id));
  const toggle = (id) =>
    select((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const all = () => select(picked.length === files.length ? [] : files.map((f) => f._id));
  async function run(action, message) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      if (message) toast.success(message);
      close();
      select([]);
    } catch (e) {
      toast.error(e.message || 'Request failed. Retry.');
    } finally {
      setBusy(false);
      await refresh();
    }
  }
  function move(kind, id, target) {
    return run(
      () =>
        kind === 'folder'
          ? api.patch('/folders/' + id, { parentId: target })
          : api.patch('/files/' + id, { folderId: target }),
      'Moved'
    );
  }
  function drop(e, dest) {
    const raw = e.dataTransfer.getData('application/cloudvault');
    if (!raw) return;
    e.preventDefault();
    e.stopPropagation();
    const [kind, id] = raw.split(':');
    if (['folder', 'file'].includes(kind) && /^[a-f0-9]{24}$/.test(id)) move(kind, id, dest);
  }
  function drag(e, kind, id) {
    e.dataTransfer.setData('application/cloudvault', kind + ':' + id);
  }
  const download = async (f) => {
    const url = getFileDownloadUrl(f._id);
    if (user.storageProvider !== 'b2') return window.location.assign(url);
    try {
      await (await import('../services/archive')).saveDownload(url, f.originalName, f.size);
    } catch {
      toast.error('Download failed. Please retry.');
    }
  };
  const zip = () =>
    picked.length &&
    run(async () => {
      await (await import('../services/archive')).archive(picked);
    }, 'ZIP ready');
  const remove = () => picked.length && open('delete', picked);
  const star = (f) => run(() => api.patch('/files/' + f._id + '/star'));
  useEffect(() => {
    function keys(e) {
      if (document.querySelector('[role=dialog],dialog[open]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        open('commands');
        return;
      }
      if (e.key === 'Escape') {
        setMenu(null);
        select([]);
        setSearch('');
        setDrawer(false);
        return;
      }
      if (e.target.closest('input:not([type=checkbox]),textarea,select,[contenteditable]')) return;
      if (e.key === '/') {
        e.preventDefault();
        input.current?.focus();
      }
      if (e.key === 'Delete') remove();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        all();
      }
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });
  return {
    user,
    stats: data.stats,
    files,
    folders,
    folder,
    path,
    category,
    trash,
    loading,
    error,
    search,
    setSearch,
    sort,
    setSort,
    view,
    setView,
    selected,
    select,
    modal,
    menu,
    setMenu,
    open,
    close,
    drawer,
    setDrawer,
    busy,
    refresh,
    go,
    input,
    picked,
    toggle,
    all,
    run,
    move,
    drop,
    drag,
    download,
    zip,
    remove,
    star,
  };
}
