import { TIERS } from '../models/creator.model.js';

/** Approved posts needed for each tier, and per 90 days to stay in it. */
export const TIER_RULES = {
    curator: { posts: 0, photos: 0, videos: 0, keep: 0 },
    stylist: { posts: 3, photos: 0, videos: 0, keep: 1 },
    maestro: { posts: 8, photos: 6, videos: 2, keep: 3 },
    trendsetter: { posts: 30, photos: 15, videos: 15, keep: 6 },
};

export const REVIEW_DAYS = 90;

const meets = (rule, photos, videos) => photos + videos >= rule.posts && photos >= rule.photos && videos >= rule.videos;

/** The tier the post counts alone have earned. */
export const earnedTier = (photos, videos) => [...TIERS].reverse().find((t) => meets(TIER_RULES[t], photos, videos));

/** The tier in force: what was earned, less the tiers lost to quiet quarters. */
export const currentTier = ({ photoCount = 0, videoCount = 0, demotions = 0 }) =>
    TIERS[Math.max(0, TIERS.indexOf(earnedTier(photoCount, videoCount)) - demotions)];

/** Demotions after a quarter with `recentPosts` approved posts. */
export function reviewDemotions(creator, recentPosts) {
    const demotions = creator.demotions || 0;
    const tier = currentTier(creator);
    if (recentPosts < TIER_RULES[tier].keep) return demotions + 1;
    // An active quarter earns one tier back. A dropped creator must do what the
    // tier above asks for, not just what keeps them where they are.
    if (demotions > 0) {
        const above = TIERS[TIERS.indexOf(tier) + 1];
        if (above && recentPosts >= TIER_RULES[above].keep) return demotions - 1;
    }
    return demotions;
}

/** What is still missing for the next tier; null at the top. */
export function nextTierProgress(creator) {
    const { photoCount = 0, videoCount = 0 } = creator;
    const next = TIERS[TIERS.indexOf(earnedTier(photoCount, videoCount)) + 1];
    if (!next) return null;
    const rule = TIER_RULES[next];
    const need = rule.photos || rule.videos
        ? [Math.min(photoCount, rule.photos) + Math.min(videoCount, rule.videos), rule.photos + rule.videos]
        : [Math.min(photoCount + videoCount, rule.posts), rule.posts];
    return {
        tier: next,
        done: need[0],
        total: need[1],
        photosLeft: Math.max(0, rule.photos - photoCount),
        videosLeft: Math.max(0, rule.videos - videoCount),
        postsLeft: Math.max(0, rule.posts - photoCount - videoCount),
    };
}
