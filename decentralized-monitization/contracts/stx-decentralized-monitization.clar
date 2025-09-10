;; title:Decentralized Content Monetization Platform
;; version: 
;; summary:
;; description: This contract allows content creators to monetize their content directly without intermediaries Supports both pay-per-view and subscription models


;; Define data variables
(define-data-var contract-owner principal tx-sender)
(define-map creators
  { creator-id: principal }
  {
    username: (string-utf8 100),
    verified: bool,
    earnings: uint,
    subscription-fee: uint,
    subscription-duration: uint  ;; duration in days (converted to blocks)
  }
)

(define-map content-items
  { content-id: (string-ascii 36) }  ;; UUID format
  {
    creator: principal,
    title: (string-utf8 100),
    description: (string-utf8 500),
    content-hash: (buff 32),  ;; IPFS or other content hash
    price: uint,              ;; in microSTX for pay-per-view
    creation-time: uint,
    is-premium: bool          ;; if true, requires subscription or payment
  }
)

(define-map user-purchases
  { user: principal, content-id: (string-ascii 36) }
  {
    purchase-time: uint,
    amount-paid: uint
  }
)

(define-map subscriptions
  { subscriber: principal, creator: principal }
  {
    start-time: uint,
    end-time: uint,
    active: bool
  }
)

;; Define missing maps for referral functionality
(define-map user-profiles
  { user-id: principal }
  {
    username: (string-utf8 100),
    joined-time: uint
  }
)

(define-map user-referrals
  { referral-code: (string-ascii 10) }
  {
    referrer: principal,
    referral-count: uint,
    active: bool
  }
)

;; Constants
(define-constant blocks-per-day u144)  ;; Stacks produces ~144 blocks per day
(define-constant platform-fee-percent u5)  ;; 5% platform fee

;; Error codes
(define-constant err-not-owner (err u1001))
(define-constant err-not-creator (err u1002))
(define-constant err-already-registered (err u1003))
(define-constant err-not-registered (err u1004))
(define-constant err-insufficient-payment (err u1005))
(define-constant err-content-not-found (err u1006))
(define-constant err-already-purchased (err u1007))
(define-constant err-already-subscribed (err u1008))
(define-constant err-subscription-not-active (err u1009))

;; Initialize contract
(define-public (initialize)
  (begin
    (var-set contract-owner tx-sender)
    (ok true)
  )
)

;; Creator registration - FIXED
(define-public (register-creator (username (string-utf8 100)) (subscription-fee uint) (subscription-duration uint))
  (let ((creator-exists (is-some (map-get? creators {creator-id: tx-sender}))))
    (if creator-exists
      err-already-registered
      (begin
        (map-set creators
          {creator-id: tx-sender}
          {
            username: username,
            verified: false,
            earnings: u0,
            subscription-fee: subscription-fee,
            subscription-duration: subscription-duration
          }
        )
        (ok true)
      )
    )
  )
)

;; Update creator profile
(define-public (update-creator-profile (username (string-utf8 100)) (subscription-fee uint) (subscription-duration uint))
  (let ((creator-data (unwrap! (map-get? creators {creator-id: tx-sender}) err-not-registered)))
    (map-set creators
      {creator-id: tx-sender}
      (merge creator-data {
        username: username,
        subscription-fee: subscription-fee,
        subscription-duration: subscription-duration
      })
    )
    (ok true)
  )
)

;; Verify creator (admin function)
(define-public (verify-creator (creator-id principal))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) err-not-owner)
    (let ((creator-data (unwrap! (map-get? creators {creator-id: creator-id}) err-not-registered)))
      (map-set creators
        {creator-id: creator-id}
        (merge creator-data {verified: true})
      )
      (ok true)
    )
  )
)

;; Publish content
(define-public (publish-content (content-id (string-ascii 36)) 
                             (title (string-utf8 100)) 
                             (description (string-utf8 500))
                             (content-hash (buff 32))
                             (price uint)
                             (is-premium bool))
  (let ((creator-data (unwrap! (map-get? creators {creator-id: tx-sender}) err-not-registered)))
    (map-set content-items
      {content-id: content-id}
      {
        creator: tx-sender,
        title: title,
        description: description,
        content-hash: content-hash,
        price: price,
        creation-time: stacks-block-height,
        is-premium: is-premium
      }
    )
    (ok true)
  )
)

;; Purchase content (pay-per-view)
(define-public (purchase-content (content-id (string-ascii 36)))
  (let (
    (content (unwrap! (map-get? content-items {content-id: content-id}) err-content-not-found))
    (already-purchased (map-get? user-purchases {user: tx-sender, content-id: content-id}))
    (creator (get creator content))
    (price (get price content))
    (is-premium (get is-premium content))
    (subscription (map-get? subscriptions {subscriber: tx-sender, creator: creator}))
    (has-active-subscription (and (is-some subscription) 
                                (get active (default-to {active: false, start-time: u0, end-time: u0} subscription))))
  )
    ;; Check if content requires payment
    (if (or (not is-premium) has-active-subscription)
      ;; If not premium or user has subscription, allow access without payment
      (begin
        (map-set user-purchases
          {user: tx-sender, content-id: content-id}
          {purchase-time: stacks-block-height, amount-paid: u0}
        )
        (ok true)
      )
      ;; Otherwise, require payment
      (if (is-some already-purchased)
        err-already-purchased
        (let (
          (platform-fee (/ (* price platform-fee-percent) u100))
          (creator-payment (- price platform-fee))
          (creator-data (unwrap! (map-get? creators {creator-id: creator}) err-not-registered))
          (current-earnings (get earnings creator-data))
        )
          ;; Process payment
          (try! (stx-transfer? price tx-sender creator))
          
          ;; Update creator earnings
          (map-set creators
            {creator-id: creator}
            (merge creator-data {
              earnings: (+ current-earnings creator-payment)
            })
          )
          
          ;; Record purchase
          (map-set user-purchases
            {user: tx-sender, content-id: content-id}
            {purchase-time: stacks-block-height, amount-paid: price}
          )
          
          ;; Pay platform fee to contract owner
          (try! (stx-transfer? platform-fee tx-sender (var-get contract-owner)))
          
          (ok true)
        )
      )
    )
  )
)


