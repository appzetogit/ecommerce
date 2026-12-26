/**
 * Shopper creators: only delivered, kept products can be tagged; posts are
 * hidden until approved; coins are paid once; a sale goes to the last creator
 * tapped and becomes cash only when the goods are kept past the return window.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { currentTier, earnedTier, reviewDemotions, nextTierProgress } from '../src/modules/commerce/creators/services/creatorTiers.js';
import { keptLines } from '../src/modules/commerce/creators/services/creatorSales.js';

const { startApp, stopApp, tokenFor, call, ok } = await import('./helpers/app.js');

const DAY = 24 * 60 * 60 * 1000;
let db, M, C, earn, admin, seller, saree, kurta;
let seq = 0;

const customer = async (name = 'Asha Rao') => {
    const u = await M.User.create({ name, phone: `94444${String(++seq).padStart(5, '0')}`, isActive: true });
    return { id: u._id, as: tokenFor('USER', u._id) };
};
const order = (userId, items, extra = {}) => {
    const lines = items.map(([p, price, quantity = 1]) => ({ itemId: String(p._id), name: p.name, price, quantity, variantId: '' }));
    const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
    return M.Order.create({
        userId, sellerId: seller._id, fulfilmentMode: 'standard', orderStatus: 'delivered', items: lines,
        deliveryAddress: { street: '1 Road', location: { type: 'Point', coordinates: [75.86, 22.72] }, city: 'Indore', state: 'MP' }, pricing: { subtotal, total: subtotal },
        payment: { method: 'cash', status: 'cod_pending' }, deliveryState: { deliveredAt: new Date() }, ...extra,
    });
};
const media = (ext = 'jpg') => `/uploads/creators/${++seq}.${ext}`;
const photo = (extra = {}) => ({
    type: 'photo', mediaUrl: media(), width: 1080, height: 1920, categories: ['women'], productIds: [String(saree._id)], checklistAccepted: true, ...extra,
});
const join = async (handle) => {
    const c = await customer(handle);
    ok(await call('POST', '/creators/me', { as: c.as, body: { handle, acceptedGuidelines: true, niches: ['Ethnic wear'] } }), 'join', 201);
    c.handle = handle;
    c.creator = await C.Creator.findOne({ handle }).lean();
    return c;
};
/** A creator with `n` approved photos of the saree. */
const seasoned = async (handle, n = 3) => {
    const c = await join(handle);
    await order(c.id, [[saree, 1000]]);
    for (let i = 0; i < n; i += 1) {
        const post = ok(await call('POST', '/creators/me/posts', { as: c.as, body: photo() }), 'post', 201);
        ok(await call('PATCH', `/admin/creators/posts/${post.id}`, { as: admin, body: { status: 'APPROVED' } }), 'approve');
        c.post = post.id;
    }
    return c;
};
const adminWith = async (permissions, adminType = 'sub_admin') => {
    const _id = new mongoose.Types.ObjectId();
    await db.collection('admins').insertOne({ _id, email: `${_id}@example.com`, password: 'x', role: 'ADMIN', adminType, permissions, isActive: true, isDeleted: false });
    return tokenFor('ADMIN', _id, { adminType });
};
const coinsOf = async (userId) => (await mongoose.model('CoinLot').find({ userId, source: 'creator' }).lean()).reduce((s, l) => s + l.amount, 0);

before(async () => {
    db = await startApp();
    const { Seller } = await import('../src/modules/commerce/seller/models/seller.model.js');
    const { Product } = await import('../src/modules/commerce/admin/models/product.model.js');
    const { User } = await import('../src/core/users/user.model.js');
    const { Order } = await import('../src/modules/commerce/orders/models/order.model.js');
    const { ReturnRequest } = await import('../src/modules/commerce/orders/models/returnRequest.model.js');
    C = await import('../src/modules/commerce/creators/models/creator.model.js');
    earn = await import('../src/modules/commerce/creators/services/creatorEarnings.service.js');
    M = { User, Order, Product, ReturnRequest };
    await Promise.all(Object.values(C).filter((m) => m?.init).map((m) => m.init()));
    seller = await Seller.create({
        channels: { quick: { status: 'approved' }, shop: { status: 'approved' } }, sellerName: 'Glam Store', ownerName: 'O', ownerPhone: '9444000001', phone: '9444000001',
        status: 'approved', location: { type: 'Point', coordinates: [77, 23], latitude: 23, longitude: 77 },
    });
    saree = await Product.create({ sellerId: seller._id, name: 'Silk saree', price: 1000, approvalStatus: 'approved' });
    kurta = await Product.create({ sellerId: seller._id, name: 'Kurta', price: 500, approvalStatus: 'approved' });
    admin = await adminWith({}, 'super_admin');
});
after(stopApp);

