// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {BatchPayout} from "../src/BatchPayout.sol";
import {BizpayEscrow} from "../src/BizpayEscrow.sol";
import {ControlsRegistry} from "../src/ControlsRegistry.sol";
import {OrgVault} from "../src/OrgVault.sol";
import {PayeeRegistry} from "../src/PayeeRegistry.sol";
import {TokenDistributor} from "../src/TokenDistributor.sol";
import {MockUSD8} from "../src/mocks/MockUSD8.sol";

/// @notice Deploys the Bizpay enterprise payouts stack.
contract Deploy is Script {
    address constant AEVUM_TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;
    uint256 constant ANVIL_CHAIN = 31337;

    function run()
        external
        returns (
            BizpayEscrow escrow,
            PayeeRegistry registry,
            ControlsRegistry controls,
            OrgVault vault,
            BatchPayout batch,
            TokenDistributor distributor,
            address token
        )
    {
        vm.startBroadcast();
        (, address deployer,) = vm.readCallers();

        if (AEVUM_TUSD8.code.length > 0) {
            token = AEVUM_TUSD8;
        } else {
            require(
                block.chainid == ANVIL_CHAIN,
                "tUSD8 not found on this chain. Check the RPC (Aevum testnet is 44005)."
            );
            MockUSD8 mock = new MockUSD8();
            mock.mint(deployer, 1_000e6);
            token = address(mock);
        }

        registry = new PayeeRegistry();
        controls = new ControlsRegistry();
        escrow = new BizpayEscrow(IERC20(token), registry);
        vault = new OrgVault(IERC20(token), controls, registry);
        batch = new BatchPayout(IERC20(token), controls);
        distributor = new TokenDistributor(deployer);

        vm.stopBroadcast();

        console.log("chainId          ", block.chainid);
        console.log("token            ", token);
        console.log("PayeeRegistry    ", address(registry));
        console.log("ControlsRegistry ", address(controls));
        console.log("BizpayEscrow     ", address(escrow));
        console.log("OrgVault         ", address(vault));
        console.log("BatchPayout      ", address(batch));
        console.log("TokenDistributor ", address(distributor));
        console.log("deployer         ", deployer);
    }
}
