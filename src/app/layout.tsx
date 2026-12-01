import type { Metadata } from "next";
import "./globals.css";
import "./workout-import.css";
export const metadata: Metadata = {
  title: "FORM — Personal Training Log",
  description: "A focused workout and body-weight tracker.",
  applicationName: "FORM Gym Tracker",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
