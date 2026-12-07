// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {PayeeRegistry} from "./PayeeRegistry.sol";

/// @title BizpayEscrow
/// @notice Two-sided agreement payment escrow for Bizpay on QDay Aevum.
/// @dev Flow: create → buyer fund (accept optional) → approver authorizeAndRelease.
contract BizpayEscrow is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Status {
        None,
        AwaitingSupplier,
        Accepted,
        Funded,
        Released,
        Declined,
        Cancelled,
        Refunded
    }

    enum PaymentKind {
        Agreement
    }

    struct Agreement {
        address buyer;
        address supplier;
        address approver;
        uint256 amount;
        uint64 createdAt;
        uint64 expiresAt;
        Status status;
        bytes32 paymentRef;
        bytes32 documentHash;
        bytes32 descriptionHash;
        bool requirePayeeConfirmation;
    }

    struct BuyerControls {
        uint256 paymentCap;
        uint256 spendCap;
        uint64 spendPeriod;
        uint256 spentInPeriod;
        uint64 periodStart;
    }

    IERC20 public immutable token;
    PayeeRegistry public immutable payeeRegistry;

    uint256 public nextAgreementId = 1;
    mapping(uint256 agreementId => Agreement) private _agreements;
    mapping(bytes32 fingerprint => uint256 agreementId) public agreementOfFingerprint;
    mapping(address buyer => BuyerControls) public controlsOf;
    mapping(address account => uint256[] agreementIds) private _agreementsOf;

    event ControlsUpdated(
        address indexed buyer, uint256 paymentCap, uint256 spendCap, uint64 spendPeriod
    );
    event AgreementCreated(
        uint256 indexed agreementId,
        address indexed buyer,
        address indexed supplier,
        uint256 amount,
        bytes32 paymentRef,
        bytes32 fingerprint,
        PaymentKind kind
    );
    event SupplierAccepted(uint256 indexed agreementId, address indexed supplier);
    event SupplierDeclined(uint256 indexed agreementId, address indexed supplier);
    event EscrowFunded(uint256 indexed agreementId, address indexed payer, uint256 amount);
    event PaymentAuthorized(uint256 indexed agreementId, address indexed approver);
    event PaymentReleased(uint256 indexed agreementId, address indexed recipient, uint256 amount);
    event AgreementCancelled(uint256 indexed agreementId, address indexed buyer);
    event RefundIssued(uint256 indexed agreementId, address indexed recipient, uint256 amount);

    error ZeroAddress();
    error ZeroAmount();
    error InvalidExpiry();
    error EmptyPaymentRef();
    error NotBuyer(uint256 agreementId);
    error NotSupplier(uint256 agreementId);
    error NotApprover(uint256 agreementId);
    error BadStatus(uint256 agreementId, Status current, Status expected);
    error DuplicatePayment(bytes32 fingerprint, uint256 existingId);
    error ExceedsPaymentCap(uint256 amount, uint256 paymentCap);
    error ExceedsSpendCap(uint256 amount, uint256 remaining);
    error PayeeNotRegistered(address supplier);
    error NotExpired(uint256 agreementId);
    error StillActive(uint256 agreementId);

    constructor(IERC20 token_, PayeeRegistry payeeRegistry_) {
        if (address(token_) == address(0) || address(payeeRegistry_) == address(0)) revert ZeroAddress();
        token = token_;
        payeeRegistry = payeeRegistry_;
    }

    function setBuyerControls(uint256 paymentCap, uint256 spendCap, uint64 spendPeriod) external {
        BuyerControls storage c = controlsOf[msg.sender];
        c.paymentCap = paymentCap;
        c.spendCap = spendCap;
        c.spendPeriod = spendPeriod;
        c.spentInPeriod = 0;
        c.periodStart = uint64(block.timestamp);
        emit ControlsUpdated(msg.sender, paymentCap, spendCap, spendPeriod);
    }

    function createAgreement(
        address supplier,
        uint256 amount,
        bytes32 paymentRef,
        bytes32 documentHash,
        bytes32 descriptionHash,
        uint64 expiresAt,
        address approver,
        bool requirePayeeConfirmation
    ) external returns (uint256 agreementId) {
        if (supplier == address(0) || approver == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        if (paymentRef == bytes32(0)) revert EmptyPaymentRef();
        if (expiresAt <= block.timestamp) revert InvalidExpiry();

        BuyerControls memory c = controlsOf[msg.sender];
        if (c.paymentCap != 0 && amount > c.paymentCap) {
            revert ExceedsPaymentCap(amount, c.paymentCap);
        }

        bytes32 fp = paymentFingerprint(msg.sender, supplier, paymentRef, amount);
        uint256 existing = agreementOfFingerprint[fp];
        if (existing != 0) {
            Status s = _agreements[existing].status;
            if (
                s == Status.AwaitingSupplier || s == Status.Accepted || s == Status.Funded
                    || s == Status.Released
            ) {
                revert DuplicatePayment(fp, existing);
            }
        }

        agreementId = nextAgreementId++;
        _agreements[agreementId] = Agreement({
            buyer: msg.sender,
            supplier: supplier,
            approver: approver,
            amount: amount,
            createdAt: uint64(block.timestamp),
            expiresAt: expiresAt,
            status: Status.AwaitingSupplier,
            paymentRef: paymentRef,
            documentHash: documentHash,
            descriptionHash: descriptionHash,
            requirePayeeConfirmation: requirePayeeConfirmation
        });
        agreementOfFingerprint[fp] = agreementId;
        _agreementsOf[msg.sender].push(agreementId);
        _agreementsOf[supplier].push(agreementId);
        if (approver != msg.sender && approver != supplier) {
            _agreementsOf[approver].push(agreementId);
        }

        emit AgreementCreated(
            agreementId, msg.sender, supplier, amount, paymentRef, fp, PaymentKind.Agreement
        );
    }

    function accept(uint256 agreementId) external {
        Agreement storage a = _agreements[agreementId];
        if (msg.sender != a.supplier) revert NotSupplier(agreementId);
        if (a.status != Status.AwaitingSupplier) {
            revert BadStatus(agreementId, a.status, Status.AwaitingSupplier);
        }
        a.status = Status.Accepted;
        emit SupplierAccepted(agreementId, msg.sender);
    }

    function decline(uint256 agreementId) external {
        Agreement storage a = _agreements[agreementId];
        if (msg.sender != a.supplier) revert NotSupplier(agreementId);
        if (a.status != Status.AwaitingSupplier) {
            revert BadStatus(agreementId, a.status, Status.AwaitingSupplier);
        }
        a.status = Status.Declined;
        _freeFingerprint(a);
        emit SupplierDeclined(agreementId, msg.sender);
    }

    function cancel(uint256 agreementId) external {
        Agreement storage a = _agreements[agreementId];
        if (msg.sender != a.buyer) revert NotBuyer(agreementId);
        if (a.status != Status.AwaitingSupplier && a.status != Status.Accepted) {
            revert StillActive(agreementId);
        }
        a.status = Status.Cancelled;
        _freeFingerprint(a);
        emit AgreementCancelled(agreementId, msg.sender);
    }

    function fund(uint256 agreementId) external nonReentrant {
        Agreement storage a = _agreements[agreementId];
        if (msg.sender != a.buyer) revert NotBuyer(agreementId);
        // Buyer may fund immediately after create — counterparty accept is optional.
        if (a.status != Status.Accepted && a.status != Status.AwaitingSupplier) {
            revert BadStatus(agreementId, a.status, Status.Accepted);
        }
        if (a.expiresAt <= block.timestamp) revert InvalidExpiry();

        _consumeSpend(msg.sender, a.amount);
        a.status = Status.Funded;
        token.safeTransferFrom(msg.sender, address(this), a.amount);
        emit EscrowFunded(agreementId, msg.sender, a.amount);
    }

    function authorizeAndRelease(uint256 agreementId) external nonReentrant {
        Agreement storage a = _agreements[agreementId];
        if (msg.sender != a.approver) revert NotApprover(agreementId);
        if (a.status != Status.Funded) revert BadStatus(agreementId, a.status, Status.Funded);

        if (a.requirePayeeConfirmation && !payeeRegistry.isRegistered(a.supplier)) {
            revert PayeeNotRegistered(a.supplier);
        }

        a.status = Status.Released;
        emit PaymentAuthorized(agreementId, msg.sender);
        token.safeTransfer(a.supplier, a.amount);
        emit PaymentReleased(agreementId, a.supplier, a.amount);
    }

    function refundExpired(uint256 agreementId) external nonReentrant {
        Agreement storage a = _agreements[agreementId];
        if (a.status != Status.Funded) revert BadStatus(agreementId, a.status, Status.Funded);
        if (block.timestamp < a.expiresAt) revert NotExpired(agreementId);

        a.status = Status.Refunded;
        _restoreSpend(a.buyer, a.amount);
        _freeFingerprint(a);
        token.safeTransfer(a.buyer, a.amount);
        emit RefundIssued(agreementId, a.buyer, a.amount);
    }

    function agreementOf(uint256 agreementId) external view returns (Agreement memory) {
        return _agreements[agreementId];
    }

    function agreementsOf(address account) external view returns (uint256[] memory) {
        return _agreementsOf[account];
    }

    function paymentFingerprint(address buyer, address supplier, bytes32 paymentRef, uint256 amount)
        public
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(buyer, supplier, paymentRef, amount));
    }

    function _consumeSpend(address buyer, uint256 amount) internal {
        BuyerControls storage c = controlsOf[buyer];
        if (c.spendCap == 0) return;
        _rollPeriod(c);
        if (c.spentInPeriod + amount > c.spendCap) {
            revert ExceedsSpendCap(amount, c.spendCap - c.spentInPeriod);
        }
        c.spentInPeriod += amount;
    }

    function _restoreSpend(address buyer, uint256 amount) internal {
        BuyerControls storage c = controlsOf[buyer];
        if (c.spendCap == 0) return;
        _rollPeriod(c);
        if (amount >= c.spentInPeriod) c.spentInPeriod = 0;
        else c.spentInPeriod -= amount;
    }

    function _rollPeriod(BuyerControls storage c) internal {
        if (c.periodStart == 0) {
            c.periodStart = uint64(block.timestamp);
            return;
        }
        if (c.spendPeriod != 0 && block.timestamp >= c.periodStart + c.spendPeriod) {
            c.periodStart = uint64(block.timestamp);
            c.spentInPeriod = 0;
        }
    }

    function _freeFingerprint(Agreement storage a) internal {
        bytes32 fp = paymentFingerprint(a.buyer, a.supplier, a.paymentRef, a.amount);
        if (agreementOfFingerprint[fp] != 0) {
            delete agreementOfFingerprint[fp];
        }
    }
}
