/** The assistant lives in one place (AskAI); anything else opens it with this event, with a question or without. */
export const ASK_AI_EVENT = "sphpnp:open-ask-ai";
export const openAskAI = (question?: string) => window.dispatchEvent(new CustomEvent<string | undefined>(ASK_AI_EVENT, { detail: question }));

/** Pages where an assistant would get in the way: sign-in, admin, the account flow. */
const HIDDEN = /^\/(auth|admin|reset-password|banner-manager|open-account)/;
export const askAIHidden = (pathname: string): boolean => HIDDEN.test(pathname);
