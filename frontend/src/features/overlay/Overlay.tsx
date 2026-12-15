import { useEffect, useState } from 'react';
import { AICore3D, CoreStateController } from '../../core/AICore3D';
import { usePerformanceSettings } from '../../core/usePerformanceSettings';
import { createAssistantService } from '../../services/assistant';
import { connectAssistant } from '../voice/connectAssistant';
import { startVoiceBootstrap } from '../voice/session/voiceBootstrap';
import { parseShutdown } from '../boot-shutdown/parseShutdown';
import AppLaunchPopup from '../app-launch/AppLaunchPopup';
import { useAppLaunch } from '../app-launch/appLaunch';
import FileFindPanel from '../file-search/FileFindPanel';
import { useFileFind } from '../file-search/fileFind';
import ScreenPanel from '../screen-view/ScreenPanel';
import { useScreenView } from '../screen-view/screenView';
import './overlay.css';

/** What the desktop app draws over the screen. Nothing at all while idle. */
export default function Overlay() {
  const [perf] = usePerformanceSettings();
  const [assistant] = useState(() => createAssistantService(new CoreStateController()));
  const files = useFileFind();
  const screenView = useScreenView();
  const launch = useAppLaunch();
  const screenUp = screenView.phase !== 'hidden';
  const coreUp = files.visible || screenUp;
  const dimUp = screenUp || files.visible || launch.visible;
  const dimClosing = screenView.phase === 'closing' || files.closing || (launch.visible && launch.phase === 'done');

  useEffect(() => {
    const disconnect = connectAssistant(assistant, async (text) => {
      if (!parseShutdown(text)) return false;
      window.kairaDesktop?.quit();
      return true;
    });
    void startVoiceBootstrap();
    return disconnect;
  }, [assistant]);

  // Follow the display the pointer is on.
  useEffect(() => { if (files.visible || launch.visible) window.kairaDesktop?.show(); }, [files.visible, launch.visible]);

  return (
    <>
      {dimUp && <div className={`ov-dim${dimClosing ? ' ov-dim--closing' : ''}`} />}
      {coreUp && (
        <div data-region="core" className={`ov-core${screenUp ? ' ov-core--screen' : ''}${files.closing || screenView.phase === 'closing' ? ' ov-core--closing' : ''}`}>
          <AICore3D state="idle" performance={perf} context={undefined} />
        </div>
      )}
      <AppLaunchPopup />
      <FileFindPanel />
      <ScreenPanel />
    </>
  );
}
