import React from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { Navbar } from "@/components/layout/Navbar";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen bg-canvas">
      <Navbar
        user={
          user
            ? {
                id: user.id,
                handle: user.handle,
                role: user.role,
                profile: user.profile
                  ? {
                      displayName: user.profile.displayName,
                      avatarUrl: user.profile.avatarUrl,
                      pointsTotal: user.profile.pointsTotal,
                    }
                  : null,
              }
            : null
        }
      />
      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
