(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const events = [
    ['08:55','Baseline','The scheduler places an eight-GPU replica on compute trays C07 and C08. A test request succeeds.',0,0,'Platform operations'],
    ['08:58','Alert','A redundant power-supply alarm opens OPS-301. Both trays still serve requests. The operator records zero customer impact.',0,0,'Hardware operations'],
    ['09:00','Impact','C07 drops out of the scheduler. Four allocated GPUs become unavailable. The eight-GPU inference replica stops answering test requests.',4,0,'Incident commander'],
    ['09:10','Isolation','C08 and its four GPUs remain healthy. Review of link counters and peer tests finds no evidence of a fabric outage in this scenario.',4,40,'Network engineering'],
    ['09:20','Mitigation','Traffic moves to a spare replica. Test requests succeed again. The customer’s four reserved GPUs on C07 are still unavailable.',4,80,'Inference operations'],
    ['09:45','Recovery','C07 rejoins. Device checks, a cross-tray communication test and an inference probe pass. Reserved capacity is restored.',0,180,'Platform operations'],
    ['June 30','Month close','The synthetic month has no other eligible incidents. FinOps measures 180 lost GPU-minutes and applies the fictional monthly hardware credit tier.',0,180,'FinOps analyst'],
    ['June 30','Reconciled','The reviewer compares the estimate with the demo ledger. The issued credit matches the estimate. The linked review is complete.',0,180,'Finance reviewer']
  ];
  const issues = {
    'OPS-301': ['Investigate redundant power alarm','Hardware task','C07 power supply','Normal',1,2],
    'OPS-302': ['Restore four reserved GPUs on C07','Incident','C07 · inference replica A','High',2,5],
    'FIN-303': ['Reconcile June GPU service credit','Finance review','8-GPU allocation · June','Normal',6,7]
  };
  const fee=40000, eligible=8*30*24*60;
  const availability=100*(1-events[5][4]/eligible);
  const rate=availability<99.5?0.06:availability<99.95?0.02:0;
  const amount=fee*rate;
  const fmt=n=>n.toLocaleString('en-US');
  const phases=['Queued','In progress','Done'];
  const paths={up:['b300','nvlink','nvswitch','nvlink','b300'],out:['b300','nic','leaf','spine','leaf','nic','b300']};
  const pathNames={up:['Source GPU','NVLink','NVSwitch','NVLink','Peer GPU'],out:['Source GPU','ConnectX-8','Source leaf','Spine','Remote leaf','Remote NIC','Remote GPU']};
  paths.ib=['b300','hca','quantum','quantum','quantum','hca','b300'];
  pathNames.ib=['Source GPU','Local HCA','IB leaf A','IB spine','IB leaf B','Remote HCA','Peer GPU'];
  paths.grace=['compute','grace','c2c','hbm','smgpu','tensor','nvlink','decode'];
  pathNames.grace=['4-GPU tray','Grace CPU','NVLink-C2C','GPU memory','GPU threads','Tensor Cores','GPU exchange','Output token'];
  const computeStory=[
    'Two Superchips supply two Grace CPUs and four independent GPUs. This example follows a model spread across the four GPUs.',
    'A serving process on Grace prepares the request, chooses a batch and launches GPU kernels. Each Grace CPU has 72 Arm CPU cores.',
    'Grace and its paired GPUs can access coherent memory over NVLink-C2C. Initial inputs may cross this link. Resident model weights can stay on the GPUs.',
    'The GPU reads resident weights and activations from its own high-bandwidth memory. Each B300 GPU has 288 GB of HBM3E.',
    'A kernel runs many groups of threads on streaming multiprocessors. CUDA cores handle general arithmetic, including elementwise work.',
    'Tensor Cores accelerate matrix multiply-accumulate operations in a model layer. GPU threads issue these instructions as part of the kernel.',
    'When the model is split, GPUs exchange intermediate results through the in-rack NVLink fabric. This can happen repeatedly across layers.',
    'The serving stack selects and streams an output token. Decoding repeats until the response ends.'
  ];
  const branchGroups=[
    ['Compute and memory','Superchips, processors and execution units','#84e7c9',['compute','super','grace','hostmem','c2c','b300','hbm','smgpu','cuda','tensor','nvfp4']],
    ['NVLink inside the rack','GPU links, switching and copper paths','#c4a6ff',['fabric','nvlink','nvswitch','backplane']],
    ['Networking between racks','InfiniBand, host adapters and Ethernet','#8ac6ff',['network','ib','hca','quantum','subnet','rdma','optic','nic','leaf','spine','peer','plane']],
    ['Rack infrastructure','Power, cooling, storage and management','#f1bf8b',['facility','storage','dpu','manage']],
    ['Inference and operations','Prompts, tokens, collectives and telemetry','#f0acd5',['serving','prefill','decode','nccl','monitor']]
  ];
  let step=0, elapsed=0, ticker=null, selected='C07', ticket='OPS-301', part='rack', route='grace', hop=0, routeTimer=null;
  const seconds=5000;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const stageStatus=(key)=>step<issues[key][4]?0:step<issues[key][5]?1:2;
  function displayPosition() {
    const current=events[step];
    const next=events[step+1];
    let loss=current[4], clock=current[0];
    if(current[3] && next && elapsed) {
      const minutes=(next[4]-loss)/current[3];
      const passed=Math.floor(minutes*Math.min(1,elapsed/seconds));
      const [h,m]=clock.split(':').map(Number);
      const total=h*60+m+passed;
      clock=String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0');
      loss+=passed*current[3];
    }
    el('clock').textContent=clock;
    el('lost').textContent=fmt(loss);
  }
  function showTray() {
    const sw=selected.startsWith('S');
    const down=selected==='C07'&&events[step][3]>0;
    const allocated=['C07','C08'].includes(selected);
    el('tray').innerHTML='<h3>'+selected+' · '+(sw?'NVLink switch tray':'Compute tray')+'</h3><p>'+(sw?'Two NVSwitch chips route in-rack GPU traffic. This tray has no customer GPU allocation.':(allocated?'Four GPUs in the demo allocation. ':'Four GPUs outside the demo customer allocation. ')+(down?'The scheduler reports the tray unavailable.':'The tray is healthy at this point in the replay.'))+'</p><button id="inspectTray">Explore this component ↓</button>';
    if (!sw) {
      const link=document.createElement('a');
      link.className='simLink';link.href='#node-impact';link.textContent='Simulate this node going offline ↓';
      link.onclick=()=>el('node-impact').dispatchEvent(new CustomEvent('select-demo-node',{detail:selected}));
      el('tray').append(link);
    }
    el('inspectTray').onclick=()=>{selectMapPart(sw?'nvswitch':'compute',true);el('architecture').scrollIntoView();};
  }
  function drawRack() {
    const rack=el('rack');
    rack.replaceChildren();
    for(let r=0;r<9;r++){
      const row=document.createElement('div');row.className='rackrow';
      for(const [type,n] of [['C',2*r+1],['S',r+1],['C',2*r+2]]){
        const id=type+String(n).padStart(2,'0');
        const b=document.createElement('button'),sw=type==='S',down=id==='C07'&&events[step][3]>0;
        b.className=[sw?'switch':'',id===selected?'selected':'',['C07','C08'].includes(id)?'allocated':'',down?'down':''].join(' ');
        b.setAttribute('aria-label',id+' '+(sw?'switch':'compute')+' tray, '+(down?'affected':'healthy'));
        b.setAttribute('aria-pressed',id===selected);
        b.innerHTML='<span>'+id+(down?' ◆':'')+'</span><span class="lamps" aria-hidden="true">'+'<i></i>'.repeat(sw?2:4)+'</span>';
        b.onclick=()=>{selected=id;drawRack();showTray();rack.querySelector('[aria-pressed="true"]').focus();};
        row.append(b);
      }
      rack.append(row);
    }
  }
  function drawBoard(){
    el('board').replaceChildren();
    phases.forEach((name,i)=>{
      const lane=document.createElement('div');lane.className='lane';lane.innerHTML='<strong>'+name+'</strong>';
      for(const key of Object.keys(issues).filter(key=>stageStatus(key)===i)){
        const b=document.createElement('button');b.className='ticketKey';b.textContent=key;b.setAttribute('aria-pressed',key===ticket);
        b.onclick=()=>{ticket=key;drawBoard();el('board').querySelector('[aria-pressed="true"]').focus();};lane.append(b);
      }
      el('board').append(lane);
    });
    const [title,type,component,priority,opened,closed]=issues[ticket];
    const relevant=ticket==='OPS-302'?[2,3,4,5]:[opened,closed];
    const history=relevant.filter(i=>i<=step).map(i=>events[i][0]+' · '+events[i][1]).join(' → ');
    el('ticket').innerHTML='<p class="label">'+ticket+' / '+phases[stageStatus(ticket)]+'</p><h3>'+title+'</h3><small>'+type+' · '+priority+' priority · '+component+'</small><p>'+(history||'Queued in this scripted replay. Evidence appears when the event occurs.')+'</p>';
  }
  function stop(){
    clearInterval(ticker);ticker=null;document.body.classList.remove('playing');el('play').textContent=step===events.length-1?'↻ Replay':'▶ Play replay';
  }
  function drawStep(){
    const e=events[step];displayPosition();el('offline').textContent=e[3]+' / 8';el('credit').textContent=step>=6?'$'+fmt(amount):'Pending';
    el('math').textContent=step<5?'One GPU-minute is one reserved GPU unavailable for one minute. The counter follows only the eight-GPU allocation.':step===5?'Four unavailable GPUs × 45 minutes = 180 GPU-minutes. Test requests recovered after 20 minutes. The billing month remains open.':'June capacity = 8 GPUs × 30 days × 1,440 minutes = '+fmt(eligible)+' GPU-minutes. Availability = '+availability.toFixed(6)+'%. Fictional tiers: at least 99.95% → 0%; from 99.50% to below 99.95% → 2%; below 99.50% → 6%. Applied credit = 2% × $40,000 = $800. '+(step===7?'Issued $800 · Difference $0.':'Awaiting ledger reconciliation.');
    el('back').disabled=step===0;el('next').disabled=step===events.length-1;
    Array.from(el('track').children).forEach((b,i)=>{b.classList.toggle('active',i===step);b.setAttribute('aria-current',i===step?'step':'false');});
    el('timeline').innerHTML=events.slice(0,step+1).map(([time,label,body,,,owner])=>'<li><b>'+time+' · '+label+'</b> · '+owner+'<br>'+body+'</li>').reverse().join('');
    el('announce').textContent=e[1]+'. '+e[2];
    drawRack();showTray();drawBoard();
  }
  function go(n,manual=true){
    if(manual)stop();step=n;elapsed=0;ticket=step<2?'OPS-301':step<6?'OPS-302':'FIN-303';
    if(step===events.length-1||!ticker)stop();
    drawStep();
  }
  events.forEach((e,i)=>{const b=document.createElement('button');b.textContent=String(i+1);b.title=e[1];b.setAttribute('aria-label','Event '+(i+1)+': '+e[1]);b.onclick=()=>go(i);el('track').append(b);});
  el('play').onclick=()=>{
    if(ticker){stop();return;}
    if(step===events.length-1)go(0);
    document.body.classList.add('playing');el('play').textContent='Ⅱ Pause';
    let last=performance.now();
    ticker=setInterval(()=>{const now=performance.now();elapsed+=now-last;last=now;if(elapsed>=seconds)go(Math.min(step+1,events.length-1),false);else displayPosition();},160);
  };
  el('back').onclick=()=>go(step-1);el('next').onclick=()=>go(step+1);el('reset').onclick=()=>{selected='C07';go(0);};
  function mapButton(key){
    const button=document.createElement('button');
    button.type='button';button.dataset.part=key;button.textContent=architecture[key][0];
    button.onclick=()=>{selectMapPart(key,true);if(window.matchMedia('(max-width:880px)').matches)el('component').scrollIntoView({block:'start'});};
    return button;
  }
  function buildMap(){
    const root=document.createElement('div');root.className='mapRoot';root.append(mapButton('system'),mapButton('rack'));
    const branches=document.createElement('div');branches.className='mapBranches';
    branchGroups.forEach(([title,sub,color,keys],i)=>{
      const group=document.createElement('details');group.className='mapBranch';group.open=i===0;
      group.style.setProperty('--branch',color);
      const heading=document.createElement('summary');heading.innerHTML='<strong>'+title+'</strong><small>'+sub+'</small>';
      const nodes=document.createElement('div');nodes.className='mapNodes';nodes.append(...keys.map(mapButton));
      heading.addEventListener('click',()=>{if(!group.open){selectMapPart(keys[0]);}});
      group.append(heading,nodes);branches.append(group);
    });
    el('tree').append(root,branches);
  }
  function inspect(key,reveal=false,pinIndex){
    part=key;
    const [name,desc,role,evidence,source]=architecture[key];
    for(const b of el('tree').querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.part===key);
    const button=el('tree').querySelector('[data-part="'+key+'"]');
    if(reveal){for(let p=button.parentElement;p&&p!==el('tree');p=p.parentElement){if(p.tagName==='DETAILS')p.open=true;}}
    const color=getComputedStyle(button).getPropertyValue('--branch').trim() || '#97e9d9';
    el('component').parentElement.style.setProperty('--selected-color',color);
    const [label,url]=hardwareSources[source];
    el('component').innerHTML='<p class="label">Selected component</p><h3>'+name+'</h3><figure id="partFigure" aria-label="Annotated component schematic"></figure><p>'+desc+'</p><p><b>Workload role.</b> '+role+'</p><p><b>Incident evidence.</b> '+evidence+'</p><a href="'+url+'">'+label+' ↗</a>';
    if (['rack','compute','super','b300'].includes(key)) {
      const link=document.createElement('a');link.href='#node-impact';link.textContent='Simulate one node offline →';link.className='simLink';
      el('component').append(link);
    }
    GBIllustrations.render(el('partFigure'),key,pinIndex);
  }
  function routeStop(){clearInterval(routeTimer);routeTimer=null;el('trace').textContent='▶ Trace path';}
  function drawRoute(follow=false){
    const strip=el('route');
    if(strip.dataset.route!==route){
      strip.dataset.route=route;
      strip.replaceChildren(...pathNames[route].map((name,index)=>{
        const button=document.createElement('button');
        button.type='button';button.textContent=(index+1)+' · '+name;
        button.onclick=()=>{routeStop();hop=index;drawRoute(true);};
        return button;
      }));
    }
    Array.from(strip.children).forEach((button,i)=>button.setAttribute('aria-pressed',String(i===hop)));
    const captions={up:'Within one rack · cross-tray NVLink example',out:'Spectrum-X Ethernet · one example path between racks',ib:'InfiniBand · one cross-rack path through a Quantum leaf and spine',grace:computeStory[hop]};
    el('routeCaption').textContent=hop<0?'Choose a numbered step to inspect it, or play the walkthrough.':captions[route];
    if(follow && hop>=0){
      const pinForHop={ib:[undefined,0,1,2,4,3,undefined],out:[undefined,1,0,1,2,1,undefined],up:[undefined,1,2,1,undefined]};
      inspect(paths[route][hop],true,pinForHop[route]?.[hop]);
    }
  }
  function selectMapPart(key,reveal=false){
    routeStop();
    hop=paths[route][hop]===key?hop:paths[route].indexOf(key);
    if(hop>=0){drawRoute(true);return;}
    inspect(key,reveal);drawRoute();
  }
  buildMap();
  const query=new URLSearchParams(location.search);
  if(Object.hasOwn(paths,query.get('trace')))route=query.get('trace');
  el('path').value=route;
  if(Object.hasOwn(architecture,query.get('part')))part=query.get('part');
  const requestedStep=Number(query.get('step'));
  if(Number.isInteger(requestedStep)&&requestedStep>=1&&requestedStep<=paths[route].length){
    hop=requestedStep-1;drawRoute(true);
  }else if(query.has('trace')&&!query.has('part')){
    hop=0;drawRoute(true);
  }else{
    selectMapPart(part,true);
  }
  el('returnTree').onclick=()=>el('tree').querySelector('[aria-pressed="true"]').focus();
  el('path').onchange=e=>{routeStop();route=e.target.value;hop=0;drawRoute(true);};
  el('trace').onclick=()=>{
    if(routeTimer){routeStop();return;}
    if(hop<0||hop===paths[route].length-1)hop=0;drawRoute(true);el('trace').textContent='Ⅱ Pause trace';
    routeTimer=setInterval(()=>{hop++;drawRoute(true);if(hop===paths[route].length-1)routeStop();},motion.matches?1800:1150);
  };
  el('hop').onclick=()=>{routeStop();hop=(hop+1)%paths[route].length;drawRoute(true);};
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();routeStop();}});
  drawStep();
})();
