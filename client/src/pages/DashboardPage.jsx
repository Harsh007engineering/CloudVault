import { useTheme } from '../context/useTheme';
import { useVault } from '../vault/useVault';
import ModernVault from '../vault/ModernVault';
import XPVault from '../vault/XPVault';
import VaultDialogs from '../vault/VaultDialogs';
import GlobalDropzone from '../components/files/GlobalDropzone';
import ForcePasswordModal from '../components/modals/ForcePasswordModal';
export default function DashboardPage() {
  const v = useVault();
  const { isXP } = useTheme();
  if (v.user.forcePasswordChange) return <ForcePasswordModal isOpen />;
  const View = isXP ? XPVault : ModernVault;
  return (
    <>
      <View v={v} />
      {!v.modal && <GlobalDropzone onFilesDropped={(files) => v.open('upload', Array.from(files))} />}
      <VaultDialogs v={v} />
    </>
  );
}
