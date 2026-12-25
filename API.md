# AnyControl HTTP & WebSocket API 文档

本文档面向 **本地 AI Agent、自动化脚本及第三方系统集成**，完整记录 AnyControl 平台的所有 RESTful API、WebSocket 实时审计通道及 Docker 部署时的接口暴露方式。

---

## 一、服务基址与 Docker 部署暴露说明

AnyControl 容器内部由单进程 Node.js 服务（监听 `0.0.0.0:3000`）统一对外提供：
- 前端控制台静态页面：`/`
- RESTful API：`/api/*`
- 健康检查：`/health`
- 实时审计 WebSocket：`/ws`

### 1. Docker 部署下的 3 种访问方式

参考项目根目录的 `docker-compose.yml`：

```yaml
services:
  anycontrol-app:
    image: ghcr.io/hsieh19/anycontrol:latest
    ports:
      - "3000:3000" # 宿主机端口:容器内部端口
```

| 调用方位置 | 访问基址 | Docker 配置要点 |
| :--- | :--- | :--- |
| **同宿主机本地 AI / 脚本** | `http://127.0.0.1:3000/api` | 默认 `"3000:3000"` 可直接访问；若**仅允许本机访问**（禁止局域网其他机器访问），请将端口映射改为 `"127.0.0.1:3000:3000"` |
| **局域网其他主机** | `http://<宿主机IP>:3000/api` | 使用默认 `"3000:3000"`（或在宿主机防火墙放行 `3000` 端口） |
| **同 Docker 网络内其他容器**<br>（如 Dify / n8n / 本地 Agent 容器） | `http://anycontrol-app:3000/api` | 将两个服务接入同一个外部 Docker Network（如下例），**无需经过宿主机端口映射**，容器间直连更快更安全 |

#### 同 Docker 网络容器直连示例

```yaml
services:
  anycontrol-app:
    image: ghcr.io/hsieh19/anycontrol:latest
    networks:
      - ai-automation-net

  local-ai-agent:
    image: your-ai-agent:latest
    environment:
      - ANYCONTROL_API_BASE=http://anycontrol-app:3000/api
    networks:
      - ai-automation-net

networks:
  ai-automation-net:
    driver: bridge
```

> **安全建议**：
> 1. 生产环境务必在 `docker-compose.yml` 中修改 `JWT_SECRET` 为强随机字符串。
> 2. 建议为本地 AI 单独创建一个 `OPERATOR` 角色账号，并仅勾选允许 AI 控制的 `allowedDeviceIds` 设备白名单，避免授予 `ADMIN` 全权限。
> 3. 请勿将 `3000` 端口直接裸露映射至公网。

---

## 二、通用约定与鉴权

### 1. 请求与响应格式
- 请求体：`Content-Type: application/json`
- 标准成功响应：`{ "success": true, "data": ... }`（部分操作含 `message`）
- 标准失败响应：`{ "success": false, "message": "错误原因" }`，HTTP 状态码 `400` / `401` / `403` / `404` / `500`

### 2. JWT 身份认证
除 `GET /health`、`POST /api/auth/login`、`GET /api/feishu/config`、`POST /api/feishu/login` 外，其余所有 `/api/*` 接口均需在请求头携带 Bearer Token：

```http
Authorization: Bearer <JWT_TOKEN>
```

- Token 有效期：**8 小时**；过期后接口返回 `401`，调用方重新调用 `POST /api/auth/login` 获取新 Token 即可。
- 后端每次鉴权会实时校验数据库中的用户存在性、角色与启用状态（账号被删除会立即返回 `401`，被冻结会立即返回 `403`）。

### 3. 角色权限矩阵

| 角色 | 说明 | 可调用范围 |
| :--- | :--- | :--- |
| `ADMIN` | 系统管理员 | 全部接口（含用户管理、清空日志、系统备份/恢复、删除模板） |
| `OPERATOR` | 现场操作员 / **推荐用于 AI 自动化** | 读取全部状态 + 下发白名单设备控制（`allowedDeviceIds`）+ 网关/设备/模板维护 |
| `AUDITOR` | 安全审计员 | 只读查询与审计日志查看，禁止下发控制与修改配置 |
| `VIEWER` | 只读观察员 | 只读查询，禁止下发控制与修改配置 |

---

## 三、本地 AI 自动化标准调用链路（推荐）

