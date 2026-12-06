import { EditDocPage } from "../../_doc/pages";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <EditDocPage kind="CASH_INV" params={params} />;
}
