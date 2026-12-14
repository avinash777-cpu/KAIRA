import { describe, expect, it } from 'vitest';
import { parseFindFile, parseResultCommand } from '../parseFindFile';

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

  it.each(['open spotify', 'open the door', 'what is this', 'open 9', 'it', 'one', 'avinash resume'])('ignores %s', (text) => expect(parseResultCommand(text)).toBeNull());
});
