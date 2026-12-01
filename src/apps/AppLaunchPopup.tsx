import { useEffect, useState } from 'react';
import { useAppLaunch } from './appLaunch';
import './appLaunch.css';

/** Centre-screen pop-up shown while KAIRA opens an app. */
export default function AppLaunchPopup() {
  const launch = useAppLaunch();
  const [iconFailed, setIconFailed] = useState(false);
  useEffect(() => setIconFailed(false), [launch.iconUrl]);
  if (!launch.visible) return null;

  const label = launch.phase === 'failed' ? `COULD NOT OPEN ${launch.name}` : `OPENING ${launch.name}`;
  return (
    <div className="app-launch" data-testid="app-launch" data-phase={launch.phase} role="status" aria-live="polite">
      <div className="app-launch__card">
        <div className="app-launch__ring" aria-hidden="true" />
        <div className="app-launch__icon">
          {launch.iconUrl && !iconFailed ? (
            <img src={launch.iconUrl} alt="" onError={() => setIconFailed(true)} />
          ) : (
            <span aria-hidden="true">{launch.name.slice(0, 1).toUpperCase()}</span>
          )}
        </div>
        <div className="app-launch__label">{label}</div>
      </div>
    </div>
  );
}
