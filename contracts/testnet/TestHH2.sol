// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Throwaway 18-decimal ERC-20 for trying HH2Staking on Base Sepolia.
/// Anyone can mint, so it has no value. It refuses to deploy on Base mainnet
/// (chain id 8453), where the real HH2 token must be used instead.
contract TestHH2 {
    string public constant name = "HomieHouse Test Token";
    string public constant symbol = "tHH2";
    uint8 public constant decimals = 18;
    uint256 public constant MAX_MINT = 100_000 ether;

    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    error MainnetNotAllowed();
    error MintTooLarge();
    error InsufficientBalance();
    error InsufficientAllowance();
    error ZeroAddress();

    constructor() {
        if (block.chainid == 8453) revert MainnetNotAllowed();
    }

    /// @notice Mint up to MAX_MINT test tokens to any address.
    function mint(address to, uint256 amount) external {
        if (to == address(0)) revert ZeroAddress();
        if (amount > MAX_MINT) revert MintTooLarge();
        totalSupply += amount;
        balanceOf[to] += amount;
        emit Transfer(address(0), to, amount);
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        _move(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed < amount) revert InsufficientAllowance();
        if (allowed != type(uint256).max) allowance[from][msg.sender] = allowed - amount;
        _move(from, to, amount);
        return true;
    }

    function _move(address from, address to, uint256 amount) private {
        if (to == address(0)) revert ZeroAddress();
        if (balanceOf[from] < amount) revert InsufficientBalance();
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        emit Transfer(from, to, amount);
    }
}
