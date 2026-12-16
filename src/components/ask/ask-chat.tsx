"use client";
// Ask FarmPulse chat (mockup Figure 8, FP-5.4): questions go to POST /api/ask with the area's grid cell, crop, stage
// and a random device ID kept in localStorage (for the 5-a-day limit; no cookie, nothing personal). Answers stream in
// as server-sent events. Each answer has thumbs feedback. Answers render **bold** and "- " lines only; no HTML.
import { Send, Sparkles, ThumbsDown, ThumbsUp, TriangleAlert, ShieldCheck } from "lucide-react";
import { useCallback, useRef, useState, type FormEvent, type ReactNode } from "react";
import { askStreamEventSchema, type AskStreamEvent } from "@/lib/schemas/ask";
import { fill, strings } from "@/lib/strings";
import { cn } from "@/lib/utils";

const t = strings.ask;
const DEVICE_KEY = "fp-device-id";

type Bot = {
  role: "bot";
  key: number;
  text: string;
  state: "waiting" | "streaming" | "done" | "error";
  id: string | null;
  reason?: string;
  thumbs?: "up" | "down";
};
type Message = { role: "me"; key: number; text: string } | Bot | { role: "notice"; key: number; text: string };

export type AskChatProps = {
  area: { county: string; subcounty: string; lat: number; lon: number; name: string };
  crop: string;
  stage: string;
  cropName: string;
};

function deviceId(): string {
  try {
    const known = localStorage.getItem(DEVICE_KEY);
    if (known && /^[0-9a-f-]{36}$/i.test(known)) return known;
    const id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
    return id;
  } catch {
    // Storage blocked: a new ID per page load still works, the server's per-network cap still applies.
    return crypto.randomUUID();
  }
}

/** "**bold**" inside a line. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
  );
}

/** Paragraphs and "- " lists. */
function Formatted({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let items: string[] = [];
  const flush = () => {
    if (items.length) {
      blocks.push(
        <ul key={`ul${blocks.length}`} className="list-disc pl-[18px]">
          {items.map((item, i) => (
            <li key={i}>{inline(item)}</li>
          ))}
        </ul>,
      );
    }
    items = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (/^[-*•]\s+/.test(line)) {
      items.push(line.replace(/^[-*•]\s+/, ""));
      continue;
    }
    flush();
    if (line) blocks.push(<p key={`p${blocks.length}`}>{inline(line)}</p>);
  }
  flush();
  return <div className="flex flex-col gap-2">{blocks}</div>;
}

async function* events(body: ReadableStream<Uint8Array>): AsyncGenerator<AskStreamEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (value) buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = done ? "" : (blocks.pop() ?? "");
    for (const block of blocks) {
      const data = block.startsWith("data: ") ? block.slice(6) : "";
      const parsed = data ? askStreamEventSchema.safeParse(JSON.parse(data)) : null;
      if (parsed?.success) yield parsed.data;
    }
    if (done) return;
  }
}

function remainingText(n: number): string {
  if (n <= 0) return t.remainingNone;
  return n === 1 ? t.remainingOne : fill(t.remaining, { n });
}

