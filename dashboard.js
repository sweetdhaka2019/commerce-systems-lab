(function launchDashboard() {
  "use strict";
  const data = JSON.parse(document.getElementById("snapshot").textContent);
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  } [c]));
  const number = (n, max = 2) => Number(n).toLocaleString("en-US", {
    maximumFractionDigits: max
  });
  const money = n => (+n < 0 ? "−$" : "$") + number(Math.abs(n));
  const palette = ["#72e2d7", "#b49bff", "#ffb288", "#88b9ff"];
  const configs = {
    sla: ["SLA & FinOps", "Contract performance, customer credits, and cloud contribution.", "▥", "#85d9ef"],
    gpu: ["GPU hardware credits", "Follow customer impact from a hardware alert to the monthly credit calculation.", "▦", "#ffbb8a"],
    bot: ["Commerce Ops bot", "Follow a business question through tool selection, source evidence, and a response.", "✦", "#c2a1ff"],
    mcp: ["MCP console", "Explore a recorded Model Context Protocol session with a local, read-only server.", "⌘", "#c6a0fc"],
    autobuy: ["Auto-buy simulator", "Inspect price limits, inventory reservations, budget checks, and replay protection.", "⇄", "#ffb78f"],
    inference: ["AI inference", "Compare serving latency, fleet cost, and resilience when an availability zone fails.", "≋", "#7edbee"],
    kafka: ["Kafka streaming", "Inspect event-time checkout failures and recovery from duplicate delivery.", "⌁", "#99c0ff"],
    forecast: ["Demand forecasting", "Compare next-day predictions with observed demand on chronological holdouts.", "∿", "#f6a4ce"],
    agent: ["Fulfillment agent", "Trace the source records behind each finding and proposed action.", "◇", "#92dfb4"]
  };
  const enabled = Object.keys(configs).filter(k => k === "bot" ? data.mcp?.bot : data[k]);
  let billingScenario = data.enterprise ? "enterprise" : "original";
  const billingReport = () => billingScenario === "enterprise" ? data.enterprise : data.sla;
  const tour = [
    ["sla", "A", "Start with Account A. Its overlapping outages count once. In Service-credit tiers, change 30 minutes to 433. Compare the estimated credits at the two tiers. Use reported downtime to reset."],
    ["bot", "2", "Ask about Account A and BOX-104 together. Show the two tool calls and the conflicting fulfillment evidence. The shared demo question does not imply a causal link."],
    ["mcp", "15", "Select the invalid account example. The server rejects it at the schema boundary and returns an error the client can handle."],
    ["autobuy", "1", "Compare the original purchase and its duplicate. The same request ID returns the prior decision, and the second delivery spends nothing."],
    ["kafka", "both", "Point out the difference between delivery count and unique event count. The replay can repeat messages safely because the sink checks the event ID."],
    ["inference", "zone_loss", "Run the local intent model on a question. Then compare 16 and 18 compact workers during zone loss. Then switch to normal operation. Both work normally, but only one meets the objective in both scenarios."]
  ].filter(([key]) => enabled.includes(key));
  let tourStep = -1;
  let page, choice;
  const selectedByPage = {};

  function panel(title, sub, html) {
    return `<section class="panel"><h2>${esc(title)}</h2><p class="sub">${esc(sub)}</p>${html}</section>`
  }

  function stats(values) {
    return `<div class="stats">${values.map(([name,value,note],i)=>`<div class="stat" style="--tone:${palette[i]}"><small>${esc(name)}</small><b>${esc(value)}</b><span>${esc(note)}</span></div>`).join("")}</div>`
  }

  function table(headers, rows) {
    return `<div class="scroll"><table><thead><tr>${headers.map(s=>`<th scope="col">${esc(s)}</th>`).join("")}</tr></thead><tbody>${rows.map(cells=>`<tr>${cells.map(v=>`<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
  }
  const grid = (a, b) => `<div class="grid">${a}${b}</div>`;
  const code = v => `<pre class="code">${esc(JSON.stringify(v,null,2))}</pre>`;

  function key(color, label) {
    return `<span><i style="--tone:${color}"></i>${esc(label)}</span>`
  }

  function bars(rows, peak, limit) {
    return rows.map(([name, v, label, color]) => `<div class="row"><label>${esc(name)}</label><div class="track"><div class="fill" style="--tone:${color};width:${Math.min(100,Math.max(0,v/peak*100))}%"></div>${limit===undefined?"":`<i class="rule" style="left:${limit/peak*100}%"></i>`}</div><strong>${esc(label)}</strong></div>`).join("")
  }

  function series(name, lines, xLabels, unit, ceiling) {
    const w = 630,
      h = 215,
      left = 51,
      right = 14,
      top = 17,
      bottom = 32;
    const max = ceiling || Math.max(1, ...lines.flatMap(l => l.values));
    const cw = w - left - right,
      ch = h - top - bottom;
    let shapes = "",
      labels = "";
    for (let i = 0; i <= 4; i++) {
      const y = top + ch * i / 4;
      shapes += `<line x1="${left}" y1="${y}" x2="${w-right}" y2="${y}" stroke="#354057" stroke-dasharray="3 5"/>`;
      labels += `<text x="${left-8}" y="${y+4}" text-anchor="end">${number(max*(4-i)/4,1)}</text>`;
    }
    for (const l of lines) {
      const coords = l.values.map((v, i) => `${(left+cw*i/Math.max(l.values.length-1,1)).toFixed(1)},${(top+ch*(1-v/max)).toFixed(1)}`);
      shapes += `<polygon points="${left},${top+ch} ${coords.join(" ")} ${w-right},${top+ch}" fill="${l.color}" opacity=".065"/><polyline points="${coords.join(" ")}" fill="none" stroke="${l.color}" stroke-width="2.4" stroke-linejoin="round"/>`;
    }
    xLabels.forEach((v, i) => {
      labels += `<text x="${left+cw*i/(xLabels.length-1)}" y="${h-8}" text-anchor="${i===0?"start":i===xLabels.length-1?"end":"middle"}">${esc(v)}</text>`
    });
    return `<svg class="plot" role="img" aria-label="${esc(name)}" viewBox="0 0 ${w} ${h}">${shapes}${labels}</svg><div class="legend">${lines.map(l=>key(l.color,l.name)).join("")}<span>${esc(unit)}</span></div>`;
  }
  const percent = n => `${number(n,3)}%`;

  function tierExplorer(rows) {
    return panel("Service-credit tiers", "Explore how each fictional contract converts downtime into a credit. Changes here affect the illustration only.", `<div class="tierInputs"><label>Contract <select id="tierAccount">${rows.map(r=>`<option value="${esc(r.account)}">Account ${esc(r.account)}</option>`).join("")}</select></label><label>Downtime (minutes) <input id="tierMinutes" type="number" min="0" max="${billingReport().period_minutes}" step="any"></label><button type="button" id="actualTier">Use reported downtime</button></div><div id="tierSummary" aria-live="polite"></div><div id="tierBands"></div>`);
  }

  function attachTiers() {
    const account = $("tierAccount");
    if (!account) return;
    const minutes = $("tierMinutes");
    const row = () => billingReport().accounts.find(r => r.account === account.value);

    function draw() {
      const r = row(),
        d = minutes.valueAsNumber;
      if (!Number.isFinite(d) || d < 0 || d > billingReport().period_minutes) {
        $("tierSummary").textContent = "Enter downtime within the reporting period.";
        $("tierBands").replaceChildren();
        return;
      }
      const tiers = r.credit_tiers;
      const applied = tiers.find(t => d > t.after_minutes);
      const rate = applied?.rate_pct ?? 0,
        credit = +(applied?.credit_usd ?? 0),
        gap = credit - r.issued_credit;
      const availability = (1 - d / billingReport().period_minutes) * 100;
      $("tierSummary").innerHTML = `<div class="tierResult"><strong>${esc(money(credit))}</strong><span>Estimated credit · ${number(rate)}% × ${money(r.fee)} monthly fee</span></div><p class="footnote">${number(availability,6)}% availability · ${money(r.issued_credit)} already issued · ${money(gap)} difference</p>`;
      const rows = [
        ["No credit", tiers.length ? `≥ ${percent(tiers[tiers.length-1].below_pct)}` : "All availability levels", "0%", "$0", applied ? "" : "Selected"]
      ];
      [...tiers].reverse().forEach((t, i, order) => rows.push([`Tier ${i+1}`, i === order.length - 1 ? `< ${percent(t.below_pct)}` : `≥ ${percent(order[i+1].below_pct)} and < ${percent(t.below_pct)}`, percent(t.rate_pct), money(t.credit_usd), t === applied ? "Selected" : ""]));
      $("tierBands").innerHTML = table(["Tier", "Availability band", "Rate", "Credit", "Scenario"], rows);
    }

    function reset() {
      minutes.value = row().downtime_min;
      draw();
    }
    account.onchange = reset;
    minutes.oninput = draw;
    $("actualTier").onclick = reset;
    reset();
  }

  /* GPU WORKFLOW */
  let releaseGPU = () => {};

  function sla() {
    const s = billingReport(),
      rows = s.accounts.filter(r => choice === "all" || r.account === choice);
    const sum = k => rows.reduce((a, r) => a + Number(r[k]), 0);
    const used = r => {
      const budget = s.period_minutes * (1 - r.target_pct / 100);
      return budget > 0 ? r.downtime_min / budget * 100 : null
    };
    const missed = rows.filter(r => r.availability_pct < r.target_pct).length;
    const peaks = rows.map(used).filter(v => v !== null);
    const budget = panel("Downtime budget consumed", "Actual downtime as a share of each contract’s allowance.", bars(rows.map((r, i) => [`Account ${r.account}`, used(r) ?? 0, used(r) === null ? "0 min allowed" : percent(used(r)), used(r) > 100 ? palette[2] : palette[i % 4]]), Math.max(150, ...peaks), 100) + `<div class="legend"><span><b class="dash"></b>100% contractual allowance</span></div>`);
    const cash = [
      ["Contribution", sum("contribution"), palette[0]],
      ["Cloud cost", sum("cloud_cost"), palette[1]],
      ["Issued credit", sum("issued_credit"), palette[2]]
    ];
    const flow = panel("Monthly fee breakdown", "Net billed less cloud cost gives the contribution.", `<div class="stack">${cash.map(([,v,c])=>`<i style="--tone:${c};width:${Math.max(0,v)/Math.max(1,sum("fee"))*100}%"></i>`).join("")}</div>` + table(["Component", "USD"], cash.map(([l, v]) => [l, money(v)])));
    return stats([
      ["Net billed", money(sum("net_billed")), money(sum("fee")) + " fees less " + money(sum("issued_credit")) + " issued credits"],
      ["Cloud cost", money(sum("cloud_cost")), "Direct and shared allocation"],
      ["Contribution", money(sum("contribution")), "After cloud costs"],
      ["Credit gap", money(sum("credit_gap")), `${missed} of ${rows.length} below target`]
    ]) + (data.gpu ? '<a class="gpuLaunch" href="#gpu"><strong>GPU hardware credits</strong><span>Play the monthly downtime workflow →</span></a>' : "") + grid(budget, flow) + tierExplorer(rows) + panel("Customer SLA ledger", "Availability, contractual targets, and credit reconciliation.", table(["Account", "Target", "Actual", "Downtime", "Monthly fee", "Estimated credit", "Issued credit", "Credit gap"], rows.map(r => [r.account, percent(r.target_pct), percent(r.availability_pct), `${r.downtime_min} min`, money(r.fee), money(r.estimated_credit), money(r.issued_credit), money(r.credit_gap)]))) + panel("Cloud cost allocation", "Shared cost is allocated by account usage. All amounts in USD.", table(["Account", "Net billed", "Direct cost", "Shared cost", "Total cloud cost", "Contribution"], rows.map(r => [r.account, money(r.net_billed), money(r.cloud_cost - r.shared_cost), money(r.shared_cost), money(r.cloud_cost), money(r.contribution)])));
  }

  function kafka() {
    const s = data.kafka;
    const regions = choice === "both" ? ["north", "south"] : [choice];
    return stats([
      ["Deliveries", number(s.deliveries), "Input messages"],
      ["Unique events", number(s.unique_events), "Deduplicated identities"],
      ["Repeated deliveries", number(s.deliveries - s.unique_events), "Replay-safe sink"],
      ["Detected spikes", s.true_positives, `${s.false_positives} false positives in the demo`]
    ]) + panel("Checkout failure rate", "Minute buckets from deduplicated events. The first 60 minutes form the historical baseline.", series("Failures by region and event minute", regions.map(r => ({
      name: r,
      color: r === "north" ? palette[0] : palette[2],
      values: s.rates[r]
    })), ["0", "30", "60", "90", "119 min"], "Failures (%)")) + panel("Detected windows", "The detector scores regions independently against their baselines.", table(["Region", "Event minute"], s.alerts.filter(([r]) => regions.includes(r)).map(([r, v]) => [r, v])));
  }

  function forecast() {
    const f = data.forecast[choice],
      m = f.metrics;
    return stats([
      ["Forecast error", percent(m.model_wape_pct), "Weighted absolute percentage error"],
      ["Baseline error", percent(m.weekly_baseline_wape_pct), "Same weekday last week"],
      ["Interval coverage", percent(m.interval_coverage_pct), "Nominal target: 90%"],
      ["Predictions", m.one_day_predictions, "Four chronological test windows"]
    ]) + panel("Observed vs. forecast demand", `Daily units for ${choice} across the held-out period.`, series("Observed and forecast daily unit sales", [{
      name: "Observed",
      color: palette[0],
      values: f.actual
    }, {
      name: "Forecast",
      color: palette[1],
      values: f.predicted
    }], ["Day 224", "252", "280", "308", "335"], "Units / day"));
  }

  function inputPanel(model) {
    return panel("Run local model inference", `A multinomial Naive Bayes model trained on ${model.training_examples} fictional questions suggests a read-only MCP tool.`, `<form id="intentForm"><label for="intentText">Question to classify</label><div class="formRow"><input id="intentText" maxlength="300" value="Why is my carrier pickup late?" required><button type="submit">Run inference →</button></div></form><div id="prediction" class="prediction" aria-live="polite"></div><p class="footnote">Tiny synthetic evaluation: ${model.holdout_correct} / ${model.holdout_total} held-out examples. Scores are model estimates. Choosing a tool here does not execute it.</p>`);
  }

  function attachInference() {
    const form = $("intentForm");
    if (!form) return;
    const model = data.intent;

    function classify() {
      const tokens = ($("intentText").value.toLowerCase().match(/[a-z]+/g) || []);
      const known = tokens.filter(t => Object.hasOwn(Object.values(model.weights)[0], t));
      if (!known.length) {
        $("prediction").textContent = "No recognized terms. Try a question about a shipment, a credit, or a purchase.";
        return;
      }
      const scores = Object.keys(model.prior).map(k => [k, model.prior[k] + known.reduce((sum, t) => sum + model.weights[k][t], 0)]).sort((a, b) => b[1] - a[1]);
      const denom = scores.reduce((sum, s) => sum + Math.exp(s[1] - scores[0][1]), 0);
      $("prediction").innerHTML = `<strong>${esc(scores[0][0])}</strong><span>Suggested tool · ${number(100/denom,1)}% model score</span><small>Matched terms: ${esc(known.join(", "))}</small>`;
    }
    form.onsubmit = e => {
      e.preventDefault();
      classify()
    };
    classify();
  }

  function inference() {
    const s = data.inference,
      c = s.candidates.find(v => v.id === s.selected),
      mode = choice;
    const label = mode === "zone_loss" ? "Zone-loss scenario" : "Normal operation";
    return stats([
      ["Synthetic requests", number(s.requests), "Same arrivals for every layout"],
      ["Layouts", s.candidates.length, "Two evenly sized zones"],
      ["Selected layout", s.selected, "Cheapest passing both scenarios"],
      ["Modeled cost", money(c.normal.hourly_usd), "USD per provisioned hour"]
    ]) + inputPanel(data.intent) + panel("Inference requests within deadline", `${label}. Each additional pair of workers adds one worker per zone.`, series("Percentage of requests served within deadline by worker count", ["compact", "fast"].map((shape, i) => ({
      name: shape,
      color: palette[i],
      values: s.candidates.filter(r => r.id.startsWith(shape)).map(r => r[mode].within_deadline * 100)
    })), ["2 workers", "24 workers"], "Within 1.5 seconds (%)", 100)) + panel("Capacity and tail latency", `Objective: ${percent(s.target*100)} within ${s.deadline_seconds} s. p95 is the latency at the 95th percentile. Prices and worker speeds are illustrative.`, table(["Layout", "Workers", "Within deadline", "p95 latency", "Hourly cost", "Meets objective"], s.candidates.map(r => [r.id, r.workers, percent(r[mode].within_deadline * 100), `${number(r[mode].p95_seconds,3)} s`, money(r[mode].hourly_usd), r[mode].within_deadline >= s.target ? "Yes" : "No"]))) + panel("OpenRouter search gateway", "Offline catalog evaluation. Ambiguous searches can opt into a free-model reranker in the local project.", table(["Check", "Result"], [
      ["Product matches", `${data.search.local_top1_correct} / ${data.search.in_catalog_cases}`],
      ["Correct abstentions", `${data.search.correct_abstentions} / ${data.search.out_of_catalog_cases}`]
    ]));
  }

  function agent() {
    const a = data.agent[+choice];
    return stats([
      ["Case", a.case, "Fictional fulfillment record"],
      ["Tool reads", a.trace.length, "Bounded to three sources"],
      ["Planner", "Local", "Deterministic demo"],
      ["Review", "Required", "Action remains a proposal"]
    ]) + grid(panel("Proposed action", a.finding.replaceAll("_", " "), `<p class="proposal">${esc(a.proposal)}</p>`), panel("Tool trace", "Read-only lookups in execution order.", table(["Tool", "Planner"], a.trace.map(t => [t.tool, t.planner])))) + panel("Source evidence", "Every returned fact includes a case-specific identifier.", table(["Source", "Event ID", "Value"], Object.entries(a.evidence).map(([k, v]) => [k, v.id, v.value ?? "Unavailable"])));
  }

  function mcp() {
    const s = data.mcp,
      r = s.calls[+choice],
      tool = s.tools.find(t => t.name === r.tool);
    return stats([
      ["Tools discovered", s.tools.length, "Read-only contracts"],
      ["Resources", s.resources.length, s.resources[0]],
      ["Recorded calls", s.calls.length, "Local SDK client and server"],
      ["Protocol", s.protocol, "Negotiated over stdio"]
    ]) + grid(panel("Tool request", tool.description, code({
      method: "tools/call",
      params: {
        name: r.tool,
        arguments: r.arguments
      }
    })), panel("Recorded result", r.error ? "Validation error returned by the server." : "Structured output returned by the server.", code(r.result))) + panel("Input schema", tool.name, code(tool.schema));
  }

  function bot() {
    const s = data.mcp.bot[+choice];
    return panel("Commerce Ops bot", "Recorded answers from the local MCP client. Each demo question has its own tool trace.", `<div class="bubble ask">${esc(s.question)}</div><div class="bubble reply">${esc(s.answer)}</div>`) + grid(panel("Tool calls", "The local rules-based planner discovers tools and issues up to three read-only calls.", table(["Tool", "Arguments", "Result"], s.steps.map(t => [t.tool, JSON.stringify(t.arguments), t.error ? "Rejected" : "Verified"]))), panel("Evidence returned", "Source references supplied with the successful calls.", s.steps.some(t => t.sources) ? table(["Tool", "Source"], s.steps.flatMap(t => (t.sources || []).map(v => [t.tool, v]))) : `<p class="proposal">No verified evidence for this request.</p>`)) + panel("Run the bot locally", "With the optional demo dependencies installed, this starts a fresh local MCP session.", `<pre class="code">${esc('python commerce_bot.py "'+s.question+'"')}</pre>`);
  }

  function autobuy() {
    const s = data.autobuy[+choice];
    return stats([
      ["Wallet before", money(s.before / 100), "Simulated USD"],
      ["Amount spent", money((s.before - s.after) / 100), "This request only"],
      ["Wallet after", money(s.after / 100), "After the policy decision"],
      ["Units remaining", s.stock, `SKU: ${s.sku}`]
    ]) + grid(panel("Purchase decision", s.label, `<p class="proposal">${esc(s.decision)}</p>` + table(["Constraint", "Value"], [
      ["Quantity", s.quantity],
      ["Listed price", money(s.price / 100)],
      ["Maximum unit price", money(s.limit / 100)],
      ["Request ID", s.key]
    ])), panel("Simulated wallet balance", "Each point follows a demo request in sequence.", series("Wallet balance after each demo request", [{
      name: "Wallet",
      color: palette[0],
      values: [data.autobuy[0].before / 100, ...data.autobuy.map(r => r.after / 100)]
    }], ["Start", "Request 3", "Request 6"], "Simulated USD"))) + panel("Purchase journal", "Replays and rejected requests leave the balance intact.", table(["Scenario", "Item", "Decision", "Debit", "Wallet after"], data.autobuy.map(r => [r.label, r.sku, r.decision, money((r.before - r.after) / 100), money(r.after / 100)])));
  }
  const renderers = {
    sla,
    gpu,
    kafka,
    forecast,
    inference,
    agent,
    mcp,
    bot,
    autobuy
  };

  function controls() {
    const options = (values) => values.map(([v, l]) => [String(v), l]);
    const s = data[page];
    switch (page) {
      case "sla":
        return ["Account", options([
          ["all", "All accounts"], ...s.accounts.map(r => [r.account, `Account ${r.account}`])
        ]), s.start ? `${s.start.slice(0,10)} to ${s.end.slice(0,10)} (exclusive) · UTC` : "Reporting period"];
      case "gpu":
        return ["Billing month", options(s.months.map((m,i)=>[i,m.month])), "Fictional GPU capacity SLA · USD"];
      case "kafka":
        return ["Region", options([
          ["both", "Both regions"],
          ["north", "North"],
          ["south", "South"]
        ]), "120 event minutes · seeded replay"];
      case "forecast":
        return ["Product", options(Object.keys(s).map(k => [k, k])), "112 held-out days per product"];
      case "inference":
        return ["Scenario", options([
          ["zone_loss", "One zone offline"],
          ["normal", "Both zones online"]
        ]), "Five-minute simulated traffic trace"];
      case "agent":
        return ["Order", options(s.map((r, i) => [i, r.case])), "Synthetic fulfillment cases"];
      case "mcp":
        return ["Tool call", options(s.calls.map((r, i) => [i, `${r.tool} · ${Object.values(r.arguments)[0]}${r.error?" (rejected)":""}`])), "Local stdio · recorded protocol session"];
      case "bot":
        return ["Question", options(data.mcp.bot.map((r, i) => [i, r.question])), "Recorded tool-assisted conversation"];
      case "autobuy":
        return ["Request", options(s.map((r, i) => [i, r.label])), "In-memory checkout · simulated funds"];
    }
  }

  function render() {
    releaseGPU();
    const [name, desc] = configs[page];
    const [label, options, period] = controls();
    if (!options.some(([k]) => k === choice)) choice = options[0][0];
    selectedByPage[page] = choice;
    $("crumb").textContent = name;
    $("title").textContent = name;
    $("description").textContent = desc;
    $("nav").innerHTML = enabled.map(k => `<a href="#${k}" ${k===page?'aria-current="page"':""}><span class="ico" aria-hidden="true" style="--accent:${configs[k][3]}">${configs[k][2]}</span>${esc(configs[k][0])}</a>`).join("");
    if (data.kafka) $("nav").insertAdjacentHTML("beforeend", '<a href="./gb300.html"><span class="ico" aria-hidden="true" style="--accent:#92dfb4">▦</span>GB300 · Jira lab</a><a href="./power-automate.html"><span class="ico" aria-hidden="true" style="--accent:#a4cbff">⇥</span>Power Automate</a>');
    $("controls").innerHTML = `<span class="period">${esc(period)}</span><label class="filter">${esc(label)}<select id="choose">${options.map(([k,v])=>`<option value="${esc(k)}"${k===choice?" selected":""}>${esc(v)}</option>`).join("")}</select></label>`;
    if (page === "sla" && data.enterprise) {
      $("choose").closest("label").insertAdjacentHTML("beforebegin", '<label class="filter">Billing scenario<select id="billingScenario"><option value="enterprise">Enterprise demo · 100×</option><option value="original">Original demo · 1×</option></select></label>');
      $("billingScenario").value = billingScenario;
      $("billingScenario").onchange = event => {
        billingScenario = event.target.value;
        render();
        $("billingScenario").focus();
      };
    }
    $("content").dataset.view = page;
    $("choose").onchange = e => {
      choice = e.target.value;
      render()
    };
    $("content").innerHTML = renderers[page]();
    if (page === "gpu" && data.kafka) {
      $("content").insertAdjacentHTML("afterbegin", '<a class="gpuLaunch" href="./gb300.html#node-impact"><strong>Simulate a GB300 node outage</strong><span>Choose one of 18 nodes and inspect its four GPUs →</span></a>');
    }
    attachInference();
    attachTiers();
    releaseGPU = mountGPU();
    $("tourPanel")?.remove();
    if (tourStep >= 0) {
      const t = document.createElement("section");
      t.className = "tourPanel";
      t.id = "tourPanel";
      t.innerHTML = `<div><strong>Walkthrough · ${tourStep+1} of ${tour.length}</strong><p>${esc(tour[tourStep][2])}</p></div><div class="tourActions"><button id="prev" ${tourStep===0?"disabled":""}>Back</button><button id="next">${tourStep===tour.length-1?"Finish":"Next →"}</button></div>`;
      $("controls").before(t);
      $("prev").onclick = () => goTour(tourStep - 1);
      $("next").onclick = () => goTour(tourStep + 1);
    }
    $("guide").textContent = tourStep >= 0 ? "Exit walkthrough" : "Guided demo →";
  }

  function goTour(n) {
    if (n >= tour.length || n < 0) {
      tourStep = -1;
      render();
      return
    }
    tourStep = n;
    page = tour[n][0];
    choice = tour[n][1];
    history.replaceState(null, "", "#" + page);
    render();
  }

  function route() {
    tourStep = -1;
    const key = location.hash.slice(1);
    page = enabled.includes(key) ? key : enabled[0];
    choice = selectedByPage[page];
    render();
  }
  const guide = document.createElement("button");
  guide.id = "guide";
  $("source").before(guide);
  guide.onclick = () => goTour(tourStep < 0 ? 0 : -1);
  window.addEventListener("hashchange", () => location.hash === "#walkthrough" ? goTour(0) : route());
  if (location.hash === "#walkthrough") {
    goTour(0)
  } else {
    route()
  }
})();
