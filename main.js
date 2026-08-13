const { app, BrowserWindow, dialog } = require('electron');
const { spawn } = require('child_process');
const path = require('path');

let mainWindow;
let dshProcess;
let dshUrl = null;

function createWindow(url) {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    title: 'deepseek harness',
    icon: path.join(__dirname, 'logo.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.loadURL(url);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function startDsh() {
  return new Promise((resolve, reject) => {
    const cmd = process.platform === 'win32' ? 'dsh.cmd' : 'dsh';
    
    // Spawn the process
    dshProcess = spawn(cmd, ['web', '--port', '0'], {
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let urlFound = false;

    dshProcess.stdout.on('data', (data) => {
      const output = data.toString();
      console.log(`dsh stdout: ${output}`);
      if (!urlFound) {
        const match = output.match(/http:\/\/127\.0\.0\.1:\d+/);
        if (match) {
          urlFound = true;
          dshUrl = match[0];
          resolve(dshUrl);
        }
      }
    });

    dshProcess.stderr.on('data', (data) => {
      console.error(`dsh stderr: ${data.toString()}`);
    });

    dshProcess.on('error', (err) => {
      console.error('Failed to start dsh:', err);
      if (!urlFound) {
        reject(err);
      }
    });

    dshProcess.on('close', (code) => {
      console.log(`dsh process exited with code ${code}`);
      if (!urlFound) {
        reject(new Error(`dsh process exited with code ${code} before providing a URL`));
      }
    });
  });
}

app.whenReady().then(async () => {
  try {
    const url = await startDsh();
    createWindow(url);
  } catch (error) {
    dialog.showErrorBox('Failed to start DeepSeek Harness', `Make sure @deepseek-ai/dsh is installed globally.\n\nError: ${error.message}`);
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && dshUrl) {
      createWindow(dshUrl);
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (dshProcess) {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', dshProcess.pid, '/f', '/t']);
    } else {
      dshProcess.kill();
    }
  }
});
