import { useApp } from '../context/AppContext';
import Icon from './Icon';

const FONT_SCALE_LABELS: Record<'normal' | 'large' | 'xl', string> = {
  normal: '100%',
  large: '125%',
  xl: '150%',
};

/**
 * Compact navbar accessibility controls: step-free routing toggle and text-size cycler.
 */
export default function A11yControls() {
  const { a11y, toggleStepFree, cycleFontScale } = useApp();
  const scaleLabel = FONT_SCALE_LABELS[a11y.fontScale] ?? '100%';

  return (
    <div className="a11y-toggle" role="group" aria-label="Accessibility controls">
      <button
        type="button"
        className="a11y-btn"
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
        className="a11y-btn a11y-btn-text"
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
