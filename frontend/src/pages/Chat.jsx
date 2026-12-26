
import {
  useCallback,
  useEffect,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  Fragment,
} from "react";

import {
  MessageCircle,
  Search,
  Plus,
  Send,
  LogOut,
  Menu,
  X,
  ArrowDown,
  MessagesSquare,
  Users,
  LoaderCircle,
  CheckCheck,
  Image as ImageIcon,
  UserPlus,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import api from "../services/api";

function getInitials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function formatTime(date) {
  if (!date) return "";

  return new Date(date).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Returns a local-calendar date key so messages are grouped by the user's date.
function getMessageDateKey(date) {
  if (!date) return "";
  const value = new Date(date);
  if (Number.isNaN(value.getTime())) return "";

  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatMessageDate(date) {
  if (!date) return "";
  const messageDate = new Date(date);
  if (Number.isNaN(messageDate.getTime())) return "";

  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (getMessageDateKey(messageDate) === getMessageDateKey(today)) {
    return "Today";
  }

  if (getMessageDateKey(messageDate) === getMessageDateKey(yesterday)) {
    return "Yesterday";
  }

  return messageDate.toLocaleDateString([], {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatLastSeen(date) {
  if (!date) return "Offline";

  const lastSeen = new Date(date);
  const now = new Date();
  const difference = now - lastSeen;

  if (difference < 60000) return "Last seen just now";

  if (difference < 3600000) {
    const minutes = Math.floor(difference / 60000);
    return `Last seen ${minutes} min ago`;
  }

  if (difference < 86400000) {
    return `Last seen ${formatTime(date)}`;
  }

  return `Last seen ${lastSeen.toLocaleDateString([], {
    day: "numeric",
    month: "short",
  })}`;
}

function Avatar({ name, size = "normal", online = false }) {
  return (
    <div className={`avatar-wrap avatar-wrap-${size}`}>
      <div className={`avatar avatar-${size}`}>
        {getInitials(name)}
      </div>

      {online && <span className="online-indicator" />}
    </div>
  );
}

export default function Chat() {
  const { user, logout, socket } = useAuth();

  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessagesDivider, setNewMessagesDivider] = useState(null);
  const [messageText, setMessageText] = useState("");
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [olderPage, setOlderPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [error, setError] = useState("");

  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [showGroupInfoModal, setShowGroupInfoModal] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupSearch, setGroupSearch] = useState("");
  const [groupSearchResults, setGroupSearchResults] = useState([]);
  const [selectedGroupMembers, setSelectedGroupMembers] = useState([]);
  const [groupBusy, setGroupBusy] = useState(false);
  const imageInputRef = useRef(null);
  const messagesAreaRef = useRef(null);
  const scrollToBottomRef = useRef(false);
  const scrollAdjustmentRef = useRef(null);

  // Apply scroll changes after React has rendered the updated message list.
  useLayoutEffect(() => {
    const container = messagesAreaRef.current;
    if (!container) return;

    if (scrollAdjustmentRef.current) {
      const { previousHeight, previousTop } = scrollAdjustmentRef.current;
      container.scrollTop = previousTop + (container.scrollHeight - previousHeight);
      scrollAdjustmentRef.current = null;
      return;
    }

    if (!loadingMessages && scrollToBottomRef.current) {
      container.scrollTop = container.scrollHeight;
      scrollToBottomRef.current = false;
    }
  }, [messages, loadingMessages]);

  const typingTimeout = useRef(null);
  const isTyping = useRef(false);

  const activeOtherUser = useMemo(() => {
    if (!activeConversation) return null;

    return activeConversation.members?.find(
      (member) => String(member._id?._id || member._id) !== String(user?.id || user?._id)
    ) || null;
  }, [activeConversation, user]);

  const isUserOnline = useCallback(
    (userId) => onlineUsers.includes(userId?.toString()),
    [onlineUsers]
  );

  const loadConversations = useCallback(async () => {
    try {
      const response = await api.get("/conversations");
      setConversations(response.data.conversations || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not load conversations."
      );
    } finally {
      setLoadingChats(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // Receive the current online-user list and live presence changes.
  useEffect(() => {
    if (!socket) return;

    const handleOnlineUsers = (ids) => {
      setOnlineUsers(ids || []);
    };

    const handleUserOnline = ({ userId }) => {
      setOnlineUsers((previous) =>
        previous.includes(userId)
          ? previous
          : [...previous, userId]
      );
    };

    const handleUserOffline = ({ userId, lastSeen }) => {
      setOnlineUsers((previous) =>
        previous.filter((id) => id !== userId)
      );

      setConversations((previous) =>
        previous.map((conversation) => ({
          ...conversation,
          members: conversation.members?.map((member) =>
            member._id === userId
              ? { ...member, lastSeen }
              : member
          ),
        }))
      );

      setActiveConversation((previous) => {
        if (!previous) return previous;

        return {
          ...previous,
          members: previous.members?.map((member) =>
            member._id === userId
              ? { ...member, lastSeen }
              : member
          ),
        };
      });
    };

    const requestOnlineUsers = () => {
      socket.emit("get_online_users");
    };

    // Register listeners before requesting the online-user list.
    socket.on("online_users", handleOnlineUsers);
    socket.on("user_online", handleUserOnline);
    socket.on("user_offline", handleUserOffline);

    // Get the current list immediately if connected.
    if (socket.connected) {
      requestOnlineUsers();
    }

    // Refresh the list after reconnection.
    socket.on("connect", requestOnlineUsers);

    return () => {
      socket.off("online_users", handleOnlineUsers);
      socket.off("user_online", handleUserOnline);
      socket.off("user_offline", handleUserOffline);
      socket.off("connect", requestOnlineUsers);
    };
  }, [socket]);

  // Search for other registered users.
  useEffect(() => {
    if (!search.trim()) {
      setSearchResults([]);
      return;
    }

    let cancelled = false;
    setSearching(true);

    const timer = setTimeout(async () => {
      try {
        const response = await api.get("/users/search", {
          params: { search: search.trim() },
        });

        if (!cancelled) {
          setSearchResults(response.data.users || []);
        }
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  // Search users while creating a group or adding members.
  useEffect(() => {
    if (!groupSearch.trim()) {
      setGroupSearchResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const response = await api.get("/users/search", {
          params: { search: groupSearch.trim() },
        });
        if (!cancelled) {
          const existingIds = showMembersModal
            ? (activeConversation?.members || []).map((m) => String(m._id?._id || m._id))
            : [];
          setGroupSearchResults((response.data.users || []).filter(
            (person) => !existingIds.includes(String(person._id))
          ));
        }
      } catch {
        if (!cancelled) setGroupSearchResults([]);
      }
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [groupSearch, showMembersModal, activeConversation]);

  // Mark incoming messages as read and clear the sidebar badge.
  const markConversationRead = useCallback(async (conversationId) => {
    if (!conversationId) return;

    try {
      await api.patch(`/messages/${conversationId}/read`);

      setConversations((previous) =>
        previous.map((conversation) =>
          conversation._id === conversationId
            ? { ...conversation, unreadCount: 0 }
            : conversation
        )
      );
    } catch (err) {
      console.error("Unable to mark messages as read:", err);
    }
  }, []);

  // Load message history through the REST API.
  const loadMessages = useCallback(async (conversationId) => {
    scrollToBottomRef.current = true;
    scrollAdjustmentRef.current = null;
    setLoadingMessages(true);
    setMessages([]);
    setNewMessagesDivider(null);
    setOlderPage(1);
    setHasMore(false);
    setTypingUsers([]);

    try {
      const response = await api.get(
        `/messages/${conversationId}`,
        {
          params: { page: 1, limit: 30 },
        }
      );

      const loadedMessages = response.data.messages || [];
      setMessages(loadedMessages);
      setHasMore(response.data.pagination?.hasMore || false);

      // Capture unread incoming messages before marking the conversation as read.
      // This keeps the "new messages" divider visible for this viewing session.
      const currentUserId = String(user?.id || user?._id || "");
      const unreadIncoming = loadedMessages.filter((message) => {
        const senderId = String(message.sender?._id || message.sender || "");
        const alreadyRead = (message.readBy || []).some((reader) => {
          const readerId = String(reader?._id || reader || "");
          return readerId === currentUserId;
        });
        return senderId !== currentUserId && !alreadyRead;
      });

      if (unreadIncoming.length > 0) {
        setNewMessagesDivider({
          conversationId,
          firstMessageId: unreadIncoming[0]._id,
          count: unreadIncoming.length,
        });
      }

      await markConversationRead(conversationId);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not load messages."
      );
    } finally {
      setLoadingMessages(false);
    }
  }, [markConversationRead, user]);

  const openConversation = async (conversation) => {
    setActiveConversation(conversation);
    setSearch("");
    setSearchResults([]);
    setMobileSidebar(false);

    await loadMessages(conversation._id);
  };

  const startConversation = async (selectedUser) => {
    try {
      const response = await api.post("/conversations", {
        receiverId: selectedUser._id,
      });

      const conversation = response.data.conversation;

      setConversations((previous) => {
        const withoutDuplicate = previous.filter(
          (item) => item._id !== conversation._id
        );

        return [
          { ...conversation, unreadCount: 0 },
          ...withoutDuplicate,
        ];
      });

      setSearch("");
      setSearchResults([]);
      setActiveConversation(conversation);
      setMobileSidebar(false);

      await loadMessages(conversation._id);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not start conversation."
      );
    }
  };

  // Join the selected conversation's Socket.io room.
  useEffect(() => {
    if (!socket || !activeConversation?._id) return;

    const conversationId = activeConversation._id;

    const joinRoom = () => {
      socket.emit("join_conversation", conversationId, (response) => {
        if (!response?.success) {
          setError(
            response?.message || "Could not join conversation."
          );
        }
      });
    };

    if (socket.connected) joinRoom();

    socket.on("connect", joinRoom);

    return () => {
      socket.off("connect", joinRoom);

      if (socket.connected) {
        socket.emit("leave_conversation", conversationId);
      }
    };
  }, [socket, activeConversation?._id]);

  // Receive live messages in the currently open conversation.
  useEffect(() => {
    if (!socket) return;

    const handleIncomingMessage = (newMessage) => {
      const conversationId =
        newMessage.conversation?._id ||
        newMessage.conversation;

      if (!conversationId) return;

      const isActive =
        activeConversation?._id === conversationId;

      setConversations((previous) => {
        const updated = previous.map((conversation) =>
          conversation._id === conversationId
            ? {
                ...conversation,
                lastMessage: newMessage,
                updatedAt: newMessage.createdAt,
                unreadCount: isActive
                  ? 0
                  : conversation.unreadCount || 0,
              }
            : conversation
        );

        return updated.sort(
          (a, b) =>
            new Date(b.updatedAt) - new Date(a.updatedAt)
        );
      });

      if (!isActive) return;

      const messageContainer = messagesAreaRef.current;
      const isNearBottom = messageContainer
        ? messageContainer.scrollHeight - messageContainer.scrollTop - messageContainer.clientHeight < 120
        : true;
      if (isNearBottom) scrollToBottomRef.current = true;

      setMessages((previous) => {
        if (previous.some((message) => message._id === newMessage._id)) {
          return previous;
        }

        return [...previous, newMessage];
      });

      const senderId =
        newMessage.sender?._id || newMessage.sender;

      const currentUserId = user?.id || user?._id;

      if (senderId !== currentUserId) {
        markConversationRead(conversationId);
      }
    };

    socket.on("receive_message", handleIncomingMessage);

    return () => {
      socket.off("receive_message", handleIncomingMessage);
    };
  }, [socket, activeConversation?._id, user, markConversationRead]);

  // Receive notifications for messages in conversations not currently open.
  useEffect(() => {
    if (!socket) return;

    const handleNotification = (newMessage) => {
      const conversationId =
        newMessage.conversation?._id ||
        newMessage.conversation;

      if (!conversationId) return;

      if (activeConversation?._id === conversationId) {
        markConversationRead(conversationId);
        return;
      }

      setConversations((previous) => {
        const exists = previous.some(
          (conversation) => conversation._id === conversationId
        );

        if (!exists) {
          // Refresh the conversation list if this is a new conversation.
          loadConversations();
          return previous;
        }

        const updated = previous.map((conversation) =>
          conversation._id === conversationId
            ? {
                ...conversation,
                lastMessage: newMessage,
                updatedAt: newMessage.createdAt,
                unreadCount: (conversation.unreadCount || 0) + 1,
              }
            : conversation
        );

        return updated.sort(
          (a, b) =>
            new Date(b.updatedAt) - new Date(a.updatedAt)
        );
      });
    };

    socket.on("new_message_notification", handleNotification);

    return () => {
      socket.off("new_message_notification", handleNotification);
    };
  }, [
    socket,
    activeConversation?._id,
    markConversationRead,
    loadConversations,
  ]);

  // Update sent-message read receipts when the other user opens this chat.
  useEffect(() => {
    if (!socket) return;

    const handleMessagesRead = ({ conversationId, userId }) => {
      if (conversationId !== activeConversation?._id) return;

      setMessages((previous) =>
        previous.map((message) => {
          const senderId = message.sender?._id || message.sender;
          const currentUserId = user?.id || user?._id;

          // Only update messages sent by the currently signed-in user.
          if (senderId?.toString() !== currentUserId?.toString()) {
            return message;
          }

          const alreadyRead = (message.readBy || []).some((reader) => {
            const readerId = reader?._id || reader;
            return readerId?.toString() === userId?.toString();
          });

          if (alreadyRead) return message;

          return {
            ...message,
            readBy: [...(message.readBy || []), userId],
          };
        })
      );
    };

    socket.on("messages_read", handleMessagesRead);

    return () => {
      socket.off("messages_read", handleMessagesRead);
    };
  }, [socket, activeConversation?._id, user]);

  // Typing indicator events from the other user.
  useEffect(() => {
    if (!socket) return;

    const handleTyping = ({ conversationId, userId, name }) => {
      if (conversationId !== activeConversation?._id) return;

      setTypingUsers((previous) =>
        previous.some((item) => item.userId === userId)
          ? previous
          : [...previous, { userId, name }]
      );
    };

    const handleStoppedTyping = ({ conversationId, userId }) => {
      if (conversationId !== activeConversation?._id) return;

      setTypingUsers((previous) =>
        previous.filter((item) => item.userId !== userId)
      );
    };

    socket.on("user_typing", handleTyping);
    socket.on("user_stopped_typing", handleStoppedTyping);

    return () => {
      socket.off("user_typing", handleTyping);
      socket.off("user_stopped_typing", handleStoppedTyping);
    };
  }, [socket, activeConversation?._id]);

  const stopTyping = useCallback(() => {
    if (typingTimeout.current) {
      clearTimeout(typingTimeout.current);
      typingTimeout.current = null;
    }

    if (isTyping.current && socket && activeConversation?._id) {
      socket.emit("typing_stop", activeConversation._id);
    }

    isTyping.current = false;
  }, [socket, activeConversation?._id]);

  const handleMessageInput = (value) => {
    setMessageText(value);

    if (!socket || !activeConversation?._id) return;

    if (value.trim() && !isTyping.current) {
      socket.emit("typing_start", activeConversation._id);
      isTyping.current = true;
    }

    if (typingTimeout.current) {
      clearTimeout(typingTimeout.current);
    }

    typingTimeout.current = setTimeout(() => {
      stopTyping();
    }, 1200);
  };

  useEffect(() => {
    return () => {
      if (typingTimeout.current) {
        clearTimeout(typingTimeout.current);
      }
    };
  }, []);

  // Send text, an image, or both through the REST API.
  const sendMessage = async (e) => {
    e.preventDefault();
    const text = messageText.trim();
    if ((!text && !selectedImage) || !activeConversation || sending) return;
    stopTyping();
    setSending(true);
    setError("");
    try {
      let payload;
      if (selectedImage) {
        payload = new FormData();
        if (text) payload.append("text", text);
        payload.append("image", selectedImage);
      } else {
        payload = { text };
      }
      const response = await api.post(`/messages/${activeConversation._id}`, payload);
      const newMessage = response.data.message;
      scrollToBottomRef.current = true;
      setMessages((previous) => previous.some((m) => m._id === newMessage._id)
        ? previous : [...previous, newMessage]);
      setMessageText("");
      setSelectedImage(null);
      setImagePreview("");
      if (imageInputRef.current) imageInputRef.current.value = "";
      setConversations((previous) => previous.map((conversation) =>
        conversation._id === activeConversation._id
          ? { ...conversation, lastMessage: newMessage, updatedAt: newMessage.createdAt }
          : conversation
      ).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)));
    } catch (err) {
      setError(err.response?.data?.message || "Message could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const handleImageSelect = (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be 5 MB or smaller.");
      return;
    }
    setSelectedImage(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const toggleGroupMember = (person) => {
    setSelectedGroupMembers((previous) => previous.some((p) => p._id === person._id)
      ? previous.filter((p) => p._id !== person._id)
      : [...previous, person]);
  };

  const createGroup = async () => {
    if (!groupName.trim() || selectedGroupMembers.length < 2 || groupBusy) return;
    setGroupBusy(true);
    try {
      const response = await api.post("/conversations/group", {
        groupName: groupName.trim(),
        memberIds: selectedGroupMembers.map((person) => person._id),
      });
      const conversation = response.data.conversation;
      setConversations((previous) => [conversation, ...previous.filter((c) => c._id !== conversation._id)]);
      setShowGroupModal(false);
      setGroupName("");
      setGroupSearch("");
      setSelectedGroupMembers([]);
      await openConversation(conversation);
    } catch (err) {
      setError(err.response?.data?.message || "Could not create group.");
    } finally {
      setGroupBusy(false);
    }
  };

  const addGroupMembers = async () => {
    if (!activeConversation || !selectedGroupMembers.length || groupBusy) return;
    setGroupBusy(true);
    try {
      const response = await api.patch(`/conversations/${activeConversation._id}/members`, {
        memberIds: selectedGroupMembers.map((person) => person._id),
      });
      const updated = response.data.conversation;
      setActiveConversation(updated);
      setConversations((previous) => previous.map((c) => c._id === updated._id ? updated : c));
      setShowMembersModal(false);
      setGroupSearch("");
      setSelectedGroupMembers([]);
    } catch (err) {
      setError(err.response?.data?.message || "Could not add group members.");
    } finally {
      setGroupBusy(false);
    }
  };

  // Load older messages using pagination.
  const loadOlderMessages = async () => {
    if (!activeConversation || !hasMore) return;

    const nextPage = olderPage + 1;
    const messageContainer = messagesAreaRef.current;
    if (messageContainer) {
      scrollAdjustmentRef.current = {
        previousHeight: messageContainer.scrollHeight,
        previousTop: messageContainer.scrollTop,
      };
    }

    try {
      const response = await api.get(
        `/messages/${activeConversation._id}`,
        {
          params: { page: nextPage, limit: 30 },
        }
      );

      const olderMessages = response.data.messages || [];

      setMessages((previous) => [
        ...olderMessages.filter(
          (oldMessage) =>
            !previous.some(
              (message) => message._id === oldMessage._id
            )
        ),
        ...previous,
      ]);

      setOlderPage(nextPage);
      setHasMore(response.data.pagination?.hasMore || false);
    } catch {
      scrollAdjustmentRef.current = null;
      setError("Unable to load older messages.");
    }
  };

  const getConversationUser = (conversation) =>
    conversation.members?.find((member) =>
      String(member._id?._id || member._id) !== String(user?.id || user?._id)
    );

  const isGroupAdmin = activeConversation?.isGroup &&
    String(activeConversation.groupAdmin?._id || activeConversation.groupAdmin) === String(user?.id || user?._id);
  const activeTitle = activeConversation?.isGroup
    ? activeConversation.groupName || "Group conversation"
    : activeOtherUser?.name || "Conversation";
  const otherUserOnline = isUserOnline(activeOtherUser?._id);

  return (
    <main className="chat-app">
      <aside
        className={`chat-sidebar ${
          mobileSidebar ? "sidebar-open" : ""
        }`}
      >
        <div className="sidebar-header">
          <div className="brand-lockup">
            <span className="brand-icon">
              <MessageCircle size={22} />
            </span>

            <span>
              Chatter<span className="brand-dot">.</span>
            </span>
          </div>

          <button
            className="icon-button mobile-close"
            onClick={() => setMobileSidebar(false)}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-welcome">
          <div>
            <span className="eyebrow">YOUR WORKSPACE</span>
            <h2>Messages</h2>
          </div>

          <span className="chat-count">
            {conversations.length}
          </span>
        </div>

        <div className="search-box">
          <Search size={18} />

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find people..."
          />

          {search && (
            <button
              className="search-clear"
              onClick={() => setSearch("")}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <button className="module5-create-group" onClick={() => {
          setShowGroupModal(true); setGroupName(""); setGroupSearch(""); setSelectedGroupMembers([]);
        }}>
          <Users size={17} /> Create group chat
        </button>

        {search.trim() ? (
          <div className="sidebar-list">
            <div className="list-label">PEOPLE</div>

            {searching ? (
              <div className="empty-list">
                <LoaderCircle className="spin" size={20} />
                Searching...
              </div>
            ) : searchResults.length ? (
              searchResults.map((person) => (
                <button
                  className="conversation-item"
                  key={person._id}
                  onClick={() => startConversation(person)}
                >
                  <Avatar
                    name={person.name}
                    online={isUserOnline(person._id)}
                  />

                  <div className="conversation-info">
                    <strong>{person.name}</strong>
                    <span>{person.email}</span>
                  </div>

                  <Plus
                    size={18}
                    className="add-person-icon"
                  />
                </button>
              ))
            ) : (
              <div className="empty-list">No people found.</div>
            )}
          </div>
        ) : (
          <div className="sidebar-list">
            <div className="list-label">
              RECENT CONVERSATIONS
            </div>

            {loadingChats ? (
              <div className="empty-list">
                <LoaderCircle className="spin" size={20} />
                Loading chats...
              </div>
            ) : conversations.length ? (
              conversations.map((conversation) => {
                const person = getConversationUser(conversation);
                const displayName = conversation.isGroup ? (conversation.groupName || "Group chat") : (person?.name || "Conversation");
                const active =
                  activeConversation?._id === conversation._id;

                const personOnline = isUserOnline(person?._id);

                return (
                  <button
                    key={conversation._id}
                    className={`conversation-item ${
                      active ? "conversation-active" : ""
                    }`}
                    onClick={() => openConversation(conversation)}
                  >
                    <Avatar
                      name={displayName}
                      online={!conversation.isGroup && personOnline}
                    />

                    <div className="conversation-info">
                      <strong>
                        {displayName}
                      </strong>

                      <span>
                        {conversation.lastMessage?.image ? "📷 Image" : conversation.lastMessage?.text ||
                          (conversation.isGroup ? `${conversation.members?.length || 0} members` : "Start a conversation")}
                      </span>
                    </div>

                    <div className="conversation-meta">
                      <span className="conversation-time">
                        {formatTime(
                          conversation.lastMessage?.createdAt ||
                            conversation.updatedAt
                        )}
                      </span>

                      {conversation.unreadCount > 0 && (
                        <span className="unread-badge">
                          {conversation.unreadCount > 99
                            ? "99+"
                            : conversation.unreadCount}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="empty-conversations">
                <MessagesSquare size={28} />
                <strong>No conversations yet</strong>
                <span>
                  Search for someone to start chatting.
                </span>
              </div>
            )}
          </div>
        )}

        <div className="sidebar-profile">
          <Avatar
            name={user?.name || "User"}
            size="small"
          />

          <div className="profile-info">
            <strong>{user?.name}</strong>
            <span>{user?.email}</span>
          </div>

          <button
            className="icon-button logout-button"
            onClick={logout}
            title="Sign out"
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <section className="chat-main">
        {error && (
          <div className="chat-error">
            {error}
            <button onClick={() => setError("")}>
              <X size={16} />
            </button>
          </div>
        )}

        {activeConversation ? (
          <>
            <header className="chat-header">
              <button
                className="icon-button mobile-menu"
                onClick={() => setMobileSidebar(true)}
                aria-label="Open sidebar"
              >
                <Menu size={21} />
              </button>

              <Avatar
                name={activeTitle}
                online={!activeConversation.isGroup && otherUserOnline}
              />

              <div className="chat-header-info">
                {activeConversation.isGroup ? (
                  <button
                    type="button"
                    onClick={() => setShowGroupInfoModal(true)}
                    aria-label={`View ${activeTitle} group information`}
                    style={{ border: 0, padding: 0, background: "transparent", color: "inherit", font: "inherit", fontWeight: 700, textAlign: "left", cursor: "pointer" }}
                  >
                    {activeTitle}
                  </button>
                ) : (
                  <strong>{activeTitle}</strong>
                )}
                <span className={!activeConversation.isGroup && otherUserOnline ? "presence-online" : ""}>
                  {activeConversation.isGroup
                    ? `${activeConversation.members?.length || 0} members · View group info`
                    : otherUserOnline ? "Online" : formatLastSeen(activeOtherUser?.lastSeen)}
                </span>
              </div>

              {activeConversation.isGroup ? (
                <div className="header-secure group-header-actions">
                  <span>{isGroupAdmin ? "Group admin" : "Group chat"}</span>
                  {isGroupAdmin && <button type="button" className="module5-header-button" onClick={() => {
                    setShowMembersModal(true); setGroupSearch(""); setSelectedGroupMembers([]);
                  }}><UserPlus size={16} /> Add members</button>}
                </div>
              ) : (
                <div className="header-secure"><span className="secure-dot" /><span>Private conversation</span></div>
              )}
            </header>

            <div className="messages-area" ref={messagesAreaRef}>
              {hasMore && (
                <button
                  className="load-older-button"
                  onClick={loadOlderMessages}
                >
                  <ArrowDown size={15} />
                  Load older messages
                </button>
              )}

              {loadingMessages ? (
                <div className="message-state">
                  <LoaderCircle className="spin" size={26} />
                  <span>Loading conversation...</span>
                </div>
              ) : messages.length ? (
                <>
                  <div className="conversation-start">
                    <Avatar name={activeTitle} size="large" online={!activeConversation.isGroup && otherUserOnline} />
                    <strong>{activeTitle}</strong>
                    <span>{activeConversation.isGroup ? "This is the beginning of your group conversation." : "This is the beginning of your conversation."}</span>
                  </div>

                  {messages.map((message, index) => {
                    const messageDateKey = getMessageDateKey(message.createdAt);
                    const previousMessageDateKey = index > 0
                      ? getMessageDateKey(messages[index - 1].createdAt)
                      : "";
                    const showDateSeparator = index === 0 || messageDateKey !== previousMessageDateKey;
                    const ownMessage =
                      message.sender?._id === user?.id ||
                      message.sender?._id === user?._id;

                    const isRead =
                      ownMessage &&
                      activeConversation.members?.some((member) =>
                        member._id !== user?.id &&
                        member._id !== user?._id &&
                        message.readBy?.some(
                          (reader) => reader.toString() === member._id
                        )
                      );

                    return (
                      <Fragment key={message._id}>
                        {showDateSeparator && messageDateKey && (
                          <div
                            className="message-date-separator"
                            role="separator"
                            aria-label={formatMessageDate(message.createdAt)}
                            style={{
                              display: "flex",
                              justifyContent: "center",
                              alignItems: "center",
                              margin: "22px 0 16px",
                            }}
                          >
                            <span
                              style={{
                                padding: "6px 12px",
                                borderRadius: 20,
                                background: "#eef2f6",
                                color: "#667085",
                                fontSize: 11,
                                fontWeight: 700,
                                letterSpacing: "0.03em",
                              }}
                            >
                              {formatMessageDate(message.createdAt)}
                            </span>
                          </div>
                        )}

                        {newMessagesDivider?.conversationId === activeConversation._id &&
                          newMessagesDivider.firstMessageId === message._id && (
                            <div
                              className="new-messages-divider"
                              role="separator"
                              aria-label={`${newMessagesDivider.count} new messages`}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 12,
                                margin: "18px 0",
                                color: "#168653",
                                fontSize: 11,
                                fontWeight: 700,
                                letterSpacing: "0.06em",
                              }}
                            >
                              <span style={{ flex: 1, height: 1, background: "#a7e3c2" }} />
                              <strong>
                                {newMessagesDivider.count} NEW MESSAGE
                                {newMessagesDivider.count === 1 ? "" : "S"}
                              </strong>
                              <span style={{ flex: 1, height: 1, background: "#a7e3c2" }} />
                            </div>
                          )}
                        <div
                          className={`message-row ${
                            ownMessage ? "message-own" : ""
                          }`}
                        >
                        {!ownMessage && (
                          <Avatar
                            name={
                              message.sender?.name ||
                              activeOtherUser?.name || "Member"
                            }
                            size="tiny"
                          />
                        )}

                        <div
                          className={`message-bubble ${
                            ownMessage
                              ? "bubble-own"
                              : "bubble-other"
                          }`}
                        >
                          {activeConversation.isGroup && !ownMessage && <strong className="module5-sender-name">{message.sender?.name || "Member"}</strong>}
                          {message.image && <a href={message.image} target="_blank" rel="noreferrer" className="module5-image-link"><img src={message.image} alt="Shared image" className="module5-message-image" /></a>}
                          {message.text && <p>{message.text}</p>}

                          <span className="message-time">
                            {formatTime(message.createdAt)}

                            {ownMessage && (
                              <CheckCheck
                                size={14}
                                className={
                                  isRead ? "read-receipt" : ""
                                }
                                title={
                                  isRead ? "Read" : "Sent"
                                }
                              />
                            )}
                          </span>
                        </div>
                        </div>
                      </Fragment>
                    );
                  })}
                </>
              ) : (
                <div className="message-state">
                  <div className="empty-chat-icon">
                    <MessageCircle size={32} />
                  </div>

                  <strong>
                    {activeConversation.isGroup ? `Say hello to ${activeTitle}` : `Say hello to ${activeTitle}`}
                  </strong>

                  <span>
                    Your conversation starts with a message.
                  </span>
                </div>
              )}

              
              {typingUsers.length > 0 && (
                <div className="typing-indicator">
                  <span className="typing-dots">
                    <span />
                    <span />
                    <span />
                  </span>

                  {typingUsers[0].name} is typing...
                </div>
              )}

            </div>

            <form
              className="message-composer"
              onSubmit={sendMessage}
            >
              {imagePreview && (
                <div className="module5-image-preview">
                  <img src={imagePreview} alt="Selected image preview" />
                  <button type="button" onClick={() => { setSelectedImage(null); setImagePreview(""); if (imageInputRef.current) imageInputRef.current.value = ""; }} aria-label="Remove image"><X size={16} /></button>
                </div>
              )}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="module5-file-input"
                onChange={(e) => handleImageSelect(e.target.files?.[0])}
              />
              <button type="button" className="module5-attach-button" onClick={() => imageInputRef.current?.click()} title="Attach image"><ImageIcon size={19} /></button>
              <input
                value={messageText}
                onChange={(e) => handleMessageInput(e.target.value)}
                onBlur={stopTyping}
                placeholder={`Message ${activeTitle}...`}
                maxLength={5000}
              />

              <span className="composer-hint">
                Press Enter to send
              </span>

              <button
                className="send-button"
                type="submit"
                disabled={(!messageText.trim() && !selectedImage) || sending}
                aria-label="Send message"
              >
                {sending ? (
                  <LoaderCircle className="spin" size={19} />
                ) : (
                  <Send size={19} />
                )}
              </button>
            </form>
          </>
        ) : (
          <div className="welcome-screen">
            <button
              className="icon-button mobile-menu welcome-menu"
              onClick={() => setMobileSidebar(true)}
              aria-label="Open sidebar"
            >
              <Menu size={21} />
            </button>

            <div className="welcome-illustration">
              <div className="welcome-icon">
                <MessageCircle size={42} />
              </div>

              <span className="float-dot dot-a" />
              <span className="float-dot dot-b" />
              <span className="float-dot dot-c" />
            </div>

            <span className="eyebrow">
              YOUR SPACE TO CONNECT
            </span>

            <h1>
              Every great conversation
              <br />
              starts with hello.
            </h1>

            <p>
              Choose a conversation from the sidebar or
              search for someone new to connect with.
            </p>

            <div className="welcome-tip">
              <Users size={17} />
              Search for people to start a new chat
            </div>
          </div>
        )}
      </section>

      {showGroupModal && (
        <div className="module5-modal-backdrop" onClick={() => setShowGroupModal(false)}>
          <section className="module5-modal" onClick={(e) => e.stopPropagation()}>
            <div className="module5-modal-heading"><div><span className="eyebrow">NEW CONVERSATION</span><h2>Create a group</h2></div><button className="icon-button" onClick={() => setShowGroupModal(false)}><X size={19} /></button></div>
            <label className="module5-field-label">Group name</label>
            <input className="module5-modal-input" value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="e.g. Project Team" maxLength={60} />
            <label className="module5-field-label">Add at least two people</label>
            <input className="module5-modal-input" value={groupSearch} onChange={(e) => setGroupSearch(e.target.value)} placeholder="Search people by name or email" />
            <div className="module5-selected-members">{selectedGroupMembers.map((person) => <button key={person._id} onClick={() => toggleGroupMember(person)}>{person.name} <X size={13} /></button>)}</div>
            <div className="module5-user-results">{groupSearchResults.map((person) => <button key={person._id} onClick={() => toggleGroupMember(person)}><Avatar name={person.name} size="small" /><span>{person.name}<small>{person.email}</small></span><Plus size={17} /></button>)}</div>
            <div className="module5-modal-footer"><span>{selectedGroupMembers.length} selected · minimum 2</span><button className="module5-primary-button" disabled={!groupName.trim() || selectedGroupMembers.length < 2 || groupBusy} onClick={createGroup}>{groupBusy ? "Creating..." : "Create group"}</button></div>
          </section>
        </div>
      )}

      {showGroupInfoModal && activeConversation?.isGroup && (
        <div
          className="module5-modal-backdrop"
          onClick={() => setShowGroupInfoModal(false)}
        >
          <section
            className="module5-modal"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "min(100%, 500px)" }}
          >
            <div className="module5-modal-heading">
              <div>
                <span className="eyebrow">GROUP DETAILS</span>
                <h2>{activeConversation.groupName || "Group chat"}</h2>
                <p style={{ margin: "7px 0 0", color: "#667085", fontSize: 13 }}>
                  {activeConversation.members?.length || 0} members
                </p>
              </div>
              <button
                className="icon-button"
                onClick={() => setShowGroupInfoModal(false)}
                aria-label="Close group information"
              >
                <X size={19} />
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, margin: "4px 0 12px" }}>
              <strong style={{ color: "#344054", fontSize: 14 }}>Members</strong>
              {isGroupAdmin && (
                <button
                  type="button"
                  className="module5-header-button"
                  onClick={() => {
                    setShowGroupInfoModal(false);
                    setShowMembersModal(true);
                    setGroupSearch("");
                    setSelectedGroupMembers([]);
                  }}
                >
                  <UserPlus size={15} /> Add members
                </button>
              )}
            </div>

            <div style={{ maxHeight: "min(48vh, 390px)", overflowY: "auto", borderTop: "1px solid #eaecf0" }}>
              {(activeConversation.members || []).map((member) => {
                const memberId = String(member?._id?._id || member?._id || member?.id || "");
                const adminId = String(activeConversation.groupAdmin?._id || activeConversation.groupAdmin || "");
                const isAdminMember = memberId === adminId;
                const isCurrentUser = memberId === String(user?.id || user?._id || "");
                return (
                  <div
                    key={memberId}
                    style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 2px", borderBottom: "1px solid #f2f4f7" }}
                  >
                    <Avatar name={member?.name || "Member"} size="small" />
                    <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 3 }}>
                      <strong style={{ color: "#344054", fontSize: 13 }}>
                        {member?.name || "Unknown member"}{isCurrentUser ? " (You)" : ""}
                      </strong>
                    </div>
                    {isAdminMember && (
                      <span style={{ flexShrink: 0, padding: "5px 9px", borderRadius: 20, background: "#eef2ff", color: "#4f46a5", fontSize: 11, fontWeight: 700 }}>
                        Admin
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {showMembersModal && (
        <div className="module5-modal-backdrop" onClick={() => setShowMembersModal(false)}>
          <section className="module5-modal" onClick={(e) => e.stopPropagation()}>
            <div className="module5-modal-heading"><div><span className="eyebrow">GROUP SETTINGS</span><h2>Add members</h2></div><button className="icon-button" onClick={() => setShowMembersModal(false)}><X size={19} /></button></div>
            <input className="module5-modal-input" value={groupSearch} onChange={(e) => setGroupSearch(e.target.value)} placeholder="Search people by name or email" />
            <div className="module5-selected-members">{selectedGroupMembers.map((person) => <button key={person._id} onClick={() => toggleGroupMember(person)}>{person.name} <X size={13} /></button>)}</div>
            <div className="module5-user-results">{groupSearchResults.map((person) => <button key={person._id} onClick={() => toggleGroupMember(person)}><Avatar name={person.name} size="small" /><span>{person.name}<small>{person.email}</small></span><Plus size={17} /></button>)}</div>
            <div className="module5-modal-footer"><span>{selectedGroupMembers.length} selected</span><button className="module5-primary-button" disabled={!selectedGroupMembers.length || groupBusy} onClick={addGroupMembers}>{groupBusy ? "Adding..." : "Add to group"}</button></div>
          </section>
        </div>
      )}

      {mobileSidebar && (
        <button
          className="sidebar-backdrop"
          onClick={() => setMobileSidebar(false)}
          aria-label="Close navigation"
        />
      )}
    </main>
  );
}
