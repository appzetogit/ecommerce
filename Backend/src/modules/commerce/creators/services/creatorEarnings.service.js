import mongoose from 'mongoose';
import { Creator, CreatorPost, CreatorClick, CreatorCommission, CreatorWithdrawal } from '../models/creator.model.js';
import { currentTier, reviewDemotions, nextTierProgress, REVIEW_DAYS, TIER_RULES } from './creatorTiers.js';
import { keptLines, commissionOn } from './creatorSales.js';
import {
    getSettings, requireEnabled, myCreator, notifyCreator, publicCreator, refreshCounts, creditCreatorCoins,
} from './creator.service.js';
import { Product } from '../../admin/models/product.model.js';
import { Order } from '../../orders/models/order.model.js';
import { ReturnRequest, OPEN_RETURN_STATUSES } from '../../orders/models/returnRequest.model.js';
import { getReturnWindowDays } from '../../orders/services/returnRequest.service.js';
import { getSellerTimezone } from '../../../../utils/timezone.js';
import { ValidationError, NotFoundError } from '../../../../core/auth/errors.js';
import { logger } from '../../../../utils/logger.js';

/**
 * From a tap to money:
 *   recordClick -> (order placed) -> attributeOrders: PENDING
 *   -> settleCommissions: PAYABLE after the return window, or REVERSED
 *   -> requestWithdrawal: PROCESSING -> resolveWithdrawal: PAID, or PAYABLE again
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE = 20;
/** Orders this recent are matched on each run, so a stopped worker loses nothing for three days. */
const LOOKBACK_MS = 3 * DAY_MS;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const isId = (v) => /^[a-f0-9]{24}$/i.test(String(v || ''));
const pageOf = (v) => (Math.max(1, parseInt(v, 10) || 1) - 1) * PAGE;
const dayOf = (date) => date.toLocaleDateString('en-CA', { timeZone: getSellerTimezone() });

const rateOf = (settings, tier) =>
    ({ stylist: settings.stylistPercent, maestro: settings.maestroPercent, trendsetter: settings.trendsetterPercent })[tier] || 0;

// ---- clicks ----------------------------------------------------------------

/** A signed-in customer opened a product from a post, or from a creator's link. */
export async function recordClick(userId, { handle, productId, postId } = {}) {
    const settings = await requireEnabled();
    if (!isId(productId)) throw new ValidationError('Invalid product');
    const creator = await Creator.findOne({ handle: String(handle || '').toLowerCase(), status: 'active' }).lean();
    if (!creator || String(creator.userId) === String(userId)) return { tracked: false };
    const ratePercent = rateOf(settings, creator.tier);
    if (postId) {
        if (!isId(postId) || !await CreatorPost.exists({ _id: postId, creatorId: creator._id, status: 'APPROVED', 'productTags.productId': productId })) {
            return { tracked: false };
        }
    } else if (!ratePercent || !await Product.exists({ _id: productId, approvalStatus: 'approved' })) {
        // Shareable links open with the first paid tier.
        return { tracked: false };
    }

    // Opening the same product again and again is one visit.
    const latest = await CreatorClick.findOne({ userId, productId }).sort({ at: -1 }).lean();
    if (latest && String(latest.creatorId) === String(creator._id) && latest.ratePercent === ratePercent && Date.now() - latest.at.getTime() < 30 * 60 * 1000) {
        return { tracked: true };
    }
    const click = { creatorId: creator._id, userId, productId, postId: postId || null, source: postId ? 'post' : 'link', ratePercent };
    try {
        await CreatorClick.create({ ...click, first: true });
    } catch (err) {
        if (err?.code !== 11000) throw err;
        await CreatorClick.create({ ...click, first: false });
    }
    if (postId) await CreatorPost.updateOne({ _id: postId }, { $inc: { clicks: 1 } }, { timestamps: false });
    return { tracked: true };
}