test('tier rules', () => {
    assert.equal(earnedTier(2, 0), 'curator');
    assert.equal(earnedTier(3, 0), 'stylist');
    assert.equal(earnedTier(20, 1), 'stylist');
    assert.equal(earnedTier(6, 2), 'maestro');
    assert.equal(earnedTier(15, 15), 'trendsetter');
    assert.equal(currentTier({ photoCount: 6, videoCount: 2, demotions: 1 }), 'stylist');
    assert.equal(reviewDemotions({ photoCount: 6, videoCount: 2, demotions: 0 }, 2), 1);
    assert.equal(reviewDemotions({ photoCount: 6, videoCount: 2, demotions: 0 }, 3), 0);
    // Dropped to stylist: one post keeps stylist, three win maestro back.
    assert.equal(reviewDemotions({ photoCount: 6, videoCount: 2, demotions: 1 }, 1), 1);
    assert.equal(reviewDemotions({ photoCount: 6, videoCount: 2, demotions: 1 }, 3), 0);
    assert.equal(reviewDemotions({ photoCount: 1, videoCount: 0, demotions: 0 }, 0), 0);
    assert.deepEqual(nextTierProgress({ photoCount: 9, videoCount: 0 }), { tier: 'maestro', done: 6, total: 8, photosLeft: 0, videosLeft: 2, postsLeft: 0 });
    assert.equal(nextTierProgress({ photoCount: 15, videoCount: 15 }), null);
});

test('commission base leaves out coupon, coins, tax, fees and returned goods', () => {
    const o = {
        items: [{ itemId: 'a', price: 1000, quantity: 2 }, { itemId: 'b', price: 1000, quantity: 1 }],
        pricing: { subtotal: 3000, discount: 300, tax: 150, deliveryFee: 50, total: 2175 }, coinsDiscount: 725,
    };
    const [a, b] = keptLines(o, [{ status: 'refunded', items: [{ itemId: 'a', quantity: 1 }] }, { status: 'rejected', items: [{ itemId: 'b', quantity: 1 }] }]);
    assert.equal(a.quantity, 1);
    assert.equal(a.base, 675); // 1000 x 90% x 75%
    assert.equal(b.base, 675);
    assert.equal(keptLines({ items: o.items, pricing: { subtotal: 3000, total: 3000 }, trial: { returnedItems: [{ itemId: 'b', quantity: 1 }] } })[1].base, 0);
});

test('nothing works until the admin opens it', async () => {
    const c = await customer();
    assert.equal(ok(await call('GET', '/creators/config'), 'config').isEnabled, false);
    assert.equal((await call('GET', '/creators/feed')).status, 403);
    assert.equal((await call('POST', '/creators/me', { as: c.as, body: { handle: 'early', acceptedGuidelines: true } })).status, 403);
    ok(await call('PATCH', '/admin/creators/payouts/settings', { as: admin, body: { isEnabled: true } }), 'open');
    assert.equal((await call('PATCH', '/admin/creators/payouts/settings', { as: admin, body: { stylistPercent: 90 } })).status, 400);
    assert.equal((await call('PATCH', '/admin/creators/payouts/settings', { as: admin, body: { clickCoins: null } })).status, 400);
    ok(await call('GET', '/creators/feed'), 'visitor feed');
    assert.equal((await call('POST', '/creators/me', { body: {} })).status, 401);
});

test('joining checks the handle', async () => {
    const a = await join('riya.styles');
    const b = await customer();
    for (const handle of ['ab', 'has space', '.dot', 'admin', 'Riya.Styles']) {
        assert.equal((await call('POST', '/creators/me', { as: b.as, body: { handle, acceptedGuidelines: true } })).status, 400, handle);
    }
    assert.equal((await call('POST', '/creators/me', { as: b.as, body: { handle: 'fine' } })).status, 400);
    assert.equal((await call('POST', '/creators/me', { as: a.as, body: { handle: 'second', acceptedGuidelines: true } })).status, 400);
    assert.equal(ok(await call('GET', '/creators/profile/riya.styles'), 'storefront').handle, 'riya.styles');
});

