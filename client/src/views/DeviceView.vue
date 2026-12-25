<template>
  <div class="device-view-container">
    <!-- Left-Right Split Layout: Left Group Sidebar + Resizer + Right Gateway List -->
    <div class="device-split-layout" :class="{ 'is-resizing': isResizingGroup }">
      <!-- Left: Gateway Groups Panel (支持拖拽调节宽度) -->
      <div
        class="group-sidebar-panel industrial-card"
        :style="{ width: `${groupPanelWidth}px`, minWidth: `${groupPanelWidth}px` }"
      >
        <div class="group-panel-head">
          <span class="font-semibold">网关分组</span>
          <span class="text-muted text-xs">{{ groupNavItems.length - 1 }} 个分组</span>
        </div>

        <div class="group-nav-list">
          <div
            v-for="item in groupNavItems"
            :key="item.key"
            class="group-nav-item"
            :class="{
              active: selectedGroupKey === item.key,
              'is-draggable': item.draggable,
              'is-dragging': draggingGroupKey === item.key,
              'drag-over-before': dragOverGroupKey === item.key && dragOverPosition === 'before',
              'drag-over-after': dragOverGroupKey === item.key && dragOverPosition === 'after'
            }"
            :draggable="item.draggable"
            @click="selectedGroupKey = item.key"
            @dragstart="onGroupDragStart($event, item.key, item.draggable)"
            @dragover="onGroupDragOver($event, item.key, item.draggable)"
            @dragleave="onGroupDragLeave(item.key)"
            @drop="onGroupDrop($event, item.key, item.draggable)"
            @dragend="onGroupDragEnd"
          >
            <div class="group-nav-top">
              <div class="group-name-wrap">
                <span v-if="item.draggable" class="drag-handle" title="按住上下拖动排序">⋮⋮</span>
                <span class="group-nav-name" :title="item.label">{{ item.label }}</span>
              </div>
              <span class="group-nav-count font-mono">{{ item.total }}</span>
            </div>
            <div class="group-nav-meta font-mono">
              <span class="meta-online" :class="{ 'is-zero': item.online === 0 }">● {{ item.online }} 在线</span>
              <span class="meta-slaves">{{ item.slaves }} 台从站</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Draggable Splitter Handle -->
      <div
        class="group-resizer"
        :class="{ active: isResizingGroup }"
        title="按住左右拖动调整网关分组栏宽度（双击恢复默认）"
        @mousedown="startGroupResize"
        @dblclick="resetGroupPanelWidth"
      >
        <span class="resizer-grip"></span>
      </div>

      <!-- Right: Gateways Single-Row List (原网关及下挂受控设备视图) -->
      <div class="gateway-content-panel">
        <div class="gateway-rows-container">
          <div 
            v-for="gw in displayedGateways" 
            :key="gw.id" 
            class="gateway-row-card industrial-card"
          >
        <!-- Gateway Header Row (网关主体信息与操作) -->
        <div class="gw-main-row" @click="toggleCollapse(gw.id)">
          <!-- Left: Expand icon, Name, Status, IP, Port, Count -->
          <div class="gw-left-meta">
            <span class="collapse-icon" :class="{ expanded: !collapsedMap[gw.id] }">▶</span>
            
            <div class="gw-status-badge">
              <span class="status-indicator" :class="gw.status === 'ONLINE' ? 'online' : 'offline'"></span>
              <span class="gw-title">{{ gw.name }}</span>
            </div>

            <div class="meta-tags clickable-telemetry" @click.stop="openTelemetryModal(gw)" :title="gw.status === 'ONLINE' ? '点击查看网关硬件状态与通讯延迟深度诊断' : '网关处于离线状态（点击查看诊断详情）'">
              <span class="meta-tag font-mono text-cyan">
                IP: {{ gw.ip }}:{{ gw.port || 9502 }}
              </span>
              <span class="meta-tag-count">
                {{ gw.children.length }} 台受控从站
              </span>
              <!-- 遥测实时指标组 (在线高亮展示，离线置灰显示 --) -->
              <span class="meta-tag font-mono" :class="gw.status === 'ONLINE' ? 'text-emerald' : 'text-muted is-offline'">
                📶 {{ gw.status === 'ONLINE' && gw.latencyMs !== undefined ? gw.latencyMs + 'ms' : '--' }}
              </span>
              <span class="meta-tag font-mono" :class="gw.status === 'ONLINE' ? 'text-amber' : 'text-muted is-offline'">
                📡 {{ gw.status === 'ONLINE' && gw.wifiRssi !== undefined ? gw.wifiRssi + 'dBm' : '--' }}
              </span>
              <span class="meta-tag font-mono" :class="gw.status === 'ONLINE' ? 'text-violet' : 'text-muted is-offline'">
                🧠 {{ gw.status === 'ONLINE' && gw.ramUsage !== undefined ? gw.ramUsage + '%' : '--' }}
              </span>
              <span class="meta-tag font-mono" :class="gw.status === 'ONLINE' ? 'text-rose' : 'text-muted is-offline'">
                🌡️ {{ gw.status === 'ONLINE' && gw.chipTemp !== undefined ? gw.chipTemp + '℃' : '--' }}
              </span>
              <span v-if="gw.lastSyncTime" class="meta-sync-time text-muted font-mono text-xs">
                同步: {{ formatTime(gw.lastSyncTime) }}<span v-if="gw.status !== 'ONLINE'" class="offline-tag"> (已断开)</span>
              </span>
            </div>
          </div>

          <!-- Right: Gateway Operations Group (阻止冒泡防止点击按钮时触发折叠) -->
          <div v-if="store.canOperate" class="gw-right-actions" @click.stop>
            <el-button 
              size="small" 
              type="success" 
              plain
              @click="openDeviceDialog(undefined, gw.id)"
              title="为此网关添加新的受控从站设备"
            >
              <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="12" y1="5" x2="12" y2="19"></line>
                <line x1="5" y1="12" x2="19" y2="12"></line>
              </svg>
              注册受控设备
            </el-button>

            <el-button 
              size="small" 
              type="primary" 
              plain 
              :loading="pushingGwId === gw.id"
              @click="promptPushConfig(gw)"
              title="核对并下发通信串口参数至硬件网关"
            >
              <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="17 8 12 3 7 8"></polyline>
                <line x1="12" y1="3" x2="12" y2="15"></line>
              </svg>
              下发配置
            </el-button>

            <el-button size="small" type="primary" plain @click="openGatewayDialog(gw)">
              <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
              </svg>
              编辑网关
            </el-button>

            <el-button size="small" type="danger" plain @click="handleDeleteGateway(gw)">
              <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                <path d="M10 11v6"></path>
                <path d="M14 11v6"></path>
              </svg>
              删除网关
            </el-button>
          </div>
        </div>

        <!-- Subordinate Controlled Devices Table (下挂受控设备区域，支持折叠) -->
        <div v-show="!collapsedMap[gw.id]" class="subordinate-devices-wrapper">
          <div v-if="gw.children.length > 0" class="subordinate-table">
            <el-table 
              :data="gw.children" 
              stripe 
              size="small"
              style="width: 100%"
            >
              <el-table-column prop="name" label="受控从站名称" min-width="160">
                <template #default="{ row }">
                  <div class="dev-cell">
                    <span class="sub-branch-icon">↳</span>
                    <span class="font-semibold text-slate">{{ row.name }}</span>
                  </div>
                </template>
              </el-table-column>

              <el-table-column label="通信状态" width="140">
                <template #default="{ row }">
                  <div class="slave-status-badge">
                    <span 
                      class="slave-status-dot" 
                      :class="gw.status !== 'ONLINE' ? 'offline' : (row.status === 'ONLINE' ? 'online' : (row.status === 'OFFLINE' ? 'offline' : (row.status === 'BUSY' ? 'busy' : 'unknown')))"
                    ></span>
                    <el-tag 
                      size="small" 
                      :type="gw.status !== 'ONLINE' ? 'info' : (row.status === 'ONLINE' ? 'success' : (row.status === 'OFFLINE' ? 'danger' : (row.status === 'BUSY' ? 'warning' : 'info')))"
                      effect="plain"
                      class="slave-status-tag font-mono"
                    >
                      {{ gw.status !== 'ONLINE' ? '网关离线' : (row.status === 'ONLINE' ? '正常在线' : (row.status === 'OFFLINE' ? '总线离线' : (row.status === 'BUSY' ? '通讯中' : '待检测')) ) }}
                    </el-tag>
                  </div>
                </template>
              </el-table-column>

              <el-table-column prop="slaveId" label="总线地址 (Slave ID)" width="160">
                <template #default="{ row }">
                  <el-tag size="small" type="info" class="font-mono font-bold">
                    从站 #{{ row.slaveId }}
                  </el-tag>
                </template>
              </el-table-column>

              <el-table-column label="绑定控制协议模板" min-width="200">
                <template #default="{ row }">
                  <el-tag size="small" type="primary">
                    {{ getTemplateName(row.protocolTemplateId) }}
                  </el-tag>
                </template>
              </el-table-column>

              <el-table-column prop="description" label="说明 / 工艺位置" min-width="180">
                <template #default="{ row }">
                  <span class="text-muted text-xs">{{ row.description || '-' }}</span>
                </template>
              </el-table-column>

              <el-table-column v-if="store.canOperate" label="从站操作" width="140" fixed="right">
                <template #default="{ row }">
                  <el-button size="small" type="primary" link @click="openDeviceDialog(row)">编辑</el-button>
                  <el-button size="small" type="danger" link @click="handleDeleteDevice(row)">删除</el-button>
                </template>
              </el-table-column>
            </el-table>
          </div>

          <div v-else class="empty-sub-devices">
            <span class="text-muted text-xs">当前网关下暂无受控设备</span>
            <el-button 
              v-if="store.canOperate"
              size="small" 
              type="success" 
              link 
              @click="openDeviceDialog(undefined, gw.id)"
            >
              + 立即注册下挂从站设备
            </el-button>
          </div>
        </div>
      </div>

          <div v-if="gateways.length > 0 && displayedGateways.length === 0" class="empty-gateway-card industrial-card">
            <p v-if="store.deviceSearchText.trim()">未找到与「{{ store.deviceSearchText.trim() }}」匹配的网关或从站设备</p>
            <p v-else>当前分组下暂无网关设备</p>
            <el-button v-if="store.deviceSearchText.trim()" type="primary" plain size="small" @click="store.deviceSearchText = ''">
              清空搜索条件
            </el-button>
            <el-button v-else-if="selectedGroupKey !== '__ALL__'" type="primary" plain size="small" @click="selectedGroupKey = '__ALL__'">
              查看全部网关
            </el-button>
          </div>

          <div v-if="gateways.length === 0" class="empty-gateway-card industrial-card">
            <svg class="placeholder-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <rect x="2" y="2" width="20" height="8" rx="2" ry="2"></rect>
              <rect x="2" y="14" width="20" height="8" rx="2" ry="2"></rect>
              <line x1="6" y1="6" x2="6.01" y2="6"></line>
              <line x1="6" y1="18" x2="6.01" y2="18"></line>
            </svg>
            <p>当前系统暂无注册网关，请点击右上角「+ 注册新网关」开始配置</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Gateway Edit/Add Dialog -->
    <el-dialog
      v-model="gwDialogVisible"
      :title="editingGw.id ? '编辑网关配置' : '注册新 Modbus 网关'"
      width="520px"
    >
      <el-form label-width="130px">
        <el-form-item label="网关名称" required>
          <el-input v-model="editingGw.name" placeholder="例如: 1号车间智能网关" />
        </el-form-item>

        <el-form-item label="所属分组">
          <el-select
            v-model="editingGw.groupName"
            filterable
            allow-create
            default-first-option
            clearable
            placeholder="输入新分组名或选择已有分组（留空为未分组）"
            style="width: 100%"
          >
            <el-option
              v-for="gName in existingGroupNames"
              :key="gName"
              :label="gName"
              :value="gName"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="网关 IP 地址" required>
          <el-input v-model="editingGw.ip" placeholder="例如: 172.17.213.205" />
        </el-form-item>

        <el-form-item label="Modbus TCP 端口" required>
          <el-input-number v-model="editingGw.port" :min="1" :max="65535" style="width: 100%" placeholder="默认 9502" />
          <span class="input-tip">上位机 Modbus 业务通信与指令下发端口 (默认 9502)</span>
        </el-form-item>

        <el-form-item label="管理端口" required>
          <el-input-number v-model="editingGw.managementPort" :min="1" :max="65535" style="width: 100%" placeholder="默认 80" />
          <span class="input-tip">网关 HTTP 心跳、遥测与参数同步管理端口 (默认 80)</span>
        </el-form-item>

        <el-form-item label="RS485 波特率">
          <el-select v-model="editingGw.baud" placeholder="选择波特率" style="width: 100%">
            <el-option :value="2400" label="2400 bps" />
            <el-option :value="4800" label="4800 bps" />
            <el-option :value="9600" label="9600 bps" />
            <el-option :value="19200" label="19200 bps" />
            <el-option :value="38400" label="38400 bps" />
            <el-option :value="57600" label="57600 bps" />
            <el-option :value="115200" label="115200 bps" />
          </el-select>
        </el-form-item>

        <el-form-item label="数据位 / 校验">
          <div style="display: flex; gap: 10px; width: 100%;">
            <el-select v-model="editingGw.dataBits" style="flex: 1">
              <el-option :value="8" label="8 位" />
              <el-option :value="7" label="7 位" />
            </el-select>
            <el-select v-model="editingGw.parity" style="flex: 1">
              <el-option :value="0" label="None 无校验" />
              <el-option :value="1" label="Even 偶校验" />
              <el-option :value="2" label="Odd 奇校验" />
            </el-select>
          </div>
        </el-form-item>

        <el-form-item label="停止位">
          <el-select v-model="editingGw.stopBits" style="width: 100%">
            <el-option :value="1" label="1 位" />
            <el-option :value="2" label="2 位" />
          </el-select>
        </el-form-item>

        <el-form-item label="超时 / 心跳">
          <div style="display: flex; gap: 12px; width: 100%; align-items: flex-start;">
            <div style="flex: 1;">
              <el-input-number 
                v-model="editingGw.timeout" 
                :min="100" 
                :max="10000" 
                :step="100" 
                style="width: 100%" 
              />
              <span class="input-tip">从站响应超时 (毫秒, 默认 1000)</span>
            </div>
            <div style="flex: 1;">
              <el-input-number 
                v-model="editingGw.heartbeatInterval" 
                :min="5" 
                :max="3600" 
                style="width: 100%" 
              />
              <span class="input-tip">心跳保活周期 (秒, 默认 30)</span>
            </div>
          </div>
        </el-form-item>

        <el-form-item label="备注说明">
          <el-input v-model="editingGw.description" type="textarea" :rows="2" placeholder="物理安装位置或工艺段说明" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="gwDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingGw" @click="saveGatewayForm">保存网关</el-button>
      </template>
    </el-dialog>

    <!-- Device Edit/Add Dialog (自动关联归属网关) -->
    <el-dialog
      v-model="devDialogVisible"
      :title="editingDev.id ? '编辑受控从站设备' : '注册受控从站设备'"
      width="520px"
    >
      <el-form label-width="130px">
        <el-form-item label="归属网关" required>
          <el-select v-model="editingDev.gatewayId" placeholder="选择上级网关" style="width: 100%">
            <el-option
              v-for="gw in gateways"
              :key="gw.id"
              :label="`${gw.name} (${gw.ip})`"
              :value="gw.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="受控设备名称" required>
          <el-input v-model="editingDev.name" placeholder="例如: 1号空调 / 冷却循环泵" />
        </el-form-item>
        <el-form-item label="总线从站地址" required>
          <el-input-number v-model="editingDev.slaveId" :min="1" :max="247" />
          <span class="input-tip">Modbus Slave ID (1~247)</span>
        </el-form-item>
        <el-form-item label="绑定协议模板" required>
          <el-select v-model="editingDev.protocolTemplateId" placeholder="选择控制点位模板" style="width: 100%">
            <el-option
              v-for="tpl in controlTemplates"
              :key="tpl.id"
              :label="`${tpl.name} (${tpl.points.length}个点位)`"
              :value="tpl.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="备注说明">
          <el-input v-model="editingDev.description" type="textarea" :rows="2" placeholder="安装位置或工艺说明" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="devDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingDev" @click="saveDeviceForm">保存从站</el-button>
      </template>
    </el-dialog>

    <!-- Secondary Confirmation Dialog for Gateway Config Push (网关配置下发二次确认模态框) -->
    <el-dialog
      v-model="pushConfirmVisible"
      title="⚠️ 网关串口通信参数下发二次确认"
      width="520px"
      :close-on-click-modal="false"
      class="custom-dialog"
    >
      <div v-if="targetPushGw" class="push-confirm-body">
        <p class="push-warning-text">您即将向现场硬件网关下发物理通讯参数，请核对目标配置：</p>
        
        <div class="confirm-details-box">
          <div class="detail-row">
            <span class="label">操作员：</span>
            <span class="value font-semibold">{{ store.currentUser.name }}</span>
          </div>
          <div class="detail-row">
            <span class="label">目标网关：</span>
            <span class="value font-bold text-cyan">{{ targetPushGw.name }}</span>
          </div>
          <div class="detail-row">
            <span class="label">网关 IP 地址：</span>
            <span class="value font-mono">{{ targetPushGw.ip }} (HTTP 端口: {{ targetPushGw.managementPort || 80 }})</span>
          </div>
        </div>

        <div class="param-summary-card">
          <div class="param-title">📋 本次下发的通信参数清单</div>
          <div class="param-grid">
            <div class="param-item">
              <span class="p-name">RS485 波特率</span>
              <span class="p-val font-mono font-bold">{{ targetPushGw.baud || 9600 }} bps</span>
            </div>
            <div class="param-item">
              <span class="p-name">数据位</span>
              <span class="p-val font-mono font-bold">{{ targetPushGw.dataBits || 8 }} 位</span>
            </div>
            <div class="param-item">
              <span class="p-name">校验位</span>
              <span class="p-val font-mono font-bold">{{ getParityLabel(targetPushGw.parity) }}</span>
            </div>
            <div class="param-item">
              <span class="p-name">停止位</span>
              <span class="p-val font-mono font-bold">{{ targetPushGw.stopBits || 1 }} 位</span>
            </div>
            <div class="param-item">
              <span class="p-name">从站响应超时</span>
              <span class="p-val font-mono font-bold text-amber">{{ targetPushGw.timeout || 1000 }} ms</span>
            </div>
            <div class="param-item">
              <span class="p-name">心跳保活周期</span>
              <span class="p-val font-mono font-bold">{{ targetPushGw.heartbeatInterval || 30 }} 秒</span>
            </div>
            <div class="param-item" style="grid-column: span 2;">
              <span class="p-name">WiFi TCP 服务端口</span>
              <span class="p-val font-mono font-bold">{{ targetPushGw.port || 9502 }}</span>
            </div>
          </div>
        </div>

        <div class="notice-callout">
          <span>💡 确认下发后，硬件固件将自动保存到 NVS 并热重载 RS485 串口。</span>
        </div>
      </div>

      <template #footer>
        <div class="dialog-footer">
          <el-button @click="pushConfirmVisible = false">取消</el-button>
          <el-button 
            type="primary" 
            :loading="pushingGwId === targetPushGw?.id" 
            @click="confirmAndExecutePush"
          >
            确认下发参数
          </el-button>
        </div>
      </template>
    </el-dialog>

    <!-- Gateway Telemetry Diagnostics Dialog (网关状态与通讯指标遥测弹窗) -->
    <el-dialog
      v-model="telemetryDialogVisible"
      title="📊 网关硬件状态与通讯延迟诊断"
      width="640px"
      class="telemetry-modal"
    >
      <div v-if="currentTelemetry" class="telemetry-body" v-loading="telemetryLoading">
        <!-- 离线告警横幅 -->
        <div v-if="!currentTelemetry.isOnline" class="offline-warning-banner">
          <div class="banner-icon">⚠️</div>
          <div class="banner-text">
            <div class="banner-title">网关当前处于离线状态</div>
            <div class="banner-desc">上位机与现场硬件通信中断，无法拉取实时遥测数据与双主站总线吞吐指标。</div>
          </div>
        </div>

        <div class="telemetry-header-card" :class="{ 'is-offline-card': !currentTelemetry.isOnline }">
          <div class="gw-name-row">
            <span class="gw-title font-bold" :class="currentTelemetry.isOnline ? 'text-cyan' : 'text-slate'">
              {{ currentTelemetry.gwName }}
            </span>
            <el-tag :type="currentTelemetry.isOnline ? 'success' : 'danger'" size="small" class="font-mono">
              {{ currentTelemetry.isOnline ? `固件 ${currentTelemetry.report?.firmware || 'v2.0.0'}` : '状态: 离线 OFFLINE' }}
            </el-tag>
          </div>
          <div class="gw-ip-row font-mono text-muted text-xs">
            IP: {{ currentTelemetry.gwIp }} | 
            <span v-if="currentTelemetry.isOnline && currentTelemetry.syncedAt">
              最新同步: {{ formatTime(currentTelemetry.syncedAt) }}
            </span>
            <span v-else class="text-rose font-semibold">
              通信状态: 已断开 ({{ formatTime(currentTelemetry.syncedAt) }})
            </span>
          </div>
        </div>

        <div class="telemetry-grid">
          <!-- 延迟指标 -->
          <div class="stat-card" :class="{ disabled: !currentTelemetry.isOnline }">
            <div class="stat-label">📶 网络往返延迟</div>
            <div class="stat-value font-mono" :class="currentTelemetry.isOnline ? 'text-emerald' : 'text-muted'">
              {{ currentTelemetry.isOnline && currentTelemetry.report?.networkLatencyMs !== undefined ? currentTelemetry.report.networkLatencyMs : '--' }}
              <span v-if="currentTelemetry.isOnline && currentTelemetry.report?.networkLatencyMs !== undefined" class="unit">ms</span>
            </div>
            <div class="stat-tip">上位机至网关 HTTP 通信耗时</div>
          </div>

          <div class="stat-card" :class="{ disabled: !currentTelemetry.isOnline }">
            <div class="stat-label">⚡ RS485 总线应答延迟</div>
            <div class="stat-value font-mono" :class="currentTelemetry.isOnline ? 'text-cyan' : 'text-muted'">
              {{ currentTelemetry.isOnline && currentTelemetry.report?.busLatencyMs !== undefined ? currentTelemetry.report.busLatencyMs : '--' }}
              <span v-if="currentTelemetry.isOnline && currentTelemetry.report?.busLatencyMs !== undefined" class="unit">ms</span>
            </div>
            <div class="stat-tip">网关与物理从站通信耗时</div>
          </div>

          <!-- 硬件健康 -->
          <div class="stat-card" :class="{ disabled: !currentTelemetry.isOnline }">
            <div class="stat-label">📡 WiFi 信号强度</div>
            <div class="stat-value font-mono" :class="currentTelemetry.isOnline ? 'text-amber' : 'text-muted'">
              {{ currentTelemetry.isOnline && currentTelemetry.report?.rssi !== undefined ? currentTelemetry.report.rssi : '--' }}
              <span v-if="currentTelemetry.isOnline && currentTelemetry.report?.rssi !== undefined" class="unit">dBm</span>
            </div>
            <div class="stat-tip">现场无线接入质量</div>
          </div>

          <div class="stat-card" :class="{ disabled: !currentTelemetry.isOnline }">
            <div class="stat-label">🌡️ ESP32 芯片温度</div>
            <div class="stat-value font-mono" :class="currentTelemetry.isOnline ? 'text-rose' : 'text-muted'">
              {{ currentTelemetry.isOnline && currentTelemetry.report?.chipTemp !== undefined ? currentTelemetry.report.chipTemp : '--' }}
              <span v-if="currentTelemetry.isOnline && currentTelemetry.report?.chipTemp !== undefined" class="unit">℃</span>
            </div>
            <div class="stat-tip">硬件内部结温监控</div>
          </div>

          <div class="stat-card" :class="{ disabled: !currentTelemetry.isOnline }">
            <div class="stat-label">🧠 内存使用率</div>
            <div class="stat-value font-mono" :class="currentTelemetry.isOnline ? 'text-violet' : 'text-muted'">
              {{ currentTelemetry.isOnline && currentTelemetry.report?.ram !== undefined ? currentTelemetry.report.ram : '--' }}
              <span v-if="currentTelemetry.isOnline && currentTelemetry.report?.ram !== undefined" class="unit">%</span>
            </div>
            <div class="stat-tip">堆内存动态健康监测</div>
          </div>

          <div class="stat-card" :class="{ disabled: !currentTelemetry.isOnline }">
            <div class="stat-label">⏱️ 连续开机运行时间</div>
            <div class="stat-value font-mono" :class="currentTelemetry.isOnline ? 'text-indigo' : 'text-muted'" style="font-size: 1.05rem;">
              {{ currentTelemetry.isOnline && currentTelemetry.report?.uptime ? currentTelemetry.report.uptime : '设备离线 / 未建立连接' }}
            </div>
            <div class="stat-tip">自上次通电以来的运行时间</div>
          </div>

          <!-- 中继吞吐 -->
          <div class="stat-card" :class="{ disabled: !currentTelemetry.isOnline }" style="grid-column: span 2;">
            <div class="stat-label">🔄 双主站中继调度与错误统计</div>
            <div class="dual-stat-row font-mono" v-if="currentTelemetry.isOnline && currentTelemetry.report">
              <span>物理主站 (RS485_A): <b class="text-cyan">{{ currentTelemetry.report.master1Frames ?? 0 }}</b> 帧</span>
              <span>WiFi 主站 (Master 2): <b class="text-emerald">{{ currentTelemetry.report.master2Frames ?? 0 }}</b> 帧</span>
              <span :class="(currentTelemetry.report.busCrcErrors || 0) > 0 ? 'text-danger' : 'text-success'">CRC 错误: <b>{{ currentTelemetry.report.busCrcErrors ?? 0 }}</b></span>
            </div>
            <div class="dual-stat-row font-mono text-muted" v-else>
              <span>物理主站: --</span>
              <span>WiFi 主站: --</span>
              <span>CRC 错误: --</span>
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <el-button 
            size="small" 
            type="primary" 
            plain 
            :loading="telemetryLoading"
            @click="currentTelemetryGw && fetchTelemetry(currentTelemetryGw)"
          >
            🔄 重新检测网关
          </el-button>
          <el-button type="primary" @click="telemetryDialogVisible = false">关闭</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue';
