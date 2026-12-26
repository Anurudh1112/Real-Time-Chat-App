
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Conversation = require("../models/Conversation");

// Tracks connected sockets for each user.
// Supports multiple tabs/devices for the same account.
const onlineUsers = new Map();

const initializeSocket = (io) => {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token) {
        return next(new Error("Authentication required"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select("_id name");

      if (!user) {
        return next(new Error("User not found"));
      }

      socket.userId = user._id.toString();
      socket.userName = user.name;

      next();
    } catch (error) {
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", async (socket) => {
    const userId = socket.userId;
    const personalRoom = `user:${userId}`;

    socket.join(personalRoom);

    const userSockets = onlineUsers.get(userId) || new Set();
    const wasOffline = userSockets.size === 0;

    userSockets.add(socket.id);
    onlineUsers.set(userId, userSockets);

    // Send the current online-user list to this connection.
    socket.emit("online_users", Array.from(onlineUsers.keys()));

    // NEW: Allow the frontend to request the latest online-user list.
    socket.on("get_online_users", () => {
      socket.emit("online_users", Array.from(onlineUsers.keys()));
    });

    // Notify everyone when this user comes online.
    if (wasOffline) {
      await User.findByIdAndUpdate(userId, { lastSeen: null });
      socket.broadcast.emit("user_online", { userId });
    }

    console.log(`Socket connected: ${userId}`);

    // Join a conversation only if the user is a member.
    socket.on("join_conversation", async (conversationId, callback) => {
      try {
        if (!conversationId) {
          throw new Error("Conversation ID is required");
        }

        const conversation = await Conversation.findOne({
          _id: conversationId,
          members: userId,
        }).select("_id");

        if (!conversation) {
          throw new Error("You are not a member of this conversation");
        }

        socket.join(conversationId.toString());

        if (typeof callback === "function") {
          callback({ success: true });
        }
      } catch (error) {
        if (typeof callback === "function") {
          callback({ success: false, message: error.message });
        }
      }
    });

    socket.on("leave_conversation", (conversationId) => {
      if (conversationId) {
        socket.leave(conversationId.toString());
      }
    });

    // Typing indicators: only conversation members can broadcast.
    socket.on("typing_start", async (conversationId) => {
      try {
        const conversation = await Conversation.findOne({
          _id: conversationId,
          members: userId,
        }).select("_id");

        if (!conversation) return;

        socket.to(conversationId.toString()).emit("user_typing", {
          conversationId: conversationId.toString(),
          userId,
          name: socket.userName,
        });
      } catch (error) {
        console.error("Typing event error:", error.message);
      }
    });

    socket.on("typing_stop", async (conversationId) => {
      try {
        const conversation = await Conversation.findOne({
          _id: conversationId,
          members: userId,
        }).select("_id");

        if (!conversation) return;

        socket.to(conversationId.toString()).emit("user_stopped_typing", {
          conversationId: conversationId.toString(),
          userId,
        });
      } catch (error) {
        console.error("Typing stop error:", error.message);
      }
    });

    socket.on("disconnect", async () => {
      const currentSockets = onlineUsers.get(userId);

      if (currentSockets) {
        currentSockets.delete(socket.id);

        // Only mark offline when the user's last socket disconnects.
        if (currentSockets.size === 0) {
          onlineUsers.delete(userId);

          const lastSeen = new Date();

          try {
            await User.findByIdAndUpdate(userId, { lastSeen });
            io.emit("user_offline", { userId, lastSeen });
          } catch (error) {
            console.error("Last seen update error:", error.message);
          }
        }
      }

      console.log(`Socket disconnected: ${userId}`);
    });
  });

  return io;
};

module.exports = initializeSocket;
