import { EditDocPage } from "../../_doc/pages";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <EditDocPage kind="SALES_INV" params={params} />;
}
