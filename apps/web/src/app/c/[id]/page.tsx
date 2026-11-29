import Conversation from '@/templates/conversation/Conversation';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  // Next 16: params is a Promise
  const { id } = await params;
  return <Conversation id={id} />;
}
