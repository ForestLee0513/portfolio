import { Children, type ComponentType, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import type { Element, Root } from "hast";
import remarkGfm from "remark-gfm";
import { remarkNotionStrong } from "@/lib/notion-markdown";
import rehypeRaw from "rehype-raw";
import rehypeHighlight from "rehype-highlight";
import styles from "./MarkdownContent.module.css";
import CodeBlock from "./CodeBlock";

// 본문의 이미지는 브라우저에서 원본 주소를 새 탭으로 열 수 있도록 링크로 감싼다.
function rehypeImageLinks() {
  function linkImage(image: Element): Element {
    return {
      type: "element",
      tagName: "a",
      properties: { href: image.properties.src, dataImageLink: true },
      children: [image],
    };
  }

  function addLinks<T extends Root["children"][number]>(children: T[]): Array<T | Element> {
    return children.flatMap<T | Element>((node) => {
      if (node.type !== "element") return [node];
      if (node.tagName === "img" && typeof node.properties.src === "string") return [linkImage(node)];

      if (node.tagName === "a") {
        return node.children.some((child) => child.type === "element" && child.tagName === "img")
          ? node.children.flatMap<Element>((child) => {
            if (child.type === "element" && child.tagName === "img" && typeof child.properties.src === "string") {
              return [linkImage(child)];
            }
            if (child.type === "text" && !child.value.trim()) return [];
            return [{ type: "element", tagName: "a", properties: node.properties, children: [child] }];
          })
          : [node];
      }

      node.children = addLinks(node.children);
      return [node];
    });
  }

  return (tree: Root) => {
    tree.children = addLinks(tree.children);
  };
}

// Notion 공식 API의 pages.retrieveMarkdown()은 콜아웃/컬럼처럼 순수 마크다운으로
// 표현 안 되는 블록을 <callout>, <columns> 같은 커스텀 태그로 함께 내려준다.
// rehype-raw로 그 태그들을 실제 엘리먼트로 파싱한 뒤, 아래 컴포넌트로 매핑한다.
function Callout({ icon, children }: { icon?: string; children?: ReactNode }) {
  return (
    <div className="my-6 flex gap-3 rounded-2xl bg-secondary/70 p-4 text-sm leading-6 text-foreground/90">
      {icon && <span className="shrink-0 text-lg">{icon}</span>}
      <div className="flex-1 [&>p]:my-0">{children}</div>
    </div>
  );
}

function Columns({ children }: { children?: ReactNode }) {
  return <div className="my-6 grid gap-4 sm:grid-cols-2">{children}</div>;
}

// react-markdown의 Components 타입은 표준 HTML 태그 키만 허용하므로,
// Notion 전용 커스텀 태그는 별도로 만들고 마지막에 합쳐서 캐스팅한다.
function TableCellContent({ children }: { children?: ReactNode }) {
  return Children.toArray(children).map((child, index) =>
    typeof child === "string" ? (
      <ReactMarkdown
        key={index}
        remarkPlugins={[remarkGfm, remarkNotionStrong]}
        rehypePlugins={[rehypeImageLinks]}
        components={{ ...htmlComponents, p: ({ children }) => <>{children}</> }}
      >
        {child}
      </ReactMarkdown>
    ) : child,
  );
}

const customComponents: Record<
  string,
  ComponentType<{ children?: ReactNode; icon?: string; url?: string }>
> = {
  callout: Callout,
  columns: Columns,
  "mention-page": ({ children, url }) => {
    if (!url || !/^https:\/\//i.test(url)) return children;
    return <a href={url} className="font-medium text-primary underline">{children || "Notion 문서"}</a>;
  },
  column: ({ children }) => <div>{children}</div>,
  "empty-block": () => <div className="h-4" />,
};

const htmlComponents: Components = {
  h1: ({ children }) => (
    <h2 className="mt-10 mb-4 text-2xl font-bold tracking-tight text-foreground first:mt-0">
      {children}
    </h2>
  ),
  h2: ({ children }) => (
    <h3 className="mt-9 mb-3 text-xl font-bold tracking-tight text-foreground">
      {children}
    </h3>
  ),
  h3: ({ children }) => (
    <h4 className="mt-7 mb-2 text-lg font-semibold text-foreground">
      {children}
    </h4>
  ),
  h4: ({ children }) => (
    <h5 className="mt-6 mb-2 text-base font-semibold text-foreground">{children}</h5>
  ),
  strong: ({ children }) => <strong className="font-bold">{children}</strong>,
  p: ({ children }) => (
    <p className="my-4 text-base leading-8 text-foreground/90">{children}</p>
  ),
  a: ({ node, href, children }) => {
    const isImageLink = node?.properties.dataImageLink === true;
    const opensNewTab = isImageLink || href?.startsWith("http");
    const image = isImageLink ? node.children[0] : undefined;
    const alt = image?.type === "element" && typeof image.properties.alt === "string" ? image.properties.alt : "";

    return (
      <a
        href={href}
        target={opensNewTab ? "_blank" : undefined}
        rel={opensNewTab ? "noopener noreferrer" : undefined}
        data-image-link={isImageLink ? "" : undefined}
        aria-label={isImageLink ? (alt ? `${alt} 이미지 새 탭에서 열기` : "이미지 새 탭에서 열기") : undefined}
        className={isImageLink
          ? "block rounded-3xl outline-offset-4"
          : "font-medium text-primary underline underline-offset-4 hover:opacity-80"}
      >
        {children}
      </a>
    );
  },
  ul: ({ children }) => (
    <ul className="my-4 ml-5 list-disc space-y-1.5 text-base leading-7 text-foreground/90">
      {children}
    </ul>
  ),
  ol: ({ children, start }) => (
    <ol start={start} className="my-4 ml-5 list-decimal space-y-1.5 text-base leading-7 text-foreground/90">
      {children}
    </ol>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-5 rounded-r-2xl border-l-4 border-primary bg-secondary/60 py-2 pl-5 text-foreground/80">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-10 border-border" />,
  img: ({ src, alt }) =>
    typeof src === "string" ? (
      // eslint-disable-next-line @next/next/no-img-element -- Notion 이미지는 임의 도메인이라 next/image 최적화 대상에서 제외한다.
      <img src={src} alt={alt ?? ""} className="my-6 w-full rounded-3xl" />
    ) : null,
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  table: ({ children }) => (
    <div
      role="region"
      aria-label="표"
      tabIndex={0}
      className="my-6 max-w-full overflow-x-auto rounded-2xl ring-1 ring-border focus-visible:outline-2 focus-visible:outline-ring"
    >
      <table className={`w-full border-collapse text-sm ${styles.table}`}>{children}</table>
    </div>
  ),
  colgroup: ({ children, span, style, className }) => (
    <colgroup span={span} style={style} className={className}>
      {Children.toArray(children).filter((child) => typeof child !== "string" || child.trim() !== "")}
    </colgroup>
  ),
  th: ({ children }) => (
    <th className="border-b border-border bg-secondary px-4 py-2 text-left font-medium text-foreground">
      <TableCellContent>{children}</TableCellContent>
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-border/60 px-4 py-2 text-foreground/90">
      <TableCellContent>{children}</TableCellContent>
    </td>
  ),
};

const components = { ...htmlComponents, ...customComponents } as Components;

export default function MarkdownContent({ markdown }: { markdown: string }) {
  return (
    <div className={`max-w-none ${styles.content}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkNotionStrong]}
        rehypePlugins={[rehypeRaw, rehypeImageLinks, [rehypeHighlight, { detect: false }]]}
        components={components}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
