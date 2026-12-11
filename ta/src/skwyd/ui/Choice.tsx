// A choice that is on or off: Tremor's Toggle (its own pressed look).
import * as React from "react";
import { Toggle } from "@/components/tremor/Toggle";
import { cx } from "@/components/tremor/utils";

export function ChoiceButton({ on, className, ...props }: Omit<React.ComponentProps<typeof Toggle>, "pressed" | "onPressedChange"> & { on: boolean }) {
  return (
    <Toggle pressed={on}
      className={cx("h-auto min-h-9 py-2", className)} {...props} />
  );
}