/** Yesterday's (and any missed day's) new clicks become coins, one credit per creator per day. */
export async function payClickCoins(now = new Date()) {
    const settings = await getSettings();
    const today = dayOf(now);
    const groups = await CreatorClick.aggregate([
        { $match: { first: true, rewardedOn: null } },
        { $group: { _id: { creatorId: '$creatorId', day: { $dateToString: { date: '$at', format: '%Y-%m-%d', timezone: getSellerTimezone() } } }, ids: { $push: '$_id' } } },
        { $match: { '_id.day': { $lt: today } } },
    ]);
    let paid = 0;
    for (const { _id: { creatorId, day }, ids } of groups) {
        const creator = await Creator.findById(creatorId).select('userId status').lean();
        const coins = Math.min(ids.length, settings.dailyClickLimit) * settings.clickCoins;
        if (coins > 0 && creator?.status === 'active') {
            await creditCreatorCoins(creator.userId, coins, `clicks:${creatorId}:${day}`, `Product taps from your posts on ${day}`, settings);
            paid += coins;
        }
        await CreatorClick.updateMany({ _id: { $in: ids } }, { $set: { rewardedOn: day } });
    }
    return { clickCoins: paid };
}

// ---- commission ------------------------------------------------------------

/** Matches recent orders to the last creator tap before each one. Safe to repeat: one row per order line. */
export async function attributeOrders(now = new Date()) {
    const { attributionDays } = await getSettings();
    const since = new Date(now.getTime() - LOOKBACK_MS);
    const tappers = await CreatorClick.distinct('userId', { ratePercent: { $gt: 0 }, at: { $gte: new Date(since.getTime() - attributionDays * DAY_MS) } });
    if (!tappers.length) return { attributed: 0 };
    const orders = await Order.find({
        userId: { $in: tappers }, createdAt: { $gte: since }, 'replacementOf.orderId': null,
        orderStatus: { $nin: ['pending_payment', 'cancelled_by_user', 'cancelled_by_seller', 'cancelled_by_admin'] },
    }).select('order_id userId items pricing coinsDiscount trial createdAt').lean();
    const known = new Set((await CreatorCommission.find({ orderId: { $in: orders.map((o) => o._id) } }).select('orderId productId variantId').lean())
        .map((c) => `${c.orderId}|${c.productId}|${c.variantId}`));

    let attributed = 0;
    for (const order of orders) {
        for (const line of keptLines(order)) {
            if (!isId(line.productId) || line.quantity <= 0 || known.has(`${order._id}|${line.productId}|${line.variantId}`)) continue;
            const click = await CreatorClick.findOne({
                userId: order.userId, productId: line.productId, ratePercent: { $gt: 0 },
                at: { $lte: order.createdAt, $gte: new Date(order.createdAt.getTime() - attributionDays * DAY_MS) },
            }).sort({ at: -1 }).lean();
            if (!click) continue;
            const creator = await Creator.findOne({ _id: click.creatorId, status: 'active' }).select('userId').lean();
            const amount = commissionOn(line.base, click.ratePercent);
            if (!creator || String(creator.userId) === String(order.userId) || amount <= 0) continue;
            try {
                await CreatorCommission.create({
                    creatorId: creator._id, buyerId: order.userId, clickId: click._id, postId: click.postId, orderId: order._id,
                    orderReadableId: order.order_id || '', productId: line.productId, variantId: line.variantId, productName: line.name,
                    quantity: line.quantity, base: line.base, ratePercent: click.ratePercent, amount, orderedAt: order.createdAt,
                });
                attributed += 1;
                notifyCreator(creator.userId, 'You made a sale', `₹${amount} is on its way once the return period ends.`);
            } catch (err) {
                if (err?.code !== 11000) throw err;
            }
        }
    }
    return { attributed };
}

const deliveredAt = (order) =>
    order.deliveryState?.deliveredAt || [...(order.statusHistory || [])].reverse().find((h) => h.to === 'delivered')?.at || order.updatedAt;

/** Moves PENDING commission on: reversed if the sale fell through, payable once the goods are kept. */
export async function settleCommissions(now = new Date()) {
    const windowDays = await getReturnWindowDays();
    const orderIds = await CreatorCommission.distinct('orderId', { status: 'PENDING', $or: [{ releaseAt: null }, { releaseAt: { $lte: now } }] });
    const totals = { payable: 0, reversed: 0 };
    for (const orderId of orderIds) {
        try {
            await settleOrder(orderId, windowDays, now, totals);
        } catch (err) {
            logger.error(`creator commission settlement failed for order ${orderId}: ${err.message}`);
        }
    }
    return totals;
}

