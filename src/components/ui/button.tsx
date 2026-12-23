import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { umCliqueSo } from "@/lib/umCliqueSo";
import { cn } from "@/lib/utils";
import { BOTAO } from "./estilo";

const buttonVariants = cva(BOTAO.base, {
  variants: { variant: BOTAO.variantes, size: BOTAO.tamanhos },
  defaultVariants: { variant: "default", size: "default" },
});

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, onClick, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    // O que envia um formulário, ou trava enquanto grava, não roda duas vezes num clique duplo.
    const grava = !asChild && (props.type === "submit" || props.disabled !== undefined);
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} onClick={grava ? umCliqueSo(onClick) : onClick} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
