import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div className="flex flex-col gap-8">
      <Skeleton className="h-8 w-48" />
      {Array.from({ length: 3 }).map((_, section) => (
        <div key={section} className="flex flex-col gap-2">
          <Skeleton className="h-6 w-40" />
          <div className="flex flex-col gap-px rounded-lg border">
            {Array.from({ length: 3 }).map((_, row) => (
              <div
                key={row}
                className="flex items-center justify-between p-3"
              >
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
