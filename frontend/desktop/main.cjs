// KAIRA desktop shell: a see-through, click-through window over the whole screen,
// plus a menu bar item. The page inside listens for "Hey Kaira" and draws the HUDs.
const { app, BrowserWindow, Menu, Tray, desktopCapturer, ipcMain, nativeImage, screen, session, systemPreferences } = require('electron');
const path = require('node:path');

const PAGE = process.env.KAIRA_OVERLAY_URL || 'http://localhost:5173/?overlay=1&boot=off';
const ORIGIN = new URL(PAGE).origin;
const MAX_IMAGE_CHARS = 175_000; // hosted vision models limit inline images

let win = null;
let tray = null;

// She must be able to speak without anyone having clicked the invisible window.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const activeDisplay = () => screen.getDisplayNearestPoint(screen.getCursorScreenPoint());

function moveToActiveDisplay() {
  if (win) win.setBounds(activeDisplay().bounds);
}

function createWindow() {
  win = new BrowserWindow({
    ...activeDisplay().bounds,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    enableLargerThanScreen: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), backgroundThrottling: false },
  });
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setContentProtection(true); // her own HUD never appears in the screen she reads
  win.webContents.on('console-message', (event) => console.log('[overlay]', event.message));
  win.webContents.on('did-fail-load', () => setTimeout(() => win.loadURL(PAGE), 1000));
  win.loadURL(PAGE);
}

/** Only KAIRA's own page may use the microphone or ask for the screen. */
const fromKaira = (url) => typeof url === 'string' && url.startsWith(ORIGIN);

ipcMain.handle('kaira:capture', async (event) => {
  if (!fromKaira(event.senderFrame?.url)) return null;
  moveToActiveDisplay();
  const display = activeDisplay();
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1600, height: 1000 } });
  const source = sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
  if (!source || source.thumbnail.isEmpty()) return null;
  let width = 1600;
  let quality = 80;
  let data = '';
  do {
    data = source.thumbnail.resize({ width }).toJPEG(quality).toString('base64');
    width = Math.round(width * 0.85);
    quality = Math.max(45, quality - 8);
  } while (data.length > MAX_IMAGE_CHARS && width > 500);
  return {
    image: `data:image/jpeg;base64,${data}`,
    width: Math.round(display.size.width * display.scaleFactor),
    height: Math.round(display.size.height * display.scaleFactor),
    bounds: display.bounds, // in points, for clicking what she sees
  };
});
ipcMain.on('kaira:show', (event) => { if (fromKaira(event.senderFrame?.url)) moveToActiveDisplay(); });
ipcMain.on('kaira:quit', (event) => { if (fromKaira(event.senderFrame?.url)) app.quit(); });

app.whenReady().then(async () => {
  app.dock?.hide();
  session.defaultSession.setPermissionRequestHandler((contents, permission, allow) => {
    allow(permission === 'media' && fromKaira(contents.getURL()));
  });
  if (process.platform === 'darwin') await systemPreferences.askForMediaAccess('microphone');
  createWindow();
  tray = new Tray(nativeImage.createEmpty());
  tray.setTitle('KAIRA');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open dashboard', click: () => require('electron').shell.openExternal(`${ORIGIN}/`) },
    { label: 'Restart listening', click: () => win?.reload() },
    { type: 'separator' },
    { label: 'Quit KAIRA', click: () => app.quit() },
  ]));
});
app.on('window-all-closed', () => app.quit());