test('a post needs a live product, an upright file and the checklist', async () => {
    const c = await join('poster');
    const post = (extra) => call('POST', '/creators/me/posts', { as: c.as, body: photo(extra) });
    const o = await order(c.id, [[saree, 1000]], { orderStatus: 'confirmed' });
    assert.equal(ok(await call('GET', '/creators/me/purchases', { as: c.as }), 'purchases').length, 0, 'not delivered');
    await M.Order.updateOne({ _id: o._id }, { orderStatus: 'delivered' });
    assert.equal(ok(await call('GET', '/creators/me/purchases', { as: c.as }), 'purchases').length, 1);
    assert.equal((await post({ width: 1920, height: 1080 })).status, 400, 'landscape');
    assert.equal((await post({ checklistAccepted: false })).status, 400);
    assert.equal((await post({ mediaUrl: 'https://evil.example/x.jpg' })).status, 400);
    assert.equal((await post({ mediaUrl: '/uploads/creators/../kyc/x.jpg' })).status, 400);
    assert.equal((await post({ type: 'video', mediaUrl: media('mp4'), durationSec: 4 })).status, 400, 'too short');
    assert.equal((await post({ productIds: [String(seller._id)] })).status, 400, 'no such product');
    assert.equal((await post({ categories: ['trending'] })).status, 400, 'not a category');
    ok(await post({ productIds: [String(kurta._id)] }), 'from the catalogue, not bought', 201);

    const mediaUrl = media();
    const made = ok(await post({ mediaUrl }), 'post', 201);
    assert.equal(made.status, 'PENDING');
    assert.equal((await post({ mediaUrl })).status, 400, 'same upload twice');
    assert.equal((await call('GET', `/creators/posts/${made.id}`)).status, 404, 'hidden while pending');

    assert.equal((await call('PATCH', `/admin/creators/posts/${made.id}`, { as: admin, body: { status: 'REJECTED' } })).status, 400, 'needs a reason');
    ok(await call('PATCH', `/admin/creators/posts/${made.id}`, { as: admin, body: { status: 'REJECTED', reason: 'Too dark' } }), 'reject');
    assert.ok(ok(await call('GET', '/creators/me/posts', { as: c.as }), 'mine').posts.some((p) => p.rejectionReason === 'Too dark'));

    await M.ReturnRequest.create({ orderId: o._id, userId: c.id, sellerId: seller._id, reason: 'x', status: 'refunded', items: [{ itemId: String(saree._id), quantity: 1 }] });
    assert.equal(ok(await call('GET', '/creators/me/purchases', { as: c.as }), 'purchases').length, 0, 'returned');
});

test('approval pays coins once, twice as much for video, and only for the first posts', async () => {
    const c = await join('coins.girl');
    await order(c.id, [[saree, 1000]]);
    ok(await call('PATCH', '/admin/creators/payouts/settings', { as: admin, body: { bonusPostLimit: 2 } }), 'limit');
    const approve = async (body) => {
        const p = ok(await call('POST', '/creators/me/posts', { as: c.as, body }), 'post', 201);
        ok(await call('PATCH', `/admin/creators/posts/${p.id}`, { as: admin, body: { status: 'APPROVED' } }), 'approve');
        return p.id;
    };
    const first = await approve(photo());
    assert.equal(await coinsOf(c.id), 50);
    ok(await call('PATCH', `/admin/creators/posts/${first}`, { as: admin, body: { status: 'APPROVED' } }), 'again');
    ok(await call('PATCH', `/admin/creators/posts/${first}`, { as: admin, body: { status: 'REJECTED', reason: 'x' } }), 'down');
    ok(await call('PATCH', `/admin/creators/posts/${first}`, { as: admin, body: { status: 'APPROVED' } }), 'up');
    assert.equal(await coinsOf(c.id), 50);
    await approve(photo({ type: 'video', mediaUrl: media('mp4'), durationSec: 15 }));
    assert.equal(await coinsOf(c.id), 150);
    await approve(photo());
    assert.equal(await coinsOf(c.id), 150);
    const d = ok(await call('GET', '/creators/me/dashboard', { as: c.as }), 'dashboard');
    assert.equal(d.tier.current, 'stylist');
    assert.equal(d.coins.available, 150);
    ok(await call('PATCH', '/admin/creators/payouts/settings', { as: admin, body: { bonusPostLimit: 15 } }), 'limit back');
});

