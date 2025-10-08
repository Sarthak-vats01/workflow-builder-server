import express from "express";
const router = express.Router();
import Conversation from "../model/Conversation.js";

// POST /api/conversations - Save conversation answer
router.post("/", async (req, res) => {
  try {
    const { userId, questionId, questionText, answer, uniquePartnerId } =
      req.body;

    // ✅ UPDATED: Require uniquePartnerId
    if (!userId || !questionId || !answer || !uniquePartnerId) {
      return res.status(400).json({
        error: "UserId, questionId, answer, and uniquePartnerId are required",
      });
    }

    // ✅ UPDATED: Find or create conversation for this user AND partner
    let conversation = await Conversation.findOne({
      userId,
      uniquePartnerId, // ✅ NEW: Filter by partner
      status: "active",
    });

    if (!conversation) {
      conversation = new Conversation({
        userId,
        uniquePartnerId, // ✅ NEW: Include partner ID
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
    const { userId, uniquePartnerId } = req.body;

    // ✅ UPDATED: Require both userId and uniquePartnerId
    if (!userId || !uniquePartnerId) {
      return res.status(400).json({
        error: "UserId and uniquePartnerId are required",
      });
    }

    // ✅ UPDATED: Filter by both user and partner
    const conversation = await Conversation.findOneAndUpdate(
      {
        userId,
        uniquePartnerId, // ✅ NEW: Filter by partner
        status: "active",
      },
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

// GET /api/conversations - Get all conversations for a partner (admin)
router.get("/", async (req, res) => {
  try {
    const { uniquePartnerId } = req.query;

    // ✅ NEW: Require uniquePartnerId for admin view
    if (!uniquePartnerId) {
      return res.status(400).json({
        error: "uniquePartnerId is required",
      });
    }

    // ✅ UPDATED: Filter conversations by partner
    const conversations = await Conversation.find({ uniquePartnerId })
      .populate("answers.questionId", "text type")
      .sort({ updatedAt: -1 })
      .limit(100);

    res.json(conversations);
  } catch (error) {
    console.error("Error fetching conversations:", error);
    res.status(500).json({ error: "Failed to fetch conversations" });
  }
});

// GET /api/conversations/:userId - Get conversation by userId for a partner
router.get("/:userId", async (req, res) => {
  try {
    const { uniquePartnerId } = req.query;

    // ✅ NEW: Require uniquePartnerId
    if (!uniquePartnerId) {
      return res.status(400).json({
        error: "uniquePartnerId is required",
      });
    }

    // ✅ UPDATED: Filter by both user and partner
    const conversation = await Conversation.findOne({
      userId: req.params.userId,
      uniquePartnerId, // ✅ NEW: Filter by partner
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
