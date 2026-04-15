import connectDB from "@/lib/db";
import User from "@/models/user.model";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import EditRoleMobile from "@/components/EditRoleMobile";
import Nav from "@/components/Nav";
import DeliveryBoyDash from "@/components/DeliveryBoyDashboard";
import AdminWrapper from "@/components/AdminWrapper";
import UserDashboard from "@/components/UserDashboard";
import DeferredGeoUpdater from "@/components/DeferredGeoUpdater";
import type { IUser } from "@/redux/userSlice";

const getErrorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Unknown database error";
};

const normalizeRole = (role: unknown): IUser["role"] =>
  role === "admin" || role === "user" || role === "deliveryboy" || role === "deliveryBoy"
    ? role === "deliveryBoy"
      ? "deliveryboy"
      : role
    : "user";

function DatabaseUnavailable({ user }: { user: IUser }) {
  return (
    <>
      <Nav user={user} />
      <main className="min-h-screen bg-[#F6F9F7] px-4 pb-16 pt-32 dark:bg-[#0b1110] sm:px-6">
        <div className="mx-auto max-w-4xl overflow-hidden rounded-[1.75rem] border border-amber-200 bg-white/85 p-6 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-amber-700/85 dark:text-amber-300/85">
            Database unavailable
          </p>
          <h1 className="mt-3 text-2xl font-bold tracking-[-0.03em] text-[#0F3D2E] dark:text-emerald-50 sm:text-3xl">
            We couldn&apos;t connect to MongoDB right now.
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#4b6357] dark:text-white/60">
            This is usually an environment issue, not a React bug. If you&apos;re using MongoDB Atlas locally, make
            sure your current IP is allowed and that <code>MONGODB_URL</code> in <code>.env.local</code> is valid.
          </p>
        </div>
      </main>
    </>
  );
}

async function Home({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const resolvedSearchParams = await searchParams;
  const session = await auth();
  const sessionUser = session?.user;

  // ── Guest mode: allow browsing without login ──
  if (!sessionUser?.id) {
    return (
      <>
        <Nav user={null} />
        <UserDashboard />
      </>
    );
  }

  const fallbackUser: IUser = {
    _id: sessionUser.id,
    name: sessionUser.name ?? "Freshiby User",
    email: sessionUser.email ?? "",
    role: normalizeRole(sessionUser.role),
    image: sessionUser.image ?? undefined,
  };

  let user = null;

  try {
    await connectDB();
    user = await User.findById(sessionUser.id);
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error("[dashboard/page] Failed to connect to MongoDB:", getErrorMessage(error));
    }

    if (fallbackUser.role === "user") {
      return (
        <>
          <DeferredGeoUpdater userId={fallbackUser._id ?? sessionUser.id} role={fallbackUser.role} />
          <Nav user={fallbackUser} />
          <UserDashboard />
        </>
      );
    }

    return <DatabaseUnavailable user={fallbackUser} />;
  }

  if (!user) {
    // Stale session or deleted user — show guest mode instead of blocking
    return (
      <>
        <Nav user={null} />
        <UserDashboard />
      </>
    );
  }

  const inComplete = !user.mobile || !user.role || (!user.mobile && user.role == "user")
  if (inComplete) {
    return <EditRoleMobile />
  }

  const plainUser = JSON.parse(JSON.stringify(user))
  const initialSection = typeof resolvedSearchParams?.section === "string" ? resolvedSearchParams.section : undefined
  return (
    <>
      <DeferredGeoUpdater userId={String(plainUser._id)} role={normalizeRole(plainUser.role)} />
      {user.role == "admin" ? (
        <AdminWrapper user={plainUser} initialSection={initialSection} />
      ) : (
        <>
          <Nav user={plainUser} />
          {user.role == "user" ? <UserDashboard /> : <DeliveryBoyDash />}
        </>
      )}
    </>
  )
}

export default Home;

