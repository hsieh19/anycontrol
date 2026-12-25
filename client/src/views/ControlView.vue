<template>
  <div class="control-view-container" :class="{ 'is-resizing': isResizingTree }">
    <!-- Left: Device Tree Panel (支持拖拽调节宽度) -->
    <div
      class="device-tree-panel industrial-card"
      :style="{ width: `${treeWidth}px`, minWidth: `${treeWidth}px` }"
    >
      <div class="panel-header">
        <div class="header-title">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="2" y="2" width="20" height="8" rx="2" ry="2"></rect>
            <rect x="2" y="14" width="20" height="8" rx="2" ry="2"></rect>
            <line x1="6" y1="6" x2="6.01" y2="6"></line>
            <line x1="6" y1="18" x2="6.01" y2="18"></line>
          </svg>
          <span>设备拓扑树</span>
        </div>
        <el-button size="small" circle @click="store.refreshAll" title="刷新拓扑">
          <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="23 4 23 10 17 10"></polyline>
            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
          </svg>
        </el-button>
      </div>

      <div class="search-box">
        <el-input 
          v-model="filterText" 
          placeholder="搜索分组 / 网关 / 设备名称..." 
          clearable
          size="small"
        />
      </div>

      <div class="tree-content">
        <div
          v-for="group in groupedTree"
          :key="group.groupName"
          class="tree-group-block"
        >
          <div
            v-if="hasAnyNamedGroup"
            class="tree-group-header"
            @click="toggleGroup(group.groupName)"
          >
            <div class="tree-group-left">
              <span class="expand-arrow" :class="{ expanded: !collapsedGroups[group.groupName] }">▶</span>
              <span class="tree-group-name">{{ group.groupName }}</span>
            </div>
            <span class="tree-group-count font-mono">{{ group.gateways.length }}</span>
          </div>

          <div v-show="!hasAnyNamedGroup || !collapsedGroups[group.groupName]">
            <div 
              v-for="gw in group.gateways" 
              :key="gw.id" 
              class="gateway-group"
            >
          <!-- Level 1: Gateway Node -->
          <div class="gateway-node" @click="toggleGateway(gw.id)" :title="`网关名称: ${gw.name}\nIP 地址: ${gw.ip}`">
            <div class="node-left">
              <span class="expand-arrow" :class="{ expanded: !collapsedGateways[gw.id] }">▶</span>
              <span class="gw-badge">网关</span>
              <span class="gw-name" :title="`网关 IP: ${gw.ip}`">{{ gw.name }}</span>
            </div>
            <div class="node-right">
              <span class="status-dot" :class="gw.status === 'ONLINE' ? 'online' : 'offline'"></span>
              <span class="node-latency font-mono" :class="gw.status === 'ONLINE' ? 'text-emerald' : 'text-muted'" :title="gw.status === 'ONLINE' ? `网络通信延迟: ${gw.latencyMs ?? 15}ms` : '网关当前已离线'">
                {{ gw.status === 'ONLINE' && gw.latencyMs !== undefined ? gw.latencyMs + 'ms' : (gw.status === 'ONLINE' ? '15ms' : '--') }}
              </span>
            </div>
          </div>

          <!-- Level 2: Controlled Devices -->
          <div v-show="!collapsedGateways[gw.id]" class="device-sublist">
            <div 
              v-for="dev in gw.children" 
              :key="dev.id"
              class="device-node"
              :class="{ 
                active: store.selectedDeviceId === dev.id,
                disabled: !isDeviceAccessible(dev.id)
              }"
              @click="selectDevice(dev.id)"
            >
              <div class="dev-main">
                <div class="dev-title-row">
                  <span class="slave-badge">从站 {{ dev.slaveId }}</span>
                  <span class="dev-name">{{ dev.name }}</span>
                </div>
                <div class="dev-meta-row">
                  <span class="tpl-tag">{{ dev.templateName }}</span>
                  <span v-if="!isDeviceAccessible(dev.id)" class="no-perm-tag">无操作权限</span>
                </div>
              </div>
              <div class="dev-status-wrap" :title="gw.status !== 'ONLINE' ? '上级网关已离线' : (dev.status === 'ONLINE' ? '从站通信正常在线' : (dev.status === 'OFFLINE' ? '从站总线无响应' : '从站待探测'))">
                <span 
                  class="slave-status-dot" 
                  :class="gw.status !== 'ONLINE' ? 'offline' : (dev.status === 'ONLINE' ? 'online' : (dev.status === 'OFFLINE' ? 'offline' : (dev.status === 'BUSY' ? 'busy' : 'unknown')))"
                ></span>
                <span 
                  class="slave-status-tag font-mono"
                  :class="gw.status !== 'ONLINE' ? 'is-gw-offline' : (dev.status === 'ONLINE' ? 'is-online' : (dev.status === 'OFFLINE' ? 'is-offline' : (dev.status === 'BUSY' ? 'is-busy' : 'is-unknown')))"
                >
                  {{ gw.status !== 'ONLINE' ? '离线' : (dev.status === 'ONLINE' ? '在线' : (dev.status === 'OFFLINE' ? '离线' : (dev.status === 'BUSY' ? '忙' : '待测')) ) }}
                </span>
              </div>
            </div>
            <div v-if="gw.children.length === 0" class="empty-child">
              暂无下属受控从站设备
            </div>
          </div>
        </div>
          </div>
        </div>

        <div v-if="filteredTree.length === 0" class="empty-tree">
          未检索到匹配的网关或设备
        </div>
      </div>
    </div>

    <!-- Draggable Splitter Handle -->
    <div
      class="tree-resizer"
      :class="{ active: isResizingTree }"
      title="按住左右拖动调整设备拓扑树宽度（双击恢复默认）"
      @mousedown="startTreeResize"
      @dblclick="resetTreeWidth"
    >
      <span class="resizer-grip"></span>
    </div>

    <!-- Right: Point Control Panel -->
    <div class="point-control-panel industrial-card">
      <div v-if="selectedDev" class="control-content">
        <!-- Panel Header -->
        <div class="control-header">
          <div class="dev-info-hero">
            <div class="title-with-badge">
              <h2>{{ selectedDev.name }}</h2>
              <span class="badge-accent">Slave ID: {{ selectedDev.slaveId }}</span>
              <div class="slave-hero-status-badge">
                <span 
                  class="slave-status-dot" 
                  :class="selectedDev.gateway.status !== 'ONLINE' ? 'offline' : (selectedDev.status === 'ONLINE' ? 'online' : (selectedDev.status === 'OFFLINE' ? 'offline' : (selectedDev.status === 'BUSY' ? 'busy' : 'unknown')))"
                ></span>
                <span 
                  class="slave-hero-status-text font-mono"
                  :class="selectedDev.gateway.status !== 'ONLINE' ? 'is-gw-offline' : (selectedDev.status === 'ONLINE' ? 'is-online' : (selectedDev.status === 'OFFLINE' ? 'is-offline' : (selectedDev.status === 'BUSY' ? 'is-busy' : 'is-unknown')))"
                >
                  {{ selectedDev.gateway.status !== 'ONLINE' ? '网关离线' : (selectedDev.status === 'ONLINE' ? '正常在线' : (selectedDev.status === 'OFFLINE' ? '总线离线' : (selectedDev.status === 'BUSY' ? '通讯中' : '待检测')) ) }}
                </span>
              </div>
              <span class="badge-gw">所属网关: {{ selectedDev.gateway.name }} ({{ selectedDev.gateway.ip }}:{{ currentCommPort }})</span>
            </div>
            <p class="dev-desc">{{ selectedDev.description || '标准工业控制从站设备，支持在线闭环控制与状态回读' }}</p>
          </div>

          <div class="header-actions">
            <el-button 
              type="primary" 
              plain 
              circle
              size="default"
              :loading="refreshingPoints"
              @click="refreshCurrentPoints(true)"
              title="刷新当前从站物理寄存器状态"
            >
              <svg class="icon-btn" style="margin: 0; width: 16px; height: 16px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
              </svg>
            </el-button>
          </div>
        </div>

        <!-- Permission Notice if restricted -->
        <div v-if="!isDeviceAccessible(selectedDev.id)" class="permission-alert">
          <svg class="icon-alert" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <span>当前操作员 [{{ store.currentUser.name }}] 未被授予该设备的下发控制权限，仅支持只读浏览。可在“用户管理”中进行授权。</span>
        </div>

        <!-- Control Points Grid -->
        <div class="points-section">
          <div class="section-title">
            <div class="section-title-left">
              <span class="accent-bar"></span>
              <h3>控制点位列表 (关联协议模板: {{ store.selectedTemplate?.name || '未绑定模板' }})</h3>
              <span class="points-count">
                {{ pointSearchText.trim() ? `匹配 ${filteredPoints.length} / ${points.length} 个点位` : `${points.length} 个控制点位` }}
              </span>
            </div>
            <el-input
              v-if="points.length > 0"
              v-model="pointSearchText"
              placeholder="搜索点位名称 / 英文标识..."
              clearable
              size="small"
              class="point-search-input"
            />
          </div>

          <div v-if="filteredPoints.length > 0" class="points-grid">
            <div 
              v-for="point in filteredPoints" 
              :key="point.id" 
              class="point-card"
              :class="{
                'point-readonly': point.permission === 'RO',
                'point-executing': executingKey === point.key
              }"
            >
              <!-- Card Header -->
              <div class="card-top">
                <div class="point-name-box">
                  <span class="point-name">{{ point.name }}</span>
                  <span class="point-key font-mono">{{ point.key }}</span>
                </div>
                <div class="point-tags">
                  <el-tag size="small" effect="dark" :type="getFcTagType(point.functionCode)">
                    FC 0{{ point.functionCode }}
                  </el-tag>
                  <el-tag size="small" type="info" class="font-mono">
                    Addr: {{ point.address }}
                  </el-tag>
                </div>
              </div>

              <!-- Point Description / State Legend -->
              <div v-if="point.description" class="point-description-bar">
                <span class="desc-icon">ℹ️</span>
                <span class="desc-text">{{ point.description }}</span>
              </div>

              <!-- Single-Row Live Readback + Control Action Bar -->
              <div class="point-control-bar">
                <!-- Left: Current Live Readback Value -->
                <div class="live-status-inline">
                  <span class="val-label">当前值</span>
                  <div class="val-content">
                    <template v-if="point.permission === 'WO'">
                      <span class="val-placeholder">只写触发</span>
                    </template>
                    <template v-else-if="livePointStatus[point.key]?.success">
                      <span 
                        v-if="point.dataType === 'BOOLEAN'"
                        class="bool-indicator"
                        :class="livePointStatus[point.key].value ? 'state-on' : 'state-off'"
                      >
                        <span class="dot"></span>
                        {{ livePointStatus[point.key].value ? '运行 ON' : '停止 OFF' }}
                      </span>
                      <span v-else class="num-value font-mono">
                        {{ livePointStatus[point.key].value }}<span v-if="point.unit" class="unit">{{ point.unit }}</span>
                      </span>
                    </template>
                    <template v-else-if="livePointStatus[point.key]?.error">
                      <span class="val-error font-mono" :title="livePointStatus[point.key].error">
                        读取异常
                      </span>
                    </template>
                    <template v-else>
                      <span class="val-placeholder">待同步</span>
                    </template>
                  </div>
                </div>

                <!-- Right: Inline Control Action -->
                <div class="action-controls-inline">
                  <!-- Case 1: Boolean Coil Control -->
                  <div v-if="point.dataType === 'BOOLEAN'" class="bool-control-group">
                    <el-button 
                      type="success" 
                      size="default"
                      :disabled="!isDeviceAccessible(selectedDev.id) || point.permission === 'RO'"
                      :loading="executingKey === point.key && targetActionVal === true"
                      @click="requestCommand(point, true)"
                    >
                      启动 (ON)
                    </el-button>
                    <el-button 
                      type="danger" 
                      size="default"
                      :disabled="!isDeviceAccessible(selectedDev.id) || point.permission === 'RO'"
                      :loading="executingKey === point.key && targetActionVal === false"
                      @click="requestCommand(point, false)"
                    >
                      停止 (OFF)
                    </el-button>
                  </div>

                  <!-- Case 2: Numeric Holding Register Control -->
                  <div v-else class="num-control-group">
                    <div class="input-row">
                      <el-input-number
                        v-model="inputValues[point.key]"
                        :min="getPointMin(point)"
                        :max="getPointMax(point)"
                        :step="getPointStep(point)"
                        :precision="getPointPrecision(point)"
                        size="default"
                        :disabled="!isDeviceAccessible(selectedDev.id) || point.permission === 'RO'"
                        class="custom-number-input"
                      />
                      <span v-if="point.unit" class="unit-addon">{{ point.unit }}</span>
                    </div>

                    <el-button
                      type="primary"
                      size="default"
                      class="write-btn"
                      :disabled="!isDeviceAccessible(selectedDev.id) || point.permission === 'RO'"
                      :loading="executingKey === point.key"
                      @click="requestCommand(point, inputValues[point.key])"
                    >
                      写入并校验
                    </el-button>
                  </div>
                </div>
              </div>

              <!-- Card Footer Metadata -->
              <div class="card-footer-meta">
                <span class="meta-item">类型: {{ point.dataType }}</span>
                <span class="meta-item">权限: {{ point.permission === 'RW' ? '读写(RW)' : point.permission === 'RO' ? '只读(RO)' : '只写(WO)' }}</span>
                <span v-if="point.scale && point.scale !== 1" class="meta-item">倍率: {{ point.scale }}</span>
              </div>
            </div>
          </div>

          <div v-else-if="points.length > 0 && pointSearchText.trim()" class="empty-points industrial-card">
            <p>未找到与「{{ pointSearchText.trim() }}」匹配的控制点位</p>
            <el-button type="primary" plain size="small" @click="pointSearchText = ''">
              清空搜索条件
            </el-button>
          </div>

          <div v-else class="empty-points industrial-card">
            <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
              <polyline points="2 17 12 22 22 17"></polyline>
              <polyline points="2 12 12 17 22 12"></polyline>
            </svg>
            <p>该设备绑定的协议模板暂无控制点位配置</p>
            <el-button type="primary" size="small" @click="store.currentTab = 'protocols'">
              前往协议管理配置点位
            </el-button>
          </div>
        </div>
      </div>

      <div v-else class="no-dev-selected">
        <svg class="placeholder-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="16" x2="12" y2="12"></line>
          <line x1="12" y1="8" x2="12.01" y2="8"></line>
        </svg>
        <p>请在左侧设备拓扑树中选择一个受控从站设备以进行远程控制</p>
      </div>
    </div>

    <!-- Secondary Confirmation Dialog (工业高危操作二次确认模态框) -->
    <el-dialog
      v-model="confirmDialogVisible"
      title="⚠️ 工业控制指令下发二次确认"
      width="480px"
      :close-on-click-modal="false"
      class="custom-dialog"
    >
      <div v-if="pendingCommand" class="confirm-body">
        <p class="warning-text">您即将向现场设备下发物理控制指令，请核对目标参数：</p>
        <div class="confirm-details">
          <div class="detail-row">
            <span class="label">操作员：</span>
            <span class="value font-semibold">{{ store.currentUser.name }}</span>
          </div>
          <div class="detail-row">
            <span class="label">受控设备：</span>
            <span class="value">{{ selectedDev?.name }} (Slave ID: {{ selectedDev?.slaveId }})</span>
          </div>
          <div class="detail-row">
            <span class="label">网关地址：</span>
            <span class="value font-mono">{{ selectedDev?.gateway.ip }}:{{ currentCommPort }}</span>
          </div>
          <div class="detail-row">
            <span class="label">控制点位：</span>
            <span class="value font-semibold text-cyan">{{ pendingCommand.point.name }} ({{ pendingCommand.point.key }})</span>
          </div>
          <div class="detail-row">
            <span class="label">寄存器地址：</span>
            <span class="value font-mono">Addr {{ pendingCommand.point.address }} (FC 0{{ pendingCommand.point.functionCode }})</span>
          </div>
          <div v-if="pendingCommand.point.description" class="detail-row">
            <span class="label">点位说明：</span>
            <span class="value desc-highlight">{{ pendingCommand.point.description }}</span>
          </div>

          <!-- 拆分为左右两列参数变更对比卡片 -->
          <div class="values-compare-card">
            <!-- 左列：当前物理值 -->
            <div class="compare-col current-col">
              <span class="compare-label">当前物理值</span>
              <div class="val-display-box">
                <span v-if="readingCurrentVal" class="val-loading text-muted">
                  <span class="spinner-sm"></span> 实时读取中...
                </span>
                <span v-else-if="currentPhysicalVal !== null && currentPhysicalVal !== undefined" class="val-num current-val font-mono">
                  {{ formatValue(currentPhysicalVal, pendingCommand.point) }}
                </span>
                <span v-else class="val-num text-muted font-mono">-</span>
              </div>
            </div>

            <!-- 中间过渡箭头 -->
            <div class="compare-arrow-box">
              <svg class="compare-arrow-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <line x1="5" y1="12" x2="19" y2="12"></line>
                <polyline points="12 5 19 12 12 19"></polyline>
              </svg>
            </div>

            <!-- 右列：本次下发目标值 -->
            <div class="compare-col target-col">
              <span class="compare-label">本次下发值</span>
              <div class="val-display-box">
                <span class="val-num target-val font-mono font-bold">
                  {{ formatValue(pendingCommand.value, pendingCommand.point) }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <div class="dialog-footer">
          <el-button @click="confirmDialogVisible = false">取消放弃</el-button>
          <el-button type="danger" :loading="executingCommand" @click="executeConfirmedCommand">
            确认下发指令
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, reactive, watch, onMounted, onUnmounted } from 'vue';
import { useAppStore } from '../stores/appStore';
import { ControlPoint } from '../types';
import * as api from '../api';
import { ElNotification, ElMessage } from 'element-plus';

