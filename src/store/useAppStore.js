import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const useAppStore = create(persist((set) => ({
  // Navigation State
  activeTab: 'generate',
  setActiveTab: (tab) => set({ activeTab: tab }),

  // UI State
  sidebarCollapsed: false,
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  
  showThemeModal: false,
  showFeedbackModal: false,
  feedbackInitialMessage: '',
  setShowFeedbackModal: (val, initialMsg = '') => set({ showFeedbackModal: val, feedbackInitialMessage: initialMsg }),
  openFeedbackModal: (initialMsg = '') => set({ showFeedbackModal: true, feedbackInitialMessage: initialMsg }),
  setShowThemeModal: (val) => set({ showThemeModal: val }),
  
  // App Settings
  hasSelectedLanguage: false,
  setHasSelectedLanguage: (val) => set({ hasSelectedLanguage: val }),

  hasSeenTutorial: false,
  setHasSeenTutorial: (val) => set({ hasSeenTutorial: val }),

  // Studio Experience Mode: 'basic' | 'pro'
  studioMode: 'pro',
  hasSelectedStudioMode: false,
  setStudioMode: (mode) => set((state) => ({
    studioMode: mode === 'basic' ? 'basic' : 'pro',
    hasSelectedStudioMode: true,
    // Keep Basic Mode clean by moving away from the full Model Explorer tab if open
    activeTab: mode === 'basic' && state.activeTab === 'models' ? 'generate' : state.activeTab,
  })),
  setHasSelectedStudioMode: (val) => set({ hasSelectedStudioMode: val }),

  hasSeenInteractiveTour: false,
  setHasSeenInteractiveTour: (val) => set((state) => ({
    hasSeenInteractiveTour: val,
    ...(state.studioMode === 'basic'
      ? { hasSeenBasicTour: val }
      : { hasSeenProTour: val }),
  })),

  hasSeenBasicTour: false,
  setHasSeenBasicTour: (val) => set({ hasSeenBasicTour: val }),

  hasSeenProTour: false,
  setHasSeenProTour: (val) => set({ hasSeenProTour: val }),

  isAdultMode: false,
  setIsAdultMode: (isAdult) => set({ isAdultMode: isAdult }),

  adultVaultPin: null,
  setAdultVaultPin: (pin) => set({ adultVaultPin: pin }),
  adultVaultUnlocked: false,
  setAdultVaultUnlocked: (val) => set({ adultVaultUnlocked: val }),

  // Modals
  showBackendModal: false,
  setShowBackendModal: (show) => set({ showBackendModal: show }),

  showProfileModal: false,
  setShowProfileModal: (show) => set({ showProfileModal: show }),

  showModelModal: false,
  modalEngineContext: null,
  openModelModal: (context) => set({ showModelModal: true, modalEngineContext: context }),
  closeModelModal: () => set({ showModelModal: false, modalEngineContext: null }),
}), {
  name: 'omnigen-app-storage',
  merge: (persistedState, currentState) => {
    const merged = { ...currentState, ...(persistedState || {}) };
    // Preserve existing users who already finished onboarding prior to Basic Mode launch
    if (persistedState && persistedState.hasSeenTutorial && persistedState.hasSelectedStudioMode === undefined) {
      merged.hasSelectedStudioMode = true;
      merged.studioMode = 'pro';
      merged.hasSeenProTour = Boolean(persistedState.hasSeenInteractiveTour);
      merged.hasSeenBasicTour = false;
    }
    return merged;
  },
}));

export default useAppStore;
