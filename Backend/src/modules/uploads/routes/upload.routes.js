import express from 'express';
import { uploadImage } from '../controllers/upload.controller.js';
import { imageUpload, videoUpload, uploadRateLimiter } from '../middleware/upload.middleware.js';
import { authMiddleware } from '../../../core/auth/auth.middleware.js';

const router = express.Router();

// POST /v1/uploads/image?folder=users/profile
// multipart field: file (required)
router.post(
    '/image',
    uploadRateLimiter,
    imageUpload.single('file'),
    uploadImage
);

// POST /v1/uploads/video?folder=creators/videos  (signed in; up to 50 MB)
router.post('/video', uploadRateLimiter, authMiddleware, videoUpload.single('file'), uploadImage);

export default router;