const store = useAppStore();

// 设备拓扑树自定义宽度（持久化记忆，支持 240px ~ 560px 拖拽）
const DEFAULT_TREE_WIDTH = 320;
const MIN_TREE_WIDTH = 240;
const MAX_TREE_WIDTH = 560;
const loadSavedTreeWidth = () => {
  const saved = Number(localStorage.getItem('anycontrol_tree_width'));
  if (!Number.isNaN(saved) && saved >= MIN_TREE_WIDTH && saved <= MAX_TREE_WIDTH) {
    return saved;
  }
  return DEFAULT_TREE_WIDTH;
};
const treeWidth = ref<number>(loadSavedTreeWidth());
const isResizingTree = ref(false);
let resizeStartX = 0;
let resizeStartWidth = DEFAULT_TREE_WIDTH;

const onTreeResizeMove = (event: MouseEvent) => {
  if (!isResizingTree.value) return;
  const delta = event.clientX - resizeStartX;
  const next = Math.max(MIN_TREE_WIDTH, Math.min(MAX_TREE_WIDTH, resizeStartWidth + delta));
  treeWidth.value = next;
};

const stopTreeResize = () => {
  if (!isResizingTree.value) return;
  isResizingTree.value = false;
  localStorage.setItem('anycontrol_tree_width', String(treeWidth.value));
  window.removeEventListener('mousemove', onTreeResizeMove);
  window.removeEventListener('mouseup', stopTreeResize);
};

