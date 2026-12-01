import { describe, expect, it } from 'vitest';
import { parseOpenApp } from '../parseOpenApp';

describe('parseOpenApp', () => {
  it.each([
    ['open spotify', 'spotify'],
    ['Kaira open Spotify', 'Spotify'],
    ['hey kaira, open the Spotify app.', 'Spotify'],
    ['can you open google chrome please', 'google chrome'],
    ['launch whatsapp', 'whatsapp'],
    ['spotify kholo', 'spotify'],
    ['स्पॉटिफाई खोलो', 'स्पॉटिफाई'],
    ['open spotify karo', 'spotify'],
    ['spotify open cheyyi', 'spotify'],
    ['స్పాటిఫై ఓపెన్ చేయి', 'స్పాటిఫై'],
  ])('reads %s', (text, name) => {
    expect(parseOpenApp(text)).toBe(name);
  });

  it.each([
    'what is spotify',
    'open the door',
    'open it',
    'tell me how to open a file in python and edit it later',
    '',
  ])('ignores %s', (text) => {
    expect(parseOpenApp(text)).toBeNull();
  });
});
