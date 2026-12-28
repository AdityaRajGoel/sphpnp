import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import AiMarkdown from "@/components/ai/AiMarkdown";
import { ArrowRight, Check, Copy, Globe, Send, Sparkles, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { DAILY_CAP_MESSAGE, isDailyCapError } from "@/lib/ai-limit";
import { segmentTrack, segmentItem } from "@/components/ui/segmented";
import {
  MAX_INPUT_CHARS, contextFromPath, followUps, historyForRequest, loadMessages, saveMessages, siteLinks, storageKey, suggestedQuestions,
  type AssistantLanguage, type AssistantMessage, type WebMode,
} from "@/lib/assistant";

const LANGUAGE_KEY = "rf_ai_language";
const NEXT_WEB: Record<WebMode, WebMode> = { auto: "on", on: "off", off: "auto" };
const WEB_LABEL: Record<WebMode, string> = { auto: "Web: auto", on: "Web: on", off: "Web: off" };

const readLanguage = (): AssistantLanguage => {
  try { return window.localStorage.getItem(LANGUAGE_KEY) === "hi" ? "hi" : "en"; } catch { return "en"; }
};
const writeLanguage = (language: AssistantLanguage) => {
  try { window.localStorage.setItem(LANGUAGE_KEY, language); } catch { /* blocked storage: session only */ }
};

const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

const CopyButton = ({ text }: { text: string }) => {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label="Copy answer"
      onClick={() => { void navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }).catch(() => undefined); }}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      {done ? "Copied" : "Copy"}
    </button>
  );
};

const Chip = ({ children, onClick, disabled }: { children: string; onClick: () => void; disabled?: boolean }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="shrink-0 rounded-pill border border-border bg-card px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
  >
    {children}
  </button>
);

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Asked as soon as the panel opens, then dropped by `onAsked`. */
  question?: string | null;
  onAsked?: () => void;
};

