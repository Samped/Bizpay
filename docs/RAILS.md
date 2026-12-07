# Operator playbooks (rails)

Practical runbooks for finance operators using the Bizpay console. Each rail assumes a connected wallet on **Aevum** with tUSD8 for settlement and tQDAY for gas.

## Preconditions (all rails)

1. Sign in via Privy (`/start` or `/connect`).
2. Complete workspace onboarding (`/app/onboarding`).
3. Connect / unlock the operating wallet.
4. Confirm network is Aevum (`44005`) and contracts are configured.
5. Hold enough **tQDAY** for gas and **tUSD8** for the intended fund/deposit.

---

## Rail 1 — Agreements (escrow)

**When:** Two parties must acknowledge terms before capital locks.

### Happy path

```mermaid
sequenceDiagram
  actor Buyer
  actor Supplier
  actor Approver
  participant UI as Bizpay
  participant Escrow as BizpayEscrow

  Buyer->>UI: /app/agreements → New agreement
  Note over UI: Auto paymentRef AGR-…
  Buyer->>Escrow: createAgreement
  Supplier->>UI: /app/inbox or payment link
  Supplier->>Escrow: accept
  Buyer->>Escrow: approve tUSD8 + fund
  Approver->>UI: /app/approvals
  Approver->>Escrow: authorizeAndRelease
  Escrow-->>Supplier: tUSD8
```

### Operator checklist

| Step | UI | Wallet role |
|---|---|---|
| Create | Agreements | Buyer |
| Accept / decline | Inbox or payment detail | Supplier |
| Claim payroll / distribution | Inbox (+ claim pack) | Employee / recipient |
| View vault payouts to you | Inbox | Payee |
| Fund | Payment detail | Buyer (needs allowance) |
| Authorize | Authorize queue / detail | Approver |
| Refund expired | Payment detail | Anyone (after expiry) |

### Policy tips

- Set buyer caps on **Controls** before large creates.
- Use `require payee registration` when supplier identity must exist in PayeeRegistry.
- Keep `documentHash` for contracts stored in your DMS; never upload the file on-chain.

### Failure modes

| Symptom | Likely cause |
|---|---|
| `DuplicatePayment` | Same buyer/supplier/ref/amount already active |
| `ExceedsPaymentCap` / spend | Controls too low |
| `BadStatus` | Wrong lifecycle step |
| `PayeeNotRegistered` | Release gated; supplier must register |
| `NotExpired` on refund | Still inside expiry window |

---

## Rail 2 — Business payouts (OrgVault)

**When:** Org pays a known vendor from treasury balance with internal approval.

### Bootstrap (once per org wallet)

1. Open **Roles** → **Bootstrap my org**.
2. Optionally grant `PAYER` / `APPROVER` / `VIEWER` to teammate wallets.
3. Open **Controls** → set payment/spend/dual/max batch as needed.
4. Open **Payees** → enable allowlist if required; allow vendor wallets.
5. Open **Payouts** → deposit tUSD8 into the vault.

### Happy path

```mermaid
flowchart LR
  A[Deposit] --> B[Propose payout]
  B --> C[Authorize]
  C --> D{Dual?}
  D -->|yes| E[Second authorize]
  D -->|no| F[Execute]
  E --> F
  F --> G[Payee receives tUSD8]
```

### Operator checklist

| Step | Who | Notes |
|---|---|---|
| Deposit | Anyone funding the org | Increases `balanceOf(org)` |
| Propose | PAYER | Auto `paymentRef` `BPY-…`; kind Business/Employee/Other |
| Authorize | APPROVER | First signature |
| Second authorize | Different APPROVER | Only if amount ≥ dual threshold |
| Execute | APPROVER or PAYER | Moves funds; consumes spend |
| Cancel | Admin / proposer | Proposed or Authorized only |

### Dual-approver discipline

Treat dual threshold as a **hard control**, not a soft policy:

