import type CDP from 'chrome-remote-interface';
import type Protocol from 'devtools-protocol/types/protocol';

export interface ConsoleEntry {
  type: string;
  text: string;
  timestamp: number;
}

const formatArg = (arg: Protocol.Runtime.RemoteObject): string => {
  if (typeof arg.value === 'string') {
    return arg.value;
  }
  if (arg.value !== undefined) {
    try {
      return JSON.stringify(arg.value);
    } catch {
      return String(arg.value);
    }
  }
  return arg.description ?? arg.type ?? 'unknown';
};

export class ConsoleObserver {
  private readonly client: CDP.Client;
  private readonly entries: ConsoleEntry[] = [];
  private started = false;

  constructor(client: CDP.Client) {
    this.client = client;
  }

  public async start(): Promise<void> {
    if (this.started) {
      return;
    }
    this.started = true;
    await this.client.Runtime.enable();
    this.client.on('Runtime.consoleAPICalled', (params: any) => {
      const typed = params as Protocol.Runtime.ConsoleAPICalledEvent;
      const text = typed.args.map((arg) => formatArg(arg)).join(' ');
      this.entries.push({
        type: typed.type,
        text,
        timestamp: Date.now()
      });
    });
  }

  public getEntries(): ConsoleEntry[] {
    return [...this.entries];
  }
}
