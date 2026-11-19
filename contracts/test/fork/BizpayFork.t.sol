// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {BizpayEscrow} from "../../src/BizpayEscrow.sol";
import {PayeeRegistry} from "../../src/PayeeRegistry.sol";

/// @notice Runs Bizpay against the REAL tUSD8 on a local fork of Aevum (`make test-fork`).
contract BizpayForkTest is Test {
    IERC20 constant TUSD8 = IERC20(0x456569838f1d43009A91ebA4263147Afd7233483);

    function test_fork_fundAndRelease() public {
        require(address(TUSD8).code.length > 0, "run with make test-fork");

        address buyer = makeAddr("buyer");
        address supplier = makeAddr("supplier");
        PayeeRegistry registry = new PayeeRegistry();
        BizpayEscrow escrow = new BizpayEscrow(TUSD8, registry);

        uint256 amount = 5e6;
        deal(address(TUSD8), buyer, 10e6);

        vm.prank(buyer);
        uint256 id = escrow.createAgreement(
            supplier,
            amount,
            keccak256("FORK-INV-1"),
            keccak256("doc"),
            keccak256("desc"),
            uint64(block.timestamp + 3 days),
            buyer,
            false
        );

        vm.prank(supplier);
        escrow.accept(id);

        vm.startPrank(buyer);
        TUSD8.approve(address(escrow), amount);
        escrow.fund(id);
        escrow.authorizeAndRelease(id);
        vm.stopPrank();

        assertEq(TUSD8.balanceOf(supplier), amount);
        assertEq(TUSD8.balanceOf(address(escrow)), 0);
    }
}