const startTreeResize = (event: MouseEvent) => {
  event.preventDefault();
  isResizingTree.value = true;
  resizeStartX = event.clientX;
  resizeStartWidth = treeWidth.value;
  window.addEventListener('mousemove', onTreeResizeMove);
  window.addEventListener('mouseup', stopTreeResize);
};

const resetTreeWidth = () => {
  treeWidth.value = DEFAULT_TREE_WIDTH;
  localStorage.setItem('anycontrol_tree_width', String(DEFAULT_TREE_WIDTH));
};

onUnmounted(() => {
  stopTreeResize();
});

const filterText = ref('');
const pointSearchText = ref('');
const collapsedGateways = reactive<Record<string, boolean>>({});
const collapsedGroups = reactive<Record<string, boolean>>({});
const livePointStatus = ref<Record<string, { success: boolean; value: any; error?: string }>>({});
const inputValues = reactive<Record<string, number>>({});
const refreshingPoints = ref(false);

// Execution State
const executingKey = ref<string | null>(null);
const targetActionVal = ref<any>(null);
const executingCommand = ref(false);

// Confirmation modal state
const confirmDialogVisible = ref(false);
const pendingCommand = ref<{ point: ControlPoint; value: any } | null>(null);

const selectedDev = computed(() => store.selectedDevice);
const points = computed(() => store.selectedTemplate?.points || []);
const filteredPoints = computed(() => {
  const raw = pointSearchText.value.trim().toLowerCase();
  if (!raw) return points.value;
  const tokens = raw.split(/\s+/);
  return points.value.filter(p => {
    const searchable = `${p.name || ''} ${p.key || ''}`.toLowerCase();
    return tokens.every(t => searchable.includes(t));
  });
});
const currentCommPort = computed(() => {
  return selectedDev.value?.gateway.port || 9502;
});

