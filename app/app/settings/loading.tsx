import { Skeleton } from "@/components/ui/skeleton";

export default function SettingsLoading() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-8 w-36" />
      <Skeleton className="h-64 w-full max-w-2xl rounded-lg" />
    </div>
  );
}