import { useAppStore } from '../stores/appStore';
import { Gateway, ControlledDevice } from '../types';
import * as api from '../api';
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus';

const store = useAppStore();

// 网关分组面板自定义宽度（持久化记忆，支持 180px ~ 460px 拖拽）
const DEFAULT_GROUP_WIDTH = 230;
const MIN_GROUP_WIDTH = 180;
const MAX_GROUP_WIDTH = 460;
const loadSavedGroupWidth = () => {
  const saved = Number(localStorage.getItem('anycontrol_group_sidebar_width'));
  if (!Number.isNaN(saved) && saved >= MIN_GROUP_WIDTH && saved <= MAX_GROUP_WIDTH) {
    return saved;
  }
  return DEFAULT_GROUP_WIDTH;
};
const groupPanelWidth = ref<number>(loadSavedGroupWidth());
const isResizingGroup = ref(false);
let resizeStartX = 0;
let resizeStartWidth = DEFAULT_GROUP_WIDTH;

const onGroupResizeMove = (event: MouseEvent) => {
  if (!isResizingGroup.value) return;
  const delta = event.clientX - resizeStartX;
  groupPanelWidth.value = Math.max(MIN_GROUP_WIDTH, Math.min(MAX_GROUP_WIDTH, resizeStartWidth + delta));
};

