import { Menu } from "@base-ui/react/menu";
import { Desktop, DotsThree, Moon, Sun, SunHorizon } from "@phosphor-icons/react";
import { useTheme } from "fumadocs-ui/provider/base";
import { flushSync } from "react-dom";

const themes = [
  ["system", Desktop, "0deg"],
  ["light", Sun, "90deg"],
  ["dark", Moon, "40deg"],
] as const;

const labels: Record<string, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

export function OptionsThemeMenu() {
  const { theme, setTheme } = useTheme();
  const index = themes.findIndex(([key]) => key === theme);

  function onPick(e: React.MouseEvent<HTMLDivElement>, turn: string) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.currentTarget.firstElementChild?.animate(
      [
        { rotate: turn, scale: 0.6 },
        { rotate: "0deg", scale: 1 },
      ],
      {
        duration: 520,
        easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
      },
    );
  }

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Options"
        className="inline-flex size-7.5 items-center justify-center rounded-md text-fd-muted-foreground transition-colors duration-150 hover:bg-fd-accent hover:text-fd-accent-foreground data-popup-open:bg-fd-accent data-popup-open:text-fd-accent-foreground cursor-pointer"
      >
        <DotsThree size={16} weight="regular" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={8} positionMethod="fixed" className="z-50">
          <Menu.Popup className="flex w-64 flex-col overflow-y-auto rounded-xl border border-fd-border bg-fd-popover text-sm text-fd-popover-foreground shadow-lg outline-hidden origin-(--transform-origin) transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] data-starting-style:opacity-0 data-starting-style:scale-95 data-ending-style:opacity-0 data-ending-style:scale-97 data-ending-style:duration-100 motion-reduce:transition-none">
            <div className="flex flex-col p-1">
              <div className="flex items-center gap-3 py-1 ps-2.5 pe-1">
                <SunHorizon size={16} className="text-fd-muted-foreground" aria-hidden="true" />
                <span aria-hidden="true" className="flex-1">
                  Theme
                </span>
                <Menu.RadioGroup
                  value={theme}
                  onValueChange={(value) => {
                    const apply = () => setTheme(value);
                    if (document.startViewTransition) {
                      document.startViewTransition(() => flushSync(apply));
                    } else {
                      apply();
                    }
                  }}
                  aria-label="Toggle Theme"
                  className="relative flex rounded-full border border-fd-border bg-fd-secondary p-0.5"
                >
                  {index !== -1 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0.5 start-0.5 size-7 rounded-full bg-fd-primary shadow-sm translate-x-[calc(var(--index)*100%)] rtl:-translate-x-[calc(var(--index)*100%)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                      style={{ "--index": index } as React.CSSProperties}
                    />
                  )}
                  {themes.map(([key, Icon, turn]) => (
                    <Menu.RadioItem
                      key={key}
                      value={key}
                      aria-label={labels[key]}
                      className={`relative flex size-7 items-center justify-center rounded-full outline-hidden transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-fd-ring [&_svg]:size-3.5 cursor-pointer ${
                        key === theme
                          ? "text-fd-primary-foreground hover:text-fd-primary-foreground data-highlighted:text-fd-primary-foreground"
                          : "text-fd-muted-foreground hover:text-fd-foreground data-highlighted:bg-fd-accent data-highlighted:text-fd-foreground"
                      }`}
                      onClick={(e) => onPick(e, turn)}
                    >
                      <Icon weight="regular" />
                    </Menu.RadioItem>
                  ))}
                </Menu.RadioGroup>
              </div>
            </div>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
