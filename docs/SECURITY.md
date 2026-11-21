# Security model

Bizpay’s security posture is built around a single non-negotiable rule:

> **Humans authorize. Contracts enforce. AI never moves funds.**

This document expands that rule into trust boundaries, controls, threat considerations, and operational guidance for an enterprise evaluation of the current **testnet / prototype** system.

## Scope disclaimer

| In scope (today) | Out of scope (today) |
|---|---|
| On-chain authorization & spend controls | Licensed custody / banking |
| Role separation on OrgVault | Formal audit attestation |
| Fingerprint dedup, expiry refunds | Mainnet production SLAs |
| Assistive AI extraction without signing power | Guaranteed privacy of localStorage workspace data |
| OpenZeppelin battle-tested primitives | Bug bounty program |

Treat Aevum deployments and MockUSD8 local stacks as **non-production**. Do not place real customer funds or mainnet assets under these contracts without independent audit and ops hardening.

---

## Trust model

```mermaid
flowchart TB
  subgraph L0["L0 — Cryptographic truth"]
    Keys["Wallet private keys / MPC / hardware"]
    Chain["Aevum state + tUSD8 balances"]
  end

  subgraph L1["L1 — Contract policy"]
    Roles["Org roles · agreement approver fields"]
    Caps["Payment/spend caps · dual threshold · batch size"]
    SM["State machines · fingerprints · allowlists"]
  end

  subgraph L2["L2 — Application"]
    UI["Bizpay console"]
    Privy["Privy email identity"]
    Local["Org profile · connectors · API key stubs"]
  end

  subgraph L3["L3 — Assistive"]
    AI["Invoice extraction LLM"]
  end

  L3 -.->|suggestions only| L2
  L2 -->|builds txs| L1
  L1 -->|moves value only after auth| L0
```

**Elevation rule:** Nothing in L2/L3 can move value without an L0 signature that satisfies L1.

---

## Authorization matrix

| Action | Required authority | Contract gate |
|---|---|---|
| Create agreement | Buyer wallet | `createAgreement` |
| Accept / decline | Supplier | status + role checks |
| Fund escrow | Buyer | Accepted + caps + allowance |
| Release escrow | Approver | Funded + optional registry |
| Bootstrap org | `msg.sender == org` | `bootstrapOrg` |
| Propose payout | Org PAYER | controls + allowlist + fingerprint |
| Authorize payout | Org APPROVER | Proposed |
| Second authorize | Different APPROVER | dual required |
| Execute payout | APPROVER or PAYER | Authorized (+ dual satisfied) |
| Create/fund payroll | Org | controls on create/fund |
| Authorize payroll | Org wallet | `authorizeRun` |
| Claim payroll/campaign | Claimant + proof | merkle + status/window |
| Set controls | Org (registry) / buyer (escrow) | setter functions |
| Pause distributor | Owner | Ownable |

---

## Control objectives → mechanisms

| Control objective | Mechanism |
|---|---|
| Prevent runaway single payment | `paymentCap` |
| Prevent runaway period spend | `spendCap` + `spendPeriod` + consume/restore |
| Segregation of duties | Distinct approver; dual threshold; vault roles |
| Prevent payee spoofing | PayeeRegistry + org allowlist |
| Prevent double pay | Fingerprints on escrow & vault |
| Prevent stuck capital | Escrow expiry refund; batch close; campaign clawback |
| Prevent reentrancy / weird ERC20 | `ReentrancyGuard` + `SafeERC20` |
| Prevent AI autonomous pay | No keys; no authorize endpoints; prompt + product policy |
| Preserve off-chain confidentiality | Hash-only document binding |

---

## AI boundary

### What AI may do

- Parse invoice-like text into **suggested** fields (amount, dates, counterparty strings) via `/api/extract-invoice` when `OPENAI_API_KEY` is set.
- Fall back to a deterministic demo parser without a key.

### What AI must never do

- Hold or request private keys.
- Call `authorizeAndRelease`, `executePayout`, `authorizeRun`, `fund`, or token `transfer`.
- Bypass caps or invent blockchain addresses as payment destinations without human confirmation.
- Persist raw sensitive documents on-chain.

