// Tremor SelectNative [v1.0.0]

import React from "react"
import { tv, type VariantProps } from "tailwind-variants"

import { cx } from "./utils"
import { focusInput } from "./utils"
import { hasErrorInput } from "./utils"
import { FxPick, optsOf } from "./FxPick"

const selectNativeStyles = tv({
  base: [
    // base
    "peer w-full cursor-pointer appearance-none truncate rounded-md border py-2 pl-3 pr-7 shadow-xs outline-hidden transition-all sm:text-sm in-[.bo]:min-h-10 in-[html.bo:not(.dark)]:border-gray-400 in-[.bo]:shadow-none",
    // background color
    "bg-white dark:bg-gray-950",
    // border color
    "border-gray-300 dark:border-gray-800",
    // text color
    "text-gray-900 dark:text-gray-50",
    // placeholder color
    "placeholder-gray-500 dark:placeholder-gray-400",
    // hover
    "hover:bg-gray-50 dark:hover:bg-gray-950/50",
    // disabled
    "disabled:pointer-events-none",
    "disabled:bg-gray-100 disabled:text-gray-400",
    "dark:disabled:border-gray-700 dark:disabled:bg-gray-800 dark:disabled:text-gray-500",
    // focus
    focusInput,
    // invalid (optional)
    // "dark:aria-invalid:ring-red-400/20 aria-invalid:ring-2 aria-invalid:ring-red-200 aria-invalid:border-red-500 invalid:ring-2 invalid:ring-red-200 invalid:border-red-500"
  ],
  variants: {
    hasError: {
      true: hasErrorInput,
    },
  },
})

interface SelectNativeProps
  extends React.InputHTMLAttributes<HTMLSelectElement>,
    VariantProps<typeof selectNativeStyles> {}

const SelectNative = React.forwardRef<HTMLSelectElement, SelectNativeProps>(
  ({ className, hasError, ...props }: SelectNativeProps, forwardedRef) => {
    // back office: the Foodics Console dropdown (search, 40px rows) in place of the browser's own list; a hidden <select> keeps
    // the ref, the form value and the onChange(event) callers rely on
    const [own, setOwn] = React.useState(String(props.defaultValue ?? ""))
    const bo = typeof document !== "undefined" && document.documentElement.classList.contains("bo") && !props.multiple && !props.size
    if (bo) {
      const { children, value, onChange, disabled, id, name, required } = props
      const cur = value !== undefined ? String(value ?? "") : own
      const opts = optsOf(children), sel = opts.find(o => o.value === cur)
      const change = (v: string) => {
        if (value === undefined) setOwn(v)
        const t = { value: v, name: name || "" } as unknown as HTMLSelectElement
        onChange?.({ target: t, currentTarget: t } as unknown as React.ChangeEvent<HTMLSelectElement>)
      }
      return (
        <>
          <FxPick id={id} aria-label={props["aria-label"]} options={opts.filter(o => !(o.value === "" && /^(none|choose\.*|select\.*|—|-)?$/i.test(o.label.trim())))}
            value={sel && !(sel.value === "" && /^(none|choose\.*|select\.*|—|-)?$/i.test(sel.label.trim())) ? cur : ""}
            onChange={change} disabled={!!disabled} hasError={!!hasError} className={className} />
          <select ref={forwardedRef} name={name} required={required} value={cur} onChange={() => {}} hidden aria-hidden tabIndex={-1}>{children}</select>
        </>
      )
    }
    return (
      <select
        ref={forwardedRef}
        className={cx(selectNativeStyles({ hasError }), className)}
        tremor-id="tremor-raw"
        {...props}
      />
    )
  },
)

SelectNative.displayName = "SelectNative"

export { SelectNative, selectNativeStyles, type SelectNativeProps }
