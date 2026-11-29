// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

interface ITestReportReceiver {
    function onReport(bytes calldata metadata, bytes calldata report) external;
}

/// @notice Test helper only. Does not verify report signatures.
contract MockReportForwarder {
    function deliver(address receiver, bytes calldata metadata, bytes calldata report) external {
        ITestReportReceiver(receiver).onReport(metadata, report);
    }
}