const stopGroupResize = () => {
  if (!isResizingGroup.value) return;
  isResizingGroup.value = false;
  localStorage.setItem('anycontrol_group_sidebar_width', String(groupPanelWidth.value));
  window.removeEventListener('mousemove', onGroupResizeMove);
  window.removeEventListener('mouseup', stopGroupResize);
};

const startGroupResize = (event: MouseEvent) => {
  event.preventDefault();
  isResizingGroup.value = true;
  resizeStartX = event.clientX;
  resizeStartWidth = groupPanelWidth.value;
  window.addEventListener('mousemove', onGroupResizeMove);
  window.addEventListener('mouseup', stopGroupResize);
};

const resetGroupPanelWidth = () => {
  groupPanelWidth.value = DEFAULT_GROUP_WIDTH;
  localStorage.setItem('anycontrol_group_sidebar_width', String(DEFAULT_GROUP_WIDTH));
};

onUnmounted(() => {
  stopGroupResize();
});

// 监听顶栏 "+ 注册新网关" 触发事件
watch(() => store.openAddGatewayEvent, () => {
  openGatewayDialog();
});

// 单一数据源：直接从 store.deviceTree 派生，确保后端 WebSocket 推送的网关/从站实时状态即时生效
const gateways = computed(() => store.deviceTree);
const controlTemplates = computed(() => store.controlTemplates);

