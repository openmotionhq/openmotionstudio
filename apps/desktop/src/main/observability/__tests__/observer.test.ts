import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { Observer, TraceBuffer } from '../collector';
import { signalDetail } from '../signals';
import { TraceStore } from '../store';
import { compressions, creation, toolStats } from '../../../shared/trace-analysis';
import type { Query } from '../protocol';

const usage = { input: 9, cacheRead: 2, cacheWrite: 0, reasoning: 0, output: 2, calls: 1, seconds: 1, model: 'local:model' };
const q: Query = { scope: 'project', action: 'read', offset: 0, project: 'secret/project', session: '', id: 1 };
const observer = () => new Observer(() => { throw Error('storage unavailable'); });
const worker = resolve('out/main/observability.js');

it('stores only bounded metadata, separates recovery and compaction, and scopes reads and deletion', async () => {
  const o = observer();
  const db = new TraceStore(':memory:');
  o.begin(q.project,'codex',false,10);
  const emit = o.attach(e => o.event(e));
  emit({type:'context',used:246419,window:258400});
  signalDetail(emit,{kind:'compact-start'});
  signalDetail(emit,{kind:'compact-start'});
  emit({type:'marker',marker:'compacted',text:'private'});
  emit({type:'text', text:'private'});
  emit({type:'thinking', text:'private'});
  emit({type:'context',used:49720});
  for (const id of ['a','b']) {
    emit({type:'tool',id,name:'still',summary:'private',command:'private',at:146.1});
  }
  for (const id of ['b','a']) emit({type:'tool-result',id,ok:id==='a',text:'private',image:'private'});
  emit({type:'marker', marker:'recovered',text:'private'});
  o.end(usage,1,'done');
  o.begin('second','custom-local-agent',false);
  signalDetail(emit,{kind:'compact-start'});
  o.end(usage,0,'done');
  db.write(o.buffer.queue.splice(0));
  expect(db.query({...q, action:'available'}).available).toBe(true);
  expect(db.query({...q, project:'empty', action:'available'}).available).toBe(false);
  const { turns } = db.query(q);
  expect(JSON.stringify(turns)).not.toMatch(/private|secret/);
  expect(turns).toHaveLength(1);
  expect(db.query(q).totals).toMatchObject({ tasks: 1, cuts: 1, tools: 2, failures: 0 });
  expect(db.query(q).models?.[0]).toMatchObject({ model: 'local:model', calls: 1 });
  const marker = db.query({...q, action:'marker'});
  expect(marker).toMatchObject({ offset:0, target:turns[0]!.id, markerIndex:0 });
  expect(compressions(turns)[0]).toMatchObject({after:49720, delta:196699});
  expect(turns[0]!.events.filter(e=>e.kind==='compact-start')).toHaveLength(1);
  expect(toolStats(turns[0]!.events)[0]?.[1]).toMatchObject({count:2,errors:1});
  expect(creation(turns[0]!.events).repeats).toBe(1);
  expect(db.query({...q,scope:'all'}).turns).toHaveLength(2);
  db.query({...q,action:'clear'});
  expect(db.query(q).turns).toHaveLength(0);
  expect(db.query({...q, action:'available'}).available).toBe(false);
  expect(db.query({...q,scope:'all'}).turns[0]!.agent).toBe('custom-local-agent');
  expect(db.query({...q,scope:'all'}).totals?.tasks).toBe(1);
  db.prune(Date.now()+366*86400000);
  expect(db.query({...q,scope:'all'}).turns).toHaveLength(0);
  db.close();
  await o.close();
});

it('ignores manual summary usage and pairs the next ordinary sample without crossing a reset', async () => {
  const o = observer();
  const db = new TraceStore(':memory:');
  o.begin('a','codex',false);
  o.event({type:'context',used:8000});
  o.finish('done');
  o.begin('a','codex',true);
  o.event({type:'marker',marker:'compacted',text:''});
  o.event({type:'context',used:8100});
  o.finish('done');
  o.begin('a','codex',false);
  o.event({type:'context',used:2000});
  o.finish('done');
  let t = 0;
  for (const p of o.buffer.queue) if (p.start) p.start.start += ++t;
  db.write(o.buffer.queue.splice(0));
  const report = db.query({...q,project:'a'});
  expect(compressions(report.turns)[0]).toMatchObject({percent:75, event:{reason:'manual'}});
  report.turns[0]!.session = 'new';
  expect(compressions(report.turns)[0]?.after).toBeUndefined();
  db.close();
  await o.close();
});

it('reserves room for lifecycle events and never throws on storage failure', async () => {
  const b = new TraceBuffer();
  for (let i=0;i<10000;i++) b.push({turn:'t',event:{kind:'context',at:i}});
  b.push({turn:'t',status:'done'});
  expect(b.dropped).toBe(6500);
  expect(b.queue.at(-1)?.status).toBe('done');
  const o = observer();
  o.begin('a','local',false);
  expect((await o.query('a','project')).unavailable).toBe(true);
  o.end(usage,1,'done');
  await o.close();
});

it.skipIf(!existsSync(worker))('flushes the shipped worker to a real database across restarts', async () => {
  const dir = await mkdtemp(join(tmpdir(),'oms-diag-'));
  const first = new Observer(()=>dir,worker);
  const next = new Observer(()=>dir,worker);
  try {
    const notifications: boolean[] = [];
    first.onAvailability = (_, ready) => notifications.push(ready);
    first.begin('a','built-in',false);
    expect(notifications).toEqual([]);
    first.event({type:'context',used:1024});
    first.end(usage,2,'done');
    await first.close();
    expect(notifications).toEqual([true]);
    expect((await next.query('a','project')).turns[0]?.status).toBe('done');
  } finally {
    await next.close();
    await rm(dir,{recursive:true,force:true,maxRetries:4});
  }
},15000);

it('locates both compact markers on an older page and pairs samples across pages', async () => {
  const o = observer();
  const db = new TraceStore(':memory:');
  for (let i=0;i<41;i++) {
    o.begin(q.project,'codex',false);
    if (i===0) {
      for (const used of [2000,1500]) {
        o.event({type:'context',used});
        o.event({type:'marker',marker:'compacted',text:''});
      }
    } else o.event({type:'context',used:500});
    o.finish('done');
  }
  let index=0;
  for(const p of o.buffer.queue) if(p.start) p.start.start+=++index;
  db.write(o.buffer.queue.splice(0));
  const page = db.query(q);
  expect(page.more).toBe(true);
  expect(page.turns).toHaveLength(40);
  const marker=db.query({...q,action:'marker',offset:1});
  expect(marker).toMatchObject({offset:40,markerIndex:1});
  const history=db.query({...q,action:'history',session:page.turns[0]!.session});
  expect(history.turns).toHaveLength(41);
  expect(compressions(history.turns).map(c=>c.after)).toEqual([500,1500]);
  db.close();
  await o.close();
});
