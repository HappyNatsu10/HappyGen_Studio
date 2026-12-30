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
            title: t('tour.basic.step1.title', '1. Connect Your GPU'),
            description: t('tour.basic.step1.desc', 'Connect to your Local GPU or free Google Colab / Kaggle cloud GPU here before creating images.'),
            side: 'bottom',
            align: 'start',
          },
        },
        {
          element: '#tour-basic-look-picker',
          popover: {
            title: t('tour.basic.step2.title', '2. Pick a Category & Look'),
            description: t('tour.basic.step2.desc', 'Choose Realistic, Anime, Cartoon, or 3D — each has 5 hand-picked, distortion-free looks ready to go.'),
            side: isMobile ? 'bottom' : 'right',
            align: 'start',
          },
        },
        {
          element: '#tour-basic-style-picker',
          popover: {
            title: t('tour.basic.step3.title', '3. Add an Optional Style'),
            description: t('tour.basic.step3.desc', 'After picking a look, optionally choose 1 matching Style — quality & detail are tuned automatically.'),
            side: isMobile ? 'bottom' : 'right',
            align: 'start',
          },
        },
        {
          element: '#tour-prompt-box',
          popover: {
            title: t('tour.basic.step4.title', '4. Describe Your Image'),
            description: t('tour.basic.step4.desc', 'Type what you want to see in plain words, plus optional Things to Avoid if there is something you want to leave out.'),
            side: isMobile ? 'bottom' : 'right',
            align: 'start',
          },
        },
        {
          element: '#tour-basic-shape-picker',
          popover: {
            title: t('tour.basic.step5.title', '5. Choose Shape & Optional Polish'),
            description: t('tour.basic.step5.desc', 'Pick Portrait, Square, or Landscape. High-definition sharpness is always ON automatically, and Auto Face Fix is optional for full-body photos.'),
            side: isMobile ? 'bottom' : 'right',
            align: 'start',
          },
        },
        {
          element: '#tour-generate-button',
          popover: {
            title: t('tour.basic.step6.title', '6. Create Your Image!'),
            description: t('tour.basic.step6.desc', 'Click Generate and HappyGen Studio handles all technical settings automatically. You can switch to Pro Mode anytime in Settings!'),
            side: isMobile ? 'bottom' : 'right',
            align: 'center',
          },
        },
        {
          element: isMobile ? '.tour-gallery-mobile' : '.tour-gallery-desktop',
          popover: {
            title: t('tour.basic.step7.title', '7. Your Gallery'),
            description: t('tour.basic.step7.desc', 'Every image you create is saved here automatically. Enjoy Basic Mode!'),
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
            title: t('tour.pro.step2.title', 'Checkpoints, LoRAs & Embeddings'),
            description: t('tour.pro.step2.desc', 'Browse thousands of CivitAI checkpoints, stack custom LoRAs with individual weights, and add embeddings.'),
            side: isMobile ? 'bottom' : 'right',
            align: 'center',
          },
        },
        {
          element: '#tour-prompt-box',
          popover: {
            title: t('tour.pro.step3.title', 'Prompt, Weights & Converters'),
            description: t('tour.pro.step3.desc', 'Write detailed prompts, use Image-to-Prompt, apply Compel weights, or convert between Realistic and Anime styles in 1 click.'),
            side: isMobile ? 'bottom' : 'right',
            align: 'start',
          },
        },
        {
          element: '#tour-pro-settings-btn',
          popover: {
            title: t('tour.pro.step4.title', 'Advanced Tuning & Saved Presets'),
            description: t('tour.pro.step4.desc', 'Fine-tune Sampler, Schedule, Steps, CFG Scale, custom resolutions, and save per-model presets here.'),
            side: isMobile ? 'bottom' : 'right',
            align: 'center',
          },
        },
        {
          element: '#tour-generate-button',
          popover: {
            title: t('tour.step4.title', 'Generate!'),
            description: t('tour.pro.step5.desc', 'Click here to bring your imagination to life! You can switch back to Basic Mode anytime in Settings.'),
            side: isMobile ? 'bottom' : 'right',
            align: 'center',
          },
        },
        {
          element: isMobile ? '.tour-gallery-mobile' : '.tour-gallery-desktop',
          popover: {
            title: t('tour.step5.title', 'Your Gallery'),
            description: t('tour.step5.desc', 'All your generated images and videos will automatically be saved here. Enjoy HappyGen Studio!'),
            side: isMobile ? 'top' : 'right',
            align: isMobile ? 'center' : 'start',
          },
        },
      ];

      const rawSteps = activeMode === 'basic' ? basicSteps : proSteps;
      const validSteps = rawSteps.filter((s) => typeof document !== 'undefined' && document.querySelector(s.element));
      if (validSteps.length === 0) {
        activeRunKeyRef.current = null;
        return;
      }

      const driverObj = driver({
        showProgress: true,
        allowClose: true,
        overlayColor: 'rgba(0, 0, 0, 0.72)',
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