// 支持按分组名、网关名称、网关 IP、从站名称模糊搜索（支持空格分词组合查询）
const filteredGateways = computed(() => {
  const raw = store.deviceSearchText.trim().toLowerCase();
  if (!raw) return gateways.value;
  const tokens = raw.split(/\s+/);

  return gateways.value
    .map((gw) => {
      const gwSearchable = `${gw.groupName || '未分组'} ${gw.name || ''} ${gw.ip || ''}`.toLowerCase();
      const gwMatched = tokens.every((t) => gwSearchable.includes(t));
      if (gwMatched) {
        return gw;
      }
      const matchedChildren = gw.children.filter((dev) => {
        const combined = `${gwSearchable} ${dev.name || ''}`.toLowerCase();
        return tokens.every((t) => combined.includes(t));
      });
      if (matchedChildren.length > 0) {
        return {
          ...gw,
          children: matchedChildren
        };
      }
      return null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
});

const selectedGroupKey = ref<string>('__ALL__');

const existingGroupNames = computed(() => {
  const set = new Set<string>();
  for (const gw of gateways.value) {
    if (gw.groupName && gw.groupName.trim()) {
      set.add(gw.groupName.trim());
    }
  }
  return store.sortGroupNames(Array.from(set));
});

// 左侧分组导航列表（基于搜索过滤后的网关实时统计，按持久化分组顺序排列）
const groupNavItems = computed(() => {
  const list = filteredGateways.value;
  const map = new Map<string, typeof list>();
  for (const gw of list) {
    const key = gw.groupName?.trim() || '未分组';
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(gw);
  }

  const allItem = {
    key: '__ALL__',
    label: '全部网关',
    draggable: false,
    total: list.length,
    online: list.filter((g) => g.status === 'ONLINE').length,
    slaves: list.reduce((sum, g) => sum + g.children.length, 0)
  };

  const sortedNames = store.sortGroupNames(Array.from(map.keys()));
  const groupItems = sortedNames.map((groupName) => {
    const gws = map.get(groupName) || [];
    return {
      key: groupName,
      label: groupName,
      draggable: store.canOperate && groupName !== '未分组' && !store.deviceSearchText.trim(),
      total: gws.length,
      online: gws.filter((g) => g.status === 'ONLINE').length,
      slaves: gws.reduce((sum, g) => sum + g.children.length, 0)
    };
  });

  return [allItem, ...groupItems];
});

// 分组拖拽排序状态
const draggingGroupKey = ref<string | null>(null);
const dragOverGroupKey = ref<string | null>(null);
const dragOverPosition = ref<'before' | 'after' | null>(null);

const onGroupDragStart = (event: DragEvent, key: string, draggable: boolean) => {
  if (!draggable) return;
  draggingGroupKey.value = key;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', key);
  }
};

const onGroupDragOver = (event: DragEvent, targetKey: string, draggable: boolean) => {
  if (!draggable || !draggingGroupKey.value || draggingGroupKey.value === targetKey) return;
  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move';
  }
  const el = event.currentTarget as HTMLElement | null;
  if (el) {
    const rect = el.getBoundingClientRect();
    dragOverPosition.value = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
  }
  dragOverGroupKey.value = targetKey;
};

