import mongoose from 'mongoose';
import {
    Creator, CreatorPost, CreatorReaction, CreatorFollow, CreatorSettings, CreatorWithdrawal, CreatorComment, CreatorCategory,
} from '../models/creator.model.js';
import { currentTier, REVIEW_DAYS } from './creatorTiers.js';
import { keptLines } from './creatorSales.js';
import { Product } from '../../admin/models/product.model.js';
import { Order } from '../../orders/models/order.model.js';
import { ReturnRequest } from '../../orders/models/returnRequest.model.js';
import { User } from '../../../../core/users/user.model.js';
import { creditCoins } from '../../coins/services/coin.service.js';
import { ValidationError, NotFoundError, ForbiddenError } from '../../../../core/auth/errors.js';
import { logger } from '../../../../utils/logger.js';

/** Creators, their posts and storefronts. Money lives in creatorEarnings.service.js. */

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE = 20;
const HANDLE = /^[a-z0-9](?:[a-z0-9._]{1,22})[a-z0-9]$/;
const RESERVED = new Set(['admin', 'support', 'official', 'appzeto', 'appzetoecommerce', 'help', 'me']);
export const NICHES = ['Ethnic wear', 'Western wear', 'Streetwear', 'Menswear', 'Kidswear', 'Beauty', 'Footwear', 'Jewellery', 'Fitness', 'Home & living'];

const isId = (v) => /^[a-f0-9]{24}$/i.test(String(v || ''));
const toId = (v, label = 'id') => {
    if (!isId(v)) throw new ValidationError(`Invalid ${label}`);
    return new mongoose.Types.ObjectId(String(v));
};
const text = (v, max, label) => {
    const s = String(v ?? '').trim();
    if (s.length > max) throw new ValidationError(`${label} can be at most ${max} characters`);
    return s;
};

export const notifyCreator = (userId, title, body, data = {}) =>
    import('../../../../core/notifications/firebase.service.js')
        .then(({ notifyOwnerSafely }) => notifyOwnerSafely({ ownerType: 'USER', ownerId: String(userId) }, { title, body, data: { type: 'creator', ...data } }))
        .catch((err) => logger.warn(`creator push failed: ${err.message}`));

// ---- settings --------------------------------------------------------------

