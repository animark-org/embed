import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type PropType } from "vue";
import { createAnimarkEmbed, type AnimarkEmbed as AnimarkEmbedHandle, type EmbedError, type EmbedLocale, type EmbedTheme } from "./index.js";

export type { EmbedError, EmbedLocale, EmbedTheme } from "./index.js";

export const AnimarkDiagram = defineComponent({
  name: "AnimarkDiagram",
  props: {
    share: { type: String, default: undefined },
    template: { type: String, default: undefined },
    dsl: { type: String, default: undefined },
    theme: { type: String as PropType<EmbedTheme>, default: undefined },
    locale: { type: String as PropType<EmbedLocale>, default: undefined },
    height: { type: [Number, String], default: undefined },
    // Vue casts an absent Boolean prop to false; default undefined keeps "not set"
    chaos: { type: Boolean, default: undefined },
    controls: { type: Boolean, default: undefined },
    autoPlay: { type: Boolean, default: undefined },
    lazy: { type: Boolean, default: undefined },
    baseUrl: { type: String, default: undefined },
    title: { type: String, default: undefined },
  },
  emits: {
    ready: () => true,
    resize: (height: number) => height > 0,
    error: (error: EmbedError) => !!error,
  },
  setup(props, { emit }) {
    const host = ref<HTMLElement | null>(null);
    let embed: AnimarkEmbedHandle | null = null;

    const mount = () => {
      if (!host.value) return;
      embed = createAnimarkEmbed(host.value, { ...props, onReady: () => emit("ready"), onResize: (height) => emit("resize", height), onError: (error) => emit("error", error) });
    };
    const unmount = () => {
      embed?.destroy();
      embed = null;
    };

    onMounted(mount);
    onBeforeUnmount(unmount);
    watch(
      () => [props.share, props.template, props.baseUrl, props.locale, props.height, props.controls, props.autoPlay, props.lazy, props.title],
      () => {
        unmount();
        mount();
      },
    );
    watch(
      () => props.dsl,
      (dsl) => {
        if (dsl !== undefined && !props.share && !props.template) embed?.setDsl(dsl);
      },
    );
    watch(
      () => props.theme,
      (theme) => theme && embed?.setTheme(theme),
    );
    watch(
      () => props.chaos,
      (chaos) => chaos !== undefined && embed?.setChaosMode(chaos),
    );

    return () => h("div", { ref: host });
  },
});
