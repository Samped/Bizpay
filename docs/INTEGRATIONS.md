# Integrations, export & developer surface

Bizpay is designed to sit beside ERP and finance systems. Today the console ships **on-chain rails + reconciliation exports + workspace integration stubs**. This document describes what exists, the intended enterprise integration model, and how to extend it.

## Integration architecture (target)

```mermaid
flowchart LR
  subgraph Bizpay["Bizpay"]
    UI["Operations console"]
    Chain["Aevum contracts"]
    Export["CSV export"]
    WH["Webhook dispatcher *future*"]
    API["Partner API *future*"]
  end

  subgraph External["Enterprise systems"]
    ERP["Odoo / ERPNext / NetSuite"]
    AP["AP automation"]
    HR["HRIS / payroll"]
    SIEM["SIEM / audit lake"]
  end

  ERP -->|"paymentRef · amounts · vendors"| UI
  UI --> Chain
  Chain --> Export
  Export --> ERP
  Chain -.-> WH
  WH -.-> AP & SIEM
  API -.-> ERP & HR
```

Items marked *future* are designed seams; Settings currently stores connector metadata and demo API keys in **browser localStorage** for product demos.

---

## Payment reference as the integration key

All rails mint a human `paymentRef` (e.g. `AGR-…`, `BPY-…`, `PRL-…`, `DST-…`) hashed on-chain to `bytes32`.

**ERP pattern**

1. Create AP bill / payroll batch in ERP → obtain or assign `paymentRef`.
2. Execute corresponding Bizpay rail with the **same** ref (or let Bizpay generate and write back).
3. On `Released` / `PayoutExecuted` / `Claimed`, update ERP status using Activity or webhook.
4. At period close, join ERP ledger to `/app/export` CSV on `paymentRef`.

```mermaid
sequenceDiagram
  participant ERP
  participant Bizpay
  participant Chain
  ERP->>Bizpay: Create payout intent + paymentRef
  Bizpay->>Chain: propose / create / fund / authorize
  Chain-->>Bizpay: Execution events
  Bizpay-->>ERP: Status sync paymentRef=PAID
  ERP->>Bizpay: Month-end CSV reconcile
```

---

## CSV export (shipped)

**Surface:** `/app/export`

| Export | Columns (high level) |
|---|---|
| Agreements | id, amount, status, buyer, supplier, approver, paymentRef, expiresAt |
| Payouts | id, amount, status, payee, paymentRef, requireDual |
| Payroll runs | id, total, claimed, recipients, status, paymentRef |
| Campaigns | id, token, total, claimed, funded, closed, endTime |

**Properties**

- Client-side generation via `readContract` loops — no server datastore required.
- Suitable for finance packs and spreadsheet reconciliation.
- For very large histories, prefer an indexer (see Architecture).

### Suggested reconciliation queries

- Unmatched ERP payments: ERP rows with `paymentRef` not in Bizpay export.
- Unmatched chain payments: Bizpay rows missing in ERP.
- Dual-control exceptions: payouts with `requireDual=true` and audit of two approvers via Activity.

---

## Activity feed (shipped)

**Surface:** `/app/activity`

Aggregates chunked logs across:

- Escrow agreement lifecycle events  
- Vault payout events  
- Batch run / claim events  
- Distributor campaign / claim / clawback events  

Each row links to explorer transactions when available. Use Activity as the **near-real-time audit stream**; use Export for **tabular close**.

---

## Settings → Integrations (stub)

**Surface:** `/app/settings` → Integrations

Supported connector **types** in the UI model:

| Provider | Intended use |
|---|---|
| `odoo` | Vendor bills ↔ agreements/payouts |
| `erpnext` | Purchase invoice / PE sync |
| `webhook` | Generic HTTPS callbacks |
| `custom` | Partner-specific adapters |

Stored fields (local): name, base URL, status (`connected` | `draft` | `error`), createdAt.

Also supports a workspace **webhook URL** string for demo configuration.

> These stubs do **not** currently push live events. They define the product shape for partner work.

### Recommended webhook event set (design)

| Event | When | Payload core |
|---|---|---|
| `agreement.created` | Escrow create | id, parties, amount, paymentRef |
| `agreement.funded` | Fund | id, amount, tx |
| `agreement.released` | Release | id, recipient, amount, tx |
| `payout.proposed` | Vault propose | id, payee, amount, paymentRef |
| `payout.authorized` | Auth / second | id, approver |
| `payout.executed` | Execute | id, payee, amount, tx |
| `payroll.authorized` | Run auth | runId, total, paymentRef |
| `payroll.claimed` | Claim | runId, account, amount |
| `campaign.claimed` | Dist claim | campaignId, account, amount |

Sign payloads with HMAC using a server-held secret (not the demo `bp_live_` browser keys).

---

## Settings → Developers (stub)

**Surface:** `/app/settings` → Developers

| Artifact | Purpose |
|---|---|
| Local API key mint (`bp_live_…`) | Demo Partner API credential shape |
| Contract address table | Escrow, registry, tUSD8, chain id, deploy block |

### Partner API sketch (future)

```http
POST /v1/payouts
Authorization: Bearer bp_live_xxx
Content-Type: application/json

{
  "rail": "vault",
  "org": "0x…",
  "payee": "0x…",
  "amount": "25.00",
  "paymentRef": "BPY-20261207-DEMO",
  "kind": "business"
}
```

Response would return `{ "payoutId": "12", "status": "proposed", "txHint": "…" }` and rely on the **user’s** or **org relayer’s** wallet for actual chain submission unless a custodial relayer is introduced (out of current scope).

---

## Invoice extraction API (shipped assistive)

**Route:** `POST /api/extract-invoice`

| Mode | Behavior |
|---|---|
| `OPENAI_API_KEY` set | LLM structured extraction |
| Otherwise | Deterministic demo parser |

**Security:** Output is advisory. Operators must confirm fields before any chain write. See [SECURITY.md](SECURITY.md).

Legacy `/api/auth/*` routes exist from earlier session experiments; the product login path is **Privy**.

---

## Wallet & identity integrations

| System | Role |
|---|---|
| Privy | Email OTP workspace login; embedded EVM wallet provisioning |
| RainbowKit / wagmi | Connect injected wallets; send transactions |
| WalletConnect | Optional via `NEXT_PUBLIC_WC_PROJECT_ID` |

Enterprise note: map Privy users → org wallets carefully. Chain roles are **address-based**, not email-based. A user who changes embedded wallets may need Roles re-grants.

---

## Data residency & privacy

| Data class | Storage | Notes |
|---|---|---|
| Balances, statuses, refs | Public chain | Pseudonymous addresses |
| Document contents | Off-chain only | Optional hash on escrow |
| Company profile | Browser localStorage | Not a system of record |
| Connector configs | Browser localStorage | Demo only |
| Extraction prompts/files | Server memory / provider | Avoid retaining; do not put on-chain |

---

## Implementation roadmap (integrations)

| Phase | Deliverable |
|---|---|
| **Now** | CSV export, Activity, Settings stubs, paymentRef discipline |
| **Next** | Signed webhooks from an indexer worker |
| **Next** | Read Partner API for statuses by paymentRef |
| **Later** | Odoo / ERPNext certified connectors |
| **Later** | Optional relayer + policy engine for semi-automated propose (still human authorize) |

---

## Related docs

- Product model: [PRODUCT.md](PRODUCT.md)
- Operator rails: [RAILS.md](RAILS.md)
- Security: [SECURITY.md](SECURITY.md)
- Operations: [OPERATIONS.md](OPERATIONS.md)
<!-- tune-11 -->
