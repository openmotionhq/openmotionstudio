import { Select } from '../select';
import { useEffect, useRef, useState } from 'react';
import {
  Activity, ArrowDownToLine, ArrowRight, ChartNoAxesCombined, ChevronDown, ChevronLeft, ChevronRight,
  CircleAlert, Ellipsis, Film, LayoutDashboard, Maximize2, Minimize2, RefreshCw, Search, Trash2, X,
} from 'lucide-react';
import type { Trace, TraceReport, TraceScope, TurnTrace } from '../../../shared/observability';
import { ordered, toolStats } from '../../../shared/trace-analysis';
import { ContextPlot, clock, date, duration, Empty, end, Metrics, number, percent, problem, timestamp, Section, useLabels, useWords } from './common';
import { ContextHistory, FilmReview, Issues } from './insights';
import { Execution, ToolBars, type Target } from './execution';
import { missingDiagnosticsHandler } from './availability';
import './panel.css';

type Page = 'overview'|'context'|'execution'|'film'|'issues';
type View = Awaited<ReturnType<typeof window.studio.diagnosticView>>;
const pages = ['overview','context','execution','film','issues'] as const;
const icons = [LayoutDashboard, ChartNoAxesCombined, Activity, Film, CircleAlert];
const scopes = ['project','session','day','week','all'] as const;

