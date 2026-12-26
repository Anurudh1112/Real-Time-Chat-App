
const mongoose = require("mongoose");
const User = require("../models/User");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");

// Populate conversation details consistently.
const populateConversation = (query) =>
  query
    .populate("members", "name email avatar bio lastSeen")
    .populate("groupAdmin", "name email avatar")
    .populate({
      path: "lastMessage",
      populate: { path: "sender", select: "name avatar" },
    });

// Search users
const searchUsers = async (req, res) => {
  try {
    const search = (req.query.search || "").trim();

    if (!search) {
      return res.status(200).json({ success: true, users: [] });
    }

    const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const users = await User.find({
      _id: { $ne: req.user._id },
      $or: [
        { name: { $regex: safeSearch, $options: "i" } },
        { email: { $regex: safeSearch, $options: "i" } },
      ],
    })
      .select("name email avatar bio lastSeen")
      .limit(20);

    res.status(200).json({ success: true, users });
  } catch (error) {
    console.error("User Search Error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to search users",
    });
  }
};

// Create or get one-to-one conversation
const createOrGetConversation = async (req, res) => {
  try {
    const { receiverId } = req.body;

    if (!receiverId || !mongoose.Types.ObjectId.isValid(receiverId)) {
      return res.status(400).json({
        success: false,
        message: "A valid receiver ID is required",
      });
    }

    if (receiverId === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot start a conversation with yourself",
      });
    }

    const receiver = await User.findById(receiverId).select(
      "name email avatar bio lastSeen"
    );

    if (!receiver) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    let conversation = await Conversation.findOne({
      isGroup: false,
      members: { $all: [req.user._id, receiver._id], $size: 2 },
    });

    if (!conversation) {
      conversation = await Conversation.create({
        members: [req.user._id, receiver._id],
        isGroup: false,
      });
    }

    conversation = await populateConversation(
      Conversation.findById(conversation._id)
    );

    res.status(200).json({
      success: true,
      conversation,
    });
  } catch (error) {
    console.error("Create Conversation Error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to create conversation",
    });
  }
};

// Create group conversation
const createGroupConversation = async (req, res) => {
  try {
    const { groupName, memberIds } = req.body;

    if (!groupName || !groupName.trim()) {
      return res.status(400).json({
        success: false,
        message: "Group name is required",
      });
    }

    if (
      !Array.isArray(memberIds) ||
      memberIds.length < 2 ||
      memberIds.some((id) => !mongoose.Types.ObjectId.isValid(id))
    ) {
      return res.status(400).json({
        success: false,
        message: "Select at least two valid users for the group",
      });
    }

    // Remove duplicate IDs and prevent adding the creator twice.
    const uniqueMemberIds = [
      ...new Set(
        memberIds
          .map((id) => id.toString())
          .filter((id) => id !== req.user._id.toString())
      ),
    ];

    if (uniqueMemberIds.length < 2) {
      return res.status(400).json({
        success: false,
        message: "A group must contain at least three users",
      });
    }

    const users = await User.find({
      _id: { $in: uniqueMemberIds },
    }).select("_id");

    if (users.length !== uniqueMemberIds.length) {
      return res.status(404).json({
        success: false,
        message: "One or more selected users were not found",
      });
    }

    const conversation = await Conversation.create({
      groupName: groupName.trim(),
      members: [req.user._id, ...users.map((user) => user._id)],
      isGroup: true,
      groupAdmin: req.user._id,
    });

    const populatedConversation = await populateConversation(
      Conversation.findById(conversation._id)
    );

    res.status(201).json({
      success: true,
      message: "Group created successfully",
      conversation: populatedConversation,
    });
  } catch (error) {
    console.error("Create Group Error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to create group",
    });
  }
};

// Add members to an existing group (admin only)
const addGroupMembers = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { memberIds } = req.body;

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    if (
      !Array.isArray(memberIds) ||
      memberIds.length === 0 ||
      memberIds.some((id) => !mongoose.Types.ObjectId.isValid(id))
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide valid user IDs to add",
      });
    }

    const conversation = await Conversation.findById(conversationId);

    if (!conversation || !conversation.isGroup) {
      return res.status(404).json({
        success: false,
        message: "Group conversation not found",
      });
    }

    if (conversation.groupAdmin.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "Only the group admin can add members",
      });
    }

    const existingMemberIds = conversation.members.map((id) =>
      id.toString()
    );

    const newMemberIds = [
      ...new Set(memberIds.map((id) => id.toString())),
    ].filter(
      (id) =>
        id !== req.user._id.toString() &&
        !existingMemberIds.includes(id)
    );

    if (newMemberIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No new members to add",
      });
    }

    const users = await User.find({
      _id: { $in: newMemberIds },
    }).select("_id");

    if (users.length !== newMemberIds.length) {
      return res.status(404).json({
        success: false,
        message: "One or more users were not found",
      });
    }

    conversation.members.push(...users.map((user) => user._id));
    await conversation.save();

    const updatedConversation = await populateConversation(
      Conversation.findById(conversation._id)
    );

    res.status(200).json({
      success: true,
      message: "Members added successfully",
      conversation: updatedConversation,
    });
  } catch (error) {
    console.error("Add Group Members Error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to add group members",
    });
  }
};

// Get all conversations
const getConversations = async (req, res) => {
  try {
    const conversations = await Conversation.find({
      members: req.user._id,
    })
      .populate("members", "name email avatar bio lastSeen")
      .populate("groupAdmin", "name email avatar")
      .populate({
        path: "lastMessage",
        populate: { path: "sender", select: "name avatar" },
      })
      .sort({ updatedAt: -1 });

    const conversationsWithUnread = await Promise.all(
      conversations.map(async (conversation) => {
        const unreadCount = await Message.countDocuments({
          conversation: conversation._id,
          sender: { $ne: req.user._id },
          readBy: { $ne: req.user._id },
        });

        return {
          ...conversation.toObject(),
          unreadCount,
        };
      })
    );

    res.status(200).json({
      success: true,
      conversations: conversationsWithUnread,
    });
  } catch (error) {
    console.error("Get Conversations Error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to load conversations",
    });
  }
};

module.exports = {
  searchUsers,
  createOrGetConversation,
  createGroupConversation,
  addGroupMembers,
  getConversations,
};
