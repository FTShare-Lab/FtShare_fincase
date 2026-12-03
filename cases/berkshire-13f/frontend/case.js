let events = [];

const byId = id => document.getElementById(id);
const el = (tag, content, cls) => {
  const node = document.createElement(tag);
  if (content != null) node.textContent = content;
  if (cls) node.className = cls;
  return node;
};
const label = (id, content) => { byId(id).textContent = content; };
const pct = (v, signed = false) => v == null ? '—' : (v < 0 ? '−' : signed && v > 0 ? '+' : '') + Math.abs(v).toFixed(1) + '%';
const format = n => n == null ? '—' : n.toLocaleString('zh-CN', {maximumFractionDigits: 2});
const buy = action => /增持|新建|新进|建仓/.test(action);
const tone = action => buy(action) ? 'increase' : /减持|清仓|退出/.test(action) ? 'decrease' : '';
const cached = new Map();
async function view(path) {
  if (cached.has(path)) return cached.get(path);
  const pending = fetch('/api/berkshire-13f/' + path, {credentials:'same-origin'}).then(async res => {
    if (!res.ok) throw new Error(res.status === 429 ? '查看较频繁，请稍后再试。' : '本期数据暂不可用，请稍后重试。');
    return res.json();
  });
  cached.set(path, pending);
  try { return await pending; } catch (e) { cached.delete(path); throw e; }
}
function button(text, fn, cls) {
  const b = el('button', text, cls);
  b.type = 'button';
  b.onclick = fn;
  return b;
}
function option(key, text = key) {
  const o = el('option', text);
  o.value = key;
  return o;
}
let calendar, index, summary, requestId = 0, playing = false, speed = 1, timer, hoverTimer, hoverKey;
const detailState = {
  positions: {visible:false, page:1, panel:'report-positions', pager:'hold-pager'},
  moves: {visible:false, page:1, panel:'report-changes', pager:'move-pager'}
};
const chart = byId('hm-return-chart'), matrix = byId('hm-matrix');
const selected = () => calendar.quarters[index];
const dateQuarter = day => day.slice(0,4) + 'Q' + Math.ceil(Number(day.slice(5,7))/3);
const reportOpen = () => !byId('report-positions').hidden;
const inside = (n, max) => Math.max(0, Math.min(n, max));
function setStatus(message) {
  const s = byId('case-status');
  s.hidden = !message;
  s.textContent = message || '';
  if (message) s.append(' ', button('重试', () => calendar ? selectQuarter(index) : location.reload()));
}
function stop() {
  playing = false;
  clearTimeout(timer);
  label('hm-play','▶ 播放');
  byId('hm-play').setAttribute('aria-pressed','false');
  document.querySelectorAll('.hm-image-row.reveal').forEach(n => n.classList.remove('reveal'));
  if (calendar) chart.src = calendar.curve;
}
function hoverOff() {
  clearTimeout(hoverTimer);
  hoverKey = null;
  byId('hm-hover').hidden = true;
}
function tooltip(text, x, y) {
  const box = byId('hm-hover');
  box.textContent = text; box.hidden = false;
  box.style.left = inside(x + 10, innerWidth - box.offsetWidth - 6) + 'px';
  box.style.top = inside(y + 10, innerHeight - box.offsetHeight - 6) + 'px';
}
function quarterAt(e, target) {
  const r = target.getBoundingClientRect();
  return inside(Math.floor((e.clientX-r.left) / r.width * calendar.quarters.length),calendar.quarters.length-1);
}
function go(i) { stop(); return selectQuarter(i); }
function createTimeline() {
  const qs = calendar.quarters;
  matrix.style.setProperty('--quarters',qs.length);
  byId('hm-slider').max = qs.length - 1;
  byId('quarter-select').replaceChildren(...[...qs].reverse().map(q => option(q)));
  byId('history-year').append(...[...new Set(qs.map(q=>q.slice(0,4)))].reverse().map(y=>option(y)));
  const lanes = [];
  events.forEach(([date,title,desc]) => {
    const q = dateQuarter(date), col = qs.indexOf(q);
    if (col < 0) return;
    const mark = button(title,()=>go(col),'hm-mark');
    let lane = lanes.findIndex(end=>end<=col);
    if (lane<0) lane=lanes.length;
    lanes[lane]=col+5;
    mark.style.gridColumn = (col+1) + ' / span ' + Math.min(5,qs.length-col);
    mark.style.gridRow = lane+1; mark.dataset.q = q; mark.title = date+' · '+desc;
    byId('hm-marks').append(mark);
  });
  qs.forEach((q,i)=>{
    if (!q.endsWith('Q1')) return;
    const y = el('span', q.slice(0,4));
    y.style.gridColumn = (i+1) + ' / span ' + Math.min(4,qs.length-i);
    byId('hm-axis').append(y);
  });
  calendar.axis.forEach((v,i)=>{
    const n=el('small',format(v)+'%'); n.style.top=[3,50,97][i]+'%'; byId('hm-return-axis').append(n);
  });
  const colors=['#edf0ed','#dcece0','#b7d8be','#86b897','#549474','#326d53','#174936'];
  ['未持有','<2%','2–5%','5–10%','10–20%','20–40%','≥40%'].forEach((t,i)=>{
    const item=el('span'),swatch=el('i');
    swatch.style.background=colors[i]; item.append(swatch,t); byId('hm-legend').append(item);
  });
  chart.onpointermove = e => {
    const i=quarterAt(e,chart), key=qs[i];
    if (hoverKey===key) return;
    hoverOff(); hoverKey=key;
    const x=e.clientX,y=e.clientY;
    if(playing && i>index){tooltip(key+' · 点选查看该季',x,y);return;}
    hoverTimer=setTimeout(async()=>{
      try { const point=await view('point/'+key); if(hoverKey===key) tooltip(point.date+'\n组合 '+pct(point.cumulative[0],true)+' · B 股 '+pct(point.cumulative[1],true),x,y); }
      catch { if(hoverKey===key) tooltip(key+' · 点选查看该季',x,y); }
    },220);
  };
  chart.onpointerleave=hoverOff; chart.onclick=e=>go(quarterAt(e,chart));
  label('subtitle',qs[0]+' – '+qs.at(-1));
}
function renderMap(s) {
  const qs=calendar.quarters;
  matrix.style.setProperty('--active-quarter',index);
  byId('hm-rows').replaceChildren(...s.leaders.map(([name,ticker,w],rank)=>{
    const row=el('div',null,'hm-row'), title=el('span',null,'hm-name'), raster=el('span',null,'hm-image-row'+(playing?' reveal':''));
    title.append(el('small',rank+1),el('b',name)); title.title=[name,ticker].filter(Boolean).join(' · ');
    raster.style.backgroundImage='url("'+s.heat+'")'; raster.style.backgroundPosition='0 '+(rank*100/14)+'%';
    raster.onpointermove=e=>{const i=quarterAt(e,raster);tooltip(qs[i]+' · '+name+'\n'+(i===index?'持仓比例 '+pct(w):'点选查看该季度'),e.clientX,e.clientY);};
    raster.onpointerleave=hoverOff; raster.onclick=e=>go(quarterAt(e,raster));
    row.append(title,raster,el('span',pct(w),'hm-weight')); return row;
  }));
  byId('hm-marks').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.q===s.label)));
  chart.src=playing?s.curveToDate:calendar.curve;
  label('hm-return-portfolio',pct(s.cumulative[0],true)); label('hm-return-brkb',pct(s.cumulative[1],true));
  label('hm-total',pct(s.top15)); label('hm-summary-quarter',s.label);
  byId('hm-trend').src=s.concentration;
  label('hm-lead','第一大持仓 · '+s.leaders[0][0]+' '+pct(s.leaders[0][2]));
  label('hm-story','前五大合计 '+pct(s.top5)+'，前十五大合计 '+pct(s.top15)+'。');
  byId('hm-events').replaceChildren(...events.filter(([d])=>dateQuarter(d)===s.label).map(([d,t,desc,source,url])=>{
    const div=el('div'),link=el('a',source+' ↗'); link.href=url;link.target='_blank';link.rel='noopener noreferrer';
    div.append(el('b',d+' · '+t),el('span',desc),link);return div;
  }));
}
function renderReport(s) {
  label('position-title',s.label+' 持仓'); label('rank-caption','申报日 '+s.filed);
  byId('quarter-head').replaceChildren(...[['申报市值',format(s.total)+' 亿美元'],['申报持仓',s.positions+' 项'],['组合季度收益',pct(s.returns[0],true)],['B 股季度收益',pct(s.returns[1],true)]].map(([k,v])=>{const d=el('div');d.append(el('small',k),el('strong',v));return d;}));
  label('holdings-sub',s.label+' · 按季末申报市值排序');label('holdings-foot','持股数与市值按展示精度取整。');
  label('move-quarter',s.label);label('move-detail-period',s.label+' · 与上季披露记录比较');
  label('move-caption',s.movesCount?'按估算变动金额排序 · 亿美元':'本季无已核验的变动记录');
  const max=s.largestMoves[0]?.[2]||1;
  byId('move-bars').replaceChildren(...s.largestMoves.map(([name,a,v])=>{
    const row=el('div',null,'move-plot-row'),track=el('span',null,'move-track'),bar=el('i',null,buy(a)?'buy':'sell');
    bar.style.width=Math.max(1,v/max*49)+'%';track.append(bar);row.append(el('span',name,'move-name'),el('span',a,tone(a)),track,el('b',format(v)));return row;
  }));
  label('thinking',s.movesCount?'本季有 '+s.movesCount+' 条已核验变动记录。金额按季末持股数变化估算。':'本季暂无已核验的变动明细。');
  label('overview-sub','按季度回看持仓结构、集中度与股价表现。');
  const first=s.leaders[0];
  byId('overview').replaceChildren(el('h3',s.label+' 持仓回顾'),el('p','该季伯克希尔申报 '+s.positions+' 项持仓，总市值约 '+format(s.total)+' 亿美元。'+first[0]+' 位居首位，占 '+pct(first[2])+'。'),
    el('p','前五大持仓合计占 '+pct(s.top5)+'，前十五大占 '+pct(s.top15)+'。'),
    el('p',s.returns[0]==null?'本季为收益比较的起点。':'本季度申报组合估算收益为 '+pct(s.returns[0],true)+'，同期伯克希尔 B 股为 '+pct(s.returns[1],true)+'。'));
  renderHistory();
}
function renderHistory(){
  const year=byId('history-year').value;
  byId('history-quarters').replaceChildren(...calendar.quarters.map((q,i)=>({q,i})).filter(({q})=>q.startsWith(year)).reverse().map(({q,i})=>{
    const b=button(q,()=>go(i));b.setAttribute('aria-pressed',String(i===index));return b;
  }));
}
function clearDetail(kind) {
  const state=detailState[kind];state.page=1;state.pending=null;
  if(kind==='positions') document.querySelector('#holdings tbody').replaceChildren(); else byId('moves').replaceChildren();
  byId(state.pager).textContent='';
}
function pager(kind,page,total) {
  const parent=byId(detailState[kind].pager), prev=button('上一页',()=>loadPage(kind,page-1)),next=button('下一页',()=>loadPage(kind,page+1));
  prev.disabled=page===1;next.disabled=page===total;
  parent.replaceChildren(prev,el('span',page+' / '+total),next);
}
async function loadPage(kind,page) {
  const state=detailState[kind];
  if (!summary || playing || !state.visible || (kind==='positions'&&!reportOpen())) return;
  const q=summary.label, key=kind+'/'+q+'/'+page;
  if(state.pending===key) return;
  state.pending=key;
  try {
    const data=await view(key);
    if(state.pending!==key||selected()!==q) return;
    if(kind==='positions'){
      const table=document.querySelector('#holdings tbody');
      table.replaceChildren(...data.rows.map(([name,sym,shares,value,w,a,ch,ret],i)=>{
        const row=el('tr'), change=el('td',[a,pct(ch,true)].filter(Boolean).join(' '),'num '+tone(a||''));
        row.append(el('td',(page-1)*8+i+1),el('td',[name,sym].filter(Boolean).join(' · ')),el('td',format(shares),'num'),el('td',format(value),'num'),el('td',pct(w),'num'),change,el('td',pct(ret,true),'num'));return row;
      }));
    } else {
      byId('moves').replaceChildren(...data.rows.map(([name,a,v])=>{
        const d=el('div',null,'move-entry'),h=el('div',null,'move-entry-title');h.append(el('span',a,tone(a)),el('b',name),el('span',format(v)+' 亿美元','amount'));d.append(h);return d;
      }));
    }
    state.page=page;
    if(data.rows.length)pager(kind,page,data.pages);
    else byId(state.pager).replaceChildren();
  } catch(e) {
    if(state.pending!==key)return;
    state.pending=null;
    byId(state.pager).replaceChildren(e.message,button('重试',()=>loadPage(kind,page)));
  }
}
function loadVisible() {for(const [k,state] of Object.entries(detailState)) void loadPage(k,state.page);}
async function selectQuarter(i) {
  const token=++requestId;
  index=inside(i,calendar.quarters.length-1);
  const q=selected();summary=null;hoverOff();
  for(const kind of Object.keys(detailState))clearDetail(kind);
  label('hm-quarter',q);byId('hm-slider').value=index;byId('quarter-select').value=q;
  for(const n of ['hm-prev','prev-quarter'])byId(n).disabled=index===0;
  for(const n of ['hm-next','next-quarter'])byId(n).disabled=index===calendar.quarters.length-1;
  try{
    const s=await view('quarter/'+q);
    if(token!==requestId)return;
    summary=s;setStatus('');document.querySelector('.holdings-columns').hidden=false;
    renderMap(s);renderReport(s);loadVisible();
    if(!playing) history.replaceState(null,'','#'+q);
    if(playing) {
      if(index>=calendar.quarters.length-1){stop();loadVisible();}else{timer=setTimeout(()=>selectQuarter(index+1),1800/speed);}
    }
  } catch(e) {
    if(token!==requestId)return;
    stop();document.querySelector('.holdings-columns').hidden=true;setStatus(e.message);
  }
}
function setTab(historyTab){
  byId('overview-card').hidden=!historyTab;byId('report-positions').hidden=historyTab;
  for(const [id,on] of [['tab-history',historyTab],['tab-positions',!historyTab]]){
    byId(id).setAttribute('aria-selected',String(on));byId(id).tabIndex=on?0:-1;
  }
  loadVisible();
}
for(const [id,h] of [['tab-history',true],['tab-positions',false]]){
  byId(id).onclick=()=>setTab(h);
  byId(id).onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();setTab(!h);byId(h?'tab-positions':'tab-history').focus();}};
}
document.querySelector('a[href="#tab-history"]').addEventListener('click',()=>setTab(true));
byId('history-year').onchange=renderHistory;
byId('hm-play').onclick=()=>{
  if(playing){stop();loadVisible();return;}
  playing=true;label('hm-play','Ⅱ 暂停');byId('hm-play').setAttribute('aria-pressed','true');
  selectQuarter(index>=calendar.quarters.length-1?0:index);
};
byId('hm-speed').onclick=()=>{speed=({1:2,2:0.5,0.5:1})[speed];label('hm-speed','倍速 '+speed+'×');};
for(const id of ['hm-prev','prev-quarter'])byId(id).onclick=()=>go(index-1);
for(const id of ['hm-next','next-quarter'])byId(id).onclick=()=>go(index+1);
byId('quarter-select').onchange=e=>go(calendar.quarters.indexOf(e.target.value));
let slideTimer;
byId('hm-slider').oninput=e=>{clearTimeout(slideTimer);const i=Number(e.target.value);slideTimer=setTimeout(()=>go(i),100);};
byId('hm-slider').onchange=e=>{clearTimeout(slideTimer);go(Number(e.target.value));};
window.addEventListener('hashchange',()=>{const i=calendar?.quarters.indexOf(location.hash.slice(1));if(i>=0&&i!==index)go(i);});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing){stop();loadVisible();}});
async function start(){
  try {
    calendar=await view('calendar');
    events=calendar.events ?? [];
    byId('hm-marks').parentElement.hidden=!events.length;
    createTimeline();
    const observer=new IntersectionObserver(entries=>{for(const entry of entries){
      const k=entry.target.id==='report-positions'?'positions':'moves';
      detailState[k].visible=entry.isIntersecting;
      if(entry.isIntersecting)void loadPage(k,detailState[k].page);
    }});
    Object.values(detailState).forEach(s=>observer.observe(byId(s.panel)));
    const ro=new ResizeObserver(([entry])=>{document.querySelector('.holdings-columns').style.setProperty('--left-intro-height',entry.contentRect.height+'px');});
    ro.observe(document.querySelector('.holdings-intro'));
    const target=calendar.quarters.indexOf(location.hash.slice(1));
    await selectQuarter(target<0?calendar.quarters.length-1:target);
  }catch(e){setStatus(e.message);}
}
start();
