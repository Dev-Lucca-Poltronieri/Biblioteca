const express = require('express')

const db = require('../controllers/bookControll')

const app = express();
app.use(express.json());

app.get('/getBooks', db.getBooks)

app.listen(3000, () => console.log('🚀 Servidor rodando na porta 3000'));