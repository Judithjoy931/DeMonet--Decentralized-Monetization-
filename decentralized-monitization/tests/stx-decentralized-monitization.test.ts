import { describe, expect, it, beforeEach, vi } from "vitest";

// Mock for the Clarity smart contract
class MockClarityContract {
  constructor() {
    this.creatorMap = new Map();
    this.contentMap = new Map();
    this.purchaseMap = new Map();
    this.subscriptionMap = new Map();
    this.owner = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
    this.blockHeight = 100;
  }

  // Simulate block height increase
  advanceBlockHeight(blocks) {
    this.blockHeight += blocks;
    return this.blockHeight;
  }

  // Contract functions
  initialize(sender) {
    if (sender !== this.owner) {
      return { error: 1001 };  // err-not-owner
    }
    return { success: true };
  }

  registerCreator(sender, username, subscriptionFee, subscriptionDuration) {
    if (this.creatorMap.has(sender)) {
      return { error: 1003 }; // err-already-registered
    }
    
    this.creatorMap.set(sender, {
      username,
      verified: false,
      earnings: 0,
      subscriptionFee,
      subscriptionDuration
    });
    
    return { success: true };
  }

  updateCreatorProfile(sender, username, subscriptionFee, subscriptionDuration) {
    if (!this.creatorMap.has(sender)) {
      return { error: 1004 }; // err-not-registered
    }
    
    const creator = this.creatorMap.get(sender);
    creator.username = username;
    creator.subscriptionFee = subscriptionFee;
    creator.subscriptionDuration = subscriptionDuration;
    this.creatorMap.set(sender, creator);
    
    return { success: true };
  }

  verifyCreator(sender, creatorId) {
    if (sender !== this.owner) {
      return { error: 1001 }; // err-not-owner
    }
    
    if (!this.creatorMap.has(creatorId)) {
      return { error: 1004 }; // err-not-registered
    }
    
    const creator = this.creatorMap.get(creatorId);
    creator.verified = true;
    this.creatorMap.set(creatorId, creator);
    
    return { success: true };
  }

  publishContent(sender, contentId, title, description, contentHash, price, isPremium) {
    if (!this.creatorMap.has(sender)) {
      return { error: 1004 }; // err-not-registered
    }
    
    this.contentMap.set(contentId, {
      creator: sender,
      title,
      description,
      contentHash,
      price,
      creationTime: this.blockHeight,
      isPremium
    });
    
    return { success: true };
  }

  purchaseContent(sender, contentId, paymentAmount) {
    if (!this.contentMap.has(contentId)) {
      return { error: 1006 }; // err-content-not-found
    }
    
    const content = this.contentMap.get(contentId);
    const purchaseKey = `${sender}-${contentId}`;
    
    if (this.purchaseMap.has(purchaseKey)) {
      return { error: 1007 }; // err-already-purchased
    }
    
    // Check if user has subscription
    const subscriptionKey = `${sender}-${content.creator}`;
    const hasActiveSubscription = this.subscriptionMap.has(subscriptionKey) && 
                                this.subscriptionMap.get(subscriptionKey).endTime > this.blockHeight;
    
    if (!content.isPremium || hasActiveSubscription) {
      this.purchaseMap.set(purchaseKey, {
        purchaseTime: this.blockHeight,
        amountPaid: 0
      });
      return { success: true };
    }
    
    if (paymentAmount < content.price) {
      return { error: 1005 }; // err-insufficient-payment
    }
    
    const platformFee = Math.floor(content.price * 0.05);
    const creatorPayment = content.price - platformFee;
    
    // Update creator earnings
    const creator = this.creatorMap.get(content.creator);
    creator.earnings += creatorPayment;
    this.creatorMap.set(content.creator, creator);
    
    // Record purchase
    this.purchaseMap.set(purchaseKey, {
      purchaseTime: this.blockHeight,
      amountPaid: content.price
    });
    
    return { success: true };
  }

