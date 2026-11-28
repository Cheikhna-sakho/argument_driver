// Rend le texte d'un message : paragraphes, et citations « … » mises en évidence. Un paragraphe
// réduit à une citation est affiché en bloc, comme la prémisse présentée.
export function MessageText({ text }: { text: string }) {
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <>
      {paragraphs.map((p, i) => {
        if (/^«[^»]+»\.?$/.test(p)) {
          return (
            <blockquote key={i} className="quote-block">
              {p}
            </blockquote>
          );
        }
        const parts = p.split(/(«[^»]+»)/g);
        return (
          <p key={i}>
            {parts.map((part, j) =>
              part.startsWith('«') ? (
                <q key={j} className="quote-inline">
                  {part.slice(1, -1).trim()}
                </q>
              ) : (
                part
              ),
            )}
          </p>
        );
      })}
    </>
  );
}
