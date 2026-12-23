import { cn } from "@/lib/utils";
import { ESQUELETO } from "./estilo";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn(ESQUELETO, className)} {...props} />;
}

export { Skeleton };
