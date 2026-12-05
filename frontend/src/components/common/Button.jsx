import { forwardRef } from "react";
import { Link } from "react-router-dom";
import { Icon } from "./Icon";
import styles from "./Button.module.css";

/**
 * variant: "primary" | "secondary" | "danger" (outlined) | "dangerSolid" | "ghost"
 * size:    "md" | "sm"
 * Pass `to` to render a router link styled as a button.
 * `icon` / `iconRight` take an Icon name. `iconOnly` needs an aria-label.
 */
export const Button = forwardRef(function Button(
  {
    variant = "primary",
    size = "md",
    icon,
    iconRight,
    iconOnly = false,
    block = false,
    to,
    className = "",
    children,
    ...rest
  },
  ref
) {
  const classes = [
    styles.button,
    styles[variant],
    size === "sm" ? styles.sm : "",
    iconOnly ? styles.iconOnly : "",
    block ? styles.block : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const iconSize = size === "sm" ? 16 : 18;
  const content = (
    <>
      {icon && <Icon name={icon} size={iconSize} />}
      {children}
      {iconRight && <Icon name={iconRight} size={iconSize} />}
    </>
  );

  if (to) {
    return (
      <Link ref={ref} to={to} className={classes} {...rest}>
        {content}
      </Link>
    );
  }

  return (
    <button ref={ref} type="button" className={classes} {...rest}>
      {content}
    </button>
  );
});
