import { create } from 'zustand';
import confetti from 'canvas-confetti';
import { 
  DEFAULT_APP_VERSION,
  checkForUpdates as checkUpdatesService, 
  installUpdate as installUpdateService,
  getLastCheckedTime,
  getRecentUpdateNotice,
  clearRecentUpdateNotice
} from '../services/updateService';

export const useUpdateStore = create((set, get) => ({
  currentVersion: DEFAULT_APP_VERSION,
  latestVersion: DEFAULT_APP_VERSION,
  lastChecked: getLastCheckedTime(),
  isChecking: false,
  updateAvailable: false,
  releaseInfo: null,

  // Modal State
  showModal: false,
  modalMode: 'available', // 'available' | 'installing' | 'downloaded' | 'post-install'
  
  // Installation Progress State
  installing: false,
  installProgress: 0,
  installStatusText: '',
  installSuccess: false,
  downloadedInfo: null,

  // Check for updates against real sources
  // When silent=true (automatic background check on launch), avoids UI loading flicker
  // and only opens the modal if a newer version is actually available.
  checkUpdates: async (forceModal = false, { silent = false } = {}) => {
    if (!silent) {
      set({ isChecking: true });
    }
    try {
      const res = await checkUpdatesService();
      const lastChecked = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      
      set({
        ...(silent ? {} : { isChecking: false }),
        currentVersion: res.currentVersion,
        latestVersion: res.latestVersion,
        updateAvailable: res.updateAvailable,
        releaseInfo: res.release,
        lastChecked
      });

      if (res.updateAvailable && forceModal && (!silent || !get().showModal)) {
        set({
          showModal: true,
          modalMode: 'available'
        });
      }

      return res;
    } catch (err) {
      if (!silent) {
        console.error('Update check failed:', err);
        set({ isChecking: false });
      }
      return { updateAvailable: false, error: err.message };
    }
  },

  // Open "What's New" modal
  openWhatsNew: (mode = 'available') => {
    set({
      showModal: true,
      modalMode: mode
    });
    if (mode === 'post-install') {
      try {
        confetti({
          particleCount: 90,
          spread: 70,
          origin: { y: 0.6 }
        });
      } catch (e) {}
    }
  },

  // Close Modal
  closeModal: () => {
    set({ showModal: false });
    if (get().modalMode === 'post-install') {
      clearRecentUpdateNotice();
    }
  },

  // Start real in-app download and installation
  startInstall: async () => {
    const { releaseInfo } = get();
    if (!releaseInfo) return;

    set({
      modalMode: 'installing',
      installing: true,
      installProgress: 5,
      installStatusText: 'Connecting to download server...'
    });

    try {
      const result = await installUpdateService(releaseInfo, (progress, statusText) => {
        set({
          installProgress: progress,
          installStatusText: statusText
        });
      });

      if (result.success) {
        // Do NOT falsely claim the new version is already installed before the user runs the installer.
        // Show the honest 'downloaded' state (which tells them the installer launched or is in Downloads).
        set({
          installing: false,
          installSuccess: false,
          downloadedInfo: result,
          modalMode: 'downloaded'
        });
      }
    } catch (err) {
      console.error('Failed to install update:', err);
      set({
        installing: false,
        installStatusText: 'Installation encountered an issue. Please try again.'
      });
    }
  },

  // Check if the running app binary was ACTUALLY upgraded to the pending update version
  checkPendingWhatsNew: async () => {
    const recent = await getRecentUpdateNotice();
    if (recent) {
      set({
        currentVersion: recent.version,
        releaseInfo: recent,
        showModal: true,
        modalMode: 'post-install'
      });
      try {
        confetti({
          particleCount: 90,
          spread: 70,
          origin: { y: 0.6 }
        });
      } catch (e) {}
      return true;
    }
    return false;
  }
}));
