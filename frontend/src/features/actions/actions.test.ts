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

  it.each(['open Spotify', 'find resume', 'next', 'close', 'copy the report to my desktop', 'type of engine in a car is what', 'what is a tab'])(
    'leaves "%s" to the other handlers',
    (said) => { expect(parseAction(said)).toBeNull(); },
  );
});
