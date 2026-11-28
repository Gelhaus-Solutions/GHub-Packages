import { forwardRef, type AnchorHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import { cx } from "./cx.js";
import { Icon, type IconName } from "./icon.js";
import type { Tone } from "./tone.js";

export interface ScopeDef {
  icon: IconName;
  color: string;
}

/** The scopes of the family, and an agent, a channel and a collection. Each keeps its icon and colour everywhere. */
export const scopes: Record<string, ScopeDef> = {
  organization: { icon: "organization", color: "var(--scope-organization)" },
  project: { icon: "project", color: "var(--scope-project)" },
  you: { icon: "person", color: "var(--scope-you)" },
  person: { icon: "person", color: "var(--scope-you)" },
  repository: { icon: "repository", color: "var(--scope-repository)" },
  role: { icon: "role", color: "var(--scope-role)" },
  task: { icon: "ticket", color: "var(--scope-task)" },
  agent: { icon: "agent", color: "var(--scope-agent)" },
  channel: { icon: "channel", color: "var(--scope-channel)" },
  collection: { icon: "collection", color: "var(--scope-collection)" },
};

interface AddressOwn {
  /** A key of `scopes`. An app with its own kind of thing passes `icon` and `color` instead. */
  scope?: string;
  icon?: IconName;
  color?: Tone;
  name: ReactNode;
  project?: ReactNode;
  session?: number | string;
  iconSize?: number;
}
export type AddressProps = AddressOwn & Omit<HTMLAttributes<HTMLSpanElement>, keyof AddressOwn>;

/** Who or what, always the same way: icon, name, and optionally a project and a number. */
export function Address({
  scope = "project",
  icon,
  color,
  name,
  project,
  session,
  iconSize = 12,
  className,
  ...rest
}: AddressProps) {
  const def = scopes[scope] ?? (scopes.project as ScopeDef);
  return (
    <span {...rest} className={cx("gt-address", className)}>
      <Icon name={icon || def.icon} size={iconSize} color={color || def.color} />
      <span className="gt-address-name">{name}</span>
      {project ? <span className="gt-address-project">{project}</span> : null}
      {session != null ? <span className="gt-address-session">{`#${session}`}</span> : null}
    </span>
  );
}

const REF_ICONS = {
  file: "file",
  folder: "folder-tree",
  task: "ticket",
  commit: "commit",
  decision: "signpost",
  agent: "agent",
  link: "link",
} as const satisfies Record<string, IconName>;

interface RefChipOwn {
  kind?: keyof typeof REF_ICONS;
  icon?: IconName;
}
export type RefChipProps = RefChipOwn &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof RefChipOwn>;

/** A mention of a thing (file, folder, work item, commit, decision, link) that links to its page. */
export const RefChip = forwardRef<HTMLAnchorElement, RefChipProps>(function RefChip(
  { kind = "file", icon, href, children, className, ...rest },
  ref,
) {
  return (
    <a {...rest} ref={ref} className={cx("gt-thing", className)} href={href || "#"}>
      <Icon name={icon || REF_ICONS[kind] || "file"} size={10} />
      {children}
    </a>
  );
});
