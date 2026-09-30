// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

interface IInvestorRegistry {
    function isEligible(address investor) external view returns (bool);
}
