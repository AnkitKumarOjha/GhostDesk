// JSON export of the user's own workspace (SPEC §4.17).
import { requireWorkspace } from "@/lib/auth";
import { exportWorkspaceData } from "@/lib/workspace-data";

export async function GET() {
  const { workspace } = await requireWorkspace();
  const data = await exportWorkspaceData(workspace.id);

  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="ghostdesk-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