test('likes, saves, views, follows and blocks count once per customer', async () => {
    const c = await seasoned('social', 1);
    const v = await customer();
    const url = `/creators/posts/${c.post}`;
    for (let i = 0; i < 2; i += 1) {
        assert.equal(ok(await call('PUT', `${url}/like`, { as: v.as }), 'like').count, 1);
        assert.equal(ok(await call('PUT', `${url}/view`, { as: v.as }), 'view').count, 1);
        ok(await call('PUT', `${url}/save`, { as: v.as }), 'save');
    }
    ok(await call('PUT', `${url}/view`, { as: c.as }), 'own view');
    const post = ok(await call('GET', url, { as: v.as }), 'post');
    assert.deepEqual([post.liked, post.saved, post.likes, post.views], [true, true, 1, 1]);
    assert.equal(ok(await call('GET', '/creators/feed?filter=saved', { as: v.as }), 'saved').posts.length, 1);
    assert.equal(ok(await call('DELETE', `${url}/like`, { as: v.as }), 'unlike').count, 0);
    assert.equal(ok(await call('PUT', '/creators/profile/social/follow', { as: v.as }), 'follow').followers, 1);
    assert.equal(ok(await call('GET', '/creators/feed?filter=following', { as: v.as }), 'following').posts.length, 1);
    ok(await call('PUT', '/creators/profile/social/block', { as: v.as }), 'block');
    assert.equal(ok(await call('GET', '/creators/feed?handle=social', { as: v.as }), 'blocked').posts.length, 0);
    assert.ok(!ok(await call('GET', '/creators/feed', { as: v.as }), 'feed').posts.some((p) => p.creator.handle === 'social'));
    assert.equal(ok(await call('PUT', '/creators/profile/social/block', { as: v.as }), 'block').followers, 0);
});

test('the feed pages without gaps or repeats', async () => {
    const c = await join('pager');
    const at = new Date(Date.now() - DAY);
    await C.CreatorPost.insertMany(Array.from({ length: 45 }, (_, i) => ({
        creatorId: c.creator._id, type: 'photo', mediaUrl: media(), categories: ['beauty'], status: 'APPROVED',
        approvedAt: new Date(at.getTime() + Math.floor(i / 3)), productTags: [{ productId: saree._id, orderId: saree._id }],
    })));
    const seen = [];
    let cursor = '';
    do {
        const page = ok(await call('GET', `/creators/feed?filter=beauty&cursor=${cursor}`), 'page');
        seen.push(...page.posts.map((p) => p.id));
        cursor = page.nextCursor;
    } while (cursor);
    assert.equal(seen.length, 45);
    assert.equal(new Set(seen).size, 45);
});

test('an expired sign-in is told so, not shown the visitors\' feed', async () => {
    assert.equal((await call('GET', '/creators/feed', { as: 'expired' })).status, 401);
    assert.equal((await call('GET', '/creators/feed')).status, 200);
});

test('comments: posted, counted, reported, removed', async () => {
    const c = await seasoned('chatty', 1);
    const [v, w] = [await customer('Meena Iyer'), await customer()];
    const url = `/creators/posts/${c.post}/comments`;
    assert.equal((await call('POST', url, { as: v.as, body: { text: '  ' } })).status, 400);
    assert.equal((await call('POST', url, { body: { text: 'hi' } })).status, 401);
    const made = ok(await call('POST', url, { as: v.as, body: { text: 'Lovely saree' } }), 'comment', 201);
    assert.deepEqual([made.comment.name, made.total], ['Meena I.', 1]);
    assert.equal(ok(await call('GET', url), 'list').comments[0].canDelete, false);
    assert.equal(ok(await call('GET', url, { as: c.as }), 'list').comments[0].canDelete, true, 'their post');
    assert.equal((await call('DELETE', `/creators/comments/${made.comment.id}`, { as: w.as })).status, 403);
    ok(await call('POST', `/creators/comments/${made.comment.id}/report`, { as: w.as }), 'report');
    assert.equal(ok(await call('GET', url, { as: w.as }), 'hidden for them').comments.length, 0);
    assert.equal(ok(await call('GET', '/admin/creators/comments', { as: admin }), 'reported')[0].reports, 1);
    ok(await call('PATCH', `/admin/creators/comments/${made.comment.id}`, { as: admin, body: { remove: true } }), 'remove');
    assert.equal(ok(await call('GET', `/creators/posts/${c.post}`), 'post').comments, 0);
    for (let i = 0; i < 4; i += 1) ok(await call('POST', url, { as: v.as, body: { text: `n${i}` } }), 'more', 201);
    assert.equal((await call('POST', url, { as: v.as, body: { text: 'too fast' } })).status, 400);
});