- Approver 1 cannot satisfy second approval (`SameApprover`).
- Execute before second approval fails (`DualApprovalRequired`).
- Record both approver addresses in Activity / Export for SOX-style narratives.

---

## Rail 3 — Payroll (BatchPayout)

**When:** Many employees, one cycle, claim-based disbursement.

### CSV format

```
0xEmployeeWallet,100.00
0xAnotherWallet,250.50
```

Lines starting with `#` or containing `address` headers are ignored.

### Happy path

```mermaid
sequenceDiagram
  actor Ops as Payroll ops
  actor Emp as Employee
  participant UI as /app/payroll
  participant Batch as BatchPayout

  Ops->>UI: Paste CSV
  UI->>UI: Build merkle tree + proofs
  Ops->>Batch: createRun
  Ops->>Batch: fundRun
  Ops->>Batch: authorizeRun
  Emp->>Batch: claim(leaf, proof)
  Ops->>Batch: closeAndRefund leftover
```

### Operator checklist

| Step | Detail |
|---|---|
| Preview | UI shows recipient count before submit |
| Create + fund + authorize | Console can chain these with status toasts |
| Claim pack | After create, Bizpay saves a claim pack (JSON) with proofs and downloads it for sharing |
| Employee claim | Recipient opens **Inbox**, imports the pack (or uses same browser), then **Claim to wallet** |
| Close | After payday window; unclaimed returns to org and restores spend |

### Controls interaction

- `maxBatchSize` rejects oversized CSVs at create.
- `paymentCap` / spend apply to the **run total**, not each leaf.
- Authorization currently requires the **org wallet** (`authorizeRun`).

---

## Rail 4 — Distribute (TokenDistributor)

**When:** Time-boxed allocations (rewards, partner grants, seasonal payouts).

### Happy path

1. **Distribute** → paste allocations CSV.
2. Set campaign length (days) and note auto `DST-…` ref.
3. Create & fund campaign (approve token → fund).
4. Claim pack JSON downloads automatically — share it with recipients.
5. Recipients open **Inbox**, import the pack, and **Claim to wallet** during `[startTime, endTime]`.
6. After end, creator **clawback** leftovers.

### Recipient discovery

Merkle proofs are not stored on-chain. Bizpay persists a **claim pack** (`bizpay:claimpack:…` in localStorage + downloadable JSON) so each involved wallet can claim its allocation into tUSD8 balance via Inbox.

### Compared to payroll

| | Payroll | Distribute |
|---|---|---|
| Token | Stack settlement token | Per-campaign ERC-20 |
| Auth model | Org `authorizeRun` | Funded + time window |
| Leftover | `closeAndRefund` | `clawback` after end |
| Pause | N/A | Owner pause/unpause |

---

## Cross-rail operating cadence

### Daily

- Check **Overview** attention queue (accept / fund / authorize).
- Clear **Authorize** for funded agreements.
- Scan **Activity** for unexpected proposes.

### Weekly

- Reconcile **Export** CSVs against ERP using `paymentRef`.
- Review vault balance vs upcoming payroll total.
- Confirm dual-threshold still matches policy.

### Monthly / period close

- Align Controls spend period with accounting period.
- Close stale payroll runs; clawback ended campaigns.
- Rotate developer API key stubs if used in demos.
- Archive Activity screenshots / explorer links for audit packs.

---

## Attention queue semantics (Overview)

| Queue item | Meaning | Next action |
|---|---|---|
| Authorize release | You are approver; status Funded | Open payment → authorize |
| Accept agreement | You are supplier; AwaitingSupplier | Accept or decline (optional if already funded) |
| Fund escrow | You are buyer; AwaitingSupplier or Accepted | Approve + fund (create flow funds immediately) |

---

## Related docs

- Product model: [PRODUCT.md](PRODUCT.md)
- Contract detail: [CONTRACTS.md](CONTRACTS.md)
- Security: [SECURITY.md](SECURITY.md)
