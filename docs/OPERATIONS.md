# Operations & deployment

Runbooks for building, testing, deploying, configuring, and observing Bizpay.

## Prerequisites

| Tool | Purpose |
|---|---|
| Node.js 22+ | Web + workspace scripts |
| pnpm | Monorepo package manager |
| Foundry (`forge`, `cast`, `anvil`) | Contracts |
| Git + submodules | OpenZeppelin / forge-std |

```bash
git submodule update --init --recursive
pnpm install
```

## Makefile targets

| Target | Description |
|---|---|
| `make help` | List targets |
| `make install` | Submodules + pnpm |
| `make build` | `forge build` + Shanghai opcode check |
| `make test` | Unit tests (exclude fork) |
| `make test-fork` | Fork tests vs Aevum RPC + real tUSD8 |
| `make check` | build + unit + fork + typecheck |
| `make anvil` | Local Shanghai chain `31337` |
| `make fork` | Aevum fork on `8555` chain `440050` |
| `make deploy-local` | Full stack to anvil (MockUSD8 if needed) |
| `make deploy-fork` | Deploy to local fork from throwaway impersonated key |
| `make deploy-aevum` | Broadcast to Aevum testnet |
| `make mint` | Mint MockUSD8 on anvil via escrow `token()` |
| `make deal` | Fork-only: fund address with tUSD8 + gas |
| `make dev` | `pnpm dev` → http://localhost:3000 |

## Environments

```mermaid
flowchart LR
  subgraph Local["Local anvil 31337"]
    Mock["MockUSD8"]
    LStack["Full Bizpay stack"]
  end
  subgraph Fork["Fork 440050 :8555"]
    RealT["Real tUSD8 state"]
    FStack["Deployed stack"]
  end
  subgraph Testnet["Aevum 44005"]
    TUSD8["Canonical tUSD8"]
    AStack["Deployed stack"]
  end

  Dev["Developer"] --> Local & Fork & Testnet
```

### Aevum endpoints

| Service | URL |
|---|---|
| RPC | `https://rpc-test.qday.info` |
| Explorer | `https://explorer-test.qday.info` |
| Faucet | `https://faucet.qday.info` |

**Notes:** Shanghai hardfork; `eth_getLogs` max range **1000** blocks; prefer legacy transactions for scripts; public WS RPC not assumed.

## Deploy procedures

### 1) Local

```bash
make anvil          # terminal 1
make deploy-local   # terminal 2 — copy printed addresses
make mint TO=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 ESCROW=<escrow> AMOUNT=1000
```

Point `web/.env.local` at local addresses (see historical `deployments/local.json` for an example shape). Product `env.ts` may be Aevum-wired; for pure local UX ensure network env matches your build configuration.

### 2) Aevum testnet

1. Create / import deployer key (`contracts/.env` → `PRIVATE_KEY`, or Foundry keystore `ACCOUNT=`).
2. Fund deployer with tQDAY from the faucet.
3. Run:

```bash
make deploy-aevum
# or: make deploy-aevum ACCOUNT=aevum-deployer
```

4. Record console output: registry, controls, escrow, vault, batch, distributor, chainId, token.
5. Note the deploy transaction block for Activity indexing.
6. Update `web/.env.local` and restart `make dev`.

### Current Aevum addresses (reference)

| Contract | Address |
|---|---|
| Deploy block | `5114915` |
| PayeeRegistry | `0x0Af7a5DDE4f2B30772eE60F80EfD516A94C56A52` |
| ControlsRegistry | `0xF10cDEB14604F6311195dA90B6076713f7f42f14` |
| BizpayEscrow | `0xE3F25b5e9Da3dFA72C0a12f05fd45cc0dD4243dD` |
| OrgVault | `0x96778c369D85aaCCBF6DE0BcD0671B048E16E5CA` |
| BatchPayout | `0x951adC47425FB4441A3D057d3e10Fa5D4eC27Ed1` |
| TokenDistributor | `0x7f438Ca3886c67bAA4E605626C262B15300B9c68` |
| tUSD8 | `0x456569838f1d43009A91ebA4263147Afd7233483` |

