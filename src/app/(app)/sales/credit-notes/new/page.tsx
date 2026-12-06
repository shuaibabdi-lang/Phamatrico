import { NewDocPage } from "../../_doc/pages";

export default function Page({ searchParams }: { searchParams: Promise<{ from?: string; copy?: string }> }) {
  return <NewDocPage kind="CREDIT_NOTE" searchParams={searchParams} />;
}
