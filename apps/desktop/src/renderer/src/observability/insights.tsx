import { Select } from '../select';
import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronRight, Film, Info } from 'lucide-react';
import type { Trace, TurnTrace } from '../../../shared/observability';
import { compressions, creation, ordered } from '../../../shared/trace-analysis';
import { clock, ContextPlot, date, duration, Empty, Metrics, number, timestamp, Section, useLabels, useWords } from './common';

export function ContextHistory({turn,events,to,marker,inspect}:{turn:TurnTrace;events:Trace[];to:number;marker?:number;inspect:(e:Trace)=>void}) {
  const l=useLabels(),word=useWords();
  const [whole,setWhole]=useState(true);
  const [history,save]=useState<TurnTrace[]>([]);
  const [failed,setFailed]=useState(false);
  const [highlight,highlightAt]=useState<number>();
  useEffect(()=>{
    if (!whole) return;
    let live=true;
    window.studio.diagnostics('session','history',0,turn.session).then(r=>{
      if (!live) return;
      save(r.turns.filter(t=>t.session===turn.session && t.id!==turn.id));
      setFailed(!!r.unavailable);
    }).catch(()=>{if(live)setFailed(true)});
    return ()=>{live=false};
  },[whole,turn.id,turn.session]);
  const all=[...history,turn].sort((a,b)=>b.start-a.start);
  const cuts=compressions(all).filter(c=>whole||c.turn.id===turn.id);
  const data=whole?all.flatMap(ordered).sort((a,b)=>a.at-b.at):events;
  const last=data.findLast(e=>['context','recovered','compacted','reset'].includes(e.kind));
  const peak=data.reduce((m,e)=>Math.max(m,e.used??0),0);
  const selected=highlight ?? (marker!=null && marker>=0 ? cuts.filter(c=>c.turn===turn)[marker]?.event.at : undefined);
  useEffect(()=>{
    if (selected!=null) document.getElementById('cut-'+selected)?.scrollIntoView?.({block:'nearest'});
  },[selected]);
  function locate(at:number) {
    highlightAt(at);

  }
  return <>
    <div className="od-switch">
      <button aria-pressed={whole} onClick={()=>setWhole(true)}>{l('完整会话','Session')}</button>
      <button aria-pressed={!whole} onClick={()=>setWhole(false)}>{l('当前任务','Task')}</button>
    </div>
    {failed && whole && <p role="alert">{l('会话读取失败，仅显示本次任务。','Session unavailable. Showing this task only.')}</p>}
    <Metrics items={[[l('最近输入','Latest input'),number(last?.used)],[l('剩余容量','Remaining'),last?.window&&last.used!=null?number(Math.max(0,last.window-last.used)):'—'],[l('峰值','Peak'),peak?number(peak):'—'],[l('压缩次数','Compactions'),cuts.length]]}/>
    <section className="od-card"><h3>{l('上下文变化','Context usage')} <small>{whole?all.length:1} {l('个任务','tasks')}</small></h3>
      <ContextPlot events={data} from={data[0]?.at??turn.start} to={Math.max(to,data.at(-1)?.at??0)} select={locate}/>
    </section>
    <h3>{l('压缩记录','Compaction history')}</h3>
    {!cuts.length && <Empty>{l('这段时间没有收到压缩完成事件。部分智能体不提供此事件。','No compaction completion reported. Some agents omit this event.')}</Empty>}
    {cuts.map(({turn:t,event:e,after,percent:rate,delta,reads,resumeMs})=>
      <Section key={t.id+e.at} id={'cut-'+e.at} expanded={selected===e.at||(!selected&&t===turn)} title={<>{date(e.at)} · {clock(e.at)}　{number(e.before)} → {number(after)}　{rate==null?'—':rate.toFixed(1)+'%'}</>}>
        <Metrics items={[[l('触发','Trigger'),e.reason?word(e.reason):'—'],[l('耗时','Duration'),duration(e.ms)],[l('释放量','Saved'),number(delta)],[l('阈值','Threshold'),number(e.threshold)]]}/>
        {t===turn && <button className="od-link" onClick={()=>inspect(e)}>{l('至下一工具','Next tool')} {duration(resumeMs)} · {l('后续读取','Later reads')} {reads} <ChevronRight size={14}/></button>}
      </Section>)}
    {!!cuts.length && <p className="od-note">{l('变化率根据压缩前和下一次常规请求的输入计算，可能包含新增内容。','Changes use the next ordinary input sample, which may include new content.')}</p>}
  </>;
}

