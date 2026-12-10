# Architecture

This folder is the technical reference behind the [project README](../../README.md). It has three parts:

1. **Agent overview diagrams**: one Excalidraw diagram per agent.
2. **Setup guides**: the interactive HTML runbooks for Shopify and WordPress.
3. **System design**: layers, contracts, deployment, and the safety model.

---

## 1. Agent overview diagrams (Excalidraw)

Each diagram is kept at overview level: the stages an agent runs, where a person approves, and which services it talks to. Code-level detail (classes, functions, files) stays in each agent's own README and architecture docs. The root README shows every diagram inline.

| Agent | Source | Rendered | Agent docs |
|---|---|---|---|
| Email Agent | [`email-agent.excalidraw`](excalidraw/email-agent.excalidraw) | [PNG](../assets/diagrams/email-agent.png) | [`agents/email_agent`](../../agents/email_agent/README.md) |
| Email Agent Premium | [`email-agent-premium.excalidraw`](excalidraw/email-agent-premium.excalidraw) | [PNG](../assets/diagrams/email-agent-premium.png) | [`agents/email_agent_premium`](../../agents/email_agent_premium/README.md) |
| WhatsApp Agent | [`whatsapp-agent.excalidraw`](excalidraw/whatsapp-agent.excalidraw) | [PNG](../assets/diagrams/whatsapp-agent.png) | [`agents/whatsapp_agent`](../../agents/whatsapp_agent/README.md) |
| WhatsApp Agent Premium | [`whatsapp-agent-premium.excalidraw`](excalidraw/whatsapp-agent-premium.excalidraw) | [PNG](../assets/diagrams/whatsapp-agent-premium.png) | [`agents/whatsapp_agent_premium`](../../agents/whatsapp_agent_premium/README.md) |
| Pinterest Agent | [`pinterest-agent.excalidraw`](excalidraw/pinterest-agent.excalidraw) | [PNG](../assets/diagrams/pinterest-agent.png) | [`agents/pinterest_agent`](../../agents/pinterest_agent/README.md) |
| Pinterest Agent Premium | [`pinterest-agent-premium.excalidraw`](excalidraw/pinterest-agent-premium.excalidraw) | [PNG](../assets/diagrams/pinterest-agent-premium.png) | [`agents/pinterest_agent_premium`](../../agents/pinterest_agent_premium/README.md) |
| SEO Agents | [`seo-agents.excalidraw`](excalidraw/seo-agents.excalidraw) | [PNG](../assets/diagrams/seo-agents.png) | [`agents/seo_agents`](../../agents/seo_agents/README.md) |
| Image Agent | [`image-agent.excalidraw`](excalidraw/image-agent.excalidraw) | [PNG](../assets/diagrams/image-agent.png) | [`agents/image_agent`](../../agents/image_agent/README.md) |

Colour key: green = input/output, blue = deterministic step, purple = AI step, dashed yellow = human approval, orange = external service.

