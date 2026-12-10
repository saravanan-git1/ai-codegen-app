import { CodeGenWorkspace } from "@/components/CodeGenWorkspace";
import { getStorageMode } from "@/lib/checkpointer";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const storageMode = getStorageMode();

  return (
    <main className="min-h-screen bg-slate-100 px-6 py-10">
      <CodeGenWorkspace storageMode={storageMode} />
    </main>
  );
}
