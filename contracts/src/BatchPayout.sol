// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ControlsRegistry} from "./ControlsRegistry.sol";

/// @title BatchPayout
/// @notice Merkle-based payroll / batch business payouts.
contract BatchPayout is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum RunStatus {
        None,
        Created,
        Funded,
        Authorized,
        Closed,
        Cancelled
    }

    struct Run {
        address org;
        address approver;
        bytes32 merkleRoot;
        bytes32 paymentRef;
        uint256 totalAmount;
        uint256 claimedAmount;
        uint256 recipientCount;
        RunStatus status;
        uint64 createdAt;
    }

    IERC20 public immutable token;
    ControlsRegistry public immutable controls;

    uint256 public nextRunId = 1;
    mapping(uint256 runId => Run) private _runs;
    mapping(uint256 runId => mapping(bytes32 leaf => bool)) public claimed;
    mapping(address org => uint256[] runIds) private _runsOf;

    event RunCreated(
        uint256 indexed runId,
        address indexed org,
        bytes32 merkleRoot,
        uint256 totalAmount,
        uint256 recipientCount,
        bytes32 paymentRef
    );
    event RunFunded(uint256 indexed runId, uint256 amount);
    event RunAuthorized(uint256 indexed runId, address indexed approver);
    event Claimed(uint256 indexed runId, address indexed account, uint256 amount);
    event RunClosed(uint256 indexed runId);
    event RunCancelled(uint256 indexed runId);
    event Refunded(uint256 indexed runId, address indexed org, uint256 amount);

    error ZeroAddress();
    error ZeroAmount();
    error EmptyRoot();
    error EmptyPaymentRef();
    error BadStatus(uint256 runId, RunStatus current, RunStatus expected);
    error AlreadyClaimed(bytes32 leaf);
    error InvalidProof();
    error NotOrg(address org);
    error NothingToRefund();

    constructor(IERC20 token_, ControlsRegistry controls_) {
        if (address(token_) == address(0) || address(controls_) == address(0)) revert ZeroAddress();
        token = token_;
        controls = controls_;
    }

    function createRun(
        bytes32 merkleRoot,
        uint256 totalAmount,
        uint256 recipientCount,
        bytes32 paymentRef
    ) external returns (uint256 runId) {
        if (merkleRoot == bytes32(0)) revert EmptyRoot();
        if (totalAmount == 0) revert ZeroAmount();
        if (paymentRef == bytes32(0)) revert EmptyPaymentRef();
        controls.checkPayment(msg.sender, totalAmount);
        controls.checkBatchSize(msg.sender, recipientCount);
        controls.checkToken(msg.sender, address(token));

        runId = nextRunId++;
        _runs[runId] = Run({
            org: msg.sender,
            approver: address(0),
            merkleRoot: merkleRoot,
            paymentRef: paymentRef,
            totalAmount: totalAmount,
            claimedAmount: 0,
            recipientCount: recipientCount,
            status: RunStatus.Created,
            createdAt: uint64(block.timestamp)
        });
        _runsOf[msg.sender].push(runId);
        emit RunCreated(runId, msg.sender, merkleRoot, totalAmount, recipientCount, paymentRef);
    }

    function fundRun(uint256 runId) external nonReentrant {
        Run storage r = _runs[runId];
        if (msg.sender != r.org) revert NotOrg(r.org);
        if (r.status != RunStatus.Created) revert BadStatus(runId, r.status, RunStatus.Created);
        controls.consumeSpend(r.org, r.totalAmount);
        r.status = RunStatus.Funded;
        token.safeTransferFrom(msg.sender, address(this), r.totalAmount);
        emit RunFunded(runId, r.totalAmount);
    }

    function authorizeRun(uint256 runId) external {
        Run storage r = _runs[runId];
        if (msg.sender != r.org) revert NotOrg(r.org);
        if (r.status != RunStatus.Funded) revert BadStatus(runId, r.status, RunStatus.Funded);
        r.status = RunStatus.Authorized;
        r.approver = msg.sender;
        emit RunAuthorized(runId, msg.sender);
    }

    function claim(uint256 runId, address account, uint256 amount, bytes32[] calldata proof)
        external
        nonReentrant
    {
        Run storage r = _runs[runId];
        if (r.status != RunStatus.Authorized) revert BadStatus(runId, r.status, RunStatus.Authorized);
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(account, amount))));
        if (claimed[runId][leaf]) revert AlreadyClaimed(leaf);
        if (!MerkleProof.verify(proof, r.merkleRoot, leaf)) revert InvalidProof();
        claimed[runId][leaf] = true;
        r.claimedAmount += amount;
        token.safeTransfer(account, amount);
        emit Claimed(runId, account, amount);
    }

    function closeAndRefund(uint256 runId) external nonReentrant {
        Run storage r = _runs[runId];
        if (msg.sender != r.org) revert NotOrg(r.org);
        if (r.status != RunStatus.Authorized && r.status != RunStatus.Funded) {
            revert BadStatus(runId, r.status, RunStatus.Authorized);
        }
        uint256 leftover = r.totalAmount - r.claimedAmount;
        r.status = RunStatus.Closed;
        if (leftover > 0) {
            controls.restoreSpend(r.org, leftover);
            token.safeTransfer(r.org, leftover);
            emit Refunded(runId, r.org, leftover);
        } else {
            // silence NothingToRefund path — closing with zero leftover is fine
        }
        emit RunClosed(runId);
    }

    function cancelUnfunded(uint256 runId) external {
        Run storage r = _runs[runId];
        if (msg.sender != r.org) revert NotOrg(r.org);
        if (r.status != RunStatus.Created) revert BadStatus(runId, r.status, RunStatus.Created);
        r.status = RunStatus.Cancelled;
        emit RunCancelled(runId);
    }

    function runOf(uint256 runId) external view returns (Run memory) {
        return _runs[runId];
    }

    function runsOf(address org) external view returns (uint256[] memory) {
        return _runsOf[org];
    }

    function leafOf(address account, uint256 amount) external pure returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(account, amount))));
    }
}
// tune-18