async function settleOrder(orderId, windowDays, now, totals) {
    const [order, rows, returns] = await Promise.all([
        Order.findById(orderId).lean(),
        CreatorCommission.find({ orderId, status: 'PENDING' }).lean(),
        ReturnRequest.find({ orderId }).lean(),
    ]);
    const move = async (row, status, set = {}) => {
        const r = await CreatorCommission.updateOne({ _id: row._id, status: 'PENDING' }, { $set: { status, ...set } });
        if (r.modifiedCount) totals[status === 'PAYABLE' ? 'payable' : 'reversed'] += 1;
        return r.modifiedCount;
    };

    const refunded = order?.payment?.status === 'refunded' && !returns.some((r) => r.status === 'refunded');
    if (!order || String(order.orderStatus).startsWith('cancelled') || refunded) {
        for (const row of rows) await move(row, 'REVERSED', { reversalReason: refunded ? 'Order refunded' : 'Order cancelled' });
        return;
    }
    if (order.orderStatus !== 'delivered') return;

    const releaseAt = new Date(new Date(deliveredAt(order)).getTime() + windowDays * DAY_MS);
    if (releaseAt > now) {
        await CreatorCommission.updateMany({ orderId, status: 'PENDING' }, { $set: { releaseAt } });
        return;
    }
    // A return asked for in time but not finished: wait for how it ends.
    if (returns.some((r) => OPEN_RETURN_STATUSES.includes(r.status))) return;

    const kept = new Map(keptLines(order, returns).map((l) => [`${l.productId}|${l.variantId}`, l]));
    for (const row of rows) {
        const line = kept.get(`${row.productId}|${row.variantId}`);
        if (!line?.quantity) {
            await move(row, 'REVERSED', { reversalReason: 'Items returned', releaseAt });
            continue;
        }
        const amount = commissionOn(line.base, row.ratePercent);
        if (await move(row, 'PAYABLE', { quantity: line.quantity, base: line.base, amount, releaseAt, payableAt: now })) {
            const creator = await Creator.findById(row.creatorId).select('userId').lean();
            if (creator) notifyCreator(creator.userId, 'Commission ready', `₹${amount} can now be withdrawn.`);
        }
    }
}

// ---- keeping a tier --------------------------------------------------------

export async function reviewTiers(now = new Date()) {
    const due = await Creator.find({ tierReviewAt: { $lte: now }, status: 'active' }).lean();
    for (const c of due) {
        const recent = await CreatorPost.countDocuments({
            creatorId: c._id, status: 'APPROVED', approvedAt: { $gte: new Date(c.tierReviewAt.getTime() - REVIEW_DAYS * DAY_MS), $lt: c.tierReviewAt },
        });
        const claimed = await Creator.updateOne({ _id: c._id, tierReviewAt: c.tierReviewAt }, {
            $set: { demotions: reviewDemotions(c, recent), tierReviewAt: new Date(c.tierReviewAt.getTime() + REVIEW_DAYS * DAY_MS) },
        });
        if (!claimed.modifiedCount) continue;
        const { before, tier } = await refreshCounts(c._id);
        if (tier === before) continue;
        const up = TIER_RULES[tier].posts > TIER_RULES[before].posts;
        notifyCreator(c.userId, up ? 'You moved up a level' : 'Your creator level changed',
            up ? `Welcome back to ${tier}.` : `You are now a ${tier}. Post regularly to move back up.`);
    }
    return { tiersReviewed: due.length };
}

/** Everything that runs on a timer. Each step is safe to repeat and to run twice at once. */
export async function runCreatorSweep(now = new Date()) {
    const out = {};
    for (const step of [attributeOrders, settleCommissions, payClickCoins, reviewTiers]) {
        try {
            Object.assign(out, await step(now));
        } catch (err) {
            logger.error(`creator sweep ${step.name} failed: ${err.message}`);
        }
    }
    return out;
}

// ---- dashboard -------------------------------------------------------------

const mask = (s) => (s ? `${'•'.repeat(Math.max(0, s.length - 4))}${s.slice(-4)}` : '');
const kycForCreator = (kyc) => ({
    status: kyc?.status || 'none', panName: kyc?.panName || '', pan: mask(kyc?.pan), accountNumber: mask(kyc?.accountNumber),
    ifsc: kyc?.ifsc || '', rejectionReason: kyc?.rejectionReason || '',
});