本地 AI 控制现场设备时，建议按以下 **4 步闭环流程** 执行：

1. **登录获取 Token**：`POST /api/auth/login`
2. **发现拓扑与点位语义**：
   - `GET /api/device-tree` 获取所有网关及下挂从站设备（拿到 `deviceId`、`protocolTemplateId`、在线状态）
   - `GET /api/control-templates` 获取协议模板内的点位列表（拿到 `key`、`name`、`description` 如 `0=关机，1=开机`、`dataType`、`unit`、`permission`、`minValue`/`maxValue`）
3. **读取当前物理状态**：`GET /api/device-points/:deviceId`（确认设备当前状态，避免重复下发）
4. **下发闭环控制指令**：`POST /api/control`（后端自动按网关串行排队、写后物理回读校验，并自动记录审计日志与 WebSocket 广播）

---

## 四、REST API 接口清单

### 1. 健康检查与认证

#### `GET /health`（公开）
服务存活检查。
- 响应：`{ "status": "ok", "time": "2026-12-24T03:00:00.000Z" }`

#### `POST /api/auth/login`（公开）
账号密码登录并签发 JWT。
- 请求体：
  ```json
  {
    "username": "ai_operator",
    "password": "your_password"
  }
  ```
- 响应：
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "usr-xxx",
        "username": "ai_operator",
        "name": "本地AI助手",
        "role": "OPERATOR",
        "allowedDeviceIds": ["dev-xxx"],
        "status": "ACTIVE"
      },
      "token": "eyJhbGciOiJIUzI1NiIs..."
    }
  }
  ```

#### `GET /api/feishu/config`（公开）
查询是否启用飞书 SSO 配置。

#### `POST /api/feishu/config`（`ADMIN`）
更新并持久化飞书应用凭证（保存至 SQLite `system_settings` 表，服务重启不丢失）：`{ "appId": "...", "appSecret": "..." }`。

#### `POST /api/feishu/login`（公开）
飞书 OAuth 授权码换取本地 JWT：`{ "code": "..." }`。

---

### 2. 设备发现与闭环控制（AI 自动化核心）

#### `GET /api/device-tree`（已登录）
获取「网关 → 下挂从站设备」二级树，包含每个从站绑定的模板名称与点位数量。
- 响应示例：
  ```json
  {
    "success": true,
    "data": [
      {
        "id": "gw-msmwv407",
        "name": "CR402",
        "groupName": "B202 机房",
        "ip": "172.17.213.218",
        "managementPort": 80,
        "port": 9502,
        "status": "ONLINE",
        "latencyMs": 42,
        "type": "gateway",
        "children": [
          {
            "id": "dev-01",
            "gatewayId": "gw-msmwv407",
            "name": "CR402-CRAH-01",
            "slaveId": 1,
            "protocolTemplateId": "tpl-crah",
            "status": "ONLINE",
            "templateName": "依米康空调",
            "pointsCount": 5
          }
        ]
      }
    ]
  }
  ```

#### `GET /api/device-points/:deviceId`（已登录）
批量读取指定从站设备的所有控制点位当前物理值（若所属网关离线会快速返回失败，不阻塞超时；`WO` 只写点位会自动跳过总线读取并返回 `writeOnly: true`）。
- 响应示例：
  ```json
  {
    "success": true,
    "data": {
      "on/off": { "success": true, "value": 1 },
      "set_RAT": { "success": true, "value": 24.5 },
      "alarm_reset": { "success": false, "value": null, "writeOnly": true, "error": "只写点位不支持回读" }
    }
  }
  ```

#### `POST /api/control`（`ADMIN` / `OPERATOR` + 设备白名单校验）
向指定从站设备的指定点位下发控制指令，执行**下发前预读 → 串行写入 → 闭环物理回读校验 → 审计日志落库与 WS 广播**。
- 请求体：
  ```json
  {
    "deviceId": "dev-01",
    "pointKey": "set_RAT",
    "value": 23.5
  }
  ```
  - `value`：开关量（`BOOLEAN`）传 `true`/`false`；数值型（`UINT16`/`INT16`/`UINT32`/`INT32`/`FLOAT32`）传工程值（已换算倍率后的数值，例如 `23.5` ℃）。服务端会自动校验数值合法性及点位 `minValue` / `maxValue` 上下限，越界将直接拒绝下发。
  - 审计操作员由服务端根据 JWT 自动识别当前用户真实姓名，无需伪造 `operator`。
- 成功响应（HTTP 200）：
  ```json
  {
    "success": true,
    "message": "控制指令下发成功，回读校验匹配 (128ms)",
    "log": {
      "id": 1024,
      "timestamp": "2026-12-24T03:05:10.123Z",
      "operator": "本地AI助手",
      "gatewayId": "gw-msmwv407",
      "gatewayName": "CR402",
      "gatewayIp": "172.17.213.218:9502",
      "deviceId": "dev-01",
      "deviceName": "CR402-CRAH-01",
      "slaveId": 1,
      "pointKey": "set_RAT",
      "pointName": "设定回风温度",
      "functionCode": 6,
      "address": 1,
      "previousValue": 24.5,
      "value": 23.5,
      "readbackValue": 23.5,
      "executionTimeMs": 128,
      "status": "SUCCESS"
    }
  }
  ```
- 失败响应：权限不足返回 `403`；只读点位/设备离线/回读不匹配返回 `500`，响应体内仍包含带 `errorMsg` 的 `log` 记录。

---

### 3. 网关与从站设备管理

| 方法 | 路径 | 权限 | 说明 |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/gateways` | 已登录 | 获取全部网关列表（含 `groupName` 所属分组与遥测指标） |
| `POST` | `/api/gateways` | `ADMIN` / `OPERATOR` | 新增或更新网关配置（更新时自动保留运行时状态与遥测；IP/端口变更自动释放旧 TCP 连接） |
| `DELETE` | `/api/gateways/:id` | `ADMIN` / `OPERATOR` | 删除网关及其下挂从站（自动释放关联 TCP 连接） |
| `GET` | `/api/gateway-groups/order` | 已登录 | 获取持久化的网关分组排序列表 (`string[]`) |
| `POST` | `/api/gateway-groups/order` | `ADMIN` / `OPERATOR` | 保存自定义网关分组顺序：`{ "order": ["B202 机房", "动力站"] }` |
| `POST` | `/api/gateways/:id/test` | 已登录 | 探测网关 HTTP 管理端口心跳与遥测（含 5s 超时与连续 3 次失败防抖） |
| `POST` | `/api/gateways/:id/push-config` | `ADMIN` / `OPERATOR` | 将串口/超时/心跳参数热下发至现场 AnyPort-ESP32 网关 |
| `POST` | `/api/gateways/:id/pull-config` | 已登录 | 从现场网关拉取最新硬件遥测与双主站帧统计 |
| `POST` | `/api/gateways/:id/probe-slaves` | 已登录 | 批量探测网关下挂所有 RS485 从站在线状态 |
| `GET` | `/api/devices` | 已登录 | 获取全部受控从站设备列表 |
| `POST` | `/api/devices` | `ADMIN` / `OPERATOR` | 新增或更新受控从站设备 |
| `DELETE` | `/api/devices/:id` | `ADMIN` / `OPERATOR` | 删除受控从站设备 |
| `POST` | `/api/devices/:id/probe` | 已登录 | 探测单个从站设备物理总线连通性 |