// Filtered Device Tree
const filteredTree = computed(() => {
  if (!filterText.value.trim()) return store.deviceTree;
  const kw = filterText.value.toLowerCase();

  return store.deviceTree
    .map(gw => {
      const matchGw =
        gw.name.toLowerCase().includes(kw) ||
        gw.ip.includes(kw) ||
        (gw.groupName || '未分组').toLowerCase().includes(kw);
      const matchedChildren = gw.children.filter(d => 
        d.name.toLowerCase().includes(kw) || 
        d.slaveId.toString().includes(kw) ||
        d.templateName.toLowerCase().includes(kw)
      );
      if (matchGw || matchedChildren.length > 0) {
        return {
          ...gw,
          children: matchedChildren.length > 0 ? matchedChildren : gw.children
        };
      }
      return null;
    })
    .filter(Boolean) as typeof store.deviceTree;
});

const hasAnyNamedGroup = computed(() =>
  store.deviceTree.some(gw => Boolean(gw.groupName && gw.groupName.trim()))
);

const groupedTree = computed(() => {
  const map = new Map<string, typeof filteredTree.value>();
  for (const gw of filteredTree.value) {
    const key = gw.groupName?.trim() || '未分组';
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(gw);
  }
  const sortedNames = store.sortGroupNames(Array.from(map.keys()));
  return sortedNames.map((groupName) => ({
    groupName,
    gateways: map.get(groupName) || []
  }));
});

