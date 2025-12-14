const db = require('../config/db');
const path = require('path');
const fs = require('fs');

// 프로젝트 이미지 목록 조회
const getProjectImages = async (projectId, dbConnection = db) => {
    const [images] = await dbConnection.query(
        'SELECT image_id, image_url, is_main, sort_order FROM project_images WHERE project_id = ? ORDER BY sort_order ASC',
        [projectId]
    );
    return images;
};

//파일 삭제
const deleteFile = (filePath) => {
    try {
        const fullPath = path.join(__dirname, '..', 'public', filePath);
        if (fs.existsSync(fullPath)) {
            fs.unlinkSync(fullPath);
            console.log(`[File Delete Success] Deleted: ${fullPath}`);
        } else {
            console.log(`[File Delete Warning] File not found: ${fullPath}`);
        }
    } catch (error) {
        console.error(`[File Delete Error] Failed to delete file ${filePath}:`, error);
    }
};

// 프로젝트 추가/수정 폼 렌더링

exports.renderAddProjectForm = async (req, res) => {
    const projectId = req.params.project_id;
    
    let connection;
    let project = { 
        project_id: null, 
        title: '', 
        summary: '', 
        description: '', 
        start_date: '', 
        end_date: '', 
        is_team: 0, 
        role: '', 
        demo_url: '', 
        github_url: '', 
        images: [] 
    };
    let selectedSkillIds = [];
    let pageTitle = '새 프로젝트 추가';

    try {
        connection = await db.getConnection();

        if (projectId) {
            pageTitle = '프로젝트 수정';

            //  프로젝트 상세 정보 조회
            const [projectRows] = await connection.query('SELECT * FROM projects WHERE project_id = ?', [projectId]);
            if (projectRows.length > 0) {
                project = projectRows[0];

                if (project.start_date instanceof Date) {
                    project.start_date = project.start_date.toISOString().split('T')[0];
                }
                if (project.end_date instanceof Date) {
                    project.end_date = project.end_date.toISOString().split('T')[0];
                }
                
                // 사용된 기술 스택 ID 목록 조회
                const [selectedSkills] = await connection.query('SELECT skill_id FROM project_skills WHERE project_id = ?', [projectId]);
                selectedSkillIds = selectedSkills.map(s => s.skill_id);
                
                // 프로젝트 이미지 목록 조회
                project.images = await getProjectImages(projectId, connection);
                
            } else {
                req.flash('error', '존재하지 않는 프로젝트 ID입니다.');
                return res.redirect('/admin');
            }
        }
        
        // 전체 기술 스택 목록 조회 (추가/수정 모드 공통)
        const [skills] = await connection.query(`
            SELECT 
                skill_id, 
                skill_name, 
                category AS category 
            FROM skills 
            ORDER BY category, skill_name
        `);

        const flashMessages = {
            error: req.flash('error'),
            success: req.flash('success')
        };
        
        res.render('admin/add_project', { 
            pageTitle: pageTitle,
            project: project, 
            skills: skills,
            selectedSkillIds: selectedSkillIds,
            messages: flashMessages
        });

    } catch (error) {
        console.error('Error rendering add/edit project form:', error);
        res.status(500).send('서버 오류: 프로젝트 폼을 로드할 수 없습니다.');
    } finally {
        if (connection) connection.release();
    }
};

exports.addProject = async (req, res) => {
    const { title, summary, description, start_date, end_date, is_team, role, demo_url, github_url, skills, main_image_id } = req.body;
    const uploadedFiles = req.files;
    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        // 프로젝트 테이블에 데이터 삽입
        const [projectResult] = await connection.query(
            'INSERT INTO projects (title, summary, description, start_date, end_date, is_team, role, demo_url, github_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [title, summary, description, start_date, end_date, is_team === 'on' ? 1 : 0, role, demo_url, github_url]
        );
        const newProjectId = projectResult.insertId;

        // 프로젝트 스킬 연결
        const skillArray = Array.isArray(skills) ? skills : (skills ? [skills] : []);
        for (const skillId of skillArray) {
            await connection.query('INSERT INTO project_skills (project_id, skill_id) VALUES (?, ?)', [newProjectId, skillId]);
        }

        // 프로젝트 이미지 삽입
        let mainImageId = main_image_id;

        if (uploadedFiles && uploadedFiles.length > 0) {
            let sortOrder = 0;
            const insertPromises = uploadedFiles.map(file => {
                const isMain = (sortOrder === 0) ? 1 : 0;
                sortOrder++;
                const imageUrl = '/uploads/' + file.filename;
                return connection.query(
                    'INSERT INTO project_images (project_id, image_url, is_main, sort_order) VALUES (?, ?, ?, ?)',
                    [newProjectId, imageUrl, isMain, sortOrder]
                );
            });
            await Promise.all(insertPromises);

            if (!mainImageId) {
                const [firstImage] = await connection.query(
                    'SELECT image_id FROM project_images WHERE project_id = ? ORDER BY sort_order ASC LIMIT 1',
                    [newProjectId]
                );
                if (firstImage.length > 0) {
                    mainImageId = firstImage[0].image_id;
                }
            }
        }
        
        // 최종 메인 이미지 업데이트
        if (mainImageId) {
            await connection.query('UPDATE project_images SET is_main = 0 WHERE project_id = ?', [newProjectId]);
            await connection.query('UPDATE project_images SET is_main = 1 WHERE project_id = ? AND image_id = ?', [newProjectId, mainImageId]);
        }

        await connection.commit();
        req.flash('success', `🎉 프로젝트 '${title}'이(가) 성공적으로 추가되었습니다.`);
        res.redirect('/admin');

    } catch (error) {
        console.error('Error adding new project:', error);
        
        if (connection) await connection.rollback();

        if (uploadedFiles) {
            uploadedFiles.forEach(file => {
                deleteFile('/uploads/' + file.filename);
            });
        }
        
        req.flash('error', '프로젝트 추가 중 오류가 발생했습니다.');
        res.redirect('/admin/projects/add');
    } finally {
        if (connection) connection.release();
    }
};

