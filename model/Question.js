import mongoose from "mongoose";

const questionSchema = new mongoose.Schema(
  {
    uniquePartnerId: {
      type: String,
      required: true,
      index: true, // For faster queries
    },
    text: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: ["choice", "data_collection", "message", "end"],
      required: true,
    },

    // Options for choice questions
    options: [
      {
        label: {
          type: String,
          required: true,
        },
        actionType: {
          type: String,
          enum: ["next_question", "external_link"],
          default: "next_question",
        },
        actionValue: {
          type: String, // For external URLs
          default: null,
        },
        // ✅ FIXED: Allow special values or ObjectIds
        nextQuestionId: {
          type: mongoose.Schema.Types.Mixed, // ✅ Allows strings AND ObjectIds
          default: null,
        },
        buttonStyle: {
          variant: {
            type: String,
            enum: [
              "primary",
              "secondary",
              "success",
              "warning",
              "danger",
              "link",
            ],
            default: "primary",
          },
          size: {
            type: String,
            enum: ["small", "medium", "large"],
            default: "medium",
          },
        },
      },
    ],

    // For non-choice questions
    nextQuestionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Question",
      default: null,
    },

    // Data collection settings
    dataCollection: {
      isRequired: { type: Boolean, default: false },
      dataType: {
        type: String,
        enum: ["text", "email", "phone", "name", "number", "url"],
        default: "text",
      },
      placeholder: { type: String, default: "" },
      validation: {
        minLength: { type: Number, default: 0 },
        maxLength: { type: Number, default: 500 },
        errorMessage: { type: String, default: "" },
      },
    },

    // Message settings
    messageSettings: {
      autoAdvance: { type: Boolean, default: false },
      delay: { type: Number, default: 1500 },
      showTypingIndicator: { type: Boolean, default: true },
    },

    // Flow metadata
    isFirst: { type: Boolean, default: false },
    position: {
      x: { type: Number, default: 0 },
      y: { type: Number, default: 0 },
    },
    flowId: { type: String, default: "default-flow" },
  },
  {
    timestamps: true,
  }
);

// ==================== INDEXES ====================
questionSchema.index({ isFirst: 1 });
questionSchema.index({ flowId: 1 });
questionSchema.index({ nodeType: 1 });
questionSchema.index({ "dataCollection.dataType": 1 });

questionSchema.index({ uniquePartnerId: 1, flowId: 1 });
questionSchema.index({ uniquePartnerId: 1, isFirst: 1 });

// ==================== VALIDATION METHODS ====================
questionSchema.methods.validateUserInput = function (input) {
  if (!this.dataCollection || !this.dataCollection.isRequired) {
    return { isValid: true };
  }

  const { dataType, validation } = this.dataCollection;

  // Check required field
  if (!input || input.trim().length === 0) {
    return {
      isValid: false,
      error: "This field is required",
    };
  }

  // Length validation
  if (validation.minLength && input.length < validation.minLength) {
    return {
      isValid: false,
      error: `Minimum ${validation.minLength} characters required`,
    };
  }

  if (validation.maxLength && input.length > validation.maxLength) {
    return {
      isValid: false,
      error: `Maximum ${validation.maxLength} characters allowed`,
    };
  }

  // Data type validation
  switch (dataType) {
    case "email":
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(input)) {
        return {
          isValid: false,
          error: "Please enter a valid email address",
        };
      }
      break;

    case "phone":
      const phoneRegex = /^[\+]?[1-9][\d]{0,15}$/;
      if (!phoneRegex.test(input.replace(/[\s\-\(\)]/g, ""))) {
        return {
          isValid: false,
          error: "Please enter a valid phone number",
        };
      }
      break;

    case "number":
      if (isNaN(Number(input))) {
        return {
          isValid: false,
          error: "Please enter a valid number",
        };
      }
      break;

    case "url":
      try {
        new URL(input);
      } catch {
        return {
          isValid: false,
          error: "Please enter a valid URL",
        };
      }
      break;

    case "name":
      const nameRegex = /^[a-zA-Z\s]{2,50}$/;
      if (!nameRegex.test(input)) {
        return {
          isValid: false,
          error: "Please enter a valid name (2-50 characters, letters only)",
        };
      }
      break;
  }

  // Custom pattern validation
  if (validation.pattern) {
    const customRegex = new RegExp(validation.pattern);
    if (!customRegex.test(input)) {
      return {
        isValid: false,
        error: validation.errorMessage || "Invalid input format",
      };
    }
  }

  return { isValid: true };
};

// ✅ FIXED: Use ES Module export syntax instead of module.exports
const Question = mongoose.model("Question", questionSchema);
export default Question;
