import "@fontsource-variable/inter";
import "@xyflow/react/dist/style.css";
import "./theme.css";
export const metadata = {
  title: "FlowPilot AI · Operations",
  description: "Simulated procurement workspace",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
