import mongoose from 'mongoose';

/**
 * Glam Clan: customers who post shoppable videos and photos to GlamStream, and
 * earn coins and commission from them.
 *
 *   creators                one per customer who switched it on
 *   creator_posts           the posts, with the products tagged in them
 *   creator_post_reactions  likes, saves, views and reports, one per customer
 *   creator_comments        what customers wrote under a post
 *   creator_categories      the feed's category chips, managed by the admin
 *   creator_follows         who follows (or blocks) whom
 *   creator_clicks          every tap from a post or shared link to a product
 *   creator_commissions     the cash ledger: one row per order line
 *   creator_withdrawals     payout requests over that ledger
 */
const oid = mongoose.Schema.Types.ObjectId;

export const TIERS = ['curator', 'stylist', 'maestro', 'trendsetter'];

const creatorSchema = new mongoose.Schema(
    {
        userId: { type: oid, ref: 'User', required: true, unique: true },
        handle: { type: String, required: true, unique: true, lowercase: true, trim: true },
        name: { type: String, default: '', trim: true },
        avatar: { type: String, default: '' },
        bio: { type: String, default: '', trim: true, maxlength: 200 },
        niches: { type: [String], default: [] },
        status: { type: String, enum: ['active', 'suspended'], default: 'active', index: true },
        tier: { type: String, enum: TIERS, default: 'curator' },
        /** Tiers taken off for missed quarters; earned back one per active quarter. */
        demotions: { type: Number, default: 0, min: 0 },
        /** When the activity rule is next checked. */
        tierReviewAt: { type: Date, required: true, index: true },
        /** Approved, visible posts. */
        photoCount: { type: Number, default: 0, min: 0 },
        videoCount: { type: Number, default: 0, min: 0 },
        /** Posts that were paid the approval bonus; it stops at the limit. */
        bonusPosts: { type: Number, default: 0, min: 0 },
        followerCount: { type: Number, default: 0 },
        /** Set by the admin: their posts show under Celebrities. */
        isCelebrity: { type: Boolean, default: false },
        collections: {
            type: [{ title: { type: String, trim: true, required: true, maxlength: 60 }, productIds: { type: [oid], default: [] } }],
            default: [],
        },
        /** Payout details. Never selected by default, and masked wherever they are shown. */
        kyc: {
            type: new mongoose.Schema(
                {
                    status: { type: String, enum: ['none', 'pending', 'verified', 'rejected'], default: 'none' },
                    panName: { type: String, default: '', trim: true },
                    pan: { type: String, default: '' },
                    accountNumber: { type: String, default: '' },
                    ifsc: { type: String, default: '' },
                    rejectionReason: { type: String, default: '' },
                    submittedAt: Date,
                    reviewedAt: Date,
                    reviewedBy: String,
                },
                { _id: false }
            ),
            default: () => ({}),
            select: false,
        },
    },
    { collection: 'creators', timestamps: true }
);

/** A product tagged in a post; the order is set when the creator bought it here. */
const productTagSchema = new mongoose.Schema(
    {
        productId: { type: oid, ref: 'Product', required: true },
        orderId: { type: oid, ref: 'Order', default: null },
        variantName: { type: String, default: '' },
    },
    { _id: false }
);

const postSchema = new mongoose.Schema(
    {
        creatorId: { type: oid, ref: 'Creator', required: true },
        type: { type: String, enum: ['photo', 'video'], required: true },
        /** Paths under /uploads, never an outside URL. */
        mediaUrl: { type: String, required: true },
        /** A still for a video; the photo itself for a photo. */
        coverUrl: { type: String, default: '' },
        width: { type: Number, default: 0 },
        height: { type: Number, default: 0 },
        durationSec: { type: Number, default: 0 },
        caption: { type: String, default: '', trim: true, maxlength: 500 },
        /** Slugs of creator_categories. */
        categories: { type: [String], validate: (v) => v.length >= 1 && v.length <= 3 },
        /** Lower-case, without the #, taken from the caption. */
        hashtags: { type: [String], default: [] },
        /** Pinned to the top of the feed by the admin. */
        featured: { type: Boolean, default: false },
        productTags: { type: [productTagSchema], validate: (v) => v.length >= 1 && v.length <= 5 },
        /** PENDING -> APPROVED | REJECTED; an approved post can still be taken down. DELETED is the creator's own doing. */
        status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED', 'DELETED'], default: 'PENDING' },
        rejectionReason: { type: String, default: '', trim: true, maxlength: 300 },
        reviewedAt: Date,
        reviewedBy: String,
        approvedAt: Date,
        views: { type: Number, default: 0 },
        likes: { type: Number, default: 0 },
        saves: { type: Number, default: 0 },
        comments: { type: Number, default: 0 },
        shares: { type: Number, default: 0 },
        clicks: { type: Number, default: 0 },
        reports: { type: Number, default: 0 },
        /** Coins for being approved, fixed on the first approval; null = not decided yet. */
        bonusCoins: { type: Number, default: null },
    },
    { collection: 'creator_posts', timestamps: true }
);
postSchema.index({ status: 1, approvedAt: -1, _id: -1 });
postSchema.index({ status: 1, categories: 1, approvedAt: -1 });
postSchema.index({ status: 1, hashtags: 1, approvedAt: -1 });
postSchema.index({ creatorId: 1, status: 1, createdAt: -1 });
postSchema.index({ 'productTags.productId': 1, status: 1, approvedAt: -1 });
// The same upload cannot be posted (and paid) twice.
postSchema.index({ mediaUrl: 1 }, { unique: true });