const onGroupDragLeave = (targetKey: string) => {
  if (dragOverGroupKey.value === targetKey) {
    dragOverGroupKey.value = null;
    dragOverPosition.value = null;
  }
};

const onGroupDrop = async (event: DragEvent, targetKey: string, draggable: boolean) => {
  event.preventDefault();
  const sourceKey = draggingGroupKey.value;
  const pos = dragOverPosition.value || 'after';
  onGroupDragEnd();

  if (!draggable || !sourceKey || sourceKey === targetKey) return;

  const currentOrder = [...existingGroupNames.value];
  const fromIdx = currentOrder.indexOf(sourceKey);
  if (fromIdx < 0) return;

  currentOrder.splice(fromIdx, 1);
  let toIdx = currentOrder.indexOf(targetKey);
  if (toIdx < 0) return;
  if (pos === 'after') toIdx += 1;
  currentOrder.splice(toIdx, 0, sourceKey);

  try {
    await store.updateGatewayGroupOrder(currentOrder);
  } catch (e: any) {
    ElMessage.error('保存分组排序失败: ' + (e.response?.data?.message || e.message));
  }
};

const onGroupDragEnd = () => {
  draggingGroupKey.value = null;
  dragOverGroupKey.value = null;
  dragOverPosition.value = null;
};