const toggleGroup = (groupName: string) => {
  collapsedGroups[groupName] = !collapsedGroups[groupName];
};

const isDeviceAccessible = (deviceId: string) => {
  if (store.currentUser.role === 'ADMIN') return true;
  if (store.currentUser.role !== 'OPERATOR') return false;
  if (!store.currentUser.allowedDeviceIds) return false;
  return store.currentUser.allowedDeviceIds.includes(deviceId);
};

const toggleGateway = (gwId: string) => {
  collapsedGateways[gwId] = !collapsedGateways[gwId];
};

const selectDevice = (devId: string) => {
  store.selectedDeviceId = devId;
  initPointInputValues();
  refreshCurrentPoints();
};

const initPointInputValues = () => {
  if (!store.selectedTemplate) return;
  for (const pt of store.selectedTemplate.points) {
    if (pt.dataType !== 'BOOLEAN') {
      inputValues[pt.key] = pt.defaultValue !== undefined ? Number(pt.defaultValue) : (pt.minValue || 0);
    }
  }
};

const refreshCurrentPoints = async (manual = false) => {
  if (!selectedDev.value) return;

  // 若所属网关离线，直接置空点位状态，避免无谓超时请求
  if (selectedDev.value.gateway.status !== 'ONLINE') {
    livePointStatus.value = {};
    if (manual) {
      ElMessage.warning({
        message: '当前设备所属网关处于离线状态，无法同步现场寄存器',
        grouping: true,
        duration: 2500
      });
    }
    return;
  }

  refreshingPoints.value = true;
  try {
    const res = await api.fetchDevicePointsStatus(selectedDev.value.id);
    if (res.success && res.data) {
      livePointStatus.value = res.data;
      // Sync numerical inputs if available
      for (const [k, v] of Object.entries(res.data)) {
        if (v.success && v.value !== null && typeof v.value === 'number') {
          inputValues[k] = v.value;
        }
      }
    }
  } catch (e: any) {
    if (manual) {
      ElMessage.warning({
        message: `从站寄存器同步提示: ${e.message}`,
        grouping: true,
        duration: 2500
      });
    } else {
      console.warn(`静默读取点位失败:`, e.message);
    }
  } finally {
    refreshingPoints.value = false;
  }
};

const getFcTagType = (fc: number) => {
  switch (fc) {
    case 5: return 'success';
    case 6: return 'primary';
    case 15:
    case 16: return 'warning';
    default: return 'info';
  }
};

const getPointMin = (point: ControlPoint): number => {
  if (point.minValue !== undefined) return point.minValue;
  const scale = point.scale || 1;
  switch (point.dataType) {
    case 'INT16': return -32768 * scale;
    case 'INT32': return -2147483648 * scale;
    case 'FLOAT32': return -Infinity;
    default: return 0;
  }
};

const getPointMax = (point: ControlPoint): number => {
  if (point.maxValue !== undefined) return point.maxValue;
  const scale = point.scale || 1;
  switch (point.dataType) {
    case 'INT16': return 32767 * scale;
    case 'UINT16': return 65535 * scale;
    case 'INT32': return 2147483647 * scale;
    case 'UINT32': return 4294967295 * scale;
    case 'FLOAT32': return Infinity;
    default: return 65535 * scale;
  }
};

const getPointPrecision = (point: ControlPoint): number | undefined => {
  if (point.dataType === 'FLOAT32') return undefined;
  const scale = point.scale || 1;
  if (scale >= 1) return 0;
  // 兼容科学计数法（如 1e-5）
  const fixed = scale.toFixed(10).replace(/0+$/, '');
  const dotIdx = fixed.indexOf('.');
  return dotIdx >= 0 ? fixed.length - dotIdx - 1 : 0;
};

const getPointStep = (point: ControlPoint): number => {
  if (point.step !== undefined) return point.step;
  if (point.dataType === 'FLOAT32') return 0.1;
  if (point.scale && point.scale < 1) return point.scale;
  return 1;
};

const formatValue = (val: any, point: ControlPoint) => {
  if (point.dataType === 'BOOLEAN') {
    return val ? '置位 开启 (TRUE / 1)' : '复位 关闭 (FALSE / 0)';
  }
  return `${val} ${point.unit || ''}`;
};

const readingCurrentVal = ref(false);
const currentPhysicalVal = ref<any>(null);

