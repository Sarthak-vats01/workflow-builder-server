import Question from "../model/Question.js";
import Conversation from "../model/Conversation.js";
import mongoose from "mongoose";

// ==================== GET FIRST QUESTION ====================
export const getFirstQuestion = async (req, res) => {
  try {
    const firstQuestion = await Question.findOne({ isFirst: true });

    if (!firstQuestion) {
      return res.status(404).json({
        error: "No starting question found",
        suggestion: "Create a starting question in the admin panel",
      });
    }

    const transformedQuestion = {
      _id: firstQuestion._id.toString(),
      text: firstQuestion.text,
      type: firstQuestion.type,
      options: firstQuestion.options || [],
      dataCollection: firstQuestion.dataCollection,
      messageSettings: firstQuestion.messageSettings,
      nextQuestionId: firstQuestion.nextQuestionId
        ? firstQuestion.nextQuestionId.toString()
        : null,
      isFirst: firstQuestion.isFirst,
      nodeType: firstQuestion.nodeType,
      position: firstQuestion.position,
      flowId: firstQuestion.flowId,
    };

    console.log("Sending first question:", transformedQuestion);
    res.json(transformedQuestion);
  } catch (error) {
    console.error("Error fetching first question:", error);
    res.status(500).json({ error: "Failed to fetch first question" });
  }
};

// ==================== GET QUESTION BY ID ====================
export const getQuestionById = async (req, res) => {
  try {
    const { id } = req.params;

    console.log("Looking for question with ID:", id, "Type:", typeof id);

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid question ID format" });
    }

    const question = await Question.findById(id);

    if (!question) {
      return res.status(404).json({ error: "Question not found" });
    }

    const transformedQuestion = {
      _id: question._id.toString(),
      text: question.text,
      type: question.type,
      options: question.options || [],
      dataCollection: question.dataCollection,
      messageSettings: question.messageSettings,
      nextQuestionId: question.nextQuestionId
        ? question.nextQuestionId.toString()
        : null,
      isFirst: question.isFirst,
      nodeType: question.nodeType,
      position: question.position,
      flowId: question.flowId,
    };

    console.log("Sending question:", transformedQuestion);
    res.json(transformedQuestion);
  } catch (error) {
    console.error("Error fetching question:", error);
    res.status(500).json({ error: "Failed to fetch question" });
  }
};

