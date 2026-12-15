import { parseListFolder } from '../computerCommands';

describe('folder questions', () => {
  it.each([
    ["what are the folders on my desktop", 'desktop'],
    ["tell me the names of folders in my documents", 'documents'],
    ["what's on my desktop", 'desktop'],
    ["list the files in downloads", 'downloads'],
  ])('%s', (text, place) => expect(parseListFolder(text)).toBe(place));
  it.each(['open my desktop', 'find resume on desktop', 'what is the weather', 'delete files on desktop'])('ignores %s', (t) => expect(parseListFolder(t)).toBeNull());
});
