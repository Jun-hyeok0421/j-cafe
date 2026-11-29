const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');

const router = express.Router();

function getSafeRedirectUrl(rawNext) {
  if (typeof rawNext === 'string' && rawNext.startsWith('/') && !rawNext.startsWith('//')) {
    return rawNext;
  }
  return '/';
}

router.get('/register', (req, res) => {
  if (req.session.user) {
    return res.redirect('/');
  }
  return res.render('auth/register', {
    title: '회원가입 - J-CAFE',
    error: null,
    form: { username: '', nickname: '' },
  });
});

router.post('/register', async (req, res) => {
  if (req.session.user) {
    return res.redirect('/');
  }

  const username = (req.body.username || '').trim();
  const password = req.body.password || '';
  const passwordConfirm = req.body.passwordConfirm || '';
  const nickname = (req.body.nickname || '').trim();

  const renderWithError = (error) =>
    res.status(400).render('auth/register', {
      title: '회원가입 - J-CAFE',
      error,
      form: { username, nickname },
    });

  if (!username || !password || !nickname) {
    return renderWithError('아이디, 비밀번호, 닉네임을 모두 입력해 주세요.');
  }
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    return renderWithError('아이디는 3~20자의 영문, 숫자, 밑줄(_)만 사용할 수 있습니다.');
  }
  if (password.length < 4) {
    return renderWithError('비밀번호는 최소 4자 이상 입력해 주세요.');
  }
  if (password !== passwordConfirm) {
    return renderWithError('비밀번호 확인이 일치하지 않습니다.');
  }
  if (nickname.length < 2 || nickname.length > 20) {
    return renderWithError('닉네임은 2~20자 이내로 입력해 주세요.');
  }

  try {
    const [existingUsers] = await pool.query(
      'SELECT id, username, nickname FROM users WHERE username = ? OR nickname = ?',
      [username, nickname]
    );

    if (existingUsers.length > 0) {
      const dupUsername = existingUsers.some((u) => u.username === username);
      return renderWithError(
        dupUsername ? '이미 사용 중인 아이디입니다.' : '이미 사용 중인 닉네임입니다.'
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await pool.query(
      'INSERT INTO users (username, password, nickname) VALUES (?, ?, ?)',
      [username, hashedPassword, nickname]
    );

    req.session.flash = {
      type: 'success',
      message: '회원가입이 완료되었습니다! 로그인해 주세요.',
    };
    return res.redirect('/auth/login');
  } catch (err) {
    console.error('Register error:', err);
    return renderWithError('회원가입 처리 중 오류가 발생했습니다.');
  }
});

router.get('/login', (req, res) => {
  if (req.session.user) {
    return res.redirect('/');
  }
  return res.render('auth/login', {
    title: '로그인 - J-CAFE',
    error: null,
    nextUrl: getSafeRedirectUrl(req.query.next),
    form: { username: '' },
  });
});

router.post('/login', async (req, res) => {
  if (req.session.user) {
    return res.redirect('/');
  }

  const username = (req.body.username || '').trim();
  const password = req.body.password || '';
  const nextUrl = getSafeRedirectUrl(req.body.next);

  const renderWithError = (error) =>
    res.status(400).render('auth/login', {
      title: '로그인 - J-CAFE',
      error,
      nextUrl,
      form: { username },
    });

  if (!username || !password) {
    return renderWithError('아이디와 비밀번호를 모두 입력해 주세요.');
  }

  try {
    const [rows] = await pool.query(
      'SELECT id, username, password, nickname FROM users WHERE username = ?',
      [username]
    );

    if (rows.length === 0) {
      return renderWithError('아이디 또는 비밀번호가 올바르지 않습니다.');
    }

    const user = rows[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return renderWithError('아이디 또는 비밀번호가 올바르지 않습니다.');
    }

    req.session.user = {
      id: user.id,
      username: user.username,
      nickname: user.nickname,
    };

    req.session.flash = {
      type: 'success',
      message: `${user.nickname}님, J-CAFE에 오신 것을 환영합니다!`,
    };
    return res.redirect(nextUrl);
  } catch (err) {
    console.error('Login error:', err);
    return renderWithError('로그인 처리 중 오류가 발생했습니다.');
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error('Logout error:', err);
    }
    res.clearCookie('connect.sid');
    return res.redirect('/');
  });
});

module.exports = router;
