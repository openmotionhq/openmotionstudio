// Run after pnpm build. Isolated Electron main process, no provider, project or network.
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import electron from 'electron';

const temp = await mkdtemp(join(tmpdir(), 'oms-trace-perf-'));
try {
  const script = join(temp, 'perf.cjs');
  await build({
    stdin: { resolveDir: process.cwd(), contents: `
      const { app } = require('electron');
      const { Observer } = require('./src/main/observability/collector');
      const { signalDetail } = require('./src/main/observability/signals');
      const assert = require('node:assert/strict');
      const dir = __dirname;
      app.setPath('userData', dir);
      const worker = ${JSON.stringify(resolve('out/main/observability.js'))};
      const o = new Observer(() => dir, worker);
      const times = [];
      const usage = { calls:39, seconds:1, input:70147, cacheRead:2580969, cacheWrite:0, output:7684, reasoning:873, model:'mock' };
      const now = () => performance.now();
      async function turn(enabled, measure) {
        const start = now();
        if (enabled) o.begin('fixture','codex',false);
        const send = e => {
          if (!enabled) return;
          const a = now();
          o.event(e);
          if (measure) times.push(now()-a);
        };
        const emit = enabled ? o.attach(send) : send;
        for (let i=0;i<43;i++) {
          if (i<39) {
            if (enabled) signalDetail(emit,{kind:'model',usage});
            emit({type:'context',used:40000+100*i,window:258400});
          }
          for (let j=0;j<16;j++) emit({type:'text',text:'chunk'});
          emit({type:'tool',name:'still',id:String(i),summary:'ignored',at:i});
          emit({type:'tool-result',id:String(i),ok:true,text:'ignored',image:'ignored'});
        }
        if (enabled) o.end(usage,2,'done');
        return now()-start;
      }
      app.whenReady().then(async()=>{
        await turn(true,false);
        const initial = await o.query('fixture','project','flush');
        assert.equal(initial.unavailable,false);
        const stored = await o.query('fixture','project');
        assert.equal(stored.turns[0]?.events.filter(e=>e.kind==='tool').length,43);
        const heapStart = process.memoryUsage().heapUsed;
        const costs=[], base=[];
        for(let i=0;i<40;i++){
          base.push(await turn(false,false));
          costs.push(await turn(true,true));
          if (i%5===4) await o.query('fixture','project','flush');
        }
        const workerHeap = await o.worker.getHeapStatistics?.();
        const heapDelta = process.memoryUsage().heapUsed - heapStart;
        const data = await o.query('fixture','project');
        assert.equal(data.totals?.tasks,41);
        assert.equal(data.totals?.tools,41*43);
        assert.equal(data.more,true);
        assert.equal(data.dropped,0);
        const p = (v,n) => v.sort((a,b)=>a-b)[Math.floor(n*v.length)];
        // Include timer-driven batches, queue pressure and writes during an asynchronous task replay.
        // Alternate run order to reduce drift. The waits stand in for model/tool latency.
        async function replay(enabled) {
          const start = now();
          for (let step=0;step<4;step++) {
            await turn(enabled,false);
            await new Promise(resolve=>setTimeout(resolve,150));
          }
          return now()-start;
        }
        const control=[], traced=[];
        for(let i=0;i<7;i++) {
          for(const enabled of [i%2===0,i%2!==0]) (enabled ? traced : control).push(await replay(enabled));
        }
        const off=p(control,.5), on=p(traced,.5);
        await o.query('fixture','project','flush');
        const final = await o.query('fixture','project');
        assert.equal(final.totals?.tasks,69);
        assert.equal(final.dropped,0);
        console.log(JSON.stringify({baselineReplayMs:off,tracedReplayMs:on,deltaPercent:100*(on-off)/off,
          workerHeapBytes:workerHeap?.used_heap_size,mainHeapDeltaBytes:heapDelta, events:times.length,p95EventMs:p(times,.95), p99EventMs:p(times,.99),
          baselineMedianMs:p(base,.5),captureMedianMs:p(costs,.5),captureP95Ms:p(costs,.95), dropped:data.dropped}));
        assert.ok(p(times,.95)<0.1);
        await o.close();
        app.exit(0);
      }).catch(e=>{ console.error(e); app.exit(1); });
    ` },
    platform:'node', external:['electron'], bundle:true, outfile:script
  });
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(electron,[script],{stdio:'inherit',windowsHide:true,env});
  const [code] = await once(child,'exit');
  if (code !== 0) throw Error('Electron diagnostics benchmark failed');
} finally {
  await rm(temp,{recursive:true,force:true,maxRetries:5});
}