export function AskChat({ area, crop, stage, cropName }: AskChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [limited, setLimited] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const nextKey = useRef(0);
  const input = useRef<HTMLInputElement>(null);

  const updateBot = useCallback((key: number, change: (b: Bot) => Partial<Bot>) => {
    setMessages((all) => all.map((m) => (m.key === key && m.role === "bot" ? { ...m, ...change(m) } : m)));
  }, []);

  const ask = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q || busy || limited) return;
      setBusy(true);
      setQuestion("");
      const me = nextKey.current++;
      const bot = nextKey.current++;
      setMessages((all) => [...all, { role: "me", key: me, text: q }, { role: "bot", key: bot, text: "", state: "waiting", id: null }]);
      try {
        const res = await fetch("/api/ask", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...area, name: undefined, crop, stage, question: q, deviceId: deviceId() }),
        });
        if (res.status === 429) {
          const { error } = (await res.json().catch(() => ({}))) as { error?: string };
          setMessages((all) => [...all.filter((m) => m.key !== bot), { role: "notice", key: bot, text: error ?? strings.rateLimit.ask }]);
          setLimited(true);
          setRemaining(0);
          return;
        }
        if (!res.ok || !res.body) {
          const { error } = (await res.json().catch(() => ({}))) as { error?: string };
          updateBot(bot, () => ({ text: error ?? t.error, state: "error" }));
          return;
        }
        for await (const e of events(res.body)) {
          if (e.type === "meta") {
            if (e.remaining !== null) setRemaining(e.remaining);
          } else if (e.type === "text") {
            updateBot(bot, (b) => ({ text: b.text + e.text, state: "streaming" }));
          } else if (e.type === "replace") {
            updateBot(bot, () => ({ text: e.text, state: "streaming" }));
          } else if (e.type === "done") {
            updateBot(bot, () => ({ state: "done", id: e.id, reason: e.reason }));
          } else {
            updateBot(bot, () => ({ text: e.message, state: "error" }));
          }
        }
      } catch {
        updateBot(bot, () => ({ text: t.error, state: "error" }));
      } finally {
        setBusy(false);
        input.current?.focus();
      }
    },
    [area, busy, crop, limited, stage, updateBot],
  );

  const feedback = useCallback(
    (key: number, id: string, thumbs: "up" | "down") => {
      updateBot(key, () => ({ thumbs }));
      void fetch("/api/ask/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, thumbs }),
      }).catch(() => {});
    },
    [updateBot],
  );

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void ask(question);
  };

  return (
    <div className="grid gap-4 min-[821px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section
        aria-label={t.chatLabel}
        className="flex min-h-[420px] min-w-0 flex-col rounded-xl border border-border bg-card p-4 md:min-h-[560px] md:p-5"
      >
        <div role="log" aria-live="polite" className="flex flex-1 flex-col gap-3.5" data-testid="ask-log">
          {!messages.length && <p className="text-sm text-muted-foreground">{fill(t.empty, { subcounty: area.name, crop: cropName })}</p>}
          {messages.map((m) => {
            if (m.role === "me") {
              return (
                <div key={m.key} className="max-w-[84%] self-end rounded-xl rounded-br-[4px] bg-sidebar px-3.5 py-3 leading-relaxed text-sidebar-accent-foreground [overflow-wrap:anywhere]" data-testid="ask-question">
                  <span className="sr-only">{t.you}: </span>
                  {m.text}
                </div>
              );
            }
            if (m.role === "notice") {
              return (
                <p key={m.key} role="alert" className="rounded-lg bg-warn-bg px-3 py-2.5 text-[13px] text-warn" data-testid="ask-limit">
                  {m.text}
                </p>
              );
            }
            return (
              <div
                key={m.key}
                className="max-w-[84%] rounded-xl rounded-bl-[4px] border border-border bg-background px-3.5 py-3 leading-relaxed [overflow-wrap:anywhere]"
                data-testid="ask-answer"
                data-state={m.state}
                aria-busy={m.state === "waiting" || m.state === "streaming"}
              >
                <p className="mb-1.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Sparkles className="size-3" aria-hidden />
                  {t.botLabel}
                </p>
                {m.state === "waiting" ? <p className="text-sm text-muted-foreground">{t.thinking}</p> : <Formatted text={m.text} />}
                {m.state === "done" && (
                  <>
                    {m.reason === "cut" && <p className="mt-2 text-xs text-muted-foreground">{t.cut}</p>}
                    <p className="mt-2.5 flex items-start gap-1.5 text-[11.5px] text-muted-foreground">
                      <TriangleAlert className="mt-px size-[13px] shrink-0" aria-hidden />
                      {t.disclaimer}
                    </p>
                    {m.id && (
                      <div className="mt-2.5 flex items-center gap-1.5">
                        {(["up", "down"] as const).map((dir) => {
                          const Icon = dir === "up" ? ThumbsUp : ThumbsDown;
                          return (
                            <button
                              key={dir}
                              type="button"
                              aria-label={dir === "up" ? t.thumbsUp : t.thumbsDown}
                              aria-pressed={m.thumbs === dir}
                              disabled={!!m.thumbs}
                              onClick={() => feedback(m.key, m.id!, dir)}
                              className={cn(
                                "inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default",
                                m.thumbs === dir && "border-strong bg-chip",
                                m.thumbs && m.thumbs !== dir && "opacity-50",
                              )}
                            >
                              <Icon className="size-[13px]" aria-hidden />
                            </button>
                          );
                        })}
                        {m.thumbs && (
                          <span className="text-xs text-muted-foreground" role="status">
                            {t.thanks}
                          </span>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
        <form onSubmit={onSubmit} className="mt-3.5 flex items-center gap-2 border-t border-border pt-3.5">
          <label htmlFor="ask-input" className="sr-only">
            {t.inputLabel}
          </label>
          <input
            id="ask-input"
            ref={input}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={400}
            placeholder={t.placeholder}
            disabled={limited}
            autoComplete="off"
            className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-card px-3 text-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={busy || limited || !question.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
          >
            <Send className="size-[15px]" aria-hidden />
            <span className="sr-only md:not-sr-only">{t.send}</span>
          </button>
        </form>
        {remaining !== null && (
          <p className="mt-2 text-xs text-muted-foreground" data-testid="ask-remaining">
            {remainingText(remaining)}
          </p>
        )}
      </section>
      <aside className="h-fit rounded-xl border border-border bg-card p-4 md:p-5" aria-labelledby="ask-suggestions">
        <h2 id="ask-suggestions" className="mb-2.5 text-[15px] font-semibold">
          {t.suggestionsTitle}
        </h2>
        <ul className="flex flex-wrap gap-1.5">
          {t.suggestions.map((s) => (
            <li key={s}>
              <button
                type="button"
                onClick={() => void ask(s)}
                disabled={busy || limited}
                className="inline-flex min-h-9 items-center rounded-lg border border-border bg-card px-2.5 text-left text-[12.5px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
              >
                {s}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">{fill(t.cropNote, { crop: cropName })}</p>
        <p className="mt-2.5 flex items-start gap-1.5 text-[11.5px] text-muted-foreground">
          <ShieldCheck className="mt-px size-[13px] shrink-0" aria-hidden />
          {t.privacy}
        </p>
      </aside>
    </div>
  );
}