test('featured first, then hashtags, celebrities, trending and categories', async () => {
    const c = await join('curated');
    const make = async (caption) => {
        const p = ok(await call('POST', '/creators/me/posts', { as: c.as, body: photo({ caption }) }), 'post', 201);
        ok(await call('PATCH', `/admin/creators/posts/${p.id}`, { as: admin, body: { status: 'APPROVED' } }), 'approve');
        return p.id;
    };
    const old = await make('Festive #DiwaliLook!');
    const hot = await make('second');
    const feed = async (q) => ok(await call('GET', `/creators/feed?${q}`), q).posts.map((p) => p.id);
    assert.deepEqual(await feed('tag=diwalilook'), [old]);
    assert.notEqual((await feed(''))[0], old);
    ok(await call('PATCH', `/admin/creators/posts/${old}/curate`, { as: admin, body: { featured: true } }), 'feature');
    const all = [];
    let cursor = '';
    do {
        const page = ok(await call('GET', `/creators/feed?cursor=${cursor}`), 'page');
        all.push(...page.posts.map((p) => p.id));
        cursor = page.nextCursor;
    } while (cursor);
    assert.equal(all[0], old);
    assert.equal(new Set(all).size, all.length, 'a featured post is not repeated');
    assert.deepEqual(await feed('filter=celebrities'), []);
    ok(await call('PATCH', `/admin/creators/${c.creator._id}`, { as: admin, body: { isCelebrity: true } }), 'celebrity');
    assert.equal((await feed('filter=celebrities')).length, 2);
    await C.CreatorPost.updateOne({ _id: hot }, { views: 9000, likes: 500 });
    assert.equal((await feed('filter=trending'))[0], hot);

    const cat = ok(await call('POST', '/admin/creators/categories', { as: admin, body: { name: 'Street Style' } }), 'category', 201);
    assert.equal(cat.slug, 'street-style');
    assert.equal((await call('POST', '/admin/creators/categories', { as: admin, body: { name: 'Trending' } })).status, 400);
    ok(await call('PATCH', `/admin/creators/posts/${hot}/curate`, { as: admin, body: { categories: ['street-style'] } }), 'move');
    assert.deepEqual(await feed('filter=street-style'), [hot]);
    assert.equal((await call('DELETE', `/admin/creators/categories/${cat._id}`, { as: admin })).status, 400, 'in use');
    ok(await call('PATCH', `/admin/creators/categories/${cat._id}`, { as: admin, body: { isActive: false } }), 'off');
    assert.ok(!ok(await call('GET', '/creators/config'), 'config').categories.some((x) => x.slug === 'street-style'));
    const report = ok(await call('GET', '/admin/creators/engagement', { as: admin }), 'engagement');
    assert.equal(report.top[0].id, hot);
    assert.ok(report.totals.views >= 9000);
});

