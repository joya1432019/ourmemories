import { GridSkeleton } from "@/components/MediaGrid";

export default function AppLoading() {
  return (
    <div className="page">
      <div className="skeleton mb-10 h-11 w-56" />
      <GridSkeleton />
    </div>
  );
}
