import { EditDocPage } from "../../_doc/pages";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <EditDocPage kind="DELIVERY_NOTE" params={params} />;
}
