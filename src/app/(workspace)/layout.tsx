import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { requireUser } from "@/lib/auth";

export default async function WorkspaceLayout({
  children,
}: LayoutProps<"/">) {
  const user = await requireUser();
  return (
    <WorkspaceShell fullName={user.fullName} username={user.username}>
      {children}
    </WorkspaceShell>
  );
}