;; Subscribe to creator
(define-public (subscribe-to-creator (creator-id principal))
  (let (
    (creator-data (unwrap! (map-get? creators {creator-id: creator-id}) err-not-registered))
    (subscription-fee (get subscription-fee creator-data))
    (subscription-duration (get subscription-duration creator-data))
    (existing-subscription (map-get? subscriptions {subscriber: tx-sender, creator: creator-id}))
    (duration-blocks (* subscription-duration blocks-per-day))
    (platform-fee (/ (* subscription-fee platform-fee-percent) u100))
    (creator-payment (- subscription-fee platform-fee))
    (current-earnings (get earnings creator-data))
  )
    ;; Check if already subscribed and subscription is still active
    (if (and (is-some existing-subscription) 
             (> (get end-time (default-to {end-time: u0, start-time: u0, active: false} existing-subscription)) stacks-block-height))
      err-already-subscribed
      (begin
        ;; Process payment
        (try! (stx-transfer? subscription-fee tx-sender creator-id))
        
        ;; Update creator earnings
        (map-set creators
          {creator-id: creator-id}
          (merge creator-data {
            earnings: (+ current-earnings creator-payment)
          })
        )
        
        ;; Create or update subscription
        (map-set subscriptions
          {subscriber: tx-sender, creator: creator-id}
          {
            start-time: stacks-block-height,
            end-time: (+ stacks-block-height duration-blocks),
            active: true
          }
        )
        
        ;; Pay platform fee to contract owner
        (try! (stx-transfer? platform-fee tx-sender (var-get contract-owner)))
        
        (ok true)
      )
    )
  )
)

;; Check if user has access to content
(define-read-only (has-content-access (user principal) (content-id (string-ascii 36)))
  (let (
    (content (unwrap! (map-get? content-items {content-id: content-id}) (err false)))
    (is-premium (get is-premium content))
    (creator (get creator content))
    (purchase (map-get? user-purchases {user: user, content-id: content-id}))
    (subscription (map-get? subscriptions {subscriber: user, creator: creator}))
  )
    (if (not is-premium)
      ;; Free content
      (ok true)
      (if (is-some purchase)
        ;; User has purchased this content
        (ok true)
        (if (and (is-some subscription) 
                (< stacks-block-height (get end-time (default-to {end-time: u0, start-time: u0, active: false} subscription))))
          ;; User has active subscription
          (ok true)
          ;; No access
          (ok false)
        )
      )
    )
  )
)

;; Get creator's content list
(define-read-only (get-creator-content (creator-id principal))
  (ok true)  ;; This would typically query an off-chain indexer
)

;; Check subscription status
(define-read-only (get-subscription-status (subscriber principal) (creator-id principal))
  (let ((subscription (map-get? subscriptions {subscriber: subscriber, creator: creator-id})))
    (if (is-some subscription)
      (let ((sub-data (unwrap-panic subscription)))
        (if (< stacks-block-height (get end-time sub-data))
          (ok {status: "active", remaining-blocks: (- (get end-time sub-data) stacks-block-height)})
          (ok {status: "expired", remaining-blocks: u0})
        )
      )
      (ok {status: "none", remaining-blocks: u0})
    )
  )
)

;; Withdraw earnings (for creators)
(define-public (withdraw-earnings)
  (let (
    (creator-data (unwrap! (map-get? creators {creator-id: tx-sender}) err-not-registered))
    (current-earnings (get earnings creator-data))
  )
    (if (> current-earnings u0)
      (begin
        (map-set creators
          {creator-id: tx-sender}
          (merge creator-data {earnings: u0})
        )
        (ok true)
      )
      (ok true)
    )
  )
)

;; Get content details
(define-read-only (get-content-details (content-id (string-ascii 36)))
  (match (map-get? content-items {content-id: content-id})
    content (ok content)
    err-content-not-found
  )
)

;; Get creator details
(define-read-only (get-creator-details (creator-id principal))
  (match (map-get? creators {creator-id: creator-id})
    creator (ok creator)
    err-not-registered
  )
)

;; Create referral code
(define-public (create-referral-code (referral-code (string-ascii 10)))
  (let ((code-exists (is-some (map-get? user-referrals {referral-code: referral-code})))
        (user-exists (is-some (map-get? user-profiles {user-id: tx-sender}))))
    (asserts! (not code-exists) (err u1022))
    (asserts! user-exists err-not-registered)
    
    (map-set user-referrals
      {referral-code: referral-code}
      {
        referrer: tx-sender,
        referral-count: u0,
        active: true
      }
    )
    (ok true)
  )
)