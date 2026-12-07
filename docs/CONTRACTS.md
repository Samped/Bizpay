# Smart contracts reference

Authoritative on-chain reference for the Bizpay enterprise stack. Sources live under `contracts/src/`. ABIs and enums are mirrored in `packages/aevum`.

## Stack overview

| Contract | File | Dependencies |
|---|---|---|
| `PayeeRegistry` | `PayeeRegistry.sol` | — |
| `ControlsRegistry` | `ControlsRegistry.sol` | — |
| `BizpayEscrow` | `BizpayEscrow.sol` | token, PayeeRegistry |
| `OrgVault` | `OrgVault.sol` | token, ControlsRegistry, PayeeRegistry |
| `BatchPayout` | `BatchPayout.sol` | token, ControlsRegistry |
| `TokenDistributor` | `TokenDistributor.sol` | Ownable/Pausable; per-campaign ERC-20 |

**Common libraries:** OpenZeppelin `SafeERC20`, `ReentrancyGuard`, `AccessControl` (vault), `MerkleProof` (batch/distributor).

**Settlement token (Aevum):** tUSD8 `0x456569838f1d43009A91ebA4263147Afd7233483` · 6 decimals · FiatTokenV2-style (EIP-2612 / EIP-3009 capable).

---

## PayeeRegistry

### Purpose

Self-sovereign payee identity plus optional **per-org allowlist** used by vault payouts.

### PayeeKind

| Code | Name | Typical use |
|---|---|---|
| 0 | Vendor | Business AP |
| 1 | Employee | Payroll identity |
| 2 | Recipient | Generic distribution recipient |

### Key API

| Function | Who | Effect |
|---|---|---|
| `register(displayName, metadataURI, kind)` | Any wallet | Creates/updates identity; `identityHash = keccak256(bytes(displayName))` must be unique |
| `setAllowlistMode(bool)` | Org wallet | Turns allowlist enforcement on/off for that org |
| `setPayeeAllowed(payee, allowed)` | Org wallet | Allowlist entry |
| `requireAllowed(org, payee)` | View / callers | Reverts `PayeeNotAllowed` if mode on and not allowed |
| `isRegistered(account)` | View | Used by escrow optional gate |

### Events

`PayeeRegistered`, `PayeeUpdated`, `OrgAllowlistUpdated`, `OrgAllowlistMode`

### Design notes

- Display name collisions are hard-fails (`IdentityHashCollision`).
- Escrow release can optionally require registration (`requirePayeeConfirmation` on the agreement).
- Vault **always** consults allowlist mode via `requireAllowed` at propose time.

---

## ControlsRegistry

### Purpose

Org-level spend policy for **OrgVault** and **BatchPayout**.

### OrgControls fields

| Field | Semantics | Zero means |
|---|---|---|
| `paymentCap` | Max single payment | Unlimited |
| `spendCap` | Max spend in rolling period | Unlimited |
| `spendPeriod` | Period length (seconds) | With spendCap, drives window |
| `spentInPeriod` | Consumed amount in window | — |
| `periodStart` | Window anchor | — |
| `dualApproverThreshold` | Amounts `>=` need second vault auth | Dual off |
| `maxBatchSize` | Max recipients on batch create | Unlimited |

### Key API

| Function | Effect |
|---|---|
| `setControls(...)` | Org sets policy |
| `setTokenAllowed(token, bool)` | Optional token allowlist; once used, unlisted tokens fail |
| `checkPayment` / `checkBatchSize` / `checkToken` | Preflight reverts |
| `requiresDualApproval(org, amount)` | View helper for vault |
| `consumeSpend` / `restoreSpend` | Called around fund/execute/close paths |

### Errors

`ExceedsPaymentCap`, `ExceedsSpendCap`, `BatchTooLarge`, `TokenNotAllowed`

### Escrow vs org controls

`BizpayEscrow` keeps **buyer-local** controls (`setBuyerControls`) for agreement funding. Vault/batch use **ControlsRegistry**. Operators should align numbers in `/app/controls` for coherent policy.

---

## BizpayEscrow

### Purpose

Two-sided commercial escrow: create → fund (accept optional) → authorize release.

### AgreementStatus

| Code | Name |
|---|---|
| 0 | None |
| 1 | AwaitingSupplier |
| 2 | Accepted |
| 3 | Funded |
| 4 | Released |
| 5 | Declined |
| 6 | Cancelled |
| 7 | Refunded |

### Parties

- **buyer** — creates, funds, may cancel pre-fund
- **supplier** — accepts or declines
- **approver** — `authorizeAndRelease` (may equal buyer)

### State machine

```mermaid
stateDiagram-v2
  direction LR
  [*] --> AwaitingSupplier: createAgreement
  AwaitingSupplier --> Accepted: accept
  AwaitingSupplier --> Declined: decline
  AwaitingSupplier --> Cancelled: cancel
  AwaitingSupplier --> Funded: fund
  Accepted --> Funded: fund
  Accepted --> Cancelled: cancel
  Funded --> Released: authorizeAndRelease
  Funded --> Refunded: refundExpired
```

### Key functions

| Function | Gate | Notes |
|---|---|---|
| `createAgreement(supplier, amount, paymentRef, documentHash, descriptionHash, expiresAt, approver, requirePayeeConfirmation)` | Buyer; caps; unique fingerprint | Returns `agreementId` |
| `accept` / `decline` | Supplier + AwaitingSupplier | Decline frees fingerprint |
| `cancel` | Buyer + AwaitingSupplier/Accepted | |
| `fund` | Buyer + AwaitingSupplier/Accepted + not expired | Pulls token; consumes buyer spend; accept not required |
| `authorizeAndRelease` | Approver + Funded | Optional registry check; pays supplier |
| `refundExpired` | Anyone + Funded + expired | Restores spend; refunds buyer |

