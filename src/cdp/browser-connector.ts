import { launch } from 'chrome-launcher';
import CDP from 'chrome-remote-interface';
import { PageSession } from './page-session';

export interface ConnectBrowserOptions {
  host?: string;
  port?: number;
  launch?: boolean;
  headless?: boolean;
  chromePath?: string;
  userDataDir?: string;
}

export interface BrowserSession {
  host: string;
  port: number;
  chrome?: { port: number; kill: () => Promise<void> };
  openPage: (url: string) => Promise<PageSession>;
  close: () => Promise<void>;
}

export const connectBrowser = async (options: ConnectBrowserOptions = {}): Promise<BrowserSession> => {
  const host = options.host ?? 'localhost';
  let port = options.port;
  let launched: { port: number; kill: () => Promise<void> } | undefined;

  if (options.launch || !port) {
    const launchOptions: {
      chromeFlags: string[];
      chromePath?: string;
      userDataDir?: string;
      port?: number;
    } = {
      chromeFlags: [
        ...(options.headless ? ['--headless=new'] : []),
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check'
      ]
    };
    if (options.chromePath) {
      launchOptions.chromePath = options.chromePath;
    }
    if (options.userDataDir) {
      launchOptions.userDataDir = options.userDataDir;
    }
    if (port) {
      launchOptions.port = port;
    }
    const chrome = await launch(launchOptions);
    port = chrome.port;
    launched = { port: chrome.port, kill: async () => chrome.kill() };
  }

  if (!port) {
    throw new Error('Browser port is required to connect.');
  }

  const session: BrowserSession = {
    host,
    port,
    openPage: async (url: string) => {
      const target = await CDP.New({ host, port, url });
      const client = await CDP({ host, port, target: target.id });
      await client.Page.enable();
      await client.DOM.enable({});
      await client.Runtime.enable();
      await client.Network.enable({});
      return new PageSession(client, target.id, host, port);
    },
    close: async () => {
      if (launched) {
        await launched.kill();
      }
    }
  };

  if (launched) {
    session.chrome = launched;
  }

  return session;
};
