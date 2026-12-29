import { useNavigate } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import XPWindow from '../components/xp/XPWindow';
import XPMenuBar from '../components/xp/XPMenuBar';
import XPToolbar from '../components/xp/XPToolbar';
import XPAddressBar from '../components/xp/XPAddressBar';
import XPExplorerSidebar from '../components/xp/XPExplorerSidebar';
import XPStatusBar from '../components/xp/XPStatusBar';
import XPContextMenu from '../components/xp/XPContextMenu';
import { XPFolderIcon } from '../components/xp/XPIcons';
import Explorer, { Tree } from './Explorer';
export default function XPVault({ v }) {
  const navigate = useNavigate();
  const actions = {
    onOpenUpload: () => v.open('upload'),
    onDeleteSelected: v.remove,
    onDownloadSelected: v.trash ? undefined : v.zip,
    onRefresh: v.refresh,
    viewMode: v.view,
    onToggleViewMode: v.setView,
    selectedCount: v.picked.length,
  };
  const logout = () => v.open('logout');
  return (
    <div className="min-h-dvh bg-[#004e98]">
      <Navbar />
      <main className="px-1 sm:px-3">
        <XPWindow
          icon={XPFolderIcon}
          title="CloudVault • Windows XP Professional"
          onClose={logout}
          menuBar={
            <XPMenuBar
              {...actions}
              onSelectAll={v.all}
              onClearSelection={() => v.select([])}
              onLogout={logout}
              onSortChange={v.setSort}
              onShowAbout={() => v.open('about')}
            />
          }
          toolbar={
            <XPToolbar
              {...actions}
              onBack={() => navigate(-1)}
              onForward={() => navigate(1)}
              onUp={() => v.go(v.path.at(-1)?.parentId || '')}
              isRefreshing={v.loading}
              onFocusSearch={() => v.input.current?.focus()}
            />
          }
          addressBar={
            <XPAddressBar
              currentPath={
                'CloudVault:\\' +
                (v.trash ? 'Recycle Bin' : ['My files', ...v.path.map((f) => f.name)].join('\\'))
              }
              onNavigate={v.refresh}
            />
          }
          statusBar={
            <XPStatusBar
              fileCount={v.files.length}
              selectedCount={v.picked.length}
              totalBytes={v.files.reduce((sum, f) => sum + f.size, 0)}
              storageUsed={v.user.storageUsed}
              storageLimit={v.user.storageLimit}
            />
          }
        >
          <div className="flex items-stretch min-w-0 flex-1 overflow-y-auto text-black">
            <div className="hidden md:block w-64 bg-[#789cf0] shrink-0">
              <div className="m-2 bg-white p-1 text-xs overflow-auto max-h-64">
                <button className="cv-btn" onClick={() => v.go()}>
                  📁 My files
                </button>
                <Tree v={v} />
                <button className="cv-btn" onClick={() => v.go('', 'trash')}>
                  🗑 Recycle Bin
                </button>
              </div>
              <XPExplorerSidebar
                {...actions}
                selectedCategory={v.category}
                onSelectCategory={(cat) => v.go('', cat)}
                user={v.user}
              />
            </div>
            <Explorer v={v} />
          </div>
        </XPWindow>
        {v.menu && (
          <XPContextMenu
            {...v.menu}
            onClose={() => v.setMenu(null)}
            onPreview={(f) => v.open('preview', f)}
            onDownload={v.download}
            onRename={(f) => v.open('rename', f)}
            onToggleStar={v.star}
            onDelete={(f) => v.open('delete', [f])}
            onProperties={(f) => v.open('properties', f)}
            onManage={(f) => v.open('actions', f)}
          />
        )}
      </main>
    </div>
  );
}