// 右侧当前展示的网关列表
const displayedGateways = computed(() => {
  if (selectedGroupKey.value === '__ALL__') {
    return filteredGateways.value;
  }
  return filteredGateways.value.filter(
    (gw) => (gw.groupName?.trim() || '未分组') === selectedGroupKey.value
  );
});

// 若当前选中的分组因删除/改名已不存在，自动回退到“全部网关”
watch(groupNavItems, (items) => {
  if (!items.some((item) => item.key === selectedGroupKey.value)) {
    selectedGroupKey.value = '__ALL__';
  }
});

// 折叠映射表 (默认全部展开)
const collapsedMap = reactive<Record<string, boolean>>({});

const pushingGwId = ref<string | null>(null);

// Dialogs
const gwDialogVisible = ref(false);
const savingGw = ref(false);
const editingGw = reactive<Partial<Gateway>>({
  name: '',
  groupName: '',
  ip: '127.0.0.1',
  managementPort: 80,
  description: ''
});

const devDialogVisible = ref(false);
const savingDev = ref(false);
const editingDev = reactive<Partial<ControlledDevice>>({
  name: '',
  gatewayId: '',
  slaveId: 1,
  protocolTemplateId: '',
  description: ''
});

const loadData = async () => {
  try {
    await store.refreshAll();
  } catch (e: any) {
    ElMessage.error('加载设备数据失败: ' + e.message);
  }
};

const toggleCollapse = (gwId: string) => {
  collapsedMap[gwId] = !collapsedMap[gwId];
};

const getDevicesForGw = (gwId: string) => {
  const gw = store.deviceTree.find(g => g.id === gwId);
  return gw ? gw.children : [];
};

const getTemplateName = (tplId: string) => {
  const t = controlTemplates.value.find(tpl => tpl.id === tplId);
  return t ? t.name : '未绑定模板';
};

const formatTime = (ts: string) => {
  if (!ts) return '-';
  const d = new Date(ts);
  return d.toLocaleString('zh-CN', { hour12: false });
};

// 下发配置 (触发二次确认)
const pushConfirmVisible = ref(false);
const targetPushGw = ref<Gateway | null>(null);

const promptPushConfig = (gw: Gateway) => {
  targetPushGw.value = gw;
  pushConfirmVisible.value = true;
};

const getParityLabel = (parity?: number) => {
  if (parity === 1) return 'Even (偶校验)';
  if (parity === 2) return 'Odd (奇校验)';
  return 'None (无校验)';
};

// 确认并执行下发
const confirmAndExecutePush = async () => {
  if (!targetPushGw.value) return;
  const gw = targetPushGw.value;
  pushingGwId.value = gw.id;
  try {
    const res = await api.pushConfigToGateway(gw.id);
    if (res.success) {
      gw.lastSyncTime = res.syncedAt;
      ElNotification({
        title: '配置下发成功',
        message: res.message,
        type: 'success',
        duration: 4000
      });
      pushConfirmVisible.value = false;
      await loadData();
    } else {
      ElNotification({
        title: '硬件同步未成功',
        message: res.message || '无法连接现场网关管理端口，配置仅保存在本地',
        type: 'warning',
        duration: 5000
      });
    }
  } catch (e: any) {
    ElNotification({
      title: '配置下发失败',
      message: e.message || '网络无法到达设备管理端口',
      type: 'error'
    });
  } finally {
    pushingGwId.value = null;
  }
};

// 遥测诊断弹窗
const telemetryDialogVisible = ref(false);
const telemetryLoading = ref(false);
const currentTelemetryGw = ref<Gateway | null>(null);
const currentTelemetry = ref<{ 
  gwName: string; 
  gwIp: string; 
  isOnline: boolean; 
  syncedAt: string; 
  report: any | null 
} | null>(null);

const fetchTelemetry = async (gw: Gateway) => {
  telemetryLoading.value = true;
  try {
    const res = await api.pullConfigFromGateway(gw.id);
    if (res.isOnline && res.deviceReport) {
      gw.status = 'ONLINE';
      if (res.deviceReport.networkLatencyMs !== undefined) {
        gw.latencyMs = res.deviceReport.networkLatencyMs;
      }
      if (res.deviceReport.rssi !== undefined) {
        gw.wifiRssi = res.deviceReport.rssi;
      }
      if (res.deviceReport.ram !== undefined) {
        gw.ramUsage = res.deviceReport.ram;
      }
      if (res.deviceReport.chipTemp !== undefined) {
        gw.chipTemp = res.deviceReport.chipTemp;
      }
      currentTelemetry.value = {
        gwName: gw.name,
        gwIp: gw.ip,
        isOnline: true,
        syncedAt: res.syncedAt,
        report: res.deviceReport
      };
    } else {
      gw.status = 'OFFLINE';
      gw.latencyMs = undefined;
      currentTelemetry.value = {
        gwName: gw.name,
        gwIp: gw.ip,
        isOnline: false,
        syncedAt: res.syncedAt || gw.lastSyncTime || new Date().toISOString(),
        report: null
      };
    }
  } catch {
    gw.status = 'OFFLINE';
    gw.latencyMs = undefined;
    currentTelemetry.value = {
      gwName: gw.name,
      gwIp: gw.ip,
      isOnline: false,
      syncedAt: gw.lastSyncTime || new Date().toISOString(),
      report: null
    };
  } finally {
    telemetryLoading.value = false;
  }
};

const openTelemetryModal = async (gw: Gateway) => {
  currentTelemetryGw.value = gw;
  const isOnline = gw.status === 'ONLINE';
  currentTelemetry.value = {
    gwName: gw.name,
    gwIp: gw.ip,
    isOnline,
    syncedAt: gw.lastSyncTime || new Date().toISOString(),
    report: isOnline ? {
      firmware: gw.firmwareVersion || 'v2.0.0',
      networkLatencyMs: gw.latencyMs,
      busLatencyMs: 25,
      rssi: gw.wifiRssi,
      chipTemp: gw.chipTemp,
      ram: gw.ramUsage,
      uptime: '正常运行中',
      master1Frames: 0,
      master2Frames: 0,
      busCrcErrors: 0
    } : null
  };
  telemetryDialogVisible.value = true;
  await fetchTelemetry(gw);
};

