# Product model

Bizpay is an **enterprise programmable payouts** product. It replaces ad-hoc wallet transfers and invoice-only workflows with four purpose-built **rails**, shared **policy**, and an operations console that finance teams can run day to day.

## Positioning

| Traditional | Bizpay |
|---|---|
| Spreadsheet + bank rail | On-chain state machine + tUSD8 settlement |
| Invoice OCR as “payment” | Extraction is optional assist; payment is a separate authorized act |
| Single “send tokens” button | Distinct rails for agreements, AP, payroll, campaigns |
| Offline approval email | On-chain approver / dual-approver roles |
| Opaque ops history | Indexed events, payment refs, CSV export |

**One-line pitch:** Programmable business payouts on Aevum — agreements, vendors, payroll, and distributions — with human authorization and contract enforcement.

## Product principles

1. **Rail clarity** — Choose the rail that matches commercial intent; do not overload escrow for payroll or vault for two-sided deals.
2. **Payment reference discipline** — Every material movement carries a stable `paymentRef` (human string → `bytes32` hash) for reconciliation.
3. **Policy before motion** — Caps, dual thresholds, batch limits, and allowlists are checked before value moves.
4. **Human gate** — No release, execute, or authorize without an entitled wallet signature.
5. **Off-chain privacy** — Documents and PII stay off-chain; the chain stores hashes, amounts, parties, and status.
6. **Auditability** — Activity feed and CSV export reconstruct finance narratives from events and contract state.

## Personas

| Persona | Goals | Primary surfaces |
|---|---|---|
| **Org admin / CFO** | Set policy, bootstrap roles, fund vault, oversee spend | Controls, Roles, Overview, Settings |
| **AP / payer** | Create agreements, propose vendor payouts, fund runs | Agreements, Payouts, Payroll, Distribute |
| **Approver** | Authorize release / payout / confirm policy exceptions | Authorize, payment detail, payout queue |
| **Counterparty / vendor** | Accept or decline escrow; receive funds | Inbox, payment detail, wallet |
| **Employee / recipient** | Claim merkle allocations | Payroll claim UI, Distribute claim UI |
| **Controller / auditor** | Reconstruct who paid whom, when, under which ref | Activity, Export, explorer links |
| **Developer / integrator** | Wire ERP / webhooks / Partner API stubs | Settings → Developers / Integrations |

## Capability map

```mermaid
mindmap
  root((Bizpay))
    Agreements
      Two-sided escrow
      Supplier accept
      Approver release
      Expiry refund
    Business payouts
      Org vault balance
      Propose authorize execute
      Dual approver
      Allowlist gate
    Payroll
      CSV recipients
      Merkle batch
      Fund authorize claim
      Close and refund
    Distribute
      Time-boxed campaign
      Merkle claims
      Clawback
    Policy
      Payment cap
      Rolling spend
      Dual threshold
      Max batch
      Token allowlist
    Identity
      Payee kinds
      Display name hash
      Org allowlist
    Operations
      Overview KPIs
      Activity feed
      CSV export
      Workspace settings
```

## Product model diagram (canonical)

```mermaid
flowchart LR
  subgraph Console["Bizpay operations console"]
    UI["Overview · Rails · Controls · Roles · Activity · Export"]
  end

  subgraph Identity["Identity"]
    PR["PayeeRegistry"]
  end

  subgraph Policy["Policy"]
    CR["ControlsRegistry"]
    EC["Escrow buyer controls"]
  end

  subgraph R1["Rail 1 — Agreements"]
    BE["BizpayEscrow"]
  end

  subgraph R2["Rail 2 — Business payouts"]
    OV["OrgVault"]
  end

  subgraph R3["Rail 3 — Payroll"]
    BP["BatchPayout"]
  end

  subgraph R4["Rail 4 — Distribute"]
    TD["TokenDistributor"]
  end

  T["tUSD8"]

  UI --> BE & OV & BP & TD & PR & CR
  BE --- EC
  BE --> PR
  OV --> PR & CR
  BP --> CR
  BE & OV & BP & TD --> T
```

## When to use which rail

| Business situation | Use | Why |
|---|---|---|
| Two parties must agree before money locks | **Agreements** | Supplier acceptance + escrow hold + explicit release |
| Org already trusts payee; needs AP workflow | **Business payouts** | Vault balance + propose/authorize/execute |
| Many employees, one payroll cycle | **Payroll** | Merkle batch, claimable leaves, close/refund |
| Rewards / grants / time-boxed airdrop | **Distribute** | Start/end window + clawback |
| Need org-wide dual control above $X | **Controls + Vault** | `dualApproverThreshold` |
| Need to block unknown wallets | **Payees allowlist** | `orgUsesAllowlist` + `setPayeeAllowed` |

## Payment reference model

