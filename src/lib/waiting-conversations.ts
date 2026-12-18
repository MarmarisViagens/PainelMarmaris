export type ChatEvent = { type: string; created_at: number; value_after?: Array<{ message?: { talk_id?: number | null } }> };
export const WAIT_THRESHOLD_SECONDS = 2 * 60 * 60;

export function unansweredTalks(events: ChatEvent[], now: number) {
  const latest = new Map<number, { incoming: number; outgoing: number }>();
  for (const event of events) {
    const id = event.value_after?.[0]?.message?.talk_id;
    if (!id) continue;
    const state = latest.get(id) ?? { incoming: 0, outgoing: 0 };
    if (event.type === "incoming_chat_message") state.incoming = Math.max(state.incoming, event.created_at);
    if (event.type === "outgoing_chat_message") state.outgoing = Math.max(state.outgoing, event.created_at);
    latest.set(id, state);
  }
  return [...latest.entries()].filter(([, state]) => state.incoming > state.outgoing && now - state.incoming > WAIT_THRESHOLD_SECONDS)
    .map(([talkId, state]) => ({ talkId, lastIncoming: state.incoming, waitingSeconds: now - state.incoming }));
}

export function isEligibleTalk(talk: { created_at: number; entity_type: string; is_in_work: boolean }, lead: { pipeline_id: number; status_id: number }, since: number) {
  return talk.created_at >= since && talk.entity_type === "lead" && talk.is_in_work && lead.pipeline_id === 10446327 && ![142, 143].includes(lead.status_id);
}