require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');

const { ensureUploadDir } = require('./middleware/upload');
const { attachLocals } = require('./middleware/auth');
const authRoutes = require('./routes/auth');
const postRoutes = require('./routes/posts');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// Ensure public/uploads exists on server startup
ensureUploadDir();

// View engine setup
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Date formatting helpers available in all EJS templates
app.locals.formatBoardDate = (dateValue) => {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isToday) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yy}.${mm}.${dd}`;
};

app.locals.formatDetailDate = (dateValue) => {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd}. ${hh}:${min}`;
};

// Core middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'j-cafe-blue-community-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 24, // 24 hours
    },
  })
);

// Populate shared user/sidebar locals
app.use(attachLocals);

// Routes
app.use('/auth', authRoutes);
app.use('/', postRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).render('error', {
    title: '페이지를 찾을 수 없습니다 - J-CAFE',
    statusCode: 404,
    message: '요청하신 페이지를 찾을 수 없습니다.',
  });
});

// Global error handler
app.use((err, req, res, _next) => {
  console.error('Unhandled server error:', err);
  res.status(err.status || 500).render('error', {
    title: '서버 오류 - J-CAFE',
    statusCode: err.status || 500,
    message: '요청을 처리하는 중 일시적인 오류가 발생했습니다.',
  });
});

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`J-CAFE server is running on http://${HOST}:${PORT}`);
  });
}

module.exports = app;
