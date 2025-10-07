import express from "express";
import {
  getFlowData,
  saveFlowData,
  addNode,
  deleteNode,
  createStartNode,
} from "../controller/flowController.js";

const router = express.Router();

// Flow management
router.get("/:flowId?", getFlowData);
router.post("/save/:flowId?", saveFlowData);
router.post("/add-node", addNode);
router.post("/create-start", createStartNode);
router.delete("/node/:nodeId", deleteNode);

export default router;
