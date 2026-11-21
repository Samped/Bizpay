// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title PayeeRegistry
/// @notice Binds wallets to display identities and org allowlists for Bizpay payouts.
contract PayeeRegistry {
    enum PayeeKind {
        Vendor,
        Employee,
        Recipient
    }

    struct Payee {
        bytes32 identityHash;
        string metadataURI;
        uint64 registeredAt;
        string displayName;
        PayeeKind kind;
    }

    mapping(address account => Payee) private _payees;
    mapping(bytes32 identityHash => address account) public accountOfHash;
    /// @dev org => payee => allowed for that org's payouts
    mapping(address org => mapping(address payee => bool)) public orgAllowlist;
    mapping(address org => bool) public orgUsesAllowlist;

    event PayeeRegistered(
        address indexed account, bytes32 indexed identityHash, string displayName, PayeeKind kind
    );
    event PayeeUpdated(
        address indexed account, bytes32 indexed identityHash, string displayName, PayeeKind kind
    );
    event OrgAllowlistUpdated(address indexed org, address indexed payee, bool allowed);
    event OrgAllowlistMode(address indexed org, bool enabled);

    error EmptyDisplayName();
    error IdentityHashCollision(bytes32 identityHash, address existing);
    error NotRegistered(address account);
    error PayeeNotAllowed(address org, address payee);

    function register(string calldata displayName, string calldata metadataURI, PayeeKind kind)
        external
    {
        if (bytes(displayName).length == 0) revert EmptyDisplayName();
        bytes32 hash = identityHash(displayName);

        address existing = accountOfHash[hash];
        if (existing != address(0) && existing != msg.sender) {
            revert IdentityHashCollision(hash, existing);
        }

        Payee storage payee = _payees[msg.sender];
        bool first = payee.registeredAt == 0;

        if (!first && payee.identityHash != hash) {
            delete accountOfHash[payee.identityHash];
        }

        payee.identityHash = hash;
        payee.metadataURI = metadataURI;
        payee.displayName = displayName;
        payee.kind = kind;
        if (first) {
            payee.registeredAt = uint64(block.timestamp);
            emit PayeeRegistered(msg.sender, hash, displayName, kind);
        } else {
            emit PayeeUpdated(msg.sender, hash, displayName, kind);
        }
        accountOfHash[hash] = msg.sender;
    }

    function setAllowlistMode(bool enabled) external {
        orgUsesAllowlist[msg.sender] = enabled;
        emit OrgAllowlistMode(msg.sender, enabled);
    }

    function setPayeeAllowed(address payee, bool allowed) external {
        orgAllowlist[msg.sender][payee] = allowed;
        emit OrgAllowlistUpdated(msg.sender, payee, allowed);
    }

    function requireAllowed(address org, address payee) external view {
        if (orgUsesAllowlist[org] && !orgAllowlist[org][payee]) {
            revert PayeeNotAllowed(org, payee);
        }
    }

    function identityHash(string memory displayName) public pure returns (bytes32) {
        return keccak256(bytes(displayName));
    }

    function isRegistered(address account) public view returns (bool) {
        return _payees[account].registeredAt != 0;
    }

    function payeeOf(address account) external view returns (Payee memory) {
        if (!isRegistered(account)) revert NotRegistered(account);
        return _payees[account];
    }

    function identityHashOf(address account) external view returns (bytes32) {
        if (!isRegistered(account)) revert NotRegistered(account);
        return _payees[account].identityHash;
    }
}
// tune-20
