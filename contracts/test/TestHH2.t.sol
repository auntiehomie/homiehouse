// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../HH2Staking.sol";
import "../testnet/TestHH2.sol";

interface TestHH2Vm {
    function warp(uint256 timestamp) external;
    function prank(address sender) external;
    function chainId(uint256 newChainId) external;
    function expectRevert(bytes4 revertData) external;
    function expectRevert(bytes calldata revertData) external;
}

/// @dev Checks that the Base Sepolia test token works with HH2Staking the same
/// way the real HH2 token is expected to, so a testnet run exercises the real flow.
contract TestHH2Test {
    TestHH2Vm private constant vm = TestHH2Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    address private constant ALICE = address(0xA11CE);
    uint256 private constant FID = 123_456;

    TestHH2 private token;
    HH2Staking private staking;

    function setUp() public {
        vm.chainId(84532); // Base Sepolia
        token = new TestHH2();
        staking = new HH2Staking(address(token));
        token.mint(ALICE, 10_000 ether);
    }

    function test_refusesToDeployOnBaseMainnet() public {
        vm.chainId(8453);
        vm.expectRevert(TestHH2.MainnetNotAllowed.selector);
        new TestHH2();
    }

    function test_mintIsCappedPerCall() public {
        vm.expectRevert(TestHH2.MintTooLarge.selector);
        token.mint(ALICE, 100_001 ether);
    }

    function test_reportsEighteenDecimals() public view {
        require(token.decimals() == 18, "staking tiers assume 18 decimals");
    }

    function test_fullStakeFlowWithTestToken() public {
        uint256 amount = 200 ether;

        vm.prank(ALICE);
        token.approve(address(staking), amount);
        vm.prank(ALICE);
        uint256 stakeId = staking.stake(0, amount, FID);

        require(token.balanceOf(address(staking)) == amount, "escrow did not receive tokens");
        require(token.allowance(ALICE, address(staking)) == 0, "allowance not used up");

        (, uint64 unlocksAt,,,) = staking.stakes(ALICE, stakeId);
        vm.expectRevert(abi.encodeWithSelector(HH2Staking.StillLocked.selector, unlocksAt));
        vm.prank(ALICE);
        staking.withdraw(stakeId, FID);

        vm.warp(unlocksAt);
        vm.prank(ALICE);
        staking.withdraw(stakeId, FID);

        require(token.balanceOf(ALICE) == 10_000 ether, "withdraw did not return the stake");
        require(token.balanceOf(address(staking)) == 0, "escrow kept tokens");
    }

    function test_stakeBelowTierMinimumIsRejected() public {
        vm.prank(ALICE);
        token.approve(address(staking), 100 ether);
        vm.expectRevert(HH2Staking.InvalidAmount.selector);
        vm.prank(ALICE);
        staking.stake(0, 100 ether, FID);
    }
}
