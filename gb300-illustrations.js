// Original, simplified technical illustrations. Positions are logical, not service drawings.
const GBIllustrations = (() => {
  const teal='#73e2ce', violet='#b29aff', blue='#86bef9', gold='#f8ba82';
  const rect=(x,y,w,h,fill,stroke='#425770',r=4)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'"/>';
  const wire=(points,color=teal,width=2)=>'<polyline points="'+points+'" fill="none" stroke="'+color+'" stroke-width="'+width+'" stroke-linecap="round" stroke-linejoin="round"/>';
  const label=(x,y,t,size=10,color='#d4e4f4')=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="'+color+'" font-family="system-ui,sans-serif" font-weight="650" font-size="'+size+'">'+t+'</text>';
  const repeat=(count,fn)=>Array.from({length:count},(_,i)=>fn(i)).join('');
  function chip(x,y,w,h,name,color=teal){
    return '<g class="diagramDevice chip">'+repeat(7,i=>wire((x+5+i*(w-10)/6)+','+(y-3)+' '+(x+5+i*(w-10)/6)+','+(y+h+3),'#526473',2))
      +rect(x,y,w,h,'#122935',color)+rect(x+4,y+4,w-8,h-8,'#1c3543','#42606a',2)+label(x+w/2,y+h/2+4,name,10,color)+'</g>';
  }
  function appliance(x,y,w,name,color){
    return '<g class="diagramDevice appliance">'+rect(x,y,w,32,'url(#metal)',color)+label(x+w/2,y+14,name,10)+repeat(8,i=>rect(x+8+i*(w-16)/8,y+20,5,4,color,'none',1))+'</g>';
  }
  function cabinet(x,y,w,h){
    let body=rect(x,y,w,h,'url(#metal)','#687b94',6)+rect(x+7,y+5,w-14,h-10,'#080f19','#334353');
    for(let i=0;i<27;i++){
      const top=y+9+i*(h-18)/27;
      const sw=i>=9&&i<18;
      body+=rect(x+10,top,w-20,(h-22)/27,sw?'#453d60':'#243b44','none',1)
        +rect(x+w-20,top+1,5,2,sw?violet:teal,'none',0);
    }
    return body;
  }
  function rack(){return cabinet(154,17,106,164)+label(207,199,'NVL72 · front / grouped trays',11);}
  function cluster(){return cabinet(31,80,62,94)+cabinet(325,80,62,94)+appliance(158,25,103,'Fabric',violet)+wire('62,80 62,48 157,48',blue)+wire('261,48 356,48 356,80',blue)+label(62,193,'Rack A')+label(356,193,'Rack B');}
  function board(){
    return rect(54,30,310,144,'url(#pcb)','#507776',8)+[0,1].map(i=>{
      const x=67+i*108;
      return rect(x,42,99,83,'#112231','#516a77')+chip(x+5,50,40,27,'GPU')+chip(x+54,50,40,27,'GPU')+chip(x+25,89,50,24,'Grace',violet);
    }).join('')+repeat(4,i=>chip(70+i*51,139,41,21,'CX-8',blue))+chip(290,55,55,30,'DPU',gold)+repeat(4,i=>rect(291,102+i*10,51,6,'#587487','#8fb0c0',1))+label(210,195,'Compute tray · logical top view',11);
  }
  function superchip(){return rect(47,54,324,88,'url(#pcb)','#416464',8)+wire('115,98 299,98',gold,6)+chip(61,72,75,50,'B300')+chip(171,72,78,50,'Grace',violet)+chip(283,72,74,50,'B300')+label(211,170,'Grace Blackwell Ultra Superchip',11);}
  function silicon(){return rect(118,24,177,150,'url(#pcb)','#508078',10)+rect(143,50,126,94,'#283847','#93aebc',5)+chip(151,70,48,52,'Die A')+chip(213,70,48,52,'Die B')+wire('199,95 212,95',gold,5)+repeat(4,i=>rect(151+i*28,54,20,10,'#795f96',violet,1)+rect(151+i*28,130,20,10,'#795f96',violet,1))+label(207,197,'B300 · package view',11);}
  function switches(){return chip(27,89,72,48,'GPU A')+chip(321,89,72,48,'GPU B')+wire('99,110 142,110 152,99',blue,4)+wire('269,99 280,110 320,110',blue,4)+rect(149,62,122,75,'url(#metal)',violet)+chip(158,80,47,36,'SW 1',violet)+chip(215,80,47,36,'SW 2',violet)+label(210,156,'NVLink switch tray',11);}
  function fabric(){return wire('73,159 73,110 55,110 55,92',blue,3)+wire('92,71 164,71 185,49',violet,3)+wire('234,49 255,71 319,71',violet,3)+wire('359,92 359,109 345,109 345,159',blue,3)+appliance(166,17,88,'Spine',violet)+appliance(18,62,93,'Leaf A',blue)+appliance(308,62,93,'Leaf B',blue)+appliance(27,146,92,'Rack A NIC',teal)+appliance(300,146,92,'Rack B NIC',teal);}
  function planes(){return chip(155,137,110,39,'ConnectX-8')+wire('190,137 115,103 115,68',teal,3)+wire('232,137 305,103 305,68',violet,3)+appliance(60,31,110,'Plane A leaf',teal)+appliance(250,31,110,'Plane B leaf',violet)+label(210,195,'One illustrative dual-plane endpoint',11);}
  function power(){return rect(113,25,191,149,'url(#metal)','#5d7483')+appliance(127,41,151,'Power shelf',gold)+wire('141,75 141,150',gold,6)+wire('270,84 270,158',teal,5)+wire('279,84 279,158',blue,5)+rect(156,96,97,42,'#233b49',teal)+label(204,121,'Cold plate')+wire('253,105 270,105',teal,3)+wire('253,129 279,129',blue,3)+wire('141,111 155,111',gold,3);}
  function managed(){return appliance(25,87,99,'Management',blue)+wire('125,103 164,103',blue,3)+rect(164,52,195,91,'url(#pcb)','#547a76')+chip(180,78,64,42,'BMC',gold)+wire('244,99 274,99',teal,3)+chip(275,80,69,36,'Sensors',teal);}
  function pipeline(){return appliance(16,90,91,'Request',blue)+wire('107,106 150,106',blue,3)+chip(151,81,88,48,'Prefill',teal)+wire('239,106 294,106',violet,3)+chip(294,81,106,48,'Decode',violet)+wire('195,130 195,156 347,156 347,130',gold)+label(270,175,'KV cache',11,gold);}
  function telemetry(){return chip(20,86,82,43,'GPU',teal)+wire('102,108 151,108',blue,3)+appliance(151,91,111,'DCGM',blue)+wire('262,108 305,108',violet,3)+appliance(305,91,96,'Metrics',violet);}
  const pin=(x,y,title,detail)=>({x,y,title,detail});
  const rackPins=[pin(193,57,'Compute trays','18 trays provide four GPUs each.'),pin(250,99,'Switch trays','Nine trays route NVLink traffic inside the rack.'),pin(165,158,'Rack enclosure','The rack houses the compute and switching trays shown here.')];
  const boardPins=[pin(120,58,'Compute modules','Each outlined group pairs one Grace CPU with two GPUs.'),pin(195,149,'Network adapters','Four ConnectX-8 adapters connect this tray to the cluster fabric.'),pin(321,114,'Local drives','NVMe drives provide local storage for the compute node.')];
  const superPins=[pin(206,78,'Grace CPU','The host processor coordinates work and accesses host memory.'),pin(305,114,'Blackwell Ultra GPU','Each Superchip has two GPUs that run parallel compute kernels.'),pin(151,98,'Chip-to-chip link','NVLink-C2C couples the CPU and GPUs within the Superchip.')];
  const linkPins=[pin(59,112,'Source GPU','A device on one compute tray sends data.'),pin(124,108,'NVLink','Links carry GPU data to the switching fabric.'),pin(183,89,'NVSwitch','Switch silicon routes traffic to a peer GPU.'),pin(365,109,'Peer GPU','The receiving GPU can be on another tray in the rack.')];
  const networkPins=[pin(64,72,'Source leaf','The server-facing switch receives traffic from the local adapter.'),pin(212,35,'Spine','The spine joins leaves in this example path.'),pin(357,73,'Destination leaf','This leaf forwards the transfer toward the remote rack.'),pin(345,161,'Remote adapter','The remote network adapter delivers traffic to its endpoint.')];
  const servingPins=[pin(55,106,'Request','A client submits input tokens to the serving stack.'),pin(193,103,'Prefill','Prompt processing builds the attention cache.'),pin(343,104,'Decode','The worker generates successive output tokens.'),pin(265,156,'KV cache','Keys and values from earlier tokens provide context for the next step.')];
  const scenes={
    system:[cluster,[pin(60,110,'Local rack','GPUs within a rack communicate over NVLink.'),pin(208,39,'Cluster fabric','Network switches carry traffic between racks.'),pin(354,113,'Remote rack','A second rack extends the cluster’s compute capacity.')]],
    rack:[rack,rackPins], compute:[board,boardPins], super:[superchip,superPins], grace:[superchip,superPins,0], c2c:[superchip,superPins,2],
    b300:[silicon,[pin(173,86,'Compute die','The two dies work together as one GPU.'),pin(207,96,'Die-to-die link','The high-bandwidth interface joins the two pieces of silicon.'),pin(245,135,'HBM3E','High-bandwidth memory sits close to the compute dies.')]],
    fabric:[switches,linkPins], nvlink:[switches,linkPins,1], nvswitch:[switches,linkPins,2],
    nic:[board,boardPins,1], storage:[board,boardPins,2], dpu:[board,[pin(316,68,'BlueField-3 DPU','The infrastructure processor handles offloaded infrastructure services.'),...boardPins.slice(0,2)]],
    facility:[power,[pin(198,52,'Power shelf','Power supplies feed the rack distribution system.'),pin(141,138,'Bus bar','This conductor distributes electrical power to the trays.'),pin(276,150,'Cooling manifolds','Supply and return paths circulate coolant through cold plates.')]],
    manage:[managed,[pin(201,92,'BMC','The baseboard management controller monitors hardware independently of the host OS.'),pin(68,102,'Management switch','Out-of-band access gives operators a path to the controller.'),pin(308,102,'Sensors','Power and thermal readings help diagnose a hardware event.')]],
    network:[fabric,networkPins], leaf:[fabric,networkPins], spine:[fabric,networkPins,1], peer:[fabric,networkPins,3],
    plane:[planes,[pin(208,154,'Network adapter','The endpoint connects to two independent network planes.'),pin(117,49,'Plane A','One 400 Gb/s link reaches the first plane in the reference design.'),pin(303,49,'Plane B','A separate 400 Gb/s link reaches the other plane.')]],
    serving:[pipeline,servingPins], prefill:[pipeline,servingPins,1], decode:[pipeline,servingPins,2],
    monitor:[telemetry,[pin(191,104,'DCGM','Data Center GPU Manager gathers device and fabric health signals.'),pin(58,104,'Device','GPU telemetry identifies the physical device to investigate.'),pin(355,103,'Metrics','Join time-stamped readings to scheduler and workload evidence.')]]
  };
  function nvfp4Block(){
    return label(97,32,'16 four-bit values',13)
      +repeat(16,i=>rect(43+(i%4)*29,48+Math.floor(i/4)*18,24,13,'#254754',teal,2))
      +chip(45,150,106,28,'Block scale',violet)
      +wire('98,149 98,121',violet,2)
      +chip(181,150,103,28,'Tensor scale',gold)
      +wire('232,149 232,91 295,91',gold,2)
      +wire('157,84 294,84',teal,3)
      +chip(298,62,99,47,'Tensor Core',blue)
      +label(209,199,'One block of a larger model tensor',11);
  }
  function gpuCore(){
    return rect(54,30,315,143,'url(#pcb)','#669891',9)+label(211,53,'One streaming multiprocessor',13)
      +chip(74,74,78,47,'Scheduler',blue)+chip(168,74,75,47,'CUDA',teal)+chip(261,74,88,47,'Tensor',violet)
      +rect(124,141,173,13,'#385a60','#679494')+label(211,187,'Simplified GPU execution units',10);
  }
  const corePins=[pin(109,89,'Warp scheduler','Selects ready groups of GPU threads for execution.'),
    pin(200,93,'CUDA cores','Execute general arithmetic instructions across threads.'),
    pin(305,96,'Tensor Cores','Accelerate matrix multiply-accumulate instructions.')];
  function ibPath(){
    return wire('61,148 61,93 110,93 110,80',teal,3)+wire('137,74 187,44',violet,3)+wire('235,44 281,74',violet,3)+wire('310,81 310,94 355,94 355,150',teal,3)
      +appliance(16,145,98,'Local HCA',teal)+appliance(65,61,90,'IB leaf A',blue)+appliance(166,19,89,'IB spine',violet)
      +appliance(265,61,90,'IB leaf B',blue)+appliance(307,145,98,'Peer HCA',teal);
  }
  const ibPins=[pin(63,159,'Local HCA','ConnectX-8 attaches the compute node to InfiniBand.'),
    pin(113,75,'Quantum leaf','This switch connects local adapters to the wider fabric.'),
    pin(212,34,'Quantum spine','This switch connects leaves on this example cross-rack route.'),
    pin(355,162,'Peer HCA','The receiving adapter completes the network path.'),pin(310,76,'Peer leaf','The remote leaf forwards traffic to the destination adapter.')];
  function physicalLink(){return appliance(20,88,95,'Source port',blue)+rect(115,100,33,12,'#546784',blue)+wire('149,106 270,106',gold,5)+rect(270,100,33,12,'#546784',blue)+appliance(304,88,98,'Peer port',blue)+label(210,154,'Illustrative optical link',11);}
  function subnetView(){return appliance(153,27,118,'Subnet manager',gold)+wire('210,59 210,81 89,81 89,118',gold)+wire('210,81 332,81 332,118',gold)+appliance(31,117,112,'IB switch',violet)+appliance(283,117,99,'HCA',teal)+label(211,184,'Management relationships',11);}
  function dma(){return chip(27,80,99,49,'GPU HBM',teal)+wire('126,104 168,104',blue,4)+appliance(168,87,89,'HCA',blue)+wire('257,104 305,104',violet,4)+appliance(305,87,92,'Fabric',violet)+label(211,153,'Registered GPU-memory transfer',11);}
  function host(){return chip(49,77,96,58,'Grace',violet)+wire('146,107 194,107',gold,4)+rect(197,57,153,94,'url(#pcb)',blue)+repeat(4,i=>chip(210+(i%2)*64,69+Math.floor(i/2)*36,52,21,'RAM',blue))+label(272,173,'Host LPDDR5X',11);}
  Object.assign(scenes,{
    nvfp4:[nvfp4Block,[
      pin(93,65,'4-bit values','Each square represents a model value encoded in four bits.'),
      pin(96,167,'Shared block scale','One 8-bit multiplier serves 16 adjacent values. A separate 32-bit multiplier scales the whole tensor.'),
      pin(349,87,'Tensor Core','Supported instructions use the scaled operands in matrix calculations.')
    ]],
    smgpu:[gpuCore,corePins],cuda:[gpuCore,corePins,1],tensor:[gpuCore,corePins,2],hbm:[silicon,scenes.b300[1],2],
    hostmem:[host,[pin(95,107,'Grace CPU','72 Arm cores execute host-side instructions.'),pin(273,93,'LPDDR5X','Host memory holds software state and input data.')]],
    ib:[ibPath,ibPins],hca:[ibPath,ibPins],quantum:[ibPath,ibPins,1],
    subnet:[subnetView,[pin(208,42,'Subnet manager','Discovers devices and configures the subnet.'),pin(88,130,'Switch','Applies forwarding information.'),pin(328,130,'HCA','Endpoint ports participate in subnet discovery.')]],
    optic:[physicalLink,[pin(132,104,'Transceiver','Converts signals at the source port.'),pin(211,107,'Fiber','Carries light between endpoints.'),pin(288,106,'Peer module','Converts the signal at the far end.')]],
    rdma:[dma,[pin(72,105,'GPU memory','Holds a registered buffer.'),pin(213,100,'HCA','Reads or writes the registered GPU memory.'),pin(348,102,'Fabric','Carries the transfer to or from its peer.')]],
    nccl:[switches,[pin(59,109,'Rank A','A participating process owns a GPU in the group.'),pin(206,107,'Transport','The library selects paths for the collective.'),pin(356,109,'Rank B','A second participant exchanges or combines its data.')]],
    backplane:[switches,[pin(120,108,'Copper path','The rack cable cartridges carry signals between trays.'),...linkPins.slice(2)]]
  });
  function render(host,key,pinIndex){
    const [draw,pins,preferred=0]=scenes[key];
    host.innerHTML='<div class="plate"><svg viewBox="0 0 420 210" role="img" aria-label="'+architecture[key][0]+' schematic"><defs><linearGradient id="metal" x2="0.8" y2="1"><stop stop-color="#45596e"/><stop offset=".45" stop-color="#263140"/><stop offset="1" stop-color="#14212f"/></linearGradient><linearGradient id="pcb"><stop stop-color="#213f40"/><stop offset="1" stop-color="#173033"/></linearGradient></defs>'+draw()+'</svg></div><div class="plateNotes" aria-label="Diagram annotations"></div><p class="pinText" aria-live="polite"></p>';
    const plate=host.querySelector('.plate'),notes=host.querySelector('.plateNotes'),detail=host.querySelector('.pinText');
    const pairs=[];
    const svg=plate.querySelector('svg');
    const devices=Array.from(svg.querySelectorAll('.diagramDevice'));
    function select(i){
      const point=pins[i];
      for(const device of devices){
        const face=device.querySelector('rect').getBBox();
        device.classList.toggle('diagramSelected',point.x>=face.x && point.x<=face.x+face.width && point.y>=face.y && point.y<=face.y+face.height);
      }
      pairs.forEach((buttons,n)=>buttons.forEach(b=>b.setAttribute('aria-pressed',n===i)));
      detail.textContent=pins[i].detail;
    }
    pins.forEach((p,i)=>{
      const marker=document.createElement('button'),caption=document.createElement('button');
      const mx=p.x+(i%2===0?-14:14),my=p.y<46?p.y+33:p.y-30;
      svg.insertAdjacentHTML('beforeend',wire(p.x+','+p.y+' '+mx+','+my,'#aac9da',1.3));
      marker.className='platePin';marker.style.left=mx/420*100+'%';marker.style.top=my/210*100+'%';marker.textContent=i+1;marker.setAttribute('aria-label','Callout '+(i+1)+', '+p.title);
      caption.innerHTML='<b>'+(i+1)+'</b> '+p.title;
      for(const b of [marker,caption])b.onclick=()=>select(i);
      plate.append(marker);notes.append(caption);pairs.push([marker,caption]);
    });
    select(pinIndex ?? preferred);
  }
  return {render};
})();