// Gateway Modal Handlers
const openGatewayDialog = (gw?: Gateway) => {
  if (gw) {
    // 只列出已知字段，避免 ...gw 展开时脏字段污染 editingGw
    Object.assign(editingGw, {
      id: gw.id,
      name: gw.name || '',
      groupName: gw.groupName || '',
      ip: gw.ip || '',
      managementPort: gw.managementPort || 80,
      port: gw.port || 9502,
      timeout: gw.timeout || 1000,
      baud: gw.baud || 9600,
      dataBits: gw.dataBits || 8,
      parity: gw.parity !== undefined ? gw.parity : 0,
      stopBits: gw.stopBits || 1,
      heartbeatInterval: gw.heartbeatInterval || 30,
      description: gw.description || ''
    });
  } else {
    const defaultGroup =
      selectedGroupKey.value !== '__ALL__' && selectedGroupKey.value !== '未分组'
        ? selectedGroupKey.value
        : '';
    Object.assign(editingGw, {
      id: undefined,
      name: '',
      groupName: defaultGroup,
      ip: '172.17.213.205',
      managementPort: 80,
      port: 9502,
      timeout: 1000,
      baud: 9600,
      dataBits: 8,
      parity: 0,
      stopBits: 1,
      heartbeatInterval: 30,
      description: ''
    });
  }
  gwDialogVisible.value = true;
};

const saveGatewayForm = async () => {
  if (!editingGw.name || !editingGw.ip) {
    ElMessage.warning('请填写网关名称和 IP 地址');
    return;
  }
  savingGw.value = true;
  try {
    await api.saveGateway(editingGw);
    ElMessage.success('网关配置已保存');
    gwDialogVisible.value = false;
    await loadData();
    await store.refreshAll();
  } catch (e: any) {
    ElMessage.error('保存网关失败: ' + e.message);
  } finally {
    savingGw.value = false;
  }
};

const handleDeleteGateway = (gw: Gateway) => {
  ElMessageBox.confirm(
    `确定删除网关 [${gw.name}] 吗？将同时清除其下属受控从站设备。`,
    '删除确认',
    { type: 'warning' }
  ).then(async () => {
    try {
      await api.deleteGateway(gw.id);
      ElMessage.success('网关已删除');
      await loadData();
      await store.refreshAll();
    } catch (e: any) {
      ElMessage.error('删除失败: ' + e.message);
    }
  });
};

// Device Modal Handlers
const openDeviceDialog = (dev?: ControlledDevice, preselectedGwId?: string) => {
  if (dev) {
    Object.assign(editingDev, dev);
  } else {
    Object.assign(editingDev, {
      id: undefined,
      name: '',
      gatewayId: preselectedGwId || (gateways.value.length > 0 ? gateways.value[0].id : ''),
      slaveId: 1,
      protocolTemplateId: controlTemplates.value.length > 0 ? controlTemplates.value[0].id : '',
      description: ''
    });
  }
  devDialogVisible.value = true;
};

const saveDeviceForm = async () => {
  if (!editingDev.name || !editingDev.gatewayId || !editingDev.protocolTemplateId) {
    ElMessage.warning('请完整填写设备名称、归属网关和控制协议模板');
    return;
  }
  savingDev.value = true;
  try {
    await api.saveDevice(editingDev);
    ElMessage.success('受控从站已保存');
    devDialogVisible.value = false;
    await loadData();
    await store.refreshAll();
  } catch (e: any) {
    ElMessage.error('保存设备失败: ' + e.message);
  } finally {
    savingDev.value = false;
  }
};

const handleDeleteDevice = (dev: ControlledDevice) => {
  ElMessageBox.confirm(`确定删除受控从站设备 [${dev.name}] 吗？`, '删除确认', { type: 'warning' }).then(async () => {
    try {
      await api.deleteDevice(dev.id);
      ElMessage.success('从站设备已删除');
      await loadData();
      await store.refreshAll();
    } catch (e: any) {
      ElMessage.error('删除失败: ' + e.message);
    }
  });
};

onMounted(async () => {
  await loadData();
});
</script>

<style scoped>
.device-view-container {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 96px);
}

.device-split-layout {
  display: flex;
  gap: 0;
  height: 100%;
  min-height: 0;
}

.device-split-layout.is-resizing {
  user-select: none;
  cursor: col-resize;
}

.group-sidebar-panel {
  display: flex;
  flex-direction: column;
  padding: 14px;
  overflow: hidden;
  flex-shrink: 0;
}

.group-resizer {
  width: 14px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: col-resize;
}

.group-resizer .resizer-grip {
  width: 3px;
  height: 44px;
  border-radius: 3px;
  background: rgba(148, 163, 184, 0.25);
  transition: all 0.15s ease;
}

.group-resizer:hover .resizer-grip,
.group-resizer.active .resizer-grip {
  background: var(--accent-cyan);
  height: 72px;
  box-shadow: 0 0 8px rgba(6, 182, 212, 0.55);
}

.group-panel-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 12px;
  margin-bottom: 10px;
  border-bottom: 1px solid var(--border-color);
  color: #f8fafc;
  font-size: 14px;
}

.group-nav-list {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-right: 2px;
}

.group-nav-item {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: rgba(15, 23, 42, 0.55);
  border: 1px solid var(--border-color);
  cursor: pointer;
  transition: all 0.15s ease;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.group-nav-item:hover {
  background: #202d44;
  border-color: var(--border-light);
}

.group-nav-item.active {
  background: #173456;
  border-color: var(--accent-cyan);
  box-shadow: 0 0 12px rgba(6, 182, 212, 0.16);
}

.group-nav-item.is-draggable {
  cursor: grab;
}

.group-nav-item.is-dragging {
  opacity: 0.45;
  cursor: grabbing;
}

.group-nav-item.drag-over-before {
  border-top: 2px solid var(--accent-cyan);
  box-shadow: 0 -2px 8px rgba(6, 182, 212, 0.35);
}

.group-nav-item.drag-over-after {
  border-bottom: 2px solid var(--accent-cyan);
  box-shadow: 0 2px 8px rgba(6, 182, 212, 0.35);
}

.group-nav-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.group-name-wrap {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex: 1;
}

.drag-handle {
  font-size: 11px;
  color: #64748b;
  letter-spacing: -1px;
  line-height: 1;
  flex-shrink: 0;
  user-select: none;
}

.group-nav-item:hover .drag-handle {
  color: #94a3b8;
}

.group-nav-name {
  font-size: 13px;
  font-weight: 600;
  color: #f1f5f9;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.group-nav-item.active .group-nav-name {
  color: #38bdf8;
}

.group-nav-count {
  font-size: 11px;
  font-weight: 600;
  color: #cbd5e1;
  background: rgba(30, 41, 59, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.25);
  padding: 0 6px;
  border-radius: 10px;
  flex-shrink: 0;
}

.group-nav-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
}

.meta-online {
  color: #34d399;
}

.meta-online.is-zero {
  color: #64748b;
}

.meta-slaves {
  color: #94a3b8;
}

.gateway-content-panel {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  padding-right: 4px;
}

.top-nav-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 20px;
}

.left-info h3 {
  font-size: 16px;
  font-weight: 600;
  color: #ffffff;
}

.left-info p {
  font-size: 13px;
  color: var(--text-secondary);
  margin-top: 4px;
}

.gateway-rows-container {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Gateway Single-Row Card */
.gateway-row-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--border-color);
  background: var(--bg-card);
  border-radius: var(--radius-md);
  transition: all 0.2s ease;
}

