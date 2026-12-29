import { defineConfig } from "vitepress";

export default defineConfig({
  title: "Azure Speech Synthesis Wizard",
  description: "Set up free Azure text-to-speech for your stream and get your Key and Region.",
  // Project sites are served from /<repository-name>/.
  base: "/azure-speech-synthesis-wizard/",
  themeConfig: {
    search: { provider: "local" },
    outline: { level: [2, 3] },
    socialLinks: [{ icon: "github", link: "https://github.com/platinumazure/azure-speech-synthesis-wizard" }],
  },
});
