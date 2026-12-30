/**
 * Instant Mac actions (scroll, keys, click, type, open a website) with no AI model.
 * The command set follows Freefall's "instant commands" (MIT, github.com/walidboulanouar/freefall).
 * Only the fixed actions below can run; spoken text reaches macOS as an argument, never as script.
 */
import { execFile } from 'node:child_process';

export type Action =
  | { type: 'scroll'; direction: 'up' | 'down'; pixels: number }
  | { type: 'key'; key: string }
  | { type: 'click'; kind: 'left' | 'double' | 'right' | 'move'; at?: { x: number; y: number } }
  | { type: 'type'; text: string }
  | { type: 'url'; url: string };

export type Runner = (file: string, args: string[]) => Promise<string>;
export type ActionResult = 'done' | 'denied' | 'invalid' | 'unsupported';

const run: Runner = (file, args) => new Promise((resolve, reject) => {
  execFile(file, args, { timeout: 4000 }, (err, stdout, stderr) => (err ? reject(new Error(stderr || err.message)) : resolve(stdout.trim())));
});

// Quitting, closing and deleting are left out: they need a confirmation step first.
const KEYS: Record<string, string> = {
  next_tab: 'key code 48 using control down',
  previous_tab: 'key code 48 using {control down, shift down}',
  new_tab: 'keystroke "t" using command down',
  refresh: 'keystroke "r" using command down',
  zoom_in: 'keystroke "=" using command down',
  zoom_out: 'keystroke "-" using command down',
  copy: 'keystroke "c" using command down',
  paste: 'keystroke "v" using command down',
  undo: 'keystroke "z" using command down',
  redo: 'keystroke "z" using {command down, shift down}',
  select_all: 'keystroke "a" using command down',
  save: 'keystroke "s" using command down',
  return: 'key code 36',
  escape: 'key code 53',
  tab: 'key code 48',
  space: 'key code 49',
  page_up: 'key code 116',
  page_down: 'key code 121',
};

// Mouse events need JavaScript for Automation; `denied` means Accessibility is off.
const MOUSE = `ObjC.import('ApplicationServices');
function run(argv) {
  if (!$.AXIsProcessTrusted()) return 'denied';
  if (argv[0] === 'scroll') {
    $.CGEventPost(0, $.CGEventCreateScrollWheelEvent2($(), 0, 1, Number(argv[1]), 0, 0));
    return 'done';
  }
  var at = $.CGEventGetLocation($.CGEventCreate($()));
  if (argv.length > 2) {
    at = $.CGPointMake(Number(argv[2]), Number(argv[3]));
    $.CGEventPost(0, $.CGEventCreateMouseEvent($(), 5, at, 0));
    delay(0.05);
  }
  if (argv[1] === 'move') return 'done';
  var right = argv[1] === 'right';
  var clicks = argv[1] === 'double' ? 2 : 1;
  for (var n = 1; n <= clicks; n++) {
    [right ? 3 : 1, right ? 4 : 2].forEach(function (kind) {
      var event = $.CGEventCreateMouseEvent($(), kind, at, right ? 1 : 0);
      $.CGEventSetIntegerValueField(event, 1, n);
      $.CGEventPost(0, event);
    });
  }
  return 'done';
}`;

const TYPE = 'on run argv\ntell application "System Events" to keystroke (item 1 of argv)\nend run';

export async function performAction(action: Action, runner: Runner = run, platform: string = process.platform): Promise<ActionResult> {
  if (platform !== 'darwin') return 'unsupported';
  const mouse = async (...args: string[]): Promise<ActionResult> =>
    (await runner('osascript', ['-l', 'JavaScript', '-e', MOUSE, ...args])) === 'denied' ? 'denied' : 'done';
  try {
    switch (action?.type) {
      case 'scroll': {
        const pixels = Math.round(action.pixels);
        if (!['up', 'down'].includes(action.direction) || !(pixels > 0 && pixels <= 5000)) return 'invalid';
        return await mouse('scroll', String(action.direction === 'down' ? -pixels : pixels));
      }
      case 'click': {
        if (!['left', 'double', 'right', 'move'].includes(action.kind)) return 'invalid';
        if (action.at === undefined) return await mouse('click', action.kind);
        const { x, y } = action.at ?? {};
        if (![x, y].every((n) => Number.isFinite(n) && Math.abs(n) <= 20_000)) return 'invalid';
        return await mouse('click', action.kind, String(Math.round(x)), String(Math.round(y)));
      }
      case 'key':
        if (!Object.prototype.hasOwnProperty.call(KEYS, action.key)) return 'invalid';
        await runner('osascript', ['-e', `tell application "System Events" to ${KEYS[action.key]}`]);
        return 'done';
      case 'type':
        // Printable ASCII only: System Events cannot type other scripts reliably.
        if (typeof action.text !== 'string' || !/^[\x20-\x7e]{1,500}$/.test(action.text)) return 'invalid';
        await runner('osascript', ['-e', TYPE, action.text]);
        return 'done';
      case 'url':
        // A query is only accepted on the two search pages, fully percent-encoded.
        if (typeof action.url !== 'string' || !(/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(\/[\w\-./%]*)?$/i.test(action.url)
          || /^https:\/\/www\.(youtube\.com\/results\?search_query|google\.com\/search\?q)=[\w\-.!~*'()%]{1,600}$/.test(action.url))) return 'invalid';
        await runner('open', [action.url]);
        return 'done';
      default:
        return 'invalid';
    }
  } catch (err) {
    // 1002 and -1719 are macOS refusing keystrokes without Accessibility access.
    if (/not allowed|assistive|1002|-1719|-25211/i.test(err instanceof Error ? err.message : '')) return 'denied';
    throw err;
  }
}
