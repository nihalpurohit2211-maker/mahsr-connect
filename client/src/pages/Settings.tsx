import { SettingsPanel } from '../components/SettingsModal';

export default function Settings({ navigate }: { navigate?: (to: string) => void }) {
  return (
    <div className="account-page settings-page">
      <header className="account-page-head">
        <div>
          <span className="eyebrow">Accessible Travel &amp; Preferences</span>
          <h1>Accessible Travel</h1>
          <p>
            Set your step-free, sensory, and display preferences for a comfortable corridor
            journey.
          </p>
        </div>
      </header>
      <div className="settings-page-card">
        <SettingsPanel navigate={navigate} />
      </div>
    </div>
  );
}
