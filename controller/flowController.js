import Question from "../model/Question.js";
import mongoose from "mongoose";

export const getFlowData = async (req, res) => {
  try {
    const { flowId = "default-flow", uniquePartnerId } = req.params;

    // ✅ NEW: Require uniquePartnerId for multi-tenant support
    if (!uniquePartnerId) {
      return res.status(400).json({
        error: "uniquePartnerId is required",
      });
    }

    const questions = await Question.find({
      flowId,
      uniquePartnerId, // ✅ NEW: Filter by partner
    })
      .populate("nextQuestionId", "text nodeType type")
      .populate("options.nextQuestionId", "text nodeType type")
      .sort({ createdAt: 1 });

    // Transform to flow builder format with enhanced data
    const nodes = questions.map((q) => ({
      id: q._id.toString(),
      type: q.nodeType,
      position: q.position,
      data: {
        text: q.text,
        questionType: q.type,
        options: q.options || [],
        dataCollection: q.dataCollection,
        messageSettings: q.messageSettings,
        nextQuestionId: q.nextQuestionId?._id?.toString() || null,
        isFirst: q.isFirst,
        parentQuestionId: q.parentQuestionId?.toString() || null,
        metadata: q.metadata,
        uniquePartnerId: q.uniquePartnerId, // ✅ NEW: Include partner ID
      },
    }));

    // Generate edges for visual connections
    const edges = [];
    questions.forEach((q) => {
      const sourceId = q._id.toString();

      if (q.type === "choice" && q.options) {
        q.options.forEach((option, index) => {
          if (option.nextQuestionId) {
            edges.push({
              id: `${sourceId}-option-${index}`,
              source: sourceId,
              target: option.nextQuestionId.toString(),
              label: option.label,
              type: "smoothstep",
              animated: option.actionType === "external_link",
              style:
                option.actionType === "external_link"
                  ? { stroke: "#3b82f6", strokeDasharray: "5,5" }
                  : { stroke: "#6366f1" },
            });
          }
        });
      } else if (q.nextQuestionId) {
        edges.push({
          id: `${sourceId}-next`,
          source: sourceId,
          target: q.nextQuestionId.toString(),
          type: "smoothstep",
          animated: q.messageSettings?.autoAdvance || false,
        });
      }
    });

    res.json({ nodes, edges });
  } catch (error) {
    console.error("Error fetching flow data:", error);
    res.status(500).json({ error: "Failed to fetch flow data" });
  }
};

export const addNode = async (req, res) => {
  try {
    const { parentId, nodeType, position, uniquePartnerId } = req.body;

    // ✅ NEW: Require uniquePartnerId
    if (!uniquePartnerId) {
      return res.status(400).json({
        error: "uniquePartnerId is required",
      });
    }

    // Create new question node with enhanced defaults
    const defaultData = getDefaultNodeData(nodeType);

    const newQuestion = new Question({
      ...defaultData,
      nodeType,
      position,
      uniquePartnerId, // ✅ NEW: Include partner ID
      parentQuestionId: mongoose.Types.ObjectId.isValid(parentId)
        ? parentId
        : null,
      flowId: "default-flow",
    });

    const savedQuestion = await newQuestion.save();

    // ✅ UPDATED: Update parent to connect to new node (with partner validation)
    if (parentId && mongoose.Types.ObjectId.isValid(parentId)) {
      const parent = await Question.findOne({
        _id: parentId,
        uniquePartnerId, // ✅ NEW: Ensure parent belongs to same partner
      });
      if (parent && parent.type === "text") {
        parent.nextQuestionId = savedQuestion._id;
        await parent.save();
      }
    }

    res.status(201).json({
      id: savedQuestion._id.toString(),
      type: savedQuestion.nodeType,
      position: savedQuestion.position,
      data: {
        text: savedQuestion.text,
        questionType: savedQuestion.type,
        options: savedQuestion.options,
        dataCollection: savedQuestion.dataCollection,
        messageSettings: savedQuestion.messageSettings,
        nextQuestionId: savedQuestion.nextQuestionId?.toString() || null,
        isFirst: savedQuestion.isFirst,
        parentQuestionId: savedQuestion.parentQuestionId?.toString() || null,
        uniquePartnerId: savedQuestion.uniquePartnerId, // ✅ NEW: Include in response
      },
    });
  } catch (error) {
    console.error("Error adding node:", error);
    res.status(500).json({ error: "Failed to add node" });
  }
};

// Helper function for default node data
function getDefaultNodeData(nodeType) {
  const defaults = {
    "text-input": {
      text: "Please enter your response",
      type: "text",
    },
    "multiple-choice": {
      text: "Please select an option",
      type: "choice",
      options: [],
    },
    "data-collection": {
      text: "Please provide the following information",
      type: "data_collection",
      dataCollection: {
        isRequired: true,
        dataType: "text",
        placeholder: "Enter your response...",
        validation: {
          minLength: 0,
          maxLength: 500,
          errorMessage: "Please enter a valid response",
        },
      },
    },
    message: {
      text: "Here is some information for you",
      type: "message",
      messageSettings: {
        autoAdvance: true,
        delay: 1500,
        showTypingIndicator: true,
      },
    },
    end: {
      text: "Thank you for your time!",
      type: "end",
    },
  };

  return defaults[nodeType] || defaults["text-input"];
}

