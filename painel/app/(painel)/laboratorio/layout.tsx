import type { ReactNode } from "react";
import "./premium-lab.css";

export default function LayoutDoLab({ children }: { children: ReactNode }) {
  return <section className="vez-lab" aria-label="Vez Lab">{children}</section>;
}