exports.editProject = async (req, res) => {
    const projectId = req.params.project_id;
    const { title, summary, description, start_date, end_date, is_team, role, demo_url, github_url, skills, main_image_id, existing_images_order, deleted_image_ids } = req.body;
    const uploadedFiles = req.files;
    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        // 프로젝트 테이블 업데이트
        await connection.query(
            'UPDATE projects SET title = ?, summary = ?, description = ?, start_date = ?, end_date = ?, is_team = ?, role = ?, demo_url = ?, github_url = ? WHERE project_id = ?',
            [title, summary, description, start_date, end_date, is_team === 'on' ? 1 : 0, role, demo_url, github_url, projectId]
        );

        // 프로젝트 스킬 업데이트
        await connection.query('DELETE FROM project_skills WHERE project_id = ?', [projectId]);
        const skillArray = Array.isArray(skills) ? skills : (skills ? [skills] : []);
        for (const skillId of skillArray) {
            await connection.query('INSERT INTO project_skills (project_id, skill_id) VALUES (?, ?)', [projectId, skillId]);
        }

        // 이미지 삭제 처리
        if (deleted_image_ids) {
            const idsToDelete = Array.isArray(deleted_image_ids) ? deleted_image_ids : [deleted_image_ids];

            const [imageUrls] = await connection.query('SELECT image_url FROM project_images WHERE image_id IN (?)', [idsToDelete]);

            await connection.query('DELETE FROM project_images WHERE image_id IN (?)', [idsToDelete]);

            imageUrls.forEach(row => {
                deleteFile(row.image_url);
            });
        }

        // 새 이미지 삽입
        const newImageIds = [];
        if (uploadedFiles && uploadedFiles.length > 0) {
            const insertPromises = uploadedFiles.map(file => {
                const imageUrl = '/uploads/' + file.filename;
                return connection.query(
                    'INSERT INTO project_images (project_id, image_url, is_main, sort_order) VALUES (?, ?, 0, 999)',
                    [projectId, imageUrl]
                ).then(([result]) => {
                    newImageIds.push(result.insertId);
                });
            });
            await Promise.all(insertPromises);
        }

        // 이미지 정렬 순서 및 메인 이미지 업데이트
        const allImageIds = (existing_images_order ? existing_images_order.split(',') : []).concat(newImageIds);
        
        await connection.query('UPDATE project_images SET is_main = 0, sort_order = 999 WHERE project_id = ?', [projectId]);

        let sortOrder = 0;
        for (const imageIdStr of allImageIds) {
            const imageId = parseInt(imageIdStr);
            if (isNaN(imageId)) continue;

            const isMain = (main_image_id && parseInt(main_image_id) === imageId) ? 1 : 0;
            
            await connection.query('UPDATE project_images SET is_main = ?, sort_order = ? WHERE image_id = ?', [isMain, sortOrder++, imageId]);
        }

        if (!main_image_id || !allImageIds.map(id => parseInt(id)).includes(parseInt(main_image_id))) {
             const [firstImage] = await connection.query(
                'SELECT image_id FROM project_images WHERE project_id = ? ORDER BY sort_order ASC LIMIT 1',
                [projectId]
            );
            if (firstImage.length > 0) {
                await connection.query('UPDATE project_images SET is_main = 1 WHERE image_id = ?', [firstImage[0].image_id]);
            }
        }

        await connection.commit();
        req.flash('success', ` 프로젝트 '${title}'이(가) 성공적으로 수정되었습니다.`);
        res.redirect('/admin');

    } catch (error) {
        console.error('Error editing project:', error);
        
        if (connection) await connection.rollback();

        if (uploadedFiles) {
            uploadedFiles.forEach(file => {
                deleteFile('/uploads/' + file.filename);
            });
        }

        req.flash('error', '프로젝트 수정 중 오류가 발생했습니다.');
        res.redirect(`/admin/projects/edit/${projectId}`);
    } finally {
        if (connection) connection.release();
    }
};

