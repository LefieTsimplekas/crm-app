export const followUpsChanged = 'crm:follow-ups-changed';

export function refreshFollowUps() {
  window.dispatchEvent(new Event(followUpsChanged));
}