export async function getDashboard(userId, now = new Date()) {
    const creator = await myCreator(userId, { active: false });
    const settings = await getSettings();
    const id = creator._id;
    const today = dayOf(now);
    const [posts, clicks, unpaid, money, kycDoc, open, coinRows, quarter] = await Promise.all([
        CreatorPost.aggregate([
            { $match: { creatorId: id, status: { $ne: 'DELETED' } } },
            { $group: { _id: '$status', count: { $sum: 1 }, views: { $sum: '$views' }, likes: { $sum: '$likes' }, comments: { $sum: '$comments' }, saves: { $sum: '$saves' }, shares: { $sum: '$shares' }, videos: { $sum: { $cond: [{ $eq: ['$type', 'video'] }, 1, 0] } } } },
        ]),
        CreatorClick.countDocuments({ creatorId: id }),
        CreatorClick.aggregate([
            { $match: { creatorId: id, first: true, rewardedOn: null } },
            { $group: { _id: { $dateToString: { date: '$at', format: '%Y-%m-%d', timezone: getSellerTimezone() } }, n: { $sum: 1 } } },
        ]),
        CreatorCommission.aggregate([
            { $match: { creatorId: id } },
            { $group: { _id: '$status', amount: { $sum: '$amount' }, sales: { $sum: '$base' }, orders: { $addToSet: '$orderId' } } },
        ]),
        Creator.findById(id).select('+kyc').lean(),
        CreatorWithdrawal.findOne({ creatorId: id, status: 'REQUESTED' }).lean(),
        mongoose.model('CoinLot').aggregate([
            { $match: { userId: creator.userId, source: 'creator' } },
            { $group: {
                _id: null, earned: { $sum: '$amount' },
                available: { $sum: { $cond: [{ $and: [{ $eq: ['$expiredAt', null] }, { $gt: ['$expiresAt', now] }] }, { $subtract: ['$spendable', '$used'] }, 0] } },
            } },
        ]),
        CreatorPost.countDocuments({ creatorId: id, status: 'APPROVED', approvedAt: { $gte: new Date(creator.tierReviewAt.getTime() - REVIEW_DAYS * DAY_MS) } }),
    ]);
    const post = Object.fromEntries(posts.map((p) => [p._id, p]));
    const cash = (s) => round2(money.find((m) => m._id === s)?.amount);
    const pending = post.PENDING || { count: 0, videos: 0 };
    const slots = Math.max(0, settings.bonusPostLimit - creator.bonusPosts);
    // The bonus slots go to whichever posts are approved first; videos first is the most it can be.
    const bonusVideos = Math.min(slots, pending.videos);
    const bonusPhotos = Math.min(slots - bonusVideos, pending.count - pending.videos);
    const clickPending = unpaid.reduce((s, d) => s + Math.min(d.n, settings.dailyClickLimit) * settings.clickCoins, 0);
    const keep = TIER_RULES[creator.tier].keep;

    return {
        creator: publicCreator(creator),
        tier: {
            current: creator.tier, ratePercent: rateOf(settings, creator.tier), linksUnlocked: rateOf(settings, creator.tier) > 0,
            next: nextTierProgress(creator),
            demoted: currentTier({ ...creator, demotions: 0 }) !== creator.tier,
            keep: { needed: keep, done: Math.min(quarter, keep), by: creator.tierReviewAt },
        },
        posts: { approved: post.APPROVED?.count || 0, pending: pending.count, rejected: post.REJECTED?.count || 0, photos: creator.photoCount, videos: creator.videoCount },
        stats: {
            views: posts.reduce((s, p) => s + p.views, 0), likes: posts.reduce((s, p) => s + p.likes, 0), clicks,
            comments: posts.reduce((s, p) => s + p.comments, 0), saves: posts.reduce((s, p) => s + p.saves, 0), shares: posts.reduce((s, p) => s + p.shares, 0),
            clicksToday: unpaid.find((d) => d._id === today)?.n || 0,
            orders: new Set(money.filter((m) => m._id !== 'REVERSED').flatMap((m) => m.orders.map(String))).size,
            sales: round2(money.filter((m) => m._id !== 'REVERSED').reduce((s, m) => s + m.sales, 0)),
        },
        coins: {
            pending: bonusVideos * settings.videoBonusCoins + bonusPhotos * settings.photoBonusCoins + clickPending,
            available: coinRows[0]?.available || 0, earned: coinRows[0]?.earned || 0, bonusPostsLeft: slots,
        },
        cash: {
            pending: cash('PENDING'), available: cash('PAYABLE'), processing: cash('PROCESSING'), paid: cash('PAID'),
            minWithdrawal: settings.minWithdrawal, withdrawalOpen: Boolean(open),
        },
        kyc: kycForCreator(kycDoc.kyc),
    };
}

