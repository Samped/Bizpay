import { parseAbi, type Address } from "viem";

/** tUSD8 on Aevum testnet: a USDC-style token (FiatTokenV2) with 6 decimals, EIP-2612 and EIP-3009. */
export const TUSD8_ADDRESS: Address = "0x456569838f1d43009A91ebA4263147Afd7233483";
export const TUSD8_DECIMALS = 6;

/** EIP-712 domain of tUSD8. MockUSD8 (local) uses the same name and version. */
export function tusd8Domain(chainId: number, verifyingContract: Address) {
  return { name: "tUSD8", version: "2", chainId, verifyingContract } as const;
}

export const erc20Abi = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
]);

export const eip3009Abi = parseAbi([
  "function authorizationState(address authorizer, bytes32 nonce) view returns (bool)",
  "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s)",
  "function receiveWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s)",
]);

/** @deprecated Starter-kit Checkout ABI kept for examples compatibility. Prefer bizpayEscrowAbi. */
export const checkoutAbi = parseAbi([
  "function token() view returns (address)",
  "function merchant() view returns (address)",
  "function pay(bytes32 orderId, uint256 amount)",
  "function payWithAuthorization(bytes32 orderId, address from, uint256 amount, uint256 validAfter, uint256 validBefore, uint8 v, bytes32 r, bytes32 s)",
  "function authorizationNonce(bytes32 orderId) view returns (bytes32)",
  "function isPaid(bytes32 orderId) view returns (bool)",
  "function paymentOf(bytes32 orderId) view returns ((address payer, uint64 paidAt, uint256 amount))",
  "event Paid(bytes32 indexed orderId, address indexed payer, uint256 amount)",
  "error AlreadyPaid(bytes32 orderId)",
  "error ZeroAmount()",
  "error ZeroAddress()",
]);

export const PayeeKind = { Vendor: 0, Employee: 1, Recipient: 2 } as const;
export type PayeeKindCode = (typeof PayeeKind)[keyof typeof PayeeKind];

export const payeeRegistryAbi = parseAbi([
  "function register(string displayName, string metadataURI, uint8 kind)",
  "function setAllowlistMode(bool enabled)",
  "function setPayeeAllowed(address payee, bool allowed)",
  "function requireAllowed(address org, address payee) view",
  "function identityHash(string displayName) pure returns (bytes32)",
  "function isRegistered(address account) view returns (bool)",
  "function identityHashOf(address account) view returns (bytes32)",
  "function accountOfHash(bytes32 identityHash) view returns (address)",
  "function orgAllowlist(address org, address payee) view returns (bool)",
  "function orgUsesAllowlist(address org) view returns (bool)",
  "function payeeOf(address account) view returns ((bytes32 identityHash, string metadataURI, uint64 registeredAt, string displayName, uint8 kind))",
  "event PayeeRegistered(address indexed account, bytes32 indexed identityHash, string displayName, uint8 kind)",
  "event PayeeUpdated(address indexed account, bytes32 indexed identityHash, string displayName, uint8 kind)",
  "event OrgAllowlistUpdated(address indexed org, address indexed payee, bool allowed)",
  "event OrgAllowlistMode(address indexed org, bool enabled)",
  "error EmptyDisplayName()",
  "error IdentityHashCollision(bytes32 identityHash, address existing)",
  "error NotRegistered(address account)",
  "error PayeeNotAllowed(address org, address payee)",
]);

export const controlsRegistryAbi = parseAbi([
  "function setControls(uint256 paymentCap, uint256 spendCap, uint64 spendPeriod, uint256 dualApproverThreshold, uint32 maxBatchSize)",
  "function setTokenAllowed(address token, bool allowed)",
  "function controlsOf(address org) view returns (uint256 paymentCap, uint256 spendCap, uint64 spendPeriod, uint256 spentInPeriod, uint64 periodStart, uint256 dualApproverThreshold, uint32 maxBatchSize)",
  "function tokenAllowed(address org, address token) view returns (bool)",
  "function requiresDualApproval(address org, uint256 amount) view returns (bool)",
  "event ControlsUpdated(address indexed org, uint256 paymentCap, uint256 spendCap, uint64 spendPeriod, uint256 dualApproverThreshold, uint32 maxBatchSize)",
  "event TokenAllowlistUpdated(address indexed org, address indexed token, bool allowed)",
  "error ExceedsPaymentCap(uint256 amount, uint256 paymentCap)",
  "error ExceedsSpendCap(uint256 amount, uint256 remaining)",
  "error BatchTooLarge(uint256 size, uint32 maxSize)",
  "error TokenNotAllowed(address token)",
]);