Payment references are the **enterprise reconciliation key**.

| Layer | Form | Example |
|---|---|---|
| Human / ERP | Prefixed string | `AGR-20261207-A3F9`, `BPY-…`, `PRL-…`, `DST-…` |
| On-chain | `bytes32` | `keccak256(utf8(ref))` |
| Dedup fingerprint (escrow) | `keccak256(abi.encode(buyer, supplier, paymentRef, amount))` | Blocks double-booking |
| Dedup fingerprint (vault) | `keccak256(abi.encode(org, payee, paymentRef, amount))` | Blocks duplicate proposes |

**Rules of thumb**

- Generate refs in the UI; treat them as immutable once the object is created.
- Store the human string in ERP / CSV export; store the hash on-chain.
- Optional `documentHash` / `descriptionHash` on escrow bind off-chain artifacts without uploading files.

```mermaid
flowchart TD
  ERP["ERP / CSV / UI form"] -->|"human paymentRef"| App["Bizpay app"]
  App -->|"keccak256"| Chain["bytes32 paymentRef"]
  App -->|"optional hash"| Doc["documentHash / descriptionHash"]
  Chain --> FP["Fingerprint = parties + ref + amount"]
  FP -->|unique while active| Gate["Create / propose allowed"]
  FP -->|collision| Reject["DuplicatePayment"]
```

## Agreement lifecycle (product view)

```mermaid
stateDiagram-v2
  [*] --> AwaitingSupplier: Create
  AwaitingSupplier --> Accepted: Supplier accept
  AwaitingSupplier --> Declined: Supplier decline
  AwaitingSupplier --> Cancelled: Buyer cancel
  AwaitingSupplier --> Funded: Buyer fund
  Accepted --> Funded: Buyer fund
  Accepted --> Cancelled: Buyer cancel
  Funded --> Released: Approver authorizeAndRelease
  Funded --> Refunded: refundExpired
  Declined --> [*]
  Cancelled --> [*]
  Released --> [*]
  Refunded --> [*]
```

## Vault payout lifecycle (product view)

```mermaid
stateDiagram-v2
  [*] --> Proposed: proposePayout
  Proposed --> Authorized: authorizePayout
  Authorized --> Authorized: secondAuthorize optional
  Authorized --> Executed: executePayout
  Proposed --> Cancelled: cancel
  Authorized --> Cancelled: cancel
  Executed --> [*]
  Cancelled --> [*]
```

## Payroll run lifecycle (product view)

```mermaid
stateDiagram-v2
  [*] --> Created: createRun
  Created --> Funded: fundRun
  Created --> Cancelled: cancelUnfunded
  Funded --> Authorized: authorizeRun
  Authorized --> Authorized: claims
  Authorized --> Closed: closeAndRefund
  Cancelled --> [*]
  Closed --> [*]
```

## Distribution campaign lifecycle (product view)

```mermaid
stateDiagram-v2
  [*] --> Draft: createCampaign
  Draft --> Funded: fundCampaign
  Funded --> Live: within start/end
  Live --> Ended: past endTime
  Ended --> Closed: clawback
  Live --> Live: claims
```

## Console information architecture

```mermaid
flowchart TB
  subgraph Ops["Operations"]
    Overview
    Payouts
    Agreements
    Payroll
    Distribute
    Authorize
  end

  subgraph Finance["Finance"]
    Activity
    Controls
    Payees
    Roles
  end

  subgraph Workspace["Workspace"]
    Export
    Settings
  end

  Overview --> Payouts & Agreements & Payroll & Distribute & Authorize
  Authorize --> Agreements
  Controls --> Payouts & Payroll
  Payees --> Payouts
  Roles --> Payouts
  Activity --> Export
```

## Non-goals (current scope)

- Not a bank, custodian, or licensed money transmitter.
- Not production mainnet custody — Aevum **testnet** / local MockUSD8.
- Not automatic AI payment execution.
- Not a full ERP; connectors in Settings are workspace stubs for partner integration design.
- Not multi-token escrow by default (escrow/vault/batch bind to deployed settlement token; distributor can target an ERC-20 per campaign).

## Success metrics (product)

| Metric | Signal |
|---|---|
| Time-to-first payout | Onboarding → bootstrap → deposit → first execute |
| Authorization latency | Funded → Released / Proposed → Executed |
| Control coverage | Orgs with non-zero caps / dual threshold |
| Reconciliation freshness | Export CSV vs on-chain Activity parity |
| Claim completion | Payroll / campaign claimedAmount ÷ totalAmount |

## Related docs

- Architecture: [ARCHITECTURE.md](ARCHITECTURE.md)
- Contract detail: [CONTRACTS.md](CONTRACTS.md)
- Operator playbooks: [RAILS.md](RAILS.md)
