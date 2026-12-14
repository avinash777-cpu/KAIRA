import { countScriptChars } from '../../../../../backend/shared/language';
import { transliterateToLatin } from './transliterate';

export interface StreamingLines {
  displayLines: string[];
  ttsLines: string[];
  rest: string;
}

const SEPARATOR = ' ||| ';

function parseLine(line: string): { native: string; display: string } {
  const idx = line.indexOf(SEPARATOR);
  if (idx >= 0) {
    const left = line.slice(0, idx).trim();
    const right = line.slice(idx + SEPARATOR.length).trim();
    const leftIndic = countScriptChars(left);
    const rightIndic = countScriptChars(right);
    const leftNative = leftIndic.te + leftIndic.hi;
    const rightNative = rightIndic.te + rightIndic.hi;
    // Prefer the native-script side for speech so a reversed pair still uses
    // the correct voice; the other side is the display form.
    if (rightNative > leftNative) {
      return { native: right, display: transliterateToLatin(left) };
    }
    if (leftNative > 0) {
      return { native: left, display: rightNative > 0 ? transliterateToLatin(right) : right };
    }
    return { native: left, display: right };
  }
  const trimmed = line.trim();
  // Without an explicit display form, romanize Indic scripts for the HUD while
  // leaving the native text untouched for speech synthesis.
  return { native: trimmed, display: transliterateToLatin(trimmed) };
}

export function parseStreamingLines(buffer: string, flush = false): StreamingLines {
  const text = buffer.replace(/\r\n?/g, '\n');
  const displayLines: string[] = [];
  const ttsLines: string[] = [];
  let start = 0;

  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '\n') continue;
    const line = text.slice(start, i);
    start = i + 1;
    if (!line.trim()) continue;
    const { native, display } = parseLine(line);
    if (display) displayLines.push(display);
    if (native) ttsLines.push(native);
  }

  let rest = text.slice(start);
  if (flush && rest.trim()) {
    const { native, display } = parseLine(rest);
    if (display) displayLines.push(display);
    if (native) ttsLines.push(native);
    rest = '';
  }
  return { displayLines, ttsLines, rest };
}

export function prepareDisplayText(buffer: string): string {
  if (!buffer?.trim()) return '';
  const { displayLines } = parseStreamingLines(buffer, true);
  return displayLines.join('\n');
}