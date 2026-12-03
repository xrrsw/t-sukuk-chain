// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

interface ITestToken {
    function approve(address spender, uint256 amount) external returns (bool);
}

interface ITestLifecycle {
    function claimProfit(uint256 distributionId) external;
    function redeem(uint256 amount) external;
}

/// @notice Local test helper only. Do not deploy to Sepolia.
contract ReentrantInvestor {
    address public immutable controller;
    ITestLifecycle public immutable lifecycle;

    bytes private reentryData;

    uint256 public callbackCount;
    bool public reentryAttempted;
    bool public reentrySucceeded;
    bytes public reentryResult;

    modifier onlyController() {
        require(msg.sender == controller, "Controller only");
        _;
    }

    constructor(address lifecycleAddress) {
        controller = msg.sender;
        lifecycle = ITestLifecycle(lifecycleAddress);
    }

    function approveTokens(address token, uint256 amount) external onlyController {
        require(ITestToken(token).approve(address(lifecycle), amount), "Approval failed");
    }

    function attackClaim(uint256 distributionId, bytes calldata callbackData) external onlyController {
        prepare(callbackData);
        lifecycle.claimProfit(distributionId);
    }

    function attackRedemption(uint256 amount, bytes calldata callbackData) external onlyController {
        prepare(callbackData);
        lifecycle.redeem(amount);
    }

    function prepare(bytes calldata callbackData) private {
        reentryData = callbackData;
        callbackCount = 0;
        reentryAttempted = false;
        reentrySucceeded = false;
        delete reentryResult;
    }

    receive() external payable {
        require(msg.sender == address(lifecycle), "Lifecycle only");
        callbackCount++;

        if (!reentryAttempted) {
            reentryAttempted = true;

            (bool success, bytes memory result) = address(lifecycle).call(reentryData);

            reentrySucceeded = success;
            reentryResult = result;
        }
    }
}