const AssistantPanel = ({ open, onOpenChange, question = null, onAsked }: Props) => {
  const { pathname } = useLocation();
  const ctx = useMemo(() => contextFromPath(pathname), [pathname]);
  const key = storageKey(ctx);
  const [messages, setMessages] = useState<AssistantMessage[]>(() => loadMessages(key));
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [language, setLanguage] = useState<AssistantLanguage>(readLanguage);
  const [web, setWeb] = useState<WebMode>("auto");
  const endRef = useRef<HTMLDivElement>(null);
  /** The newest question. */
  const askedRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const keyRef = useRef(key);

  // A different page (or stock) is a different conversation.
  useEffect(() => {
    keyRef.current = key;
    setMessages(loadMessages(key));
    setInput("");
  }, [key]);

  useEffect(() => { saveMessages(key, messages); }, [key, messages]);
  // A new answer opens at the question it answers: scrolled to its end, a long one had to be scrolled back to be read.
  useEffect(() => {
    const answered = messages[messages.length - 1]?.role === "ai" && !loading;
    if (answered) askedRef.current?.scrollIntoView({ block: "start" });
    else endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, loading]);

  const ask = useCallback(async (question: string) => {
    const q = question.trim().slice(0, MAX_INPUT_CHARS);
    if (!q || loading) return;
    const askedKey = key;
    const history = historyForRequest(messages);
    setInput("");
    setMessages((prev) => [...prev.filter((m) => !m.failed), { role: "user", text: q }]);
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("ai-stock-analysis", {
        body: { mode: "assistant", route: pathname, chat_message: q, chat_history: history, language, web },
      });
      if (error || !data?.success || !data?.verdict) throw error ?? new Error(data?.error ?? "empty reply");
      if (keyRef.current !== askedKey) return;
      setMessages((prev) => [...prev, { role: "ai", text: String(data.verdict), sources: Array.isArray(data.sources) ? data.sources : [], links: siteLinks(data.links), web: data.web, lang: language }]);
    } catch (err) {
      console.error("Assistant error:", err);
      // At the daily cap a retry cannot help, so that message carries no Retry button.
      const capped = await isDailyCapError(err);
      if (keyRef.current !== askedKey) return;
      setMessages((prev) => [...prev, capped
        ? { role: "ai", text: DAILY_CAP_MESSAGE, failed: true }
        : { role: "ai", text: "The assistant could not answer this time. Your question is kept; try again in a moment.", failed: true, retry: q }]);
    } finally {
      setLoading(false);
    }
  }, [key, loading, messages, pathname, language, web]);

  useEffect(() => {
    if (!open || !question) return;
    onAsked?.();
    void ask(question);
  }, [open, question, onAsked, ask]);

  const clear = () => { setMessages([]); saveMessages(key, []); };
  const changeLanguage = (next: AssistantLanguage) => { setLanguage(next); writeLanguage(next); };

  const lastAi = [...messages].reverse().find((m) => m.role === "ai" && !m.failed);
  const lastAsked = messages.map((m) => m.role).lastIndexOf("user");
  const lastQuestion = [...messages].reverse().find((m) => m.role === "user")?.text ?? "";
  const lastIsAnswer = messages[messages.length - 1]?.role === "ai" && !messages[messages.length - 1].failed;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 md:bg-transparent" />
        <Dialog.Content
          aria-describedby="assistant-note"
          // With a mouse the cursor waits in the question box. On a touch screen focusing it
          // raised the keyboard over the suggested questions the moment the panel opened,
          // so focus goes to the panel itself and the keyboard waits for a tap.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
            else (e.currentTarget as HTMLElement | null)?.focus();
          }}
          className="fixed inset-x-0 bottom-0 z-50 flex h-[88dvh] flex-col overflow-hidden rounded-t-hero border border-border bg-background shadow-elev-3 duration-base data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom md:inset-x-auto md:bottom-6 md:left-6 md:h-[min(40rem,calc(100dvh-3rem))] md:w-[26rem] md:rounded-hero"
        >
          <header className="flex items-center justify-between gap-2 border-b border-border bg-primary px-4 py-3 text-primary-foreground">
            <div className="flex min-w-0 items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
              <Dialog.Title className="truncate text-sm font-semibold">Ask AI{ctx.symbol ? `: ${ctx.symbol}` : ""}</Dialog.Title>
            </div>
            <div className="flex items-center gap-1">
              <div role="group" aria-label="Answer language" className={segmentTrack}>
                <button type="button" aria-pressed={language === "en"} onClick={() => changeLanguage("en")} className={segmentItem(language === "en")}>EN</button>
                <button type="button" lang="hi" aria-pressed={language === "hi"} onClick={() => changeLanguage("hi")} className={segmentItem(language === "hi")}>हिं</button>
              </div>
              <button type="button" onClick={clear} disabled={messages.length === 0} aria-label="Clear chat" className="rounded-md p-2 hover:bg-primary-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
              <Dialog.Close aria-label="Close assistant" className="rounded-md p-2 hover:bg-primary-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <X className="h-4 w-4" aria-hidden />
              </Dialog.Close>
            </div>
          </header>

          <p id="assistant-note" className="border-b border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
            Market and finance questions, answered from this site's data and general knowledge. Information, not investment advice.
          </p>

          <div role="log" aria-live="polite" aria-label="Conversation" className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {messages.length === 0 && (
              <div className="space-y-3">
                <p className="text-sm text-foreground">Ask about any stock, fund, IPO, bond, commodity or foreign company, or how something works.</p>
                <div className="flex flex-wrap gap-2">
                  {suggestedQuestions(ctx, language).map((q) => <Chip key={q} onClick={() => void ask(q)} disabled={loading}>{q}</Chip>)}
                </div>
              </div>
            )}

            {messages.map((m, i) => (
              <div key={i} ref={i === lastAsked ? askedRef : undefined} className={m.role === "user" ? "flex scroll-mt-4 justify-end" : "flex justify-start"}>
                <div className={`max-w-[92%] rounded-surface p-3 text-sm leading-relaxed ${m.role === "user" ? "rounded-br-md bg-primary text-primary-foreground" : `rounded-bl-md border bg-card text-foreground ${m.failed ? "border-destructive/40" : "border-border"}`}`}>
                  {m.role === "ai" ? (
                    <>
                      <div lang={m.lang === "hi" ? "hi" : undefined} className="prose prose-sm max-w-none dark:prose-invert prose-p:my-1.5 prose-ul:my-1.5 prose-li:my-0.5 prose-table:text-xs">
                        <AiMarkdown>{m.text}</AiMarkdown>
                      </div>
                      {m.web === "unavailable" && <p className="mt-2 text-xs text-muted-foreground">Live web results were not reachable, so this answer does not include recent news.</p>}
                      {m.links && m.links.length > 0 && (
                        <nav aria-label="Pages on this" className="mt-2 flex flex-wrap gap-1.5 border-t border-border pt-2">
                          {m.links.map((l) => (
                            <Link key={l.path} to={l.path} onClick={() => onOpenChange(false)} className="inline-flex max-w-full items-center gap-1 rounded-pill border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                              <span className="truncate">{l.title}</span> <ArrowRight className="h-3 w-3 shrink-0" aria-hidden />
                            </Link>
                          ))}
                        </nav>
                      )}
                      {m.sources && m.sources.length > 0 && (
                        <div className="mt-2 border-t border-border pt-2">
                          <p className="flex items-center gap-1 text-xs font-semibold text-muted-foreground"><Globe className="h-3 w-3" aria-hidden /> Sources</p>
                          <ul className="mt-1 space-y-1">
                            {m.sources.map((s) => (
                              <li key={s.url} className="text-xs">
                                <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-foreground">
                                  {s.title}
                                </a>
                                <span className="text-muted-foreground">{` · ${s.date ?? host(s.url)}`}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-1.5 text-xs text-muted-foreground">
                        <span>{m.failed ? "Not answered" : "Rajat Finance AI"}</span>
                        {m.failed && m.retry
                          ? <button type="button" onClick={() => void ask(m.retry!)} disabled={loading} className="font-semibold text-primary hover:underline disabled:opacity-50 dark:text-foreground">Retry</button>
                          : <CopyButton text={m.text} />}
                      </div>
                    </>
                  ) : m.text}
                </div>
              </div>
            ))}

            {loading && (
              <div role="status" aria-label="The assistant is typing" className="flex w-fit items-center gap-1 rounded-surface rounded-bl-md border border-border bg-card px-4 py-3">
                {[0, 150, 300].map((d) => <span key={d} style={{ animationDelay: `${d}ms` }} className="h-1.5 w-1.5 rounded-full bg-muted-foreground motion-safe:animate-pulse" />)}
              </div>
            )}

            {lastAi && lastIsAnswer && !loading && (
              <div className="flex flex-wrap gap-2 pt-1" aria-label="Follow-up questions">
                {followUps(lastQuestion, ctx, language, lastAi.links).map((q) => <Chip key={q} onClick={() => void ask(q)}>{q}</Chip>)}
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={(e) => { e.preventDefault(); void ask(input); }} className="space-y-2 border-t border-border bg-background p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(input); }
                }}
                rows={1}
                maxLength={MAX_INPUT_CHARS}
                // The long hint ("Enter to send, Shift+Enter...") wrapped and was cut off in the
                // one-line box; it now sits under the box on keyboards that have those keys.
                placeholder="Ask a question"
                aria-label="Your question"
                // 16px on phones: iOS zooms the whole page into any field set smaller.
                className="max-h-28 min-h-11 min-w-0 flex-1 resize-none rounded-[var(--radius-surface)] border border-input bg-muted/40 px-3 py-2.5 text-base [field-sizing:content] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm"
              />
              <button type="submit" disabled={loading || !input.trim()} aria-label="Send" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-[transform,opacity] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50">
                <Send className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <button type="button" onClick={() => setWeb(NEXT_WEB[web])} aria-label={`Web search: ${web}. Activate to change.`} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Globe className="h-3.5 w-3.5" aria-hidden /> {WEB_LABEL[web]}
              </button>
              <span className="flex items-center gap-2">
                <span className="[@media(pointer:coarse)]:hidden">Enter to send, Shift+Enter for a new line</span>
                <span aria-hidden>{input.length}/{MAX_INPUT_CHARS}</span>
              </span>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

export default AssistantPanel;
