// Tremor Raw Button, with the size and variant names our pages already use.
import * as React from "react";
import { Button as TremorButton } from "@/components/tremor/Button";
import { cx } from "@/components/tremor/utils";
import { withRender } from "./render";
import { SIZE, type Size, VARIANT, type Variant, buttonVariants } from "./button-variants";



type ButtonProps = React.ComponentProps<"button"> & { variant?: Variant; size?: Size; render?: React.ReactElement; isLoading?: boolean; loadingText?: string };

// the Tremor Button itself; render={<Link … />} makes the link look like the button
function Button({ className, variant = "default", size = "default", type, render, ...props }: ButtonProps) {
  if (render) return withRender("button", { "data-slot": "button", className: buttonVariants({ variant, size, className }), render, ...props });
  return <TremorButton data-slot="button" type={type ?? "button"} variant={VARIANT[variant]} className={cx("[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4", SIZE[size],
    variant === "link" && "border-0 p-0 font-normal text-blue-500 shadow-none hover:bg-transparent hover:underline dark:text-blue-500", className)} {...props} />;
}

export { Button };
