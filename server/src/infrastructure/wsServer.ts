import { WebSocketServer, WebSocket } from 'ws';
import http from 'http';
import { AuditLog, Gateway } from '../domain/types';
import { verifyToken } from '../middleware/auth';

export class WsBroadcastManager {
  private wss: WebSocketServer | null = null;

  public init(server: http.Server) {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
      // 校验 URL 查询参数中的 JWT Token
      const url = new URL(req.url || '', 'http://localhost');
      const token = url.searchParams.get('token') || '';
      const authResult = token ? verifyToken(token) : { error: '未提供认证令牌' };
      if (!authResult.user) {
        ws.close(4001, authResult.error || 'Unauthorized');
        return;
      }

      // 发送连接就绪心跳包
      ws.send(JSON.stringify({ type: 'CONNECTED', message: 'AnyControl WebSocket 审计通道就绪', timestamp: new Date().toISOString() }));

      ws.on('message', (msg) => {
        try {
          const parsed = JSON.parse(msg.toString());
          if (parsed.type === 'PING') {
            ws.send(JSON.stringify({ type: 'PONG', timestamp: new Date().toISOString() }));
          }
        } catch (e) {}
      });

      ws.on('close', () => {
        // console.log('[WebSocket] 客户端断开连接');
      });
    });

    console.log('[WebSocket] 实时审计广播服务已挂载在 /ws');
  }

  public broadcastAuditLog(log: AuditLog) {
    if (!this.wss) return;

    const payload = JSON.stringify({
      type: 'AUDIT_LOG',
      data: log
    });

    this.wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
  }

  public broadcastDeviceStatus(deviceId: string, status: 'ONLINE' | 'OFFLINE' | 'BUSY') {
    if (!this.wss) return;

    const payload = JSON.stringify({
      type: 'DEVICE_STATUS',
      data: { deviceId, status, timestamp: new Date().toISOString() }
    });

    this.wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
  }

  public broadcastGatewayStatus(gateway: Gateway) {
    if (!this.wss) return;

    const payload = JSON.stringify({
      type: 'GATEWAY_STATUS',
      data: {
        gatewayId: gateway.id,
        status: gateway.status,
        latencyMs: gateway.latencyMs,
        wifiRssi: gateway.wifiRssi,
        ramUsage: gateway.ramUsage,
        chipTemp: gateway.chipTemp,
        firmwareVersion: gateway.firmwareVersion,
        lastSyncTime: gateway.lastSyncTime,
        timestamp: new Date().toISOString()
      }
    });

    this.wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
  }
}

export const wsManager = new WsBroadcastManager();
