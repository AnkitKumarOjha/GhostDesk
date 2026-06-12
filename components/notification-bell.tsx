import Link from "next/link";
import { Bell } from "lucide-react";
import { markNotificationsReadAction } from "@/app/app/notification-actions";
import {
  listRecentNotifications,
  unreadNotificationCount,
} from "@/lib/notifications";

function timeAgo(date: Date): string {
  const mins = Math.round((Date.now() - date.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

/** Bell + unread badge with a recent-30-days dropdown (D4.2). */
export async function NotificationBell({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const [items, unread] = await Promise.all([
    listRecentNotifications(workspaceId),
    unreadNotificationCount(workspaceId),
  ]);

  return (
    <details className="group relative">
      <summary className="flex cursor-pointer list-none items-center rounded-md p-2 text-muted-foreground hover:text-foreground">
        <span className="relative">
          <Bell className="size-5" />
          {unread > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </span>
        <span className="sr-only">Notifications</span>
      </summary>

      <div className="absolute right-0 z-50 mt-2 w-80 rounded-lg border bg-popover text-popover-foreground shadow-lg">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-semibold">Notifications</span>
          {unread > 0 && (
            <form action={markNotificationsReadAction}>
              <button
                type="submit"
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Mark all read
              </button>
            </form>
          )}
        </div>
        <ul className="max-h-96 overflow-y-auto">
          {items.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-muted-foreground">
              No notifications yet.
            </li>
          ) : (
            items.map((item) => {
              const inner = (
                <>
                  <div className="flex items-start gap-2">
                    {!item.readAt && (
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-destructive" />
                    )}
                    <div className={item.readAt ? "pl-3.5" : ""}>
                      <p className="text-sm font-medium">{item.title}</p>
                      {item.body && (
                        <p className="text-xs text-muted-foreground">
                          {item.body}
                        </p>
                      )}
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {timeAgo(item.createdAt)}
                      </p>
                    </div>
                  </div>
                </>
              );
              return (
                <li key={item.id} className="border-b last:border-0">
                  {item.href ? (
                    <Link
                      href={item.href}
                      className="block px-3 py-2.5 hover:bg-muted/50"
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div className="px-3 py-2.5">{inner}</div>
                  )}
                </li>
              );
            })
          )}
        </ul>
      </div>
    </details>
  );
}
