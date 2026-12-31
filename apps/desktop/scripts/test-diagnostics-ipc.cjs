// Run the shipped preload and main bundle together. A worker-only benchmark cannot catch missing IPC registrations.
if (!process.versions.electron) {
  const fs = require('node:fs');
  const dir = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'oms-trace-ipc-'));
  const env = { ...process.env, OMS_IPC_TEST_PROFILE: dir, OMS_STUDIO_CONTROL: '0' };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_RENDERER_URL;
  try {
    const child = require('node:child_process').spawnSync(require('electron'), [__filename], {
      env, stdio: 'inherit', windowsHide: true, timeout: 100000,
    });
    if (child.error) throw child.error;
    process.exitCode = child.status ?? 1;
  } finally {
    fs.rmSync(dir, {recursive: true, force: true, maxRetries: 5});
  }
  return;
}
const {app, BrowserWindow, webContents} = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const desktop = path.resolve(__dirname, '..');
const dir = process.env.OMS_IPC_TEST_PROFILE;
assert.ok(dir);
app.setPath('userData', dir);
app.setAppPath(desktop);
require('./hidden-windows.cjs');
const wait = ms => new Promise(done => setTimeout(done,ms));
async function until(check,label) {
  for(let i=0;i<300;i++) {
    const result = await check();
    if(result) return result;
    await wait(100);
  }
  throw Error('Timed out waiting for ' + label);
}
let release;
const resume = new Promise(done => { release = done; });
let requested = false;
const model = require('node:http').createServer((request,response) => {
  request.resume();
  request.on('end',async () => {
    requested = true;
    await resume;
    response.writeHead(200,{'content-type':'text/event-stream'});
    response.end('data: '+JSON.stringify({choices:[{delta:{content:'Done.'},finish_reason:'stop'}],usage:{prompt_tokens:120,completion_tokens:7}})+'\n\ndata: [DONE]\n\n');
  });
});
(async()=>{
  await new Promise(done => model.listen(0,'127.0.0.1',done));
  require('node:fs').writeFileSync(path.join(dir,'settings.json'),JSON.stringify({
    providers:[{id:'mock',name:'Mock',protocol:'openai',baseUrl:'http://127.0.0.1:'+model.address().port+'/v1',model:'mock-model',pictureChecked:true}],
    active:'mock',workspace:path.join(dir,'projects'),
    preferences:{language:'en',onboardingComplete:true,checkUpdatesAutomatically:false,backgroundNoticeSeen:true}
  }));
  require(path.join(desktop,'out/main/index.js'));
  await app.whenReady();
  const home = await until(()=>BrowserWindow.getAllWindows()[0]?.webContents,'home');
  const js = (wc,src) => wc.executeJavaScript(src,true);
  await until(()=>!home.isLoading() && js(home,'!!window.studio'),'preload');
  await js(home,'window.studio.createProject(undefined,"built-in")');
  const editor = await until(async()=>{
    for (const w of webContents.getAllWebContents()) {
      if(w!==home && !w.isLoading() && w.getURL()===home.getURL() && await js(w,'!!document.querySelector(".composer textarea")')) return w;
    }
  },'editor');
  const run = src=>js(editor,src);
  const button = 'document.querySelector(".assistant .head .usage-total")';
  assert.equal((await run('window.studio.diagnostics("project","available")')).available,false);
  assert.equal(await run('!!'+button),false);
  await run('window.testTurn = window.studio.sendMessage("Create a title",[],[],1); void 0');
  await until(()=>requested,'mock model request');
  await until(()=>run('!!'+button),'automatic diagnostics button');
  await run(button+'.click()');
  await run('document.querySelector(".assistant .head .hover-panel .button").click()');
  const monitor = await until(()=>webContents.getAllWebContents().find(w=>w.getURL().endsWith('#diagnostics') && !w.isLoading()),'independent diagnostics');
  const panel = src=>js(monitor,src);
  await until(()=>panel('!!document.querySelector(".od-state.active")'),'live diagnostics panel');
  await panel('document.querySelector(".od-head .studio-select .select-trigger").click()');
  await until(()=>panel('!!document.querySelector("[role=listbox] [role=option]")'),'Studio scope menu');
  assert.equal(await panel('document.querySelectorAll(".od select").length'),0);
  if (process.env.OMS_MENU_CAPTURE) {
    const win = BrowserWindow.fromWebContents(monitor);
    win.setPosition(-8000,-8000);
    win.showInactive();
    monitor.setBackgroundThrottling(false);
    monitor.invalidate();
    await new Promise(resolve=>setTimeout(resolve,650));
    await fs.writeFile(process.env.OMS_MENU_CAPTURE,(await monitor.capturePage()).toPNG());
  }
  await panel('document.querySelector("[role=option][aria-selected=true]").click()');
  await until(()=>panel('!document.querySelector("[role=listbox]")'),'scope selection');
  assert.equal(await run('!!document.querySelector("dialog[open], .od, .hover-panel:popover-open")'),false);
  for (const time of [0.3, 0.8]) {
    const label = 'Follow test ' + time;
    editor.send('agent:event',{type:'workspace-request',request:{workspace:'edit',participation:false,preview:{time,label}}});
    await until(()=>run('document.body.innerText.includes('+JSON.stringify(label)+')'),'follow while monitoring '+time);
  }
  await run('window.studio.openDiagnostics(-2,10)');
  await until(()=>panel('!!document.querySelector(".od-switch")'),'navigate existing window');
  assert.equal(webContents.getAllWebContents().filter(w=>w.getURL().endsWith('#diagnostics')).length,1);
  await run('window.studio.onDiagnosticSeek(s=>window.frameTime=s);void 0');
  await panel('window.studio.seekDiagnosticFrame(1.5)');
  await until(()=>run('window.frameTime===1.5'),'explicit seek');
  assert.equal((await run('window.studio.diagnostics("project")')).turns[0].status,'active');
  release();
  assert.ok((await run('window.testTurn')).ok);
  const report = await until(async()=>{
    const r=await run('window.studio.diagnostics("project")');
    return r.turns[0]?.status==='done' && r;
  },'completed task');
  assert.ok(report.turns[0].events.some(e=>e.kind==='context' && e.used===120));
  await until(()=>panel('!!document.querySelector(".od-state.done")'),'live panel refresh');
  await panel('document.querySelector(".od-head .od-icon:nth-of-type(2)").click()');
  await until(()=>panel('!!document.querySelector(".is-mini")'),'compact monitor');
  await panel('window.close()');
  await run('window.studio.diagnostics("project","clear")');
  await until(()=>run('!'+button),'button hidden after clearing');
  console.log('PASS: editor IPC, live window, two follow cues, reuse, explicit seek, model usage, completion, compact, clear');
  app.exit(0);
})().catch(async e=>{
  console.error(e);
  const logs=await fs.readFile(path.join(dir,'logs/main.log'),'utf8').catch(()=>'');
  console.error(logs.slice(-1400));
  app.exit(1);
});
