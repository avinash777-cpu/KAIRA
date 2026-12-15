import { isScreenQuestion } from '../screenView';

describe('screen questions', () => {
  it.each(["tell me what's on my screen", 'Hey Kaira, tell me whats on my screen', 'what is on the screen', 'what do you see on my screen', 'describe my screen'])(
    '%s', (text) => expect(isScreenQuestion(text)).toBe(true),
  );
  it.each(['open spotify', 'how do I clean a screen', 'open file no 4'])('ignores %s', (text) => expect(isScreenQuestion(text)).toBe(false));
});