const reactionSchema = new mongoose.Schema(
    {
        postId: { type: oid, ref: 'CreatorPost', required: true },
        userId: { type: oid, ref: 'User', required: true },
        type: { type: String, enum: ['like', 'save', 'view', 'report'], required: true },
        note: { type: String, default: '', trim: true, maxlength: 300 },
    },
    { collection: 'creator_post_reactions', timestamps: true }
);
reactionSchema.index({ postId: 1, userId: 1, type: 1 }, { unique: true });
reactionSchema.index({ userId: 1, type: 1, createdAt: -1 });

const commentSchema = new mongoose.Schema(
    {
        postId: { type: oid, ref: 'CreatorPost', required: true },
        userId: { type: oid, ref: 'User', required: true },
        text: { type: String, required: true, trim: true, maxlength: 300 },
        removed: { type: Boolean, default: false },
        reportedBy: { type: [oid], default: [] },
    },
    { collection: 'creator_comments', timestamps: true }
);
commentSchema.index({ postId: 1, removed: 1, _id: -1 });
commentSchema.index({ userId: 1, _id: -1 });

const categorySchema = new mongoose.Schema(
    {
        slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
        name: { type: String, required: true, trim: true, maxlength: 30 },
        isActive: { type: Boolean, default: true },
        sort: { type: Number, default: 0 },
    },
    { collection: 'creator_categories', timestamps: true }
);

const followSchema = new mongoose.Schema(
    {
        creatorId: { type: oid, ref: 'Creator', required: true },
        userId: { type: oid, ref: 'User', required: true },
        type: { type: String, enum: ['follow', 'block'], default: 'follow' },
    },
    { collection: 'creator_follows', timestamps: true }
);
followSchema.index({ userId: 1, creatorId: 1 }, { unique: true });
followSchema.index({ creatorId: 1, type: 1 });

const clickSchema = new mongoose.Schema(
    {
        creatorId: { type: oid, ref: 'Creator', required: true },
        userId: { type: oid, ref: 'User', required: true },
        productId: { type: oid, ref: 'Product', required: true },
        postId: { type: oid, ref: 'CreatorPost', default: null },
        source: { type: String, enum: ['post', 'link'], default: 'post' },
        /** The creator's commission rate when tapped; 0 = not unlocked, so the tap can earn no sale. */
        ratePercent: { type: Number, default: 0 },
        /** This customer's first ever tap on this product from this creator: the one that earns coins. */
        first: { type: Boolean, default: false },
        /** The day (YYYY-MM-DD) it was paid out in coins. */
        rewardedOn: { type: String, default: null },
        at: { type: Date, default: Date.now },
    },
    { collection: 'creator_clicks' }
);
clickSchema.index({ userId: 1, productId: 1, at: -1 });
clickSchema.index({ at: -1 });
clickSchema.index({ creatorId: 1, first: 1, rewardedOn: 1, at: 1 });
clickSchema.index(
    { creatorId: 1, userId: 1, productId: 1 },
    { unique: true, partialFilterExpression: { first: true } }
);

/**
 * PENDING     sold; waiting for delivery and the return window
 *  -> PAYABLE     kept past the window; can be withdrawn
 *  -> REVERSED    cancelled, returned or refunded
 * PAYABLE -> PROCESSING (in a withdrawal) -> PAID, or back to PAYABLE if that is rejected
 */
