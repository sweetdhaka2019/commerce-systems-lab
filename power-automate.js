(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  const node = /^C(0[1-9]|1[0-8])$/.test(query.get('node')) ? query.get('node') : 'C07';
  const allowedMinutes = [5, 15, 45, 60, 120];
  const duration = allowedMinutes.includes(Number(query.get('minutes'))) ? Number(query.get('minutes')) : 45;
  const reserved = new Set(['C07', 'C08']);
  const scenarios = {
    customer: {node:reserved.has(node) ? node : 'C07', duration},
    outside: {node:reserved.has(node) ? 'C09' : node, duration},
    missing: {node:'C08', duration:null}
  };
  const actions = [
    ['SharePoint','When an item is created','Watch the fictional Incident Intake list. The item contains an incident ID, compute node, start time and recovery time.','#82dfcb'],
    ['Control','Check incident ID','Look up the unique incident ID in the Review list. An existing row ends a repeat delivery before approval or notification.','#c3aaff'],
    ['Condition','Validate recovery evidence','Require an observed recovery time after the outage start before computing the impact. Incomplete records enter the correction queue.','#eab281'],
    ['Data Operations','Compose customer GPU-minutes','Match the node to the customer allocation. Multiply unavailable reserved GPUs by elapsed minutes. The rack and the customer have separate impact totals.','#a4cbff'],
    ['Approvals','Start and wait for an approval','For positive customer impact, send an Approve/Reject request to the demo FinOps reviewer and wait for their response.','#e8a5d1'],
    ['SharePoint','Create review item','Write the incident ID, outcome and impact to the simulated Review list. An incomplete incident retains an unknown impact.','#82dfcb'],
    ['Microsoft Teams','Post a message in a chat or channel','Publish the review outcome and incident ID to the fictional GPU Operations channel as the flow bot.','#bba9fb']
  ];
  const processed = new Map();
  let runNumber=0, eventNumber=0, current=null, lastEvent=null, selected=0;
  let states=actions.map(()=>'Pending'), outputs=actions.map(()=>null);
  const rows=actions.map(([connector,title,,color],i)=>{
    const row=document.createElement('li'),button=document.createElement('button');
    button.style.setProperty('--tint',color);
    button.innerHTML='<span><small>'+connector+'</small><b>'+title+'</b></span><em></em>';
    button.onclick=()=>inspect(i);row.append(button);el('flowList').append(row);return button;
  });
  function inspect(i){
    selected=i;
    rows.forEach((r,n)=>r.setAttribute('aria-pressed',String(i===n)));
    el('flowName').textContent=actions[i][1];el('flowConfig').textContent=actions[i][2];
    el('flowOutput').textContent=outputs[i]===null?'Waiting for this action.':JSON.stringify(outputs[i],null,2);
  }
  function setState(i,state,output){
    states[i]=state;outputs[i]=output;rows[i].dataset.state=state;
    rows[i].querySelector('em').textContent=state;
    if(selected===i)inspect(i);
  }
  function runStage(i){
    inspect(i);setState(i,'Active',null);
    el('flowStatus').textContent='Run '+current.id+' · '+actions[i][1];
    setTimeout(()=>execute(i),550);
  }
  function finish(label){
    el('flowStatus').textContent='Run '+current.id+' · '+label;
    const row=document.createElement('li');row.className='historyRow';
    row.textContent='Run '+current.id+' · '+current.event.id+' · '+label;
    el('flowHistory').prepend(row);
    el('flowRun').disabled=false;el('flowRetry').disabled=false;el('flowCase').disabled=false;
    current=null;
  }
  function skip(i,reason){setState(i,'Skipped',{reason});}
  function execute(i){
    const event=current.event;
    switch(i){
      case 0:
        setState(i,'Complete',event);runStage(1);break;
      case 1:
        if(processed.has(event.id)){
          setState(i,'Complete',{existing:processed.get(event.id).status,incident:event.id});
          for(let j=2;j<actions.length;j++)skip(j,'Incident ID already processed');
          finish('Duplicate ignored');return;
        }
        setState(i,'Complete',{incident:event.id,existing:false});runStage(2);break;
      case 2:
        if(!(Date.parse(event.recoveredAt) > Date.parse(event.startedAt))){
          current.outcome='Needs recovery evidence';
          setState(i,'Complete',{valid:false,missing:'recoveredAt'});
          skip(3,'Duration unknown');skip(4,'Evidence incomplete');runStage(5);return;
        }
        setState(i,'Complete',{valid:true,elapsedMinutes:(Date.parse(event.recoveredAt)-Date.parse(event.startedAt))/60000});runStage(3);break;
      case 3: {
        const minutes=(Date.parse(event.recoveredAt)-Date.parse(event.startedAt))/60000;
        const count=reserved.has(event.node)?4:0;
        current.lost=count*minutes;
        setState(i,'Complete',{elapsedMinutes:minutes,rackGpuMinutes:4*minutes,customerGpus:count,customerGpuMinutes:current.lost});
        if(!count){current.outcome='No customer impact';skip(4,'Zero customer GPU-minutes');runStage(5);}
        else runStage(4);
        break;
      }
      case 4:
        setState(i,'Waiting',{assignedTo:'Demo FinOps reviewer',incident:event.id,customerGpuMinutes:current.lost});
        el('flowStatus').textContent='Run '+current.id+' · Waiting for review';
        el('reviewText').textContent=event.id+' · '+event.node+' · '+current.lost+' customer GPU-minutes. Review the Compose action before deciding.';
        el('flowDecision').hidden=false;break;
      case 5: {
        const record={incident:event.id,node:event.node,status:current.outcome,customerGpuMinutes:current.lost};
        processed.set(event.id,record);
        setState(i,'Complete',record);runStage(6);break;
      }
      case 6:
        setState(i,'Complete',{channel:'GPU Operations (simulated)',message:event.id+' · '+current.outcome+(current.lost===null?'':' · '+current.lost+' customer GPU-minutes')});
        finish(current.outcome);break;
    }
  }
  function start(retry){
    if(current)return;
    const scenario=scenarios[el('flowCase').value],startTime=Date.UTC(2025,5,12,9);
    if(!retry)lastEvent={
      id:'LAB-'+String(++eventNumber).padStart(3,'0'),node:scenario.node,startedAt:new Date(startTime).toISOString(),
      recoveredAt:scenario.duration===null?null:new Date(startTime+scenario.duration*60000).toISOString()
    };
    if(!lastEvent)return;
    current={id:++runNumber,event:lastEvent,outcome:null,lost:null};
    actions.forEach((_,i)=>setState(i,'Pending',null));
    el('flowDecision').hidden=true;el('flowRun').disabled=true;el('flowRetry').disabled=true;el('flowCase').disabled=true;
    runStage(0);
  }
  function decide(approved){
    if(!current||states[4]!=='Waiting')return;
    current.outcome=approved?'Approved impact':'Returned for correction';
    setState(4,'Complete',{response:approved?'Approve':'Reject',reviewer:'Demo FinOps reviewer'});
    el('flowDecision').hidden=true;runStage(5);
  }
  function preview(){
    const s=scenarios[el('flowCase').value];
    el('flowInput').textContent='Input · Node '+s.node+' · Four physical GPUs · '+(s.duration===null?'Recovery timestamp missing':s.duration+' minutes offline')+' · Customer reserves C07 and C08.';
    el('flowRetry').disabled=true;
  }
  el('flowCase').value=reserved.has(node)?'customer':'outside';
  el('flowCase').onchange=preview;
  el('flowRun').onclick=()=>start(false);el('flowRetry').onclick=()=>start(true);
  el('flowApprove').onclick=()=>decide(true);el('flowReject').onclick=()=>decide(false);
  actions.forEach((_,i)=>setState(i,'Pending',null));preview();inspect(0);
})();