  subscribeToCreator(sender, creatorId, paymentAmount) {
    if (!this.creatorMap.has(creatorId)) {
      return { error: 1004 }; // err-not-registered
    }
    
    const creator = this.creatorMap.get(creatorId);
    const subscriptionKey = `${sender}-${creatorId}`;
    const existingSubscription = this.subscriptionMap.get(subscriptionKey);
    
    if (existingSubscription && existingSubscription.endTime > this.blockHeight) {
      return { error: 1008 }; // err-already-subscribed
    }
    
    if (paymentAmount < creator.subscriptionFee) {
      return { error: 1005 }; // err-insufficient-payment
    }
    
    const blocksPerDay = 144;
    const durationBlocks = creator.subscriptionDuration * blocksPerDay;
    const platformFee = Math.floor(creator.subscriptionFee * 0.05);
    const creatorPayment = creator.subscriptionFee - platformFee;
    
    // Update creator earnings
    creator.earnings += creatorPayment;
    this.creatorMap.set(creatorId, creator);
    
    // Create subscription
    this.subscriptionMap.set(subscriptionKey, {
      startTime: this.blockHeight,
      endTime: this.blockHeight + durationBlocks,
      active: true
    });
    
    return { success: true };
  }

  hasContentAccess(user, contentId) {
    if (!this.contentMap.has(contentId)) {
      return { error: 1006 }; // err-content-not-found
    }
    
    const content = this.contentMap.get(contentId);
    
    if (!content.isPremium) {
      return { success: true };
    }
    
    const purchaseKey = `${user}-${contentId}`;
    if (this.purchaseMap.has(purchaseKey)) {
      return { success: true };
    }
    
    const subscriptionKey = `${user}-${content.creator}`;
    if (this.subscriptionMap.has(subscriptionKey) && 
        this.subscriptionMap.get(subscriptionKey).endTime > this.blockHeight) {
      return { success: true };
    }
    
    return { success: false };
  }

  getSubscriptionStatus(subscriber, creatorId) {
    const subscriptionKey = `${subscriber}-${creatorId}`;
    const subscription = this.subscriptionMap.get(subscriptionKey);
    
    if (!subscription) {
      return { success: { status: "none", remainingBlocks: 0 } };
    }
    
    if (subscription.endTime > this.blockHeight) {
      return { 
        success: { 
          status: "active", 
          remainingBlocks: subscription.endTime - this.blockHeight 
        } 
      };
    } else {
      return { success: { status: "expired", remainingBlocks: 0 } };
    }
  }

  withdrawEarnings(sender) {
    if (!this.creatorMap.has(sender)) {
      return { error: 1004 }; // err-not-registered
    }
    
    const creator = this.creatorMap.get(sender);
    if (creator.earnings > 0) {
      creator.earnings = 0;
      this.creatorMap.set(sender, creator);
    }
    
    return { success: true };
  }

  getContentDetails(contentId) {
    if (!this.contentMap.has(contentId)) {
      return { error: 1006 }; // err-content-not-found
    }
    
    return { success: this.contentMap.get(contentId) };
  }

  getCreatorDetails(creatorId) {
    if (!this.creatorMap.has(creatorId)) {
      return { error: 1004 }; // err-not-registered
    }
    
    return { success: this.creatorMap.get(creatorId) };
  }
}

