const pool = require('../config/db');
const { ALL_CATEGORIES, POST_CATEGORIES } = require('../config/constants');

/**
 * Ensures the user is authenticated before proceeding.
 */
function requireAuth(req, res, next) {
  if (req.session && req.session.user) {
    return next();
  }
  req.session.flash = {
    type: 'warning',
    message: '로그인이 필요한 기능입니다.',
  };
  const nextUrl = encodeURIComponent(req.originalUrl || '/');
  return res.redirect(`/auth/login?next=${nextUrl}`);
}

/**
 * Populates shared template locals for sidebar, header, and flash messages.
 */
async function attachLocals(req, res, next) {
  res.locals.categories = ALL_CATEGORIES;
  res.locals.postCategories = POST_CATEGORIES;
  res.locals.currentPath = req.path;
  res.locals.searchQuery = typeof req.query.q === 'string' ? req.query.q : '';
  res.locals.activeCategory =
    typeof req.query.category === 'string' && ALL_CATEGORIES.includes(req.query.category)
      ? req.query.category
      : '전체글보기';
  res.locals.mineFilter = req.query.mine === '1';

  res.locals.flash = req.session ? req.session.flash || null : null;
  if (req.session && req.session.flash) {
    delete req.session.flash;
  }

  res.locals.currentUser = null;
  res.locals.cafeStats = {
    memberCount: 0,
    totalPosts: 0,
    categoryCounts: {},
  };

  try {
    const [[memberRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM users');
    const [catRows] = await pool.query(
      'SELECT category, COUNT(*) AS cnt FROM posts GROUP BY category'
    );

    const categoryCounts = {};
    let totalPosts = 0;
    for (const cat of POST_CATEGORIES) {
      categoryCounts[cat] = 0;
    }
    for (const row of catRows) {
      categoryCounts[row.category] = Number(row.cnt);
      totalPosts += Number(row.cnt);
    }

    res.locals.cafeStats = {
      memberCount: Number(memberRow.cnt),
      totalPosts,
      categoryCounts,
    };

    if (req.session && req.session.user) {
      const userId = req.session.user.id;
      const [[postCountRow]] = await pool.query(
        'SELECT COUNT(*) AS cnt FROM posts WHERE user_id = ?',
        [userId]
      );
      const [[commentCountRow]] = await pool.query(
        'SELECT COUNT(*) AS cnt FROM comments WHERE user_id = ?',
        [userId]
      );

      res.locals.currentUser = {
        ...req.session.user,
        postCount: Number(postCountRow.cnt),
        commentCount: Number(commentCountRow.cnt),
      };
    }
  } catch (err) {
    console.error('Error loading sidebar locals:', err.message);
  }

  return next();
}

module.exports = {
  requireAuth,
  attachLocals,
};
