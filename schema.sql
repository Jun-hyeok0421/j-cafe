CREATE DATABASE IF NOT EXISTS web_db
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE web_db;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  nickname VARCHAR(50) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS posts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  category VARCHAR(30) NOT NULL DEFAULT '자유게시판',
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  image_path VARCHAR(500) DEFAULT NULL,
  views INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_posts_category (category),
  INDEX idx_posts_created_at (created_at),
  INDEX idx_posts_user_id (user_id),
  CONSTRAINT fk_posts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS comments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  post_id INT NOT NULL,
  user_id INT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_comments_post_id (post_id),
  INDEX idx_comments_user_id (user_id),
  CONSTRAINT fk_comments_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 초기 테스트 계정 (아이디: admin / 비밀번호: password1234)
INSERT IGNORE INTO users (id, username, password, nickname)
VALUES (1, 'admin', '$2b$10$hmCI5XVNuh3lte5LbgVmuunu19o0AMxdEOqj3Isc0dFt.Cw9sqN3m', '카페지기');

-- 초기 공지사항 게시글
INSERT IGNORE INTO posts (id, user_id, category, title, content, views)
VALUES
  (
    1,
    1,
    '공지사항',
    '[필독] J-CAFE에 오신 것을 환영합니다! 이용 안내 및 기본 수칙',
    '안녕하세요, J-CAFE 카페지기입니다.\n\nJ-CAFE는 누구나 자유롭게 소통하고 정보를 나누는 커뮤니티 공간입니다.\n\n1. 서로를 존중하는 고운 말을 사용해 주세요.\n2. 게시판 주제(자유게시판, 질문&답변, 정보공유, 공지사항)에 맞게 글을 작성해 주세요.\n3. 이미지 첨부 기능으로 더 생생한 이야기를 공유할 수 있습니다.\n\n즐거운 카페 활동 되시길 바랍니다!',
    24
  ),
  (
    2,
    1,
    '공지사항',
    '[안내] J-CAFE 오픈 기념 기능 업데이트 및 게시판 개편 안내',
    'J-CAFE가 깔끔한 블루 테마와 함께 새롭게 오픈했습니다.\n\n- 전체글보기 및 카테고리별 필터링 지원\n- 제목/내용 키워드 통합 검색 기능\n- 게시글 이미지 업로드 및 댓글 소통 기능\n\n많은 관심과 참여 부탁드립니다.',
    15
  );
