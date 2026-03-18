const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const readline = require('readline');

const isDev = process.env.NODE_ENV === 'development';

// ── 윈도우 생성 ──────────────────────────────
let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: '로그 분석기',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false,        // 로컬 파일 드래그 허용
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  // 메뉴
  const menu = Menu.buildFromTemplate([
    {
      label: '파일',
      submenu: [
        {
          label: '로그 파일 열기…',
          accelerator: 'CmdOrCtrl+O',
          click: async () => {
            const result = await dialog.showOpenDialog(mainWindow, {
              title: '로그 파일 선택',
              filters: [{ name: '로그/텍스트', extensions: ['log', 'txt', '*'] }],
              properties: ['openFile', 'multiSelections'],
            });
            if (!result.canceled && result.filePaths.length > 0) {
              mainWindow.webContents.send('open-files', result.filePaths);
            }
          },
        },
        { type: 'separator' },
        { label: '종료', role: 'quit' },
      ],
    },
    {
      label: '보기',
      submenu: [
        { label: '새로고침', role: 'reload' },
        { label: '개발자 도구', role: 'toggleDevTools' },
        { type: 'separator' },
        { label: '실제 크기', role: 'resetZoom' },
        { label: '확대', role: 'zoomIn' },
        { label: '축소', role: 'zoomOut' },
        { type: 'separator' },
        { label: '전체화면', role: 'togglefullscreen' },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);
}

// ── IPC 핸들러 ───────────────────────────────

// 파일 다이얼로그 열기
ipcMain.handle('open-file-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '로그 파일 선택',
    filters: [{ name: '로그/텍스트', extensions: ['log', 'txt', '*'] }],
    properties: ['openFile', 'multiSelections'],
  });
  return result.canceled ? [] : result.filePaths;
});

// 파일 경로 배열 → 텍스트 읽어서 그대로 반환 (파싱은 renderer에서)
ipcMain.handle('read-files', async (event, filePaths) => {
  const results = [];
  for (const filePath of filePaths) {
    try {
      const stat = fs.statSync(filePath);
      const text = fs.readFileSync(filePath, 'utf8');
      results.push({
        ok: true,
        path: filePath,
        name: path.basename(filePath),
        size: stat.size,
        text,
      });
    } catch (err) {
      results.push({
        ok: false,
        path: filePath,
        name: path.basename(filePath),
        size: 0,
        text: '',
        error: err.message,
      });
    }
  }
  return results;
});

// CSV 저장
ipcMain.handle('save-csv', async (event, { csv, defaultName }) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'CSV 저장',
    defaultPath: defaultName || `log_export_${Date.now()}.csv`,
    filters: [{ name: 'CSV', extensions: ['csv'] }],
  });
  if (result.canceled || !result.filePath) return false;
  fs.writeFileSync(result.filePath, '\uFEFF' + csv, 'utf8');
  return true;
});

// ── 앱 생명주기 ──────────────────────────────
app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });