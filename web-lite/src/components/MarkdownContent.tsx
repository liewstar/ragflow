import { useMemo, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy } from "lucide-react";
import { PrismLight as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneLight } from "react-syntax-highlighter/dist/esm/styles/prism";
import js from "react-syntax-highlighter/dist/esm/languages/prism/javascript";
import jsx from "react-syntax-highlighter/dist/esm/languages/prism/jsx";
import ts from "react-syntax-highlighter/dist/esm/languages/prism/typescript";
import tsx from "react-syntax-highlighter/dist/esm/languages/prism/tsx";
import json from "react-syntax-highlighter/dist/esm/languages/prism/json";
import bash from "react-syntax-highlighter/dist/esm/languages/prism/bash";
import python from "react-syntax-highlighter/dist/esm/languages/prism/python";
import sql from "react-syntax-highlighter/dist/esm/languages/prism/sql";
import cpp from "react-syntax-highlighter/dist/esm/languages/prism/cpp";
import c from "react-syntax-highlighter/dist/esm/languages/prism/c";
import go from "react-syntax-highlighter/dist/esm/languages/prism/go";
import rust from "react-syntax-highlighter/dist/esm/languages/prism/rust";
import java from "react-syntax-highlighter/dist/esm/languages/prism/java";
import yaml from "react-syntax-highlighter/dist/esm/languages/prism/yaml";
import markdown from "react-syntax-highlighter/dist/esm/languages/prism/markdown";

interface MarkdownContentProps {
  content: string;
  onCitationClick?: (chunkIndex: number) => void;
}

const citationMarkerReg = /\[(?:ID:)?([0-9\u0660-\u0669\u06F0-\u06F9]+)\](?!\()/g;
const citationHrefPrefix = "/__citation__/";

SyntaxHighlighter.registerLanguage("javascript", js);
SyntaxHighlighter.registerLanguage("js", js);
SyntaxHighlighter.registerLanguage("jsx", jsx);
SyntaxHighlighter.registerLanguage("typescript", ts);
SyntaxHighlighter.registerLanguage("ts", ts);
SyntaxHighlighter.registerLanguage("tsx", tsx);
SyntaxHighlighter.registerLanguage("json", json);
SyntaxHighlighter.registerLanguage("bash", bash);
SyntaxHighlighter.registerLanguage("shell", bash);
SyntaxHighlighter.registerLanguage("sh", bash);
SyntaxHighlighter.registerLanguage("python", python);
SyntaxHighlighter.registerLanguage("py", python);
SyntaxHighlighter.registerLanguage("sql", sql);
SyntaxHighlighter.registerLanguage("cpp", cpp);
SyntaxHighlighter.registerLanguage("c++", cpp);
SyntaxHighlighter.registerLanguage("c", c);
SyntaxHighlighter.registerLanguage("go", go);
SyntaxHighlighter.registerLanguage("rust", rust);
SyntaxHighlighter.registerLanguage("rs", rust);
SyntaxHighlighter.registerLanguage("java", java);
SyntaxHighlighter.registerLanguage("yaml", yaml);
SyntaxHighlighter.registerLanguage("yml", yaml);
SyntaxHighlighter.registerLanguage("markdown", markdown);
SyntaxHighlighter.registerLanguage("md", markdown);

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

function getLanguageFromClassName(className?: string): string {
  const matched = className?.match(/language-([a-zA-Z0-9_+-]+)/);
  return matched?.[1]?.toLowerCase() ?? "";
}

function normalizeCodeText(value: ReactNode): string {
  return String(value ?? "").replace(/\n$/, "");
}

function CodeBlock({ className, children }: { className?: string; children: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const code = useMemo(() => normalizeCodeText(children), [children]);
  const language = getLanguageFromClassName(className);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="my-3 overflow-hidden rounded-xl border border-[#e1e7f0] bg-[#f7f9fc]">
      <header className="flex h-9 items-center justify-between border-b border-[#e6ebf3] px-3">
        <span className="text-[11px] font-medium tracking-wide text-[#6c7788]">
          {language || "plaintext"}
        </span>
        <button
          type="button"
          onClick={copyCode}
          className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-[#5b6677] hover:bg-[#edf2f8]"
        >
          {copied ? <Check className="size-3.5 text-[#3f8f4f]" /> : <Copy className="size-3.5" />}
          <span>{copied ? "已复制" : "复制"}</span>
        </button>
      </header>
      <div className="overflow-x-auto">
        <SyntaxHighlighter
          language={language || "text"}
          style={oneLight}
          customStyle={{
            margin: 0,
            padding: "12px 14px",
            background: "transparent",
            fontSize: "12.5px",
            lineHeight: 1.68,
            minWidth: "max-content",
          }}
          codeTagProps={{
            style: {
              fontFamily:
                "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, monospace",
            },
          }}
          wrapLongLines={false}
          showLineNumbers={code.split("\n").length > 8}
        >
          {code}
        </SyntaxHighlighter>
      </div>
    </section>
  );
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
            const codeText = normalizeCodeText(children);
            const isBlock = Boolean(className) || codeText.includes("\n");
            if (!isBlock) {
              return (
                <code
                  {...props}
                  className="rounded-md bg-[#eef2f7] px-1.5 py-0.5 font-mono text-[0.9em] text-[#2f3743]"
                >
                  {children}
                </code>
              );
            }

            return <CodeBlock className={className}>{codeText}</CodeBlock>;
          },
        }}
      >
        {nextContent}
      </ReactMarkdown>
    </div>
  );
}
