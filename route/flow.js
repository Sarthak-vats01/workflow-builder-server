import express from "express";
import {
  getFlowData,
  saveFlowData,
  addNode,
  deleteNode,
  createStartNode,
} from "../controller/flowController.js";

const router = express.Router();

// ✅ UPDATED: Flow management with uniquePartnerId in URL paths
router.get("/:uniquePartnerId/:flowId?", getFlowData);
router.post("/save/:uniquePartnerId/:flowId?", saveFlowData);
router.post("/add-node", addNode);
router.post("/create-start", createStartNode);
router.delete("/node/:nodeId", deleteNode);

export default router;
