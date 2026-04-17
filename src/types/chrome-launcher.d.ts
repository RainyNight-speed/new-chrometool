declare module 'chrome-launcher' {
  export interface LaunchOptions {
    chromeFlags?: string[];
    chromePath?: string;
    userDataDir?: string;
    port?: number;
    logLevel?: string;
  }

  export interface LaunchedChrome {
    port: number;
    kill: () => void;
  }

  export const launch: (options?: LaunchOptions) => Promise<LaunchedChrome>;

  const launcher: unknown;
  export default launcher;
}
