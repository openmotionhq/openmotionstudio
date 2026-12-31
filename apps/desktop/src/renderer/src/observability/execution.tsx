import { Select } from '../select';
import { useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import type { Trace, TurnTrace, TraceReport } from '../../../shared/observability';
import { toolStats } from '../../../shared/trace-analysis';
import { clock, duration, Empty, end, Metrics, number, percent, Section, useLabels, useWords } from './common';

export type Target = {tab:'timeline'|'models'|'tools'; name?:string; at?:number};
export function ToolBars({events,choose}:{events:Trace[];choose:(name:string)=>void}) {
  const stats=toolStats(events).slice(0,5);
  const l=useLabels(), word=useWords();
  return stats.length ? <div className="od-bars">{stats.map(([name,g])=>
    <button key={name} onClick={()=>choose(name)} title={name}>
      <span>{word(name)}</span><div><i style={{width:percent(g.ms,stats[0]?.[1].ms)}}/></div><small>×{g.count}</small><b>{duration(g.ms)}</b>
    </button>)}</div> : <Empty>{l('暂无工具调用','No tool calls yet')}</Empty>;
}

function Models({turn,events,report,go}:{turn:TurnTrace;events:Trace[];report:TraceReport;go:(t:Target)=>void}) {
  const l=useLabels();
  const samples=events.filter(e=>e.kind==='model' && e.usage);
  const showFirst=samples.some(e=>e.firstTokenMs!=null);
  const showDuration=samples.some(e=>e.ms!=null);
  const last=end(turn);
  const u=last?.usage;
  type Field='input'|'output'|'cacheRead'|'cacheWrite'|'reasoning';
  const [sort,setSort]=useState<Field>();
  const [asc,flip]=useState(false);
  const sum=(key:Field)=>u && (u.calls || u.input || u.output || u.cacheRead) ? u[key] :
    samples.length ? samples.reduce((n,s)=>n+s.usage![key],0) : undefined;
  const total=(sum('input')??0)+(sum('cacheRead')??0)+(sum('cacheWrite')??0);
  const cols:[Field,string][]=[['input',l('非缓存输入','Uncached')],['cacheRead',l('缓存读取','Cache read')],['output',l('输出','Output')],['reasoning',l('推理','Reasoning')]];
  const list=samples.map((e,i)=>({e,i}));
  if(sort) list.sort((a,b)=>(a.e.usage![sort]-b.e.usage![sort])*(asc?1:-1));
  return <>
    <Metrics items={[[l('累计输入','Total input'),total?number(total):'—'],[l('缓存读取占比','Cache share'),percent(sum('cacheRead'),total)],[l('输出','Output'),number(sum('output'))],[l('推理','Reasoning'),number(sum('reasoning'))]]}/>
    <div className="od-note">{u?.model ?? turn.agent}　·　{l('缓存写入','Cache write')} {number(sum('cacheWrite'))} {last?.cost != null && ' · $'+last.cost.toFixed(4)}</div>
    {!!report.models?.length && <Section title={<>{l('范围内的模型与智能体','Models in scope')} · {report.models.length}</>}>
      {report.models.map(m=><div key={m.model} className="od-pair"><b>{m.model}</b><span>{m.tasks} {l('个任务','tasks')} · {number(m.calls)} {l('次调用','calls')} · {duration(m.elapsed)}</span></div>)}</Section>}
    {!list.length ? <Empty>{l('该任务未提供单次调用明细。','This task did not report per-call usage.')}</Empty> :
      <div className="od-table"><table><thead><tr><th>#</th><th>{l('采样时间','Sample')}</th>{cols.map(([key,label])=>
        <th key={key}><button onClick={()=>{flip(sort===key?!asc:false);setSort(key)}}>{label} {sort===key?(asc?'↑':'↓'):'↕'}</button></th>)}
        {showFirst&&<th>{l('首字延迟','TTFT')}</th>}{showDuration&&<th>{l('耗时','Duration')}</th>}</tr></thead>
        <tbody>{list.map(({e,i})=><tr key={i}><td>{i+1}</td><td><button onClick={()=>go({tab:'timeline',at:e.at})}>{clock(e.at)}</button></td>
          {cols.map(([k])=><td key={k}>{number(e.usage![k])}</td>)}{showFirst&&<td>{duration(e.firstTokenMs)}</td>}{showDuration&&<td>{duration(e.ms)}</td>}</tr>)}</tbody>
      </table></div>}
  </>;
}