## Web configuration

Copy `web/.env.example` → `web/.env.local`.

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_NETWORKS` | yes | e.g. `aevum` |
| `NEXT_PUBLIC_ESCROW_AEVUM` | yes | Escrow address |
| `NEXT_PUBLIC_REGISTRY_AEVUM` | yes | PayeeRegistry |
| `NEXT_PUBLIC_CONTROLS_AEVUM` | yes | ControlsRegistry |
| `NEXT_PUBLIC_VAULT_AEVUM` | yes | OrgVault |
| `NEXT_PUBLIC_BATCH_AEVUM` | yes | BatchPayout |
| `NEXT_PUBLIC_DISTRIBUTOR_AEVUM` | yes | TokenDistributor |
| `NEXT_PUBLIC_DEPLOY_BLOCK_AEVUM` | strongly recommended | Activity floor |
| `NEXT_PUBLIC_PRIVY_APP_ID` | yes for app shell | Privy |
| `NEXT_PUBLIC_WC_PROJECT_ID` | optional | WalletConnect |
| `OPENAI_API_KEY` | optional | Invoice extraction |
| `OPENAI_MODEL` | optional | Default `gpt-4o-mini` |
| `AUTH_SECRET` | optional | Legacy session APIs |

**Never commit** `contracts/.env`, `web/.env.local`, or private keys.

## CI-style verification

```bash
make check
```

This runs:

1. Contract compile  
2. Shanghai opcode gate  
3. Unit tests  
4. Fork tests against Aevum RPC  
5. Workspace TypeScript check  

## Observability

| Signal | Where |
|---|---|
| User-facing tx status | In-page callouts after writes |
| Organizational pulse | `/app` KPIs + attention queue |
| Cross-rail audit | `/app/activity` (chunked logs) |
| Period packs | `/app/export` CSV |
| Chain truth | Explorer address / tx URLs |
| Contract health | `forge test` + fork suite |

### Activity indexing tips

- Set deploy block accurately; otherwise early events are missed.
- Aevum log range limits require chunking (`getLogsChunked` in `@aevum-kit/aevum`).
- For production-scale orgs, plan an off-chain indexer (see Architecture seams).

## Upgrade & redeploy policy (prototype)

Contracts are **non-upgradeable** implementations in the current design. “Upgrading” means:

1. Deploy a new stack.
2. Repoint env addresses.
3. Migrate operationally (new vault deposits, new refs) — balances do not auto-migrate.
4. Keep old addresses in docs for historical Activity.

TokenDistributor `owner` can pause campaigns without redeploying.

## Backup & recovery (ops data)

| Data | Location | Recovery |
|---|---|---|
| Funds / roles / agreements | Chain | Wallet keys |
| Org display profile | Browser localStorage | Re-enter onboarding/settings |
| Connector stubs / API keys | Browser localStorage | Recreate |
| Merkle proofs for claims | Creating session / ops export | Must be retained by operator for claimants |

**Critical:** If payroll proofs are lost, unclaimed funds can still be recovered via `closeAndRefund` after the operating window — but individual claim UX breaks until proofs are regenerated from the original CSV + root.

## On-call cheat sheet

| Issue | First checks |
|---|---|
| App stuck “Loading workspace” | Privy app id; auth state; onboarding flag |
| Writes fail silently | Wrong chain; missing contract env; insufficient gas |
| Cap errors | `/app/controls` values vs amount |
| Allowlist errors | Payees mode + allowed wallets |
| Dual auth stuck | Second approver distinct; threshold config |
| Empty Activity | Deploy block; RPC; contract addresses |
| Claim fail | Wrong proof; already claimed; not authorized; outside window |

## Related docs

- Architecture: [ARCHITECTURE.md](ARCHITECTURE.md)
- Security: [SECURITY.md](SECURITY.md)
- Root README: [../README.md](../README.md)
<!-- tune-10 -->
