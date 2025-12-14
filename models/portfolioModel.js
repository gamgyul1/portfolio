const pool = require('../config/db');

const modelFunctions = {
    // 사용자 정보 조회
    getUserInfo: async () => {
        try {
            const [rows] = await pool.query(`SELECT name, email, github_url, introduction, phone FROM User LIMIT 1`);
            return rows[0];
        } catch (err) {
            console.error("Error fetching user info:", err);
            throw new Error("사용자 정보를 불러오는데 실패했습니다. (DB 연결 확인 필요)");
        }
    },

    // 모든 프로젝트 목록 조회
    getAllProjects: async () => {
        const sql = `
            SELECT
                p.project_id AS project_id, p.title, p.summary, p.end_date, p.github_url,
                GROUP_CONCAT(S.skill_name SEPARATOR ', ') AS used_skills
            FROM Projects p
            LEFT JOIN Project_Skills PS ON p.project_id = PS.project_id
            LEFT JOIN Skills S ON PS.skill_id = S.skill_id
            GROUP BY p.project_id
            ORDER BY p.end_date DESC;
        `;
        try {
            const [rows] = await pool.query(sql);
            return rows;
        } catch (err) {
            console.error("Error fetching all projects:", err);
            throw new Error("프로젝트 목록을 불러오는데 실패했습니다.");
        }
    },

    // 모든 기술 스택 목록 조회
    getAllSkills: async () => {
        try {
            const [rows] = await pool.query('SELECT skill_id, skill_name, category FROM Skills ORDER BY category, skill_name');
            return rows;
        } catch (err) {
            console.error("Error fetching all skills:", err);
            throw new Error("기술 스택 목록을 불러오는데 실패했습니다.");
        }
    },
    
    // 프로젝트 ID로 상세 정보 조회
    getProjectById: async (projectId) => {
        const sql = `
            SELECT 
                p.*,
                GROUP_CONCAT(S.skill_name SEPARATOR ', ') AS used_skills
            FROM Projects p
            LEFT JOIN Project_Skills PS ON p.project_id = PS.project_id
            LEFT JOIN Skills S ON PS.skill_id = S.skill_id
            WHERE p.project_id = ?
            GROUP BY p.project_id;
        `;
        try {
            const [rows] = await pool.query(sql, [projectId]);
            return rows[0];
        } catch (err) {
            console.error("Error fetching project by ID:", err);
            throw new Error(`ID ${projectId} 프로젝트를 불러오는 데 실패했습니다.`);
        }
    },

    // 프로젝트에 연결된 기술 ID 목록 조회
    getSkillsByProjectId: async (projectId) => {
        try {
            const [rows] = await pool.query(
                'SELECT skill_id FROM Project_Skills WHERE project_id = ?', 
                [projectId]
            );
            return rows.map(row => row.skill_id);
        } catch (err) {
            console.error("Error fetching skills by project ID:", err);
            throw new Error("프로젝트 기술 ID를 불러오는 데 실패했습니다.");
        }
    },

    // 새 프로젝트 추가
    addProject: async (projectData, skillIds) => {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            const projectSql = 'INSERT INTO Projects (title, summary, description, start_date, end_date, is_team, role, demo_url, github_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)';
            const [projectResult] = await conn.query(projectSql, [
                projectData.title,
                projectData.summary,
                projectData.description,
                projectData.start_date || null,
                projectData.end_date || null,
                projectData.is_team ? 1 : 0,
                projectData.role || null,
                projectData.demo_url || null,
                projectData.github_url
            ]);
            const newProjectId = projectResult.insertId;

            if (skillIds && (Array.isArray(skillIds) && skillIds.length > 0) || (!Array.isArray(skillIds) && skillIds)) {
                const skillsArray = Array.isArray(skillIds) ? skillIds : [skillIds];
                const skillValues = skillsArray.map(skillId => [newProjectId, skillId]);
                
                const skillSql = 'INSERT INTO Project_Skills (project_id, skill_id) VALUES ?';
                await conn.query(skillSql, [skillValues]);
            }

            await conn.commit();
            conn.release();
            return newProjectId; 

        } catch (error) {
            await conn.rollback();
            conn.release();
            console.error("Error adding new project:", error);
            throw new Error("새 프로젝트 추가에 실패했습니다.");
        }
    },

    // 프로젝트 수정
    updateProject: async (projectId, projectData, skillIds) => {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            const projectSql = `
                UPDATE Projects SET 
                    title = ?, summary = ?, description = ?, 
                    start_date = ?, end_date = ?, is_team = ?, 
                    role = ?, demo_url = ?, github_url = ?
                WHERE project_id = ?
            `;
            await conn.query(projectSql, [
                projectData.title,
                projectData.summary,
                projectData.description,
                projectData.start_date || null,
                projectData.end_date || null,
                projectData.is_team ? 1 : 0,
                projectData.role || null,
                projectData.demo_url || null,
                projectData.github_url,
                projectId
            ]);

            await conn.query('DELETE FROM Project_Skills WHERE project_id = ?', [projectId]);

            if (skillIds && (Array.isArray(skillIds) && skillIds.length > 0) || (!Array.isArray(skillIds) && skillIds)) {
                const skillsArray = Array.isArray(skillIds) ? skillIds : [skillIds];
                const skillValues = skillsArray.map(skillId => [projectId, skillId]);
                
                const skillSql = 'INSERT INTO Project_Skills (project_id, skill_id) VALUES ?';
                await conn.query(skillSql, [skillValues]);
            }

            await conn.commit();
            conn.release();

        } catch (error) {
            await conn.rollback();
            conn.release();
            console.error("Error updating project:", error);
            throw new Error("프로젝트 업데이트에 실패했습니다.");
        }
    },

    // 프로젝트 삭제
    deleteProjectAndSkills: async (projectId) => {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            await conn.query('DELETE FROM Project_Skills WHERE project_id = ?', [projectId]);

            const [result] = await conn.query('DELETE FROM Projects WHERE project_id = ?', [projectId]);

            await conn.commit();
            conn.release();
            return result;

        } catch (error) {
            await conn.rollback();
            conn.release();
            console.error("Error deleting project:", error);
            throw new Error("프로젝트 삭제에 실패했습니다.");
        }
    },
    
    // 새 기술 스택 추가
    addSkill: async (skillName, category) => {
        const sql = 'INSERT INTO Skills (skill_name, category) VALUES (?, ?)';
        try {
            const [result] = await pool.query(sql, [skillName, category]);
            return result.insertId;
        } catch (err) {
            if (err.code === 'ER_DUP_ENTRY') {
                throw new Error("이미 존재하는 기술 스택 이름입니다.");
            }
            console.error("Error adding skill:", err);
            throw new Error("기술 스택 추가에 실패했습니다.");
        }
    },

    //기술 스택 삭제
    deleteSkill: async (skillId) => {
        const conn = await pool.getConnection();
        try {
            await conn.query('DELETE FROM Project_Skills WHERE skill_id = ?', [skillId]);
            
            const [result] = await conn.query('DELETE FROM Skills WHERE skill_id = ?', [skillId]);
            conn.release();
            return result;
        } catch (err) {
            conn.release();
            console.error("Error deleting skill:", err);
            throw new Error("기술 스택 삭제에 실패했습니다.");
        }
    }
}; 

module.exports = modelFunctions;