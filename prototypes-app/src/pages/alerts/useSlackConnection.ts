import { useSessionState } from './useSessionState';

/** Slack is connected once for the whole account. Shared through sessionStorage between the panels. */
export const useSlackConnection = () => useSessionState<boolean>('mg-alerts-prototype:slack-connected:v1', true);