export const getSettings = () =>
    CreatorSettings.findOneAndUpdate({ key: 'default' }, { $setOnInsert: { key: 'default' } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();

export async function updateSettings(body = {}) {
    const set = {};
    for (const [key, path] of Object.entries(CreatorSettings.schema.paths)) {
        if (['_id', '__v', 'key', 'createdAt', 'updatedAt'].includes(key) || body[key] === undefined) continue;
        if (key === 'isEnabled') {
            if (typeof body[key] !== 'boolean') throw new ValidationError('isEnabled must be true or false');
            set[key] = body[key];
            continue;
        }
        const n = body[key] === '' || body[key] === null ? NaN : Number(body[key]);
        const { min = 0, max = 100000 } = path.options;
        if (!Number.isFinite(n) || n < min || n > max) throw new ValidationError(`${key} must be a number from ${min} to ${max}`);
        if (!key.endsWith('Percent') && !Number.isInteger(n)) throw new ValidationError(`${key} must be a whole number`);
        set[key] = n;
    }
    await getSettings();
    return CreatorSettings.findOneAndUpdate({ key: 'default' }, { $set: set }, { new: true }).lean();
}

export async function requireEnabled() {
    const settings = await getSettings();
    if (!settings.isEnabled) throw new ForbiddenError('GlamStream is not open yet');
    return settings;
}

export async function publicConfig() {
    const [s, categories] = await Promise.all([getSettings(), listCategories()]);
    return {
        categories: categories.filter((c) => c.isActive).map((c) => ({ slug: c.slug, name: c.name })),
        isEnabled: s.isEnabled,
        niches: NICHES,
        minVideoSeconds: s.minVideoSeconds,
        photoBonusCoins: s.photoBonusCoins,
        videoBonusCoins: s.videoBonusCoins,
        bonusPostLimit: s.bonusPostLimit,
        clickCoins: s.clickCoins,
        minWithdrawal: s.minWithdrawal,
        rates: { curator: 0, stylist: s.stylistPercent, maestro: s.maestroPercent, trendsetter: s.trendsetterPercent },
    };
}

// ---- categories ------------------------------------------------------------

const DEFAULT_CATEGORIES = ['Women', 'Men', 'Fashion', 'Beauty'];
/** Feed filters that are worked out, not chosen for a post. */
const BUILT_IN_FILTERS = ['all', 'following', 'saved', 'celebrities', 'trending'];

export async function listCategories() {
    const read = () => CreatorCategory.find().sort({ sort: 1, name: 1 }).lean();
    const rows = await read();
    if (rows.length) return rows;
    await CreatorCategory.bulkWrite(DEFAULT_CATEGORIES.map((name, sort) => ({
        updateOne: { filter: { slug: name.toLowerCase() }, update: { $setOnInsert: { name, sort } }, upsert: true },
    })), { ordered: false }).catch((err) => { if (err?.code !== 11000) throw err; });
    return read();
}

export async function saveCategory(id, body = {}) {
    const set = {};
    if (body.name !== undefined || !id) {
        set.name = text(body.name, 30, 'Name');
        if (!set.name) throw new ValidationError('Enter a category name');
    }
    if (body.isActive !== undefined) set.isActive = body.isActive === true;
    if (body.sort !== undefined) {
        set.sort = Number(body.sort);
        if (!Number.isInteger(set.sort)) throw new ValidationError('Position must be a whole number');
    }
    if (id) {
        // The slug stays: posts already carry it.
        const doc = await CreatorCategory.findByIdAndUpdate(toId(id, 'category'), { $set: set }, { new: true }).lean();
        if (!doc) throw new NotFoundError('Category not found');
        return doc;
    }
    const slug = set.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!slug || BUILT_IN_FILTERS.includes(slug)) throw new ValidationError('That category name cannot be used');
    if (await CreatorCategory.exists({ slug })) throw new ValidationError('This category already exists');
    return CreatorCategory.create({ sort: await CreatorCategory.countDocuments(), ...set, slug });
}

/** Only an unused category can go; one with posts is switched off instead. */
export async function deleteCategory(id) {
    const doc = await CreatorCategory.findById(toId(id, 'category')).lean();
    if (!doc) throw new NotFoundError('Category not found');
    if (await CreatorPost.exists({ categories: doc.slug, status: { $ne: 'DELETED' } })) {
        throw new ValidationError('Posts use this category. Switch it off instead.');
    }
    if (await CreatorCategory.countDocuments() === 1) throw new ValidationError('Keep at least one category');
    await CreatorCategory.deleteOne({ _id: doc._id });
    return { deleted: true };
}

async function parseCategories(value) {
    const list = [...new Set((Array.isArray(value) ? value : []).map(String))];
    const active = new Set((await listCategories()).filter((c) => c.isActive).map((c) => c.slug));
    if (!list.length || list.length > 3 || list.some((s) => !active.has(s))) throw new ValidationError('Choose 1 to 3 categories');
    return list;
}

/** "#SilkSaree look #diwali" -> ['silksaree', 'diwali'] */
export const hashtagsIn = (caption) =>
    [...new Set([...String(caption).matchAll(/#([\p{L}\p{N}_]{2,40})/gu)].map((m) => m[1].toLowerCase()))].slice(0, 10);

// ---- profile ---------------------------------------------------------------

function parseHandle(value) {
    const handle = String(value ?? '').trim().toLowerCase().replace(/^@/, '');
    if (!HANDLE.test(handle)) throw new ValidationError('Handle must be 3 to 24 letters, numbers, dots or underscores');
    if (RESERVED.has(handle)) throw new ValidationError('That handle is not available');
    return handle;
}

function parseNiches(value) {
    if (!Array.isArray(value)) throw new ValidationError('Choose your niches from the list');
    const list = [...new Set(value.map(String))];
    if (list.length > 5 || list.some((n) => !NICHES.includes(n))) throw new ValidationError('Choose up to 5 niches from the list');
    return list;
}

/** Our own upload as a bare /uploads/creators/... path; anything else is refused. */
function ownUpload(value, extensions, label) {
    let path = String(value ?? '').trim();
    if (/^https?:\/\//i.test(path)) {
        try { path = new URL(path).pathname; } catch { path = ''; }
    }
    if (!/^\/uploads\/creators\/[\w/-]+\.\w+$/.test(path) || !extensions.includes(path.split('.').pop().toLowerCase())) {
        throw new ValidationError(`Upload the ${label} again`);
    }
    return path;
}
const IMAGE = ['jpg', 'jpeg', 'png', 'webp'];
const VIDEO = ['mp4', 'webm', 'mov'];

const handleTaken = (err) => {
    if (err?.code === 11000 && err.keyPattern?.handle) throw new ValidationError('That handle is already taken');
    throw err;
};

export async function joinCreators(userId, body = {}) {
    await requireEnabled();
    const user = await User.findById(userId).select('name profileImage').lean();
    if (!user) throw new NotFoundError('Account not found');
    if (body.acceptedGuidelines !== true) throw new ValidationError('Accept the content guidelines to continue');
    const handle = parseHandle(body.handle);
    try {
        const doc = await Creator.create({
            userId,
            handle,
            name: text(body.name || user.name || handle, 50, 'Name'),
            avatar: body.avatar ? ownUpload(body.avatar, IMAGE, 'photo') : user.profileImage || '',
            bio: text(body.bio, 200, 'Bio'),
            niches: parseNiches(body.niches || []),
            tierReviewAt: new Date(Date.now() + REVIEW_DAYS * DAY_MS),
        });
        return publicCreator(doc.toObject());
    } catch (err) {
        if (err?.code === 11000 && err.keyPattern?.userId) throw new ValidationError('You already have a creator profile');
        return handleTaken(err);
    }
}

export async function myCreator(userId, { active = true } = {}) {
    const creator = await Creator.findOne({ userId }).lean();
    if (!creator) throw new NotFoundError('Join as a creator first');
    if (active && creator.status !== 'active') throw new ForbiddenError('Your creator profile is suspended. Contact support.');
    return creator;
}

export async function findMine(userId) {
    const creator = await Creator.findOne({ userId }).lean();
    if (!creator) return {};
    const [cards, followingCount] = await Promise.all([
        CreatorPost.distinct('productTags.productId', { creatorId: creator._id, status: 'APPROVED' }).then(productCards),
        CreatorFollow.countDocuments({ userId, type: 'follow' }),
    ]);
    return publicCreator(creator, {
        followingCount,
        collections: creator.collections.map((c) => ({ title: c.title, productIds: c.productIds.map(String) })),
        // What a collection can be made of.
        products: [...cards.values()],
    });
}

export async function updateMyProfile(userId, body = {}) {
    const creator = await myCreator(userId);
    const set = {};
    if (body.handle !== undefined) set.handle = parseHandle(body.handle);
    if (body.name !== undefined) set.name = text(body.name, 50, 'Name') || creator.name;
    if (body.bio !== undefined) set.bio = text(body.bio, 200, 'Bio');
    if (body.niches !== undefined) set.niches = parseNiches(body.niches);
    if (body.avatar !== undefined) set.avatar = body.avatar ? ownUpload(body.avatar, IMAGE, 'photo') : '';
    if (body.collections !== undefined) set.collections = await parseCollections(creator, body.collections);
    const doc = await Creator.findByIdAndUpdate(creator._id, { $set: set }, { new: true, runValidators: true }).lean().catch(handleTaken);
    return publicCreator(doc);
}

async function parseCollections(creator, value) {
    if (!Array.isArray(value) || value.length > 10) throw new ValidationError('You can have up to 10 collections');
    const wanted = value.map((c) => ({
        title: text(c?.title, 60, 'Collection name'),
        productIds: [...new Map((Array.isArray(c?.productIds) ? c.productIds : []).map((id) => [String(id), toId(id, 'product')])).values()],
    }));
    if (wanted.some((c) => !c.title || !c.productIds.length || c.productIds.length > 30)) {
        throw new ValidationError('Each collection needs a name and 1 to 30 products');
    }
    // Only products the creator has shown in an approved post: a collection is a
    // recommendation, so it rests on something they bought.
    const shown = new Set((await CreatorPost.distinct('productTags.productId', { creatorId: creator._id, status: 'APPROVED' })).map(String));
    if (wanted.some((c) => c.productIds.some((id) => !shown.has(String(id))))) {
        throw new ValidationError('Collections can only hold products from your approved posts');
    }
    return wanted;
}

export function publicCreator(c, extra = {}) {
    return {
        id: String(c._id), handle: c.handle, name: c.name, avatar: c.avatar, bio: c.bio, niches: c.niches || [],
        tier: c.tier, status: c.status, isCelebrity: c.isCelebrity === true, followers: c.followerCount || 0, posts: (c.photoCount || 0) + (c.videoCount || 0), ...extra,
    };
}

const CARD_FIELDS = 'name image images price otherPrice mrp availableIn sellerId rating approvalStatus';
async function productCards(ids) {
    const list = await Product.find({ _id: { $in: ids }, approvalStatus: 'approved' }).select(CARD_FIELDS).lean();
    return new Map(list.map((p) => [String(p._id), {
        id: String(p._id), name: p.name, image: p.image || p.images?.[0] || '', price: p.price,
        mrp: p.mrp || p.otherPrice || 0, rating: p.rating || 0,
        inStock: Boolean(p.availableIn?.quick || p.availableIn?.shop), sellerId: String(p.sellerId),
    }]));
}

export async function getStorefront(handle, viewerId = null) {
    await requireEnabled();
    const creator = await Creator.findOne({ handle: String(handle).toLowerCase().replace(/^@/, ''), status: 'active' }).lean();
    if (!creator) throw new NotFoundError('This creator was not found');
    const tagged = await CreatorPost.distinct('productTags.productId', { creatorId: creator._id, status: 'APPROVED' });
    const [totals, follow, cards, followingCount] = await Promise.all([
        CreatorPost.aggregate([
            { $match: { creatorId: creator._id, status: 'APPROVED' } },
            { $group: { _id: null, likes: { $sum: '$likes' } } },
        ]),
        viewerId ? CreatorFollow.findOne({ userId: viewerId, creatorId: creator._id }).lean() : null,
        productCards([...tagged, ...creator.collections.flatMap((c) => c.productIds)]),
        CreatorFollow.countDocuments({ userId: creator.userId, type: 'follow' }),
    ]);
    return publicCreator(creator, {
        followingCount,
        likes: totals[0]?.likes || 0,
        following: follow?.type === 'follow',
        blocked: follow?.type === 'block',
        isMe: String(creator.userId) === String(viewerId),
        // The Store tab: everything tagged in their live posts.
        products: tagged.map((id) => cards.get(String(id))).filter(Boolean).slice(0, 60),
        collections: creator.collections
            .map((c) => ({ id: String(c._id), title: c.title, products: c.productIds.map((id) => cards.get(String(id))).filter(Boolean) }))
            .filter((c) => c.products.length),
    });
}

export async function suggestedCreators(viewerId = null) {
    await requireEnabled();
    const known = viewerId ? await CreatorFollow.distinct('creatorId', { userId: viewerId }) : [];
    const list = await Creator.find({
        status: 'active', _id: { $nin: known }, ...(viewerId ? { userId: { $ne: viewerId } } : {}),
        $or: [{ photoCount: { $gt: 0 } }, { videoCount: { $gt: 0 } }],
    }).sort({ followerCount: -1, _id: 1 }).limit(20).lean();
    return list.map((c) => publicCreator(c));
}

/** relation: 'follow', 'block' or null (neither). */
export async function setRelation(userId, handle, relation) {
    await requireEnabled();
    const creator = await Creator.findOne({ handle: String(handle).toLowerCase() }).lean();
    if (!creator) throw new NotFoundError('This creator was not found');
    if (String(creator.userId) === String(userId)) throw new ValidationError('This is your own profile');
    const key = { userId, creatorId: creator._id };
    if (relation) await CreatorFollow.updateOne(key, { $set: { type: relation } }, { upsert: true });
    else await CreatorFollow.deleteOne(key);
    const followerCount = await CreatorFollow.countDocuments({ creatorId: creator._id, type: 'follow' });
    await Creator.updateOne({ _id: creator._id }, { $set: { followerCount } });
    return { following: relation === 'follow', blocked: relation === 'block', followers: followerCount };
}

// ---- feed ------------------------------------------------------------------

/** Posts as the app shows them, in the given order. */
export async function presentPosts(posts, viewerId = null, { own = false } = {}) {
    const ids = posts.map((p) => p._id);
    const creatorIds = [...new Set(posts.map((p) => String(p.creatorId)))];
    const [creators, cards, mine, follows] = await Promise.all([
        Creator.find({ _id: { $in: creatorIds } }).lean(),
        productCards(posts.flatMap((p) => p.productTags.map((t) => t.productId))),
        viewerId ? CreatorReaction.find({ userId: viewerId, postId: { $in: ids }, type: { $in: ['like', 'save'] } }).select('postId type').lean() : [],
        viewerId ? CreatorFollow.find({ userId: viewerId, creatorId: { $in: creatorIds }, type: 'follow' }).select('creatorId').lean() : [],
    ]);
    const byId = new Map(creators.map((c) => [String(c._id), c]));
    const reacted = new Set(mine.map((r) => `${r.type}:${r.postId}`));
    const followed = new Set(follows.map((f) => String(f.creatorId)));
    return posts.filter((p) => byId.has(String(p.creatorId))).map((p) => {
        const c = byId.get(String(p.creatorId));
        return {
            id: String(p._id), type: p.type, mediaUrl: p.mediaUrl, coverUrl: p.coverUrl, width: p.width, height: p.height,
            durationSec: p.durationSec, caption: p.caption, categories: p.categories, hashtags: p.hashtags, featured: p.featured === true, createdAt: p.createdAt,
            views: p.views, likes: p.likes, saves: p.saves, shares: p.shares, comments: p.comments || 0,
            liked: reacted.has(`like:${p._id}`), saved: reacted.has(`save:${p._id}`),
            creator: {
                handle: c.handle, name: c.name, avatar: c.avatar, tier: c.tier, followers: c.followerCount,
                following: followed.has(String(c._id)), isMe: String(c.userId) === String(viewerId),
            },
            products: p.productTags.map((t) => {
                const card = cards.get(String(t.productId));
                return card && { ...card, variantName: t.variantName };
            }).filter(Boolean),
            ...(own ? { status: p.status, rejectionReason: p.rejectionReason, clicks: p.clicks, bonusCoins: p.bonusCoins || 0 } : {}),
        };
    });
}

/**
 * Approved posts, newest first. filter: all | following | saved | celebrities |
 * trending | a category slug. `all` opens with the featured posts. `cursor` is the previous page's `nextCursor`.
 */
export async function getFeed({ filter = 'all', productId, handle, tag, cursor } = {}, viewerId = null) {
    await requireEnabled();
    const hidden = await Creator.distinct('_id', { status: 'suspended' });
    if (viewerId) hidden.push(...await CreatorFollow.distinct('creatorId', { userId: viewerId, type: 'block' }));
    const q = { status: 'APPROVED', creatorId: { $nin: hidden } };

    if (filter === 'trending') return trendingFeed(q, cursor, viewerId);
    if (filter === 'celebrities') q.creatorId.$in = await Creator.distinct('_id', { isCelebrity: true });
    else if (filter === 'following' || filter === 'saved') {
        if (!viewerId) return { posts: [], nextCursor: null };
        if (filter === 'following') q.creatorId.$in = await CreatorFollow.distinct('creatorId', { userId: viewerId, type: 'follow' });
        // ponytail: loads every saved id; page the saves themselves if people save thousands.
        else q._id = { $in: await CreatorReaction.distinct('postId', { userId: viewerId, type: 'save' }) };
    }
    else if (filter !== 'all') q.categories = String(filter);
    if (tag) q.hashtags = String(tag).toLowerCase().replace(/^#/, '');
    if (productId) q['productTags.productId'] = toId(productId, 'product');
    if (handle) {
        const creator = await Creator.findOne({ handle: String(handle).toLowerCase() }).select('_id').lean();
        if (!creator) return { posts: [], nextCursor: null };
        q.creatorId.$in = [creator._id];
    }
    const opening = filter === 'all' && !productId && !handle && !tag;
    const featured = opening && !cursor ? await CreatorPost.find({ ...q, featured: true }).sort({ approvedAt: -1 }).limit(10).lean() : [];
    // Those past the first ten, if any, stay in their usual place.
    if (opening) q._id = { $nin: cursor ? await featuredIds(q) : featured.map((p) => p._id) };
    const [ms, id] = String(cursor || '').split('_');
    if (Number(ms) && isId(id)) {
        const at = new Date(Number(ms));
        q.$or = [{ approvedAt: { $lt: at } }, { approvedAt: at, _id: { $lt: toId(id) } }];
    }
    const rows = await CreatorPost.find(q).sort({ approvedAt: -1, _id: -1 }).limit(PAGE + 1).lean();
    const page = rows.slice(0, PAGE);
    const last = page[page.length - 1];
    return {
        posts: await presentPosts([...featured, ...page], viewerId),
        nextCursor: rows.length > PAGE ? `${last.approvedAt.getTime()}_${last._id}` : null,
    };
}

const featuredIds = async (q) =>
    (await CreatorPost.find({ status: q.status, creatorId: q.creatorId, featured: true }).sort({ approvedAt: -1 }).limit(10).select('_id').lean()).map((p) => p._id);

/** The last 30 days by engagement, newer posts ahead of older ones with the same numbers. */
async function trendingFeed(q, cursor, viewerId) {
    const skip = Math.max(0, parseInt(cursor, 10) || 0);
    const now = new Date();
    const times = (field, n) => ({ $multiply: [{ $ifNull: [`$${field}`, 0] }, n] });
    // ponytail: scored on every request; keep a score field once there are tens of thousands of posts a month.
    const rows = await CreatorPost.aggregate([
        { $match: { ...q, approvedAt: { $gte: new Date(now.getTime() - 30 * DAY_MS) } } },
        { $addFields: { score: { $divide: [
            { $add: [1, times('views', 1), times('likes', 3), times('comments', 4), times('saves', 4), times('shares', 5)] },
            { $pow: [{ $add: [2, { $divide: [{ $subtract: [now, '$approvedAt'] }, DAY_MS] }] }, 1.2] },
        ] } } },
        { $sort: { score: -1, _id: -1 } }, { $skip: skip }, { $limit: PAGE + 1 },
    ]);
    return { posts: await presentPosts(rows.slice(0, PAGE), viewerId), nextCursor: rows.length > PAGE ? String(skip + PAGE) : null };
}

const livePost = async (id) => {
    const post = await CreatorPost.findOne({ _id: toId(id, 'post'), status: 'APPROVED' }).lean();
    if (!post || await Creator.exists({ _id: post.creatorId, status: 'suspended' })) throw new NotFoundError('This post is no longer available');
    return post;
};

export async function getPost(id, viewerId = null) {
    await requireEnabled();
    return (await presentPosts([await livePost(id)], viewerId))[0];
}

const COUNTER = { like: 'likes', save: 'saves', view: 'views', report: 'reports' };

/** Likes, saves, views and reports: one each per customer; the count follows. */
export async function react(userId, postId, type, on = true, note = '') {
    await requireEnabled();
    const post = await livePost(postId);
    // A creator watching their own post is not a view.
    if (type === 'view' && await Creator.exists({ _id: post.creatorId, userId })) return { count: post.views, on: true };
    const key = { postId: post._id, userId, type };
    let changed;
    if (on) {
        const r = await CreatorReaction.updateOne(key, { $setOnInsert: { note: text(note, 300, 'Reason') } }, { upsert: true })
            .catch((err) => { if (err?.code === 11000) return { upsertedCount: 0 }; throw err; });
        changed = r.upsertedCount;
    } else {
        changed = -(await CreatorReaction.deleteOne(key)).deletedCount;
    }
    const field = COUNTER[type];
    const now = changed
        ? await CreatorPost.findByIdAndUpdate(post._id, { $inc: { [field]: changed } }, { new: true, timestamps: false }).select(field).lean()
        : post;
    return { count: now[field], on };
}

export async function countShare(postId) {
    await requireEnabled();
    const post = await livePost(postId);
    await CreatorPost.updateOne({ _id: post._id }, { $inc: { shares: 1 } }, { timestamps: false });
    return { shares: post.shares + 1 };
}

// ---- comments --------------------------------------------------------------

/** "Priya Sharma" -> "Priya S.": a comment does not publish a full name. */
const shortName = (name) => {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'Customer';
    return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
};

async function presentComments(rows, viewerId, ownerId) {
    const ids = rows.map((r) => r.userId);
    const [users, creators] = await Promise.all([
        User.find({ _id: { $in: ids } }).select('name profileImage').lean(),
        Creator.find({ userId: { $in: ids }, status: 'active' }).select('userId handle name avatar').lean(),
    ]);
    const user = new Map(users.map((u) => [String(u._id), u]));
    const creator = new Map(creators.map((c) => [String(c.userId), c]));
    return rows.map((r) => {
        const who = String(r.userId);
        const c = creator.get(who);
        return {
            id: String(r._id), text: r.text, createdAt: r.createdAt,
            name: c?.name || shortName(user.get(who)?.name), avatar: c?.avatar || user.get(who)?.profileImage || '', handle: c?.handle || '',
            canDelete: Boolean(viewerId) && [who, String(ownerId)].includes(String(viewerId)),
            isMine: who === String(viewerId),
        };
    });
}

const refreshComments = async (postId) => {
    const comments = await CreatorComment.countDocuments({ postId, removed: false });
    await CreatorPost.updateOne({ _id: postId }, { $set: { comments } }, { timestamps: false });
    return comments;
};
const ownerOf = async (post) => (await Creator.findById(post.creatorId).select('userId').lean())?.userId;

export async function listComments(postId, { cursor } = {}, viewerId = null) {
    await requireEnabled();
    const post = await livePost(postId);
    const q = { postId: post._id, removed: false, ...(isId(cursor) ? { _id: { $lt: toId(cursor) } } : {}) };
    // Someone who reported a comment does not see it again.
    if (viewerId) q.reportedBy = { $ne: toId(viewerId) };
    const rows = await CreatorComment.find(q).sort({ _id: -1 }).limit(PAGE + 1).lean();
    const page = rows.slice(0, PAGE);
    return {
        comments: await presentComments(page, viewerId, await ownerOf(post)),
        total: post.comments || 0, nextCursor: rows.length > PAGE ? String(page[page.length - 1]._id) : null,
    };
}

export async function addComment(userId, postId, body = {}) {
    await requireEnabled();
    const post = await livePost(postId);
    const words = text(body.text, 300, 'Comment');
    if (!words) throw new ValidationError('Write a comment first');
    if (await CreatorComment.countDocuments({ userId, createdAt: { $gte: new Date(Date.now() - 60 * 1000) } }) >= 5) {
        throw new ValidationError('You are commenting too fast. Wait a minute.');
    }
    if (await CreatorFollow.exists({ creatorId: post.creatorId, userId, type: 'block' })) throw new ForbiddenError('You have blocked this creator');
    const row = await CreatorComment.create({ postId: post._id, userId, text: words });
    const total = await refreshComments(post._id);
    return { comment: (await presentComments([row.toObject()], userId, null))[0], total };
}

/** Its writer, or the creator whose post it is under. */
export async function deleteComment(userId, commentId) {
    const row = await CreatorComment.findOne({ _id: toId(commentId, 'comment'), removed: false }).lean();
    if (!row) throw new NotFoundError('Comment not found');
    const post = await CreatorPost.findById(row.postId).lean();
    if (![String(row.userId), String(post && await ownerOf(post))].includes(String(userId))) throw new ForbiddenError('You cannot delete this comment');
    await CreatorComment.updateOne({ _id: row._id }, { $set: { removed: true } });
    return { total: await refreshComments(row.postId) };
}

export async function reportComment(userId, commentId) {
    const r = await CreatorComment.updateOne({ _id: toId(commentId, 'comment'), removed: false }, { $addToSet: { reportedBy: userId } });
    if (!r.matchedCount) throw new NotFoundError('Comment not found');
    return { reported: true };
}

// ---- posting ---------------------------------------------------------------

/** What this customer received and kept, newest first; offered first when tagging. */
export async function taggableProducts(userId, onlyIds = null) {
    const orders = await Order.find({
        userId, orderStatus: 'delivered', ...(onlyIds ? { 'items.itemId': { $in: onlyIds } } : {}),
    }).sort({ createdAt: -1 }).limit(onlyIds ? 0 : 100).select('items trial createdAt pricing').lean();
    const returns = await ReturnRequest.find({ orderId: { $in: orders.map((o) => o._id) }, status: { $ne: 'rejected' } }).lean();
    const out = new Map();
    for (const order of orders) {
        const own = returns.filter((r) => String(r.orderId) === String(order._id));
        for (const line of keptLines(order, own)) {
            if (line.quantity <= 0 || !isId(line.productId) || out.has(line.productId)) continue;
            out.set(line.productId, {
                productId: line.productId, orderId: String(order._id), variantName: line.variantName,
                name: line.name, image: line.image, orderedAt: order.createdAt,
            });
        }
    }
    // A product the store has since deleted or taken down cannot be tagged
    // (createPost refuses it), so it is not offered either.
    const live = new Set((await Product.find({ _id: { $in: [...out.keys()].map((id) => toId(id, 'product')) }, approvalStatus: 'approved' })
        .select('_id').lean()).map((p) => String(p._id)));
    return [...out.values()].filter((p) => live.has(p.productId));
}

export async function createPost(userId, body = {}) {
    const settings = await requireEnabled();
    const creator = await myCreator(userId);
    const type = body.type;
    if (!['photo', 'video'].includes(type)) throw new ValidationError('Choose a photo or a video');
    const categories = await parseCategories(body.categories);
    const mediaUrl = ownUpload(body.mediaUrl, type === 'video' ? VIDEO : IMAGE, type);
    const width = Math.round(Number(body.width)) || 0;
    const height = Math.round(Number(body.height)) || 0;
    if (width <= 0 || height <= 0 || height <= width) throw new ValidationError('Use an upright (portrait) photo or video');
    const durationSec = Math.round(Number(body.durationSec)) || 0;
    if (type === 'video' && durationSec < settings.minVideoSeconds) {
        throw new ValidationError(`The video must be at least ${settings.minVideoSeconds} seconds long`);
    }
    if (body.checklistAccepted !== true) throw new ValidationError('Confirm the guidelines checklist');

    const wanted = [...new Set((Array.isArray(body.productIds) ? body.productIds : []).map(String))];
    if (!wanted.length || wanted.length > 5) throw new ValidationError('Tag 1 to 5 products');
    if (await Product.countDocuments({ _id: { $in: wanted.map((id) => toId(id, 'product')) }, approvalStatus: 'approved' }) !== wanted.length) {
        throw new ValidationError('One of these products is no longer available');
    }
    const bought = new Map((await taggableProducts(userId, wanted)).map((p) => [p.productId, p]));
    const caption = text(body.caption, 500, 'Caption');

    if (await CreatorPost.countDocuments({ creatorId: creator._id, status: 'PENDING' }) >= 20) {
        throw new ValidationError('You have 20 posts waiting for review. Post more once they are checked.');
    }
    try {
        const post = await CreatorPost.create({
            creatorId: creator._id, type, mediaUrl, width, height, durationSec, categories,
            coverUrl: type === 'photo' ? mediaUrl : body.coverUrl ? ownUpload(body.coverUrl, IMAGE, 'cover') : '',
            caption, hashtags: hashtagsIn(caption),
            productTags: wanted.map((id) => ({ productId: id, orderId: bought.get(id)?.orderId || null, variantName: bought.get(id)?.variantName || '' })),
        });
        return (await presentPosts([post.toObject()], userId, { own: true }))[0];
    } catch (err) {
        if (err?.code === 11000) throw new ValidationError('This upload is already posted');
        throw err;
    }
}

export async function myPosts(userId, { status, page = 1 } = {}) {
    const creator = await myCreator(userId, { active: false });
    const q = { creatorId: creator._id, status: ['PENDING', 'APPROVED', 'REJECTED'].includes(status) ? status : { $ne: 'DELETED' } };
    const skip = (Math.max(1, parseInt(page, 10) || 1) - 1) * PAGE;
    const [rows, total] = await Promise.all([
        CreatorPost.find(q).sort({ createdAt: -1 }).skip(skip).limit(PAGE).lean(),
        CreatorPost.countDocuments(q),
    ]);
    return { posts: await presentPosts(rows, userId, { own: true }), total };
}

export async function deleteMyPost(userId, postId) {
    const creator = await myCreator(userId, { active: false });
    const post = await CreatorPost.findOneAndUpdate(
        { _id: toId(postId, 'post'), creatorId: creator._id, status: { $ne: 'DELETED' } }, { $set: { status: 'DELETED' } });
    if (!post) throw new NotFoundError('Post not found');
    await refreshCounts(creator._id);
    return { deleted: true };
}

/** Recounts approved posts and sets the tier that follows from them. */
export async function refreshCounts(creatorId) {
    const [photoCount, videoCount] = await Promise.all(['photo', 'video'].map((type) =>
        CreatorPost.countDocuments({ creatorId, status: 'APPROVED', type })));
    const before = await Creator.findByIdAndUpdate(creatorId, { $set: { photoCount, videoCount } }).lean();
    const tier = currentTier({ photoCount, videoCount, demotions: before.demotions });
    if (tier !== before.tier) await Creator.updateOne({ _id: creatorId }, { $set: { tier } });
    return { before: before.tier, tier };
}

// ---- moderation (admin) ----------------------------------------------------

export async function listPostsForAdmin({ status = 'PENDING', reported, featured, page = 1 } = {}) {
    const q = reported === 'true' ? { reports: { $gt: 0 }, status: 'APPROVED' }
        : featured === 'true' ? { featured: true, status: 'APPROVED' }
        : { status: ['PENDING', 'APPROVED', 'REJECTED'].includes(status) ? status : 'PENDING' };
    const skip = (Math.max(1, parseInt(page, 10) || 1) - 1) * PAGE;
    const [rows, total, pending] = await Promise.all([
        // Reviewed oldest first, so nobody waits behind newer posts.
        CreatorPost.find(q).sort(q.reports ? { reports: -1 } : { createdAt: q.status === 'PENDING' ? 1 : -1 }).skip(skip).limit(PAGE).lean(),
        CreatorPost.countDocuments(q),
        CreatorPost.countDocuments({ status: 'PENDING' }),
    ]);
    const posts = await presentPosts(rows, null, { own: true });
    const reports = new Map(rows.map((r) => [String(r._id), r.reports]));
    const notes = await CreatorReaction.find({ postId: { $in: rows.map((r) => r._id) }, type: 'report', note: { $ne: '' } }).select('postId note').limit(200).lean();
    return {
        posts: posts.map((p) => ({ ...p, reports: reports.get(p.id) || 0, reportNotes: notes.filter((n) => String(n.postId) === p.id).map((n) => n.note) })),
        total, pending, pageSize: PAGE,
    };
}

export async function moderatePost(adminId, postId, { status, reason } = {}) {
    if (!['APPROVED', 'REJECTED'].includes(status)) throw new ValidationError('Approve or reject the post');
    const rejectionReason = status === 'REJECTED' ? text(reason, 300, 'Reason') : '';
    if (status === 'REJECTED' && !rejectionReason) throw new ValidationError('Tell the creator why it was rejected');
    const _id = toId(postId, 'post');
    const now = new Date();
    const old = await CreatorPost.findOneAndUpdate(
        { _id, status: { $nin: [status, 'DELETED'] } },
        { $set: { status, rejectionReason, ...(status === 'REJECTED' ? { featured: false } : {}), reviewedAt: now, reviewedBy: String(adminId) } }).lean();
    if (!old) {
        const post = await CreatorPost.findById(_id).select('status').lean();
        if (!post) throw new NotFoundError('Post not found');
        if (post.status === 'DELETED') throw new ValidationError('The creator deleted this post');
        return { status: post.status };
    }
    if (status === 'APPROVED' && !old.approvedAt) await CreatorPost.updateOne({ _id }, { $set: { approvedAt: now } });

    const creator = await Creator.findById(old.creatorId).lean();
    const tier = await refreshCounts(old.creatorId);
    if (status === 'REJECTED') {
        notifyCreator(creator.userId, 'Your post was not approved', rejectionReason);
        return { status };
    }
    const coins = await payApprovalBonus(old, creator);
    notifyCreator(creator.userId, 'Your post is live', coins ? `It earned you ${coins} coins.` : 'Shoppers can see it now.');
    if (tier.tier !== tier.before) notifyCreator(creator.userId, 'New creator level', `You are now a ${tier.tier}.`);
    return { status, bonusCoins: coins };
}

/** Coins for a first approval, for the creator's first posts only. Safe to repeat: the coin ledger takes each post once. */
async function payApprovalBonus(post, creator) {
    const settings = await getSettings();
    let coins = post.bonusCoins;
    if (coins === null || coins === undefined) {
        const claimed = await Creator.updateOne({ _id: creator._id, bonusPosts: { $lt: settings.bonusPostLimit } }, { $inc: { bonusPosts: 1 } });
        coins = claimed.modifiedCount ? (post.type === 'video' ? settings.videoBonusCoins : settings.photoBonusCoins) : 0;
        await CreatorPost.updateOne({ _id: post._id }, { $set: { bonusCoins: coins } });
    }
    if (!coins) return 0;
    try {
        await creditCreatorCoins(creator.userId, coins, `post:${post._id}`, 'Your post was approved', settings);
    } catch (err) {
        logger.error(`[CRITICAL] approval coins (${coins}) failed for creator post ${post._id}: ${err.message}`);
        return 0;
    }
    return coins;
}

export const creditCreatorCoins = (userId, amount, refId, note, settings) => creditCoins({
    userId, amount, source: 'creator', refId, note, spendablePercent: 100,
    expiresAt: new Date(Date.now() + settings.coinExpiryDays * DAY_MS),
});

export async function listCreatorsForAdmin({ search = '', page = 1 } = {}) {
    const safe = String(search).trim().toLowerCase().replace(/[^a-z0-9._]/g, '').replace(/\./g, '\\.');
    const q = safe ? { handle: { $regex: `^${safe}` } } : {};
    const skip = (Math.max(1, parseInt(page, 10) || 1) - 1) * PAGE;
    const [rows, total] = await Promise.all([Creator.find(q).sort({ createdAt: -1 }).skip(skip).limit(PAGE).lean(), Creator.countDocuments(q)]);
    return { creators: rows.map((c) => publicCreator(c, { joinedAt: c.createdAt })), total, pageSize: PAGE };
}

/** body: { featured } and/or { categories } */
export async function curatePost(postId, body = {}) {
    const set = {};
    if (body.featured !== undefined) set.featured = body.featured === true;
    if (body.categories !== undefined) set.categories = await parseCategories(body.categories);
    const post = await CreatorPost.findOneAndUpdate({ _id: toId(postId, 'post'), status: 'APPROVED' }, { $set: set }, { new: true }).lean();
    if (!post) throw new NotFoundError('Only a live post can be changed');
    return { featured: post.featured, categories: post.categories };
}

export async function reportedComments() {
    const rows = await CreatorComment.find({ removed: false, 'reportedBy.0': { $exists: true } }).sort({ _id: -1 }).limit(100).lean();
    const list = await presentComments(rows, null, null);
    return list.map((c, i) => ({ ...c, postId: String(rows[i].postId), reports: rows[i].reportedBy.length }));
}

/** remove: true takes it down; false keeps it and clears the reports. */
export async function moderateComment(commentId, { remove } = {}) {
    const row = await CreatorComment.findByIdAndUpdate(toId(commentId, 'comment'), { $set: remove === true ? { removed: true } : { reportedBy: [] } }).lean();
    if (!row) throw new NotFoundError('Comment not found');
    if (remove === true) await refreshComments(row.postId);
    return { removed: remove === true };
}

/** How GlamStream is doing: totals, posts of the last `days` by reach, and each category's share. */
export async function engagementReport({ days } = {}) {
    const span = Math.min(365, Math.max(1, parseInt(days, 10) || 30));
    const match = { status: 'APPROVED', approvedAt: { $gte: new Date(Date.now() - span * DAY_MS) } };
    const sums = Object.fromEntries(['views', 'likes', 'comments', 'saves', 'shares', 'clicks'].map((f) => [f, { $sum: `$${f}` }]));
    const [totals, categories, top, creators, pending] = await Promise.all([
        CreatorPost.aggregate([{ $match: match }, { $group: { _id: null, posts: { $sum: 1 }, ...sums } }]),
        CreatorPost.aggregate([{ $match: match }, { $unwind: '$categories' }, { $group: { _id: '$categories', posts: { $sum: 1 }, ...sums } }, { $sort: { views: -1 } }]),
        CreatorPost.find(match).sort({ views: -1 }).limit(10).lean(),
        Creator.countDocuments({ status: 'active' }),
        CreatorPost.countDocuments({ status: 'PENDING' }),
    ]);
    const { _id, ...sum } = totals[0] || { posts: 0, views: 0, likes: 0, comments: 0, saves: 0, shares: 0, clicks: 0 };
    return { days: span, totals: { ...sum, creators, pending }, categories: categories.map(({ _id: slug, ...c }) => ({ slug, ...c })), top: await presentPosts(top, null, { own: true }) };
}

/** body: { status } and/or { isCelebrity } */
export async function updateCreator(id, { status, isCelebrity } = {}) {
    const set = {};
    if (status !== undefined) {
        if (!['active', 'suspended'].includes(status)) throw new ValidationError('Unknown status');
        set.status = status;
    }
    if (isCelebrity !== undefined) set.isCelebrity = isCelebrity === true;
    const doc = await Creator.findByIdAndUpdate(toId(id, 'creator'), { $set: set }, { new: true }).lean();
    if (!doc) throw new NotFoundError('Creator not found');
    return publicCreator(doc);
}

/** The customer deleted their account: posts and personal details go, the money records stay. */
export async function forgetCreator(userId) {
    const creator = await Creator.findOne({ userId }).lean();
    if (!creator) return forgetFan(userId);
    const open = await CreatorWithdrawal.exists({ creatorId: creator._id, status: 'REQUESTED' });
    await CreatorPost.updateMany({ creatorId: creator._id }, { $set: { status: 'DELETED', caption: '' } });
    await Creator.updateOne({ _id: creator._id }, {
        $set: { status: 'suspended', handle: `deleted${creator._id}`, name: '', avatar: '', bio: '', collections: [], photoCount: 0, videoCount: 0 },
        // Bank details are still needed while a payout is on its way.
        ...(open ? {} : { $unset: { kyc: 1 } }),
    });
    await forgetFan(userId);
}

/** What a customer left on others' posts and profiles. */
async function forgetFan(userId) {
    const commented = await CreatorComment.distinct('postId', { userId, removed: false });
    const followed = await CreatorFollow.distinct('creatorId', { userId, type: 'follow' });
    await Promise.all([CreatorReaction.deleteMany({ userId }), CreatorFollow.deleteMany({ userId }), CreatorComment.deleteMany({ userId })]);
    await Promise.all(commented.map(refreshComments));
    if (followed.length) await Creator.updateMany({ _id: { $in: followed } }, { $inc: { followerCount: -1 } });
}