The extraction prompt and product copy explicitly state that extraction is assistive and **never authorizes payments**.

```mermaid
flowchart LR
  File["Invoice file / text"] --> API["extract-invoice"]
  API --> Suggest["Suggested fields in UI"]
  Suggest --> Human["Human edits + confirms"]
  Human --> Tx["User-signed contract call"]
  API -.->|no path| Tx
```

---

## Threat model (condensed)

| Threat | Mitigation | Residual risk |
|---|---|---|
| Stolen payer key | Caps, dual auth, allowlists | Key compromise still critical — use hardware / MPC in prod designs |
| Malicious CSV payroll | Caps + max batch + human authorize + claim proofs | Operator can still fund a malicious root if they authorize |
| Duplicate invoice pay | Fingerprint | Colliding intentional reuse after terminal states is allowed |
| Approver collusion | Dual threshold; process controls off-chain | Dual still only 2-of-2 |
| UI phishing | Wallet shows calldata; prefer verified explorers | Testnet explorer verification may be limited |
| RPC censorship / lag | User can switch RPC; txs are chain-final | Availability depends on public RPC |
| LocalStorage tampering | Cannot grant chain roles | Can confuse UX / fake connector status |
| LLM prompt injection via invoice text | Human confirmation of fields | User might rubber-stamp bad extract |

---

## Secure configuration checklist

### Protocol

- [ ] Deploy from a controlled key; record addresses + deploy block
- [ ] Verify Shanghai build (`make build` + opcode check)
- [ ] Run `make test` and `make test-fork`
- [ ] Set non-zero caps for real operating orgs
- [ ] Enable allowlist for vendor payouts when counterparties are known
- [ ] Set dual threshold aligned to financial policy
- [ ] Prefer dedicated approver wallets ≠ day-to-day payer hot wallets

### Application

- [ ] `NEXT_PUBLIC_PRIVY_APP_ID` from your Privy app
- [ ] Contract env vars match deployed addresses
- [ ] `NEXT_PUBLIC_DEPLOY_BLOCK_*` set for Activity completeness
- [ ] Do not commit `.env` / private keys
- [ ] Treat Settings API keys as **demo stubs**, not production secrets

### People / process

- [ ] Document who holds ADMIN / APPROVER
- [ ] Dual-control runbook for large payouts
- [ ] Reconciliation cadence using Export + Activity
- [ ] Incident response: pause distributor (owner), revoke roles, lower caps

---

## Incident response sketch

1. **Contain** — lower payment/spend caps to `0` effectively blocking new spend where supported; revoke APPROVER/PAYER; pause TokenDistributor if relevant.
2. **Assess** — Activity feed + explorer for unauthorized `PayoutExecuted` / `PaymentReleased` / `Claimed`.
3. **Recover** — escrow refunds only via designed paths; vault withdrawals require admin; payroll close refunds unclaimed only.
4. **Communicate** — payment refs + tx hashes as the incident timeline.
5. **Hardening** — rotate keys, re-bootstrap carefully, re-set policy.

---

## Compliance-oriented artifacts

Bizpay produces artifacts that map cleanly into enterprise control frameworks:

| Artifact | Source | Use |
|---|---|---|
| Payment reference | UI + chain `bytes32` | ERP matching |
| Authorization event | `PaymentAuthorized` / `PayoutAuthorized` | SoD evidence |
| Dual auth event | `PayoutSecondAuthorized` | Material payout evidence |
| Status transitions | Agreement/payout/run enums | Lifecycle proof |
| CSV export | `/app/export` | Period close packs |
| Document hash | Escrow fields | Binds off-chain contract PDF |

These support **illustrative** SOC2 / SOX narratives; they are not a certification.

---

## Related docs

- Contracts: [CONTRACTS.md](CONTRACTS.md)
- Operations: [OPERATIONS.md](OPERATIONS.md)
- Rails: [RAILS.md](RAILS.md)
<!-- tune-8 -->