export const bizpayEscrowAbi = parseAbi([
  "function token() view returns (address)",
  "function payeeRegistry() view returns (address)",
  "function nextAgreementId() view returns (uint256)",
  "function setBuyerControls(uint256 paymentCap, uint256 spendCap, uint64 spendPeriod)",
  "function controlsOf(address buyer) view returns (uint256 paymentCap, uint256 spendCap, uint64 spendPeriod, uint256 spentInPeriod, uint64 periodStart)",
  "function createAgreement(address supplier, uint256 amount, bytes32 paymentRef, bytes32 documentHash, bytes32 descriptionHash, uint64 expiresAt, address approver, bool requirePayeeConfirmation) returns (uint256 agreementId)",
  "function accept(uint256 agreementId)",
  "function decline(uint256 agreementId)",
  "function cancel(uint256 agreementId)",
  "function fund(uint256 agreementId)",
  "function authorizeAndRelease(uint256 agreementId)",
  "function refundExpired(uint256 agreementId)",
  "function agreementOf(uint256 agreementId) view returns ((address buyer, address supplier, address approver, uint256 amount, uint64 createdAt, uint64 expiresAt, uint8 status, bytes32 paymentRef, bytes32 documentHash, bytes32 descriptionHash, bool requirePayeeConfirmation))",
  "function agreementsOf(address account) view returns (uint256[])",
  "function paymentFingerprint(address buyer, address supplier, bytes32 paymentRef, uint256 amount) pure returns (bytes32)",
  "function agreementOfFingerprint(bytes32 fingerprint) view returns (uint256)",
  "event ControlsUpdated(address indexed buyer, uint256 paymentCap, uint256 spendCap, uint64 spendPeriod)",
  "event AgreementCreated(uint256 indexed agreementId, address indexed buyer, address indexed supplier, uint256 amount, bytes32 paymentRef, bytes32 fingerprint, uint8 kind)",
  "event SupplierAccepted(uint256 indexed agreementId, address indexed supplier)",
  "event SupplierDeclined(uint256 indexed agreementId, address indexed supplier)",
  "event EscrowFunded(uint256 indexed agreementId, address indexed payer, uint256 amount)",
  "event PaymentAuthorized(uint256 indexed agreementId, address indexed approver)",
  "event PaymentReleased(uint256 indexed agreementId, address indexed recipient, uint256 amount)",
  "event AgreementCancelled(uint256 indexed agreementId, address indexed buyer)",
  "event RefundIssued(uint256 indexed agreementId, address indexed recipient, uint256 amount)",
  "error ZeroAddress()",
  "error ZeroAmount()",
  "error InvalidExpiry()",
  "error EmptyPaymentRef()",
  "error NotBuyer(uint256 agreementId)",
  "error NotSupplier(uint256 agreementId)",
  "error NotApprover(uint256 agreementId)",
  "error BadStatus(uint256 agreementId, uint8 current, uint8 expected)",
  "error DuplicatePayment(bytes32 fingerprint, uint256 existingId)",
  "error ExceedsPaymentCap(uint256 amount, uint256 paymentCap)",
  "error ExceedsSpendCap(uint256 amount, uint256 remaining)",
  "error PayeeNotRegistered(address supplier)",
  "error NotExpired(uint256 agreementId)",
  "error StillActive(uint256 agreementId)",
]);

export const orgVaultAbi = parseAbi([
  "function token() view returns (address)",
  "function controls() view returns (address)",
  "function payeeRegistry() view returns (address)",
  "function nextPayoutId() view returns (uint256)",
  "function balanceOf(address org) view returns (uint256)",
  "function bootstrapOrg(address org)",
  "function grantOrgRole(address org, bytes32 role, address account)",
  "function revokeOrgRole(address org, bytes32 role, address account)",
  "function deposit(address org, uint256 amount)",
  "function withdraw(address org, uint256 amount)",
  "function proposePayout(address org, address payee, uint256 amount, bytes32 paymentRef, uint8 kind) returns (uint256 payoutId)",
  "function authorizePayout(uint256 payoutId)",
  "function secondAuthorizePayout(uint256 payoutId)",
  "function executePayout(uint256 payoutId)",
  "function cancelPayout(uint256 payoutId)",
  "function payoutOf(uint256 payoutId) view returns ((address org, address payee, address proposer, address approver, address secondApprover, uint256 amount, bytes32 paymentRef, uint8 kind, uint8 status, bool requireDual, bool secondApproved, uint64 createdAt))",
  "function payoutsOf(address org) view returns (uint256[])",
  "function orgAdminRole(address org) pure returns (bytes32)",
  "function orgRole(address org, bytes32 role) pure returns (bytes32)",
  "function PAYER_ROLE() view returns (bytes32)",
  "function APPROVER_ROLE() view returns (bytes32)",
  "function VIEWER_ROLE() view returns (bytes32)",
  "function hasRole(bytes32 role, address account) view returns (bool)",
  "event Deposited(address indexed org, address indexed from, uint256 amount)",
  "event Withdrawn(address indexed org, address indexed to, uint256 amount)",
  "event PayoutProposed(uint256 indexed payoutId, address indexed org, address indexed payee, uint256 amount, bytes32 paymentRef, uint8 kind)",
  "event PayoutAuthorized(uint256 indexed payoutId, address indexed approver)",
  "event PayoutSecondAuthorized(uint256 indexed payoutId, address indexed approver)",
  "event PayoutExecuted(uint256 indexed payoutId, address indexed payee, uint256 amount)",
  "event PayoutCancelled(uint256 indexed payoutId)",
  "error ZeroAddress()",
  "error ZeroAmount()",
  "error EmptyPaymentRef()",
  "error InsufficientBalance(uint256 have, uint256 need)",
  "error BadStatus(uint256 payoutId, uint8 current, uint8 expected)",
  "error DuplicatePayment(bytes32 fingerprint, uint256 existingId)",
  "error NotOrgAdmin(address org)",
  "error DualApprovalRequired(uint256 payoutId)",
  "error AlreadySecondApproved(uint256 payoutId)",
  "error SameApprover(uint256 payoutId)",
]);