export function Diagnostics() {
  const l=useLabels(),word=useWords();
  const [view,setView]=useState<View>();
  const [scope,setScope]=useState<TraceScope>('project');
  const [page,navigate]=useState<Page>('overview');
  const [target,setTarget]=useState<Target>({tab:'timeline'});
  const [report,setReport]=useState<TraceReport>();
  const [offset,startAt]=useState(0);
  const previousOffsets=useRef<number[]>([]);
  const [choice,pick]=useState('');
  const [search,find]=useState('');
  const [popup,show]=useState<'tasks'|'menu'|'clear'>();
  const [compact,mini]=useState(false);
  const [fault,fail]=useState('');
  const [revision,bump]=useState(0);
  const [now,tick]=useState(Date.now);
  const [updated,stamp]=useState<number>();
  const body=useRef<HTMLElement>(null);
  const recent=report?.turns??[];
  const turn=recent.find(t=>t.id===choice)??recent[0];
  const events=turn?ordered(turn):[];
  const issues=events.filter(problem);
  const active=turn?.status==='active';
  const live=recent.some(t=>t.status==='active');
  const last=turn&&end(turn);
  const finish=active?now:last?.at??events.at(-1)?.at??now;
  const ms=turn?Math.max(1,finish-turn.start):1;
  const ctx=events.findLast(e=>['context','compacted','recovered','reset'].includes(e.kind));
  const model=last?.usage?.model ?? events.findLast(e=>e.usage?.model)?.usage?.model;
  const calls=last?.usage?.calls||events.filter(e=>e.kind==='model').length;
  const tools=events.filter(e=>e.kind==='tool');
  const top=toolStats(tools)[0];
  const ongoing=tools.findLast(e=>e.pending);
  const cuts=events.filter(e=>e.kind==='compacted');
  const own=!!turn&&turn.project===report?.projectKey;
  const labels={overview:l('概览','Overview'),context:l('上下文','Context'),execution:l('执行分析','Execution'),film:l('作品分析','Film'),issues:l('问题与恢复','Issues')};
  const ranges={project:l('当前作品','Project'),session:l('当前会话','Session'),day:l('全部作品 · 24 小时','All · 24 hours'),week:l('全部作品 · 7 天','All · 7 days'),all:l('全部作品','All projects')};
  const name=(t:TurnTrace)=>report?.labels?.[t.id] || (t.manual?word('manual'):t.events.find(e=>e.kind==='reset'||e.kind==='switched')?word(t.events.find(e=>e.kind==='reset'||e.kind==='switched')!.kind):l('创作任务','Task')+' · '+date(t.start)+' '+clock(t.start));
  const unavailable=l('未能读取诊断数据，请刷新重试。','Could not load diagnostics. Try refreshing.');
  function move(p:Page,t:Target={tab:'timeline'}) {
    show(undefined); navigate(p); setTarget(t);
    if(body.current) body.current.scrollTop=0;
  }
  const inspect=(e:Trace)=>move('execution',{tab:'timeline',at:e.at});
  const refresh=()=>bump(n=>n+1);
  useEffect(()=>{
    let alive=true;
    async function focus() {
      try {
        const v=await window.studio.diagnosticView();
        if(!alive)return;
        if (v.marker !== -1) {
          await window.studio.compactDiagnostics?.(false);
          if (!alive) return;
          mini(false);
        }
        setView(v);
        move(v.marker===-1?'overview':'context');
        setScope('project');
        const matched=v.marker>=0 ? await window.studio.diagnostics('project','marker',v.marker) : undefined;
        if(!alive)return;
        if(v.marker>=0) setView({...v,marker:matched?.offset===undefined?-2:matched.markerIndex??0});
        previousOffsets.current=[];startAt(matched?.offset??0);pick(matched?.target??'');refresh();
      } catch { if(alive)fail(unavailable); }
    }
    void focus();
    const stop=window.studio.onDiagnosticFocus?.(()=>void focus());
    const change=window.studio.onDiagnosticsAvailable?.(ready=>{
      if(!ready){setReport(undefined);pick('');startAt(0);}
      refresh();
    });
    return ()=>{alive=false;stop?.();change?.()};
  },[]);
  useEffect(()=>{
    let disposed=false;
    let timer:ReturnType<typeof setTimeout>;
    async function read() {
      if(document.hidden) return;
      try {
        const r=await window.studio.diagnostics(scope,'read',offset);
        if(disposed)return;
        if(r.unavailable) throw Error();
        setReport(r);stamp(Date.now());tick(Date.now());fail('');
        if(r.turns.some(t=>t.status==='active')) timer=setTimeout(read,1000);
      }catch(error){
        if(!disposed)fail(missingDiagnosticsHandler(error)?l('请在任务结束后重启 OMS。','Restart OMS after this task.'):unavailable);
      }
    }
    const visibility=()=>{clearTimeout(timer);if(!document.hidden)refresh()};
    document.addEventListener('visibilitychange',visibility);
    void read();
    return ()=>{disposed=true;clearTimeout(timer);document.removeEventListener('visibilitychange',visibility)};
  },[scope,offset,revision]);
  useEffect(()=>{
    if(!active)return;
    const timer=setInterval(()=>tick(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[active]);
  useEffect(()=>{
    function key(e:KeyboardEvent){if(e.key==='Escape')show(undefined)}
    document.addEventListener('keydown',key);
    return ()=>document.removeEventListener('keydown',key);
  },[]);
  async function action(mode:'export'|'clear') {
    show(undefined);
    try {
      const r=await window.studio.diagnostics(scope,mode,offset);
      if(r.unavailable)throw Error();
      if(mode==='clear'){pick('');startAt(0);refresh()}
    }catch{fail(unavailable)}
  }
  function choose(t:TurnTrace){pick(t.id);show(undefined);find('');setTarget({tab:'timeline'});if(body.current)body.current.scrollTop=0}
  const switchSize=async()=>{await window.studio.compactDiagnostics(!compact);mini(!compact)};
  const metrics:[string,string][]=[
    [l('执行耗时','Elapsed'),duration(ms)],[l('模型调用','Model calls'),number(calls||undefined)],
    [l('工具调用','Tool calls'),number(tools.length)],[l('上下文占用','Context'),percent(ctx?.used,ctx?.window)],
  ];
  const activity=ongoing?word(ongoing.name??'tool')+(ongoing.frame!=null?' · '+timestamp(ongoing.frame):''):l('等待下一条事件','Waiting for next event');
  const history=recent.filter(t=>[name(t),t.agent,end(t)?.usage?.model,clock(t.start)].join(' ').toLowerCase().includes(search.toLowerCase()));
  const pager=<div className="od-pager">
    <button aria-label={l('上一页','Previous')} disabled={offset===0} onClick={()=>{startAt(previousOffsets.current.pop()??Math.max(0,offset-40));pick('')}}><ChevronLeft size={15}/></button>
    <small>{recent.length?offset+1:0}–{offset+recent.length} / {report?.total??recent.length}</small>
    <button aria-label={l('下一页','Next')} disabled={!report?.more} onClick={()=>{previousOffsets.current.push(offset);startAt(offset+recent.length);pick('')}}><ChevronRight size={15}/></button>
  </div>;
  return <main className={'od'+(compact?' is-mini':'')} onClick={()=>show(undefined)}>
    <header className="od-head">
      <Activity size={20}/><strong>{l('智能体诊断','Agent diagnostics')}</strong>
      <span className="od-project" title={view?.title}>{view?.title}</span>
      {!compact&&<Select aria-label={l('统计范围','Scope')} value={String(scope)} onValueChange={v=>{setScope(v as TraceScope);previousOffsets.current=[];pick('');startAt(0);setReport(undefined);move('overview')}}
          options={scopes.map(k=>({value:k,label:ranges[k]}))} />}
      <button className="od-icon" aria-label={l('刷新','Refresh')} title={l('刷新','Refresh')} onClick={refresh}><RefreshCw size={15}/></button>
      <button className="od-icon" aria-label={l('紧凑监控','Compact monitor')} title={compact?l('展开','Expand'):l('紧凑置顶','Compact, always on top')} onClick={()=>void switchSize()}>{compact?<Maximize2 size={16}/>:<Minimize2 size={16}/>}</button>
      {!compact&&<div className="od-anchor" onClick={e=>e.stopPropagation()}>
        <button className="od-icon" aria-label={l('更多','More')} onClick={()=>show(popup==='menu'?undefined:'menu')}><Ellipsis size={18}/></button>
        {popup==='menu'&&<div className="od-pop od-actions">
          <button disabled={!turn} onClick={()=>void action('export')}><ArrowDownToLine size={15}/>{l('导出本页与汇总','Export page and totals')}</button>
          {scope==='project'&&<button disabled={live||!turn} className="od-bad" onClick={()=>show('clear')}><Trash2 size={15}/>{l('清除当前作品诊断','Clear project diagnostics')}</button>}
        </div>}
        {popup==='clear'&&<div className="od-pop od-actions"><p>{l('永久清除本作品的所有诊断记录？','Permanently clear all diagnostics for this project?')}</p>
          <button className="od-bad" onClick={()=>void action('clear')}>{l('确认清除','Confirm clear')}</button><button onClick={()=>show(undefined)}>{l('取消','Cancel')}</button></div>}
      </div>}
    </header>
    {!compact&&<nav>{pages.map((p,i)=>{const Icon=icons[i]!;return <button key={p} aria-pressed={page===p} onClick={()=>move(p)}><Icon size={17}/>{labels[p]}{p==='issues'&&issues.length>0&&<em>{issues.length}</em>}</button>})}
      <div className="od-local"><span className={live?'od-live':''}>● {live?l('实时更新','Live'):l('本地记录','Local data')}</span><small>{updated&&clock(updated)}</small></div>
    </nav>}
    <article ref={body}>
      {fault&&<p role="alert" className="od-bad">{fault}</p>}
      {!turn&&!fault&&<Empty>{report?l('此范围暂无诊断记录','No tasks in this scope'):'…'}</Empty>}
      {turn && report && <>
        <div className="od-task od-anchor" onClick={e=>e.stopPropagation()}>
          <div className="od-pair"><button className="od-title" aria-expanded={popup==='tasks'} onClick={()=>{find('');show(popup==='tasks'?undefined:'tasks')}}><b>{name(turn)}</b><ChevronDown size={17}/></button>
            <span className={'od-state '+turn.status}>● {word(turn.status)}</span></div>
          <div className="od-sub">{turn.agent}　{model}　·　{date(turn.start)} {clock(turn.start)}{!own&&' · '+turn.project?.slice(0,8)}</div>
          {popup==='tasks'&&<div className="od-pop od-tasklist">
            <div className="od-controls"><label><Search size={15}/><input autoFocus placeholder={l('按本页任务、模型、时间查找','Search this page')} value={search} onChange={e=>find(e.target.value)}/></label><button onClick={()=>show(undefined)}><X size={16}/></button></div>
            <div>{history.map(t=><button className="od-choice" key={t.id} aria-pressed={t===turn} onClick={()=>choose(t)}>
              <span><b>{name(t)}</b><small>{date(t.start)} {clock(t.start)} · {t.agent} {end(t)?.usage?.model}</small></span><small>{word(t.status)}</small></button>)}</div>
            {(offset>0||report.more)&&pager}
          </div>}
        </div>
        {active&&<div className="od-current"><Activity size={15}/>{activity}<small>{l('最近活动','Last event')} {clock(events.at(-1)?.at??turn.start)}</small></div>}
        {!!report.dropped&&<p className="od-bad">{l('部分事件已丢弃','Dropped events')} · {report.dropped}</p>}
        {(compact||page==='overview')&&<>
          <Metrics items={metrics}/>
          {compact?<div className="od-mini"><b>{l('上下文','Context')} · {number(ctx?.used)} / {number(ctx?.window)}</b>
            <div><i style={{width:percent(ctx?.used,ctx?.window)}}/></div><small>{l('压缩','Compactions')} {cuts.length}　·　{l('问题与恢复','Issues')} {issues.length}</small></div>:<>
            <section className="od-card"><div className="od-pair"><h3>{l('上下文变化','Context usage')}</h3>
              <button className="od-link" onClick={()=>move('context')}>{l('压缩','Compactions')} · {cuts.length} <ArrowRight size={14}/></button></div>
              <ContextPlot events={events} from={turn.start} to={finish} select={()=>move('context')}/>
            </section>
            <div className="od-columns">
              <section className="od-card"><div className="od-pair"><h3>{l('工具耗时','Tool durations')}</h3><button className="od-link" onClick={()=>move('execution',{tab:'tools'})}>{l('明细','Details')} <ArrowRight size={14}/></button></div>
                <ToolBars events={events} choose={name=>move('execution',{tab:'timeline',name})}/>
                {top&&<small>{l('按工具累计，并行耗时会重叠','Totals include overlapping calls')}</small>}
              </section>
              <section className="od-card"><div className="od-pair"><h3>{l('需要关注','Attention')} · {issues.length}</h3><button className="od-link" onClick={()=>move('issues')}>{l('查看','Inspect')} <ArrowRight size={14}/></button></div>
                <Issues events={issues} inspect={inspect} failed={turn.status==='failed'} summary/>
              </section>
            </div>
            {report.totals&&<Section title={<>{ranges[scope]} · {l('已结束任务','Finished tasks')} {report.totals.tasks}</>}>
              <Metrics items={[[l('总耗时','Elapsed'),duration(report.totals.elapsed)],[l('失败任务','Failed'),report.totals.failures],[l('工具调用','Tools'),report.totals.tools],[l('压缩完成','Compactions'),report.totals.cuts]]}/>
              {report.daily?.map(d=><div className="od-pair" key={d.date}>{d.date}<span>× {d.tasks} · {duration(d.elapsed)}</span></div>)}
            </Section>}
          </>}
        </>}
        {!compact&&page==='context'&&<ContextHistory key={turn.id} turn={turn} events={events} to={finish} marker={view?.marker} inspect={inspect}/>}
        {!compact&&page==='execution'&&<Execution key={turn.id} turn={turn} events={events} report={report} elapsed={ms} target={target} go={setTarget}/>}
        {!compact&&page==='film'&&<FilmReview key={turn.id} events={events} files={last?.files} seconds={own?view?.seconds:undefined} canSeek={own} inspect={inspect}/>}
        {!compact&&page==='issues'&&<Issues events={issues} all={events} inspect={inspect} failed={turn.status==='failed'}/>}
        {!compact&&<footer>{l('仅显示已观测数据。— 表示未上报或采样不足。','Observed data only. — means unavailable or insufficient samples.')}</footer>}
      </>}
    </article>
  </main>;
}
