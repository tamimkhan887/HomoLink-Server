import { Router } from "express";
import { requireAuth } from "../auth/auth.middleware";
import { requireActiveUser } from "../authorization/authorization.middleware";
import {
  handleChat,
  handleCreateConversation,
  handleDeleteConversation,
  handleGetConversation,
  handleGetSuggestions,
  handleListConversations,
} from "./ai.controller";

const aiRouter = Router();

// Public suggested prompts for the Hemo Assistant widget
aiRouter.get("/suggestions", handleGetSuggestions);

// Protected AI endpoints (ownership, rate limiting, and context scoped to req.auth.user)
aiRouter.use(requireAuth, requireActiveUser);

aiRouter.post("/chat", handleChat);
aiRouter.get("/conversations", handleListConversations);
aiRouter.post("/conversations", handleCreateConversation);
aiRouter.get("/conversations/:id", handleGetConversation);
aiRouter.delete("/conversations/:id", handleDeleteConversation);

export { aiRouter };
