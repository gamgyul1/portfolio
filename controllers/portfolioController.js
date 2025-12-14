const pool = require('../config/db'); 


// 1. 사용자 정보 조회
exports.getUserInfo = async () => {
    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.query("SELECT user_id, name, introduction, email, github_url, phone FROM user LIMIT 1");
        return rows[0] || {};
    } catch (err) {
        console.error("사용자 정보 조회 중 오류 발생:", err);
        throw err;
    } finally {
        if (connection) connection.release();
    }
};

// 2. 프로젝트 목록 조회
exports.getProjects = async () => {
    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.query(`
            SELECT
                p.project_id,
                p.title,
                p.summary,
                p.description,
                p.start_date,
                p.end_date,
                p.is_team,
                p.role,
                p.demo_url,
                p.github_url,
                GROUP_CONCAT(s.skill_name ORDER BY s.skill_name SEPARATOR ', ') AS used_skills
            FROM projects p
            LEFT JOIN project_skills ps ON p.project_id = ps.project_id
            LEFT JOIN skills s ON ps.skill_id = s.skill_id -- 🚨 skills 테이블 조인 추가
            GROUP BY p.project_id
            ORDER BY p.end_date DESC;
        `);
        return rows;
    } catch (err) {
        console.error("프로젝트 목록 조회 중 오류 발생:", err);
        throw err;
    } finally {
        if (connection) connection.release();
    }
};


// 3. 기술 스택 목록 조회
exports.getSkills = async () => {
    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.query('SELECT skill_id, skill_name, category_name FROM skills ORDER BY category_name, skill_name');
        return rows;
    } catch (err) {
        console.error("기술 스택 조회 중 오류 발생:", err);
        throw err;
    } finally {
        if (connection) connection.release();
    }
};


// 4. 메인 페이지 렌더링

exports.renderMainPage = async (req, res, next) => {
    try {
        const user = await exports.getUserInfo();
        const projects = await exports.getProjects();
        const skills = await exports.getSkills();

        res.render('index', { user, projects, skills });

    } catch (error) {
        console.error("메인 페이지 데이터 로딩 실패:", error);
        next(error); 
    }
};

// 프로젝트 상세 정보 조회
exports.getProjectDetail = async (req, res, next) => {
    const { project_id } = req.params;
    let connection;

    try {
        connection = await pool.getConnection();
        
        // 프로젝트 상세 정보 및 기술 스택 조회
        const [projectRows] = await connection.query(`
            SELECT
                p.*,
                GROUP_CONCAT(s.skill_name ORDER BY s.skill_name SEPARATOR ', ') AS used_skills
            FROM projects p
            LEFT JOIN project_skills ps ON p.project_id = ps.project_id
            LEFT JOIN skills s ON ps.skill_id = s.skill_id
            WHERE p.project_id = ?
            GROUP BY p.project_id;
        `, [project_id]);

        let project;
        if (projectRows.length === 0) {
            console.warn(`[DATA WARNING] 프로젝트 ID ${project_id}에 해당하는 데이터를 찾을 수 없습니다. (project: null 처리)`);
            project = null; 
        } else {
            project = { ...projectRows[0] };

            // 프로젝트 이미지 목록 조회
            const [imageRows] = await connection.query(`
                SELECT image_id, image_url, is_main, sort_order 
                FROM project_images 
                WHERE project_id = ? 
                ORDER BY sort_order ASC
            `, [project_id]);

            project.images = imageRows;

            console.log(`[DEBUG] 프로젝트 상세 정보 로딩 성공 (ID: ${project_id})`);
            console.log("프로젝트 데이터 미리보기:", {
                title: project.title, 
                used_skills: project.used_skills, 
                images_count: project.images.length
            });
        }
        
        const user = await exports.getUserInfo();

        res.render('project_detail', { project, user });
        console.log(`[DEBUG] 'project_detail' 뷰 렌더링 요청 완료.`);


    } catch (error) {
        console.error(`[DB ERROR] 프로젝트 상세 정보 조회 중 심각한 오류 발생 (ID: ${project_id}):`, error);
        next(error);
    } finally {
        if (connection) connection.release();
    }
};