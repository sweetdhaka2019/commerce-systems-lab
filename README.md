# Commerce Systems Lab

[**Open the interactive dashboard →**](https://sweetdhaka2019.github.io/commerce-systems-lab/) · [**Start the guided demo →**](https://sweetdhaka2019.github.io/commerce-systems-lab/#walkthrough)

[![SLA and FinOps dashboard with three fictional customer contracts](dashboard-preview.png)](https://sweetdhaka2019.github.io/commerce-systems-lab/)

Engineering projects for a fictional online bookstore. Each starts with an operational decision, uses reproducible synthetic inputs, and includes a failure case. All prices, contracts, incidents, products and order records in this repository were invented for the lab.

| Project | Engineering question | Result from the included demo |
|---|---|---|
| [Power Automate incident review](https://sweetdhaka2019.github.io/commerce-systems-lab/power-automate.html) | How does a GPU outage become a reviewed impact record? | Run a simulated SharePoint trigger, inspect the calculation, approve or return the record, and replay a duplicate without a second notification. |
| [GB300 architecture and Jira incident lab](https://sweetdhaka2019.github.io/commerce-systems-lab/gb300.html) | Which hardware path failed, when did inference recover, and what capacity credit applies? | Explore the clickable rack and network tree, trace NVLink or leaf–spine hops, and replay three synthetic issues. Four reserved GPUs were unavailable for 45 minutes. |
| [Checkout event streaming](#checkout-event-streaming) | Can a Kafka consumer recover after its database write succeeds and its offset commit is interrupted? | 10,059 deliveries reconstructed 9,639 unique events across three partitions. |
| [Multi-SLA revenue and FinOps](#multi-sla-revenue-and-finops) | How do shared outages affect three customer contracts and the monthly billing ledger? | Two overlapping incidents produced 30 minutes for A, 20 for B and zero for C. |
| [Demand forecasting](#demand-forecasting) | Does a promotion-aware forecast beat the same weekday last week? | 9.64% weighted error versus 20.65% across 336 held-out forecasts. |
| [OpenRouter search and cloud capacity](#openrouter-search-and-cloud-capacity) | Which queries need a model, and how much serving capacity survives a zone outage? | Local retrieval passed 12 curated cases. A separate simulation compared 24 two-zone layouts. |
| [Fulfillment investigation agent](#fulfillment-investigation-agent) | Can a bounded agent explain a delay, cite its sources and stop for human review? | Six fictional cases cover shortages, missed pickups, missing evidence, conflicting events and completed orders. |

[Explore NVFP4 on the GB300](https://sweetdhaka2019.github.io/commerce-systems-lab/gb300.html?part=nvfp4#architecture) to inspect a 16-value block, its shared scale and the Tensor Core that uses the scaled inputs.

[Browse the GB300 tools and controllers](https://sweetdhaka2019.github.io/commerce-systems-lab/gb300.html#tools) for a searchable, source-linked guide to hardware management, GPU health, networking, communication libraries and workload scheduling.

## Run locally

Tested with Python 3.13. From the repository directory, create and activate a virtual environment, then run:

```sh
python -m pip install -r requirements.txt
python -m unittest discover -v
python finops.py --html finops-report.html
python checkout_stream.py
python forecast.py
python search_gateway.py --eval
python inference_planner.py
python fulfillment_agent.py --case BOX-102
```

These commands use local data and require no cloud account or model key. Open [the sample FinOps report](finops-report.html) locally to view the dashboard. GitHub also displays the figures in the table below.

## Checkout event streaming

[Kafka producer and consumer](kafka_demo.py) · [Event model and anomaly detector](checkout_stream.py)

```mermaid
flowchart LR
  P[Synthetic checkouts] --> K[Kafka topic: three partitions]
  K --> C[Consumer group]
  C --> S[SQLite transaction keyed by event ID]
  S --> O[Commit partition offsets]
  S --> W[Event-time minute windows]
  W --> A[Regional anomaly evaluation]
```

A consumer can restart between a database write and an offset commit. The consumer therefore persists each batch first. A stable event ID makes repeated deliveries safe. A duplicate with conflicting contents rolls back the whole batch. The broker supplies at-least-once delivery. The sink enforces one stored row per event identity.

**Reproduce the broker experiment.** Start a disposable local Apache Kafka broker using the [official image](https://kafka.apache.org/41/getting-started/docker/). In another terminal, run the client. Each run creates a unique test topic and SQLite file.

```sh
docker run --rm -p 127.0.0.1:9092:9092 apache/kafka:4.1.2
python kafka_demo.py --broker localhost:9092
```

In the reference run, 400 deliveries reached the database before the first consumer exited without committing offsets. Its replacement read 10,059 deliveries. The final store contained all 9,639 expected identities. The detector learned a separate baseline from 60 historical minutes per region using the median, median absolute deviation and a sample-size floor. On the following 120 region-minute windows it found all five injected spikes with zero false alerts. Those spikes were deliberately pronounced. Scoring uses completed replay windows. Continuous alerting would require a lateness policy. The single broker tests consumer recovery only.

## GPU hardware downtime and monthly credits

[Play the GPU hardware workflow](https://sweetdhaka2019.github.io/commerce-systems-lab/#gpu). Select April and press **Play**. Two four-GPU nodes show how workload checks distinguish a redundant power alert from confirmed downtime. Watch overlapping incidents count each affected GPU once, then switch to May to see the other half of the month-end outage.

The fictional contract measures lost GPU-minutes against the full monthly allocation. In April, 1,080 lost out of 345,600 eligible GPU-minutes gives 99.6875% availability. The 2% tier on the $40,000 eligible hardware fee produces an $800 estimate. The fictional issued amount is $500, leaving a $300 difference to review. May has 120 lost GPU-minutes and meets the 99.95% target. The animation compresses the displayed intervals and skips event-free time. [Calculation and synthetic events](gpu_credit.py)

## Multi-SLA revenue and FinOps

[Contract ledger](finops.py) · [Uptime calculator](uptime.py) · [Fictional contract terms](contracts.json) · [Incident fixture](incidents.csv)

Each service-level agreement (SLA) selects its covered services, availability target and credit bands. Intervals are clipped to the reporting month, converted to UTC and merged within each account. A credit band triggers only **below** its threshold. Shared platform costs follow usage weights; fractional cents are assigned by largest remainder so the total reconciles.

| April 2025 · USD | A | B | C | Total |
|---|---:|---:|---:|---:|
| Monthly fee | 12,000 | 6,500 | 4,500 | 23,000 |
| Estimated credit | 240 | 0 | 0 | 240 |
| Credit already issued | 90 | 0 | 0 | 90 |
| Net billed | 11,910 | 6,500 | 4,500 | 22,910 |
| Direct and allocated cloud cost | 2,880 | 1,690 | 960 | 5,530 |
| Contribution after cloud cost | 9,030 | 4,810 | 3,540 | 17,380 |

In the [interactive credit-tier explorer](https://sweetdhaka2019.github.io/commerce-systems-lab/#sla), 30 minutes for A produces a 2% credit on $12,000. Exactly 432 minutes gives 99.00% availability and stays in the 2% band. At 433 minutes, availability falls below 99.00%, triggering an 8% credit of $960.

Account A has a $150 difference between estimated and issued credits. The ledger deducts only issued credits when calculating net billed. Contribution covers the cost categories present in the fixture. Financial operations (FinOps) here means allocating platform spend to the services that consumed it. The figures illustrate billing economics; recognized revenue and accounting entries require a separate policy.

## Demand forecasting

[Forecast model and evaluation](forecast.py)

Three product series contain weekly patterns, planned promotions, trend and random variation. A ridge regression model learns from calendar features, the published promotion schedule and past unit sales. Four expanding time splits each contain 28 one-day-ahead forecasts per product. The model is frozen within each split, while yesterday's actual sales become available before the next prediction. Feature scaling uses the training period only.

A 35-day chronological calibration set determines the width of a nominal 90% prediction interval. Across the 336 predictions, observed coverage was 88.39%. The average interval spanned 27.88 units. The model's 9.64% weighted absolute percentage error measures total absolute error divided by total observed units. The weekly baseline scored 20.65%. A leakage test changes the current and future observations and verifies that today's prediction stays fixed. Synthetic promotion signals are known in advance; a real pilot would need to verify that assumption.

## OpenRouter search and cloud capacity

[Search gateway](search_gateway.py) · [Inference simulator](inference_planner.py) · [Evidence-based review](openrouter_review.py)

The gateway ranks an eight-product catalog using BM25, a lexical ranking method that weights uncommon query terms and adjusts for document length. It handles clear matches locally, abstains on zero matches and optionally sends an ambiguous shortlist to OpenRouter. The model can select only a retrieved ID or abstain. A timeout, invalid response or invented product falls back to the local ranking. The small local evaluation includes eight product matches and four out-of-catalog queries. It checks behavior on a curated fixture; it does not measure general search accuracy.

```sh
python search_gateway.py "travel hiking notebook"
python search_gateway.py --eval
python inference_planner.py --all
python openrouter_review.py
```

The planner asks a separate deployment question: **If this shop hosted inference itself, which fixed fleet could withstand losing one of two zones?** It replays the same 2,500 synthetic arrivals for each candidate using first-available-worker scheduling. The target is 99% of requests within 1.5 seconds in both normal operation and a full-trace zone loss.

| Layout | Assumed USD/hour | Requests inside deadline during zone loss | Zone-loss p95 latency |
|---|---:|---:|---:|
| 16 compact workers | 11.52 | 83.04% | 1.932 s |
| 18 compact workers | 12.96 | 100% | 0.940 s |
| 10 fast workers | 15.50 | 100% | 0.493 s |

The selected 18-worker layout is the lowest-cost feasible candidate on this trace. Rates and worker speeds are fictional. The simulator assumes warm replicas, immediate failover, no batching and full provisioned cost during zone loss. Its figures are independent of OpenRouter's pricing and performance.

**Optional live model path.** Supply a personal `OPENROUTER_API_KEY` through your environment and explicitly pass `--live` to the gateway, evidence review or fulfillment agent. Each client uses the [OpenRouter chat API](https://openrouter.ai/docs/api/reference/overview) with `openrouter/free`, a timeout and bounded output. Availability depends on the provider. The reference evaluation used local execution and injected model responses. The evidence review permits the model to order verified observations; cost, latency and capacity decisions come from the simulator.

## Fulfillment investigation agent

[Agent and local approval store](fulfillment_agent.py) · [Evaluation cases](test_agents.py)

A fulfillment supervisor needs a defensible next action when warehouse, carrier and order records disagree. The agent chooses from three read-only tools. Every observation carries an order-specific source ID. A deterministic decision policy translates the observations into a finding or escalation. A maximum of three calls bounds each investigation. An optional model can choose the next tool; invalid proposals fall back to the local planner.

```mermaid
flowchart LR
  Q[Order ID] --> P[Plan next lookup]
  P --> T[Read a permitted source]
  T --> D{Enough evidence?}
  D -->|Another source available| P
  D -->|Resolved or exhausted| R[Draft with source IDs]
  R --> H[Human reviews draft]
  H --> L[Record local approval]
```

Try `python fulfillment_agent.py --case BOX-102` for a missed pickup or `--case BOX-104` for conflicting observations. Re-running a case preserves approval when the reviewed evidence and proposed action are unchanged. To record a local review decision, use `python fulfillment_agent.py --approve DRAFT_ID` with the printed ID. Approval changes only the demo ledger. No shipment is modified. A real deployment would need authenticated reviewers, source freshness guarantees and integrations with the customer's fulfillment tools.

## Verification

The regression suite covers interval boundaries, monthly credit bands, cent-level allocation, crash-safe replay behavior, forecast leakage, zone loss, model timeouts, invented IDs, evidence conflicts and repeated approvals. The real-broker experiment is a separate integration check invoked with `kafka_demo.py`. All reported results use the default seeds. Change the seed on the forecasting, offline streaming or capacity demos to examine sensitivity.


## Demo desk

The [dashboard](https://sweetdhaka2019.github.io/commerce-systems-lab/) runs entirely in the browser. Choose **Guided demo** for a six-stop screen-share. The public site renders reproducible snapshots. The intent classifier performs fresh inference on the visitor’s text in the browser.

| Demo | What to show |
|---|---|
| [Commerce Ops bot](https://sweetdhaka2019.github.io/commerce-systems-lab/#bot) | A bounded rules-based planner discovers local MCP tools. Inspect a question that requires two tools, the evidence used, and the outcome for an invalid account. |
| [MCP console](https://sweetdhaka2019.github.io/commerce-systems-lab/#mcp) | Inspect the arguments, structured response and discovered input schema from a recorded SDK client/server session. The server uses standard input/output and exposes three read-only tools and a catalog resource. |
| [Auto-buy simulator](https://sweetdhaka2019.github.io/commerce-systems-lab/#autobuy) | Replay a purchase, a duplicate, a changed payload, a price-limit failure, insufficient stock, and a budget rejection. A SQLite transaction reserves inventory and budget together. The demo uses an in-memory wallet. |
| [Model inference](https://sweetdhaka2019.github.io/commerce-systems-lab/#inference) | Type a question and inspect a local model’s suggested tool. Then compare serving layouts on a separate synthetic traffic trace during a full-zone outage. |

### Reproduce the dashboard and MCP session

```sh
python -m pip install -r requirements-demo.txt
python record_mcp.py
python commerce_bot.py "Review account A and BOX-104 together."
python dashboard.py
python -m unittest discover -v
```

Open `index.html` in a browser. The standalone SLA report is generated with `python finops.py --html finops-report.html`. The local bot makes fresh calls over stdio. The web console replays sanitized synthetic results. The browser classifier and rules-based bot planner are separate demonstrations.

### GitLab CI/CD

The included [.gitlab-ci.yml](.gitlab-ci.yml) runs the regression tests, starts a local MCP session and validates its recorded calls. The build job consumes that recording and produces a portable `public/index.html` pipeline artifact. A GitLab runner can execute both jobs without application credentials. The personal public showcase is hosted on GitHub Pages.
