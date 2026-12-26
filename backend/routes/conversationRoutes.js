
const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");

const {
  createOrGetConversation,
  getConversations,
  createGroupConversation,
  addGroupMembers,
} = require("../controllers/conversationController");

router.use(protect);

// Get all conversations
router.get("/", getConversations);

// Create or get a one-to-one conversation
router.post("/", createOrGetConversation);

// Create a group conversation
router.post("/group", createGroupConversation);

// Add members to an existing group (admin only)
router.patch("/:conversationId/members", addGroupMembers);

module.exports = router;