---

### 4. 协议模板管理

| 方法 | 路径 | 权限 | 说明 |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/control-templates` | 已登录 | 获取全部控制协议模板及点位定义（含 `description` 状态说明） |
| `POST` | `/api/control-templates` | `ADMIN` / `OPERATOR` | 新增或更新控制协议模板 |
| `DELETE` | `/api/control-templates/:id` | `ADMIN` | 删除控制协议模板 |
| `GET` | `/api/connection-protocols` | 已登录 | 获取连接协议列表 |
| `POST` | `/api/connection-protocols` | `ADMIN` / `OPERATOR` | 新增或更新连接协议 |
| `DELETE` | `/api/connection-protocols/:id` | `ADMIN` | 删除连接协议 |

#### 点位对象结构（`ControlPoint`）

```json
{
  "id": "pt-1",
  "name": "开关机",
  "key": "on/off",
  "description": "0=关机，1=开机",
  "functionCode": 6,
  "address": 0,
  "dataType": "UINT16",
  "registerCount": 1,
  "byteOrder": "ABCD",
  "scale": 1,
  "unit": "",
  "permission": "RW",
  "minValue": 0,
  "maxValue": 1,
  "step": 1
}
```

---

### 5. 用户与审计日志管理

| 方法 | 路径 | 权限 | 说明 |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/users` | 已登录 | 获取用户列表（已脱敏，不含密码） |
| `POST` | `/api/users` | `ADMIN` | 新增或更新用户（校验 `username` 唯一性，支持传入 `password` 设置/重置密码；禁止降权/停用最后一位活跃管理员） |
| `DELETE` | `/api/users/:id` | `ADMIN` | 删除用户（禁止删除自身及最后一位活跃管理员） |
| `GET` | `/api/logs` | 已登录 | 查询操作审计日志，支持 Query 参数：`limit`（默认 200）、`operator`、`status`（`SUCCESS`/`FAILED`）、`keyword` |
| `DELETE` | `/api/logs` | `ADMIN` | 清空审计日志 |

