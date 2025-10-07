import express from "express";
import {
  getFirstQuestion,
  getQuestionById,
  processAnswer,
  getAllQuestions,
  createQuestion,
  updateQuestion,
  deleteQuestion,
} from "../controller/questionController.js";

const router = express.Router();

// ==================== WIDGET ROUTES ====================
router.get("/start", getFirstQuestion);
router.get("/:id", getQuestionById);
router.post("/answer", processAnswer);

// ==================== ADMIN ROUTES ====================
router.get("/", getAllQuestions);
router.post("/", createQuestion);
router.put("/:id", updateQuestion);
router.delete("/:id", deleteQuestion);

export default router;
