const db = require('../config/connection');

exports.liatarLivros = async (req, res) => {
    try {
        const [rows] = await db.query(
            "SELECT * FROM livros"
        );
        res.json(rows)
    } catch (error) {
        res.status(500).json({
            erro: error.message
        })
    }
}