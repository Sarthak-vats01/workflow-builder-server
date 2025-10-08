import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    uniquePartnerId: {
      type: String,
      required: true,
      index: true,
    },

    // ==================== ENHANCED ANSWERS WITH DATA COLLECTION ====================
    answers: [
      {
        questionId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Question",
          required: true,
        },
        questionText: {
          type: String,
          required: true,
        },
        answer: {
          type: String,
          required: true,
        },
        answerType: {
          type: String,
          enum: ["text", "choice", "data_collection"],
          required: true,
        },
        // Enhanced answer data
        answerData: {
          originalValue: String, // Raw user input
          processedValue: String, // Cleaned/processed value
          dataType: String, // email, phone, etc.
          isValid: Boolean,
          validationErrors: [String],
        },
        // Button action data
        actionData: {
          actionType: String, // next_question, external_link, etc.
          actionValue: String, // URL or other action data
          buttonLabel: String,
        },
        answeredAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    // ==================== COLLECTED USER DATA ====================
    collectedData: {
      email: {
        value: String,
        collectedAt: Date,
        verified: { type: Boolean, default: false },
      },
      phone: {
        value: String,
        collectedAt: Date,
        verified: { type: Boolean, default: false },
      },
      name: {
        value: String,
        collectedAt: Date,
      },
      // Custom data fields
      customFields: [
        {
          fieldName: String,
          fieldValue: String,
          dataType: String,
          collectedAt: Date,
        },
      ],
    },

    // ==================== CONVERSATION METADATA ====================
    metadata: {
      startedAt: { type: Date, default: Date.now },
      lastActivityAt: { type: Date, default: Date.now },
      totalQuestions: { type: Number, default: 0 },
      completionRate: { type: Number, default: 0 }, // percentage
      userAgent: String,
      ipAddress: String,
      referrer: String,
      flowId: { type: String, default: "default-flow" },
    },

    // ==================== CONVERSATION STATUS ====================
    status: {
      type: String,
      enum: ["active", "completed", "abandoned", "transferred"],
      default: "active",
    },

    // ==================== ANALYTICS DATA ====================
    analytics: {
      sessionDuration: Number, // milliseconds
      questionsAnswered: Number,
      dataFieldsCompleted: Number,
      externalLinksClicked: [String],
      abandonedAt: {
        questionId: mongoose.Schema.Types.ObjectId,
        questionText: String,
        timestamp: Date,
      },
    },
  },
  {
    timestamps: true,
  }
);

// ==================== INDEXES ====================
conversationSchema.index({ userId: 1, status: 1 });
conversationSchema.index({ "metadata.startedAt": -1 });
conversationSchema.index({ "collectedData.email.value": 1 });
conversationSchema.index({ uniquePartnerId: 1, status: 1 });
conversationSchema.index({ uniquePartnerId: 1, userId: 1, status: 1 });

// ==================== METHODS ====================
conversationSchema.methods.updateCollectedData = function (dataType, value) {
  if (!this.collectedData) {
    this.collectedData = {};
  }

  if (["email", "phone", "name"].includes(dataType)) {
    this.collectedData[dataType] = {
      value: value,
      collectedAt: new Date(),
    };
  } else {
    // Custom field
    if (!this.collectedData.customFields) {
      this.collectedData.customFields = [];
    }

    this.collectedData.customFields.push({
      fieldName: dataType,
      fieldValue: value,
      dataType: "text",
      collectedAt: new Date(),
    });
  }

  this.metadata.lastActivityAt = new Date();
};

conversationSchema.methods.calculateCompletionRate = function () {
  const totalAnswers = this.answers.length;
  const validAnswers = this.answers.filter(
    (a) => a.answerData?.isValid !== false
  ).length;
  this.metadata.completionRate =
    totalAnswers > 0 ? (validAnswers / totalAnswers) * 100 : 0;
};

export default mongoose.model("Conversation", conversationSchema);