describe("Decentralized Content Monetization", () => {
  let contract;
  
  // Test accounts
  const contractOwner = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
  const creator1 = "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG";
  const creator2 = "ST2JHG361ZXG51QTKY2NQCVBPPRRE2KZB1HR05NNC";
  const user1 = "ST2NEB84ASENDXKYGJPQW86YXQCEFEX2ZQPG87ND";
  const user2 = "ST2REHHS5J3CERCRBEPMGH7921Q6PYKAADT7JP2VB";
  
  beforeEach(() => {
    contract = new MockClarityContract();
  });

  describe("Contract Initialization", () => {
    it("should initialize the contract with the contract owner", () => {
      const result = contract.initialize(contractOwner);
      expect(result).toHaveProperty("success", true);
    });

    it("should fail to initialize if not contract owner", () => {
      const result = contract.initialize(creator1);
      expect(result).toHaveProperty("error", 1001);
    });
  });

  describe("Creator Management", () => {
    it("should register a new creator", () => {
      const result = contract.registerCreator(creator1, "Creator One", 1000, 30);
      expect(result).toHaveProperty("success", true);
      
      const creatorDetails = contract.getCreatorDetails(creator1);
      expect(creatorDetails.success).toEqual({
        username: "Creator One",
        verified: false,
        earnings: 0,
        subscriptionFee: 1000,
        subscriptionDuration: 30
      });
    });

    it("should not allow duplicated creator registration", () => {
      contract.registerCreator(creator1, "Creator One", 1000, 30);
      const result = contract.registerCreator(creator1, "Creator One Again", 2000, 60);
      expect(result).toHaveProperty("error", 1003);
    });

    it("should update creator profile", () => {
      contract.registerCreator(creator1, "Creator One", 1000, 30);
      const result = contract.updateCreatorProfile(creator1, "Updated Creator", 2000, 60);
      expect(result).toHaveProperty("success", true);
      
      const creatorDetails = contract.getCreatorDetails(creator1);
      expect(creatorDetails.success).toEqual({
        username: "Updated Creator",
        verified: false,
        earnings: 0,
        subscriptionFee: 2000,
        subscriptionDuration: 60
      });
    });

    it("should verify a creator by contract owner", () => {
      contract.registerCreator(creator1, "Creator One", 1000, 30);
      const result = contract.verifyCreator(contractOwner, creator1);
      expect(result).toHaveProperty("success", true);
      
      const creatorDetails = contract.getCreatorDetails(creator1);
      expect(creatorDetails.success.verified).toBe(true);
    });

    it("should not allow non-owner to verify creators", () => {
      contract.registerCreator(creator1, "Creator One", 1000, 30);
      const result = contract.verifyCreator(creator2, creator1);
      expect(result).toHaveProperty("error", 1001);
    });
  });

  describe("Content Publishing", () => {
    beforeEach(() => {
      contract.registerCreator(creator1, "Creator One", 1000, 30);
    });

    it("should publish free content", () => {
      const contentHash = "0x1234567890abcdef";
      const result = contract.publishContent(
        creator1, 
        "content-1", 
        "Free Content", 
        "This is free content", 
        contentHash, 
        0, 
        false
      );
      
      expect(result).toHaveProperty("success", true);
      
      const contentDetails = contract.getContentDetails("content-1");
      expect(contentDetails.success).toEqual({
        creator: creator1,
        title: "Free Content",
        description: "This is free content",
        contentHash,
        price: 0,
        creationTime: 100,
        isPremium: false
      });
    });

    it("should publish premium pay-per-view content", () => {
      const contentHash = "0x1234567890abcdef";
      const result = contract.publishContent(
        creator1, 
        "content-2", 
        "Premium Content", 
        "This is premium content", 
        contentHash, 
        500, 
        true
      );
      
      expect(result).toHaveProperty("success", true);
      
      const contentDetails = contract.getContentDetails("content-2");
      expect(contentDetails.success).toEqual({
        creator: creator1,
        title: "Premium Content",
        description: "This is premium content",
        contentHash,
        price: 500,
        creationTime: 100,
        isPremium: true
      });
    });

    it("should not allow unregistered users to publish content", () => {
      const contentHash = "0x1234567890abcdef";
      const result = contract.publishContent(
        user1, 
        "content-3", 
        "Invalid Content", 
        "Content from unregistered user", 
        contentHash, 
        500, 
        true
      );
      
      expect(result).toHaveProperty("error", 1004);
    });
  });

  describe("Content Purchasing", () => {
    beforeEach(() => {
      contract.registerCreator(creator1, "Creator One", 1000, 30);
      contract.publishContent(
        creator1, 
        "free-content", 
        "Free Content", 
        "This is free content", 
        "0xfree", 
        0, 
        false
      );
      contract.publishContent(
        creator1, 
        "premium-content", 
        "Premium Content", 
        "This is premium content", 
        "0xpremium", 
        500, 
        true
      );
    });

    it("should access free content without payment", () => {
      const result = contract.purchaseContent(user1, "free-content", 0);
      expect(result).toHaveProperty("success", true);
      
      const access = contract.hasContentAccess(user1, "free-content");
      expect(access).toHaveProperty("success", true);
    });

    it("should purchase premium content with sufficient payment", () => {
      const result = contract.purchaseContent(user1, "premium-content", 500);
      expect(result).toHaveProperty("success", true);
      
      const access = contract.hasContentAccess(user1, "premium-content");
      expect(access).toHaveProperty("success", true);
      
      const creatorDetails = contract.getCreatorDetails(creator1);
      // 95% of 500 = 475 (5% platform fee)
      expect(creatorDetails.success.earnings).toBe(475);
    });

    it("should reject premium content purchase with insufficient payment", () => {
      const result = contract.purchaseContent(user1, "premium-content", 400);
      expect(result).toHaveProperty("error", 1005);
      
      const access = contract.hasContentAccess(user1, "premium-content");
      expect(access).toHaveProperty("success", false);
    });

    it("should prevent duplicate purchases", () => {
      contract.purchaseContent(user1, "premium-content", 500);
      const result = contract.purchaseContent(user1, "premium-content", 500);
      expect(result).toHaveProperty("error", 1007);
    });
  });

  describe("Subscriptions", () => {
    beforeEach(() => {
      contract.registerCreator(creator1, "Creator One", 1000, 30);
      contract.publishContent(
        creator1, 
        "premium-content-1", 
        "Premium Content 1", 
        "This is premium content", 
        "0xpremium1", 
        500, 
        true
      );
      contract.publishContent(
        creator1, 
        "premium-content-2", 
        "Premium Content 2", 
        "This is another premium content", 
        "0xpremium2", 
        700, 
        true
      );
    });

    it("should subscribe to a creator with sufficient payment", () => {
      const result = contract.subscribeToCreator(user1, creator1, 1000);
      expect(result).toHaveProperty("success", true);
      
      const status = contract.getSubscriptionStatus(user1, creator1);
      expect(status.success.status).toBe("active");
      
      const creatorDetails = contract.getCreatorDetails(creator1);
      // 95% of 1000 = 950 (5% platform fee)
      expect(creatorDetails.success.earnings).toBe(950);
    });

    it("should reject subscription with insufficient payment", () => {
      const result = contract.subscribeToCreator(user1, creator1, 900);
      expect(result).toHaveProperty("error", 1005);
      
      const status = contract.getSubscriptionStatus(user1, creator1);
      expect(status.success.status).toBe("none");
    });

    it("should access premium content with active subscription", () => {
      contract.subscribeToCreator(user1, creator1, 1000);
      
      const access1 = contract.hasContentAccess(user1, "premium-content-1");
      expect(access1).toHaveProperty("success", true);
      
      const access2 = contract.hasContentAccess(user1, "premium-content-2");
      expect(access2).toHaveProperty("success", true);
    });

    it("should expire subscription after duration period", () => {
      contract.subscribeToCreator(user1, creator1, 1000);
      
      // Advance block height by 30 days + 1 block
      contract.advanceBlockHeight(30 * 144 + 1);
      
      const status = contract.getSubscriptionStatus(user1, creator1);
      expect(status.success.status).toBe("expired");
      
      const access = contract.hasContentAccess(user1, "premium-content-1");
      expect(access).toHaveProperty("success", false);
    });

    it("should not allow subscription to non-registered creators", () => {
      const result = contract.subscribeToCreator(user1, user2, 1000);
      expect(result).toHaveProperty("error", 1004);
    });
  });
  
  describe("Earnings & Withdrawals", () => {
    beforeEach(() => {
      contract.registerCreator(creator1, "Creator One", 1000, 30);
      contract.publishContent(
        creator1, 
        "premium-content", 
        "Premium Content", 
        "This is premium content", 
        "0xpremium", 
        500, 
        true
      );
    });

    it("should accumulate earnings from content purchases", () => {
      contract.purchaseContent(user1, "premium-content", 500);
      const creatorDetails = contract.getCreatorDetails(creator1);
      expect(creatorDetails.success.earnings).toBe(475);  // 95% of 500
      
      contract.purchaseContent(user2, "premium-content", 500);
      const updatedCreatorDetails = contract.getCreatorDetails(creator1);
      expect(updatedCreatorDetails.success.earnings).toBe(950);  // 95% of 500 * 2
    });

    it("should accumulate earnings from subscriptions", () => {
      contract.subscribeToCreator(user1, creator1, 1000);
      const creatorDetails = contract.getCreatorDetails(creator1);
      expect(creatorDetails.success.earnings).toBe(950);  // 95% of 1000
    });

    it("should reset earnings after withdrawal", () => {
      contract.purchaseContent(user1, "premium-content", 500);
      contract.withdrawEarnings(creator1);
      const creatorDetails = contract.getCreatorDetails(creator1);
      expect(creatorDetails.success.earnings).toBe(0);
    });
  });
});