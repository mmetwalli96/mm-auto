import { agenda } from "@/scheduler/agenda";
import { createSupplyShortfallDetectionJob, DETECTION_QUESTION } from "@/scheduler/jobs/supplyShortfallDetections";
import { registerStopHandlers, requestStop, clearPendingStop } from "@/scheduler/stopController";
import type { StopMode } from "@/scheduler/stopController";
import type { Response } from "express";

export const agentClients = new Set<Response>();

export async function initializeScheduler() {
  createSupplyShortfallDetectionJob(agentClients, agenda);
  registerStopHandlers();
  await agenda.start();
  console.log(`Scheduler initialized successfully`);
}

export async function shutdownScheduler() {
  await requestStop("stop");
  console.log(`Scheduler shut down successfully`);
}

export { agenda, DETECTION_QUESTION, registerStopHandlers, requestStop, clearPendingStop };
export type { StopMode };