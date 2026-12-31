import { app, BaseWindow, WebContentsView, type WebContents } from 'electron';

type Target = { title: string; contents: WebContents; activate: () => void };
type Resolve = (window: BaseWindow) => Target | null;

function preview(host: BaseWindow, targets: Target[], selected: number) {
  const view = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  const page = view.webContents;
  const [width, height] = host.getContentSize();
  const w = Math.min(width!, targets.length * 184 + 24), h = Math.min(height!, 158);
  view.setBounds({ x: Math.floor((width! - w) / 2), y: Math.floor((height! - h) / 2), width: w, height: h });
  view.setBorderRadius(16);
  view.setBackgroundColor('#202127');
  let closed = false;
  let ready = false;
  const run = (script: string) => {
    if (!closed) void page.executeJavaScript(script).catch(() => {});
  };
  const update = () => run(`document.querySelectorAll('article').forEach((item,i)=>{
    item.classList.toggle('active',i===${selected});
    if(i===${selected}) item.scrollIntoView({inline:'nearest'});
  })`);
  const html = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
  <style>
  body{display:flex;margin:0;padding:12px;overflow:hidden;background:#202127;color:white;font:13px system-ui}
  article{flex:none;width:164px;padding:8px;border:2px solid transparent;border-radius:12px;text-align:center}
  .active{background:#343e54;border-color:#96baff}
  div{height:88px;background:#16171b center/contain no-repeat;border-radius:6px;font:32px/88px system-ui}
  header{margin-top:6px;line-height:20px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
  </style>${targets.map(() => '<article><div></div><header></header></article>').join('')}`;
  const loaded = page.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).then(() => {
    if (closed) return;
    ready = true;
    host.contentView.addChildView(view);
    run(`document.querySelectorAll('article').forEach((item,i)=>{
      const title=${JSON.stringify(targets.map(t => t.title))}[i];
      item.lastChild.textContent=title;
      item.firstChild.textContent=Array.from(title)[0]||'';
    })`);
    update();
  }).catch(() => {});
  targets.forEach(({ contents }, i) => {
    void contents.capturePage().then(async image => {
      if (closed || image.isEmpty()) return;
      const url = image.resize({ width: 328 }).toDataURL();
      await loaded;
      run(`{const box=document.querySelectorAll('div')[${i}];box.textContent='';box.style.backgroundImage='url(${url})'}`);
    }).catch(() => {});
  });
  return {
    select(index: number) { selected = index; if (ready) update(); },
    close() {
      closed = true;
      if (ready && !host.isDestroyed()) host.contentView.removeChildView(view);
      page.close();
    },
  };
}

export function installWindowSwitcher(resolve: Resolve) {
  if (process.platform === 'darwin') return;
  const recent = new Set<BaseWindow>();
  let cycle: { windows: BaseWindow[]; index: number; timer: NodeJS.Timeout; panel?: ReturnType<typeof preview> } | undefined;
  function finish(commit = false) {
    if (!cycle) return;
    const { windows, index, timer, panel } = cycle;
    cycle = undefined;
    clearTimeout(timer);
    panel?.close();
    const target = windows[index]!;
    if (commit && !target.isDestroyed() && target !== windows[0]) resolve(target)?.activate();
  }
  // Include keyboard input from embedded views such as the project browser.
  app.on('web-contents-created', (_, contents) => {
    contents.on('before-input-event', (event, input) => {
      if (cycle && input.type === 'keyUp' && input.key === 'Alt') {
        event.preventDefault();
        finish(true);
        return;
      }
      if (input.type !== 'keyDown') return;
      if (cycle && input.key === 'Escape') {
        event.preventDefault();
        finish();
        return;
      }
      if (input.code !== 'Backquote' || !input.alt || input.control || input.meta) return;
      const host = BaseWindow.getFocusedWindow();
      if (!host || !recent.has(host)) return;
      event.preventDefault();
      if (input.isAutoRepeat) return;
      if (!cycle) {
        const windows = [host, ...Array.from(recent).reverse().filter(w =>
          w !== host && !w.isDestroyed() && (w.isVisible() || w.isMinimized()) && resolve(w))];
        if (windows.length < 2) return;
        const timer = setTimeout(() => {
          if (!cycle) return;
          const targets = windows.map(resolve);
          if (targets.every(t => t !== null)) cycle.panel = preview(host, targets, cycle.index);
        }, 180);
        cycle = { windows, index: 0, timer };
      }
      const count = cycle.windows.length;
      cycle.index = (cycle.index + (input.shift ? -1 : 1) + count) % count;
      cycle.panel?.select(cycle.index);
    });
  });
  return (host: BaseWindow) => {
    // Windows can handle Alt release as a system key before Chromium sees it.
    if (process.platform === 'win32') {
      for (const message of [0x101, 0x105]) { // WM_KEYUP, WM_SYSKEYUP
        host.hookWindowMessage(message, key => {
          if (key.readUInt32LE() === 0x12 && cycle?.windows[0] === host) {
            const pending = cycle;
            setImmediate(() => { if (cycle === pending) finish(true); });
          }
        });
      }
    }
    host.on('focus', () => { recent.delete(host); recent.add(host); });
    host.on('blur', () => { if (cycle?.windows[0] === host) finish(); });
    host.once('closed', () => {
      recent.delete(host);
      if (cycle?.windows.includes(host)) finish();
    });
  };
}
