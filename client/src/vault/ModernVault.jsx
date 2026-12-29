import Navbar from '../components/layout/Navbar';
import Sidebar from '../components/layout/Sidebar';
import LabReminderBanner from '../components/layout/LabReminderBanner';
import StorageBreakdownWidget from '../components/storage/StorageBreakdownWidget';
import Explorer from './Explorer';
import { useNavigate } from 'react-router-dom';
export default function ModernVault({ v }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950">
      <LabReminderBanner />
      <Navbar onToggleMobileSidebar={() => v.setDrawer(!v.drawer)} />
      <div className="max-w-[1500px] mx-auto flex">
        <Sidebar
          isOpen={v.drawer}
          onClose={() => v.setDrawer(false)}
          selectedCategory={v.category}
          onSelectCategory={(c) => v.go('', c)}
          onSelectRecent={() => {
            v.setSort('date_desc');
            v.go('', 'recent');
          }}
          onOpenUpload={() => v.open('upload')}
          onOpenRecoveryCodes={() => navigate('/security')}
        />
        <main className="min-w-0 flex-1 p-3 sm:p-6 lg:p-8 space-y-6">
          <Explorer v={v} />
          {v.stats && (
            <details>
              <summary className="cursor-pointer text-sm font-semibold mb-2">Storage breakdown</summary>
              <StorageBreakdownWidget stats={v.stats} user={v.user} />
            </details>
          )}
        </main>
      </div>
    </div>
  );
}
