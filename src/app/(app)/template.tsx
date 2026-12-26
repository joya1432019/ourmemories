/** Remounts on every navigation, which is what replays the page's fade. */
export default function PageTransition({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
