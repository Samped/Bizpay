// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {BizpayEscrow} from "../src/BizpayEscrow.sol";
import {PayeeRegistry} from "../src/PayeeRegistry.sol";
import {MockUSD8} from "../src/mocks/MockUSD8.sol";

contract BizpayEscrowTest is Test {
    MockUSD8 token;
    PayeeRegistry registry;
    BizpayEscrow escrow;

    address buyer = makeAddr("buyer");
    address supplier = makeAddr("supplier");
    address approver = makeAddr("approver");
    address stranger = makeAddr("stranger");

    bytes32 constant INVOICE = keccak256("INV-1001");
    bytes32 constant DOC = keccak256("doc");
    bytes32 constant DESC = keccak256("office chairs");
    uint256 constant AMOUNT = 50e6; // 50 tUSD8

    function setUp() public {
        token = new MockUSD8();
        registry = new PayeeRegistry();
        escrow = new BizpayEscrow(IERC20(address(token)), registry);
        token.mint(buyer, 1_000e6);
    }

    function _expiry() internal view returns (uint64) {
        return uint64(block.timestamp + 7 days);
    }

    function _create() internal returns (uint256 id) {
        vm.prank(buyer);
        id = escrow.createAgreement(
            supplier, AMOUNT, INVOICE, DOC, DESC, _expiry(), approver, false
        );
    }

    function _acceptFund(uint256 id) internal {
        vm.prank(supplier);
        escrow.accept(id);
        vm.startPrank(buyer);
        token.approve(address(escrow), AMOUNT);
        escrow.fund(id);
        vm.stopPrank();
    }

    function test_happyPath_releaseToSupplier() public {
        uint256 id = _create();
        _acceptFund(id);

        vm.expectEmit(true, true, false, true, address(escrow));
        emit BizpayEscrow.PaymentAuthorized(id, approver);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit BizpayEscrow.PaymentReleased(id, supplier, AMOUNT);

        vm.prank(approver);
        escrow.authorizeAndRelease(id);

        assertEq(token.balanceOf(supplier), AMOUNT);
        assertEq(token.balanceOf(address(escrow)), 0);
        assertEq(uint8(escrow.agreementOf(id).status), uint8(BizpayEscrow.Status.Released));
    }

    function test_duplicateInvoice_reverts() public {
        _create();
        vm.prank(buyer);
        vm.expectRevert();
        escrow.createAgreement(supplier, AMOUNT, INVOICE, DOC, DESC, _expiry(), approver, false);
    }

    function test_duplicateAllowedAfterCancel() public {
        uint256 id = _create();
        vm.prank(buyer);
        escrow.cancel(id);

        vm.prank(buyer);
        uint256 id2 = escrow.createAgreement(
            supplier, AMOUNT, INVOICE, DOC, DESC, _expiry(), approver, false
        );
        assertEq(id2, 2);
    }

    function test_onlySupplierCanAccept() public {
        uint256 id = _create();
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(BizpayEscrow.NotSupplier.selector, id));
        escrow.accept(id);
    }

    function test_onlyBuyerCanFund() public {
        uint256 id = _create();
        vm.prank(supplier);
        escrow.accept(id);

        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(BizpayEscrow.NotBuyer.selector, id));
        escrow.fund(id);
    }

    function test_onlyApproverCanRelease() public {
        uint256 id = _create();
        _acceptFund(id);

        vm.prank(buyer);
        vm.expectRevert(abi.encodeWithSelector(BizpayEscrow.NotApprover.selector, id));
        escrow.authorizeAndRelease(id);
    }

    function test_paymentCap_blocksCreate() public {
        vm.prank(buyer);
        escrow.setBuyerControls(10e6, 0, 0);

        vm.prank(buyer);
        vm.expectRevert(abi.encodeWithSelector(BizpayEscrow.ExceedsPaymentCap.selector, AMOUNT, 10e6));
        escrow.createAgreement(supplier, AMOUNT, INVOICE, DOC, DESC, _expiry(), approver, false);
    }

    function test_spendCap_blocksSecondFund() public {
        vm.prank(buyer);
        escrow.setBuyerControls(0, 60e6, 30 days);

        uint256 id1 = _create();
        _acceptFund(id1);

        bytes32 inv2 = keccak256("INV-1002");
        vm.prank(buyer);
        uint256 id2 =
            escrow.createAgreement(supplier, AMOUNT, inv2, DOC, DESC, _expiry(), approver, false);
        vm.prank(supplier);
        escrow.accept(id2);

        vm.startPrank(buyer);
        token.approve(address(escrow), AMOUNT);
        vm.expectRevert();
        escrow.fund(id2);
        vm.stopPrank();
    }

    function test_requirePayeeConfirmation() public {
        vm.prank(buyer);
        uint256 id = escrow.createAgreement(
            supplier, AMOUNT, INVOICE, DOC, DESC, _expiry(), approver, true
        );
        _acceptFund(id);

        vm.prank(approver);
        vm.expectRevert(abi.encodeWithSelector(BizpayEscrow.PayeeNotRegistered.selector, supplier));
        escrow.authorizeAndRelease(id);

        vm.prank(supplier);
        registry.register("Acme Supplies", "", PayeeRegistry.PayeeKind.Vendor);

        vm.prank(approver);
        escrow.authorizeAndRelease(id);
        assertEq(token.balanceOf(supplier), AMOUNT);
    }

    function test_decline_freesFingerprint() public {
        uint256 id = _create();
        vm.prank(supplier);
        escrow.decline(id);

        vm.prank(buyer);
        uint256 id2 = escrow.createAgreement(
            supplier, AMOUNT, INVOICE, DOC, DESC, _expiry(), approver, false
        );
        assertEq(id2, 2);
    }

    function test_refundExpired() public {
        uint256 id = _create();
        _acceptFund(id);

        vm.warp(uint256(_expiry()) + 1);
        uint256 before = token.balanceOf(buyer);
        escrow.refundExpired(id);
        assertEq(token.balanceOf(buyer), before + AMOUNT);
        assertEq(uint8(escrow.agreementOf(id).status), uint8(BizpayEscrow.Status.Refunded));
    }

    function test_refundBeforeExpiry_reverts() public {
        uint256 id = _create();
        _acceptFund(id);
        vm.expectRevert(abi.encodeWithSelector(BizpayEscrow.NotExpired.selector, id));
        escrow.refundExpired(id);
    }

    function test_cancelAfterFund_reverts() public {
        uint256 id = _create();
        _acceptFund(id);
        vm.prank(buyer);
        vm.expectRevert(abi.encodeWithSelector(BizpayEscrow.StillActive.selector, id));
        escrow.cancel(id);
    }

    function test_zeroAmount_reverts() public {
        vm.prank(buyer);
        vm.expectRevert(BizpayEscrow.ZeroAmount.selector);
        escrow.createAgreement(supplier, 0, INVOICE, DOC, DESC, _expiry(), approver, false);
    }

    function test_buyerAsApprover_works() public {
        vm.prank(buyer);
        uint256 id = escrow.createAgreement(
            supplier, AMOUNT, INVOICE, DOC, DESC, _expiry(), buyer, false
        );
        vm.prank(supplier);
        escrow.accept(id);
        vm.startPrank(buyer);
        token.approve(address(escrow), AMOUNT);
        escrow.fund(id);
        escrow.authorizeAndRelease(id);
        vm.stopPrank();
        assertEq(token.balanceOf(supplier), AMOUNT);
    }

    function test_fundWithoutAccept() public {
        uint256 id = _create();
        vm.startPrank(buyer);
        token.approve(address(escrow), AMOUNT);
        escrow.fund(id);
        vm.stopPrank();
        assertEq(uint8(escrow.agreementOf(id).status), uint8(BizpayEscrow.Status.Funded));

        vm.prank(approver);
        escrow.authorizeAndRelease(id);
        assertEq(token.balanceOf(supplier), AMOUNT);
    }
}

contract PayeeRegistryTest is Test {
    PayeeRegistry registry;

    function setUp() public {
        registry = new PayeeRegistry();
    }

    function test_registerAndLookup() public {
        address a = makeAddr("a");
        vm.prank(a);
        registry.register("Acme Co", "ipfs://x", PayeeRegistry.PayeeKind.Vendor);
        assertTrue(registry.isRegistered(a));
        assertEq(registry.identityHashOf(a), keccak256(bytes("Acme Co")));
        assertEq(registry.accountOfHash(keccak256(bytes("Acme Co"))), a);
    }

    function test_collision_reverts() public {
        address a = makeAddr("a");
        address b = makeAddr("b");
        vm.prank(a);
        registry.register("Acme Co", "", PayeeRegistry.PayeeKind.Vendor);
        vm.prank(b);
        vm.expectRevert();
        registry.register("Acme Co", "", PayeeRegistry.PayeeKind.Vendor);
    }
}
