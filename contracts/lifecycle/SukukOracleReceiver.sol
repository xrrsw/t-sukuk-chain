// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

import {ERC165} from "@openzeppelin/contracts/utils/introspection/ERC165.sol";
import {SukukToken} from "../token/SukukToken.sol";

/// @notice Records fictional profit reports; does not hold or send funds.
contract SukukOracleReceiver is ERC165 {
    address public immutable forwarder;
    bytes32 public immutable expectedWorkflowId;
    bytes32 public immutable expectedSukukId;

    uint256 public constant MAX_REPORT_AGE = 1 hours;

    struct ProfitReport {
        uint256 totalProfitWei;
        uint256 observedAt;
        bool received;
    }

    mapping(bytes32 => ProfitReport) public reports;

    error InvalidConfiguration();
    error UnauthorizedForwarder();
    error InvalidMetadata();
    error UnauthorizedWorkflow();
    error InvalidReport();
    error StaleReport();
    error ReportAlreadyReceived();

    event ProfitReportReceived(
        bytes32 indexed periodId,
        uint256 totalProfitWei,
        uint256 observedAt
    );

    constructor(address tokenAddress, address forwarderAddress, bytes32 workflowId) {
        if (tokenAddress.code.length == 0 || forwarderAddress.code.length == 0 || workflowId == bytes32(0)) {
            revert InvalidConfiguration();
        }

        forwarder = forwarderAddress;
        expectedWorkflowId = workflowId;
        expectedSukukId = keccak256(bytes(SukukToken(tokenAddress).sukukId()));
    }

    function onReport(bytes calldata metadata, bytes calldata report) external {
        if (msg.sender != forwarder) {
            revert UnauthorizedForwarder();
        }

        // Workflow identity occupies the first 62 bytes.
        // Production delivery includes a two-byte report ID.
        if (metadata.length != 62 && metadata.length != 64) {
            revert InvalidMetadata();
        }

        if (bytes32(metadata[:32]) != expectedWorkflowId) {
            revert UnauthorizedWorkflow();
        }

        (uint256 chainId, address receiver, bytes32 periodId, bytes32 sukukId, uint256 totalProfitWei, uint256 observedAt) = abi.decode(
            report, (uint256, address, bytes32, bytes32, uint256, uint256));

        if (chainId != block.chainid || receiver != address(this) || periodId == bytes32(0) || sukukId != expectedSukukId || totalProfitWei == 0) {
            revert InvalidReport();
        }

        if (observedAt > block.timestamp || block.timestamp - observedAt > MAX_REPORT_AGE) {
            revert StaleReport();
        }

        if (reports[periodId].received) {
            revert ReportAlreadyReceived();
        }

        reports[periodId] = ProfitReport({
            totalProfitWei: totalProfitWei,
            observedAt: observedAt,
            received: true
        });

        emit ProfitReportReceived(
            periodId,
            totalProfitWei,
            observedAt
        );
    }

    function supportsInterface(bytes4 interfaceId) public view override returns (bool) {
        return interfaceId == bytes4(keccak256("onReport(bytes,bytes)")) || super.supportsInterface(interfaceId);
    }
}