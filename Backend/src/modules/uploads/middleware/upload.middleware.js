import multer from 'multer';
import { config } from '../../../config/env.js';

const memoryStorage = multer.memoryStorage();

export const imageUpload = multer({
    storage: memoryStorage,
    limits: {
        fileSize: config.uploadMaxFileSizeBytes,
        files: 1
    },
    fileFilter: (_req, file, cb) => {
        const mimeType = String(file.mimetype || '').toLowerCase();
        if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'].includes(mimeType)) {
            return cb(new Error('Only JPEG, PNG, WebP, and GIF images are allowed'));
        }
        return cb(null, true);
    }
});

/** Videos: stored as-is by saveImageFile, so only formats phones play natively. */
export const videoUpload = multer({
    storage: memoryStorage,
    limits: { fileSize: 50 * 1024 * 1024, files: 1 }, // nginx client_max_body_size is 55m
    fileFilter: (_req, file, cb) => {
        const mimeType = String(file.mimetype || '').toLowerCase();
        if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(mimeType)) {
            return cb(new Error('Only MP4, WebM and MOV videos are allowed'));
        }
        return cb(null, true);
    }
});

export { uploadRateLimiter } from '../../../middleware/rateLimit.js';
