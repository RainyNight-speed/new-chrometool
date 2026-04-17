import type CDP from 'chrome-remote-interface';
import type Protocol from 'devtools-protocol/types/protocol';

export interface NetworkRequestRecord {
  requestId: string;
  url: string;
  method: string;
  type?: string;
  startTime: number;
  status?: number;
  statusText?: string;
  responseTime?: number;
  failureText?: string;
}

export class NetworkObserver {
  private readonly client: CDP.Client;
  private readonly records: Map<string, NetworkRequestRecord> = new Map();
  private readonly completed: NetworkRequestRecord[] = [];
  private started = false;

  constructor(client: CDP.Client) {
    this.client = client;
  }

  public async start(): Promise<void> {
    if (this.started) {
      return;
    }
    this.started = true;
    await this.client.Network.enable({});

    this.client.on('Network.requestWillBeSent', (params: any) => {
      const typed = params as Protocol.Network.RequestWillBeSentEvent;
      const record: NetworkRequestRecord = {
        requestId: typed.requestId,
        url: typed.request.url,
        method: typed.request.method,
        startTime: Date.now()
      };
      if (typed.type) {
        record.type = typed.type;
      }
      this.records.set(typed.requestId, record);
    });

    this.client.on('Network.responseReceived', (params: any) => {
      const typed = params as Protocol.Network.ResponseReceivedEvent;
      const record = this.records.get(typed.requestId);
      if (record) {
        record.status = typed.response.status;
        record.statusText = typed.response.statusText;
        record.responseTime = Date.now();
      }
    });

    this.client.on('Network.loadingFailed', (params: any) => {
      const typed = params as Protocol.Network.LoadingFailedEvent;
      const record = this.records.get(typed.requestId);
      if (record) {
        record.failureText = typed.errorText;
        record.responseTime = Date.now();
        this.completed.push(record);
        this.records.delete(typed.requestId);
      }
    });

    this.client.on('Network.loadingFinished', (params: any) => {
      const typed = params as Protocol.Network.LoadingFinishedEvent;
      const record = this.records.get(typed.requestId);
      if (record) {
        record.responseTime = Date.now();
        this.completed.push(record);
        this.records.delete(typed.requestId);
      }
    });
  }

  public getPending(): NetworkRequestRecord[] {
    return Array.from(this.records.values());
  }

  public getCompleted(): NetworkRequestRecord[] {
    return [...this.completed];
  }

  public getSummary(): { total: number; failed: number } {
    const total = this.completed.length;
    const failed = this.completed.filter((record) => record.failureText).length;
    return { total, failed };
  }
}
