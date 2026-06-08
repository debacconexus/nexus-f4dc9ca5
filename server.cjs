const express = require('express');
const { Pool } = require('pg');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Initialize database tables
async function initializeDatabase() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS students (
        id SERIAL PRIMARY KEY,
        student_id VARCHAR(20) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        program VARCHAR(100) NOT NULL,
        year INTEGER NOT NULL,
        gpa DECIMAL(3,2),
        enrollment_date DATE DEFAULT CURRENT_DATE,
        status VARCHAR(20) DEFAULT 'active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS faculty (
        id SERIAL PRIMARY KEY,
        faculty_id VARCHAR(20) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        department VARCHAR(100) DEFAULT 'History',
        position VARCHAR(100) NOT NULL,
        specialization TEXT,
        hire_date DATE,
        status VARCHAR(20) DEFAULT 'active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS courses (
        id SERIAL PRIMARY KEY,
        course_code VARCHAR(20) UNIQUE NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        credits INTEGER NOT NULL DEFAULT 3,
        level VARCHAR(20) NOT NULL,
        semester VARCHAR(20) NOT NULL,
        year INTEGER NOT NULL,
        faculty_id INTEGER REFERENCES faculty(id),
        max_enrollment INTEGER DEFAULT 30,
        current_enrollment INTEGER DEFAULT 0,
        status VARCHAR(20) DEFAULT 'active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS enrollments (
        id SERIAL PRIMARY KEY,
        student_id INTEGER REFERENCES students(id),
        course_id INTEGER REFERENCES courses(id),
        enrollment_date DATE DEFAULT CURRENT_DATE,
        grade VARCHAR(5),
        attendance_rate DECIMAL(5,2),
        participation_score INTEGER,
        final_grade DECIMAL(5,2),
        status VARCHAR(20) DEFAULT 'enrolled',
        notes TEXT, -- [IGM-GOVERNED] Academic progress and engagement tracking
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(student_id, course_id)
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS research_projects (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        faculty_id INTEGER REFERENCES faculty(id),
        start_date DATE,
        end_date DATE,
        funding_amount DECIMAL(12,2),
        funding_source VARCHAR(255),
        status VARCHAR(50) DEFAULT 'planning',
        research_area VARCHAR(100),
        methodology TEXT,
        expected_outcomes TEXT,
        notes TEXT, -- [IGM-GOVERNED] Research progress and milestone tracking
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS curriculum_standards (
        id SERIAL PRIMARY KEY,
        standard_code VARCHAR(20) UNIQUE NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        category VARCHAR(100) NOT NULL,
        level VARCHAR(20) NOT NULL,
        requirements TEXT,
        assessment_criteria TEXT,
        learning_outcomes TEXT,
        status VARCHAR(20) DEFAULT 'active',
        effective_date DATE DEFAULT CURRENT_DATE,
        notes TEXT, -- [IGM-GOVERNED] Curriculum development and compliance tracking
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS student_engagement (
        id SERIAL PRIMARY KEY,
        student_id INTEGER REFERENCES students(id),
        engagement_type VARCHAR(100) NOT NULL,
        activity_name VARCHAR(255) NOT NULL,
        description TEXT,
        date DATE NOT NULL,
        duration_hours DECIMAL(5,2),
        impact_score INTEGER CHECK (impact_score >= 1 AND impact_score <= 10),
        supervisor_id INTEGER REFERENCES faculty(id),
        reflection TEXT,
        skills_developed TEXT,
        notes TEXT, -- [IGM-GOVERNED] Engagement quality and development tracking
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS outcome_assessments (
        id SERIAL PRIMARY KEY,
        student_id INTEGER REFERENCES students(id),
        course_id INTEGER REFERENCES courses(id),
        assessment_type VARCHAR(100) NOT NULL,
        assessment_date DATE NOT NULL,
        score DECIMAL(5,2) NOT NULL,
        max_score DECIMAL(5,2) NOT NULL,
        competency_area VARCHAR(100),
        learning_objective VARCHAR(255),
        feedback TEXT,
        improvement_areas TEXT,
        notes TEXT, -- [IGM-GOVERNED] Learning outcome measurement and analysis
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS contacts (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        contact_type VARCHAR(100) DEFAULT 'general',
        status VARCHAR(20) DEFAULT 'new',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('Database tables initialized successfully');
  } catch (error) {
    console.error('Error initializing database:', error);
  }
}

// Student management endpoints
app.get('/api/students', async (req, res) => {
  try {
    const { program, year, status } = req.query;
    let query = 'SELECT * FROM students WHERE 1=1';
    const params = [];
    
    if (program) {
      params.push(program);
      query += ` AND program = $${params.length}`;
    }
    if (year) {
      params.push(year);
      query += ` AND year = $${params.length}`;
    }
    if (status) {
      params.push(status);
      query += ` AND status = $${params.length}`;
    }
    
    query += ' ORDER BY name';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching students:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/students', async (req, res) => {
  try {
    const { student_id, name, email, program, year, gpa, status } = req.body;
    const result = await pool.query(
      'INSERT INTO students (student_id, name, email, program, year, gpa, status) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
      [student_id, name, email, program, year, gpa, status || 'active']
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating student:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.put('/api/students/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { student_id, name, email, program, year, gpa, status } = req.body;
    const result = await pool.query(
      'UPDATE students SET student_id = $1, name = $2, email = $3, program = $4, year = $5, gpa = $6, status = $7 WHERE id = $8 RETURNING *',
      [student_id, name, email, program, year, gpa, status, id]
    );
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating student:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/students/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM students WHERE id = $1', [id]);
    res.json({ message: 'Student deleted successfully' });
  } catch (error) {
    console.error('Error deleting student:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Faculty management endpoints
app.get('/api/faculty', async (req, res) => {
  try {
    const { department, position, status } = req.query;
    let query = 'SELECT * FROM faculty WHERE 1=1';
    const params = [];
    
    if (department) {
      params.push(department);
      query += ` AND department = $${params.length}`;
    }
    if (position) {
      params.push(position);
      query += ` AND position = $${params.length}`;
    }
    if (status) {
      params.push(status);
      query += ` AND status = $${params.length}`;
    }
    
    query += ' ORDER BY name';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching faculty:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/faculty', async (req, res) => {
  try {
    const { faculty_id, name, email, department, position, specialization, hire_date, status } = req.body;
    const result = await pool.query(
      'INSERT INTO faculty (faculty_id, name, email, department, position, specialization, hire_date, status) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
      [faculty_id, name, email, department || 'History', position, specialization, hire_date, status || 'active']
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating faculty:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.put('/api/faculty/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { faculty_id, name, email, department, position, specialization, hire_date, status } = req.body;
    const result = await pool.query(
      'UPDATE faculty SET faculty_id = $1, name = $2, email = $3, department = $4, position = $5, specialization = $6, hire_date = $7, status = $8 WHERE id = $9 RETURNING *',
      [faculty_id, name, email, department, position, specialization, hire_date, status, id]
    );
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating faculty:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/faculty/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM faculty WHERE id = $1', [id]);
    res.json({ message: 'Faculty deleted successfully' });
  } catch (error) {
    console.error('Error deleting faculty:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Course management endpoints
app.get('/api/courses', async (req, res) => {
  try {
    const { level, semester, year, faculty_id } = req.query;
    let query = `
      SELECT c.*, f.name as faculty_name 
      FROM courses c 
      LEFT JOIN faculty f ON c.faculty_id = f.id 
      WHERE 1=1
    `;
    const params = [];
    
    if (level) {
      params.push(level);
      query += ` AND c.level = $${params.length}`;
    }
    if (semester) {
      params.push(semester);
      query += ` AND c.semester = $${params.length}`;
    }
    if (year) {
      params.push(year);
      query += ` AND c.year = $${params.length}`;
    }
    if (faculty_id) {
      params.push(faculty_id);
      query += ` AND c.faculty_id = $${params.length}`;
    }
    
    query += ' ORDER BY c.course_code';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching courses:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/courses', async (req, res) => {
  try {
    const { course_code, title, description, credits, level, semester, year, faculty_id, max_enrollment, status } = req.body;
    const result = await pool.query(
      'INSERT INTO courses (course_code, title, description, credits, level, semester, year, faculty_id, max_enrollment, status) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *',
      [course_code, title, description, credits || 3, level, semester, year, faculty_id, max_enrollment || 30, status || 'active']
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating course:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.put('/api/courses/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { course_code, title, description, credits, level, semester, year, faculty_id, max_enrollment, status } = req.body;
    const result = await pool.query(
      'UPDATE courses SET course_code = $1, title = $2, description = $3, credits = $4, level = $5, semester = $6, year = $7, faculty_id = $8, max_enrollment = $9, status = $10 WHERE id = $11 RETURNING *',
      [course_code, title, description, credits, level, semester, year, faculty_id, max_enrollment, status, id]
    );
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating course:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/courses/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM courses WHERE id = $1', [id]);
    res.json({ message: 'Course deleted successfully' });
  } catch (error) {
    console.error('Error deleting course:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Student enrollment endpoints
app.get('/api/enrollments', async (req, res) => {
  try {
    const { student_id, course_id, status } = req.query;
    let query = `
      SELECT e.*, s.name as student_name, s.student_id as student_number, 
             c.course_code, c.title as course_title
      FROM enrollments e
      JOIN students s ON e.student_id = s.id
      JOIN courses c ON e.course_id = c.id
      WHERE 1=1
    `;
    const params = [];
    
    if (student_id) {
      params.push(student_id);
      query += ` AND e.student_id = $${params.length}`;
    }
    if (course_id) {
      params.push(course_id);
      query += ` AND e.course_id = $${params.length}`;
    }
    if (status) {
      params.push(status);
      query += ` AND e.status = $${params.length}`;
    }
    
    query += ' ORDER BY e.enrollment_date DESC';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching enrollments:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/enrollments', async (req, res) => {
  try {
    const { student_id, course_id, grade, attendance_rate, participation_score, final_grade, notes } = req.body;
    const result = await pool.query(
      'INSERT INTO enrollments (student_id, course_id, grade, attendance_rate, participation_score, final_grade, notes) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
      [student_id, course_id, grade, attendance_rate, participation_score, final_grade, notes]
    );
    
    // Update course enrollment count
    await pool.query(
      'UPDATE courses SET current_enrollment = current_enrollment + 1 WHERE id = $1',
      [course_id]
    );
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating enrollment:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.put('/api/enrollments/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { grade, attendance_rate, participation_score, final_grade, status, notes } = req.body;
    const result = await pool.query(
      'UPDATE enrollments SET grade = $1, attendance_rate = $2, participation_score = $3, final_grade = $4, status = $5, notes = $6 WHERE id = $7 RETURNING *',
      [grade, attendance_rate, participation_score, final_grade, status, notes, id]
    );
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating enrollment:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/enrollments/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Get course_id before deletion
    const enrollmentResult = await pool.query('SELECT course_id FROM enrollments WHERE id = $1', [id]);
    const course_id = enrollmentResult.rows[0]?.course_id;
    
    await pool.query('DELETE FROM enrollments WHERE id = $1', [id]);
    
    // Update course enrollment count
    if (course_id) {
      await pool.query(
        'UPDATE courses SET current_enrollment = current_enrollment - 1 WHERE id = $1 AND current_enrollment > 0',
        [course_id]
      );
    }
    
    res.json({ message: 'Enrollment deleted successfully' });
  } catch (error) {
    console.error('Error deleting enrollment:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Research project endpoints
app.get('/api/research-projects', async (req, res) => {
  try {
    const { faculty_id, status, research_area } = req.query;
    let query = `
      SELECT rp.*, f.name as faculty_name 
      FROM research_projects rp
      LEFT JOIN faculty f ON rp.faculty_id = f.id
      WHERE 1=1
    `;
    const params = [];
    
    if (faculty_id) {
      params.push(faculty_id);
      query += ` AND rp.faculty_id = $${params.length}`;
    }
    if (status) {
      params.push(status);
      query += ` AND rp.status = $${params.length}`;
    }
    if (research_area) {
      params.push(research_area);
      query += ` AND rp.research_area = $${params.length}`;
    }
    
    query += ' ORDER BY rp.start_date DESC';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching research projects:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/research-projects', async (req, res) => {
  try {
    const { title, description, faculty_id, start_date, end_date, funding_amount, funding_source, status, research_area, methodology, expected_outcomes, notes } = req.body;
    const result = await pool.query(
      'INSERT INTO research_projects (title, description, faculty_id, start_date, end_date, funding_amount, funding_source, status, research_area, methodology, expected_outcomes, notes) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *',
      [title, description, faculty_id, start_date, end_date, funding_amount, funding_source, status || 'planning', research_area, methodology, expected_outcomes, notes]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating research project:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.put('/api/research-projects/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, faculty_id, start_date, end_date, funding_amount, funding_source, status, research_area, methodology, expected_outcomes, notes } = req.body;
    const result = await pool.query(
      'UPDATE research_projects SET title = $1, description = $2, faculty_id = $3, start_date = $4, end_date = $5, funding_amount = $6, funding_source = $7, status = $8, research_area = $9, methodology = $10, expected_outcomes = $11, notes = $12 WHERE id = $13 RETURNING *',
      [title, description, faculty_id, start_date, end_date, funding_amount, funding_source, status, research_area, methodology, expected_outcomes, notes, id]
    );
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating research project:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/research-projects/:id', async (req, res) => {
  try {
});

}
