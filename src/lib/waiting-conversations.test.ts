import { describe, expect, it } from "vitest";
import { unansweredTalks, isEligibleTalk, type ChatEvent } from "./waiting-conversations";

const event = (talk: number, type: string, at: number): ChatEvent => ({ type, created_at: at, value_after: [{ message: { talk_id: talk } }] });
describe("atendimentos sem retorno", () => {
  it("includes only waits strictly greater than two hours", () => {
    expect(unansweredTalks([event(1, "incoming_chat_message", 1000), event(2, "incoming_chat_message", 1001)], 8201).map(r => r.talkId)).toEqual([1]);
  });
  it("a Marmaris reply removes a conversation regardless of event ordering", () => {
    expect(unansweredTalks([event(1, "outgoing_chat_message", 1100), event(1, "incoming_chat_message", 1000)], 10000)).toEqual([]);
  });
  it("uses the last client message and keeps conversations separate for one lead", () => {
    expect(unansweredTalks([event(1, "incoming_chat_message", 1000), event(1, "incoming_chat_message", 9500), event(2, "incoming_chat_message", 1000)], 10000)).toEqual([{ talkId: 2, lastIncoming: 1000, waitingSeconds: 9000 }]);
  });
  it("filters by actual conversation start, not lead creation", () => {
    const lead = { pipeline_id: 10446327, status_id: 80102703 };
    expect(isEligibleTalk({ created_at: 999, entity_type: "lead", is_in_work: true }, lead, 1000)).toBe(false);
    expect(isEligibleTalk({ created_at: 1000, entity_type: "lead", is_in_work: true }, lead, 1000)).toBe(true);
  });
  it("excludes won, lost, closed conversations and other pipelines", () => {
    const talk = { created_at: 1000, entity_type: "lead", is_in_work: true };
    for (const status_id of [142, 143]) expect(isEligibleTalk(talk, { pipeline_id: 10446327, status_id }, 0)).toBe(false);
    expect(isEligibleTalk(talk, { pipeline_id: 200, status_id: 80102703 }, 0)).toBe(false);
    expect(isEligibleTalk({ ...talk, is_in_work: false }, { pipeline_id: 10446327, status_id: 80102703 }, 0)).toBe(false);
  });
});