// ==================== PROCESS USER ANSWER ====================
export const processAnswer = async (req, res) => {
  try {
    const {
      userId,
      questionId,
      answer,
      actionType = "next_question",
      actionValue,
      buttonLabel,
    } = req.body;

    console.log("Processing answer:", {
      userId,
      questionId,
      answer,
      actionType,
    });

    // Validate required fields
    if (!userId || !questionId) {
      return res.status(400).json({
        error: "UserId and questionId are required",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({ error: "Invalid question ID format" });
    }

    // Get the question
    const question = await Question.findById(questionId);
    if (!question) {
      return res.status(404).json({ error: "Question not found" });
    }

    console.log("Found question:", question.text, "Type:", question.type);

    // Find or create conversation
    let conversation = await Conversation.findOne({
      userId,
      status: "active",
    });

    if (!conversation) {
      conversation = new Conversation({
        userId,
        answers: [],
        status: "active",
        metadata: {
          flowId: question.flowId || "default-flow",
          userAgent: req.headers["user-agent"],
          ipAddress: req.ip,
          referrer: req.headers.referer,
        },
      });
    }

    // Validate user input if required
    if (
      answer &&
      (question.dataCollection?.isRequired ||
        question.type === "data_collection")
    ) {
      const validationResult = question.validateUserInput(answer);
      if (!validationResult.isValid) {
        return res.status(400).json({
          error: "Validation failed",
          validationError: validationResult.error,
          field: question.dataCollection?.dataType,
        });
      }
    }

    // Process answer data (only if answer provided)
    if (answer && answer.trim()) {
      const answerData = {
        originalValue: answer,
        processedValue: answer.trim(),
        dataType: question.dataCollection?.dataType || "text",
        isValid: true,
        validationErrors: [],
      };

      // Update collected data if it's a data collection question
      if (question.dataCollection?.dataType) {
        conversation.updateCollectedData(
          question.dataCollection.dataType,
          answer
        );
      }

      // Add answer to conversation
      conversation.answers.push({
        questionId,
        questionText: question.text,
        answer,
        answerType: question.type,
        answerData,
        actionData: {
          actionType: actionType || "next_question",
          actionValue: actionValue || null,
          buttonLabel: buttonLabel || null,
        },
      });

      // Update analytics
      if (!conversation.analytics) conversation.analytics = {};
      conversation.analytics.questionsAnswered = conversation.answers.length;
      if (conversation.calculateCompletionRate) {
        conversation.calculateCompletionRate();
      }

      await conversation.save();
      console.log("Conversation saved with answer:", answer);
    }

    // ✅ SMART HYBRID ROUTING LOGIC
    let nextQuestion = null;
    let selectedOption = null;

    // PRIORITY 1: Check if question has options (modern routing)
    if (question.options && question.options.length > 0) {
      console.log("🔄 Using options-based routing");

      if (question.type === "choice") {
        // Find selected option for choice questions
        selectedOption = question.options.find((opt) => opt.label === answer);
        console.log("🔗 Selected choice option:", selectedOption);
      } else {
        // Use first option for non-choice questions with options
        selectedOption = question.options[0];
        console.log("🔗 Using first option for routing:", selectedOption);
      }

      if (selectedOption) {
        console.log("🔄 Processing selected option:", selectedOption);

        // Handle external link actions
        if (selectedOption.actionType === "external_link") {
          console.log(
            "🔗 Processing external link:",
            selectedOption.actionValue
          );

          // Check for follow-up question after external link
          if (
            selectedOption.nextQuestionId &&
            selectedOption.nextQuestionId !== "END_CONVERSATION" &&
            selectedOption.nextQuestionId.trim() !== ""
          ) {
            const followUpQuestion = await Question.findById(
              selectedOption.nextQuestionId
            );
            if (followUpQuestion) {
              return res.json({
                action: "external_link_with_followup",
                url: selectedOption.actionValue,
                conversation: conversation,
                message: "Opening external link and continuing...",
                nextQuestion: transformQuestion(followUpQuestion),
              });
            }
          }

          return res.json({
            action: "external_link",
            url: selectedOption.actionValue,
            conversation: conversation,
            message: "Opening external link...",
          });
        }
        // Handle end conversation actions
        else if (
          selectedOption.actionType === "end_conversation" ||
          selectedOption.nextQuestionId === "END_CONVERSATION"
        ) {
          console.log("🔚 Ending conversation via option");
          conversation.status = "completed";
          await conversation.save();
          return res.json({
            action: "end_conversation",
            conversation: conversation,
            message: "Thank you for your time! We'll get back to you soon.",
          });
        }
        // Handle next question routing
        else if (
          selectedOption.nextQuestionId &&
          selectedOption.nextQuestionId !== "END_CONVERSATION" &&
          selectedOption.nextQuestionId.trim() !== ""
        ) {
          nextQuestion = await Question.findById(selectedOption.nextQuestionId);
          console.log(
            "✅ Found next question via options:",
            nextQuestion?.text
          );
        }
      }
    }

    // PRIORITY 2: Fallback to legacy nextQuestionId (simple routing)
    if (!nextQuestion && question.nextQuestionId) {
      console.log(
        "🔄 Using legacy nextQuestionId routing:",
        question.nextQuestionId
      );

      if (question.nextQuestionId === "END_CONVERSATION") {
        console.log("🔚 Ending conversation via legacy field");
        conversation.status = "completed";
        await conversation.save();
        return res.json({
          action: "end_conversation",
          conversation: conversation,
          message: "Thank you for your time! We'll get back to you soon.",
        });
      } else {
        nextQuestion = await Question.findById(question.nextQuestionId);
        console.log(
          "✅ Found next question via legacy field:",
          nextQuestion?.text
        );
      }
    }

    // Continue to next question or end conversation
    if (nextQuestion) {
      console.log("➡️ Proceeding to next question:", nextQuestion.text);

      res.json({
        action: "next_question",
        conversation: conversation,
        nextQuestion: transformQuestion(nextQuestion),
        collectedData: conversation.collectedData,
      });
    } else {
      // No next question found, end conversation
      console.log("🔚 No next question found, ending conversation");
      conversation.status = "completed";
      if (conversation.analytics && conversation.metadata?.startedAt) {
        conversation.analytics.sessionDuration =
          Date.now() - new Date(conversation.metadata.startedAt).getTime();
      }
      await conversation.save();

      res.json({
        action: "end_conversation",
        conversation: conversation,
        message: "Thank you for your time! We'll get back to you soon.",
        collectedData: conversation.collectedData,
      });
    }
  } catch (error) {
    console.error("Error processing answer:", error);
    res.status(500).json({
      error: "Failed to process answer",
      details: error.message,
    });
  }
};

// ✅ Helper function to transform questions consistently
function transformQuestion(question) {
  return {
    _id: question._id.toString(),
    text: question.text,
    type: question.type,
    options: question.options || [],
    dataCollection: question.dataCollection,
    messageSettings: question.messageSettings,
    nextQuestionId: question.nextQuestionId?.toString() || null,
    isFirst: question.isFirst,
    nodeType: question.nodeType,
  };
}

// ==================== GET ALL QUESTIONS (ADMIN) ====================
export const getAllQuestions = async (req, res) => {
  try {
    const { flowId = "default-flow" } = req.query;

    const questions = await Question.find({ flowId })
      .populate("nextQuestionId", "text type")
      .populate("options.nextQuestionId", "text type")
      .sort({ createdAt: -1 });

    res.json(questions);
  } catch (error) {
    console.error("Error fetching questions:", error);
    res.status(500).json({ error: "Failed to fetch questions" });
  }
};

// ==================== CREATE QUESTION ====================
export const createQuestion = async (req, res) => {
  try {
    const questionData = req.body;

    // Validation
    if (!questionData.text || !questionData.type) {
      return res.status(400).json({ error: "Text and type are required" });
    }

    // If this is set as first question, unset others
    if (questionData.isFirst) {
      await Question.updateMany(
        { flowId: questionData.flowId || "default-flow" },
        { isFirst: false }
      );
    }

    const question = new Question(questionData);
    const savedQuestion = await question.save();

    res.status(201).json(savedQuestion);
  } catch (error) {
    console.error("Error creating question:", error);
    res.status(500).json({ error: "Failed to create question" });
  }
};

// ==================== UPDATE QUESTION ====================
export const updateQuestion = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    console.log("Updating question:", id, updates);

    // Validate ObjectId format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid question ID format" });
    }

    // If setting as first question, unset others
    if (updates.isFirst) {
      await Question.updateMany(
        {
          flowId: updates.flowId || "default-flow",
          _id: { $ne: id },
        },
        { isFirst: false }
      );
    }

    const updatedQuestion = await Question.findByIdAndUpdate(
      id,
      { ...updates, updatedAt: new Date() },
      { new: true, runValidators: true }
    );

    if (!updatedQuestion) {
      return res.status(404).json({ error: "Question not found" });
    }

    res.json(updatedQuestion);
  } catch (error) {
    console.error("Error updating question:", error);
    res
      .status(500)
      .json({ error: "Failed to update question", details: error.message });
  }
};

// ==================== DELETE QUESTION ====================
export const deleteQuestion = async (req, res) => {
  try {
    const { id } = req.params;

    // ✅ FIXED: Added validation
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid question ID format" });
    }

    // Remove references to this question
    await Question.updateMany({ nextQuestionId: id }, { nextQuestionId: null });

    // ✅ FIXED: Properly remove option references
    await Question.updateMany(
      { "options.nextQuestionId": id },
      { $set: { "options.$[elem].nextQuestionId": null } },
      { arrayFilters: [{ "elem.nextQuestionId": id }] }
    );

    const deletedQuestion = await Question.findByIdAndDelete(id);

    if (!deletedQuestion) {
      return res.status(404).json({ error: "Question not found" });
    }

    res.json({ message: "Question deleted successfully" });
  } catch (error) {
    console.error("Error deleting question:", error);
    res.status(500).json({ error: "Failed to delete question" });
  }
};
