import { useEffect, useRef, type CSSProperties } from "react";
import { createAnimarkEmbed, type AnimarkEmbed, type AnimarkEmbedOptions } from "./index.js";

export type { AnimarkEmbed, AnimarkEmbedOptions, DiagramTheme, EmbedError, EmbedEvent, EmbedLocale, EmbedOptions, EmbedTheme } from "./index.js";

export interface AnimarkDiagramProps extends AnimarkEmbedOptions {
  className?: string;
  style?: CSSProperties;
}

export function AnimarkDiagram({ className, style, ...options }: AnimarkDiagramProps) {
  const host = useRef<HTMLDivElement>(null);
  const embed = useRef<AnimarkEmbed | null>(null);
  const latest = useRef(options);
  latest.current = options;
  const { share, template, baseUrl, locale, height, controls, autoPlay, lazy, title, dsl, theme, chaos } = options;

  // These options shape the iframe itself, so changing one recreates it
  useEffect(() => {
    if (!host.current) return;
    const instance = createAnimarkEmbed(host.current, {
      ...latest.current,
      onReady: () => latest.current.onReady?.(),
      onResize: (h) => latest.current.onResize?.(h),
      onError: (e) => latest.current.onError?.(e),
    });
    embed.current = instance;
    return () => {
      instance.destroy();
      embed.current = null;
    };
  }, [share, template, baseUrl, locale, height, controls, autoPlay, lazy, title]);

  useEffect(() => {
    if (dsl !== undefined && !share && !template) embed.current?.setDsl(dsl);
  }, [dsl, share, template]);
  useEffect(() => {
    if (theme) embed.current?.setTheme(theme);
  }, [theme]);
  useEffect(() => {
    if (chaos !== undefined) embed.current?.setChaosMode(chaos);
  }, [chaos]);

  return <div ref={host} className={className} style={style} />;
}
