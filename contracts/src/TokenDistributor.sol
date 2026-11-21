// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title TokenDistributor
/// @notice Merkle claim campaigns for token distribution (airdrops / rewards).
contract TokenDistributor is ReentrancyGuard, Pausable, Ownable {
    using SafeERC20 for IERC20;

    struct Campaign {
        address creator;
        IERC20 token;
        bytes32 merkleRoot;
        bytes32 campaignRef;
        uint256 totalAmount;
        uint256 claimedAmount;
        uint64 startTime;
        uint64 endTime;
        bool funded;
        bool closed;
    }

    uint256 public nextCampaignId = 1;
    mapping(uint256 campaignId => Campaign) private _campaigns;
    mapping(uint256 campaignId => mapping(bytes32 leaf => bool)) public claimed;
    mapping(address creator => uint256[] campaignIds) private _campaignsOf;

    event CampaignCreated(
        uint256 indexed campaignId,
        address indexed creator,
        address indexed token,
        bytes32 merkleRoot,
        uint256 totalAmount,
        uint64 startTime,
        uint64 endTime,
        bytes32 campaignRef
    );
    event CampaignFunded(uint256 indexed campaignId, uint256 amount);
    event Claimed(uint256 indexed campaignId, address indexed account, uint256 amount);
    event CampaignClosed(uint256 indexed campaignId);
    event Clawback(uint256 indexed campaignId, address indexed to, uint256 amount);

    error ZeroAddress();
    error ZeroAmount();
    error EmptyRoot();
    error EmptyRef();
    error InvalidWindow();
    error NotCreator(uint256 campaignId);
    error NotFunded(uint256 campaignId);
    error AlreadyFunded(uint256 campaignId);
    error Closed(uint256 campaignId);
    error NotStarted(uint256 campaignId);
    error Ended(uint256 campaignId);
    error NotEnded(uint256 campaignId);
    error AlreadyClaimed(bytes32 leaf);
    error InvalidProof();

    constructor(address initialOwner) Ownable(initialOwner) {}

    function createCampaign(
        IERC20 token,
        bytes32 merkleRoot,
        uint256 totalAmount,
        uint64 startTime,
        uint64 endTime,
        bytes32 campaignRef
    ) external returns (uint256 campaignId) {
        if (address(token) == address(0)) revert ZeroAddress();
        if (merkleRoot == bytes32(0)) revert EmptyRoot();
        if (totalAmount == 0) revert ZeroAmount();
        if (campaignRef == bytes32(0)) revert EmptyRef();
        if (endTime <= startTime) revert InvalidWindow();

        campaignId = nextCampaignId++;
        _campaigns[campaignId] = Campaign({
            creator: msg.sender,
            token: token,
            merkleRoot: merkleRoot,
            campaignRef: campaignRef,
            totalAmount: totalAmount,
            claimedAmount: 0,
            startTime: startTime,
            endTime: endTime,
            funded: false,
            closed: false
        });
        _campaignsOf[msg.sender].push(campaignId);
        emit CampaignCreated(
            campaignId,
            msg.sender,
            address(token),
            merkleRoot,
            totalAmount,
            startTime,
            endTime,
            campaignRef
        );
    }

    function fundCampaign(uint256 campaignId) external nonReentrant whenNotPaused {
        Campaign storage c = _campaigns[campaignId];
        if (msg.sender != c.creator) revert NotCreator(campaignId);
        if (c.funded) revert AlreadyFunded(campaignId);
        if (c.closed) revert Closed(campaignId);
        c.funded = true;
        c.token.safeTransferFrom(msg.sender, address(this), c.totalAmount);
        emit CampaignFunded(campaignId, c.totalAmount);
    }

    function claim(uint256 campaignId, address account, uint256 amount, bytes32[] calldata proof)
        external
        nonReentrant
        whenNotPaused
    {
        Campaign storage c = _campaigns[campaignId];
        if (!c.funded) revert NotFunded(campaignId);
        if (c.closed) revert Closed(campaignId);
        if (block.timestamp < c.startTime) revert NotStarted(campaignId);
        if (block.timestamp > c.endTime) revert Ended(campaignId);

        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(account, amount))));
        if (claimed[campaignId][leaf]) revert AlreadyClaimed(leaf);
        if (!MerkleProof.verify(proof, c.merkleRoot, leaf)) revert InvalidProof();

        claimed[campaignId][leaf] = true;
        c.claimedAmount += amount;
        c.token.safeTransfer(account, amount);
        emit Claimed(campaignId, account, amount);
    }

    function clawback(uint256 campaignId) external nonReentrant {
        Campaign storage c = _campaigns[campaignId];
        if (msg.sender != c.creator) revert NotCreator(campaignId);
        if (!c.funded) revert NotFunded(campaignId);
        if (block.timestamp <= c.endTime) revert NotEnded(campaignId);
        uint256 leftover = c.totalAmount - c.claimedAmount;
        c.closed = true;
        if (leftover > 0) {
            c.token.safeTransfer(c.creator, leftover);
            emit Clawback(campaignId, c.creator, leftover);
        }
        emit CampaignClosed(campaignId);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function campaignOf(uint256 campaignId) external view returns (Campaign memory) {
        return _campaigns[campaignId];
    }

    function campaignsOf(address creator) external view returns (uint256[] memory) {
        return _campaignsOf[creator];
    }

    function leafOf(address account, uint256 amount) external pure returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(account, amount))));
    }
}
// tune-19
