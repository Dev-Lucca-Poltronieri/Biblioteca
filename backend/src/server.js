const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { z } = require('zod');

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key-libmanager';

// Conexão com o banco (Railway ou Localhost)
const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'libmanager',
    port: process.env.DB_PORT || 3306,
    waitForConnections: true,
    connectionLimit: 10
});

// Middleware de autenticação JWT
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Acesso negado' });

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: 'Sessão expirada' });
        req.user = user;
        next();
    });
};

// ================= VALIDAÇÕES COM ZOD =================
const loginSchema = z.object({
    email: z.string().email('E-mail inválido'),
    password: z.string().min(6, 'A senha deve ter no mínimo 6 caracteres')
});

const bookSchema = z.object({
    title: z.string().min(1, 'Título obrigatório'),
    author: z.string().min(1, 'Autor obrigatório'),
    category: z.string().min(1, 'Selecione uma categoria'),
    publication_year: z.number().int().min(1500).max(new Date().getFullYear())
});

const readerSchema = z.object({
    name: z.string().min(3, 'Nome completo obrigatório'),
    cpf: z.string().regex(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/, 'CPF inválido (000.000.000-00)'),
    email: z.string().email('E-mail inválido'),
    phone: z.string().min(10, 'Telefone inválido')
});

// ================= ROTAS DO SISTEMA =================

// 1. Rota de Login
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = loginSchema.parse(req.body);
        const [rows] = await db.query('SELECT * FROM librarians WHERE email = ?', [email]);
        
        if (rows.length === 0) return res.status(401).json({ error: 'Usuário ou senha incorretos' });
        
        const validPassword = await bcrypt.compare(password, rows[0].password);
        if (!validPassword) return res.status(401).json({ error: 'Usuário ou senha incorretos' });

        const token = jwt.sign({ id: rows[0].id, email: rows[0].email }, JWT_SECRET, { expiresIn: '2h' });
        res.json({ token });
    } catch (err) {
        res.status(400).json({ error: err.errors ? err.errors[0].message : err.message });
    }
});

// 2. Dashboard - Listar Livros e Contagem
app.get('/api/books', authenticateToken, async (req, res) => {
    try {
        const [books] = await db.query('SELECT * FROM books ORDER BY id DESC');
        const [[{ total }]] = await db.query('SELECT COUNT(*) as total FROM books');
        res.json({ books, total });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 3. Cadastrar Novo Livro
app.post('/api/books', authenticateToken, async (req, res) => {
    try {
        const { title, author, category, publication_year } = bookSchema.parse(req.body);
        await db.query(
            'INSERT INTO books (title, author, category, publication_year) VALUES (?, ?, ?, ?)',
            [title, author, category, publication_year]
        );
        res.status(201).json({ message: 'Livro cadastrado com sucesso!' });
    } catch (err) {
        res.status(400).json({ error: err.errors ? err.errors[0].message : err.message });
    }
});

// 4. Cadastrar Novo Leitor
app.post('/api/readers', authenticateToken, async (req, res) => {
    try {
        const { name, cpf, email, phone } = readerSchema.parse(req.body);
        
        // Validação de integridade: CPF único
        const [existing] = await db.query('SELECT id FROM readers WHERE cpf = ? OR email = ?', [cpf, email]);
        if (existing.length > 0) return res.status(400).json({ error: 'CPF ou E-mail já cadastrado.' });

        await db.query(
            'INSERT INTO readers (name, cpf, email, phone) VALUES (?, ?, ?, ?)',
            [name, cpf, email, phone]
        );
        res.status(201).json({ message: 'Leitor cadastrado com sucesso!' });
    } catch (err) {
        res.status(400).json({ error: err.errors ? err.errors[0].message : err.message });
    }
});

// 5. Gestão de Empréstimos (Uso de INNER JOIN Relacional)
app.get('/api/loans', authenticateToken, async (req, res) => {
    try {
        const query = `
            SELECT 
                loans.id,
                readers.name AS reader_name,
                books.title AS book_title,
                DATE_FORMAT(loans.loan_date, '%Y-%m-%d') AS loan_date,
                DATE_FORMAT(loans.return_date, '%Y-%m-%d') AS return_date
            FROM loans
            INNER JOIN readers ON loans.reader_id = readers.id
            INNER JOIN books ON loans.book_id = books.id
            WHERE loans.returned_at IS NULL
            ORDER BY loans.id DESC
        `;
        const [loans] = await db.query(query);
        res.json(loans);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 6. Criar Empréstimo
app.post('/api/loans', authenticateToken, async (req, res) => {
    const { reader_id, book_id } = req.body;
    try {
        const loan_date = new Date();
        const return_date = new Date();
        return_date.setDate(loan_date.getDate() + 30); // 30 dias de prazo fixo

        await db.query('START TRANSACTION');
        await db.query('INSERT INTO loans (reader_id, book_id, loan_date, return_date) VALUES (?, ?, ?, ?)', [reader_id, book_id, loan_date, return_date]);
        await db.query('UPDATE books SET status = "Emprestado" WHERE id = ?', [book_id]);
        await db.query('COMMIT');

        res.json({ message: 'Empréstimo registrado!' });
    } catch (err) {
        await db.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    }
});

// 7. Devolver Livro
app.post('/api/loans/:id/return', authenticateToken, async (req, res) => {
    const { id } = req.params;
    try {
        const [[loan]] = await db.query('SELECT book_id FROM loans WHERE id = ?', [id]);
        if (!loan) return res.status(404).json({ error: 'Empréstimo não encontrado' });

        await db.query('START TRANSACTION');
        await db.query('UPDATE loans SET returned_at = NOW() WHERE id = ?', [id]);
        await db.query('UPDATE books SET status = "Disponivel" WHERE id = ?', [loan.book_id]);
        await db.query('COMMIT');

        res.json({ message: 'Livro devolvido com sucesso!' });
    } catch (err) {
        await db.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`));