# Bizpay enterprise documentation

This suite describes Bizpay as an **enterprise programmable payouts platform** on QDay Aevum: product model, architecture, on-chain contracts, operator playbooks, security, and integrations.

## Audience

| Reader | Start here |
|---|---|
| Product / GTM | [PRODUCT.md](PRODUCT.md) |
| Engineering | [ARCHITECTURE.md](ARCHITECTURE.md) → [CONTRACTS.md](CONTRACTS.md) |
| Finance ops | [RAILS.md](RAILS.md) → [INTEGRATIONS.md](INTEGRATIONS.md) |
| Security / compliance | [SECURITY.md](SECURITY.md) |
| DevOps / deploy | [OPERATIONS.md](OPERATIONS.md) |

## Reading order (recommended)

1. **[PRODUCT.md](PRODUCT.md)** — what Bizpay is, rails, personas, product model diagrams  
2. **[ARCHITECTURE.md](ARCHITECTURE.md)** — how web + contracts + chain fit together  
3. **[CONTRACTS.md](CONTRACTS.md)** — authoritative on-chain reference  
4. **[RAILS.md](RAILS.md)** — day-to-day operator flows  
5. **[SECURITY.md](SECURITY.md)** — authorization boundary and threat model  
6. **[OPERATIONS.md](OPERATIONS.md)** — build, deploy, configure, observe  
7. **[INTEGRATIONS.md](INTEGRATIONS.md)** — export, connectors, developer surface  

## North-star principle

> **Humans authorize. Contracts enforce. AI never moves funds.**

Every feature in this documentation exists to make that principle operational: explicit roles, spend controls, payment references, audit events, and optional identity / allowlist gates.

## Deployed Aevum reference

| Component | Value |
|---|---|
| Chain | Aevum testnet `44005` |
| Deploy block | `5114915` |
| tUSD8 | `0x456569838f1d43009A91ebA4263147Afd7233483` |
| Escrow | `0xE3F25b5e9Da3dFA72C0a12f05fd45cc0dD4243dD` |
| Registry | `0x0Af7a5DDE4f2B30772eE60F80EfD516A94C56A52` |
| Controls | `0xF10cDEB14604F6311195dA90B6076713f7f42f14` |
| Vault | `0x96778c369D85aaCCBF6DE0BcD0671B048E16E5CA` |
| Batch | `0x951adC47425FB4441A3D057d3e10Fa5D4eC27Ed1` |
| Distributor | `0x7f438Ca3886c67bAA4E605626C262B15300B9c68` |

Root quickstart and Makefile targets: [../README.md](../README.md).

## In-app docs

The same handbook is available inside the operations console:

- **Nav:** Workspace → **Docs**
- **URL:** `/app/docs`
- Articles: `/app/docs/product`, `/app/docs/architecture`, `/app/docs/contracts`, …
