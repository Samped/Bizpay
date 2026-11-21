// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ControlsRegistry
/// @notice Per-org spend policy for Bizpay enterprise payouts.
contract ControlsRegistry {
    struct OrgControls {
        uint256 paymentCap; // 0 = unlimited per payout
        uint256 spendCap; // 0 = unlimited period spend
        uint64 spendPeriod; // seconds
        uint256 spentInPeriod;
        uint64 periodStart;
        uint256 dualApproverThreshold; // 0 = disabled; amounts >= require second approver
        uint32 maxBatchSize; // 0 = unlimited
    }

    mapping(address org => OrgControls) public controlsOf;
    mapping(address org => mapping(address token => bool)) public tokenAllowed;
    mapping(address org => bool) private _hasTokenPolicy;

    event ControlsUpdated(
        address indexed org,
        uint256 paymentCap,
        uint256 spendCap,
        uint64 spendPeriod,
        uint256 dualApproverThreshold,
        uint32 maxBatchSize
    );
    event TokenAllowlistUpdated(address indexed org, address indexed token, bool allowed);

    error ExceedsPaymentCap(uint256 amount, uint256 paymentCap);
    error ExceedsSpendCap(uint256 amount, uint256 remaining);
    error BatchTooLarge(uint256 size, uint32 maxSize);
    error TokenNotAllowed(address token);

    function setControls(
        uint256 paymentCap,
        uint256 spendCap,
        uint64 spendPeriod,
        uint256 dualApproverThreshold,
        uint32 maxBatchSize
    ) external {
        OrgControls storage c = controlsOf[msg.sender];
        c.paymentCap = paymentCap;
        c.spendCap = spendCap;
        c.spendPeriod = spendPeriod;
        c.dualApproverThreshold = dualApproverThreshold;
        c.maxBatchSize = maxBatchSize;
        c.spentInPeriod = 0;
        c.periodStart = uint64(block.timestamp);
        emit ControlsUpdated(
            msg.sender, paymentCap, spendCap, spendPeriod, dualApproverThreshold, maxBatchSize
        );
    }

    function setTokenAllowed(address token, bool allowed) external {
        tokenAllowed[msg.sender][token] = allowed;
        _hasTokenPolicy[msg.sender] = true;
        emit TokenAllowlistUpdated(msg.sender, token, allowed);
    }

    function checkPayment(address org, uint256 amount) public view {
        OrgControls memory c = controlsOf[org];
        if (c.paymentCap != 0 && amount > c.paymentCap) {
            revert ExceedsPaymentCap(amount, c.paymentCap);
        }
    }

    function checkBatchSize(address org, uint256 size) public view {
        OrgControls memory c = controlsOf[org];
        if (c.maxBatchSize != 0 && size > c.maxBatchSize) {
            revert BatchTooLarge(size, c.maxBatchSize);
        }
    }

    function checkToken(address org, address token) public view {
        if (_hasTokenPolicy[org] && !tokenAllowed[org][token]) {
            revert TokenNotAllowed(token);
        }
    }

    function requiresDualApproval(address org, uint256 amount) external view returns (bool) {
        uint256 threshold = controlsOf[org].dualApproverThreshold;
        return threshold != 0 && amount >= threshold;
    }

    function consumeSpend(address org, uint256 amount) external {
        // Anyone can call; vault/batch contracts enforce ownership of org funds separately.
        OrgControls storage c = controlsOf[org];
        if (c.spendCap == 0) return;
        _rollPeriod(c);
        if (c.spentInPeriod + amount > c.spendCap) {
            revert ExceedsSpendCap(amount, c.spendCap - c.spentInPeriod);
        }
        c.spentInPeriod += amount;
    }

    function restoreSpend(address org, uint256 amount) external {
        OrgControls storage c = controlsOf[org];
        if (c.spendCap == 0) return;
        _rollPeriod(c);
        if (amount >= c.spentInPeriod) c.spentInPeriod = 0;
        else c.spentInPeriod -= amount;
    }

    function _rollPeriod(OrgControls storage c) internal {
        if (c.periodStart == 0) {
            c.periodStart = uint64(block.timestamp);
            return;
        }
        if (c.spendPeriod != 0 && block.timestamp >= c.periodStart + c.spendPeriod) {
            c.periodStart = uint64(block.timestamp);
            c.spentInPeriod = 0;
        }
    }
}
// tune-21
