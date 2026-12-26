import express from 'express';
import { cacheResponse } from '../../../../middleware/cache.js';
import { authMiddleware } from '../../../../core/auth/auth.middleware.js';
import { requireRoles } from '../../../../core/roles/role.middleware.js';
import { sendResponse } from '../../../../utils/response.js';
import * as creators from '../services/creator.service.js';
import * as earnings from '../services/creatorEarnings.service.js';

/** Runs `fn(req, userId)` and sends what it returns. userId is null for a visitor who is not a customer. */
const send = (fn, status = 200) => async (req, res, next) => {
    try {
        const viewer = req.user?.role === 'USER' ? req.user.userId : null;
        return sendResponse(res, status, 'OK', await fn(req, viewer));
    } catch (error) {
        return next(error);
    }
};

/**
 * Open to visitors, but an expired sign-in is refused rather than treated as a
 * visitor: the app then renews it, instead of showing the feed with their likes
 * and follows missing.
 */
const maybeSignedIn = (req, res, next) => (req.headers.authorization ? authMiddleware(req, res, next) : next());

/** /v1/creators: open to browse; anything that writes needs a signed-in customer. */
export const creatorRoutes = express.Router();
const r = creatorRoutes;
r.get('/config', send(() => creators.publicConfig()));
// Signed-out shoppers all see the same feed, so it is kept for half a minute.
const cachedFeed = cacheResponse(30, 'creator_feed');
const guestCache = (req, res, next) => (req.user ? next() : cachedFeed(req, res, next));
r.get('/feed', maybeSignedIn, guestCache, send((req, me) => creators.getFeed(req.query, me)));
r.get('/suggested', maybeSignedIn, send((_req, me) => creators.suggestedCreators(me)));
r.get('/posts/:id', maybeSignedIn, send((req, me) => creators.getPost(req.params.id, me)));
r.get('/posts/:id/comments', maybeSignedIn, send((req, me) => creators.listComments(req.params.id, req.query, me)));
r.get('/profile/:handle', maybeSignedIn, send((req, me) => creators.getStorefront(req.params.handle, me)));

r.use(authMiddleware, requireRoles('USER'));
r.post('/clicks', send((req, me) => earnings.recordClick(me, req.body)));
r.put('/posts/:id/:type(like|save|view)', send((req, me) => creators.react(me, req.params.id, req.params.type)));
r.delete('/posts/:id/:type(like|save)', send((req, me) => creators.react(me, req.params.id, req.params.type, false)));
r.post('/posts/:id/share', send((req) => creators.countShare(req.params.id)));
r.post('/posts/:id/report', send((req, me) => creators.react(me, req.params.id, 'report', true, req.body?.reason)));
r.post('/posts/:id/comments', send((req, me) => creators.addComment(me, req.params.id, req.body), 201));
r.delete('/comments/:id', send((req, me) => creators.deleteComment(me, req.params.id)));
r.post('/comments/:id/report', send((req, me) => creators.reportComment(me, req.params.id)));
r.put('/profile/:handle/:relation(follow|block)', send((req, me) => creators.setRelation(me, req.params.handle, req.params.relation)));
r.delete('/profile/:handle/:relation(follow|block)', send((req, me) => creators.setRelation(me, req.params.handle, null)));

// Empty when this customer has not joined; the app then offers to.
r.get('/me', send((_req, me) => creators.findMine(me)));
r.post('/me', send((req, me) => creators.joinCreators(me, req.body), 201));
r.patch('/me', send((req, me) => creators.updateMyProfile(me, req.body)));
r.get('/me/dashboard', send((_req, me) => earnings.getDashboard(me)));
r.get('/me/purchases', send((_req, me) => creators.taggableProducts(me)));
r.get('/me/posts', send((req, me) => creators.myPosts(me, req.query)));
r.post('/me/posts', send((req, me) => creators.createPost(me, req.body), 201));
r.delete('/me/posts/:id', send((req, me) => creators.deleteMyPost(me, req.params.id)));
r.get('/me/commissions', send((req, me) => earnings.myCommissions(me, req.query)));
r.put('/me/kyc', send((req, me) => earnings.submitKyc(me, req.body)));
r.get('/me/withdrawals', send((_req, me) => earnings.myWithdrawals(me)));
r.post('/me/withdrawals', send((_req, me) => earnings.requestWithdrawal(me), 201));

/** /v1/admin/creators: admin.routes.js adds auth and the section permission. */
export const adminCreatorRoutes = express.Router();
const a = adminCreatorRoutes;
a.get('/', send((req) => creators.listCreatorsForAdmin(req.query)));
a.get('/posts', send((req) => creators.listPostsForAdmin(req.query)));
a.patch('/posts/:id', send((req) => creators.moderatePost(req.user.userId, req.params.id, req.body)));
a.patch('/posts/:id/curate', send((req) => creators.curatePost(req.params.id, req.body)));
a.get('/engagement', send((req) => creators.engagementReport(req.query)));
a.get('/comments', send(() => creators.reportedComments()));
a.patch('/comments/:id', send((req) => creators.moderateComment(req.params.id, req.body)));
a.get('/categories', send(() => creators.listCategories()));
a.post('/categories', send((req) => creators.saveCategory(null, req.body), 201));
a.patch('/categories/:id', send((req) => creators.saveCategory(req.params.id, req.body)));
a.delete('/categories/:id', send((req) => creators.deleteCategory(req.params.id)));
a.get('/payouts/settings', send(() => creators.getSettings()));
a.patch('/payouts/settings', send((req) => creators.updateSettings(req.body)));
a.get('/payouts/kyc', send((req) => earnings.listKycForAdmin(req.query)));
a.patch('/payouts/kyc/:id', send((req) => earnings.reviewKyc(req.user.userId, req.params.id, req.body)));
a.get('/payouts/withdrawals', send((req) => earnings.listWithdrawalsForAdmin(req.query)));
a.patch('/payouts/withdrawals/:id', send((req) => earnings.resolveWithdrawal(req.user.userId, req.params.id, req.body)));
a.patch('/:id', send((req) => creators.updateCreator(req.params.id, req.body)));
