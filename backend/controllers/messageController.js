
const mongoose = require("mongoose");
const { Readable } = require("stream");

const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const cloudinary = require("../config/cloudinary");

const sendMessage = async (req, res) => {
  try {
    const { conversationId } = req.params;

    const text =
      typeof req.body.text === "string" ? req.body.text.trim() : "";

    const file = req.file;

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    // A message must contain text, an image, or both.
    if (!text && !file) {
      return res.status(400).json({
        success: false,
        message: "Message must contain text or an image",
      });
    }

    const conversation = await Conversation.findOne({
      _id: conversationId,
      members: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    let imageUrl = "";

    // Upload the image to Cloudinary when a file is provided.
    if (file) {
      imageUrl = await new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          {
            folder: "realtime-chat/messages",
            resource_type: "image",
          },
          (error, result) => {
            if (error) {
              return reject(error);
            }

            resolve(result.secure_url);
          }
        );

        Readable.from(file.buffer).pipe(uploadStream);
      });
    }

    const message = await Message.create({
      conversation: conversationId,
      sender: req.user._id,
      text,
      image: imageUrl,
      readBy: [req.user._id],
    });

    conversation.lastMessage = message._id;
    conversation.updatedAt = new Date();

    await conversation.save();

    const populatedMessage = await Message.findById(message._id)
      .populate("sender", "name email avatar")
      .populate("conversation");

    const io = req.app.get("io");

    if (io) {
      io.to(conversationId.toString()).emit(
        "receive_message",
        populatedMessage
      );

      conversation.members.forEach((memberId) => {
        if (memberId.toString() !== req.user._id.toString()) {
          io.to(`user:${memberId.toString()}`).emit(
            "new_message_notification",
            populatedMessage
          );
        }
      });
    }

    return res.status(201).json({
      success: true,
      message: populatedMessage,
    });
  } catch (error) {
    console.error("Send Message Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to send message",
    });
  }
};

const getMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    const conversation = await Conversation.findOne({
      _id: conversationId,
      members: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);

    const limit = Math.min(
      100,
      Math.max(1, parseInt(req.query.limit, 10) || 30)
    );

    const messages = await Message.find({
      conversation: conversationId,
    })
      .populate("sender", "name email avatar")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    const totalMessages = await Message.countDocuments({
      conversation: conversationId,
    });

    return res.status(200).json({
      success: true,
      messages: messages.reverse(),
      pagination: {
        currentPage: page,
        totalMessages,
        totalPages: Math.ceil(totalMessages / limit),
        hasMore: page * limit < totalMessages,
      },
    });
  } catch (error) {
    console.error("Get Messages Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load messages",
    });
  }
};

const markMessagesAsRead = async (req, res) => {
  try {
    const { conversationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    const conversation = await Conversation.findOne({
      _id: conversationId,
      members: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    const result = await Message.updateMany(
      {
        conversation: conversationId,
        sender: { $ne: req.user._id },
        readBy: { $ne: req.user._id },
      },
      {
        $addToSet: { readBy: req.user._id },
      }
    );

    const io = req.app.get("io");

    if (io && result.modifiedCount > 0) {
      io.to(conversationId.toString()).emit("messages_read", {
        conversationId,
        userId: req.user._id.toString(),
      });
    }

    return res.status(200).json({
      success: true,
      message: "Messages marked as read",
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error("Mark Messages Read Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to mark messages as read",
    });
  }
};

module.exports = {
  sendMessage,
  getMessages,
  markMessagesAsRead,
};