export const COMMISSION_STATES = ['PENDING', 'PAYABLE', 'PROCESSING', 'PAID', 'REVERSED'];

const commissionSchema = new mongoose.Schema(
    {
        creatorId: { type: oid, ref: 'Creator', required: true },
        buyerId: { type: oid, ref: 'User', required: true },
        clickId: { type: oid, ref: 'CreatorClick', required: true },
        postId: { type: oid, ref: 'CreatorPost', default: null },
        orderId: { type: oid, ref: 'Order', required: true },
        orderReadableId: { type: String, default: '' },
        productId: { type: oid, ref: 'Product', required: true },
        variantId: { type: String, default: '' },
        productName: { type: String, default: '' },
        quantity: { type: Number, required: true },
        /** What the buyer paid for these goods: less coupon and coins, without tax and fees. */
        base: { type: Number, required: true, min: 0 },
        /** The creator's rate when the buyer tapped. */
        ratePercent: { type: Number, required: true },
        amount: { type: Number, required: true, min: 0 },
        status: { type: String, enum: COMMISSION_STATES, default: 'PENDING' },
        reversalReason: { type: String, default: '' },
        orderedAt: Date,
        /** End of the return window, once delivered. */
        releaseAt: { type: Date, default: null },
        payableAt: Date,
        withdrawalId: { type: oid, ref: 'CreatorWithdrawal', default: null },
    },
    { collection: 'creator_commissions', timestamps: true }
);
// A line pays one creator once, however often the sweep runs.
commissionSchema.index({ orderId: 1, productId: 1, variantId: 1 }, { unique: true });
commissionSchema.index({ creatorId: 1, status: 1, createdAt: -1 });
commissionSchema.index({ status: 1, _id: 1 });

const withdrawalSchema = new mongoose.Schema(
    {
        creatorId: { type: oid, ref: 'Creator', required: true, index: true },
        amount: { type: Number, required: true, min: 0 },
        status: { type: String, enum: ['REQUESTED', 'PAID', 'REJECTED'], default: 'REQUESTED', index: true },
        /** Creator id while open: one request at a time. */
        openKey: { type: String, default: undefined },
        /** Bank transfer reference the admin enters. */
        reference: { type: String, default: '', trim: true },
        note: { type: String, default: '', trim: true },
        processedAt: Date,
        processedBy: String,
    },
    { collection: 'creator_withdrawals', timestamps: true }
);
withdrawalSchema.index({ openKey: 1 }, { unique: true, partialFilterExpression: { openKey: { $type: 'string' } } });

const pct = (d) => ({ type: Number, default: d, min: 0, max: 50 });
const settingsSchema = new mongoose.Schema(
    {
        key: { type: String, default: 'default', unique: true },
        /** Off until the admin opens it: nothing shows in the app and nothing is earned. */
        isEnabled: { type: Boolean, default: false },
        stylistPercent: pct(8),
        maestroPercent: pct(10),
        trendsetterPercent: pct(12),
        photoBonusCoins: { type: Number, default: 50, min: 0 },
        videoBonusCoins: { type: Number, default: 100, min: 0 },
        bonusPostLimit: { type: Number, default: 15, min: 0 },
        clickCoins: { type: Number, default: 1, min: 0 },
        /** Most clicks a creator is paid for per day. */
        dailyClickLimit: { type: Number, default: 50, min: 0 },
        coinExpiryDays: { type: Number, default: 90, min: 1 },
        attributionDays: { type: Number, default: 7, min: 1, max: 60 },
        minWithdrawal: { type: Number, default: 500, min: 1 },
        minVideoSeconds: { type: Number, default: 10, min: 0 },
    },
    { collection: 'creator_settings', timestamps: true }
);

export const Creator = mongoose.model('Creator', creatorSchema);
export const CreatorPost = mongoose.model('CreatorPost', postSchema);
export const CreatorReaction = mongoose.model('CreatorReaction', reactionSchema);
export const CreatorComment = mongoose.model('CreatorComment', commentSchema);
export const CreatorCategory = mongoose.model('CreatorCategory', categorySchema);
export const CreatorFollow = mongoose.model('CreatorFollow', followSchema);
export const CreatorClick = mongoose.model('CreatorClick', clickSchema);
export const CreatorCommission = mongoose.model('CreatorCommission', commissionSchema);
export const CreatorWithdrawal = mongoose.model('CreatorWithdrawal', withdrawalSchema);
export const CreatorSettings = mongoose.model('CreatorSettings', settingsSchema);
