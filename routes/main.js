const express = require('express');
const router = express.Router();
const pool = require('../config/db'); 
const portfolioController = require('../controllers/portfolioController');

function groupSkillsByCategory(skillsArray) {
    const groupedSkills = {};
    skillsArray.forEach(skill => {
        const category = skill.category || '기타'; 
        if (!groupedSkills[category]) {
            groupedSkills[category] = [];
        }
        groupedSkills[category].push({
            skill_id: skill.skill_id,
            skill_name: skill.skill_name
        });
    });
    return groupedSkills;
}

// 메인 페이지
router.get('/', async (req, res, next) => {
    let connection;
    try {
        connection = await pool.getConnection();
        
        // 사용자 정보 조회
        const [userRows] = await connection.query("SELECT name, introduction, email, github_url, phone FROM user LIMIT 1");
        const user = userRows[0] || {};
        
        // 프로젝트 목록 조
        const [projectRows] = await connection.query(`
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
                p.image_url,
                p.github_url,
                GROUP_CONCAT(ps.skill_name ORDER BY ps.skill_name SEPARATOR ', ') AS used_skills
            FROM projects p
            LEFT JOIN project_skills ps ON p.project_id = ps.project_id
            GROUP BY p.project_id
            ORDER BY p.end_date DESC;
        `);
        const projects = projectRows;

        // 기술 스택 목록 조회
        const [skillRows] = await connection.query('SELECT skill_id, skill_name, category FROM skills ORDER BY category, skill_name');
        
        const groupedSkills = groupSkillsByCategory(skillRows);
        const skills = groupedSkills;

        // 'index' 뷰
        res.render('index', { user, projects, skills });

    } catch (error) {
        console.error("메인 페이지 데이터 로딩 실패:", error);
        next(error); 
    } finally {
        if (connection) connection.release();
    }
});


// 라우트 경로
router.get('/projects/:projectId', async (req, res, next) => {
    const projectId = req.params.projectId;
    let connection; 

    // 프로젝트 상세 정보 쿼리 (기본 정보)
    const projectDetailQuery = `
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
    p.image_url,
    p.github_url
FROM projects p
WHERE p.project_id = ?;
`;

    // 해당 프로젝트에 사용된 기술 목록 쿼리
    const projectSkillsQuery = `
SELECT
    ps.skill_name
FROM project_skills ps
WHERE ps.project_id = ?
ORDER BY ps.skill_name;
`;
    
    // 프로젝트 이미지 목록을 가져오는 쿼리
    const projectImagesQuery = `
SELECT 
    image_url, 
    is_main 
FROM project_images 
WHERE project_id = ? 
ORDER BY is_main DESC, sort_order ASC;
`;


    try {
        connection = await pool.getConnection();

        // 프로젝트 상세 정보 조회
        const [projectRows] = await connection.query(projectDetailQuery, [projectId]);
        
        if (projectRows.length === 0) {
            return res.status(404).send("프로젝트를 찾을 수 없습니다. (ID: " + projectId + ")");
        }

        const project = projectRows[0];
        
        // 사용된 기술 목록 조회 및 병합
        const [skillsRows] = await connection.query(projectSkillsQuery, [projectId]);
        const usedSkills = skillsRows.map(row => row.skill_name);
        project.used_skills = usedSkills.join(', ');

        // 이미지 목록 조회
        const [imagesRows] = await connection.query(projectImagesQuery, [projectId]);
        project.images = imagesRows;
        // 사용자 정보 조회
        const [userRows] = await connection.query("SELECT name, email, github_url, phone FROM user LIMIT 1");
        const user = userRows[0] || {};
        
        res.render('project_detail', { project, user });

    } catch (error) {
        console.error(`프로젝트 상세 정보 조회 중 오류 발생 (ID: ${projectId}):`, error);
        next(error); 
    } finally {
        if (connection) connection.release();
    }
});

module.exports = router;