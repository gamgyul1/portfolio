-- DDL: 데이터 정의어 (테이블 생성)

-- 1. 데이터베이스 생성 (처음 한 번만 실행)
CREATE DATABASE IF NOT EXISTS portfolio_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE portfolio_db;

-- 2. User 테이블: 개발자 본인의 기본 정보 (단일 레코드)
CREATE TABLE IF NOT EXISTS User (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    email VARCHAR(100) UNIQUE,
    phone VARCHAR(20),
    github_url VARCHAR(255),
    introduction TEXT NOT NULL
);

-- 3. Skills 테이블: 보유 기술 목록
CREATE TABLE IF NOT EXISTS Skills (
    skill_id INT AUTO_INCREMENT PRIMARY KEY,
    skill_name VARCHAR(100) NOT NULL UNIQUE,
    category VARCHAR(50) -- 예: 'Backend', 'Frontend', 'DB', 'DevOps'
);

-- 4. Projects 테이블: 프로젝트 상세 정보
CREATE TABLE IF NOT EXISTS Projects (
    project_id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    summary VARCHAR(500),
    description TEXT NOT NULL,
    start_date DATE,
    end_date DATE,
    is_team BOOLEAN DEFAULT 0, -- 0: 개인, 1: 팀
    role VARCHAR(100),
    demo_url VARCHAR(255),
    github_url VARCHAR(255)
);

-- 5. Project_Skills 테이블: 프로젝트와 기술의 N:M 관계 연결 (중개 테이블)
CREATE TABLE IF NOT EXISTS Project_Skills (
    project_id INT,
    skill_id INT,
    PRIMARY KEY (project_id, skill_id),
    FOREIGN KEY (project_id) REFERENCES Projects(project_id) ON DELETE CASCADE,
    FOREIGN KEY (skill_id) REFERENCES Skills(skill_id) ON DELETE CASCADE
);

-- DML: 데이터 조작어 (테스트 데이터 삽입 - 이 부분은 실습 시에 실행)
INSERT INTO User (name, email, github_url, introduction) VALUES 
('김개발', 'dev.kim@example.com', 'https://github.com/kimdev', 'Node.js 기반 풀스택 개발자입니다.');

INSERT INTO Skills (skill_name, category) VALUES 
('Node.js', 'Backend'), ('Express.js', 'Backend'), ('MySQL', 'Database'), 
('EJS', 'Frontend'), ('HTML/CSS', 'Frontend');

INSERT INTO Projects (title, summary, description, start_date, end_date, is_team) VALUES 
('개인 포트폴리오 웹사이트', 'Node.js와 MySQL을 활용한 반응형 웹사이트 구축', 'AWS EC2 환경에 배포하여 운영 중인...', '2024-03-01', '2024-04-15', 0);

INSERT INTO Project_Skills (project_id, skill_id) VALUES 
(1, 1), (1, 2), (1, 3), (1, 4), (1, 5); -- 1번 프로젝트에 모든 기술 연결