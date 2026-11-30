import { llmConfig } from "@config";
import type { Request, Response } from "express";
import { asyncHandler } from "@utils";
import { startScheduler, stopScheduler } from "@services";
import { agentClients } from "@scheduler";

import { randomUUID } from "crypto";
import { HumanMessage } from "@langchain/core/messages";
import { mmautoAgent } from "@/agent/graph";
import { resetPg, resetNeo4j } from "@models";
import { addClient, send } from "@utils";
import { sseConfig } from "@config";

export const startDetectionJob = async (req: Request, res: Response) => {
  const { interval } = res.locals.body;
  const removeClient = addClient(res, agentClients);
  const jobMeta = await startScheduler(agentClients, interval);
  
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'cache-control': 'no-cache',
    'connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  send(res, 'detection', { status: "scheduled", ...jobMeta });
   
  const heartbeat = setInterval(() => res.write(': ping\n\n'), sseConfig.heartbeat);

  req.on('close', () => {
    clearInterval(heartbeat);
    removeClient();
  });
};

export const stopDetectionJob = asyncHandler(
  async (_: Request, res: Response) => {
    const { mode } = res.locals.body;
    const result = await stopScheduler(mode);

    if ("statusMessage" in result) {
      return res.status(500).json(result);
    }
    return res.status(200).json({ ...result });
  },
);

export const followUp = asyncHandler(
  async (req: Request, res: Response) => {
    try {

      const body = req.body!
      const messageId = body.events?.at(0).message_id;
      const from = body.events?.at(0).from;
      const timestamp = body.events?.at(0).timestamp;
      const textBody = body.events?.at(0).text_body;
      const responseMetadata = {
        message_id: messageId,
        sender: from,
        received_at: new Date(timestamp).toISOString(),
        text_body: textBody,
      }

      res.status(202).send('Accepted');

      const recursionLimit = llmConfig.recursionLimit;
      const autoThreadId = `mmauto-${new Date().toISOString()}-${randomUUID().slice(0, 12)}`;
      const autoConfig = {
        configurable: { thread_id: autoThreadId },
        recursionLimit: recursionLimit,
      };

      const humanMessage = new HumanMessage(`
      Follow-up received with the following metadata of the director response:
      ${JSON.stringify(responseMetadata, null, 2)}
      `);

      await mmautoAgent.invoke(
        {
          messages: [humanMessage],
          toResolve: true
        },
        autoConfig
      );


      return null;

    } catch (error) {
      console.error('Error handling follow-up:', error);
      return res.status(500).json({ success: false, error: 'Internal Server Error', message: (error as Error).message });
    }


  },
);

export const reset = asyncHandler(
  async (_: Request, res: Response) => {

    const pgState = await resetPg();
    if (!pgState.success) {
      return res.status(500).json({ success: false, message: "Failed to reset", error: pgState.error! });
    }

    const neo4jState = await resetNeo4j();
    if (!neo4jState.success) {
      return res.status(500).json({ success: false, message: "Failed to reset graph database only", error: neo4jState.error! });
    }

    return res.status(200).json({ success: true, message: "The system data has been reset successfully" });

  },
);
