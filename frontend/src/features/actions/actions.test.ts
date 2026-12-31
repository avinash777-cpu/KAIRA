import { describe, expect, it } from 'vitest';
import { parseAction } from './actions';

describe('parseAction', () => {
  it.each([
    ['Kaira, scroll down.', { type: 'scroll', direction: 'down', pixels: 500 }],
    ['scroll up a little', { type: 'scroll', direction: 'up', pixels: 200 }],
    ['next tab', { type: 'key', key: 'next_tab' }],
    ['Open new tab.', { type: 'key', key: 'new_tab' }],
    ['Open newtab.', { type: 'key', key: 'new_tab' }],
    ['open, new tap', { type: 'key', key: 'new_tab' }],
    ['open a new tab in my browser', { type: 'key', key: 'new_tab' }],
    ['please zoom in', { type: 'key', key: 'zoom_in' }],
    ['right click', { type: 'click', kind: 'right' }],
    ['Type Hello World', { type: 'type', text: 'Hello World' }],
    ['open youtube dot com', { type: 'url', url: 'https://youtube.com' }],
  ])('understands "%s"', (said, action) => {
    expect(parseAction(said)).toEqual(action);
  });

  const lofi = 'https://www.youtube.com/results?search_query=lofi%20music';
  it.each([
    'search for lofi music on YouTube', 'Search YouTube for lofi music.', 'search lofi music in you tube',
    'open YouTube and search for lofi music', 'play lofi music on youtube', 'YouTube search lofi music',
  ])('searches YouTube for "%s"', (said) => {
    expect(parseAction(said)).toEqual({ type: 'url', url: lofi });
  });

  it('opens a known site by name', () => {
    expect(parseAction('open YouTube')).toEqual({ type: 'url', url: 'https://www.youtube.com' });
  });

  it.each([
    'Kyra, open new tab.', 'Hey Kira, can you open a new tab for me?', 'Open new tab now.', 'I want you to open the new tab',
    'new tab open karo', 'कायरा, new tab खोलो',
  ])('opens a tab for "%s"', (said) => {
    expect(parseAction(said)).toEqual({ type: 'key', key: 'new_tab' });
  });

  it.each(['Kyra, search YouTube.', 'Kyra, search for YouTube', 'open the YouTube in Chrome', 'youtube open karo', 'यूट्यूब खोलो'])(
    'opens YouTube for "%s"', (said) => {
      expect(parseAction(said)).toEqual({ type: 'url', url: 'https://www.youtube.com' });
    },
  );

  it.each(['open Google Chrome', 'find my youtube notes file', 'what is a new tab', 'open Spotify', 'find resume', 'next', 'close', 'copy the report to my desktop', 'type of engine in a car is what', 'what is a tab'])(
    'leaves "%s" to the other handlers',
    (said) => { expect(parseAction(said)).toBeNull(); },
  );
});
