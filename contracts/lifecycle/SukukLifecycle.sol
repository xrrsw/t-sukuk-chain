// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {SukukToken} from "../token/SukukToken.sol";
import {SukukOracleReceiver} from "./SukukOracleReceiver.sol";

/// @notice Profit distribution prototype using test ETH
contract SukukLifecycle is Ownable, ReentrancyGuard {
    SukukToken public immutable token;
    SukukOracleReceiver public oracleReceiver;
    
    error InvalidOracleReceiver();
    error OracleAlreadyConfigured();
    error OracleReportMissing();
    error OracleProfitMismatch(uint256 reported, uint256 supplied);

event OracleReceiverConfigured(address indexed receiver);

    // Funds reserved exclusively for principal redemption.
    uint256 public principalReserve;
    uint256 public totalPrincipalPaid;

    struct Distribution {
        bytes32 periodId;
        uint256 snapshotBlock;
        uint256 totalSupplyAtSnapshot;
        uint256 totalProfit;
        uint256 totalClaimed;
    }

    Distribution[] public distributions;

    mapping(bytes32 => bool) public periodUsed;
    mapping(uint256 => mapping(address => bool)) public hasClaimed;

    error ZeroTokenAddress();
    error EmptyPeriodId();
    error PeriodAlreadyUsed();
    error ZeroProfit();
    error NoTokensAtSnapshot();
    error DistributionNotFound();
    error AlreadyClaimed();
    error InvestorNotEligible();
    error NothingToClaim();
    error PaymentFailed();
    error TokenAlreadyMatured();
    error ZeroPrincipalFunding();
    error RedemptionNotMatured();
    error InvalidRedemptionAmount();
    error InsufficientPrincipalReserve(uint256 available, uint256 required);
    error LifecycleNotConfigured();

    event DistributionCreated(
        uint256 indexed distributionId,
        bytes32 indexed periodId,
        uint256 snapshotBlock,
        uint256 totalProfit,
        uint256 totalSupplyAtSnapshot
    );

    event ProfitClaimed(
        uint256 indexed distributionId,
        address indexed investor,
        uint256 amount
    );

    event PrincipalFunded(address indexed funder, uint256 amount);

    event PrincipalRedeemed(
        address indexed investor,
        uint256 tokenAmount,
        uint256 principalAmount
    );

    constructor(address tokenAddress) Ownable(_getTokenOwner(tokenAddress)) {
        token = SukukToken(tokenAddress);
    }

    function _getTokenOwner(address tokenAddress ) private view returns (address) {
        if (tokenAddress == address(0)) {
            revert ZeroTokenAddress();
        }
        
        return SukukToken(tokenAddress).owner();
    }

    /// @notice Permanently enables oracle checks for new distributions.
    /// @dev Issuer must verify the receiver's forwarder and workflow identity.
    function configureOracleReceiver(address receiverAddress) external onlyOwner {
        if (address(oracleReceiver) != address(0)) {
            revert OracleAlreadyConfigured();
        }

        if (receiverAddress.code.length == 0) {
            revert InvalidOracleReceiver();
        }

        SukukOracleReceiver candidate = SukukOracleReceiver(receiverAddress);

        if (candidate.expectedSukukId() != keccak256(bytes(token.sukukId()))) {
            revert InvalidOracleReceiver();
        }

        oracleReceiver = candidate;
        emit OracleReceiverConfigured(receiverAddress);
    }

    /// @notice Creates a fully funded distribution.
    /// @dev Ownership is measured at the previous completed block.
    function createDistribution(bytes32 periodId) external payable onlyOwner nonReentrant {
        if (periodId == bytes32(0)) revert EmptyPeriodId();
        if (periodUsed[periodId]) revert PeriodAlreadyUsed();
        if (msg.value == 0) revert ZeroProfit();
        if (block.timestamp >= token.maturityAt()) {
            revert TokenAlreadyMatured();
        }

        // Once configured, every new distribution requires an oracle report.
        // Reports remain stored; periodUsed prevents funding the same period twice.
        if (address(oracleReceiver) != address(0)) {
            (uint256 reportedProfit, , bool received) = oracleReceiver.reports(periodId);

            if (!received) {
                revert OracleReportMissing();
            }

            if (msg.value != reportedProfit) {
                revert OracleProfitMismatch(reportedProfit, msg.value);
            }
        }

        uint256 snapshotBlock = block.number - 1;
        uint256 supply = token.totalSupplyAt(snapshotBlock);

        if (supply == 0) revert NoTokensAtSnapshot();

        uint256 distributionId = distributions.length;

        periodUsed[periodId] = true;

        distributions.push(
            Distribution({
                periodId: periodId,
                snapshotBlock: snapshotBlock,
                totalSupplyAtSnapshot: supply,
                totalProfit: msg.value,
                totalClaimed: 0
            })
        );

        emit DistributionCreated(
            distributionId,
            periodId,
            snapshotBlock,
            msg.value,
            supply
        );
    }
    
    /// @notice Deposits test ETH reserved exclusively for principal payments.
    function fundPrincipal() external payable onlyOwner nonReentrant {
        if (msg.value == 0) {
            revert ZeroPrincipalFunding();
        }

        principalReserve += msg.value;

        emit PrincipalFunded(msg.sender, msg.value);
    }

    /// @notice Calculates principal in wei for a token amount in base units.
    /// @dev Fractional-token calculations round down to the nearest wei.

    function previewRedemption(uint256 tokenAmount) public view returns (uint256) {
        return Math.mulDiv(tokenAmount, token.faceValuePerToken(), 10 ** uint256(token.decimals()));
    }

    /// @notice Burns the caller's approved tokens and pays principal
    function redeem(uint256 tokenAmount) external nonReentrant {
        if (block.timestamp < token.maturityAt()) {
            revert RedemptionNotMatured();
        }

        if (token.lifecycleContract() != address(this)) {
            revert LifecycleNotConfigured();
        }

        if (!token.registry().isEligible(msg.sender)) {
            revert InvestorNotEligible();
        }

        if (tokenAmount == 0) {
            revert InvalidRedemptionAmount();
        }

        uint256 principalAmount = previewRedemption(tokenAmount);

        // Never burn tokens for a zero-value payment.
        if (principalAmount == 0) {
            revert InvalidRedemptionAmount();
        }

        if (principalAmount > principalReserve) {
            revert InsufficientPrincipalReserve(principalReserve, principalAmount);
        }

        principalReserve -= principalAmount;
        totalPrincipalPaid += principalAmount;

        // Checks allowance and balance, then burns the investor's tokens.
        token.redeemBurn(msg.sender, tokenAmount);

        (bool success, ) = payable(msg.sender).call{value: principalAmount}("");

        if (!success) {
            revert PaymentFailed();
        }

        emit PrincipalRedeemed(msg.sender, tokenAmount, principalAmount);
    }

    function distributionCount() external view returns (uint256) {
        return distributions.length;
    }

    /// @notice Returns unpaid profit for an investor, in wei.
    /// @dev Current registry eligibility is checked when claiming.
    function claimableProfit(uint256 distributionId, address investor) public view returns (uint256) {
        if (distributionId >= distributions.length) {
            revert DistributionNotFound();
        }

        if (hasClaimed[distributionId][investor]) {
            return 0;
        }

        Distribution storage distribution = distributions[distributionId];

        uint256 historicalBalance = token.balanceOfAt(investor, distribution.snapshotBlock);

        // Integer division rounds down to the nearest wei.
        return Math.mulDiv(historicalBalance, distribution.totalProfit, distribution.totalSupplyAtSnapshot);
    }

    /// @notice Claims the caller's profit once per distribution
    function claimProfit(uint256 distributionId) external nonReentrant {
        if (distributionId >= distributions.length) {
            revert DistributionNotFound();
        }

        if (hasClaimed[distributionId][msg.sender]) {
            revert AlreadyClaimed();
        }

        if (!token.registry().isEligible(msg.sender)) {
            revert InvestorNotEligible();
        }

        uint256 amount = claimableProfit(distributionId, msg.sender);

        if (amount == 0) revert NothingToClaim();

        // Update state before sending funds
        hasClaimed[distributionId][msg.sender] = true;
        distributions[distributionId].totalClaimed += amount;

        (bool success, ) = payable(msg.sender).call{value: amount}("");
        if (!success) revert PaymentFailed();

        emit ProfitClaimed(
            distributionId,
            msg.sender,
            amount
        );
    }
}