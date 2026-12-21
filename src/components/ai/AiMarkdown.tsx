import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * A wide table in an AI answer scrolls inside its own box. Left in the flow it
 * pushed the chat bubble, and on a phone the whole panel, sideways.
 */
const COMPONENTS: Components = {
  table: ({ node, ...props }) => (
    <div className="my-2 max-w-full overflow-x-auto">
      <table {...props} className="my-0" />
    </div>
  ),
};

/** Markdown from the AI (report, chat, assistant), with GitHub tables and lists. */
export default function AiMarkdown({ children }: { children: string }) {
  return <Markdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>{children}</Markdown>;
}
