import type { PhrasingContent, Root } from "mdast";

function normalizeNotionIndentation(markdown: string): string {
  const listIndents: number[] = [];
  let fence: { marker: string; indent: string; notion: boolean } | undefined;

  return markdown.split("\n").map((line) => {
    if (fence) {
      const { marker, indent, notion } = fence;
      if (new RegExp(`^[ \\t]*${marker[0]}{${marker.length},}[ \\t]*$`).test(line)) {
        fence = undefined;
        return notion ? indent + line.trimStart() : line;
      }
      // Notion indents the fence itself but exports its body without the list prefix.
      return notion && line.trim() ? indent + line : line;
    }

    const tabs = /^\t*/.exec(line)![0].length;
    const content = line.slice(tabs);
    const item = /^( {0,3})([-+*]|\d{1,9}[.)])( +|\t)(?=\S)/.exec(content);
    const depth = Math.min(tabs, listIndents.length);
    const indent = " ".repeat(listIndents[depth - 1] ?? 0);
    const opening = /^ {0,3}(`{3,}|~{3,})/.exec(content);
    if (opening) {
      fence = { marker: opening[1], indent, notion: tabs > 0 };
    }

    if (item && (tabs || !item[1])) {
      const padding = item[3] === "\t" || item[3].length > 4 ? 1 : item[3].length;
      listIndents.length = depth;
      listIndents.push(indent.length + item[1].length + item[2].length + padding);
    } else if (!tabs && line.trim() && !/^\s/.test(line)) {
      listIndents.length = 0;
    }

    return tabs ? indent + content : line;
  }).join("\n");
}

// pages.retrieveMarkdown()은 콜아웃/컬럼 같은 블록을 <callout>, <columns> 같은 커스텀 태그로
// 섞어 내려주는데, 여는/닫는 태그 바로 옆에 빈 줄이 없으면 CommonMark의 HTML 블록 규칙상
// 다음 빈 줄이 나올 때까지 그 뒤 마크다운(제목, 굵게, 링크 등)이 전부 raw 텍스트로 삼켜진다.
// 태그 앞뒤에 빈 줄을 강제로 넣어 이후 내용이 다시 마크다운으로 파싱되게 한다.
export function normalizeNotionMarkdown(markdown: string): string {
  return normalizeNotionIndentation(markdown)
    // HTML 표 뒤에 빈 줄이 없으면 CommonMark가 이어지는 Markdown까지 HTML 블록으로 읽는다.
    .replace(/^([ \t]*<table\b[^>]*>[\s\S]*?^\s*<\/table>)[ \t]*$/gm, (table) => {
      const withHeader = /^\s*<table\b[^>]*\bheader-row="true"/.test(table)
        ? table.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/, (row) => row.replace(/<(\/?)td(?=[\s>])/g, "<$1th"))
        : table;
      return `\n\n${withHeader}\n\n`;
    })
    .replace(/<mention-page\b([^>]*?)\s*\/>/g, "<mention-page$1></mention-page>")
    // 참고 문서처럼 멘션만 나열한 줄에서는 링크마다 줄을 나눈다.
    .replace(/^[ \t]*<mention-page\b[^>]*>[^<]*<\/mention-page>(?:[ \t\r\n]*<mention-page\b[^>]*>[^<]*<\/mention-page>)+[ \t]*$/gm, (line) =>
      line.trim().replace(/<\/mention-page>[ \t\r\n]*(?=<mention-page\b)/g, "</mention-page><br />"),
    )
    // 링크만 있는 연속 줄도 Notion에서 보이는 줄바꿈을 유지한다.
    .replace(/^(\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))[ \t]*\n(?=\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)[ \t]*$)/gm, "$1  \n")
    .replace(/(<(?:callout|columns|column)\b[^>]*>)/g, "\n\n$1\n\n")
    .replace(/(<\/(?:callout|columns|column)>)/g, "\n\n$1\n\n")
    // <empty-block/> 같은 self-closing 표기는 rehype-raw가 쓰는 HTML 파서(parse5)에서
    // void 요소가 아닌 커스텀 태그의 "/"를 무시하고 여는 태그로만 처리한다. 그러면 이 태그는
    // 이후 문서 끝까지의 모든 형제 콘텐츠를 자기 children으로 삼켜버리고, empty-block 컴포넌트가
    // children을 렌더링하지 않아 그 뒤 본문 전체가 사라진다. 항상 완전한 open+close 쌍으로 바꿔
    // 태그가 그 자리에서 확실히 닫히게 한다. 여는/닫는 태그를 한 줄에 붙여 쓰면 CommonMark가
    // 이를 문단(<p>) 안의 인라인 HTML로 취급해 <p> 안에 <div>가 들어가는 잘못된 HTML 중첩(hydration
    // 에러의 원인)이 생기므로, 각 태그를 별도 줄에 두어 HTML 블록으로 파싱되게 한다.
    .replace(/<empty-block\b[^>]*\/?>(?:<\/empty-block>)?/g, "\n\n<empty-block>\n</empty-block>\n\n")
    .replace(/\n{3,}/g, "\n\n");
}

// Notion은 강조 안쪽이 구두점이고 바깥쪽에 한글이 붙어 있어도 **로 내보낸다.
export function remarkNotionStrong() {
  return (tree: Root, file: { value: unknown }) => {
    const source = String(file.value);

    function rewrite(node: Root | Root["children"][number] | PhrasingContent): void {
      if (!("children" in node)) return;

      const children = node.children as Array<Root["children"][number] | PhrasingContent>;
      for (let index = children.length - 1; index >= 0; index--) {
        const child = children[index];
        if (child.type !== "text") {
          rewrite(child);
          continue;
        }

        const start = child.position?.start.offset;
        const end = child.position?.end.offset;
        if (start === undefined || end === undefined || source.slice(start, end) !== child.value) continue;

        const parts: PhrasingContent[] = [];
        let cursor = 0;
        for (const match of child.value.matchAll(/\*\*([^*\n]+)\*\*/g)) {
          const { index: offset } = match;
          const content = match[1];
          const next = offset + match[0].length;
          const opening = /\p{Script=Hangul}$/u.test(child.value.slice(0, offset)) && /^\p{P}/u.test(content);
          const closing = /^\p{Script=Hangul}/u.test(child.value.slice(next)) && /\p{P}$/u.test(content);
          if (!opening && !closing) continue;

          parts.push({ type: "text", value: child.value.slice(cursor, offset) });
          parts.push({ type: "strong", children: [{ type: "text", value: content }] });
          cursor = next;
        }

        if (parts.length) {
          parts.push({ type: "text", value: child.value.slice(cursor) });
          children.splice(index, 1, ...parts);
        }
      }
    }

    rewrite(tree);
  };
}
