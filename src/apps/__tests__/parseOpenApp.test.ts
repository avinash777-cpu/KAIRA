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
    ['Spotify open cheay.', 'Spotify'],
    ['spotify open chey', 'spotify'],
    ['spotify open cheyandi', 'spotify'],
    ['స్పాటిఫై ఓపెన్ చెయ్యి', 'స్పాటిఫై'],
    ['chrome kholiye', 'chrome'],
    ['chrome open kar do', 'chrome'],
  ])('reads %s', (text, name) => {
    expect(parseOpenApp(text)).toBe(name);
  });

  it.each([
    'what is spotify',
    'open the door',
    'open it',
    'how do i open cheese packets',
    'spotify kholne ka tarika batao',
    'tell me how to open a file in python and edit it later',
    '',
  ])('ignores %s', (text) => {
    expect(parseOpenApp(text)).toBeNull();
  });
});
