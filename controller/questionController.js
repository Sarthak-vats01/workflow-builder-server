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

    // For message type questions with auto-advance, handle specially
    if (question.type === "message" && question.messageSettings?.autoAdvance) {
      if (question.nextQuestionId) {
        const nextQuestion = await Question.findById(question.nextQuestionId);
        if (nextQuestion) {
          const transformedNext = {
            _id: nextQuestion._id.toString(),
            text: nextQuestion.text,
            type: nextQuestion.type,
            options: nextQuestion.options || [],
            dataCollection: nextQuestion.dataCollection,
            messageSettings: nextQuestion.messageSettings,
            nextQuestionId: nextQuestion.nextQuestionId
              ? nextQuestion.nextQuestionId.toString()
              : null,
            isFirst: nextQuestion.isFirst,
            nodeType: nextQuestion.nodeType,
          };

          return res.json({
            action: "next_question",
            nextQuestion: transformedNext,
          });
        }
      }

      return res.json({
        action: "end_conversation",
        message: "Thank you for your time!",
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

    // Determine next question
    let nextQuestion = null;

    if (question.type === "choice") {
      // ✅ FIXED: For choice questions, find the selected option
      const selectedOption = question.options.find(
        (opt) => opt.label === answer
      );

      if (selectedOption) {
        console.log("🔗 Selected option:", selectedOption);

        // ✅ FIXED: Handle option-specific action types properly
        if (selectedOption.actionType === "external_link") {
          console.log(
            "🔗 Processing external link:",
            selectedOption.actionValue
          );
          console.log("🔗 Next question ID:", selectedOption.nextQuestionId);

          // ✅ FIXED: Check for follow-up question FIRST
          if (
            selectedOption.nextQuestionId &&
            selectedOption.nextQuestionId !== "END_CONVERSATION" &&
            selectedOption.nextQuestionId.trim() !== ""
          ) {
            console.log("🔗 Looking for follow-up question...");
            const followUpQuestion = await Question.findById(
              selectedOption.nextQuestionId
            );

            if (followUpQuestion) {
              console.log(
                "🔗 Found follow-up question:",
                followUpQuestion.text
              );

              // ✅ FIXED: Return external_link_with_followup action
              return res.json({
                action: "external_link_with_followup",
                url: selectedOption.actionValue,
                conversation: conversation,
                message: "Opening external link and continuing...",
                nextQuestion: {
                  _id: followUpQuestion._id.toString(),
                  text: followUpQuestion.text,
                  type: followUpQuestion.type,
                  options: followUpQuestion.options || [],
                  dataCollection: followUpQuestion.dataCollection,
                  messageSettings: followUpQuestion.messageSettings,
                  nextQuestionId: followUpQuestion.nextQuestionId
                    ? followUpQuestion.nextQuestionId.toString()
                    : null,
                  isFirst: followUpQuestion.isFirst,
                  nodeType: followUpQuestion.nodeType,
                },
              });
            } else {
              console.log("🔗 Follow-up question not found in database");
            }
          } else {
            console.log("🔗 No follow-up question specified");
          }

          // ✅ FIXED: No follow-up question - just external link
          return res.json({
            action: "external_link",
            url: selectedOption.actionValue,
            conversation: conversation,
            message: "Opening external link...",
          });
        } else if (selectedOption.actionType === "end_conversation") {
          conversation.status = "completed";
          await conversation.save();
          return res.json({
            action: "end_conversation",
            conversation: conversation,
            message: "Thank you for your time! We'll get back to you soon.",
          });
        } else if (
          selectedOption.nextQuestionId &&
          selectedOption.nextQuestionId !== "END_CONVERSATION" &&
          selectedOption.nextQuestionId.trim() !== ""
        ) {
          // ✅ FIXED: Handle regular next question routing
          nextQuestion = await Question.findById(selectedOption.nextQuestionId);
        }
      }
    } else if (question.nextQuestionId) {
      // For text/data collection questions
      nextQuestion = await Question.findById(question.nextQuestionId);
    }

    if (nextQuestion) {
      // Transform next question to ensure proper ID format
      const transformedNext = {
        _id: nextQuestion._id.toString(),
        text: nextQuestion.text,
        type: nextQuestion.type,
        options: nextQuestion.options || [],
        dataCollection: nextQuestion.dataCollection,
        messageSettings: nextQuestion.messageSettings,
        nextQuestionId: nextQuestion.nextQuestionId
          ? nextQuestion.nextQuestionId.toString()
          : null,
        isFirst: nextQuestion.isFirst,
        nodeType: nextQuestion.nodeType,
      };

      console.log("Next question found:", transformedNext.text);

      res.json({
        action: "next_question",
        conversation: conversation,
        nextQuestion: transformedNext,
        collectedData: conversation.collectedData,
      });
    } else {
      // No next question, end conversation
      conversation.status = "completed";
      if (conversation.analytics && conversation.metadata?.startedAt) {
        conversation.analytics.sessionDuration =
          Date.now() - new Date(conversation.metadata.startedAt).getTime();
      }
      await conversation.save();

      console.log("No next question found, ending conversation");

      res.json({
        action: "end_conversation",
        conversation: conversation,
        message: "Thank you for your time! We'll get back to you soon.",
        collectedData: conversation.collectedData,
      });
    }
  } catch (error) {
    console.error("Error processing answer:", error);
    res
      .status(500)
      .json({ error: "Failed to process answer", details: error.message });
  }
};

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