export const batchPayoutAbi = parseAbi([
  "function token() view returns (address)",
  "function controls() view returns (address)",
  "function nextRunId() view returns (uint256)",
  "function createRun(bytes32 merkleRoot, uint256 totalAmount, uint256 recipientCount, bytes32 paymentRef) returns (uint256 runId)",
  "function fundRun(uint256 runId)",
  "function authorizeRun(uint256 runId)",
  "function claim(uint256 runId, address account, uint256 amount, bytes32[] proof)",
  "function closeAndRefund(uint256 runId)",
  "function cancelUnfunded(uint256 runId)",
  "function runOf(uint256 runId) view returns ((address org, address approver, bytes32 merkleRoot, bytes32 paymentRef, uint256 totalAmount, uint256 claimedAmount, uint256 recipientCount, uint8 status, uint64 createdAt))",
  "function runsOf(address org) view returns (uint256[])",
  "function leafOf(address account, uint256 amount) pure returns (bytes32)",
  "function claimed(uint256 runId, bytes32 leaf) view returns (bool)",
  "event RunCreated(uint256 indexed runId, address indexed org, bytes32 merkleRoot, uint256 totalAmount, uint256 recipientCount, bytes32 paymentRef)",
  "event RunFunded(uint256 indexed runId, uint256 amount)",
  "event RunAuthorized(uint256 indexed runId, address indexed approver)",
  "event Claimed(uint256 indexed runId, address indexed account, uint256 amount)",
  "event RunClosed(uint256 indexed runId)",
  "event RunCancelled(uint256 indexed runId)",
  "event Refunded(uint256 indexed runId, address indexed org, uint256 amount)",
]);

export const tokenDistributorAbi = parseAbi([
  "function nextCampaignId() view returns (uint256)",
  "function createCampaign(address token, bytes32 merkleRoot, uint256 totalAmount, uint64 startTime, uint64 endTime, bytes32 campaignRef) returns (uint256 campaignId)",
  "function fundCampaign(uint256 campaignId)",
  "function claim(uint256 campaignId, address account, uint256 amount, bytes32[] proof)",
  "function clawback(uint256 campaignId)",
  "function pause()",
  "function unpause()",
  "function campaignOf(uint256 campaignId) view returns ((address creator, address token, bytes32 merkleRoot, bytes32 campaignRef, uint256 totalAmount, uint256 claimedAmount, uint64 startTime, uint64 endTime, bool funded, bool closed))",
  "function campaignsOf(address creator) view returns (uint256[])",
  "function leafOf(address account, uint256 amount) pure returns (bytes32)",
  "function claimed(uint256 campaignId, bytes32 leaf) view returns (bool)",
  "event CampaignCreated(uint256 indexed campaignId, address indexed creator, address indexed token, bytes32 merkleRoot, uint256 totalAmount, uint64 startTime, uint64 endTime, bytes32 campaignRef)",
  "event CampaignFunded(uint256 indexed campaignId, uint256 amount)",
  "event Claimed(uint256 indexed campaignId, address indexed account, uint256 amount)",
  "event CampaignClosed(uint256 indexed campaignId)",
  "event Clawback(uint256 indexed campaignId, address indexed to, uint256 amount)",
]);

/** Agreement status enum matching BizpayEscrow.Status */
export const AgreementStatus = {
  None: 0,
  AwaitingSupplier: 1,
  Accepted: 2,
  Funded: 3,
  Released: 4,
  Declined: 5,
  Cancelled: 6,
  Refunded: 7,
} as const;

export type AgreementStatusCode = (typeof AgreementStatus)[keyof typeof AgreementStatus];

export const PayoutStatus = {
  None: 0,
  Proposed: 1,
  Authorized: 2,
  Executed: 3,
  Cancelled: 4,
} as const;

export const BatchRunStatus = {
  None: 0,
  Created: 1,
  Funded: 2,
  Authorized: 3,
  Closed: 4,
  Cancelled: 5,
} as const;

export const PayoutKind = { Business: 0, Employee: 1, Other: 2 } as const;
// tune-13
