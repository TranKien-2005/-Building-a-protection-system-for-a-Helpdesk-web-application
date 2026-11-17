-- GĐ3b (JWT-01): phiên bản token. Tăng khi đổi/đặt lại mật khẩu để vô hiệu mọi token đã cấp trước đó.
ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;