### Fingerprint

```
paymentFingerprint = keccak256(abi.encode(buyer, supplier, paymentRef, amount))
```

Active agreements block duplicates (`DuplicatePayment`). Terminal declined/cancelled/refunded free the slot.

### Events

`AgreementCreated`, `SupplierAccepted`, `SupplierDeclined`, `EscrowFunded`, `PaymentAuthorized`, `PaymentReleased`, `AgreementCancelled`, `RefundIssued`, `ControlsUpdated`

---

## OrgVault

### Purpose

Per-organization balance with role-gated AP payouts and optional dual control.

### Roles

| Role constant | Meaning |
|---|---|
| Org admin `ORG_ADMIN‖org` | Grant/revoke, withdraw, cancel broadly |
| `PAYER_ROLE` (scoped) | Propose (and may execute when authorized) |
| `APPROVER_ROLE` (scoped) | Authorize / second authorize / execute |
| `VIEWER_ROLE` (scoped) | Reserved for read policies / future UI |

`bootstrapOrg(org)` — caller must be `org`; grants that wallet ADMIN + PAYER + APPROVER + VIEWER.

### PayoutStatus / PayoutKind

| Status | Code | Kind | Code |
|---|---|---|---|
| None | 0 | Business | 0 |
| Proposed | 1 | Employee | 1 |
| Authorized | 2 | Other | 2 |
| Executed | 3 | | |
| Cancelled | 4 | | |

### Lifecycle

```mermaid
sequenceDiagram
  participant Payer
  participant Approver1
  participant Approver2
  participant Vault
  participant Registry
  participant Controls
  participant Token

  Payer->>Vault: deposit
  Payer->>Vault: proposePayout
  Vault->>Controls: checkPayment / checkToken
  Vault->>Registry: requireAllowed
  Approver1->>Vault: authorizePayout
  opt amount >= dual threshold
    Approver2->>Vault: secondAuthorizePayout
  end
  Approver1->>Vault: executePayout
  Vault->>Controls: consumeSpend
  Vault->>Token: transfer payee
```

### Dual approval

If `controls.requiresDualApproval(org, amount)`:

- First `authorizePayout` moves to Authorized and sets `requireDual`.
- `secondAuthorizePayout` must be a **different** APPROVER.
- `executePayout` reverts with `DualApprovalRequired` until second is set.

### Events

`Deposited`, `Withdrawn`, `PayoutProposed`, `PayoutAuthorized`, `PayoutSecondAuthorized`, `PayoutExecuted`, `PayoutCancelled`

---

## BatchPayout

### Purpose

Merkle-based payroll / batch disbursement with fund → authorize → claim → close.

### RunStatus

| Code | Name |
|---|---|
| 0 | None |
| 1 | Created |
| 2 | Funded |
| 3 | Authorized |
| 4 | Closed |
| 5 | Cancelled |

### Leaf scheme

OpenZeppelin double-hash (same as distributor):

```
leaf = keccak256(bytes.concat(keccak256(abi.encode(account, amount))))
```

### Lifecycle

| Step | Function | Notes |
|---|---|---|
| 1 | `createRun(root, total, count, paymentRef)` | `checkPayment`, `checkBatchSize` |
| 2 | `fundRun` | Pulls `totalAmount`; consume spend |
| 3 | `authorizeRun` | `msg.sender` must be **org** |
| 4 | `claim(runId, account, amount, proof)` | One claim per leaf |
| 5 | `closeAndRefund` | Returns unclaimed; restore spend |
| alt | `cancelUnfunded` | Only from Created |

### Events

`RunCreated`, `RunFunded`, `RunAuthorized`, `Claimed`, `RunClosed`, `RunCancelled`, `Refunded`

---

## TokenDistributor

### Purpose

Creator-owned merkle campaigns with time window and clawback. Suitable for rewards, grants, partner allocations.

### Campaign fields

`creator`, `token`, `merkleRoot`, `campaignRef`, `totalAmount`, `claimedAmount`, `startTime`, `endTime`, `funded`, `closed`

### Lifecycle

1. `createCampaign(token, root, total, start, end, campaignRef)`
2. `fundCampaign` — pulls `totalAmount` of `token`
3. `claim` while `startTime ≤ now ≤ endTime` and not closed/paused
4. After `endTime`, creator `clawback` — leftover returned, campaign closed

Owner may `pause` / `unpause` globally.

### Events

`CampaignCreated`, `CampaignFunded`, `Claimed`, `Clawback` (plus pause events from OZ)

---

## Cross-cutting invariants

1. **Non-zero payment refs** — empty `bytes32` rejected.
2. **SafeERC20** — no raw `transfer` assumptions.
3. **Reentrancy guards** on value-moving paths.
4. **Fingerprint uniqueness** while objects are active.
5. **Spend restore** on refund/close paths so caps remain accurate.
6. **AI / off-chain systems** never appear as privileged callers — only EOAs / smart wallets that hold roles.

## Testing

| Suite | Command | Coverage |
|---|---|---|
| Unit | `make test` | Escrow + enterprise rails |
| Fork | `make test-fork` | Real tUSD8 on Aevum fork |
| Full CI-like | `make check` | build + shanghai + unit + fork + typecheck |

Primary tests: `contracts/test/BizpayEscrow.t.sol`, `contracts/test/EnterpriseRails.t.sol`, `contracts/test/fork/BizpayFork.t.sol`.
