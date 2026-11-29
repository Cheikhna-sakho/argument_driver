import Report from '@/templates/report/Report';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  // Next 16: params is a Promise
  const { id } = await params;
  return <Report id={id} />;
}