export async function myCommissions(userId, { page } = {}) {
    const creator = await myCreator(userId, { active: false });
    const [rows, total] = await Promise.all([
        CreatorCommission.find({ creatorId: creator._id })
            // The buyer and their order number are not the creator's to see.
            .select('productName quantity base ratePercent amount status reversalReason orderedAt releaseAt payableAt')
            .sort({ createdAt: -1 }).skip(pageOf(page)).limit(PAGE).lean(),
        CreatorCommission.countDocuments({ creatorId: creator._id }),
    ]);
    return { commissions: rows, total };
}

// ---- payouts ---------------------------------------------------------------

export async function submitKyc(userId, body = {}) {
    const creator = await myCreator(userId);
    const clean = (v) => String(v ?? '').replace(/\s/g, '').toUpperCase();
    const panName = String(body.panName ?? '').trim();
    const pan = clean(body.pan);
    const accountNumber = clean(body.accountNumber);
    const ifsc = clean(body.ifsc);
    if (panName.length < 3 || panName.length > 80) throw new ValidationError('Enter the name as printed on the PAN card');
    if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) throw new ValidationError('Enter a valid PAN, like ABCDE1234F');
    if (!/^\d{9,18}$/.test(accountNumber)) throw new ValidationError('Enter a valid bank account number');
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) throw new ValidationError('Enter a valid IFSC code');
    if (await CreatorWithdrawal.exists({ creatorId: creator._id, status: 'REQUESTED' })) {
        throw new ValidationError('Wait for your current withdrawal to finish before changing bank details');
    }
    if (await Creator.exists({ _id: { $ne: creator._id }, 'kyc.pan': pan, 'kyc.status': { $in: ['pending', 'verified'] } })) {
        throw new ValidationError('This PAN is already used by another creator profile');
    }
    const kyc = { status: 'pending', panName, pan, accountNumber, ifsc, rejectionReason: '', submittedAt: new Date() };
    await Creator.updateOne({ _id: creator._id }, { $set: { kyc } });
    return kycForCreator(kyc);
}

const inTransaction = async (work) => {
    const session = await mongoose.startSession();
    try {
        return await session.withTransaction(() => work(session));
    } finally {
        await session.endSession();
    }
};

/** Withdraws everything that is payable. */
export async function requestWithdrawal(userId) {
    const { minWithdrawal } = await requireEnabled();
    const creator = await myCreator(userId);
    const { kyc } = await Creator.findById(creator._id).select('+kyc').lean();
    if (kyc?.status !== 'verified') throw new ValidationError('Your PAN and bank details must be verified first');
    try {
        return await inTransaction(async (session) => {
            const [doc] = await CreatorWithdrawal.create([{ creatorId: creator._id, amount: 0, openKey: String(creator._id) }], { session });
            await CreatorCommission.updateMany({ creatorId: creator._id, status: 'PAYABLE' }, { $set: { status: 'PROCESSING', withdrawalId: doc._id } }, { session });
            const [sum] = await CreatorCommission.aggregate([{ $match: { withdrawalId: doc._id } }, { $group: { _id: null, amount: { $sum: '$amount' } } }]).session(session);
            doc.amount = round2(sum?.amount);
            if (doc.amount < minWithdrawal) throw new ValidationError(`You need at least ₹${minWithdrawal} to withdraw`);
            await doc.save({ session });
            return { id: String(doc._id), amount: doc.amount, status: doc.status, createdAt: doc.createdAt };
        });
    } catch (err) {
        if (err?.code === 11000) throw new ValidationError('You already have a withdrawal in progress');
        throw err;
    }
}

export async function myWithdrawals(userId) {
    const creator = await myCreator(userId, { active: false });
    return CreatorWithdrawal.find({ creatorId: creator._id }).select('amount status reference note createdAt processedAt').sort({ createdAt: -1 }).limit(50).lean();
}