// ... rest of the controller functions remain the same
export const saveFlowData = async (req, res) => {
  try {
    const { nodes, edges } = req.body;
    const { flowId = "default-flow", uniquePartnerId } = req.params;

    // ✅ NEW: Require uniquePartnerId
    if (!uniquePartnerId) {
      return res.status(400).json({
        error: "uniquePartnerId is required",
      });
    }

    for (const node of nodes) {
      if (!mongoose.Types.ObjectId.isValid(node.id)) {
        continue;
      }

      try {
        // ✅ UPDATED: Only update nodes that belong to this partner
        await Question.findOneAndUpdate(
          {
            _id: node.id,
            uniquePartnerId, // ✅ NEW: Ensure node belongs to partner
          },
          {
            position: node.position,
            text: node.data.text,
            type: node.data.questionType,
            options: node.data.options || [],
            dataCollection: node.data.dataCollection,
            messageSettings: node.data.messageSettings,
            nextQuestionId:
              node.data.nextQuestionId &&
              mongoose.Types.ObjectId.isValid(node.data.nextQuestionId)
                ? node.data.nextQuestionId
                : null,
            isFirst: node.data.isFirst || false,
            nodeType: node.type,
            updatedAt: new Date(),
          }
        );
      } catch (updateError) {
        console.error(`Error updating node ${node.id}:`, updateError.message);
      }
    }

    res.json({ success: true, message: "Flow saved successfully" });
  } catch (error) {
    console.error("Error saving flow:", error);
    res.status(500).json({ error: "Failed to save flow" });
  }
};

export const deleteNode = async (req, res) => {
  try {
    const { nodeId } = req.params;
    const { uniquePartnerId } = req.query; // ✅ NEW: Get from query params

    if (!mongoose.Types.ObjectId.isValid(nodeId)) {
      return res.status(400).json({ error: "Invalid node ID format" });
    }

    // ✅ NEW: Optional partner validation for extra security
    if (uniquePartnerId) {
      const nodeToDelete = await Question.findOne({
        _id: nodeId,
        uniquePartnerId,
      });
      if (!nodeToDelete) {
        return res.status(404).json({
          error: "Node not found for this partner",
        });
      }
    }

    // ✅ UPDATED: Remove references to this node (partner-specific if provided)
    const updateFilter = uniquePartnerId
      ? { nextQuestionId: nodeId, uniquePartnerId }
      : { nextQuestionId: nodeId };

    await Question.updateMany(updateFilter, { nextQuestionId: null });

    // ✅ UPDATED: Remove option references (partner-specific if provided)
    const optionFilter = uniquePartnerId
      ? { "options.nextQuestionId": nodeId, uniquePartnerId }
      : { "options.nextQuestionId": nodeId };

    await Question.updateMany(optionFilter, {
      $pull: { options: { nextQuestionId: nodeId } },
    });

    // Delete the node
    await Question.findByIdAndDelete(nodeId);

    res.json({ success: true, message: "Node deleted successfully" });
  } catch (error) {
    console.error("Error deleting node:", error);
    res.status(500).json({ error: "Failed to delete node" });
  }
};

export const createStartNode = async (req, res) => {
  try {
    const { uniquePartnerId } = req.body;

    // ✅ NEW: Require uniquePartnerId
    if (!uniquePartnerId) {
      return res.status(400).json({
        error: "uniquePartnerId is required",
      });
    }

    // ✅ UPDATED: Check for existing start node for THIS PARTNER
    const existingStart = await Question.findOne({
      isFirst: true,
      uniquePartnerId,
    });

    if (existingStart) {
      return res.json({
        id: existingStart._id.toString(),
        type: existingStart.nodeType || "start",
        position: existingStart.position || { x: 400, y: 100 },
        data: {
          text: existingStart.text,
          questionType: existingStart.type,
          options: existingStart.options || [],
          dataCollection: existingStart.dataCollection,
          messageSettings: existingStart.messageSettings,
          nextQuestionId: existingStart.nextQuestionId?.toString() || null,
          isFirst: true,
          parentQuestionId: null,
          uniquePartnerId: existingStart.uniquePartnerId, // ✅ NEW: Include in response
        },
      });
    }

    const startNode = new Question({
      text: "Welcome! How can we help you?",
      type: "choice",
      nodeType: "start",
      position: { x: 400, y: 100 },
      isFirst: true,
      flowId: "default-flow",
      uniquePartnerId, // ✅ NEW: Include partner ID
      options: [],
    });

    const saved = await startNode.save();

    res.status(201).json({
      id: saved._id.toString(),
      type: saved.nodeType,
      position: saved.position,
      data: {
        text: saved.text,
        questionType: saved.type,
        options: saved.options,
        dataCollection: saved.dataCollection,
        messageSettings: saved.messageSettings,
        nextQuestionId: null,
        isFirst: true,
        parentQuestionId: null,
        uniquePartnerId: saved.uniquePartnerId, // ✅ NEW: Include in response
      },
    });
  } catch (error) {
    console.error("Error creating start node:", error);
    res.status(500).json({ error: "Failed to create start node" });
  }
};
