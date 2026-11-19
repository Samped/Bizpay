// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {BatchPayout} from "../src/BatchPayout.sol";
import {ControlsRegistry} from "../src/ControlsRegistry.sol";
import {OrgVault} from "../src/OrgVault.sol";
import {PayeeRegistry} from "../src/PayeeRegistry.sol";
import {TokenDistributor} from "../src/TokenDistributor.sol";
import {MockUSD8} from "../src/mocks/MockUSD8.sol";

contract EnterpriseRailsTest is Test {
    MockUSD8 token;
    PayeeRegistry registry;
    ControlsRegistry controls;
    OrgVault vault;
    BatchPayout batch;
    TokenDistributor distributor;

    address org = makeAddr("org");
    address vendor = makeAddr("vendor");
    address employee = makeAddr("employee");
    address approver2 = makeAddr("approver2");

    function setUp() public {
        token = new MockUSD8();
        registry = new PayeeRegistry();
        controls = new ControlsRegistry();
        vault = new OrgVault(IERC20(address(token)), controls, registry);
        batch = new BatchPayout(IERC20(address(token)), controls);
        distributor = new TokenDistributor(address(this));

        token.mint(org, 10_000e6);
        token.mint(address(this), 10_000e6);
    }

    function test_orgVault_directPayout() public {
        vm.prank(org);
        vault.bootstrapOrg(org);

        vm.startPrank(org);
        token.approve(address(vault), 500e6);
        vault.deposit(org, 500e6);

        bytes32 ref = keccak256("PAY-1");
        uint256 id = vault.proposePayout(org, vendor, 100e6, ref, OrgVault.PayoutKind.Business);
        vault.authorizePayout(id);
        vault.executePayout(id);
        vm.stopPrank();

        assertEq(token.balanceOf(vendor), 100e6);
        assertEq(vault.balanceOf(org), 400e6);
        assertEq(uint8(vault.payoutOf(id).status), uint8(OrgVault.PayoutStatus.Executed));
    }

    function test_orgVault_dualApprover() public {
        vm.startPrank(org);
        vault.bootstrapOrg(org);
        vault.grantOrgRole(org, vault.APPROVER_ROLE(), approver2);
        controls.setControls(0, 0, 0, 50e6, 0); // dual above 50
        token.approve(address(vault), 200e6);
        vault.deposit(org, 200e6);
        uint256 id =
            vault.proposePayout(org, vendor, 100e6, keccak256("DUAL-1"), OrgVault.PayoutKind.Business);
        vault.authorizePayout(id);
        vm.expectRevert(abi.encodeWithSelector(OrgVault.DualApprovalRequired.selector, id));
        vault.executePayout(id);
        vm.stopPrank();

        assertTrue(vault.hasRole(vault.orgRole(org, vault.APPROVER_ROLE()), approver2));

        vm.prank(approver2);
        vault.secondAuthorizePayout(id);

        vm.prank(org);
        vault.executePayout(id);
        assertEq(token.balanceOf(vendor), 100e6);
    }

    function test_batchPayout_claim() public {
        // Single-leaf tree: leaf = keccak256(bytes.concat(keccak256(abi.encode(account, amount))))
        uint256 amount = 25e6;
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(employee, amount))));
        bytes32 root = leaf; // single node

        vm.startPrank(org);
        uint256 runId = batch.createRun(root, amount, 1, keccak256("PAYROLL-1"));
        token.approve(address(batch), amount);
        batch.fundRun(runId);
        batch.authorizeRun(runId);
        vm.stopPrank();

        bytes32[] memory proof = new bytes32[](0);
        batch.claim(runId, employee, amount, proof);
        assertEq(token.balanceOf(employee), amount);
    }

    function test_tokenDistributor_claimAndClawback() public {
        uint256 amount = 10e6;
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(employee, amount))));
        uint64 start = uint64(block.timestamp);
        uint64 end = uint64(block.timestamp + 1 days);

        uint256 id = distributor.createCampaign(
            IERC20(address(token)), leaf, amount, start, end, keccak256("AIRDROP-1")
        );
        token.approve(address(distributor), amount);
        distributor.fundCampaign(id);

        bytes32[] memory proof = new bytes32[](0);
        distributor.claim(id, employee, amount, proof);
        assertEq(token.balanceOf(employee), amount);

        vm.warp(uint256(end) + 1);
        distributor.clawback(id);
        assertTrue(distributor.campaignOf(id).closed);
    }

    function test_payeeAllowlist() public {
        vm.prank(org);
        registry.setAllowlistMode(true);
        vm.prank(org);
        vm.expectRevert(abi.encodeWithSelector(PayeeRegistry.PayeeNotAllowed.selector, org, vendor));
        registry.requireAllowed(org, vendor);

        vm.prank(org);
        registry.setPayeeAllowed(vendor, true);
        registry.requireAllowed(org, vendor);
    }
}