export async function listKycForAdmin({ status = 'pending' } = {}) {
    const rows = await Creator.find({ 'kyc.status': ['pending', 'verified', 'rejected'].includes(status) ? status : 'pending' })
        .select('+kyc').sort({ 'kyc.submittedAt': 1 }).limit(100).lean();
    return rows.map((c) => ({ id: String(c._id), handle: c.handle, name: c.name, kyc: c.kyc }));
}

export async function reviewKyc(adminId, creatorId, { status, reason } = {}) {
    if (!['verified', 'rejected'].includes(status)) throw new ValidationError('Verify or reject the details');
    const rejectionReason = String(reason || '').trim().slice(0, 300);
    if (status === 'rejected' && !rejectionReason) throw new ValidationError('Tell the creator what to correct');
    if (!isId(creatorId)) throw new ValidationError('Invalid creator');
    const doc = await Creator.findOneAndUpdate({ _id: creatorId, 'kyc.status': 'pending' }, {
        $set: { 'kyc.status': status, 'kyc.rejectionReason': status === 'rejected' ? rejectionReason : '', 'kyc.reviewedAt': new Date(), 'kyc.reviewedBy': String(adminId) },
    }).lean();
    if (!doc) throw new NotFoundError('No details are waiting for this creator');
    notifyCreator(doc.userId, status === 'verified' ? 'Bank details verified' : 'Bank details need a correction', status === 'verified' ? 'You can now withdraw your commission.' : rejectionReason);
    return { status };
}

export async function listWithdrawalsForAdmin({ status = 'REQUESTED', page } = {}) {
    const q = { status: ['REQUESTED', 'PAID', 'REJECTED'].includes(status) ? status : 'REQUESTED' };
    const [rows, total] = await Promise.all([
        CreatorWithdrawal.find(q).sort({ createdAt: q.status === 'REQUESTED' ? 1 : -1 }).skip(pageOf(page)).limit(PAGE)
            .populate({ path: 'creatorId', select: 'handle name status +kyc' }).lean(),
        CreatorWithdrawal.countDocuments(q),
    ]);
    return {
        total, pageSize: PAGE,
        withdrawals: rows.map(({ creatorId: c, ...w }) => ({
            id: String(w._id), amount: w.amount, status: w.status, reference: w.reference, note: w.note, createdAt: w.createdAt, processedAt: w.processedAt,
            creator: { handle: c?.handle || '', name: c?.name || '', status: c?.status || '' }, bank: w.status === 'REQUESTED' ? c?.kyc : undefined,
        })),
    };
}

/** The admin sent the money (with the bank's reference), or turned the request down. */
export async function resolveWithdrawal(adminId, id, { status, reference, note } = {}) {
    if (!isId(id)) throw new ValidationError('Invalid withdrawal');
    if (!['PAID', 'REJECTED'].includes(status)) throw new ValidationError('Mark it paid or reject it');
    const ref = String(reference || '').trim().slice(0, 100);
    const why = String(note || '').trim().slice(0, 300);
    if (status === 'PAID' && !ref) throw new ValidationError('Enter the bank transfer reference');
    if (status === 'REJECTED' && !why) throw new ValidationError('Tell the creator why it was rejected');
    const doc = await inTransaction(async (session) => {
        const w = await CreatorWithdrawal.findOneAndUpdate({ _id: id, status: 'REQUESTED' }, {
            $set: { status, reference: ref, note: why, processedAt: new Date(), processedBy: String(adminId) }, $unset: { openKey: 1 },
        }, { session, new: true }).lean();
        if (!w) throw new ValidationError('This withdrawal was already handled');
        await CreatorCommission.updateMany({ withdrawalId: w._id, status: 'PROCESSING' }, {
            $set: status === 'PAID' ? { status: 'PAID' } : { status: 'PAYABLE', withdrawalId: null },
        }, { session });
        return w;
    });
    const creator = await Creator.findById(doc.creatorId).select('userId').lean();
    if (creator) {
        notifyCreator(creator.userId, status === 'PAID' ? 'Commission paid' : 'Withdrawal not approved', status === 'PAID' ? `₹${doc.amount} was sent to your bank account.` : why);
    }
    return { status };
}
