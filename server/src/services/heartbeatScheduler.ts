import { deviceService } from './deviceService';
import { controlService } from './controlService';

/**
 * 后端统一心跳与从站探活调度器
 * 解决前端切页停更与多标签页重复轮询问题，探活结果通过 WebSocket 实时广播至所有客户端
 */
class HeartbeatScheduler {
  private static readonly HEARTBEAT_INTERVAL_MS = 15000;
  private static readonly SLAVE_PROBE_EVERY_N_CYCLES = 5; // 每 5 周期 (75s) 探活一次在线从站

  private timer: NodeJS.Timeout | null = null;
  private initialTimer: NodeJS.Timeout | null = null;
  private cycleCount = 0;
  private running = false;

  public start(): void {
    if (this.timer || this.initialTimer) return;

    // 启动后延迟 3 秒执行首轮探测（含从站探活）
    this.initialTimer = setTimeout(() => {
      this.initialTimer = null;
      this.tick(true).catch((err) => {
        console.warn('[HeartbeatScheduler] 首次探测异常:', err?.message || err);
      });
    }, 3000);

    this.timer = setInterval(() => {
      this.cycleCount++;
      const shouldProbeSlaves = this.cycleCount % HeartbeatScheduler.SLAVE_PROBE_EVERY_N_CYCLES === 0;
      this.tick(shouldProbeSlaves).catch((err) => {
        console.warn('[HeartbeatScheduler] 定时探测异常:', err?.message || err);
      });
    }, HeartbeatScheduler.HEARTBEAT_INTERVAL_MS);

    console.log('[HeartbeatScheduler] 后端网关与从站定时探活调度器已启动 (周期 15s)');
  }

  public stop(): void {
    if (this.initialTimer) {
      clearTimeout(this.initialTimer);
      this.initialTimer = null;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async tick(probeSlaves: boolean): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const gateways = deviceService.getGateways();
      if (gateways.length === 0) return;

      await Promise.allSettled(
        gateways.map(async (gw) => {
          const res = await deviceService.testGateway(gw.id);
          if (res.online && probeSlaves) {
            await controlService.probeGatewaySlaves(gw.id);
          }
        })
      );
    } finally {
      this.running = false;
    }
  }
}

export const heartbeatScheduler = new HeartbeatScheduler();