export function Issues({events,all=[],inspect,summary=false,failed=false}:{events:Trace[];all?:Trace[];inspect:(e:Trace)=>void;summary?:boolean;failed?:boolean}) {
  const word=useWords(),l=useLabels();
  return <>
    {!summary && <Metrics items={[[l('失败事件','Failures'),events.filter(e=>e.ok===false||e.kind==='compact-failed').length],
      [l('自动重试','Retries'),events.filter(e=>e.kind==='retry').length],[l('会话恢复','Recoveries'),events.filter(e=>e.kind==='recovered').length]]}/>}
    {failed && <p className="od-bad">{l('本次任务未成功完成。','The task failed.')}</p>}
    {!events.length && !failed && <div className="od-clear"><CheckCircle2 size={21}/>{l('未记录到失败或恢复事件','No failures or recovery events recorded')}</div>}
    {events.slice(0,summary?3:undefined).map((e,i)=>{
      const bad=e.ok===false||e.kind==='compact-failed';
      const success=bad && e.name ? all.find(row=>row.at>e.at && row.name===e.name && row.ok===true) : undefined;
      return <button key={i} className="od-issue" onClick={()=>inspect(e)}>
        {bad?<AlertCircle size={16} className="od-bad"/>:<Info size={16}/>}
        <span><b>{word(e.name??e.kind)} {e.ok===false&&word('failed')}</b>
          <small>{clock(e.at)} {e.version!=null && ' · '+l('版本','Build')+' #'+e.version} {e.failure&&' · '+word(e.failure)} {e.ms!=null&&' · '+duration(e.ms)}</small>
          {!summary && success && <small className="od-good">{l('同一工具后续成功','Later success for this tool')} · {clock(success.at)}</small>}
          {!summary && bad && !success && <small>{l('本任务未记录同一操作后续成功','No later success recorded for this operation')}</small>}
        </span><ChevronRight size={15}/>
      </button>
    })}
  </>;
}

export function FilmReview({events,files,seconds,canSeek,inspect}:{events:Trace[];files?:number;seconds?:number;canSeek:boolean;inspect:(e:Trace)=>void}) {
  const l=useLabels();
  const stats=creation(events);
  const frames=events.filter(e=>e.name==='still'&&e.frame!=null);
  const [version,filter]=useState('');
  const [selected,pick]=useState<Trace>();
  const visible=frames.filter(e=>!version||String(e.version)===version);
  const total=seconds||Math.max(1,...frames.map(e=>e.frame!));
  const versions=[...new Set(frames.map(e=>e.version).filter(v=>v!=null))];
  const bins=Array.from({length:60},()=>[] as Trace[]);
  for(const frame of visible) bins[Math.max(0,Math.min(59,Math.floor(frame.frame!*60/total)))]!.push(frame);
  const peak=Math.max(1,...bins.map(b=>b.length));
  function jump(e:Trace) {
    pick(e);
    if(canSeek && (!seconds||e.frame!<=seconds)) void window.studio.seekDiagnosticFrame(e.frame!);
    else inspect(e);
  }
  return <>
    <Metrics items={[[l('变更文件','Files changed'),number(files)],[l('构建','Builds'),stats.builds],[l('构建失败','Failed builds'),stats.failed],[l('同版重复取帧','Repeat frames'),stats.repeats]]}/>
    <section className="od-card">
      <div className="od-pair"><h3><Film size={17}/>{l('画面检查分布','Frame inspections')} · {visible.length}</h3>
        <Select aria-label={l('构建版本','Build version')} value={String(version)} onValueChange={filter}
          options={[{value:'',label:l('全部版本','All builds')}, ...versions.map(v=>({value:String(v),label:'#'+v}))]} /></div>
      {!frames.length?<Empty>{l('未记录到带时间点的取帧操作','No timed frame inspections recorded')}</Empty>:<>
        <div className="od-hist">{bins.map((b,i)=><button key={i} disabled={!b.length} onClick={()=>jump(b[0]!)} title={timestamp(total*i/60)+' · ×'+b.length} style={{height:b.length?Math.max(10,b.length/peak*100)+'%':'3px'}}/>)}</div>
        <div className="od-pair">{[0,.25,.5,.75,1].map(v=><small key={v}>{timestamp(v*total).split('.')[0]}</small>)}</div>
        <p className="od-note">{canSeek?l('选择时间点，在编辑器中查看当前版本的画面。','Select a timestamp to seek the current film in the editor.'):l('选择时间点查看调用详情。','Select a timestamp to inspect the call.')}{!seconds && l(' 横轴截至最后一次取帧。',' Axis ends at the last inspection.')}</p>
        <div className="od-frames">{visible.map((e,i)=><button key={i} aria-pressed={selected===e} onClick={()=>jump(e)} title={clock(e.at)+' · '+duration(e.ms)}>{timestamp(e.frame!)} <small>{e.version!=null&&'#'+e.version}</small></button>)}</div>
      </>}
    </section>
    <h3>{l('构建记录','Build history')}</h3>
    {events.filter(e=>e.kind==='build').reverse().map((e,i)=><button key={i} className="od-pair od-build" onClick={()=>inspect(e)}><span>#{e.version}　{clock(e.at)}</span><span className={e.ok?'od-good':'od-bad'}>{e.ok?l('成功','Success'):l('失败','Failed')}</span></button>)}
  </>;
}
