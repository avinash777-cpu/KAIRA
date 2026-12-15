import { isScreenQuestion } from '../screenView';

describe('screen questions', () => {
  it.each(["tell me what's on my screen", 'Hey Kaira, tell me whats on my screen', 'what is on the screen', 'what do you see on my screen', 'describe my screen', 'names of folders on my screen', 'tell me the folders on screen', 'is there an error on my screen'])(
    '%s', (text) => expect(isScreenQuestion(text)).toBe(true),
  );
  it.each(['open spotify', 'how do I clean a screen', 'open file no 4', 'turn off my screen', 'lower my screen brightness'])('ignores %s', (text) => expect(isScreenQuestion(text)).toBe(false));
});
