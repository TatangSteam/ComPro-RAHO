import type { RequestHandler } from 'express';
import multer from 'multer';
import { MAX_EXCEL_BYTES } from '../utils/articleExcelImport';

const receiveFile = multer({
  storage: multer.memoryStorage(),
  // Busboy emits partsLimit when it reaches the count, including valid parts.
  limits: {fileSize: MAX_EXCEL_BYTES, files: 1, fields: 1, parts: 3},
  fileFilter: (_req, file, done) => {
    if (!file.originalname.toLowerCase().endsWith('.xlsx')) { done(new Error('Gunakan file Excel .xlsx.')); return; }
    done(null, true);
  },
}).single('file');

export const uploadArticleExcel: RequestHandler = (req, res, next) => {
  receiveFile(req, res, error => {
    if (error) {
      res.status(400).json({error: error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE' ? 'Ukuran file maksimal 8 MB.' : error.message});
      return;
    }
    next();
  });
};
