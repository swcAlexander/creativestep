import Link from "next/link";
import type { ReactNode } from "react";

function safeLinkHref(value: string) {
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function inlineMarkdown(value: string): ReactNode[] {
  const tokenPattern = /(\[([^\]]+)\]\(([^\s)]+)\)|\*\*([^*]+)\*\*|(?<!\*)\*([^*\n]+)\*(?!\*)|`([^`\n]+)`)/g;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let tokenIndex = 0;
  for (const match of value.matchAll(tokenPattern)) {
    const index = match.index ?? 0;
    if (index > lastIndex) nodes.push(value.slice(lastIndex, index));
    const key = `inline-${tokenIndex++}`;
    if (match[2] && match[3]) {
      const href = safeLinkHref(match[3]);
      nodes.push(href
        ? href.startsWith("/")
          ? <Link href={href} key={key}>{match[2]}</Link>
          : <a href={href} key={key} target="_blank" rel="noopener noreferrer">{match[2]}</a>
        : match[2]);
    } else if (match[4]) nodes.push(<strong key={key}>{match[4]}</strong>);
    else if (match[5]) nodes.push(<em key={key}>{match[5]}</em>);
    else if (match[6]) nodes.push(<code key={key}>{match[6]}</code>);
    lastIndex = index + match[0].length;
  }
  if (lastIndex < value.length) nodes.push(value.slice(lastIndex));
  return nodes;
}

export function MarkdownContent({ source }: { source: string }) {
  const blocks = source.trim().split(/\n\s*\n/).filter(Boolean);
  return (
    <div className="content-body">
      {blocks.map((block, index) => {
        const heading = /^(#{1,3})\s+(.+)$/.exec(block.trim());
        if (heading) {
          const text = inlineMarkdown(heading[2]!);
          if (heading[1]!.length === 1) return <h2 key={index}>{text}</h2>;
          if (heading[1]!.length === 2) return <h3 key={index}>{text}</h3>;
          return <h4 key={index}>{text}</h4>;
        }
        const lines = block.split("\n");
        if (lines.every((line) => /^\s*[-*]\s+/.test(line))) {
          return <ul key={index}>{lines.map((line, lineIndex) => <li key={lineIndex}>{inlineMarkdown(line.replace(/^\s*[-*]\s+/, ""))}</li>)}</ul>;
        }
        return <p key={index}>{lines.map((line, lineIndex) => <span key={lineIndex}>{lineIndex ? <br /> : null}{inlineMarkdown(line)}</span>)}</p>;
      })}
    </div>
  );
}
