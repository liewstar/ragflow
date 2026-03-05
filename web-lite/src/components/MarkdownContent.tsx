import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownContentProps {
  content: string;
  onCitationClick?: (chunkIndex: number) => void;
}

const citationMarkerReg = /\[(?:ID:)?([0-9\u0660-\u0669\u06F0-\u06F9]+)\](?!\()/g;
const citationHrefPrefix = "/__citation__/";

function normalizeCitationDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (char) => {
    const code = char.charCodeAt(0);
    if (code >= 0x0660 && code <= 0x0669) {
      return String.fromCharCode(code - 0x0660 + 0x30);
    }
    if (code >= 0x06f0 && code <= 0x06f9) {
      return String.fromCharCode(code - 0x06f0 + 0x30);
    }
    return char;
  });
}

function injectCitationLinks(content: string): string {
  if (!content) {
    return content;
  }
  return content.replace(citationMarkerReg, (_, digits: string) => {
    const normalized = normalizeCitationDigits(digits);
    return `[ID:${normalized}](${citationHrefPrefix}${normalized})`;
  });
}

export function MarkdownContent({ content, onCitationClick }: MarkdownContentProps) {
  const nextContent = injectCitationLinks(content);

  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children, ...props }) => {
            const citationMatch = typeof href === "string" ? href.match(/\/__citation__\/(\d+)$/) : null;
            if (citationMatch) {
              const chunkIndex = Number(citationMatch[1]);
              return (
                <button
                  type="button"
                  className="mx-0.5 inline-flex items-center rounded-full bg-[#ecf1f7] px-2 py-0 text-[11px] font-medium leading-5 text-[#425266] hover:bg-[#e2eaf4]"
                  onClick={() => onCitationClick?.(chunkIndex)}
                >
                  {children}
                </button>
              );
            }
            return (
              <a
                {...props}
                href={href}
                target="_blank"
                rel="noreferrer noopener"
                className="text-[#334155] underline decoration-[#334155]/35 underline-offset-4 hover:decoration-[#334155]"
              >
                {children}
              </a>
            );
          },
          code: ({ className, children, ...props }) => {
            const isBlock = Boolean(className);
            if (!isBlock) {
              return (
                <code
                  {...props}
                  className="rounded-md bg-black/10 px-1.5 py-0.5 text-[0.92em]"
                >
                  {children}
                </code>
              );
            }

            return (
              <code
                {...props}
                className={`${className ?? ""} block overflow-x-auto rounded-xl bg-black/8 px-3 py-2 text-[0.92em]`}
              >
                {children}
              </code>
            );
          },
        }}
      >
        {nextContent}
      </ReactMarkdown>
    </div>
  );
}
