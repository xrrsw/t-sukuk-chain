// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IInvestorRegistry} from "../interfaces/IInvestorRegistry.sol";

/**
 * @title InvestorRegistry
 * @notice Records wallet eligibility and fictional document commitments.
 * @dev No personal identity information or encryption keys may be stored here.
 */
contract InvestorRegistry is Ownable, IInvestorRegistry {
    uint256 public constant MAX_CID_LENGTH = 128;

    struct InvestorRecord {
        bool eligible;
        bytes32 documentHash;
        string documentCid;
        uint64 approvedAt;
    }

    mapping(address => InvestorRecord) private investorRecords;

    error ZeroInvestorAddress();
    error EmptyDocumentHash();
    error InvalidCidLength();
    error InvestorAlreadyApproved();
    error InvestorNotApproved();

    event InvestorApproved(address indexed investor, bytes32 indexed documentHash);
    event InvestorRevoked(address indexed investor);

    constructor(address initialOwner) Ownable(initialOwner) {}

    function approveInvestor(
        address investor,
        bytes32 documentHash,
        string calldata documentCid
    ) external onlyOwner {
        if (investor == address(0)) {
            revert ZeroInvestorAddress();
        }

        if (documentHash == bytes32(0)) {
            revert EmptyDocumentHash();
        }

        uint256 cidLength = bytes(documentCid).length;
        if (cidLength == 0 || cidLength > MAX_CID_LENGTH) {
            revert InvalidCidLength();
        }

        if (investorRecords[investor].eligible) {
            revert InvestorAlreadyApproved();
        }

        investorRecords[investor] = InvestorRecord({
            eligible: true,
            documentHash: documentHash,
            documentCid: documentCid,
            approvedAt: uint64(block.timestamp)
        });

        emit InvestorApproved(investor, documentHash);
    }

    function revokeInvestor(address investor) external onlyOwner {
        if (!investorRecords[investor].eligible) {
            revert InvestorNotApproved();
        }

        investorRecords[investor].eligible = false;
        emit InvestorRevoked(investor);
    }

    function isEligible(address investor) external view returns (bool) {
        return investorRecords[investor].eligible;
    }

    function getInvestorRecord(
        address investor
    ) external view returns (InvestorRecord memory) {
        return investorRecords[investor];
    }
}
