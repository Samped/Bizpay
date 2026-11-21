// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ControlsRegistry} from "./ControlsRegistry.sol";
import {PayeeRegistry} from "./PayeeRegistry.sol";

/// @title OrgVault
/// @notice Per-org vault for direct business payouts (propose → authorize → execute).
contract OrgVault is AccessControl, ReentrancyGuard {
    using SafeERC20 for IERC20;

    bytes32 public constant PAYER_ROLE = keccak256("PAYER_ROLE");
    bytes32 public constant APPROVER_ROLE = keccak256("APPROVER_ROLE");
    bytes32 public constant VIEWER_ROLE = keccak256("VIEWER_ROLE");

    enum PayoutStatus {
        None,
        Proposed,
        Authorized,
        Executed,
        Cancelled
    }

    enum PayoutKind {
        Business,
        Employee,
        Other
    }

    struct Payout {
        address org;
        address payee;
        address proposer;
        address approver;
        address secondApprover;
        uint256 amount;
        bytes32 paymentRef;
        PayoutKind kind;
        PayoutStatus status;
        bool requireDual;
        bool secondApproved;
        uint64 createdAt;
    }

    IERC20 public immutable token;
    ControlsRegistry public immutable controls;
    PayeeRegistry public immutable payeeRegistry;

    uint256 public nextPayoutId = 1;
    mapping(address org => uint256 balance) public balanceOf;
    mapping(uint256 payoutId => Payout) private _payouts;
    mapping(address org => uint256[] payoutIds) private _payoutsOf;
    mapping(bytes32 fingerprint => uint256 payoutId) public payoutOfFingerprint;

    event Deposited(address indexed org, address indexed from, uint256 amount);
    event Withdrawn(address indexed org, address indexed to, uint256 amount);
    event PayoutProposed(
        uint256 indexed payoutId,
        address indexed org,
        address indexed payee,
        uint256 amount,
        bytes32 paymentRef,
        PayoutKind kind
    );
    event PayoutAuthorized(uint256 indexed payoutId, address indexed approver);
    event PayoutSecondAuthorized(uint256 indexed payoutId, address indexed approver);
    event PayoutExecuted(uint256 indexed payoutId, address indexed payee, uint256 amount);
    event PayoutCancelled(uint256 indexed payoutId);

    error ZeroAddress();
    error ZeroAmount();
    error EmptyPaymentRef();
    error InsufficientBalance(uint256 have, uint256 need);
    error BadStatus(uint256 payoutId, PayoutStatus current, PayoutStatus expected);
    error DuplicatePayment(bytes32 fingerprint, uint256 existingId);
    error NotOrgAdmin(address org);
    error DualApprovalRequired(uint256 payoutId);
    error AlreadySecondApproved(uint256 payoutId);
    error SameApprover(uint256 payoutId);

    constructor(IERC20 token_, ControlsRegistry controls_, PayeeRegistry payeeRegistry_) {
        if (
            address(token_) == address(0) || address(controls_) == address(0)
                || address(payeeRegistry_) == address(0)
        ) {
            revert ZeroAddress();
        }
        token = token_;
        controls = controls_;
        payeeRegistry = payeeRegistry_;
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    /// @notice Bootstrap roles for an org (org wallet becomes admin/payer/approver).
    function bootstrapOrg(address org) external {
        if (org == address(0)) revert ZeroAddress();
        if (msg.sender != org) revert NotOrgAdmin(org);
        bytes32 orgAdmin = _orgAdminRole(org);
        if (hasRole(orgAdmin, org)) return;
        _grantRole(orgAdmin, org);
        _grantRole(_orgRole(org, PAYER_ROLE), org);
        _grantRole(_orgRole(org, APPROVER_ROLE), org);
        _grantRole(_orgRole(org, VIEWER_ROLE), org);
    }

    function grantOrgRole(address org, bytes32 role, address account) external {
        if (!hasRole(_orgAdminRole(org), msg.sender)) revert NotOrgAdmin(org);
        _grantRole(_orgRole(org, role), account);
    }

    function revokeOrgRole(address org, bytes32 role, address account) external {
        if (!hasRole(_orgAdminRole(org), msg.sender)) revert NotOrgAdmin(org);
        _revokeRole(_orgRole(org, role), account);
    }

    function deposit(address org, uint256 amount) external nonReentrant {
        if (org == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        token.safeTransferFrom(msg.sender, address(this), amount);
        balanceOf[org] += amount;
        emit Deposited(org, msg.sender, amount);
    }

    function withdraw(address org, uint256 amount) external nonReentrant {
        if (!hasRole(_orgAdminRole(org), msg.sender)) revert NotOrgAdmin(org);
        if (amount == 0) revert ZeroAmount();
        uint256 bal = balanceOf[org];
        if (bal < amount) revert InsufficientBalance(bal, amount);
        balanceOf[org] = bal - amount;
        token.safeTransfer(msg.sender, amount);
        emit Withdrawn(org, msg.sender, amount);
    }

    function proposePayout(
        address org,
        address payee,
        uint256 amount,
        bytes32 paymentRef,
        PayoutKind kind
    ) external returns (uint256 payoutId) {
        if (!hasRole(_orgRole(org, PAYER_ROLE), msg.sender)) revert NotOrgAdmin(org);
        if (payee == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        if (paymentRef == bytes32(0)) revert EmptyPaymentRef();

        controls.checkPayment(org, amount);
        controls.checkToken(org, address(token));
        payeeRegistry.requireAllowed(org, payee);

        bytes32 fp = keccak256(abi.encode(org, payee, paymentRef, amount));
        uint256 existing = payoutOfFingerprint[fp];
        if (existing != 0) {
            PayoutStatus s = _payouts[existing].status;
            if (s == PayoutStatus.Proposed || s == PayoutStatus.Authorized || s == PayoutStatus.Executed)
            {
                revert DuplicatePayment(fp, existing);
            }
        }

        bool dual = controls.requiresDualApproval(org, amount);
        payoutId = nextPayoutId++;
        _payouts[payoutId] = Payout({
            org: org,
            payee: payee,
            proposer: msg.sender,
            approver: address(0),
            secondApprover: address(0),
            amount: amount,
            paymentRef: paymentRef,
            kind: kind,
            status: PayoutStatus.Proposed,
            requireDual: dual,
            secondApproved: false,
            createdAt: uint64(block.timestamp)
        });
        payoutOfFingerprint[fp] = payoutId;
        _payoutsOf[org].push(payoutId);
        emit PayoutProposed(payoutId, org, payee, amount, paymentRef, kind);
    }

    function authorizePayout(uint256 payoutId) external {
        Payout storage p = _payouts[payoutId];
        if (!hasRole(_orgRole(p.org, APPROVER_ROLE), msg.sender)) revert NotOrgAdmin(p.org);
        if (p.status != PayoutStatus.Proposed) {
            revert BadStatus(payoutId, p.status, PayoutStatus.Proposed);
        }
        p.status = PayoutStatus.Authorized;
        p.approver = msg.sender;
        emit PayoutAuthorized(payoutId, msg.sender);
    }

    function secondAuthorizePayout(uint256 payoutId) external {
        Payout storage p = _payouts[payoutId];
        if (!hasRole(_orgRole(p.org, APPROVER_ROLE), msg.sender)) revert NotOrgAdmin(p.org);
        if (p.status != PayoutStatus.Authorized) {
            revert BadStatus(payoutId, p.status, PayoutStatus.Authorized);
        }
        if (!p.requireDual) revert DualApprovalRequired(payoutId);
        if (p.secondApproved) revert AlreadySecondApproved(payoutId);
        if (msg.sender == p.approver) revert SameApprover(payoutId);
        p.secondApproved = true;
        p.secondApprover = msg.sender;
        emit PayoutSecondAuthorized(payoutId, msg.sender);
    }

    function executePayout(uint256 payoutId) external nonReentrant {
        Payout storage p = _payouts[payoutId];
        if (!hasRole(_orgRole(p.org, APPROVER_ROLE), msg.sender) && !hasRole(_orgRole(p.org, PAYER_ROLE), msg.sender))
        {
            revert NotOrgAdmin(p.org);
        }
        if (p.status != PayoutStatus.Authorized) {
            revert BadStatus(payoutId, p.status, PayoutStatus.Authorized);
        }
        if (p.requireDual && !p.secondApproved) revert DualApprovalRequired(payoutId);

        uint256 bal = balanceOf[p.org];
        if (bal < p.amount) revert InsufficientBalance(bal, p.amount);

        controls.consumeSpend(p.org, p.amount);
        balanceOf[p.org] = bal - p.amount;
        p.status = PayoutStatus.Executed;
        token.safeTransfer(p.payee, p.amount);
        emit PayoutExecuted(payoutId, p.payee, p.amount);
    }

    function cancelPayout(uint256 payoutId) external {
        Payout storage p = _payouts[payoutId];
        if (
            !hasRole(_orgAdminRole(p.org), msg.sender)
                && msg.sender != p.proposer
        ) {
            revert NotOrgAdmin(p.org);
        }
        if (p.status != PayoutStatus.Proposed && p.status != PayoutStatus.Authorized) {
            revert BadStatus(payoutId, p.status, PayoutStatus.Proposed);
        }
        p.status = PayoutStatus.Cancelled;
        emit PayoutCancelled(payoutId);
    }

    function payoutOf(uint256 payoutId) external view returns (Payout memory) {
        return _payouts[payoutId];
    }

    function payoutsOf(address org) external view returns (uint256[] memory) {
        return _payoutsOf[org];
    }

    function orgAdminRole(address org) external pure returns (bytes32) {
        return _orgAdminRole(org);
    }

    function orgRole(address org, bytes32 role) external pure returns (bytes32) {
        return _orgRole(org, role);
    }

    function _orgAdminRole(address org) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked("ORG_ADMIN", org));
    }

    function _orgRole(address org, bytes32 role) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(role, org));
    }
}
// tune-17
