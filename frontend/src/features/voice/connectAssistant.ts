import { ttsController } from './tts';
import { voiceSession, setVoiceCommandHandler } from './session';
import { handleShutdown } from '../boot-shutdown/power';
import { handleOpenApp } from '../app-launch/appLaunch';
import { getFileFindSnapshot, handleFindFile, handleResultCommand } from '../file-search/fileFind';
import { handleListFolder } from '../computer/computerCommands';
import { handleAction } from '../actions/actions';
import { handleTask } from '../actions/task';
import { handleScreen } from '../screen-view/screenView';
import { runIntent, understand } from '../intent/intent';
import { FOLLOW_UP_WINDOW_MS } from './config';
import type { AssistantService } from '../../services/assistant';

/** Routes what was heard: to a desktop command first, otherwise to the assistant. */
export function connectAssistant(assistant: AssistantService, shutDown: typeof handleShutdown = handleShutdown): () => void {
  voiceSession.setWakeInterceptor(() => ttsController.stop());
  // While file results are on screen she waits longer for "open number 2".
  voiceSession.setFollowUpWindowProvider(() => (getFileFindSnapshot().visible ? 20000 : FOLLOW_UP_WINDOW_MS));
  voiceSession.setShutdownHandler(() => { void shutDown('kaira shut down', 'en'); });
  let turnToken = 0;
  setVoiceCommandHandler((text, lang) => {
    const myToken = ++turnToken;
    const turnLang = lang ?? 'en';
    const current = () => myToken === turnToken;
    let completed = false;
    const askAssistant = () => assistant.sendMessage({
      message: text,
      language: turnLang,
      onChunk: (delta) => {
        // Drop late chunks from a cancelled turn so she cannot speak again.
        if (current()) ttsController.feed(delta, turnLang);
      },
      onComplete: () => {
        if (!current()) return;
        completed = true;
        void ttsController.finish();
        voiceSession.notifyResponseComplete();
      },
    }).then(() => {
      if (current() && !completed) voiceSession.notifyResponseError();
    });
    shutDown(text, turnLang)
      .then(async (off) => off
        || (await handleTask(text, current))
        || (await handleScreen(text, turnLang, current))
        || (await handleResultCommand(text, turnLang, current))
        || (await handleAction(text, turnLang, current))
        || (await handleListFolder(text, turnLang, current))
        || (await handleFindFile(text, turnLang, current))
        || handleOpenApp(text, turnLang, current))
      // Not a phrase she knows: work out what the sentence means.
      .then(async (handled) => handled || (current() && runIntent(await understand(text), turnLang, current)))
      .then((handled) => {
        if (!handled) return askAssistant();
        if (current()) voiceSession.notifyResponseComplete();
        return undefined;
      })
      .catch(() => {
        if (current()) voiceSession.notifyResponseError();
      });
    // Return abort function for barge-in
    return () => {
      turnToken += 1;
      assistant.cancel();
    };
  });
  return () => {
    voiceSession.setWakeInterceptor(null);
    voiceSession.setFollowUpWindowProvider(null);
    voiceSession.setShutdownHandler(null);
  };
}
