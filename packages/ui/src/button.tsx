import type { ButtonHTMLAttributes, ReactNode } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode };
export function Button({ children, ...props }: Props) {
  return (
    <button className="ui-button" {...props}>
      {children}
    </button>
  );
}
