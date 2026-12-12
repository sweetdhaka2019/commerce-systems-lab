// Curated public references. These entries describe capabilities, not installed inventory.
(() => {
  'use strict';
  const guide = 'https://docs.nvidia.com/dgx/dgxgb200-user-guide/';
  const stack = guide + 'software.html';
  const redfish = guide + 'compute-tray-redfish-commands.html';
  const smi = 'https://docs.nvidia.com/deploy/nvidia-smi/index.html';
  const exporter = 'https://docs.nvidia.com/datacenter/cloud-native/gpu-telemetry/latest/dcgm-exporter.html';
  const groups = {
    rack:'Rack management',
    gpu:'GPU health and telemetry',
    fabric:'NVLink and networking',
    compute:'GPU programming and communication',
    jobs:'Workload orchestration'
  };
  // Name, technical type, purpose, evidence to inspect, related map node, primary source.
  const entries = {
    rack: [
      ['BMC','Hardware controller','The baseboard management controller monitors a tray independently of its host operating system.','If a node stops responding, compare its power state and hardware event times with the last successful workload probe.','manage',guide+'hardware.html'],
      ['Redfish','Management API','Provides a standard interface for reading inventory, firmware and health from the controller.','Compare the reported component identity and health with the incident record. A missing API response can also indicate a management-network issue.','manage',redfish],
      ['NVSM','System management utility','NVIDIA System Management summarizes the health of a DGX system.','The rack guide uses nvsm show health. Inspect the component checks behind the overall result.','rack',guide+'health-check.html'],
      ['MFT','Firmware toolkit','NVIDIA Firmware Tools can query firmware information on supported network devices.','Compare the affected adapter’s firmware version with that of a healthy peer.','nic',stack+'#nvidia-firmware-tools-mft']
    ],
    gpu: [
      ['nvidia-smi','Command-line utility','Shows devices seen by the NVIDIA driver and reports utilization, memory, power and other supported readings.','Compare the GPU UUIDs visible to the host with the four devices expected on a compute tray.','b300',smi],
      ['NVML','Management library','The NVIDIA Management Library exposes device-management data to programs. It supplies many of the readings used by nvidia-smi.','Use stable GPU identifiers when matching programmatically collected data to a customer allocation.','b300',smi],
      ['DCGM','Health and diagnostics suite','Data Center GPU Manager monitors GPU and NVSwitch health and supports diagnostics.','Compare the first reported memory, thermal or link health event with the workload interruption.','monitor',stack+'#data-center-gpu-manager'],
      ['DCGM Exporter','Metrics exporter','Publishes DCGM readings in a format that Prometheus can collect.','Use per-GPU time series to compare the affected tray against a healthy tray.','monitor',exporter],
      ['Prometheus','Time-series monitoring','Collects and stores exported measurements for historical queries.','Check whether a missing GPU sample coincided with a failed scrape or a confirmed device outage.','monitor','https://prometheus.io/docs/introduction/overview/']
    ],
    fabric: [
      ['NVOS','Switch operating system','Runs the management software on NVLink switch trays.','Check the switch software version and port status when tracing a fabric event.','nvswitch',stack+'#nvidia-switch-os'],
      ['Fabric Manager','Fabric management service','Coordinates GPU and NVSwitch initialization and monitors the NVLink fabric.','Look for initialization or routing errors when a cross-tray workload cannot start.','fabric',stack+'#fabric-manager'],
      ['NVLSM','NVLink subnet manager','Discovers NVLink topology and programs forwarding information for the NVLink switches.','Compare discovered GPU and switch ports against the expected in-rack topology.','nvlink',stack+'#nvlink-subnet-manager'],
      ['NMX-Controller','Fabric control service','Coordinates software-defined management services for the NVLink switch fabric.','Inspect controller availability when the fabric-management services report a problem.','nvswitch',stack+'#nmx-controller'],
      ['NMX-Telemetry','Fabric telemetry service','Collects and aggregates telemetry from the NVLink switches in a domain.','Compare switch measurements around the time the affected GPU group slowed down.','nvswitch',stack+'#nmx-telemetry'],
      ['InfiniBand subnet manager','Network control service','Discovers the InfiniBand subnet, assigns local identifiers and configures paths.','For a cross-rack fault, verify subnet-manager availability and whether the expected HCA ports joined the subnet.','subnet','https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/troubleshooting/networking_troubleshooting.html'],
      ['DOCA','Networking software framework','Supports applications that offload infrastructure work to BlueField. Its host stack includes drivers and tools for supported network devices.','Match the deployed driver and software stack to the affected BlueField or ConnectX endpoint.','dpu',stack+'#doca-software-framework'],
      ['IMEX','Cross-node memory service','Internode Memory Exchange coordinates GPU-memory import and export across operating-system boundaries in an NVLink domain.','If a cross-node memory mapping fails, check whether the participating nodes belong to the expected IMEX domain.','fabric',stack+'#internode-memory-exchange-service']
    ],
    compute: [
      ['CUDA','GPU programming platform','Provides the programming model and tools for launching GPU kernels.','Confirm whether the failure occurs during device discovery, kernel launch or execution.','cuda',stack+'#cuda-software-platform'],
      ['NCCL','Communication library','NCCL is the NVIDIA Collective Communications Library. Suppose four GPUs each compute part of an answer. An operation called AllReduce combines their partial results and gives the combined result to all four.','All four GPUs need the result before they can continue. Use nccl-tests to measure how long that exchange takes. Use link telemetry to see how much traffic flowed while the job ran.','nccl','https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/overview.html'],
      ['nccl-tests','Benchmark suite','Run the same AllReduce exchange with a known message size and time it. Bandwidth (BW) tells you how much data moved per second.','Keep the GPU group and message size fixed. Read algbw for message size divided by time. The busbw column adjusts that rate for the operation and number of GPUs.','nccl','https://github.com/NVIDIA/nccl-tests'],
      ['NVSHMEM','GPU communication library','Offers a shared address-space programming model across multiple GPUs and supports communication from GPU kernels.','Inspect the participating processing elements and the remote-memory operation involved.','fabric',stack+'#nvidia-collective-communication-library'],
      ['UCX','Communication framework','Unified Communication X supplies communication interfaces over supported network transports.','Check which transport and devices the application selected for the transfer.','hca',stack+'#nvidia-collective-communication-library']
    ],
    jobs: [
      ['Mission Control','Cluster management platform','Combines workload orchestration, infrastructure monitoring and facilities information.','Correlate isolation or job recovery with rack power, cooling and GPU-health events.','system',stack+'#mission-control-software'],
      ['Slurm','Workload scheduler','Assigns jobs to cluster resources and records their placement and state.','Compare the job’s allocated nodes with the tray that became unavailable.','serving','https://slurm.schedmd.com/overview.html'],
      ['Kubernetes','Workload orchestrator','Schedules containerized workloads and tracks the state of pods and nodes.','Use pod placement and readiness alongside a request probe to establish when inference recovered.','serving','https://kubernetes.io/docs/concepts/overview/']
    ]
  };
  const questions = {
    "BMC": "Did the tray lose power, or did its operating system stop answering?",
    "Redfish": "How can a script read the tray’s hardware status?",
    "NVSM": "Which component needs attention first?",
    "MFT": "Are the two network adapters running the same firmware?",
    "nvidia-smi": "Can the server still see all four GPUs?",
    "NVML": "How can my dashboard read GPU health directly from the driver?",
    "DCGM": "Did a GPU report an error when the job slowed down?",
    "DCGM Exporter": "How do GPU readings reach a monitoring dashboard?",
    "Prometheus": "When did traffic drop, and how long did it stay low?",
    "NVOS": "What does the switch itself report about this port?",
    "Fabric Manager": "Did the GPUs and switches finish setting up their connections?",
    "NVLSM": "Did the rack discover all the expected NVLink paths?",
    "NMX-Controller": "Are the services that manage the rack fabric available?",
    "NMX-Telemetry": "Which NVLink switch saw traffic change first?",
    "InfiniBand subnet manager": "Did the remote server’s adapter join the network?",
    "DOCA": "Which software helps BlueField handle work for the server?",
    "IMEX": "Why can’t a GPU use memory shared by a different node?",
    "CUDA": "Did the application successfully launch work on the GPU?",
    "NCCL": "Why does one slow GPU make the whole group wait?",
    "nccl-tests": "How fast can these GPUs exchange the same message?",
    "NVSHMEM": "How does one GPU access data held by a peer?",
    "UCX": "Which network path did the application actually use?",
    "Mission Control": "Where did the workload go after the tray failed?",
    "Slurm": "Was the failed node assigned to this job?",
    "Kubernetes": "Has the replacement inference worker started serving requests?"
};
  const items = Object.entries(entries).flatMap(([group, rows]) => rows.map(([name,type,purpose,evidence,part,source]) => ({group,name,type,purpose,evidence,part,source})));
  const bandwidthTools = new Set(['NCCL','nccl-tests','DCGM Exporter','Prometheus','NMX-Telemetry','DCGM']);
  const byId = id => document.getElementById(id);
  const groupFilter=byId('toolGroup'),search=byId('toolSearch'),list=byId('toolList'),inspector=byId('toolInspector');
  for (const [id,name] of Object.entries(groups)) groupFilter.add(new Option(name+' ('+entries[id].length+')',id));
  let active = new URLSearchParams(location.search).get('tool') || 'BMC';
  function inspect(item){
    active=item.name;
    list.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===active)));
    inspector.hidden=false;
    byId('toolKind').textContent=groups[item.group]+' / '+item.type;
    byId('toolName').textContent=item.name;
    byId('toolQuestion').textContent=questions[item.name];
    byId('toolPurpose').textContent=item.purpose;
    byId('bwExample').hidden=!bandwidthTools.has(item.name);
    byId('toolEvidence').textContent=item.evidence;
    byId('toolDiagram').href='?part='+item.part+'#architecture';
    byId('toolSource').href=item.source;
  }
  function render(){
    const terms=search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const visible=items.filter(item=>{
      if(groupFilter.value && item.group!==groupFilter.value)return false;
      const related=bandwidthTools.has(item.name)?'NCCL BW bandwidth monitor':'';
      const text=[item.name,item.type,item.purpose,item.evidence,questions[item.name],groups[item.group],related].join(' ').toLowerCase();
      return terms.every(term=>text.includes(term));
    });
    byId('toolCount').textContent=visible.length+' of '+items.length+' entries';
    list.replaceChildren();
    for(const item of visible){
      const b=document.createElement('button');b.textContent=item.name;b.type='button';
      b.onclick=()=>inspect(item);list.append(b);
    }
    if(visible.length)inspect(visible.find(v=>v.name===active)||visible[0]);
    else {inspector.hidden=true;list.textContent='No matching entries. Clear the search or choose another category.';}
  }
  function showBandwidth(mode){
    const benchmark=mode==='test';
    byId('bwTest').setAttribute('aria-pressed',String(benchmark));
    byId('bwMonitor').setAttribute('aria-pressed',String(!benchmark));
    const values=benchmark?[100,50]:[8,75,70,12];
    const labels=benchmark?['10 ms','20 ms']:['00:00','00:10','00:20','00:30'];
    byId('bwChart').replaceChildren(...values.map((rate,i)=>{
      const row=document.createElement('div');
      row.className='bwRow';
      row.innerHTML='<span>'+labels[i]+'</span><i><b style="width:'+rate+'%"></b></i><strong>'+rate+' GB/s</strong>';
      return row;
    }));
    byId('bwRead').textContent=benchmark
      ? 'Same four GPUs, same 1 GB message. Doubling the time from 10 to 20 milliseconds halves algorithm bandwidth from 100 to 50 gigabytes per second.'
      : 'Each bar is one 10-second sample of data sent over NVLink by a GPU. DCGM Exporter can expose supported transmit and receive rates to Prometheus. A quiet link can simply mean the job had less data to send.';
    byId('bwDocs').href=benchmark?'https://github.com/NVIDIA/nccl-tests/blob/master/doc/PERFORMANCE.md':'https://docs.nvidia.com/datacenter/dcgm/latest/user-guide/feature-overview.html';
  }
  byId('bwTest').onclick=()=>showBandwidth('test');
  byId('bwMonitor').onclick=()=>showBandwidth('monitor');
  showBandwidth('test');
  groupFilter.onchange=render;search.oninput=render;render();
})();
