// Light-theme answer renderer for the AI side: minimal safe Markdown (paragraphs, lists,
// headings, bold) built as React nodes only, no HTML injection. Tokens render as light pills.
export function AnswerLight({ text, tokens }: { text: string; tokens?: boolean }) {
  const inline = (s: string, key: string) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
        <strong key={`${key}-${i}`} className="font-semibold text-inkwell">
          {tokens ? <TokenizedLight text={part.slice(2, -2)} /> : part.slice(2, -2)}
        </strong>
      ) : tokens ? (
        <TokenizedLight key={`${key}-${i}`} text={part} />
      ) : (
        <span key={`${key}-${i}`}>{part}</span>
      )
    );

  const blocks = text.replace(/\r\n/g, '\n').split(/\n{2,}/);
  return (
    <div className="space-y-3">
      {blocks.map((block, b) => {
        const lines = block.split('\n').filter((l) => l.trim());
        if (!lines.length) return null;
        const isList = lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l));
        if (isList) {
          const ordered = /^\s*\d/.test(lines[0]);
          const Tag = ordered ? 'ol' : 'ul';
          return (
            <Tag key={b} className={`space-y-1.5 pl-5 ${ordered ? 'list-decimal' : 'list-disc'} marker:text-inkwell-faint`}>
              {lines.map((l, i) => (
                <li key={i}>{inline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''), `${b}-${i}`)}</li>
              ))}
            </Tag>
          );
        }
        const heading = /^#{1,4}\s+(.*)$/.exec(lines[0]);
        if (heading && lines.length === 1) {
          return (
            <h3 key={b} className="font-semibold text-inkwell">
              {inline(heading[1], `${b}`)}
            </h3>
          );
        }
        return (
          <p key={b} className="whitespace-pre-wrap">
            {lines.map((l, i) => (
              <span key={i}>
                {i > 0 && '\n'}
                {inline(l.replace(/^#{1,4}\s+/, ''), `${b}-${i}`)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

const TOKEN_RE = /^(\[[A-Z]+(?:_[A-Z]+)*_\d+\])$/;

function TokenizedLight({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\[[A-Z]+(?:_[A-Z]+)*_\d+\])/g).map((p, i) =>
        TOKEN_RE.test(p) ? (
          <span
            key={i}
            className="mono-tabular mx-px inline-flex items-center rounded-md border border-local/30 bg-local-soft px-1.5 py-0.5 font-semibold text-inkwell"
          >
            {p.slice(1, -1)}
          </span>
        ) : (
          <span key={i}>{p}</span>
        )
      )}
    </>
  );
}