exports.deleteProject = async (req, res) => {
    const { project_id } = req.body;
    const projectId = parseInt(project_id);
    let connection;

    if (isNaN(projectId)) {
        req.flash('error', '유효하지 않은 프로젝트 ID입니다.');
        return res.redirect('/admin');
    }

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        // 관련 이미지 파일 경로 조회
        const [imageRows] = await connection.query('SELECT image_url FROM project_images WHERE project_id = ?', [projectId]);

        // 프로젝트 이름 조회
        const [projectRows] = await connection.query('SELECT title FROM projects WHERE project_id = ?', [projectId]);
        const projectTitle = projectRows.length > 0 ? projectRows[0].title : '알 수 없는 프로젝트';

        // DB 데이터 삭제
        await connection.query('DELETE FROM project_images WHERE project_id = ?', [projectId]);
        await connection.query('DELETE FROM project_skills WHERE project_id = ?', [projectId]);
        await connection.query('DELETE FROM projects WHERE project_id = ?', [projectId]);

        await connection.commit();

        // 이미지 파일 삭제
        imageRows.forEach(row => {
            deleteFile(row.image_url);
        });

        req.flash('success', `🗑️ 프로젝트 '${projectTitle}'이(가) 성공적으로 삭제되었습니다.`);
        res.redirect('/admin');

    } catch (error) {
        console.error('Error deleting project:', error);
        if (connection) await connection.rollback();
        req.flash('error', '프로젝트 삭제 중 오류가 발생했습니다.');
        res.redirect('/admin');
    } finally {
        if (connection) connection.release();
    }
};


// 대시보드 및 기술 스택 관리 (기존 유지)

exports.renderDashboard = async (req, res) => {
    let connection;
    try {
        connection = await db.getConnection();
        
        // 프로젝트 목록 조회
        const [projects] = await connection.query(`
            SELECT
                p.project_id, 
                p.title, 
                p.summary, 
                p.end_date,
                GROUP_CONCAT(S.skill_name SEPARATOR ', ') AS used_skills
            FROM Projects p
            LEFT JOIN Project_Skills PS ON p.project_id = PS.project_id
            LEFT JOIN Skills S ON PS.skill_id = S.skill_id
            GROUP BY p.project_id
            ORDER BY p.end_date DESC
        `);

        // 기술 스택 목록 조회
        const [skills] = await connection.query(`
            SELECT skill_id, skill_name, category
            FROM skills
            ORDER BY category, skill_name
        `);

        const flashMessages = {
            error: req.flash('error'),
            success: req.flash('success')
        };
        
        res.render('admin/dashboard', { 
            pageTitle: '관리자 대시보드', 
            projects: projects,
            skills: skills,
            messages: flashMessages
        });

    } catch (error) {
        console.error('Error rendering admin dashboard:', error);
        res.status(500).send('서버 오류: 대시보드를 로드할 수 없습니다.');
    } finally {
        if (connection) connection.release();
    }
};

exports.addSkill = async (req, res) => {
    const { skill_name, category } = req.body;
    let connection;

    try {
        if (!skill_name || !category) {
            req.flash('error', '기술 스택 이름과 카테고리를 모두 입력해야 합니다.');
            return res.redirect('/admin');
        }

        connection = await db.getConnection();
        
        const [existing] = await connection.query('SELECT skill_id FROM skills WHERE skill_name = ?', [skill_name]);
        if (existing.length > 0) {
            req.flash('error', `오류: 기술 스택 '${skill_name}'은(는) 이미 존재합니다.`);
            return res.redirect('/admin');
        }

        await connection.query('INSERT INTO skills (skill_name, category) VALUES (?, ?)', [skill_name, category]);

        req.flash('success', ` 기술 스택 '${skill_name}'이(가) 성공적으로 추가되었습니다.`);
        res.redirect('/admin');
        
    } catch (error) {
        console.error('Error adding new skill:', error);
        if (error.code === 'ER_DUP_ENTRY') {
            req.flash('error', `오류: 기술 스택 '${skill_name}'은(는) 이미 존재합니다.`);
        } else {
            req.flash('error', '기술 스택 추가 중 오류가 발생했습니다.');
        }
        res.redirect('/admin');
    } finally {
        if (connection) connection.release();
    }
};

exports.deleteSkill = async (req, res) => {
    const { skill_id } = req.body;
    const skillId = parseInt(skill_id);
    let connection;

    try {
        connection = await db.getConnection();
        
        const [skillRows] = await connection.query('SELECT skill_name FROM skills WHERE skill_id = ?', [skillId]);
        const skillName = skillRows.length > 0 ? skillRows[0].skill_name : '알 수 없는 기술';

        await connection.query('DELETE FROM project_skills WHERE skill_id = ?', [skillId]);
        
        await connection.query('DELETE FROM skills WHERE skill_id = ?', [skillId]);
        
        req.flash('success', ` 기술 스택 '${skillName}'이(가) 성공적으로 삭제되었습니다.`);
        res.redirect('/admin');

    } catch (error) {
        console.error('Error deleting skill:', error);
        req.flash('error', '기술 스택 삭제 중 오류가 발생했습니다.');
        res.redirect('/admin');
    } finally {
        if (connection) connection.release();
    }
};