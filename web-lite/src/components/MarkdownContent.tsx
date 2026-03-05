import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownContentProps {
  content: string;
}

export function MarkdownContent({ content }: MarkdownContentProps) {
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ ...props }) => (
            <a
              {...props}
              target="_blank"
              rel="noreferrer noopener"
              className="text-[#334155] underline decoration-[#334155]/35 underline-offset-4 hover:decoration-[#334155]"
            />
          ),
          code: ({ className, children, ...props }) => {
            const isBlock = Boolean(className);
            if (!isBlock) {
              return (
                <code
                  {...props}
                  className="rounded-md bg-black/10 dark:bg-white/10 px-1.5 py-0.5 text-[0.92em]"
                >
                  {children}
                </code>
              );
            }

            return (
              <code
                {...props}
                className={`${className ?? ""} block rounded-xl bg-black/8 dark:bg-black/30 px-3 py-2 overflow-x-auto text-[0.92em]`}
              >
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
