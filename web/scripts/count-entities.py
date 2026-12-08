#!/usr/bin/env python3
"""Count unique Bizpay businesses/entities from Aevum event logs."""

from __future__ import annotations

import concurrent.futures
import json
import os
import subprocess
import sys
import urllib.request

RPC = os.environ.get("AEVUM_RPC", "https://rpc-test.qday.info")
DEPLOY = int(os.environ.get("AEVUM_DEPLOY_BLOCK", "5128959"))
ESCROW = os.environ.get("NEXT_PUBLIC_ESCROW_AEVUM", "0x0E19A81F3bBA510D4a979aA28F6914d5a7032918")
VAULT = os.environ.get("NEXT_PUBLIC_VAULT_AEVUM", "0xc3Ad051cd8c68F3a21068e51755307dcAa303de1")
DISTRIBUTOR = os.environ.get(
    "NEXT_PUBLIC_DISTRIBUTOR_AEVUM", "0xE574A3E17C7Cde6487787F532d551BDa36F05ef7"
)

TOPIC_AGREEMENT = "0x4aa599c56ecfa9d9cd29aa20e9912199518a044ffc6dc9d69da6dd29d5d22aec"
TOPIC_DEPOSITED = "0x8752a472e571a816aea92eec8dae9baf628e840f4929fbcc2d155e6233ff68a7"
TOPIC_CAMPAIGN = "0xd9522ea99370c0f9e60cbb613475373b5de3008115403de680bf8f2a434fb9ae"

STEP = 1000


def rpc(method: str, params: list):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode()
    req = urllib.request.Request(
        RPC,
        data=body,
        headers={"content-type": "application/json"},
        method="POST",
    )
    # Prefer curl -4 when urllib is flaky in some environments.
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            payload = json.loads(resp.read().decode())
    except Exception:
        out = subprocess.check_output(
            [
                "curl",
                "-4",
                "-sS",
                "-m",
                "12",
                RPC,
                "-H",
                "content-type: application/json",
                "--data-binary",
                body.decode(),
            ],
            text=True,
        )
        payload = json.loads(out)
    if "error" in payload:
        raise RuntimeError(payload["error"])
    return payload["result"]


def topic_addr(topic: str | None) -> str | None:
    if not topic or len(topic) != 66:
        return None
    if not topic.startswith("0x000000000000000000000000"):
        return None
    return ("0x" + topic[26:]).lower()


def collect(address: str, topic0: str, indexes: list[int], latest: int) -> set[str]:
    found: set[str] = set()

    def one(start: int, stop: int) -> list[str]:
        logs = rpc(
            "eth_getLogs",
            [
                {
                    "address": address,
                    "fromBlock": hex(start),
                    "toBlock": hex(stop),
                    "topics": [topic0],
                }
            ],
        )
        out: list[str] = []
        for log in logs:
            topics = log.get("topics") or []
            for i in indexes:
                addr = topic_addr(topics[i] if len(topics) > i else None)
                if addr:
                    out.append(addr)
        return out

    ranges = [(s, min(s + STEP - 1, latest)) for s in range(DEPLOY, latest + 1, STEP)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
        futs = [pool.submit(one, a, b) for a, b in ranges]
        for fut in concurrent.futures.as_completed(futs):
            for addr in fut.result():
                found.add(addr)
    return found


def main() -> int:
    latest = int(rpc("eth_blockNumber", []), 16)
    wallets: set[str] = set()
    wallets |= collect(ESCROW, TOPIC_AGREEMENT, [2, 3], latest)
    wallets |= collect(VAULT, TOPIC_DEPOSITED, [1], latest)
    wallets |= collect(DISTRIBUTOR, TOPIC_CAMPAIGN, [2], latest)
    print(len(wallets))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"error: {exc}", file=sys.stderr)
        raise SystemExit(1)
