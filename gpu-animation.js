function gpu() {
  const m = data.gpu.months[+choice],
    c = m.close;
  const schedule = data.gpu.tiers.slice().reverse();
  return `<section class="panel gpuPlayer" aria-label="GPU hardware downtime workflow"><div class="gpuToolbar"><div><h2>GPU hardware downtime workflow</h2><p class="sub">Time-compressed replay · ${esc(m.month)} · UTC · fictional capacity contract</p></div><div class="gpuButtons"><button id="gpuBack" aria-label="Previous stage">←</button><button id="gpuPlay" class="primary">▶ Play</button><button id="gpuNext" aria-label="Next stage">→</button><button id="gpuReset">Restart</button></div></div><div class="gpuStage"><div><small id="gpuLabel"></small><h3 id="gpuTitle"></h3><p id="gpuNote"></p></div><div class="gpuFleet" id="gpuFleet"></div></div><div class="gpuMeters" aria-live="off"><div><small>Replay time · UTC</small><b id="gpuClock"></b></div><div><small>Unavailable GPUs</small><b id="gpuCount"></b></div><div><small>Accumulated GPU-minutes lost</small><b id="gpuLost"></b></div></div><div class="gpuRail" aria-hidden="true"><i id="gpuProgress"></i></div><div id="gpuSteps" aria-label="Workflow stages"></div></section>` +
    stats([
      ["Eligible capacity", number(c.eligible), `${m.days} days × 1,440 minutes × 8 GPUs`],
      ["Monthly availability", percent(c.availability), "Based on unique unavailable GPU-minutes"],
      ["Estimated credit", money(c.estimated), `${c.rate}% × ${money(c.fee)} monthly hardware fee`],
      ["Credit difference", money(c.remaining), `${money(c.issued)} already issued`]
    ]) +
    panel("Monthly outage evidence", "Each row is a distinct interval. An overlapping hardware ticket can affect the same GPU only once per minute.", table(["Incident IDs", "UTC interval", "Unavailable GPUs", "Wall minutes", "GPU-minutes"], m.segments.map(s => [s.events.join(" + "), `${s.start.slice(5,10)} ${s.start.slice(11,16)} → ${s.end.slice(5,10)} ${s.end.slice(11,16)}`, s.affected.length, s.minutes, s.added]))) +
    panel("Hardware credit terms", "Example contract for this allocation. The rate applies to the monthly hardware fee.", table(["Monthly availability", "Credit rate", "Calculated amount"], [
      [`≥ ${schedule[0][0]}%`, "0%", "$0"], ...schedule.map(([t, r], i) => [i === schedule.length - 1 ? `< ${t}%` : `≥ ${schedule[i+1][0]}% and < ${t}%`, `${r}%`, money(c.fee * r / 100)])
    ]));
}

