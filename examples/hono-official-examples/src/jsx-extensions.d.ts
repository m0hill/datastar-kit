import type { Expr } from "datastar-kit"

declare module "datastar-kit/jsx-runtime" {
  interface CustomJsxAttributes {
    "data-alert"?: Expr<string>
  }
  // The detail each page script sends with its custom event.
  interface CustomJsxEvents {
    reordered: { readonly orderInfo: string }
    reverse: { readonly value: string }
  }
}
