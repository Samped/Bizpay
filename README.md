# Bizpay

**Enterprise programmable payouts on [QDay Aevum](https://qday.io).**

Bizpay is an on-chain operating system for business money movement: **agreements (escrow)**, **vendor payouts**, **employee payroll**, and **token distributions**. Settlement uses **tUSD8** on Aevum testnet (chain `44005`). Humans authorize; smart contracts enforce. AI never moves funds.

| | |
|---|---|
| **Network** | QDay Aevum testnet · Chain ID `44005` |
| **Settlement asset** | tUSD8 `0x456569838f1d43009A91ebA4263147Afd7233483` (6 decimals) |
| **Gas** | tQDAY · [Faucet](https://faucet.qday.info) |
| **Explorer** | [explorer-test.qday.info](https://explorer-test.qday.info) |
| **License** | MIT · see [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md) |

Built on [QDay Aevum](https://qday.io) primitives (chain config, Shanghai checks, chunked logs). Settlement is tUSD8; value moves only through Bizpay’s enterprise rails.

---

## Why Bizpay

Finance teams need programmable rails that are:

1. **Auditable** — every propose / authorize / release / claim emits on-chain events with a stable `paymentRef`.
2. **Controlled** — per-payment caps, rolling spend, dual-approver thresholds, batch size limits, optional payee allowlists.
3. **Separated by intent** — escrow for two-sided deals, vault for vendor AP, merkle batch for payroll, campaigns for distributions.
4. **Human-gated** — no agent, script, or “AI CFO” can release value without an authorized wallet signature.

---

## Product model

Bizpay is organized as four **payout rails** plus shared **policy & identity** services.

```mermaid
flowchart TB
  subgraph Actors["Actors"]
    Org["Org treasury / admin"]
    Approver["Approver(s)"]
    Counterparty["Counterparty / vendor"]
    Employee["Employee / recipient"]
  end

  subgraph Policy["Shared policy & identity"]
    Controls["ControlsRegistry<br/>caps · dual threshold · batch size · token allowlist"]
    Registry["PayeeRegistry<br/>Vendor · Employee · Recipient · org allowlist"]
  end

  subgraph Rails["Payout rails"]
    Escrow["BizpayEscrow<br/>Two-sided agreements"]
    Vault["OrgVault<br/>Business payouts"]
    Batch["BatchPayout<br/>Merkle payroll"]
    Dist["TokenDistributor<br/>Campaign claims"]
  end

  Asset["tUSD8 settlement"]

  Org --> Escrow
  Org --> Vault
  Org --> Batch
  Org --> Dist
  Approver --> Escrow
  Approver --> Vault
  Counterparty --> Escrow
  Counterparty --> Vault
  Employee --> Batch
  Employee --> Dist

  Escrow --> Registry
  Vault --> Registry
  Vault --> Controls
  Batch --> Controls

  Escrow --> Asset
  Vault --> Asset
  Batch --> Asset
  Dist --> Asset
```

### Rail summary

| Rail | Contract | Intent | Authorization model |
|---|---|---|---|
| **Agreements** | `BizpayEscrow` | Two-sided commercial escrow | Buyer creates & funds → designated approver releases (counterparty accept optional) |
| **Business payouts** | `OrgVault` | Direct AP / vendor pay from org balance | Propose → authorize (+ optional second) → execute |
| **Payroll** | `BatchPayout` | Employee batch via Merkle tree | Create → fund → org authorize → claim |
| **Distribute** | `TokenDistributor` | Time-boxed token campaigns | Create → fund → claim window → clawback |

Detailed diagrams, state machines, and role matrices live in **[docs/PRODUCT.md](docs/PRODUCT.md)** and **[docs/CONTRACTS.md](docs/CONTRACTS.md)**.

### End-to-end value flow

```mermaid
sequenceDiagram
  participant Human as Finance human
  participant App as Bizpay web
  participant Chain as Aevum contracts
  participant Token as tUSD8

  Human->>App: Draft payout / agreement / payroll
  App->>App: Generate paymentRef · hash document (optional)
  Human->>Chain: Sign create / propose / createRun
  Note over Chain: Caps · fingerprints · allowlists checked
  Human->>Token: Approve spend (when funding)
  Human->>Chain: Fund / deposit
  Human->>Chain: Authorize (approver wallet)
  Chain->>Token: Transfer to payee / claimant
  Chain-->>App: Events → Activity · Export · Explorer
```

---

## Deployed Aevum stack

Addresses from the current Aevum deploy (deploy block **5128959**):

| Contract | Address |
|---|---|
| PayeeRegistry | `0x4C91155bE6706CF68CB1C0C2527b1fBeaBBc27B3` |
| ControlsRegistry | `0xEcd5F13CaF2Bd8cFAB391376e916f8B046Aed71a` |
| BizpayEscrow | `0x0E19A81F3bBA510D4a979aA28F6914d5a7032918` |
| OrgVault | `0xc3Ad051cd8c68F3a21068e51755307dcAa303de1` |
| BatchPayout | `0x4b8B8E828b1395b3301F86c610AdDe8Bb42f888E` |
| TokenDistributor | `0xE574A3E17C7Cde6487787F532d551BDa36F05ef7` |

Configure these via `web/.env.local` (see `web/.env.example`).

---

## Repository layout

```
Bizpay/
├── contracts/          Foundry: escrow, vault, batch, distributor, registries
├── packages/aevum/     Shared ABIs, chain config, helpers (@aevum-kit/aevum)
├── web/                Next.js operations console (Privy + wagmi)
├── deployments/        Local deploy address snapshot
├── tools/              Shanghai opcode safety check
└── docs/               Enterprise documentation suite
```

---

## Quickstart

**Requirements:** Node 22+, [pnpm](https://pnpm.io), [Foundry](https://book.getfoundry.sh).

```bash
pnpm install
make build
make test
```

### Local anvil demo

```bash
# Terminal 1
make anvil

# Terminal 2
make deploy-local   # prints all six contract addresses + MockUSD8
```

Copy addresses into `web/.env.local`, then:

```bash
make mint TO=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 ESCROW=<escrow> AMOUNT=100
make dev
```

Open http://localhost:3000 — connect Anvil account #0.

### Aevum testnet

```bash
# Fund deployer from https://faucet.qday.info
make deploy-aevum   # PRIVATE_KEY in contracts/.env, or ACCOUNT=<keystore>
```

Set in `web/.env.local`:

```bash
NEXT_PUBLIC_NETWORKS=aevum
NEXT_PUBLIC_ESCROW_AEVUM=0x0E19A81F3bBA510D4a979aA28F6914d5a7032918
NEXT_PUBLIC_REGISTRY_AEVUM=0x4C91155bE6706CF68CB1C0C2527b1fBeaBBc27B3
NEXT_PUBLIC_CONTROLS_AEVUM=0xEcd5F13CaF2Bd8cFAB391376e916f8B046Aed71a
NEXT_PUBLIC_VAULT_AEVUM=0xc3Ad051cd8c68F3a21068e51755307dcAa303de1
NEXT_PUBLIC_BATCH_AEVUM=0x4b8B8E828b1395b3301F86c610AdDe8Bb42f888E
NEXT_PUBLIC_DISTRIBUTOR_AEVUM=0xE574A3E17C7Cde6487787F532d551BDa36F05ef7
NEXT_PUBLIC_DEPLOY_BLOCK_AEVUM=5128959
NEXT_PUBLIC_PRIVY_APP_ID=...
PRIVY_APP_SECRET=...
```

Full environment and ops runbooks: **[docs/OPERATIONS.md](docs/OPERATIONS.md)**.

---

## Application map

| Surface | Path | Purpose |
|---|---|---|
| Landing | `/` | Product narrative |
| Start / Connect | `/start`, `/connect` | Privy email OTP |
| Overview | `/app` | Treasury KPIs, attention queue, rail shortcuts |
| Agreements | `/app/agreements`, `/app/payments/[id]` | Escrow lifecycle |
| Payouts | `/app/payouts` | Org vault AP |
| Payroll | `/app/payroll` | Merkle employee runs |
| Distribute | `/app/distribute` | Token campaigns |
| Authorize | `/app/approvals` | Human authorization queue |
| Controls / Roles / Payees | `/app/controls`, `/app/roles`, `/app/payees` | Policy & access |
| Activity / Export | `/app/activity`, `/app/export` | Audit feed & CSV reconciliation |
| Docs | `/app/docs` | In-app enterprise handbook (product → integrations) |
| Settings | `/app/settings` | Workspace, connectors, developer keys |

---

## Security posture (summary)

| Principle | Implementation |
|---|---|
| Humans authorize | Release / execute / authorizeRun require explicit wallet roles |
| Contracts enforce | Caps, fingerprints, allowlists, expiry refunds, reentrancy guards, SafeERC20 |
| AI is assistive only | Optional invoice field extraction; never signs, never holds keys, never releases |
| Off-chain privacy | Documents stay off-chain; on-chain stores hashes + payment refs |
| Prototype scope | Testnet / MockUSD8 — not production custody |

Deep dive: **[docs/SECURITY.md](docs/SECURITY.md)**.

---

## Documentation

| Document | Contents |
|---|---|
| [docs/README.md](docs/README.md) | Documentation index |
| [docs/PRODUCT.md](docs/PRODUCT.md) | Product model, personas, rail diagrams, payment refs |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture & data flows |
| [docs/CONTRACTS.md](docs/CONTRACTS.md) | Contract-by-contract reference & state machines |
| [docs/RAILS.md](docs/RAILS.md) | Operator playbooks per rail |
| [docs/SECURITY.md](docs/SECURITY.md) | Threat model, controls, AI boundary |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Deploy, env, Makefile, monitoring |
| [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) | Export, webhooks, ERP connectors, Partner API |
| **In-app** | Same docs in the console at [`/app/docs`](http://localhost:3000/app/docs) |

---

## Stack

- **Contracts:** Foundry · Solidity 0.8.24 · Shanghai EVM · OpenZeppelin SafeERC20 + ReentrancyGuard + AccessControl + MerkleProof
- **App:** Next.js · wagmi/viem · RainbowKit · Privy (email OTP + embedded wallet)
- **Shared kit:** `@aevum-kit/aevum` ABIs and Aevum chain helpers

---

## Hackathon

[Aevum Builder Challenge #1](https://dorahacks.io/hackathon/qday/detail) · Chain ID `44005` · tUSD8 `0x456569838f1d43009A91ebA4263147Afd7233483`

---

## License

MIT. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).
