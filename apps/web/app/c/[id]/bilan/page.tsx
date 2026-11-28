import { BilanView } from './bilan-view';

export default async function BilanPage({ params }: { params: Promise<{ id: string }> }) {
  // Next 16 : params est une Promise
  const { id } = await params;
  return <BilanView id={id} />;
}
