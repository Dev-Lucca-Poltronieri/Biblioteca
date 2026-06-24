CREATE DATABASE IF NOT EXISTS libmanager;
USE libmanager;

-- 1. Tabela de Bibliotecários (Login)
CREATE TABLE IF NOT EXISTS librarians (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabela de Livros
CREATE TABLE IF NOT EXISTS books (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    author VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    publication_year INT NOT NULL,
    status ENUM('Disponivel', 'Emprestado') DEFAULT 'Disponivel',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Tabela de Leitores
CREATE TABLE IF NOT EXISTS readers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    cpf VARCHAR(14) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(15) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Tabela de Empréstimos (Relacionamento N:M reduzido para 1:N no histórico)
CREATE TABLE IF NOT EXISTS loans (
    id INT AUTO_INCREMENT PRIMARY KEY,
    reader_id INT NOT NULL,
    book_id INT NOT NULL,
    loan_date DATE NOT NULL,
    return_date DATE NOT NULL,
    returned_at DATE NULL,
    FOREIGN KEY (reader_id) REFERENCES readers(id) ON DELETE CASCADE,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

-- Inserir um usuário padrão para você conseguir logar de primeira
-- Senha padrão criptografada correspondente a: "senha123"
INSERT INTO librarians (email, password) 
VALUES ('bibliotecario@biblioteca.com', '$2b$10$X7mK8Z3zRyeZ8jV1gPZ6UuUeZpE9P3uT3gDFAWqE3KxU5L0s1GxeC')
ON DUPLICATE KEY UPDATE email=email;