To edit a diagram, open it at [excalidraw.com](https://excalidraw.com) (*Open → file*), save it back over the source, and re-render:

```bash
brew install librsvg                          # once: provides rsvg-convert
python3 scripts/docs/render_excalidraw.py     # every docs/architecture/excalidraw/*.excalidraw → docs/assets/diagrams/*.png
```

The renderer ([`scripts/docs/render_excalidraw.py`](../../scripts/docs/render_excalidraw.py)) needs no browser and no network. It draws the clean rectangles, arrows and text straight from the scene JSON.

---

## 2. Setup guides (HTML)

The CLI builds every client from one of four self-contained HTML guides. Each guide holds the client intake form, with a **Copy config** button whose output goes to `pbpaste | ./agency new`. It then lists every step in order, with a team view and a client view. [`scripts/agency/guide.py`](../../scripts/agency/guide.py) generates the guides from a shared template, so the content lives in one place.

| Guide | Platform | Tier | Open |
|---|---|---|---|
| [`docs/shopify-one-time.html`](../../docs/shopify-one-time.html) | Shopify (Hydrogen + Oxygen) | One-time | [rendered](https://htmlpreview.github.io/?https://github.com/lakshay-goyal/WebShifter/blob/main/docs/shopify-one-time.html) |
| [`docs/shopify-premium.html`](../../docs/shopify-premium.html) | Shopify (Hydrogen + Oxygen) | Premium | [rendered](https://htmlpreview.github.io/?https://github.com/lakshay-goyal/WebShifter/blob/main/docs/shopify-premium.html) |
| [`docs/wordpress-one-time.html`](../../docs/wordpress-one-time.html) | WordPress (Bedrock + WooCommerce) | One-time | [rendered](https://htmlpreview.github.io/?https://github.com/lakshay-goyal/WebShifter/blob/main/docs/wordpress-one-time.html) |
| [`docs/wordpress-premium.html`](../../docs/wordpress-premium.html) | WordPress (Bedrock + WooCommerce) | Premium | [rendered](https://htmlpreview.github.io/?https://github.com/lakshay-goyal/WebShifter/blob/main/docs/wordpress-premium.html) |
| [`agents/seo_agents/docs/seo-agents-analysis.html`](../../agents/seo_agents/docs/seo-agents-analysis.html) | SEO agent design analysis | n/a | [rendered](https://htmlpreview.github.io/?https://github.com/lakshay-goyal/WebShifter/blob/main/agents/seo_agents/docs/seo-agents-analysis.html) |

Locally, `open docs/shopify-one-time.html` opens a guide in your browser. The guides stay where the CLI expects them (`agency` reads `docs/<platform>-<tier>.html`), and this table links to them instead of keeping copies that could drift.

---

## 3. System design

### Layers

```mermaid
flowchart TB
    subgraph L1["Operator layer"]
        CLI["agency CLI (bash)<br/>one command per workflow step"]
        GUIDES["HTML guides<br/>intake form + runbook"]
        GEN["scripts/agency/gen.py<br/>intake files · deploy bundles · DNS"]
    end
    subgraph L2["Reasoning layer"]
        CC["Claude Code session<br/>one task per session"]
        SKILLS["Harness skills (24)<br/>ecom-* · seo-audit · seo-fix"]
    end
    subgraph L3["Deterministic layer"]
        HARNESS["Harness runtime (cli.py)<br/>15 checkpoints · fingerprints · approval gates"]
        KITS["Agent kits & CLIs<br/>validate · compile · simulate · export"]
        CONTRACTS["agents/contracts<br/>runtime profiles · golden vectors"]
    end
    subgraph L4["Product layer"]
        SHOP["Shopify boilerplate<br/>Hydrogen · admin app · plugins"]
        WP["WordPress boilerplate<br/>Bedrock · WooCommerce · modules"]
        SVC["Premium services<br/>Python · LangGraph · cron"]
    end
    GUIDES --> CLI --> CC
    CLI --> GEN
    CC --> SKILLS --> HARNESS
    CC --> KITS
    KITS --> CONTRACTS --> SHOP & WP
    HARNESS --> SHOP & WP
    SVC <--> SHOP & WP
```

Each layer has one job. The **reasoning layer** (the model) writes code and content but never approves its own work, commits, or sends anything. The **deterministic layer** checks everything the model writes: harness checkpoints, JSON schemas, golden vectors, and fingerprints that mark stale stages. The **product layer** runs the bundles the agents export without calling a model at runtime.

### Harness checkpoints and gates

```mermaid
flowchart LR
    explore --> intake --> research(["research"]) --> catalog --> scope --> marketplace --> scaffold
    scaffold --> concept(["concept ×3"]) -- "✍ concept: true" --> design
    design -- "✍ design: true" --> assets(["assets"]) --> adminmodel["admin-model"] --> plan
    plan --> test
    subgraph slice["per slice (task)"]
        test["test (red)"] --> implement["implement (green)"] --> review
    end
    review -- "next ready slice" --> test
    review --> vqa(["visual-qa ≤3 rounds"]) --> verify --> seo -- "validate-seo or ✍ waiver" --> release
```

Rectangles are the **15 `cli.py` checkpoint stages** (`STAGES` in `.agents/harness/cli.py`). Rounded nodes (research, concept, assets, visual-qa) are skills enforced by the gate after them. The full rules are in [`boilerplate/harness-src/harness/WORKFLOW.md`](../../boilerplate/harness-src/harness/WORKFLOW.md).

The harness tracks state in `context/state/run.json` inside each client repo. Every stage records the evidence file it wrote and that file's SHA-256. When an input changes (the catalog, design, plan, and so on), every stage that consumed it is marked **stale**, and `./agency status <slug>` names the next stage to run. Approvals marked ✍ live in one file per client, `approvals.json` at the client folder's root: the owner changes a gate from `false` to `true` and saves. `./agency approve <slug>` (also run before and after every `./agency step`) records each gate set to true next to the fingerprint of the work it covers and prints a table of every gate: approved, ready for review, not ready and why, or reset. If the approved work changes later, the gate goes back to `false` so it is reviewed again; setting `true` back to `false` withdraws an approval.

### Agents ↔ plugins contracts

```mermaid
flowchart LR
    subgraph agents["agents/ (authoring)"]
        EA["email_agent<br/>Node kit"]
        WA["whatsapp_agent<br/>Node kit"]
    end
    C["agents/contracts/<br/>runtime-profile.v2.json<br/>render-vectors.json<br/>conversation-vectors.json<br/>agent-event.schema.json"]
    subgraph plugins["Boilerplate runtimes"]
        TS["Shopify plugin<br/>TypeScript renderer/engine"]
        PHP["WordPress module<br/>PHP renderer/engine"]
    end
    EA -- "export-plugin → agency-email-bundle/v1" --> TS & PHP
    WA -- "export → whatsapp-runtime-bundle" --> TS & PHP
    C -- "sync.mjs (byte-identical copies, --check in CI)" --> TS & PHP
    EA -. "reference renderer must pass vectors" .-> C
    WA -. "simulator must pass 45 golden conversations" .-> C
```

One contract covers three implementations: the agent's JavaScript reference, the Shopify TypeScript runtime, and the WordPress PHP runtime. All three must pass the same golden vectors. `node agents/contracts/sync.mjs --check` exits 1 if a vendored copy drifts.

### Production topology (Shopify client)

```mermaid
flowchart TB
    U(("Shopper")) --> DNS["client-domain.com"]
    DNS -->|"A / CNAME"| OX["Shopify Oxygen<br/>Hydrogen storefront"]
    OX <--> SA["Shopify Admin + Storefront API"]
    subgraph VPS["Hostinger VPS · Ubuntu 24.04 · ufw 22/80/443"]
        CADDY["Caddy<br/>auto-HTTPS"]
        ADMIN["‹slug›-admin<br/>React Router app + SQLite · :base+1"]
        PIN["‹slug›-pinterest + scheduler · :base+2<br/>(one-time)"]
        EP["‹slug›-email-premium · :base+3<br/>(premium)"]
        WAP["‹slug›-wa-premium · :base+4<br/>(premium)"]
        PP["pin-premium (systemd/uv) · :base+5<br/>(premium)"]
        SCHED["‹slug›-scheduler<br/>node:24-slim loop"]
        CRON["/etc/cron.d/‹slug›-premium<br/>daily · weekly · monthly reviews"]
        BK["nightly SQLite backup (14 days)"]
    end
    DNS -->|"app. pinterest. email. whatsapp. pins."| CADDY
    CADDY --> ADMIN & PIN & EP & WAP & PP
    ADMIN <--> SA
    EP --> RESEND["Resend"]
    WAP --> META["Meta WhatsApp Cloud API"]
    PIN & PP --> PINAPI["Pinterest API v5"]
    EP & WAP --> LLM["OpenAI / OpenRouter<br/>(weekly + monthly only)"]
```

Several clients share one VPS: each takes its own `PORT_BASE` block, and every container binds to `127.0.0.1` behind Caddy. `./agency server <slug>` writes the whole bundle (`gen.py deploy` → `<client>/.env.deploy/`), rsyncs it, and runs `deploy.sh` over SSH. `./agency check <slug>` probes every domain and container.

**WordPress clients** run on a Hostinger VPS with Docker Compose (MariaDB 10.11 + a PHP 8.3 Apache image) behind Caddy, with `DISALLOW_FILE_MODS` turned on. One-time email and WhatsApp run inside WordPress. Pinterest, or the three premium services, run beside it. The WordPress guide covers the launch steps by hand.

### Safety model

| Rule | Where it is enforced |
|---|---|
| Model sessions never approve their own work or commit | `agency` step prompt; after every session the CLI undoes any `false` → `true` change in `approvals.json` and any approval record the session wrote |
| No send, publish or install without explicit approval | Premium agents: draft → immutable approval → outbox → policy recheck → submit. Pinterest: one approval per Pin. Marketplace: proposals only |
| Dry-run by default | Every agent's live mode is opt-in. `./agency … --dry-run` prints every command |
| Secrets never in git | `.env.client*` lives only in the client folder (gitignored), and `.env.client.generated` is written by the CLI |
| Facts carry evidence | Every business-profile fact has a source. Unknowns become questions in `context/questions.md`, never guesses |
| Unknown outcomes are held | WhatsApp and email submissions with an unknown result are never resent automatically |

### Agent-level architecture docs

- [`agents/email_agent_premium/ARCHITECTURE.md`](../../agents/email_agent_premium/ARCHITECTURE.md)
- [`agents/whatsapp_agent_premium/ARCHITECTURE.md`](../../agents/whatsapp_agent_premium/ARCHITECTURE.md) · [START_HERE](../../agents/whatsapp_agent_premium/START_HERE.md)
- [`agents/pinterest_agent/ARCHITECTURE.md`](../../agents/pinterest_agent/ARCHITECTURE.md) · [`agents/pinterest_agent_premium/ARCHITECTURE.md`](../../agents/pinterest_agent_premium/ARCHITECTURE.md)
- [`agents/seo_agents/docs/architecture/`](../../agents/seo_agents/docs/architecture/) (overview, execution flow, dependency rules)
- [`agents/email_agent/docs/PRD.md`](../../agents/email_agent/docs/PRD.md) · [`SKILLS_BLUEPRINT.md`](../../agents/email_agent/docs/SKILLS_BLUEPRINT.md)
- [`agents/contracts/README.md`](../../agents/contracts/README.md)
- [`docs/usage.md`](../../docs/usage.md) (creating a client from the boilerplates)
