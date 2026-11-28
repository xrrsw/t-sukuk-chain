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
    address public lifecycleContract;

    //Historical balances used for profit distribution snapshots
    struct Checkpoint {
        uint256 blockNumber;
        uint256 value;
    }
    mapping (address => Checkpoint[]) private _balanceHistory;
    Checkpoint[] private _supplyHistory;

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
    error LifecycleAlreadyConfigured();
    error InvalidLifecycleAddress();
    error UnauthorizedLifecycle();
    error TokenNotMatured();
    error ZeroRedemptionAmount();
    error TokenAlreadyMatured();

    event TokensAllocated(address indexed investor, uint256 amount);
    event LifecycleConfigured(address indexed lifecycle);
    event TokensRedeemed(address indexed investor, uint256 amount);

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
        if (block.timestamp >= maturityAt) {
            revert TokenAlreadyMatured();
        }
        
        uint256 attempted = totalSupply() + amount;
        if (attempted > issuanceCap) {
            revert IssuanceCapExceeded(issuanceCap, attempted);
        }

        _mint(investor, amount);
        emit TokensAllocated(investor, amount);
    }

    /// @notice Assigns the lifecycle contract once.
    function setLifecycleContract(address lifecycle) external onlyOwner {
        if (lifecycleContract != address(0)) {
            revert LifecycleAlreadyConfigured();
        }

        if (lifecycle == address(0) || lifecycle.code.length == 0) {
            revert InvalidLifecycleAddress();
        }

        lifecycleContract = lifecycle;
        emit LifecycleConfigured(lifecycle);
    }

    /// @notice Burns approved tokens at or after maturity.
    function redeemBurn(address investor, uint256 amount) external {
        if (msg.sender != lifecycleContract) {
            revert UnauthorizedLifecycle();
        }

        if (block.timestamp < maturityAt) {
            revert TokenNotMatured();
        }

        if (amount == 0) {
            revert ZeroRedemptionAmount();
        }

        _spendAllowance(investor, msg.sender, amount);
        _burn(investor, amount);
        
        emit TokensRedeemed(investor, amount);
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

    /// @notice Returns on account's balance at a completed block
    function balanceOfAt(address account, uint256 blockNumber) external view returns (uint256) {
        require(blockNumber < block.number, "Block not completed");
        return _lookupCheckpoint(_balanceHistory[account], blockNumber);
    }

    /// @notice Returns the total supply at a completed block
    function totalSupplyAt(uint256 blockNumber) external view returns (uint256) {
        require(blockNumber < block.number, "Block not completed");
        return _lookupCheckpoint(_supplyHistory, blockNumber);
    }

    function _writeCheckpoint(Checkpoint[] storage history, uint256 value) private {
        uint256 length = history.length;

        // Store the final value if multiple changes occur in one block
        if (length>0 && history[length-1].blockNumber==block.number) {
            history[length-1].value = value;
        }
        else {
            history.push(Checkpoint({
                blockNumber: block.number,
                value: value
            }));
        }
    }

    function _lookupCheckpoint(Checkpoint[] storage history, uint256 blockNumber) private view returns (uint256) {
        uint256 low = 0;
        uint256 high = history.length;

        while (low < high) {
            uint256 mid = low + (high-low)/2;

            if (history[mid].blockNumber <= blockNumber){
                low = mid+1;
            } else {
                high = mid;
            }
        }

        return low==0 ? 0 : history[low-1].value;
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && !registry.isEligible(from)) {
            revert SenderNotEligible(from);
        }
        if (to != address(0) && !registry.isEligible(to)) {
            revert RecipientNotEligible(to);
        }
        super._update(from, to, value);

        if (from != address(0)) {
            _writeCheckpoint(_balanceHistory[from], balanceOf(from));
        }

        if (to != address(0) && to != from){
            _writeCheckpoint(_balanceHistory[to], balanceOf(to));
        }

        if (from == address(0) || to == address(0)) {
            _writeCheckpoint(_supplyHistory, totalSupply());
        }
    }
}
