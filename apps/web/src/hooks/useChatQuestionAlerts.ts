import * as Schema from "effect/Schema";

import { useLocalStorage } from "./useLocalStorage";

const keys = Schema.Array(Schema.String);
const none: readonly string[] = [];

// Only opaque environment/thread pairs are saved, never question text or answers.
export const questionAlertKey = (environmentId: string, threadId: string) =>
  JSON.stringify([environmentId, threadId]);

export function useChatQuestionAlerts() {
  return useLocalStorage("sshcode:question-alerts:v1", none, keys);
}
