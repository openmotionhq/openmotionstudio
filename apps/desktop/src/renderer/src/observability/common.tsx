import { ChevronRight } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { usePreferences } from '../preferences';
import type { Trace, TurnTrace } from '../../../shared/observability';

export function Section({id, title, expanded=false, children}: {
  id?:string; title:ReactNode; expanded?:boolean; children:ReactNode
}) {
  const [open,setOpen] = useState(expanded);
  useEffect(()=>setOpen(expanded),[expanded]);
  return <section id={id} className="od-card">
    <button type="button" className="od-disclosure" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <ChevronRight size={15} aria-hidden/>{title}
    </button>
    {open && children}
  </section>;
}

export function useLabels() {
  const { chinese } = usePreferences();
  return (zh:string, en:string) => chinese ? zh : en;
}

export const number = (n?: number | null) => n == null ? '—' : n.toLocaleString('en-US');
export const clock = (at:number) => new Date(at).toLocaleTimeString('en-GB', { hour12:false });
export const date = (at:number) => new Date(at).toLocaleDateString(undefined, { month:'short', day:'numeric' });
export function duration(ms?:number) {
  if (ms === undefined) return '—';
  const s = Math.max(0,ms)/1000;
  if (s < 1) return Math.round(s*1000)+' ms';
  if (s < 60) return s.toFixed(1)+' s';
  return Math.floor(s/60)+'m '+String(Math.floor(s%60)).padStart(2,'0')+'s';
}
export const timestamp = (s:number) => {
  const cs = Math.round(s*100);
  return String(Math.floor(cs/6000)).padStart(2,'0')+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0');
};
export const percent = (n?:number, total?:number) => n != null && total ? (n/total*100).toFixed(1)+'%' : '—';
export const end = (t:TurnTrace) => t.events.findLast(e=>e.kind==='end');
export const problem = (e:Trace) => e.ok === false || ['retry','compact-failed','recovered','truncated','reset','switched'].includes(e.kind);
export const issueCount = (turn:TurnTrace) => turn.events.filter(problem).length;
export function useWords() {
  const l = useLabels();
  const words: Record<string,string> = {
    still:'检查画面', voice_lines:'生成配音', check:'检查影片', verify_film:'验证影片', read_file:'读取文件', edit_file:'编辑文件',
    write_file:'写入文件', shell:'执行命令', list_voices:'查询音色', suggest_next:'生成建议', search:'搜索', verify:'验证',
    active:'进行中', done:'已完成', failed:'失败', stopped:'已停止', interrupted:'已中断', pending:'执行中',
    model:'模型用量', context:'上下文', tool:'工具', build:'构建', retry:'重试', reset:'重置会话', switched:'切换智能体',
    recovered:'恢复会话', truncated:'上下文截断', handoff:'恢复创作资料', 'compact-start':'开始压缩', 'compact-failed':'压缩失败',
    compacted:'压缩完成', turn:'任务开始', end:'任务结束', manual:'手动压缩', auto:'自动压缩', limit:'达到上下文阈值',
    timeout:'超时', permission:'权限不足', missing:'资源不存在', cancelled:'已取消', invalid:'输入无效', other:'未分类',
  };
  return (s:string) => l(words[s] ?? s, s.replaceAll('_',' '));
}

export function Metrics({items}:{items:[string,ReactNode, string?][]}) {
  return <dl className="od-metrics" style={{'--count':items.length} as React.CSSProperties}>
    {items.map(([label,value,hint])=><div key={label}><dt>{label}</dt><dd title={hint}>{value}</dd></div>)}
  </dl>;
}

export function Empty({children}:{children:ReactNode}) {
  return <div className="od-empty">{children}</div>;
}

export function ContextPlot({events,from,to,select}:{events:Trace[];from:number;to:number;select?:(at:number)=>void}) {
  const l = useLabels();
  const [hover,setHover] = useState<number>();
  const samples = events.filter(e=>e.kind==='context' && e.used !== undefined);
  if (!samples.length) return <Empty>{l('尚未收到上下文采样。','No context samples reported yet.')}</Empty>;
  const last = samples.at(-1)!;
  const cap = samples.reduce((m,e)=>Math.max(m,e.window ?? 0,e.used!),1);
  const ratio = !!last.window && samples.every(e=>e.window===last.window);
  const x = (at:number)=>Math.min(100,Math.max(0,(at-from)/Math.max(1,to-from)*100));
  const y = (e:Trace)=>100-100*e.used!/cap;
  const threshold = events.findLast(e=>e.threshold)?.threshold;
  const path = samples.map((e,i)=>(i?'L':'M')+x(e.at)*10+','+y(e)*1.5).join(' ');
  const hit = hover == null ? undefined : samples.reduce((best,s)=>Math.abs(x(s.at)-hover)<Math.abs(x(best.at)-hover)?s:best);
  const cuts = events.filter(e=>e.kind==='compacted');
  const boundaries = events.filter(e=>e.kind==='turn' && e.at>from);
  return <div className="od-curve">
    <div className="od-plot" onMouseMove={e=>{const r=e.currentTarget.getBoundingClientRect();setHover((e.clientX-r.left)/r.width*100)}} onMouseLeave={()=>setHover(undefined)}>
      {[0,25,50,75,100].map(v=><div key={v} className="od-grid" style={{top:v+'%'}}><span>{ratio ? 100-v+'%' : number(Math.round(cap*(1-v/100)))}</span></div>)}
      {boundaries.map((e,i)=><i key={i} className="od-boundary" style={{left:x(e.at)+'%'}}/>)}
      {threshold && <div className="od-limit" style={{top:100-threshold/cap*100+'%'}}>{l('压缩阈值','Threshold')} {percent(threshold,cap)}</div>}
      <svg viewBox="0 0 1000 150" preserveAspectRatio="none" role="img" aria-label={l('上下文变化','Context history')}>
        <defs><linearGradient id="od-fade" x2="0" y2="1"><stop stopColor="var(--cobalt)" stopOpacity=".17"/><stop offset="1" stopColor="var(--cobalt)" stopOpacity=".015"/></linearGradient></defs>
        <path d={path+' L'+x(last.at)*10+',150 L'+x(samples[0]!.at)*10+',150 Z'} fill="url(#od-fade)"/>
        <path d={path} fill="none" stroke="var(--cobalt)" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
      </svg>
      {cuts.map((e,i)=><button className="od-cut" title={clock(e.at)} onClick={()=>select?.(e.at)} key={i} style={{left:x(e.at)+'%'}}>◆</button>)}
      <i className="od-dot" style={{left:x(last.at)+'%',top:y(last)+'%'}}/>
      {[0,25,50,75,100].map(v=><span className="od-tick" key={v} style={{left:v+'%'}}>{clock(from+(to-from)*v/100)}</span>)}
      {hit && <div className="od-hover" style={{left:x(hit.at)+'%'}}><strong style={{right:x(hit.at)>55?7:undefined,left:x(hit.at)>55?undefined:7}}>{clock(hit.at)}<br/>{number(hit.used)} · {percent(hit.used,hit.window)}</strong></div>}
    </div>
    <div className="od-legend"><span>● {l('上下文','Context')} · {number(last.used)} / {number(last.window)}</span>
      {!!boundaries.length && <span>┊ {l('任务边界','Tasks')}</span>}{!!cuts.length && <span>◆ {l('压缩','Compaction')} × {cuts.length}</span>}</div>
  </div>;
}
