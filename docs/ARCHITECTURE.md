# Architecture

Bizpay is a **monorepo** that pairs a Foundry contract suite with a Next.js operations console and a shared TypeScript kit for Aevum chain primitives.

## System context

```mermaid
C4Context
  title Bizpay system context
  Person(finance, "Finance operator", "Admin, payer, approver")
  Person(payee, "Payee / employee", "Accepts, claims, receives tUSD8")
  System(bizpay, "Bizpay", "Web console + smart contracts")
  System_Ext(privy, "Privy", "Email OTP + embedded wallet")
  System_Ext(aevum, "QDay Aevum", "EVM chain 44005 + tUSD8")
  System_Ext(erp, "ERP / finance systems", "CSV, webhooks, connectors")

  Rel(finance, bizpay, "Operates rails")
  Rel(payee, bizpay, "Accepts / claims")
  Rel(finance, privy, "Authenticates")
  Rel(bizpay, privy, "Session identity")
  Rel(bizpay, aevum, "Reads state · writes txs")
  Rel(bizpay, erp, "Export · webhook stubs")
```

## Logical architecture

```mermaid
flowchart TB
  subgraph Client["Browser"]
    UI["App routes · Dash shell · wagmi hooks"]
    Wallet["Injected / embedded wallet"]
  end

  subgraph Edge["Next.js"]
    Pages["App Router pages"]
    API["API routes<br/>extract-invoice · legacy auth"]
    Env["env.ts network config"]
  end

  subgraph Kit["@aevum-kit/aevum"]
    ABIs["Contract ABIs"]
    Chain["Aevum chain · RPC · explorer helpers"]
    Logs["getLogsChunked"]
  end

  subgraph ChainLayer["Aevum"]
    C1["BizpayEscrow"]
    C2["OrgVault"]
    C3["BatchPayout"]
    C4["TokenDistributor"]
    C5["ControlsRegistry"]
    C6["PayeeRegistry"]
    T["tUSD8"]
  end

  UI --> Pages
  Pages --> Wallet
  Wallet --> ChainLayer
  Pages --> Kit
  API --> Pages
  Kit --> ChainLayer
  C1 & C2 & C3 & C4 --> T
  C2 & C3 --> C5
  C1 & C2 --> C6
```

## Monorepo packages

| Path | Responsibility |
|---|---|
| `contracts/` | Solidity sources, Foundry tests, deploy script, Shanghai build |
| `packages/aevum` | Shared ABIs, enums, `TUSD8_*`, RPC/explorer helpers, chunked logs |
| `web/` | Product UI, Privy gate, RainbowKit connect, rail pages |
| `deployments/` | Local address snapshots |
| `tools/` | `check-shanghai.mjs` — rejects post-Shanghai opcodes |
| `examples/` | Legacy Checkout / EIP-3009 samples (starter kit heritage) |
| `fixtures/` | Demo invoice text for extraction demos |

## Deploy topology

```mermaid
flowchart TD
  Token{"tUSD8 code present?"}
  Token -->|yes Aevum/fork| TUSD8["Use canonical tUSD8"]
  Token -->|no · anvil 31337| Mock["Deploy MockUSD8 · mint deployer"]
  TUSD8 --> Reg["PayeeRegistry"]
  Mock --> Reg
  Reg --> Ctl["ControlsRegistry"]
  Ctl --> Esc["BizpayEscrow(token, registry)"]
  Esc --> Vault["OrgVault(token, controls, registry)"]
  Vault --> Batch["BatchPayout(token, controls)"]
  Batch --> Dist["TokenDistributor(owner=deployer)"]
```

Deployment is atomic per `Deploy.s.sol` broadcast. The web app points at addresses via `NEXT_PUBLIC_*` env vars and uses `NEXT_PUBLIC_DEPLOY_BLOCK_*` as the Activity indexer floor.

## Application architecture

### Auth & workspace gate

```mermaid
sequenceDiagram
  participant U as User
  participant Privy as Privy
  participant Shell as AppShell
  participant Store as Org profile localStorage
  participant App as /app/*

  U->>Privy: Email OTP
  Privy-->>Shell: authenticated user + wallet
  Shell->>Store: readOrgProfile(userId)
  alt onboarding incomplete
    Shell->>App: redirect /app/onboarding
  else ready
    Shell->>App: render nav + children
  end
```

- **Workspace identity** (company name, legal name, website) is stored client-side keyed by Privy user id.
- **Chain authority** is entirely wallet-based (roles on `OrgVault`, approver fields on escrow, etc.).
- Losing a browser profile does not lose on-chain funds or roles; it only loses UX metadata and local connector stubs.

### Network layer

- Primary product path targets **Aevum** (`44005`).
- wagmi + RainbowKit provide connect / switch / send.
- Reads use public RPC; writes are user-signed.
- `NetworkGate` blocks destructive UI when the wallet is on the wrong chain or contracts are unset.

### Data flow patterns

| Pattern | Used by | Notes |
|---|---|---|
| `useReadContract` | Balances, lists, detail | Source of truth is chain |
| `useWriteContract` + `waitForTransactionReceipt` | All mutations | UI status strings track wallet → mined |
| Client merkle build | Payroll, Distribute | Tree built in browser; root posted on-chain |
| Chunked `getLogs` | Activity | Respects Aevum 1000-block log window |
| CSV download | Export | Pure client assembly from readContract loops |

## Trust boundaries

```mermaid
flowchart LR
  subgraph Untrusted["Untrusted inputs"]
    CSV["CSV uploads"]
    Forms["Form fields"]
    Extract["AI extraction output"]
  end

  subgraph Soft["Soft trust — UX only"]
    Profile["Org profile"]
    Connectors["Connector stubs"]
    ApiKeys["Local API key prefixes"]
  end

  subgraph Hard["Hard trust — chain"]
    Caps["Controls"]
    Roles["Org roles"]
    SM["State machines"]
    Token["tUSD8 balances"]
  end

  Untrusted -->|must pass| Hard
  Soft -.->|never authorizes| Hard
  Extract -.->|never signs| Hard
```

## Frontend design system (ops console)

The authenticated app uses an Avenza-inspired enterprise shell:

- **Type:** Syne (display), DM Sans (UI), IBM Plex Mono (refs, addresses, meta)
- **Layout primitives:** `DashPage`, `DashHeader`, `DashPanel` for rail consistency
- **Overview:** home composition with KPIs, treasury panel, attention queue, rail shortcuts

Landing (`/`) is a separate dark marketing surface; the console is light paper / black accent.

## Scalability & operational constraints

| Constraint | Implication |
|---|---|
| `eth_getLogs` ≤ 1000 blocks | Activity uses chunked queries from deploy block |
| No public WS RPC | Polling / manual refresh rather than push sockets |
| Shanghai EVM | CI runs opcode checker after `forge build` |
| Merkle claims | Scale recipients without storing each address on-chain |
| Client-side export | Large orgs may need indexer / Partner API later |

## Future architecture seams (designed for, not all shipped)

- Server-side indexer materializing events into SQL for analytics
- Webhook dispatcher on Authorization / Released / Claimed
- ERPNext / Odoo connectors exchanging `paymentRef` + status
- Multi-approver policies beyond dual threshold (n-of-m)
- Token-policy expansion for multi-asset vaults

See [INTEGRATIONS.md](INTEGRATIONS.md) for the current stub surface.
<!-- tune-7 -->
