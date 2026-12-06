import type { SalesKind } from "@/db/schema";
import { requirePage } from "@/lib/auth";
import { MODULES } from "@/lib/sales-core";
import { DocEditor } from "./editor";
import { NoteEditor } from "./note-editor";
import { loadEditor, newEditor } from "./load";

export async function NewDocPage({ kind, searchParams }: { kind: SalesKind; searchParams: Promise<{ from?: string; copy?: string }> }) {
  const user = await requirePage(MODULES[kind].perm);
  const sp = await searchParams;
  const props = await newEditor(user, kind, kind === "CREDIT_NOTE" || kind === "DELIVERY_NOTE" ? {} : sp);
  const key = `${sp.from ?? ""}-${sp.copy ?? ""}`;
  return kind === "CREDIT_NOTE" || kind === "DELIVERY_NOTE" ? <NoteEditor key={key} {...props} /> : <DocEditor key={key} {...props} />;
}

export async function EditDocPage({ kind, params }: { kind: SalesKind; params: Promise<{ id: string }> }) {
  const user = await requirePage(MODULES[kind].perm);
  const { id } = await params;
  const props = await loadEditor(user, kind, id);
  const key = `${id}-${props.status}`;
  return kind === "CREDIT_NOTE" || kind === "DELIVERY_NOTE" ? <NoteEditor key={key} {...props} /> : <DocEditor key={key} {...props} />;
}
