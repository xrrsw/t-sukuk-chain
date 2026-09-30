// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IInvestorRegistry} from "../interfaces/IInvestorRegistry.sol";

/**
 * @title SukukToken
 * @notice ERC-20 sukuk with issuance metadata and registry-gated transfers.
 */
contract SukukToken is ERC20, Ownable {
    IInvestorRegistry public immutable registry;

    string public sukukId;
    string public description;
    uint256 public faceValuePerToken;
    uint64 public issuedAt;
    uint64 public maturityAt;
    uint256 public issuanceCap;

    error ZeroRegistryAddress();
    error EmptySukukId();
    error InvalidMaturity();
    error SenderNotEligible(address account);
    error RecipientNotEligible(address account);
    error IssuanceCapExceeded(uint256 cap, uint256 attempted);

    event TokensAllocated(address indexed investor, uint256 amount);

    struct IssuanceMetadata {
        string name;
        string symbol;
        string sukukId;
        string description;
        uint256 faceValuePerToken;
        uint64 issuedAt;
        uint64 maturityAt;
        uint256 issuanceCap;
        uint256 totalSupply;
        address registry;
    }

    constructor(
        string memory name_,
        string memory symbol_,
        address registry_,
        address initialOwner_,
        string memory sukukId_,
        string memory description_,
        uint256 faceValuePerToken_,
        uint64 maturityAt_,
        uint256 issuanceCap_
    ) ERC20(name_, symbol_) Ownable(initialOwner_) {
        if (registry_ == address(0)) {
            revert ZeroRegistryAddress();
        }
        if (bytes(sukukId_).length == 0) {
            revert EmptySukukId();
        }
        if (maturityAt_ <= block.timestamp) {
            revert InvalidMaturity();
        }

        registry = IInvestorRegistry(registry_);
        sukukId = sukukId_;
        description = description_;
        faceValuePerToken = faceValuePerToken_;
        issuedAt = uint64(block.timestamp);
        maturityAt = maturityAt_;
        issuanceCap = issuanceCap_;
    }

    function allocate(address investor, uint256 amount) external onlyOwner {
        uint256 attempted = totalSupply() + amount;
        if (attempted > issuanceCap) {
            revert IssuanceCapExceeded(issuanceCap, attempted);
        }

        _mint(investor, amount);
        emit TokensAllocated(investor, amount);
    }

    function getIssuanceMetadata() external view returns (IssuanceMetadata memory) {
        return IssuanceMetadata({
            name: name(),
            symbol: symbol(),
            sukukId: sukukId,
            description: description,
            faceValuePerToken: faceValuePerToken,
            issuedAt: issuedAt,
            maturityAt: maturityAt,
            issuanceCap: issuanceCap,
            totalSupply: totalSupply(),
            registry: address(registry)
        });
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && !registry.isEligible(from)) {
            revert SenderNotEligible(from);
        }
        if (to != address(0) && !registry.isEligible(to)) {
            revert RecipientNotEligible(to);
        }
        super._update(from, to, value);
    }
}