test('a sale is held, then payable, then withdrawn', async () => {
    const early = await seasoned('early.bird', 1);
    const c = await seasoned('affiliate');
    const buyer = await customer('Buyer');
    const click = (who, body) => call('POST', '/creators/clicks', { as: who.as, body });
    const productId = String(saree._id);

    assert.equal(ok(await click(c, { handle: 'affiliate', productId }), 'own').tracked, false);
    assert.equal(ok(await click(buyer, { handle: 'early.bird', productId }), 'locked link').tracked, false);
    assert.equal(ok(await click(buyer, { handle: 'affiliate', productId: String(kurta._id), postId: c.post }), 'not in post').tracked, false);
    ok(await click(buyer, { handle: 'affiliate', productId, postId: c.post }), 'click');
    ok(await click(buyer, { handle: 'affiliate', productId, postId: c.post }), 'again');
    // A later tap from someone who cannot earn yet does not take the sale away.
    ok(await click(buyer, { handle: 'early.bird', productId, postId: early.post }), 'curator tap');
    assert.equal(await C.CreatorClick.countDocuments({ creatorId: c.creator._id }), 1);

    const kept = await order(buyer.id, [[saree, 6000], [kurta, 500]], { orderStatus: 'confirmed', deliveryState: undefined });
    const dropped = await order(buyer.id, [[saree, 1000]], { orderStatus: 'confirmed', deliveryState: undefined });
    const partly = await order(buyer.id, [[saree, 1000, 2]], { deliveryState: { deliveredAt: new Date() } });
    const unpaid = await order(buyer.id, [[saree, 1000]], { orderStatus: 'pending_payment', deliveryState: undefined });
    await earn.runCreatorSweep();
    await earn.runCreatorSweep();
    const rows = () => C.CreatorCommission.find({ creatorId: c.creator._id }).sort({ _id: 1 }).lean();
    assert.equal((await rows()).length, 3, 'the kurta and the unpaid order earn nothing');
    assert.equal(await C.CreatorCommission.countDocuments({ orderId: unpaid._id }), 0);
    const of = async (o) => (await rows()).find((r) => String(r.orderId) === String(o._id));
    assert.deepEqual([(await of(kept)).amount, (await of(kept)).status], [480, 'PENDING']);

    await M.Order.updateOne({ _id: kept._id }, { orderStatus: 'delivered', 'deliveryState.deliveredAt': new Date() });
    await M.Order.updateOne({ _id: dropped._id }, { orderStatus: 'cancelled_by_user' });
    const ret = await M.ReturnRequest.create({
        orderId: partly._id, userId: buyer.id, sellerId: seller._id, reason: 'x', status: 'requested', openKey: String(partly._id), items: [{ itemId: productId, quantity: 1, price: 1000 }],
    });
    await earn.settleCommissions();
    assert.equal((await of(dropped)).status, 'REVERSED');
    assert.equal((await of(kept)).status, 'PENDING');
    assert.ok((await of(kept)).releaseAt > new Date());

    const later = new Date(Date.now() + 8 * DAY);
    await earn.settleCommissions(later);
    assert.equal((await of(kept)).status, 'PAYABLE');
    assert.equal((await of(partly)).status, 'PENDING', 'waits for the open return');
    await M.ReturnRequest.updateOne({ _id: ret._id }, { status: 'refunded', $unset: { openKey: 1 } });
    await earn.settleCommissions(later);
    assert.deepEqual([(await of(partly)).status, (await of(partly)).amount], ['PAYABLE', 80]);

    const withdraw = () => call('POST', '/creators/me/withdrawals', { as: c.as });
    assert.equal((await withdraw()).status, 400, 'no KYC');
    const kyc = { panName: 'Asha Rao', pan: 'abcde1234f', accountNumber: '123456789012', ifsc: 'HDFC0001234' };
    assert.equal((await call('PUT', '/creators/me/kyc', { as: c.as, body: { ...kyc, pan: 'X' } })).status, 400);
    assert.equal(ok(await call('PUT', '/creators/me/kyc', { as: c.as, body: kyc }), 'kyc').pan, '••••••234F');
    assert.equal((await call('PUT', '/creators/me/kyc', { as: early.as, body: kyc })).status, 400, 'one PAN, one creator');
    ok(await call('PATCH', `/admin/creators/payouts/kyc/${c.creator._id}`, { as: admin, body: { status: 'verified' } }), 'verify');

    ok(await call('PATCH', '/admin/creators/payouts/settings', { as: admin, body: { minWithdrawal: 561 } }), 'min');
    assert.equal((await withdraw()).status, 400, 'below the minimum');
    assert.equal(await C.CreatorCommission.countDocuments({ creatorId: c.creator._id, status: 'PAYABLE' }), 2, 'nothing was left half done');
    ok(await call('PATCH', '/admin/creators/payouts/settings', { as: admin, body: { minWithdrawal: 500 } }), 'min');
    const both = await Promise.all([withdraw(), withdraw()]);
    assert.deepEqual(both.map((r) => r.status).sort(), [201, 400]);
    const w = both.find((r) => r.status === 201).body.data;
    assert.equal(w.amount, 560);
    assert.equal((await call('PUT', '/creators/me/kyc', { as: c.as, body: kyc })).status, 400, 'bank details are locked');

    const resolve = (id, body) => call('PATCH', `/admin/creators/payouts/withdrawals/${id}`, { as: admin, body });
    ok(await resolve(w.id, { status: 'REJECTED', note: 'Name mismatch' }), 'reject');
    const w2 = ok(await withdraw(), 'again', 201);
    assert.equal((await resolve(w2.id, { status: 'PAID' })).status, 400, 'needs a reference');
    ok(await resolve(w2.id, { status: 'PAID', reference: 'UTR1' }), 'paid');
    assert.equal((await resolve(w2.id, { status: 'PAID', reference: 'UTR1' })).status, 400, 'once only');
    const d = ok(await call('GET', '/creators/me/dashboard', { as: c.as }), 'dashboard');
    assert.deepEqual([d.cash.paid, d.cash.available, d.cash.pending, d.stats.orders], [560, 0, 0, 2]);
    const mine = ok(await call('GET', '/creators/me/commissions', { as: c.as }), 'ledger').commissions;
    assert.ok(mine.every((r) => !('buyerId' in r) && !('orderReadableId' in r)));
});

