import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import useAppStore from '../../store/useAppStore';

export default function InteractiveTour() {
  const { t } = useTranslation();
  const {
    studioMode,
    hasSelectedStudioMode,
    hasSeenTutorial,
    hasSeenBasicTour,
    hasSeenProTour,
    setHasSeenBasicTour,
    setHasSeenProTour,
    setHasSeenInteractiveTour,
    setActiveTab,
    activeTab,
  } = useAppStore();

  const activeMode = studioMode === 'basic' ? 'basic' : 'pro';
  const hasSeenCurrentTour = activeMode === 'basic' ? hasSeenBasicTour : hasSeenProTour;
  const activeRunKeyRef = useRef(null);

  useEffect(() => {
    if (hasSeenCurrentTour) {
      activeRunKeyRef.current = null;
    }
  }, [hasSeenCurrentTour]);

  useEffect(() => {
    if (!hasSeenTutorial || !hasSelectedStudioMode || hasSeenCurrentTour) return;

    // Wait until the user is on the Create ('generate') screen (or switch them there right after initial onboarding)
    if (activeTab !== 'generate') {
      setActiveTab('generate');
      return;
    }

    const runKey = `${activeMode}`;
    if (activeRunKeyRef.current === runKey) return;
    activeRunKeyRef.current = runKey;

    const isMobile = window.innerWidth < 768;

    const timer = setTimeout(() => {
      const basicSteps = [
        {
          element: '#tour-backend-config',
          popover: {
            title: '1. Connect Your GPU',
            description: 'Connect to your Local GPU or free Google Colab / Kaggle cloud GPU here before creating images.',
            side: 'bottom',
            align: 'start',
          },
        },
        {
          element: '#tour-basic-look-picker',
          popover: {
            title: '2. Pick a Category & Look',
            description: 'Choose Realistic, Anime, Cartoon, or 3D — each has 5 hand-picked, distortion-free looks ready to go.',
            side: isMobile ? 'bottom' : 'right',
            align: 'start',
          },
        },
        {
          element: '#tour-basic-style-picker',
          popover: {
            title: '3. Add an Optional Style',
            description: 'After picking a look, optionally choose 1 matching Style (like Candid Photo, Movie Still, or Ghibli) — quality & detail are tuned automatically.',
            side: isMobile ? 'bottom' : 'right',
            align: 'start',
          },
        },
        {
          element: '#tour-prompt-box',
          popover: {
            title: '4. Describe Your Image',
            description: 'Type what you want to see in plain English, plus optional "Things to Avoid" if there is something you want to leave out.',
            side: isMobile ? 'bottom' : 'right',
            align: 'start',
          },
        },
        {
          element: '#tour-basic-shape-picker',
          popover: {
            title: '5. Choose Shape & Optional Polish',
            description: 'Pick Portrait, Square, or Landscape. High-definition sharpness is always ON automatically, and Auto Face Fix is optional for full-body photos.',
            side: isMobile ? 'bottom' : 'right',
            align: 'start',
          },
        },
        {
          element: '#tour-generate-button',
          popover: {
            title: '6. Create Your Image!',
            description: 'Click Generate and HappyGen Studio handles all technical settings automatically. You can switch to Pro Mode anytime in Settings!',
            side: isMobile ? 'bottom' : 'right',
            align: 'center',
          },
        },
        {
          element: isMobile ? '.tour-gallery-mobile' : '.tour-gallery-desktop',
          popover: {
            title: '7. Your Gallery',
            description: 'Every image you create is saved here automatically. Enjoy Basic Mode!',
            side: isMobile ? 'top' : 'right',
            align: isMobile ? 'center' : 'start',
          },
        },
      ];

      const proSteps = [
        {
          element: '#tour-backend-config',
          popover: {
            title: t('tour.step1.title', 'Backend Configuration'),
            description: t('tour.step1.desc', 'First, make sure you are connected to your Local GPU or Cloud GPU here.'),
            side: 'bottom',
            align: 'start',
          },
        },
        {
          element: '#tour-model-selector',
          popover: {
            title: t('tour.step2.title', 'Checkpoints, LoRAs & Embeddings'),
            description: 'Browse thousands of CivitAI checkpoints, stack custom LoRAs with individual weights, and add embeddings.',
            side: isMobile ? 'bottom' : 'right',
            align: 'center',
          },
        },
        {
          element: '#tour-prompt-box',
          popover: {
            title: t('tour.step3.title', 'Prompt, Weights & Converters'),
            description: 'Write detailed prompts, use Image-to-Prompt, apply Compel weights, or convert between Realistic and Anime styles in 1 click.',
            side: isMobile ? 'bottom' : 'right',
            align: 'start',
          },
        },
        {
          element: '#tour-pro-settings-btn',
          popover: {
            title: 'Advanced Tuning & Saved Presets',
            description: 'Fine-tune Sampler, Schedule, Steps, CFG Scale, custom resolutions, and save per-model presets here.',
            side: isMobile ? 'bottom' : 'right',
            align: 'center',
          },
        },
        {
          element: '#tour-generate-button',
          popover: {
            title: t('tour.step4.title', 'Generate!'),
            description: t('tour.step4.desc', 'Click here to bring your imagination to life! Switch back to Basic Mode anytime in Settings.'),
            side: isMobile ? 'bottom' : 'right',
            align: 'center',
          },
        },
        {
          element: isMobile ? '.tour-gallery-mobile' : '.tour-gallery-desktop',
          popover: {
            title: t('tour.step5.title', 'Your Gallery'),
            description: t('tour.step5.desc', 'All your generated images and videos will automatically be saved here. Enjoy Pro Mode!'),
            side: isMobile ? 'top' : 'right',
            align: isMobile ? 'center' : 'start',
          },
        },
      ];

      // Filter only steps whose target element currently exists in the DOM so driver.js never stalls
      const rawSteps = activeMode === 'basic' ? basicSteps : proSteps;
      const validSteps = rawSteps.filter((s) => typeof document !== 'undefined' && document.querySelector(s.element));
      if (validSteps.length === 0) {
        activeRunKeyRef.current = null;
        return;
      }

      const driverObj = driver({
        showProgress: true,
        allowClose: true,
        overlayColor: 'rgba(0, 0, 0, 0.75)',
        nextBtnText: t('tour.next', 'Next'),
        prevBtnText: t('tour.prev', 'Previous'),
        doneBtnText: t('tour.done', 'Done'),
        steps: validSteps,
        onDestroyStarted: () => {
          driverObj.destroy();
          if (activeMode === 'basic') {
            setHasSeenBasicTour(true);
          } else {
            setHasSeenProTour(true);
          }
          setHasSeenInteractiveTour(true);
        },
      });

      driverObj.drive();
    }, 650);

    return () => {
      clearTimeout(timer);
      activeRunKeyRef.current = null;
    };
  }, [
    activeMode,
    hasSeenCurrentTour,
    hasSelectedStudioMode,
    hasSeenTutorial,
    activeTab,
    setActiveTab,
    setHasSeenBasicTour,
    setHasSeenProTour,
    setHasSeenInteractiveTour,
    t,
  ]);

  return null;
}
