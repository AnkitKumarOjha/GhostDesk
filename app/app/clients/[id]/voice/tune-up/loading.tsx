import { Skeleton } from "@/components/ui/skeleton";

export default function TuneUpLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Skeleton className="h-8 w-44" />
        <Skeleton className="mt-2 h-4 w-72" />
      </div>
      <Skeleton className="h-36 w-full rounded-lg" />
      <Skeleton className="h-6 w-40" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 4 }).map((_, row) => (
          <Skeleton key={row} className="h-6 w-full rounded" />
        ))}
      </div>
    </div>
  );
}