test('new taps become coins the next day, up to the daily limit', async () => {
    const c = await seasoned('tappy', 1);
    const at = new Date(Date.now() - 2 * DAY);
    const uid = () => new mongoose.Types.ObjectId();
    await C.CreatorClick.insertMany(Array.from({ length: 60 }, () => ({ creatorId: c.creator._id, userId: uid(), productId: saree._id, first: true, at })));
    await C.CreatorClick.create({ creatorId: c.creator._id, userId: uid(), productId: saree._id, first: true });
    const before = await coinsOf(c.id);
    await earn.payClickCoins();
    await earn.payClickCoins();
    assert.equal(await coinsOf(c.id) - before, 50);
    assert.equal(await C.CreatorClick.countDocuments({ creatorId: c.creator._id, rewardedOn: null }), 1, 'today waits');
});

test('a quiet quarter costs one tier', async () => {
    const c = await seasoned('sleepy');
    assert.equal((await C.Creator.findById(c.creator._id)).tier, 'stylist');
    const in90 = new Date(Date.now() + 91 * DAY);
    await earn.reviewTiers(in90);
    assert.equal((await C.Creator.findById(c.creator._id)).tier, 'stylist', 'active this quarter');
    await earn.reviewTiers(new Date(Date.now() + 181 * DAY));
    assert.equal((await C.Creator.findById(c.creator._id)).tier, 'curator');
});

test('sub-admins need the right permission, whatever the case of the address', async () => {
    const moderator = await adminWith({ promotions_management: ['view', 'edit'] });
    ok(await call('GET', '/admin/creators/posts', { as: moderator }), 'moderate');
    for (const path of ['/admin/creators/payouts/kyc', '/admin/creators/PAYOUTS/kyc', '/admin/Creators/payouts/kyc']) {
        assert.equal((await call('GET', path, { as: moderator })).status, 403, path);
    }
    assert.equal((await call('GET', '/admin/Creators/posts', { as: await adminWith({}) })).status, 403);
});

test('suspending hides the posts; deleting the account removes them', async () => {
    const c = await seasoned('leaver', 1);
    const url = `/admin/creators/${c.creator._id}`;
    ok(await call('PATCH', url, { as: admin, body: { status: 'suspended' } }), 'suspend');
    assert.equal((await call('GET', `/creators/posts/${c.post}`)).status, 404);
    ok(await call('PATCH', url, { as: admin, body: { status: 'active' } }), 'restore');
    ok(await call('GET', `/creators/posts/${c.post}`), 'back');
    ok(await call('DELETE', '/user/profile', { as: c.as }), 'delete account');
    assert.equal((await call('GET', `/creators/posts/${c.post}`)).status, 404);
    assert.equal((await C.Creator.findById(c.creator._id).select('+kyc')).name, '');
});
