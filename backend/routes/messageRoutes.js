
const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

const {
  sendMessage,
  getMessages,
  markMessagesAsRead,
} = require("../controllers/messageController");

router.use(protect);

// Get messages
router.get("/:conversationId", getMessages);

// Send text or image messages
router.post("/:conversationId", upload.single("image"), sendMessage);

// Mark messages as read
router.patch("/:conversationId/read", markMessagesAsRead);

module.exports = router;
