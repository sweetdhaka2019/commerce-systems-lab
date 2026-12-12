// Local what-if scenario. The scripted incident timeline has its own state.
(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const root = get('node-impact');
  const allocated = new Set(['C07', 'C08']);
  const gpuCount = 4;
  const nodes = Array.from({length:18}, (_, index) => 'C' + String(index + 1).padStart(2, '0'));
  let target = 'C07';
  let down = false;
  const nodeButtons = new Map();
  for (const node of nodes) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'simNode' + (allocated.has(node) ? ' reserved' : '');
    const name = document.createElement('strong');
    name.textContent = node;
    const lights = document.createElement('span');
    lights.className = 'simDots';
    lights.setAttribute('aria-hidden', 'true');
    for (let gpu = 0; gpu < gpuCount; gpu++) lights.append(document.createElement('i'));
    button.append(name, lights);
    button.addEventListener('click', () => { target = node; render(); });
    get('simRack').append(button);
    nodeButtons.set(node, button);
  }
  function render() {
    const affected = down ? gpuCount : 0;
    const customerLoss = allocated.has(target) ? affected : 0;
    const minutes = Number(get('simMinutes').value);
    get('simFlow').href = 'power-automate.html?node=' + target + '&minutes=' + minutes;
    const rackSize = nodes.length * gpuCount;
    const allocationSize = allocated.size * gpuCount;
    for (const [node, button] of nodeButtons) {
      const offline = down && node === target;
      button.classList.toggle('failed', offline);
      button.setAttribute('aria-pressed', String(node === target));
      button.setAttribute('aria-label', node + ', ' + (allocated.has(node) ? 'customer allocation' : 'outside allocation') + ', four GPUs ' + (offline ? 'offline' : 'online'));
    }
    get('simTray').textContent = target + ' · GPU layer';
    const devices = get('simDevices');
    devices.replaceChildren();
    for (let i = 0; i < gpuCount; i++) {
      const card = document.createElement('div');
      card.className = 'simGpu' + (down ? ' failed' : '');
      const id = document.createElement('b');
      id.textContent = target + '/GPU' + i;
      const state = document.createElement('span');
      state.textContent = down ? '× Offline' : '● Online';
      card.append(id, state);
      devices.append(card);
    }
    get('simRackValue').textContent = (rackSize - affected) + ' / ' + rackSize;
    get('simCustomerValue').textContent = (allocationSize - customerLoss) + ' / ' + allocationSize;
    get('simMinutesValue').textContent = (customerLoss * minutes).toLocaleString('en-US');
    get('simReplica').textContent = customerLoss ? 'Interrupted' : 'Ready';
    get('simToggle').textContent = (down ? 'Restore ' : 'Take offline · ') + target;
    get('simExplanation').textContent = !down
      ? 'Baseline. All 18 nodes are online. The sample inference replica uses four GPUs on C07 and four on C08.'
      : customerLoss
        ? target + ' takes four reserved GPUs offline. The other four remain available, but this eight-GPU replica needs every member. ' + minutes + ' minutes × 4 unavailable reserved GPUs = ' + (minutes * gpuCount) + ' customer GPU-minutes.'
        : target + ' takes four rack GPUs offline. This customer runs entirely on C07 and C08, so its eight GPUs stay available and its replica keeps serving.';
    get('simPhysicalLoss').textContent = down ? '4 GPUs × ' + minutes + ' min = ' + (gpuCount * minutes) + ' rack GPU-minutes lost.' : 'All four GPUs on the selected node are available.';
  }
  get('simToggle').addEventListener('click', () => { down = !down; render(); });
  get('simMinutes').addEventListener('change', render);
  root.addEventListener('select-demo-node', event => {
    if (nodeButtons.has(event.detail)) {
      target = event.detail;
      down = false;
      render();
      get('simToggle').focus({preventScroll:true});
    }
  });
  render();
})();