.gateway-row-card:hover {
  border-color: var(--border-light);
}

.gw-main-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 18px;
  background: #141c2b;
  border-bottom: 1px solid var(--border-color);
  cursor: pointer;
  user-select: none;
  flex-wrap: wrap;
  gap: 12px;
}

.gw-main-row:hover {
  background: #192336;
}

.gw-left-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.collapse-icon {
  font-size: 11px;
  color: var(--text-muted);
  transition: transform 0.2s ease;
  display: inline-block;
  width: 14px;
}

.collapse-icon.expanded {
  transform: rotate(90deg);
}

.gw-status-badge {
  display: flex;
  align-items: center;
  gap: 8px;
}

.status-indicator {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.status-indicator.online {
  background: var(--accent-green);
  box-shadow: 0 0 6px var(--accent-green);
}

.status-indicator.offline {
  background: var(--accent-rose);
}

.gw-title {
  font-size: 15px;
  font-weight: 700;
  color: #ffffff;
}

.meta-tags {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.clickable-telemetry {
  cursor: pointer;
  border-radius: var(--radius-sm);
  transition: all 0.2s ease;
  padding: 2px 4px;
}

.clickable-telemetry:hover {
  background: rgba(255, 255, 255, 0.04);
}

.clickable-telemetry:hover .meta-tag {
  border-color: var(--accent-cyan);
}

.meta-tag-count {
  background: rgba(6, 182, 212, 0.15);
  color: var(--accent-cyan);
  border: 1px solid rgba(6, 182, 212, 0.3);
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 600;
}

.gw-right-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.btn-icon {
  width: 13px;
  height: 13px;
  margin-right: 4px;
}

.text-cyan {
  color: var(--accent-cyan);
}

.text-amber {
  color: var(--accent-amber);
}

.text-muted {
  color: var(--text-muted);
}

/* Subordinate Devices */
.subordinate-devices-wrapper {
  background: #0f172a;
}

.subordinate-table {
  padding: 10px 18px 16px 18px;
}

.dev-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}

.sub-branch-icon {
  color: var(--accent-cyan);
  font-weight: bold;
}

.text-slate {
  color: #f1f5f9;
}

.empty-sub-devices {
  padding: 16px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: rgba(15, 23, 42, 0.6);
  border-top: 1px dashed rgba(255, 255, 255, 0.05);
}

.empty-gateway-card {
  padding: 50px 20px;
  text-align: center;
  color: var(--text-muted);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.placeholder-icon {
  width: 48px;
  height: 48px;
  color: var(--border-light);
}

.input-tip {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 4px;
  display: block;
}

/* Secondary Confirmation Dialog Styles */
.push-confirm-body {
  padding: 5px 0;
}

.push-warning-text {
  color: #f59e0b;
  font-size: 14px;
  font-weight: 500;
  margin-bottom: 16px;
  line-height: 1.5;
}

.confirm-details-box {
  background: #0f172a;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  padding: 12px 16px;
  margin-bottom: 16px;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 5px 0;
  font-size: 13px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.04);
}

.detail-row:last-child {
  border-bottom: none;
}

.detail-row .label {
  color: var(--text-muted);
}

.detail-row .value {
  color: var(--text-primary);
}

.param-summary-card {
  background: #1e293b;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  padding: 14px;
  margin-bottom: 16px;
}

.param-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--accent-cyan);
  margin-bottom: 10px;
}

.param-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.param-item {
  background: #0f172a;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid rgba(255, 255, 255, 0.05);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.param-item .p-name {
  font-size: 11px;
  color: var(--text-muted);
}

.param-item .p-val {
  font-size: 13px;
  color: var(--accent-cyan);
}

.notice-callout {
  background: rgba(6, 182, 212, 0.1);
  border-left: 3px solid var(--accent-cyan);
  padding: 10px 14px;
  border-radius: 4px;
  font-size: 12px;
  color: #94a3b8;
  line-height: 1.5;
}

/* Telemetry Diagnostics Modal Styles */
.telemetry-header-card {
  background: #1e293b;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  padding: 12px 16px;
  margin-bottom: 16px;
}

.gw-name-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.gw-title {
  font-size: 16px;
}

.telemetry-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.stat-card {
  background: #0f172a;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: var(--radius-md);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.stat-label {
  font-size: 12px;
  color: var(--text-muted);
}

.stat-value {
  font-size: 1.35rem;
  font-weight: 700;
  display: flex;
  align-items: baseline;
  gap: 4px;
}

.stat-value .unit {
  font-size: 11px;
  color: var(--text-muted);
  font-weight: normal;
}

.stat-tip {
  font-size: 11px;
  color: #64748b;
}

.dual-stat-row {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  background: rgba(255, 255, 255, 0.02);
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  margin-top: 4px;
}

.text-emerald { color: #10b981; }
.text-rose { color: #f43f5e; }
.text-violet { color: #8b5cf6; }
.text-indigo { color: #6366f1; }
.text-danger { color: #ef4444; }
.text-success { color: #10b981; }

.offline-warning-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  background: rgba(239, 68, 68, 0.12);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: var(--radius-md);
  padding: 10px 14px;
  margin-bottom: 14px;
}

.offline-warning-banner .banner-icon {
  font-size: 20px;
  flex-shrink: 0;
}

.offline-warning-banner .banner-title {
  font-size: 13px;
  font-weight: 600;
  color: #f87171;
  margin-bottom: 2px;
}

.offline-warning-banner .banner-desc {
  font-size: 12px;
  color: #94a3b8;
  line-height: 1.4;
}

.is-offline-card {
  border-color: rgba(239, 68, 68, 0.25) !important;
  background: rgba(15, 23, 42, 0.7) !important;
}

.stat-card.disabled {
  opacity: 0.55;
  border-color: rgba(255, 255, 255, 0.04);
}

.is-offline {
  opacity: 0.6;
  color: var(--text-muted) !important;
}

.offline-tag {
  color: #f87171;
  font-weight: 600;
}

.slave-status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.slave-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.slave-status-dot.online {
  background-color: #10b981;
  box-shadow: 0 0 6px rgba(16, 185, 129, 0.6);
}

.slave-status-dot.offline {
  background-color: #ef4444;
  box-shadow: 0 0 6px rgba(239, 68, 68, 0.6);
}

.slave-status-dot.busy {
  background-color: #f59e0b;
  box-shadow: 0 0 6px rgba(245, 158, 11, 0.6);
}

.slave-status-dot.unknown {
  background-color: #94a3b8;
  box-shadow: 0 0 6px rgba(148, 163, 184, 0.4);
}

.slave-status-tag {
  font-size: 11px;
}

.sub-table-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  background: rgba(15, 23, 42, 0.4);
  border-bottom: 1px solid var(--border-color);
}
</style>
