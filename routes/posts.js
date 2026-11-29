const express = require('express');
const pool = require('../config/db');
const { POST_CATEGORIES } = require('../config/constants');
const { requireAuth } = require('../middleware/auth');
const { uploadImageMiddleware, removeUploadedFile } = require('../middleware/upload');

const router = express.Router();
const PAGE_SIZE = 15;

/**
 * Fetches a single post with author info, returning null if not found.
 */
async function findPostById(postId) {
  const [rows] = await pool.query(
    `SELECT p.*, u.nickname AS author_nickname, u.username AS author_username
     FROM posts p
     JOIN users u ON p.user_id = u.id
     WHERE p.id = ?`,
    [postId]
  );
  return rows[0] || null;
}

/**
 * Verifies post existence and ownership for edit/delete operations.
 */
async function getOwnedPostOrRedirect(req, res, postId) {
  const post = await findPostById(postId);
  if (!post) {
    req.session.flash = { type: 'error', message: '존재하지 않는 게시글입니다.' };
    res.redirect('/');
    return null;
  }
  if (post.user_id !== req.session.user.id) {
    req.session.flash = { type: 'error', message: '본인이 작성한 글만 수정 또는 삭제할 수 있습니다.' };
    res.redirect(`/posts/${postId}`);
    return null;
  }
  return post;
}