function mountGPU() {
  const play = $("gpuPlay");
  if (!play) return () => {};
  const m = data.gpu.months[+choice],
    close = m.close;
  const scenes = [{
    name: "Allocation",
    title: "Define the monthly GPU allocation",
    note: `Two compute nodes supply four contracted GPUs each. A GPU-minute is one GPU available for one minute. ${m.days} days provide ${number(close.eligible)} eligible GPU-minutes.`
  }];
  for (const s of m.segments) {
    let title = s.components.join(" + "),
      note = s.notes.join(" ");
    if (s.carry_in) {
      title = "Carry downtime into the new month";
      note += " This month starts counting at 00:00 UTC.";
    } else if (s.carry_out) {
      title = "Split the outage at month-end";
      note += " Only the portion before midnight belongs to this month.";
    } else if (s.events.length > 1) {
      title = "Merge the overlapping hardware outages";
      note = "The fabric incident affects eight GPUs, including four already offline on node A. Count eight unique GPUs during this interval.";
    } else if (!s.affected.length) {
      title = "Check whether the power alert affected service";
    } else if (s.events.includes("HW-02") && s.before > 0) {
      title = "Verify partial recovery";
      note = "Fabric probes pass again on node B. Node A’s four GPUs remain unavailable until its workload probe succeeds.";
    } else {
      title = "Confirm the customer workload interruption";
    }
    scenes.push({
      name: s.events.join(" + "),
      title,
      note,
      segment: s
    });
  }
  scenes.push({
    name: "Month close",
    title: "Apply the hardware credit tier",
    note: `${number(close.lost)} lost ÷ ${number(close.eligible)} eligible GPU-minutes gives ${number(close.availability,6)}% availability. The fictional contract applies a ${close.rate}% credit to the ${money(close.fee)} monthly fee.`
  });
  scenes.push({
    name: "Reconcile",
    title: "Reconcile estimated and issued credit",
    note: `Estimated credit ${money(close.estimated)} less ${money(close.issued)} already issued leaves ${money(close.remaining)} for review. The estimate and issued amount are tracked separately.`
  });
  let index = 0,
    fraction = 0,
    frame = null,
    last = 0,
    running = false;
  const duration = 6400,
    reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const chips = Object.entries(data.gpu.nodes).map(([node, ids]) => `<div class="gpuNode"><span>${esc(node)}</span><div>${ids.map(id=>`<b data-chip="${esc(id)}">${esc(id)}</b>`).join("")}</div></div>`).join("");
  $("gpuFleet").innerHTML = chips + '<div class="gpuLegend"><span>Available</span><span>Unavailable</span></div>';
  $("gpuSteps").innerHTML = scenes.map((scene, i) => `<button title="${esc(scene.title)}" aria-label="Stage ${i+1}: ${esc(scene.title)}">${i+1}</button>`).join("");
  const steps = Array.from($("gpuSteps").children);

  function progress() {
    const s = scenes[index].segment;
    const lost = s ? s.before + Math.floor(s.added * fraction) : index === 0 ? 0 : close.lost;
    $("gpuLost").textContent = number(lost);
    if (s) {
      const stamp = new Date(Date.parse(s.start) + Math.floor(s.minutes * fraction) * 60000).toISOString();
      $("gpuClock").textContent = `${stamp.slice(5,10)} ${stamp.slice(11,16)}`;
    } else {
      $("gpuClock").textContent = index === 0 ? "Month opens" : "Month closed";
    }
    $("gpuProgress").style.width = `${100*(index+fraction)/scenes.length}%`;
  }

  function stage() {
    const scene = scenes[index],
      s = scene.segment,
      closing = !s;
    $("gpuLabel").textContent = `${index+1} / ${scenes.length}  ·  ${scene.name}`;
    $("gpuTitle").textContent = scene.title;
    $("gpuNote").textContent = scene.note;
    $("gpuCount").textContent = closing ? "—" : `${s?.affected.length??0} / 8`;
    for (const chip of $("gpuFleet").querySelectorAll("[data-chip]")) {
      const down = s?.affected.includes(chip.dataset.chip) ?? false;
      chip.classList.toggle("offline", down);
      chip.classList.toggle("closed", closing);
      chip.setAttribute("aria-label", `${chip.dataset.chip}: ${closing?"allocation view":down?"unavailable":"available"}`);
    }
    $("gpuFleet").querySelector(".gpuLegend").hidden = closing;
    steps.forEach((b, i) => {
      if (i === index) b.setAttribute("aria-current", "step");
      else b.removeAttribute("aria-current");
    });
    $("gpuBack").disabled = index === 0;
    $("gpuNext").disabled = index === scenes.length - 1;
    play.textContent = running ? "Ⅱ Pause" : index === scenes.length - 1 ? "↻ Replay" : index || fraction ? "▶ Resume" : "▶ Play";
    progress();
  }

  function stop() {
    running = false;
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    last = 0;
  }

  function jump(i) {
    stop();
    index = i;
    fraction = 0;
    stage();
  }

  function tick(now) {
    if (!running) return;
    if (last) fraction = Math.min(1, fraction + (now - last) / duration);
    last = now;
    if (fraction >= 1) {
      if (index === scenes.length - 1) {
        stop();
        stage();
        return;
      }
      index++;
      fraction = 0;
      stage();
    } else if (!reduced) progress();
    frame = requestAnimationFrame(tick);
  }
  play.onclick = () => {
    if (running) {
      stop();
      stage();
      return;
    }
    if (index === scenes.length - 1) {
      index = 0;
      fraction = 0;
    }
    running = true;
    last = 0;
    stage();
    frame = requestAnimationFrame(tick);
  };
  $("gpuNext").onclick = () => jump(Math.min(index + 1, scenes.length - 1));
  $("gpuBack").onclick = () => jump(Math.max(index - 1, 0));
  $("gpuReset").onclick = () => jump(0);
  steps.forEach((b, i) => b.onclick = () => jump(i));

  function onHidden() {
    if (document.hidden && running) {
      stop();
      stage();
    }
  }
  document.addEventListener("visibilitychange", onHidden);
  stage();
  return () => {
    stop();
    document.removeEventListener("visibilitychange", onHidden);
  };
}
