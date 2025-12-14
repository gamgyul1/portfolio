const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

// 환경 설정 및 변수 로드
require('dotenv').config(); 
const app = express();
const port = process.env.APP_PORT || 3000; 

// 미들웨어 모듈 로드
const session = require('express-session'); 
const flash = require('connect-flash'); 

// 라우터 모듈 로드
const mainRouter = require('./routes/main'); 
const adminRouter = require('./routes/admin'); 

// 템플릿 엔진 (EJS) 설정
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));


//Multer 설정
const uploadDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir); 
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname); 
        cb(null, uniqueSuffix + ext);
    }
});
const upload = multer({ storage: storage, limits: { files: 10 } });

app.locals.upload = upload;

//  세션 미들웨어 설정
app.use(session({
    secret: process.env.SESSION_SECRET || 'a_very_strong_secret_key_for_portfolio', 
    resave: false, 
    saveUninitialized: true, 
    cookie: { maxAge: 24 * 60 * 60 * 1000, secure: false } 
}));

// Flash 메시지 미들웨어 설정
app.use(flash());

// 뷰 전역 변수 설정 미들웨어
app.use((req, res, next) => {
    res.locals.messages = req.flash();
    next();
});


// POST 요청 데이터 처리 미들웨어
app.use(express.json()); 
app.use(express.urlencoded({ extended: true })); 


// 정적 파일 제공 미들웨어
app.use(express.static(path.join(__dirname, 'public')));


// 라우팅 연결
app.use('/', mainRouter); 
app.use('/admin', adminRouter);

app.listen(port, () => {
    console.log(`서버가 http://localhost:${port} 에서 실행 중입니다.`);
});