import express from "express";
const router = express.Router();
import Conversation from "../model/Conversation.js";

// POST /api/conversations - Save conversation answer
router.post("/", async (req, res) => {
  try {
    const { userId, questionId, questionText, answer } = req.body;

    if (!userId || !questionId || !answer) {
      return res
        .status(400)
        .json({ error: "UserId, questionId, and answer are required" });
    }

    // Find or create conversation for this user
    let conversation = await Conversation.findOne({ userId, status: "active" });

    if (!conversation) {
      conversation = new Conversation({
        userId,
        answers: [],
        status: "active",
      });
    }

    // Add the answer
    conversation.answers.push({
      questionId,
      questionText,
      answer,
      answeredAt: new Date(),
    });

    conversation.updatedAt = new Date();

    const savedConversation = await conversation.save();
    res.status(201).json(savedConversation);
  } catch (error) {
    console.error("Error saving conversation:", error);
    res.status(500).json({ error: "Failed to save conversation" });
  }
});

// POST /api/conversations/complete - Mark conversation as complete
router.post("/complete", async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: "UserId is required" });
    }

    const conversation = await Conversation.findOneAndUpdate(
      { userId, status: "active" },
      { status: "completed", updatedAt: new Date() },
      { new: true }
    );

    if (!conversation) {
      return res.status(404).json({ error: "Active conversation not found" });
    }

    res.json(conversation);
  } catch (error) {
    console.error("Error completing conversation:", error);
    res.status(500).json({ error: "Failed to complete conversation" });
  }
});

// GET /api/conversations - Get all conversations (for admin)
router.get("/", async (req, res) => {
  try {
    const conversations = await Conversation.find({})
      .populate("answers.questionId", "text type")
      .sort({ updatedAt: -1 })
      .limit(100);

    res.json(conversations);
  } catch (error) {
    console.error("Error fetching conversations:", error);
    res.status(500).json({ error: "Failed to fetch conversations" });
  }
});

// GET /api/conversations/:userId - Get conversation by userId
router.get("/:userId", async (req, res) => {
  try {
    const conversation = await Conversation.findOne({
      userId: req.params.userId,
      status: "active",
    }).populate("answers.questionId", "text type");

    if (!conversation) {
      return res.status(404).json({ error: "Active conversation not found" });
    }

    res.json(conversation);
  } catch (error) {
    console.error("Error fetching user conversation:", error);
    res.status(500).json({ error: "Failed to fetch conversation" });
  }
});

export default router;
