import type { RaisedItemDto } from '@app/shared';
import styles from './raised-list.module.css';

// What was raised along the conversation (hidden premises, contradictions, incoherences…).
// Titles, texts and badges are written by the API: fixed sentences filled by the code.
export default function RaisedList({ items }: { items: RaisedItemDto[] }) {
  return (
    <ul className={styles.list}>
      {items.map((item, i) => (
        <li key={i} className={styles.item}>
          <div className={styles.head}>
            <strong>{item.title}</strong>
            <span className={styles[item.tone]}>{item.badge}</span>
          </div>
          <p className={styles.text}>{item.text}</p>
        </li>
      ))}
    </ul>
  );
}
