import { Skeleton } from "@/components/ui/skeleton";

export default function ApproveLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col gap-5 p-4 pb-10">
      <div className="flex items-center gap-3 border-b pb-4">
        <Skeleton className="size-8 rounded" />
        <div className="flex flex-col gap-1">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-40" />
        </div>
      </div>
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-64 w-full rounded-lg" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    </main>
  );
}
