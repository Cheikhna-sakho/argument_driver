import styles from './message-text.module.css';

const QUOTE_ONLY = /^«[^»]+»\.?$/;
const QUOTE = /(«[^»]+»)/g;

// Renders the text of a message: paragraphs, with « … » quotations highlighted. A paragraph
// that is only a quotation is shown as a block, like the premise being presented.
export default function MessageText({ text }: { text: string }) {
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <>
      {paragraphs.map((paragraph, i) => {
        if (QUOTE_ONLY.test(paragraph)) {
          return (
            <blockquote key={i} className={styles.quoteBlock}>
              {paragraph}
            </blockquote>
          );
        }
        return (
          <p key={i}>
            {paragraph.split(QUOTE).map((part, j) =>
              part.startsWith('«') ? (
                <q key={j} className={styles.quoteInline}>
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
