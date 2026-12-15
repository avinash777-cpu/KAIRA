import { searchTerm } from '../fileFind';
import { describe, expect, it } from 'vitest';
import { parseFindFile, parsePanelCommand, parseResultCommand } from '../parseFindFile';

describe('parseFindFile', () => {
  it.each([
    ['Find my resume', 'resume'],
    ['Kaira, find my resume file.', 'resume'],
    ['please find the budget spreadsheet', 'budget'],
    ['search for invoice pdf', 'invoice'],
    ['locate my tax documents', 'tax'],
    ['where is my project folder', 'project'],
    ['Find the file called notes', 'notes'],
    ['meri resume file dhundo', 'resume'],
    ['resume file khojo', 'resume'],
    ['resume ఫైల్ వెతుకు', 'resume'],
  ])('%s -> %s', (text, expected) => expect(parseFindFile(text)).toBe(expected));

  it.each([
    'find the capital of France', 'where is my order', 'find out the weather', 'what is a file',
    'open spotify', 'find me a restaurant near me', 'tell me a joke', '',
  ])('ignores %s', (text) => expect(parseFindFile(text)).toBeNull());
});

describe('parseResultCommand', () => {
  it.each([
    ['open it', 1, false], ['Open the first one', 1, false], ['open number two', 2, false],
    ['open the 3rd', 3, false], ['open 4', 4, false], ['show it in finder', 1, true], ['second', 2, false], ['the third one', 3, false], ['number 2', 2, false], ['2', 2, false], ['reveal the second one', 2, true],
  ])('%s', (text, index, reveal) => expect(parseResultCommand(text)).toEqual({ index, reveal }));

  it.each(['open spotify', 'open the door', 'what is this', 'open 31', 'it', 'one', 'avinash resume'])('ignores %s', (text) => expect(parseResultCommand(text)).toBeNull());
});

describe('file search phrasing', () => {
  it('finds a resume without "my"', () => {
    expect(parseFindFile('find resume')).toBe('resume');
    expect(parseFindFile('show me all resume files')).toBe('resume');
  });
  it('drops filler words before searching', () => {
    expect(searchTerm('my resume file')).toBe('resume');
    expect(searchTerm('avinash resume')).toBe('avinash resume');
  });
  it('picks results past the fifth', () => {
    expect(parseResultCommand('open number 11')?.index).toBe(11);
    expect(parseResultCommand('the seventh one')?.index).toBe(7);
  });
});

describe('spoken selection', () => {
  it.each([
    ['open file no 4', 4], ['Open file no. 4.', 4], ['open file number four', 4], ['open file number for', 4],
    ['Kaira, open file 2', 2], ['open the file number 14', 14], ['open number twenty one', 21], ['file 3', 3],
  ])('%s', (text, index) => expect(parseResultCommand(text)?.index).toBe(index));

  it('reads page and close commands', () => {
    expect(parsePanelCommand('next page')).toBe('next');
    expect(parsePanelCommand('previous')).toBe('previous');
    expect(parsePanelCommand('close it')).toBe('close');
    expect(parsePanelCommand('open spotify')).toBeNull();
  });
});

describe('find keyword', () => {
  it('treats find <name> as a file search', () => {
    expect(parseFindFile('find resume')).toBe('resume');
    expect(parseFindFile('Hey Kaira find invoice march')).toBe('invoice march');
  });
  it('does not treat open as a file search or find questions as files', () => {
    expect(parseFindFile('open resume')).toBeNull();
    expect(parseFindFile('find out how tall everest is')).toBeNull();
  });
});
