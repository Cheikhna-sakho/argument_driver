import { ConversationView } from './conversation-view';

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  // Next 16 : params est une Promise
  const { id } = await params;
  return <ConversationView id={id} />;
}