export function Execution({turn,events,target,go,elapsed,report}:{turn:TurnTrace;events:Trace[];target:Target;go:(t:Target)=>void;elapsed:number;report:TraceReport}) {
  const l=useLabels(),word=useWords();
  const [filter,setFilter]=useState('');
  const [group,setGroup]=useState('');
  const [zoom,scale]=useState(1);
  const [table,setTable]=useState(false);
  const [limit,more]=useState(120);
  const [selected,pick]=useState<Trace>();
  const [sort,sortBy]=useState<'ms'|'errors'|'count'>('ms');
  const tools=toolStats(events).sort((a,b)=>(b[1][sort]??0)-(a[1][sort]??0));
  const rows=events.filter(e=>(!target.name||e.name===target.name) && (!group || e.kind===group) &&
    [e.name,e.kind,word(e.name??e.kind)].join(' ').toLowerCase().includes(filter.toLowerCase()));
  const lanes=new Map<string,Trace[]>();
  if(!table && target.tab==='timeline') for(const event of rows) {
    if(!['tool','build','model','compacted','retry'].includes(event.kind)) continue;
    const key=event.name??event.kind;
    const items=lanes.get(key)??[];
    items.push(event);
    lanes.set(key,items);
  }
  const focus=selected ? (rows.find(e=>e.at===selected.at && e.kind===selected.kind && e.name===selected.name)??selected) : (target.at!==undefined ? rows.find(e=>e.at===target.at && (e.kind==='tool'||e.kind==='model')) ?? rows.find(e=>e.at===target.at) : undefined);
  function jump(t:Target) { setFilter('');setGroup('');pick(undefined);more(120);go(t); }
  return <>
    <div className="od-switch">{(['timeline','models','tools'] as const).map((tab,i)=><button key={tab} aria-pressed={target.tab===tab} onClick={()=>jump({tab})}>
      {[l('时间线','Timeline'),l('模型','Models'),l('工具','Tools')][i]}</button>)}</div>
    {target.tab==='models' && <Models turn={turn} events={events} report={report} go={jump}/>}
    {target.tab==='tools' && <>
      <ToolBars events={events} choose={name=>jump({tab:'timeline',name})}/>
      <p className="od-note">{l('按工具累计，包含并行执行的重叠时间。点击工具查看每次调用。','Totals include overlapping work. Select a tool to inspect its calls.')}</p>
      <div className="od-table"><table><thead><tr><th>{l('工具','Tool')}</th>
        <th><button onClick={()=>sortBy('count')}>{l('次数','Calls')} ↓</button></th><th><button onClick={()=>sortBy('ms')}>{l('累计','Total')} ↓</button></th>
        <th>{l('平均','Mean')}</th><th>{l('最长','Max')}</th><th><button onClick={()=>sortBy('errors')}>{l('失败','Failures')} ↓</button></th></tr></thead>
        <tbody>{tools.map(([name,g])=>{
          const times=events.filter(e=>e.name===name && e.ms!=null).map(e=>e.ms!);
          return <tr key={name}><td><button onClick={()=>jump({tab:'timeline',name})}>{word(name)} <small>{word(name)!==name && name}</small><ChevronRight size={13}/></button></td>
            <td>{g.count}</td><td>{duration(g.ms)}</td><td>{duration(times.length?Math.round(g.ms!/times.length):undefined)}</td><td>{duration(times.length?Math.max(...times):undefined)}</td><td className={g.errors?'od-bad':''}>{g.errors||'—'}</td></tr>
        })}</tbody></table></div>
    </>}
    {target.tab==='timeline' && <>
      <div className="od-controls">
        <label><Search size={14}/><input value={filter} placeholder={l('查找事件','Find an event')} onChange={e=>setFilter(e.target.value)}/></label>
        <Select aria-label={l('事件类型','Event type')} value={String(group)} onValueChange={setGroup}
          options={[{value:'',label:l('全部事件','All events')}, ...[...new Set(events.map(e=>e.kind))].map(k=>({value:k,label:word(k)}))]} />
        {!table && <Select aria-label={l('缩放','Zoom')} value={String(zoom)} onValueChange={v=>scale(Number(v))}
          options={[1,2,4,8].map(z=>({value:String(z),label:z+'×'}))} />}
        <button onClick={()=>setTable(!table)}>{table?l('时间线','Timeline'):l('事件列表','Event list')}</button>
        {target.name && <button onClick={()=>jump({tab:'timeline'})}>{target.name} ×</button>}
      </div>
      {focus && <div className="od-card od-detail">
        <strong>{word(focus.name??focus.kind)} · {clock(focus.at)}</strong>
        {focus.version!=null && <span>{l('构建版本','Build')} #{focus.version}</span>}
        {focus.used!=null && <span>{number(focus.used)} / {number(focus.window)}</span>}
        {focus.usage && <span>{l('非缓存输入 / 缓存读取 / 输出','Input / cache / output')}　{number(focus.usage.input)} / {number(focus.usage.cacheRead)} / {number(focus.usage.output)}</span>}
        {focus.ms!=null && <span>{duration(focus.ms)}</span>}{focus.frame!=null && <span>{focus.frame.toFixed(2)} s</span>}
        {focus.ok!==undefined && <span className={focus.ok?'od-good':'od-bad'}>{focus.ok?l('成功','Success'):word(focus.failure??'failed')}</span>}
        <button aria-label={l('关闭详情','Close detail')} onClick={()=>{pick(undefined);go({...target,at:undefined})}}>×</button>
      </div>}
      {!rows.length ? <Empty>{l('没有匹配事件','No matching events')}</Empty> : <div className="od-timeline">
        <div style={{minWidth:table?360:460*zoom}}>
          <div className="od-track od-axis"><b>{l('时间 / 事件','Time / event')} · {rows.length}</b>
            {!table && <div>{[0,25,50,75,100].map(p=><span key={p}>{(elapsed*p/100000).toFixed(1)}s</span>)}</div>}
            <span>{l('耗时或采样','Time or sample')}</span></div>
          {!table && [...lanes].slice(0,12).map(([key,items])=><div key={key} className="od-track od-lane">
            <b>{word(key)}</b><div>{items.map((e,i)=>{
              const measured = e.ms!==undefined || e.pending;
              const start = Math.max(0,e.at-turn.start-(e.kind==='model'?e.ms??0:0));
              return <button key={i} data-failed={e.ok===false} data-point={!measured}
                title={clock(e.at)+' · '+word(key)+(measured?' · '+duration(e.ms):'')}
                onClick={()=>pick(e)} aria-label={word(key)+' '+clock(e.at)}
                style={{left:percent(start,elapsed),width:measured?percent(e.pending?elapsed-start:e.ms??0,elapsed):6}}/>;
            })}</div><span>× {items.length}</span>
          </div>)}
          {!table && <div className="od-lane-legend">{l('圆点为采样，横条为实测时长。点击查看详情。','Dots mark samples. Bars show measured durations. Select for details.')}</div>}
          {rows.slice(0,limit).map((e,i)=><button key={i} className="od-track" data-kind={e.kind} data-failed={e.ok===false} aria-pressed={focus===e} onClick={()=>pick(e)}>
            <b><time>{clock(e.at)}</time>{word(e.name??e.kind)}{e.kind==='build'?' #'+e.version:''}</b>
            {!table && <div><i style={{left:percent(Math.max(0,e.at-turn.start-(e.kind==='model'?e.ms??0:0)),elapsed),width:percent(e.pending?elapsed-(e.at-turn.start):e.ms??0,elapsed)}}/></div>}
            <span>{e.pending?word('pending'):e.used!=null?number(e.used):e.ms!=null?duration(e.ms):e.usage?number(e.usage.output)+l(' 输出',' out'):e.ok===false?word('failed'):'·'}</span>
          </button>)}
        </div>
        {rows.length>limit && <button onClick={()=>more(limit+120)}>{l('显示更多','Show more')}</button>}
      </div>}
    </>}
  </>;
}
