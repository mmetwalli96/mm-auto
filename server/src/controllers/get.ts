import type { Request, Response } from "express";
import { createSnapshot } from '@models';
import { addClient, send } from "@utils";
import { sseConfig } from "@config";
import { tableChangesClients } from "@services";

export function health(_: Request, res: Response) {
  res.status(200).json({ status: "ok" });
}

export async function tableChangesStream(req: Request, res: Response) {
  let snapshot;
  try {
    snapshot = await createSnapshot();
  } catch (error) {
    res.status(500).end();
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  send(res, 'snapshot', snapshot);

  const removeClient = addClient(res, tableChangesClients);
  const heartbeat = setInterval(() => res.write(': ping\n\n'), sseConfig.heartbeat);
  req.on('close', () => {
    clearInterval(heartbeat);
    removeClient();
  });

}
