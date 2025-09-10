# Decentralized Content Monetization Platform

A blockchain-based platform that enables content creators to monetize their digital content directly, without intermediaries. Built on the Stacks blockchain, this smart contract allows creators to publish content and receive payments directly from their audience.

## 📋 Overview

This platform empowers creators by providing:

- Direct monetization of content with minimal platform fees (5%)
- Support for both pay-per-view and subscription models
- Creator verification system
- Content publishing with flexible pricing options
- Transparent earnings tracking and withdrawal

## ✨ Features

### For Creators
- **Creator Registration**: Establish your identity on the platform
- **Profile Management**: Update your profile, subscription fees, and subscription duration
- **Content Publishing**: Upload content with customizable pricing
- **Subscription Offering**: Set up recurring revenue through subscriptions
- **Earnings Withdrawal**: Access your earnings when needed

### For Consumers
- **Content Purchase**: Pay once for permanent access to specific content
- **Creator Subscriptions**: Subscribe to creators for access to all their premium content
- **Free Content Access**: Access non-premium content without payment

## 🛠️ Technical Implementation

The platform is implemented as a Stacks smart contract with the following data structures:

- `creators`: Stores creator profiles, verification status, and earnings
- `content-items`: Tracks content metadata, pricing, and ownership
- `user-purchases`: Records individual content purchases
- `subscriptions`: Manages user subscriptions to creators

## 📝 Smart Contract Functions

### Creator Management
- `register-creator`: Join the platform as a creator
- `update-creator-profile`: Modify your creator profile
- `verify-creator`: Admin function to verify creators
- `get-creator-details`: View creator information
- `withdraw-earnings`: Transfer accumulated earnings to your wallet

### Content Management
- `publish-content`: Add new content to the platform
- `get-content-details`: Retrieve content information
- `get-creator-content`: List all content from a specific creator

### User Interactions
- `purchase-content`: Buy access to specific content
- `subscribe-to-creator`: Subscribe to a creator for access to all their premium content
- `has-content-access`: Check if a user has access to specific content
- `get-subscription-status`: View subscription details and remaining time

## 💰 Economic Model

The platform implements a sustainable economic model:
- **Platform Fee**: 5% of all transactions
- **Creator Earnings**: 95% of all transactions go directly to creators
- **Subscription Model**: Creators set their own subscription fee and duration
- **Pay-Per-View**: Creators set individual prices for content

## 🚀 Getting Started

### Prerequisites
- Stacks wallet
- STX tokens for transactions

### For Creators
1. Call `register-creator` with your username and subscription details
2. Publish content using `publish-content`
3. Monitor earnings and withdraw when desired

### For Users
1. Browse content through the frontend interface
2. Purchase individual content with `purchase-content`
3. Subscribe to creators using `subscribe-to-creator`

## 🔍 Technical Details

### Storage
Content is referenced through content hashes (compatible with IPFS or similar systems) to keep the blockchain storage efficient.

### Security
The contract implements proper ownership checks and error handling to ensure secure operation.

### Block Time Calculation
The contract uses the Stacks blockchain's block time (~10 minutes) to calculate subscription durations, with approximately 144 blocks per day.

## 🧪 Testing

You can test the contract functionality using the Stacks CLI or a development environment like Clarinet.

Example test sequence:
1. Initialize the contract
2. Register as a creator
3. Publish content
4. Test purchasing content and subscribing to creators
5. Verify access rights and subscription status

## 📄 License

[Add your chosen license here]

## 🤝 Contributing

We welcome contributions to improve this platform! Please feel free to submit issues and pull requests.