import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  A11Y_PROFILE_EVENT,
  loadAccessibilityProfile,
  saveAccessibilityProfile,
} from '../utils/a11yProfile';
import Icon from './Icon';

const FONT_SCALE_LABELS: Record<'normal' | 'large' | 'xl', string> = {
  normal: '100%',
  large: '125%',
  xl: '150%',
};

const TOUCH_TARGET_STYLE = { minHeight: 44, minWidth: 44 } as const;

/**
 * Compact navbar accessibility controls: step-free routing, high contrast, and text-size cycler.
 */
export default function A11yControls() {
  const { a11y, toggleStepFree, cycleFontScale } = useApp();
  const [highContrast, setHighContrast] = useState<boolean>(
    () => loadAccessibilityProfile().contrast === 'high'
  );
  const scaleLabel = FONT_SCALE_LABELS[a11y.fontScale] ?? '100%';

  useEffect(() => {
    const syncFromProfile = () => {
      setHighContrast(loadAccessibilityProfile().contrast === 'high');
    };
    window.addEventListener(A11Y_PROFILE_EVENT, syncFromProfile);
    return () => window.removeEventListener(A11Y_PROFILE_EVENT, syncFromProfile);
  }, []);

  const handleToggleHighContrast = () => {
    const current = loadAccessibilityProfile();
    const nextContrast = current.contrast === 'high' ? 'default' : 'high';
    const saved = saveAccessibilityProfile({
      ...current,
      contrast: nextContrast,
    });
    setHighContrast(saved.contrast === 'high');
  };

  return (
    <div className="a11y-toggle" role="group" aria-label="Accessibility controls">
      <button
        type="button"
        className="a11y-btn"
        style={TOUCH_TARGET_STYLE}
        aria-pressed={a11y.stepFree}
        onClick={toggleStepFree}
        title="Toggle step-free routing preference"
        aria-label={`Step-free routing ${a11y.stepFree ? 'on' : 'off'}`}
      >
        <Icon name="accessibility" size={18} />
        <span className="a11y-btn-label">Step-Free</span>
      </button>

      <button
        type="button"
        className="a11y-btn"
        style={TOUCH_TARGET_STYLE}
        aria-pressed={highContrast}
        onClick={handleToggleHighContrast}
        title="Toggle high contrast mode"
        aria-label={`High contrast ${highContrast ? 'on' : 'off'}`}
      >
        <Icon name="sun" size={18} />
        <span className="a11y-btn-label">Contrast</span>
      </button>

      <button
        type="button"
        className="a11y-btn a11y-btn-text"
        style={TOUCH_TARGET_STYLE}
        aria-pressed={a11y.fontScale !== 'normal'}
        onClick={cycleFontScale}
        title={`Cycle text size (current: ${a11y.fontScale})`}
        aria-label={`Text size ${a11y.fontScale} (${scaleLabel}). Activate to change.`}
      >
        <span className="a11y-text-glyph" aria-hidden="true">
          Aa
        </span>
        <span className="a11y-btn-label">{scaleLabel}</span>
      </button>
    </div>
  );
}
