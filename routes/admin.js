// routes/admin.js

const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// 🚨 Multer 설정 (이미지 업로드에 필요)
const uploadDir = path.join(__dirname, '..', 'public', 'uploads');
// 업로드 디렉토리가 없으면 생성 (app.js에서 이미 했을 수도 있지만 안전을 위해)
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    // 파일이 저장될 목적지 설정
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    // 파일 이름 설정
    filename: (req, file, cb) => {
        // 파일 확장자 추출
        const ext = path.extname(file.originalname);
        // 타임스탬프 + 고유 ID + 확장자
        cb(null, Date.now() + '-' + Math.random().toString(36).substring(2, 9) + ext);
    }
});

// 파일 크기 제한 (5MB) 및 스토리지 설정
const upload = multer({ 
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

// =================================================================
// 관리자 페이지 라우팅
// (로그인/인증 미들웨어는 생략함)
// =================================================================

// 1. 대시보드 및 프로젝트/기술 스택 목록
router.get('/', adminController.renderDashboard);

// 2. 프로젝트 관리 라우트

// 프로젝트 추가 폼 렌더링
router.get('/projects/add', adminController.renderAddProjectForm);
// 프로젝트 추가 처리 (이미지 업로드 처리 미들웨어 적용)
router.post('/projects/add', upload.array('images'), adminController.addProject);

// 🚨 프로젝트 수정 폼 렌더링 (404 오류 해결 라우트)
// URL에서 프로젝트 ID를 받아옵니다. adminController.renderAddProjectForm이 이 ID를 처리합니다.
router.get('/projects/edit/:project_id', adminController.renderAddProjectForm); 

// 프로젝트 수정 처리 (이미지 업로드 처리 미들웨어 적용)
router.post('/projects/edit/:project_id', upload.array('images'), adminController.editProject); 

// 프로젝트 삭제 처리
router.post('/projects/delete', adminController.deleteProject);

// 3. 기술 스택 관리 라우트

// 기술 스택 추가 처리
router.post('/skills/add', adminController.addSkill);
// 기술 스택 삭제 처리
router.post('/skills/delete', adminController.deleteSkill);


module.exports = router;