/** The assistant lives in one place (AskAI); anything else opens it with this event. */
export const ASK_AI_EVENT = "sphpnp:open-ask-ai";
export const openAskAI = () => window.dispatchEvent(new Event(ASK_AI_EVENT));
