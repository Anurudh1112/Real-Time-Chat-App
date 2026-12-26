
const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");
const { searchUsers } = require("../controllers/conversationController");

router.get("/search", protect, searchUsers);

module.exports = router;
