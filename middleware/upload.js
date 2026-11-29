const fs = require('fs');
const path = require('path');
const multer = require('multer');

const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads');
const ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

/**
 * Ensures the upload directory exists on disk.
 */
function ensureUploadDir() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

ensureUploadDir();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureUploadDir();
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `post-${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXTS.has(ext) && ALLOWED_MIMES.has(file.mimetype)) {
      return cb(null, true);
    }
    return cb(new Error('이미지 파일(jpg, png, gif, webp)만 업로드할 수 있습니다.'));
  },
});

/**
 * Wraps single image upload so validation errors can be displayed on the form.
 */
function uploadImageMiddleware(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        req.uploadError = '이미지 용량은 최대 5MB까지 업로드 가능합니다.';
      } else {
        req.uploadError = err.message || '이미지 업로드 중 오류가 발생했습니다.';
      }
    }
    return next();
  });
}

/**
 * Safely deletes an uploaded image file from public/uploads.
 */
function removeUploadedFile(imagePath) {
  if (!imagePath || typeof imagePath !== 'string') return;
  const filename = path.basename(imagePath);
  const fullPath = path.join(UPLOAD_DIR, filename);
  if (fullPath.startsWith(UPLOAD_DIR) && fs.existsSync(fullPath)) {
    fs.unlink(fullPath, (err) => {
      if (err) console.error('Failed to delete uploaded file:', err.message);
    });
  }
}

module.exports = {
  UPLOAD_DIR,
  ensureUploadDir,
  uploadImageMiddleware,
  removeUploadedFile,
};