router.get('/', async (req, res, next) => {
  try {
    const rawCategory = typeof req.query.category === 'string' ? req.query.category : '전체글보기';
    const category = POST_CATEGORIES.includes(rawCategory) ? rawCategory : '전체글보기';
    const keyword = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const mineOnly = req.query.mine === '1' && Boolean(req.session.user);
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const offset = (page - 1) * PAGE_SIZE;

    const conditions = [];
    const params = [];

    if (category !== '전체글보기') {
      conditions.push('p.category = ?');
      params.push(category);
    }

    if (keyword) {
      conditions.push('(p.title LIKE ? OR p.content LIKE ?)');
      const likePattern = `%${keyword}%`;
      params.push(likePattern, likePattern);
    }

    if (mineOnly) {
      conditions.push('p.user_id = ?');
      params.push(req.session.user.id);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM posts p ${whereClause}`,
      params
    );
    const totalCount = Number(countRow.total);
    const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const safeOffset = (safePage - 1) * PAGE_SIZE;

    const [posts] = await pool.query(
      `SELECT
         p.id,
         p.user_id,
         p.category,
         p.title,
         p.image_path,
         p.views,
         p.created_at,
         u.nickname AS author_nickname,
         (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count
       FROM posts p
       JOIN users u ON p.user_id = u.id
       ${whereClause}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT ? OFFSET ?`,
      [...params, PAGE_SIZE, safeOffset]
    );

    let pinnedNotices = [];
    if (category === '전체글보기' && !keyword && !mineOnly && safePage === 1) {
      const [noticeRows] = await pool.query(
        `SELECT
           p.id,
           p.category,
           p.title,
           p.views,
           p.created_at,
           u.nickname AS author_nickname,
           (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count
         FROM posts p
         JOIN users u ON p.user_id = u.id
         WHERE p.category = '공지사항'
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT 2`
      );
      pinnedNotices = noticeRows;
    }

    return res.render('index', {
      title: category === '전체글보기' ? 'J-CAFE | 커뮤니티' : `${category} - J-CAFE`,
      posts,
      pinnedNotices,
      category,
      keyword,
      mineOnly,
      pagination: {
        page: safePage,
        totalPages,
        totalCount,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/posts/new', requireAuth, (req, res) => {
  const defaultCategory = POST_CATEGORIES.includes(req.query.category)
    ? req.query.category
    : '자유게시판';

  return res.render('posts/form', {
    title: '글쓰기 - J-CAFE',
    mode: 'create',
    post: {
      category: defaultCategory,
      title: '',
      content: '',
      image_path: null,
    },
    error: null,
  });
});

router.post('/posts', requireAuth, uploadImageMiddleware, async (req, res, next) => {
  const category = POST_CATEGORIES.includes(req.body.category)
    ? req.body.category
    : '자유게시판';
  const title = (req.body.title || '').trim();
  const content = (req.body.content || '').trim();
  const uploadedPath = req.file ? `/uploads/${req.file.filename}` : null;

  const renderFormError = (error) => {
    if (uploadedPath) {
      removeUploadedFile(uploadedPath);
    }
    return res.status(400).render('posts/form', {
      title: '글쓰기 - J-CAFE',
      mode: 'create',
      post: { category, title, content, image_path: null },
      error,
    });
  };

  if (req.uploadError) {
    return renderFormError(req.uploadError);
  }
  if (!title) {
    return renderFormError('제목을 입력해 주세요.');
  }
  if (title.length > 200) {
    return renderFormError('제목은 200자 이내로 입력해 주세요.');
  }
  if (!content) {
    return renderFormError('내용을 입력해 주세요.');
  }

  try {
    const [result] = await pool.query(
      'INSERT INTO posts (user_id, category, title, content, image_path) VALUES (?, ?, ?, ?, ?)',
      [req.session.user.id, category, title, content, uploadedPath]
    );

    req.session.flash = { type: 'success', message: '게시글이 등록되었습니다.' };
    return res.redirect(`/posts/${result.insertId}`);
  } catch (err) {
    if (uploadedPath) {
      removeUploadedFile(uploadedPath);
    }
    return next(err);
  }
});

router.get('/posts/:id', async (req, res, next) => {
  const postId = parseInt(req.params.id, 10);
  if (!Number.isInteger(postId) || postId <= 0) {
    return res.status(404).render('error', {
      title: '게시글을 찾을 수 없습니다 - J-CAFE',
      statusCode: 404,
      message: '요청하신 게시글을 찾을 수 없습니다.',
    });
  }

  try {
    const [updateResult] = await pool.query(
      'UPDATE posts SET views = views + 1 WHERE id = ?',
      [postId]
    );

    if (updateResult.affectedRows === 0) {
      return res.status(404).render('error', {
        title: '게시글을 찾을 수 없습니다 - J-CAFE',
        statusCode: 404,
        message: '삭제되었거나 존재하지 않는 게시글입니다.',
      });
    }

    const post = await findPostById(postId);
    const [comments] = await pool.query(
      `SELECT c.*, u.nickname AS author_nickname, u.username AS author_username
       FROM comments c
       JOIN users u ON c.user_id = u.id
       WHERE c.post_id = ?
       ORDER BY c.created_at ASC, c.id ASC`,
      [postId]
    );

    return res.render('posts/show', {
      title: `${post.title} - J-CAFE`,
      post,
      comments,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/posts/:id/edit', requireAuth, async (req, res, next) => {
  const postId = parseInt(req.params.id, 10);
  if (!Number.isInteger(postId) || postId <= 0) {
    return res.redirect('/');
  }

  try {
    const post = await getOwnedPostOrRedirect(req, res, postId);
    if (!post) return undefined;

    return res.render('posts/form', {
      title: '게시글 수정 - J-CAFE',
      mode: 'edit',
      post,
      error: null,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/posts/:id/edit', requireAuth, uploadImageMiddleware, async (req, res, next) => {
  const postId = parseInt(req.params.id, 10);
  const newUploadedPath = req.file ? `/uploads/${req.file.filename}` : null;

  if (!Number.isInteger(postId) || postId <= 0) {
    if (newUploadedPath) removeUploadedFile(newUploadedPath);
    return res.redirect('/');
  }

  try {
    const existingPost = await getOwnedPostOrRedirect(req, res, postId);
    if (!existingPost) {
      if (newUploadedPath) removeUploadedFile(newUploadedPath);
      return undefined;
    }

    const category = POST_CATEGORIES.includes(req.body.category)
      ? req.body.category
      : existingPost.category;
    const title = (req.body.title || '').trim();
    const content = (req.body.content || '').trim();
    const removeExistingImage = req.body.remove_image === '1';

    const renderFormError = (error) => {
      if (newUploadedPath) {
        removeUploadedFile(newUploadedPath);
      }
      return res.status(400).render('posts/form', {
        title: '게시글 수정 - J-CAFE',
        mode: 'edit',
        post: {
          ...existingPost,
          category,
          title,
          content,
        },
        error,
      });
    };

    if (req.uploadError) {
      return renderFormError(req.uploadError);
    }
    if (!title) {
      return renderFormError('제목을 입력해 주세요.');
    }
    if (title.length > 200) {
      return renderFormError('제목은 200자 이내로 입력해 주세요.');
    }
    if (!content) {
      return renderFormError('내용을 입력해 주세요.');
    }

    let finalImagePath = existingPost.image_path;
    if (newUploadedPath) {
      finalImagePath = newUploadedPath;
      if (existingPost.image_path) {
        removeUploadedFile(existingPost.image_path);
      }
    } else if (removeExistingImage && existingPost.image_path) {
      removeUploadedFile(existingPost.image_path);
      finalImagePath = null;
    }

    await pool.query(
      'UPDATE posts SET category = ?, title = ?, content = ?, image_path = ? WHERE id = ? AND user_id = ?',
      [category, title, content, finalImagePath, postId, req.session.user.id]
    );

    req.session.flash = { type: 'success', message: '게시글이 수정되었습니다.' };
    return res.redirect(`/posts/${postId}`);
  } catch (err) {
    if (newUploadedPath) {
      removeUploadedFile(newUploadedPath);
    }
    return next(err);
  }
});

router.post('/posts/:id/delete', requireAuth, async (req, res, next) => {
  const postId = parseInt(req.params.id, 10);
  if (!Number.isInteger(postId) || postId <= 0) {
    return res.redirect('/');
  }

  try {
    const existingPost = await getOwnedPostOrRedirect(req, res, postId);
    if (!existingPost) return undefined;

    await pool.query('DELETE FROM posts WHERE id = ? AND user_id = ?', [
      postId,
      req.session.user.id,
    ]);

    if (existingPost.image_path) {
      removeUploadedFile(existingPost.image_path);
    }

    req.session.flash = { type: 'info', message: '게시글이 삭제되었습니다.' };
    return res.redirect('/');
  } catch (err) {
    return next(err);
  }
});

router.post('/posts/:id/comments', requireAuth, async (req, res, next) => {
  const postId = parseInt(req.params.id, 10);
  const content = (req.body.content || '').trim();

  if (!Number.isInteger(postId) || postId <= 0) {
    return res.redirect('/');
  }

  if (!content) {
    req.session.flash = { type: 'warning', message: '댓글 내용을 입력해 주세요.' };
    return res.redirect(`/posts/${postId}#comments`);
  }

  try {
    const post = await findPostById(postId);
    if (!post) {
      req.session.flash = { type: 'error', message: '존재하지 않는 게시글입니다.' };
      return res.redirect('/');
    }

    await pool.query(
      'INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)',
      [postId, req.session.user.id, content]
    );

    req.session.flash = { type: 'success', message: '댓글이 등록되었습니다.' };
    return res.redirect(`/posts/${postId}#comments`);
  } catch (err) {
    return next(err);
  }
});

router.post('/posts/:postId/comments/:commentId/delete', requireAuth, async (req, res, next) => {
  const postId = parseInt(req.params.postId, 10);
  const commentId = parseInt(req.params.commentId, 10);

  if (!Number.isInteger(postId) || postId <= 0 || !Number.isInteger(commentId) || commentId <= 0) {
    return res.redirect('/');
  }

  try {
    const [rows] = await pool.query(
      'SELECT id, user_id FROM comments WHERE id = ? AND post_id = ?',
      [commentId, postId]
    );

    if (rows.length === 0) {
      req.session.flash = { type: 'error', message: '존재하지 않는 댓글입니다.' };
      return res.redirect(`/posts/${postId}#comments`);
    }

    if (rows[0].user_id !== req.session.user.id) {
      req.session.flash = { type: 'error', message: '본인이 작성한 댓글만 삭제할 수 있습니다.' };
      return res.redirect(`/posts/${postId}#comments`);
    }

    await pool.query('DELETE FROM comments WHERE id = ? AND user_id = ?', [
      commentId,
      req.session.user.id,
    ]);

    req.session.flash = { type: 'info', message: '댓글이 삭제되었습니다.' };
    return res.redirect(`/posts/${postId}#comments`);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