// Step 1: Open Confirmation Modal and Immediately Read Live Physical Value
const requestCommand = (point: ControlPoint, value: any) => {
  if (!selectedDev.value) return;
  if (!isDeviceAccessible(selectedDev.value.id)) {
    ElMessage.error('权限不足：当前用户无权操作此设备');
    return;
  }
  pendingCommand.value = { point, value };

  // 预填缓存中已有的值
  const cached = livePointStatus.value[point.key];
  if (cached && cached.success && cached.value !== null && cached.value !== undefined) {
    currentPhysicalVal.value = cached.value;
  } else {
    currentPhysicalVal.value = null;
  }

  confirmDialogVisible.value = true;

  // 点击写入时，立即触发一次现场物理寄存器实时读取刷新
  readingCurrentVal.value = true;
  api.fetchDevicePointsStatus(selectedDev.value.id).then(res => {
    if (res.success && res.data) {
      livePointStatus.value = res.data;
      if (res.data[point.key] && res.data[point.key].success && res.data[point.key].value !== null) {
        currentPhysicalVal.value = res.data[point.key].value;
      }
    }
  }).catch(err => {
    console.warn('Realtime pre-read error:', err);
  }).finally(() => {
    readingCurrentVal.value = false;
  });
};

// Step 2: Execute command after confirmation
const executeConfirmedCommand = async () => {
  if (!pendingCommand.value || !selectedDev.value) return;
  const { point, value } = pendingCommand.value;
  
  executingCommand.value = true;
  executingKey.value = point.key;
  targetActionVal.value = value;

  try {
    const res = await api.sendControlCommand({
      operator: store.currentUser.name,
      deviceId: selectedDev.value.id,
      pointKey: point.key,
      value
    });

    confirmDialogVisible.value = false;

    if (res.success) {
      ElNotification({
        title: '指令执行成功',
        message: `${point.name} -> 写入值 [${formatValue(value, point)}] 闭环校验通过 (${res.log.executionTimeMs}ms)`,
        type: 'success',
        duration: 4000
      });
      // Update local state immediately
      livePointStatus.value[point.key] = {
        success: true,
        value: res.log.readbackValue
      };
    } else {
      ElNotification({
        title: '指令执行异常',
        message: res.message || '总线响应失败',
        type: 'error',
        duration: 5000
      });
    }
  } catch (err: any) {
    ElNotification({
      title: '控制通信错误',
      message: err.response?.data?.message || err.message,
      type: 'error',
      duration: 5000
    });
  } finally {
    executingCommand.value = false;
    executingKey.value = null;
    targetActionVal.value = null;
    pendingCommand.value = null;
  }
};

watch(() => store.selectedDeviceId, () => {
  pointSearchText.value = '';
  initPointInputValues();
  refreshCurrentPoints();
});

onMounted(() => {
  initPointInputValues();
  if (selectedDev.value) {
    refreshCurrentPoints();
  }
});
</script>

<style scoped>
.control-view-container {
  display: flex;
  gap: 0;
  height: calc(100vh - 96px);
}

.control-view-container.is-resizing {
  user-select: none;
  cursor: col-resize;
}

/* Left: Device Tree */
.device-tree-panel {
  display: flex;
  flex-direction: column;
  padding: 16px;
  overflow: hidden;
  flex-shrink: 0;
}

.tree-resizer {
  width: 14px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: col-resize;
  position: relative;
}

.resizer-grip {
  width: 3px;
  height: 44px;
  border-radius: 3px;
  background: rgba(148, 163, 184, 0.25);
  transition: all 0.15s ease;
}

.tree-resizer:hover .resizer-grip,
.tree-resizer.active .resizer-grip {
  background: var(--accent-cyan);
  height: 72px;
  box-shadow: 0 0 8px rgba(6, 182, 212, 0.55);
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.header-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
  color: var(--text-primary);
}

.icon {
  width: 18px;
  height: 18px;
  color: var(--accent-cyan);
}

.icon-sm {
  width: 14px;
  height: 14px;
}

.search-box {
  margin-bottom: 12px;
}

.tree-content {
  flex: 1;
  overflow-y: auto;
  padding-right: 4px;
}

.tree-group-block {
  margin-bottom: 10px;
}

.tree-group-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 5px 8px;
  margin-bottom: 6px;
  border-radius: 5px;
  background: rgba(6, 182, 212, 0.08);
  border: 1px solid rgba(6, 182, 212, 0.2);
  cursor: pointer;
  user-select: none;
}

.tree-group-header:hover {
  background: rgba(6, 182, 212, 0.14);
}

