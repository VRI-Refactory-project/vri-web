import { useRef, useState, type KeyboardEvent } from 'react';
import {
  applyPreferences,
  loadPreferences,
  savePreferences,
  SIGN_LANGUAGES,
  TEXT_SIZES,
  type Preferences,
  type TextSize,
} from '../../features/accessibility/preferences';
import './AccessibilityPage.css';

const SIZE_LABEL: Record<TextSize, string> = { small: 'Small', medium: 'Medium', large: 'Large' };
/** The "A" in each button is drawn at its own size, so the choice can be seen before it is made. */
const SIZE_GLYPH: Record<TextSize, string> = {
  small: '0.875rem',
  medium: '1rem',
  large: '1.25rem',
};

function Row({
  id,
  title,
  text,
  children,
}: {
  id: string;
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <div className="ac-row">
      <div className="ac-row-text">
        <strong id={id}>{title}</strong>
        <p>{text}</p>
      </div>
      <div className="ac-row-control">{children}</div>
    </div>
  );
}

function Switch({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`ac-switch${checked ? ' ac-switch--on' : ''}`}
      onClick={onToggle}
    >
      <span />
    </button>
  );
}

/** Small / Medium / Large as three buttons: one choice, arrow keys move between them. */
function TextSizeControl({
  value,
  onChange,
}: {
  value: TextSize;
  onChange: (s: TextSize) => void;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    const next =
      TEXT_SIZES[(TEXT_SIZES.indexOf(value) + step + TEXT_SIZES.length) % TEXT_SIZES.length];
    onChange(next);
    refs.current[next]?.focus();
  };

  return (
    <div className="ac-sizes" role="radiogroup" aria-label="Text size" onKeyDown={onKeyDown}>
      {TEXT_SIZES.map((size) => (
        <button
          key={size}
          ref={(el) => {
            refs.current[size] = el;
          }}
          type="button"
          role="radio"
          aria-checked={value === size}
          tabIndex={value === size ? 0 : -1}
          className={`ac-size${value === size ? ' ac-size--on' : ''}`}
          onClick={() => onChange(size)}
        >
          <span aria-hidden="true" style={{ fontSize: SIZE_GLYPH[size] }}>
            A
          </span>
          {SIZE_LABEL[size]}
        </button>
      ))}
    </div>
  );
}

/** Accessibility and preferences for the Deaf user. Saved on this device and applied at once. */
export function AccessibilityPage() {
  const [prefs, setPrefs] = useState<Preferences>(loadPreferences);

  const change = (patch: Partial<Preferences>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    savePreferences(next);
    applyPreferences(next);
  };

  return (
    <div className="ac-page">
      <header className="ac-header">
        <h1>Accessibility &amp; Preferences</h1>
        <p>Personalize how SignConnect communicates with you during VRI sessions.</p>
      </header>

      <section className="ac-section" aria-labelledby="ac-communication">
        <h2 id="ac-communication">Communication</h2>
        <div className="ac-card">
          <Row
            id="ac-sign-language"
            title="Preferred sign language"
            text="Primary sign language used for interpreter matching"
          >
            <select
              className="ac-select"
              aria-label="Preferred sign language"
              value={prefs.signLanguage}
              onChange={(e) => change({ signLanguage: e.target.value })}
            >
              {SIGN_LANGUAGES.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </Row>
        </div>
      </section>

      <section className="ac-section" aria-labelledby="ac-sessions">
        <h2 id="ac-sessions">During VRI sessions</h2>
        <div className="ac-card">
          <Row
            id="ac-captions"
            title="Captions"
            text="Show real-time automated text captions during live VRI sessions"
          >
            <Switch
              checked={prefs.captions}
              label="Captions"
              onToggle={() => change({ captions: !prefs.captions })}
            />
          </Row>
          <Row
            id="ac-visual"
            title="Visual alerts"
            text="Display prominent visual cues for incoming calls, system status, and interpreter connection"
          >
            <Switch
              checked={prefs.visualAlerts}
              label="Visual alerts"
              onToggle={() => change({ visualAlerts: !prefs.visualAlerts })}
            />
          </Row>
          <Row
            id="ac-vibration"
            title="Vibration alerts"
            text="Trigger haptic feedback on supported devices for session notifications"
          >
            <Switch
              checked={prefs.vibrationAlerts}
              label="Vibration alerts"
              onToggle={() => change({ vibrationAlerts: !prefs.vibrationAlerts })}
            />
          </Row>
        </div>
      </section>

      <section className="ac-section" aria-labelledby="ac-visual-heading">
        <h2 id="ac-visual-heading">Visual accessibility</h2>
        <div className="ac-card">
          <Row
            id="ac-contrast"
            title="High contrast"
            text="Increase contrast between text, borders, and video background controls"
          >
            <Switch
              checked={prefs.highContrast}
              label="High contrast"
              onToggle={() => change({ highContrast: !prefs.highContrast })}
            />
          </Row>
          <Row
            id="ac-text-size"
            title="Text size"
            text="Makes text and controls larger or smaller across your dashboard"
          >
            <TextSizeControl value={prefs.textSize} onChange={(textSize) => change({ textSize })} />
          </Row>
          <p className="ac-preview" aria-live="polite">
            <span className="ac-preview-label">Preview</span>
            Your interpreter will join in a moment.
          </p>
        </div>
      </section>
    </div>
  );
}
