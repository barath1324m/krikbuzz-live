CREATE TABLE IF NOT EXISTS recaps(innings INT PRIMARY KEY,payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS subscriptions(digest CHAR(64) PRIMARY KEY,email VARCHAR(190),payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fans(email VARCHAR(190) PRIMARY KEY, nickname VARCHAR(40), hashpw VARCHAR(100), privilege VARCHAR(8));
CREATE TABLE IF NOT EXISTS sessions(digest CHAR(64) PRIMARY KEY,email VARCHAR(190),expiry BIGINT);
CREATE TABLE IF NOT EXISTS balls(seq BIGINT PRIMARY KEY, payload TEXT NOT NULL, commentary VARCHAR(300));
CREATE TABLE IF NOT EXISTS picks(innings INT, ov INT, email VARCHAR(190), bucket VARCHAR(5), points INT, PRIMARY KEY(innings,ov,email));
CREATE TABLE IF NOT EXISTS chat(id BIGINT AUTO_INCREMENT PRIMARY KEY,email VARCHAR(190),nickname VARCHAR(40),body VARCHAR(300),stamp BIGINT, INDEX recent(email,stamp));
CREATE TABLE IF NOT EXISTS fixture_chat(id BIGINT AUTO_INCREMENT PRIMARY KEY,fixture BIGINT,email VARCHAR(190),nickname VARCHAR(40),body VARCHAR(300),stamp BIGINT,INDEX room(fixture,id),INDEX recent_email(email,stamp));
CREATE TABLE IF NOT EXISTS fixture_picks(fixture BIGINT,innings INT,ov INT,email VARCHAR(190),bucket VARCHAR(5),PRIMARY KEY(fixture,innings,ov,email));