.tree-group-left {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.tree-group-name {
  font-size: 12px;
  font-weight: 600;
  color: #38bdf8;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tree-group-count {
  font-size: 11px;
  color: #94a3b8;
  background: rgba(15, 23, 42, 0.6);
  padding: 0 5px;
  border-radius: 3px;
}

.gateway-group {
  margin-bottom: 12px;
  border-radius: var(--radius-sm);
  background: rgba(15, 23, 42, 0.5);
  border: 1px solid var(--border-color);
  overflow: hidden;
}

.gateway-node {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  background: #192336;
  cursor: pointer;
  user-select: none;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.gateway-node:hover {
  background: #202d44;
}

.node-left {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow: hidden;
  min-width: 0;
  flex: 1;
}

.expand-arrow {
  font-size: 10px;
  color: var(--text-muted);
  transition: transform 0.2s ease;
  display: inline-block;
  flex-shrink: 0;
}

.expand-arrow.expanded {
  transform: rotate(90deg);
}

.gw-badge {
  background: #0284c7;
  color: #fff;
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 3px;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
}

.gw-name {
  font-size: 13px;
  font-weight: 500;
  color: #e2e8f0;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.node-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  margin-left: 6px;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.status-dot.online {
  background: var(--accent-green);
  box-shadow: 0 0 6px var(--accent-green);
}

.status-dot.offline {
  background: var(--accent-rose);
}

.node-ip {
  font-size: 11px;
  color: var(--text-muted);
  font-family: 'JetBrains Mono', monospace;
}

.node-latency {
  font-size: 11px;
  background: rgba(16, 185, 129, 0.12);
  border: 1px solid rgba(16, 185, 129, 0.25);
  padding: 1px 5px;
  border-radius: 3px;
  font-family: 'JetBrains Mono', monospace;
  white-space: nowrap;
}

.node-latency.text-muted {
  background: rgba(255, 255, 255, 0.05);
  border-color: transparent;
  color: var(--text-muted);
}

.device-sublist {
  padding: 4px;
}

.device-node {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 10px;
  margin: 4px 0;
  border-radius: var(--radius-sm);
  background: rgba(30, 41, 59, 0.6);
  border: 1px solid transparent;
  cursor: pointer;
  transition: all 0.15s ease;
}

.device-node:hover {
  background: #243247;
  border-color: #3b4d66;
}

.device-node.active {
  background: #173456;
  border-color: var(--accent-cyan);
  box-shadow: 0 0 10px rgba(6, 182, 212, 0.2);
}

.device-node.disabled {
  opacity: 0.6;
}

.dev-main {
  display: flex;
  flex-direction: column;
  gap: 3px;
  overflow: hidden;
}

.dev-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.slave-badge {
  background: #334155;
  color: #38bdf8;
  font-size: 11px;
  font-family: 'JetBrains Mono', monospace;
  padding: 1px 4px;
  border-radius: 3px;
  white-space: nowrap;
  flex-shrink: 0;
}

.dev-name {
  font-size: 13px;
  font-weight: 500;
  color: #f1f5f9;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dev-meta-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.tpl-tag {
  font-size: 11px;
  color: var(--text-muted);
}

.no-perm-tag {
  font-size: 10px;
  background: rgba(244, 63, 94, 0.2);
  color: #fb7185;
  padding: 1px 4px;
  border-radius: 2px;
}

.dev-status-wrap {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

.slave-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.slave-status-dot.online {
  background-color: #10b981;
  box-shadow: 0 0 6px rgba(16, 185, 129, 0.7);
}

.slave-status-dot.offline {
  background-color: #ef4444;
  box-shadow: 0 0 6px rgba(239, 68, 68, 0.7);
}

.slave-status-dot.busy {
  background-color: #f59e0b;
  box-shadow: 0 0 6px rgba(245, 158, 11, 0.7);
}

.slave-status-tag {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 3px;
}

.slave-status-tag.is-online {
  background: rgba(16, 185, 129, 0.12);
  color: #10b981;
  border: 1px solid rgba(16, 185, 129, 0.25);
}

.slave-status-tag.is-offline {
  background: rgba(239, 68, 68, 0.12);
  color: #f87171;
  border: 1px solid rgba(239, 68, 68, 0.25);
}

.slave-status-tag.is-gw-offline {
  background: rgba(148, 163, 184, 0.1);
  color: #94a3b8;
  border: 1px solid rgba(148, 163, 184, 0.2);
}

.slave-status-tag.is-busy {
  background: rgba(245, 158, 11, 0.12);
  color: #f59e0b;
  border: 1px solid rgba(245, 158, 11, 0.25);
}

.slave-hero-status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: rgba(15, 23, 42, 0.6);
  padding: 3px 8px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.slave-hero-status-text {
  font-size: 11px;
  font-weight: 600;
}

.slave-hero-status-text.is-online { color: #10b981; }
.slave-hero-status-text.is-offline { color: #f87171; }
.slave-hero-status-text.is-gw-offline { color: #94a3b8; }
.slave-hero-status-text.is-busy { color: #f59e0b; }

.empty-child, .empty-tree {
  padding: 16px;
  text-align: center;
  font-size: 12px;
  color: var(--text-muted);
}

/* Right: Control Panel */
.point-control-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 20px;
  overflow-y: auto;
}

.control-content {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.control-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border-color);
}

.title-with-badge {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.title-with-badge h2 {
  font-size: 20px;
  font-weight: 700;
  color: #ffffff;
}

.badge-accent {
  background: rgba(6, 182, 212, 0.15);
  color: var(--accent-cyan);
  border: 1px solid rgba(6, 182, 212, 0.3);
  font-size: 12px;
  font-family: 'JetBrains Mono', monospace;
  padding: 2px 8px;
  border-radius: 4px;
}

.badge-gw {
  background: #1e293b;
  color: var(--text-secondary);
  border: 1px solid var(--border-color);
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 4px;
}

.dev-desc {
  font-size: 13px;
  color: var(--text-secondary);
  margin-top: 6px;
}

.icon-btn {
  width: 16px;
  height: 16px;
  margin-right: 6px;
}

.permission-alert {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  background: rgba(245, 158, 11, 0.15);
  border: 1px solid rgba(245, 158, 11, 0.3);
  border-radius: var(--radius-sm);
  color: #fcd34d;
  font-size: 13px;
}

.icon-alert {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}

.section-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.section-title-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.point-search-input {
  width: 240px;
}

.accent-bar {
  width: 4px;
  height: 16px;
  background: var(--accent-cyan);
  border-radius: 2px;
}

.section-title h3 {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
}

.points-count {
  font-size: 12px;
  color: var(--text-muted);
}

.points-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(420px, 1fr));
  gap: 14px;
}

.point-card {
  background: #162032;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  padding: 13px 15px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: all 0.2s ease;
}

.point-card:hover {
  border-color: var(--border-light);
  transform: translateY(-1px);
}

.point-card.point-executing {
  border-color: var(--accent-cyan);
  box-shadow: 0 0 14px rgba(6, 182, 212, 0.2);
}

.card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.point-name-box {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}

.point-name {
  font-size: 15px;
  font-weight: 600;
  color: #f8fafc;
  line-height: 1.3;
}

.point-key {
  font-size: 11px;
  color: #94a3b8;
  background: rgba(148, 163, 184, 0.12);
  border: 1px solid rgba(148, 163, 184, 0.22);
  padding: 1px 6px;
  border-radius: 4px;
  line-height: 1.4;
}

.point-tags {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}

.point-description-bar {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 6px 10px;
  background: rgba(6, 182, 212, 0.08);
  border: 1px solid rgba(6, 182, 212, 0.22);
  border-left: 3px solid var(--accent-cyan);
  border-radius: 5px;
  font-size: 12px;
  line-height: 1.45;
  color: #bae6fd;
  white-space: pre-wrap;
  word-break: break-word;
}

.point-description-bar .desc-icon {
  flex-shrink: 0;
  font-size: 12px;
  line-height: 1.45;
}

.desc-highlight {
  color: #bae6fd;
  white-space: pre-wrap;
  word-break: break-word;
}

/* 合并后的单行：左侧实时回读状态 + 右侧写入控制 */
.point-control-bar {
  background: #0f172a;
  border: 1px solid rgba(56, 189, 248, 0.16);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.live-status-inline {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 110px;
}

.val-label {
  font-size: 12px;
  font-weight: 500;
  color: #cbd5e1;
  white-space: nowrap;
}

.val-content {
  display: flex;
  align-items: center;
}

.bool-indicator {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 4px;
  white-space: nowrap;
}

.bool-indicator.state-on {
  background: rgba(16, 185, 129, 0.2);
  color: #34d399;
}

.bool-indicator.state-off {
  background: rgba(148, 163, 184, 0.18);
  color: #cbd5e1;
}

.bool-indicator .dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.num-value {
  font-size: 18px;
  font-weight: 700;
  color: #38bdf8;
  line-height: 1.2;
  white-space: nowrap;
}

.unit {
  font-size: 12px;
  font-weight: 500;
  color: #cbd5e1;
  margin-left: 3px;
}

.val-placeholder {
  font-size: 12px;
  color: #94a3b8;
  white-space: nowrap;
}

.val-error {
  font-size: 12px;
  font-weight: 500;
  color: #fb7185;
  white-space: nowrap;
}

.action-controls-inline {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex: 1;
  min-width: 220px;
}

.bool-control-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.num-control-group {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
}

.input-row {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: 1;
  max-width: 170px;
}

.custom-number-input {
  width: 100%;
}

.unit-addon {
  font-size: 12px;
  color: #cbd5e1;
  font-weight: 500;
  white-space: nowrap;
}

.write-btn {
  flex-shrink: 0;
}

.card-footer-meta {
  display: flex;
  gap: 12px;
  font-size: 11px;
  color: #94a3b8;
  padding-top: 4px;
  border-top: 1px dashed rgba(255, 255, 255, 0.08);
}

.no-dev-selected, .empty-points {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60px 20px;
  text-align: center;
  color: var(--text-muted);
  gap: 12px;
}

.placeholder-icon, .empty-icon {
  width: 48px;
  height: 48px;
  color: var(--border-light);
}

/* Modal Styling */
.confirm-body {
  padding: 10px 0;
}

.warning-text {
  font-size: 14px;
  color: #fbbf24;
  margin-bottom: 16px;
}

.confirm-details {
  background: #111827;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-sm);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
}

.detail-row .label {
  color: var(--text-muted);
}

.detail-row .value {
  color: var(--text-primary);
}

.detail-row.highlight-row {
  margin-top: 6px;
  padding-top: 10px;
  border-top: 1px solid var(--border-color);
}

/* 左右两列参数对比卡片 */
.values-compare-card {
  margin-top: 8px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.compare-col {
  flex: 1;
  background: #090e17;
  border: 1px solid #1e293b;
  border-radius: 8px;
  padding: 10px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.compare-col.current-col {
  border-color: rgba(148, 163, 184, 0.2);
}

.compare-col.target-col {
  border-color: rgba(6, 182, 212, 0.4);
  background: rgba(6, 182, 212, 0.04);
}

.compare-label {
  font-size: 11px;
  color: var(--text-muted);
}

.val-display-box {
  min-height: 26px;
  display: flex;
  align-items: center;
}

.val-num {
  font-size: 17px;
}

.current-val {
  color: #94a3b8;
}

.target-val {
  color: var(--accent-cyan);
}

.val-loading {
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.spinner-sm {
  width: 12px;
  height: 12px;
  border: 2px solid rgba(148, 163, 184, 0.2);
  border-top-color: var(--accent-cyan);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.compare-arrow-box {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #64748b;
}

.compare-arrow-svg {
  width: 20px;
  height: 20px;
}

.text-cyan {
  color: var(--accent-cyan);
}
</style>
