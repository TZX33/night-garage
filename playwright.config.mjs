import {defineConfig} from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: {
    launchOptions: process.env.NIGHT_GARAGE_SINGLE_PROCESS ?
      {args: ["--single-process", "--no-zygote", "--disable-gpu"]} : {},
  },
});