---

### 6. 系统全量备份与恢复

| 方法 | 路径 | 权限 | 说明 |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/system/backup` | `ADMIN` | 导出全量配置与最近 1000 条审计日志 JSON |
| `POST` | `/api/system/restore` | `ADMIN` | 导入恢复配置：`{ "backupData": {...}, "mode": "OVERWRITE" \| "MERGE" }`（`MERGE` 模式审计日志自动去重） |

---

## 五、WebSocket 实时审计通道

- 连接地址：`ws://<host>:<port>/ws?token=<JWT_TOKEN>`（HTTPS 下使用 `wss://`）
- 鉴权失败时服务端直接以关闭码 `4001` 断开连接。
- 心跳保活：客户端发送 `{"type":"PING"}`，服务端回复 `{"type":"PONG","timestamp":"..."}`。
- 服务端推送消息类型：
  - `CONNECTED`：连接就绪通知
  - `AUDIT_LOG`：任意操作员（含 AI）执行 `POST /api/control` 后实时广播完整 `AuditLog` 对象
  - `GATEWAY_STATUS`：后端心跳调度器（15 秒周期）或手动探测后实时推送网关在线状态与遥测（`gatewayId`、`status`、`latencyMs`、`wifiRssi`、`ramUsage`、`chipTemp`、`firmwareVersion`、`lastSyncTime`）
  - `DEVICE_STATUS`：后端从站探活后实时推送受控设备在线状态变更（`deviceId`、`status`）

---

## 六、自动化调用示例

### 1. Python 示例（适用于本地 AI Tool / 自动化脚本）

```python
import requests

BASE_URL = "http://127.0.0.1:3000/api"  # 同 Docker 网络内可改为 http://anycontrol-app:3000/api

# 1. 登录获取 JWT Token
login_resp = requests.post(
    f"{BASE_URL}/auth/login",
    json={"username": "ai_operator", "password": "your_password"},
    timeout=5,
)
login_resp.raise_for_status()
token = login_resp.json()["data"]["token"]
headers = {"Authorization": f"Bearer {token}"}

# 2. 获取设备树与协议模板（供 AI 理解可用设备及点位含义）
tree = requests.get(f"{BASE_URL}/device-tree", headers=headers, timeout=5).json()["data"]
templates = requests.get(f"{BASE_URL}/control-templates", headers=headers, timeout=5).json()["data"]

# 示例：取第一台在线从站设备
device = tree[0]["children"][0]
device_id = device["id"]

# 3. 读取该设备当前所有点位物理值
points_status = requests.get(
    f"{BASE_URL}/device-points/{device_id}", headers=headers, timeout=10
).json()["data"]
print("当前物理状态:", points_status)

# 4. 下发闭环控制指令（例如设定回风温度为 24.0℃）
ctrl_resp = requests.post(
    f"{BASE_URL}/control",
    headers=headers,
    json={"deviceId": device_id, "pointKey": "set_RAT", "value": 24.0},
    timeout=10,
)
print("控制结果:", ctrl_resp.json())
```

### 2. cURL 示例

```bash
# 1. 登录获取 Token
TOKEN=$(curl -s -X POST http://127.0.0.1:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}' | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")

# 2. 查询设备树
curl -s http://127.0.0.1:3000/api/device-tree \
  -H "Authorization: Bearer $TOKEN"

# 3. 下发控制指令
curl -s -X POST http://127.0.0.1:3000/api/control \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"deviceId":"dev-01","pointKey":"on/off","value":1}'
```
